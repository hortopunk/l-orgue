// garde-fous.js — Contrôles de l'application de bureau avant et pendant l'ouverture des
// données, sans dépendance à Electron (testés par tests/test_garde_fous.js).
//
// Les données peuvent vivre dans un dossier synchronisé entre deux PC (NAS, cloud),
// sur chacun des deux PC. Chaque PC écrit donc un fichier LOCAL ; le risque est que les
// deux PC modifient avant que la synchronisation passe. D'où trois contrôles :
//  - présence : chaque PC dépose un fichier .orgue-presence-<PC>.json, rafraîchi chaque
//    minute ; un signal récent d'un autre PC = L'Orgue y est sans doute ouvert ;
//  - copies en conflit : l'outil de synchronisation crée des copies au nom modifié
//    (« data (1).json », « data_Conflict… ») que L'Orgue doit signaler, jamais fusionner ;
//  - version : un fichier écrit par une version plus récente de L'Orgue (l'autre PC déjà
//    mis à jour) ne doit pas être réécrit par celle-ci.
'use strict';

const fs = require('fs');
const path = require('path');
const { comparerVersions, versionDuContenu } = require('../launcher/serveur');

const PREFIXE_PRESENCE = '.orgue-presence-';
const DELAI_PRESENCE_ACTIVE_MS = 5 * 60 * 1000;

function nomPresence(nomPc) {
  return `${PREFIXE_PRESENCE}${String(nomPc).replace(/[^A-Za-z0-9_-]/g, '_')}.json`;
}

// Écrit (ou rafraîchit) le fichier de présence de ce PC. Ne lève jamais : un échec ne
// doit pas empêcher de travailler, il désactive seulement l'alerte sur l'autre PC.
function signalerPresence(dossier, nomPc, debut, maintenant = Date.now()) {
  try {
    const chemin = path.join(dossier, nomPresence(nomPc));
    fs.writeFileSync(chemin, JSON.stringify({ pc: nomPc, debut, dernierSignal: new Date(maintenant).toISOString() }), 'utf8');
    return true;
  } catch (_) {
    return false;
  }
}

function retirerPresence(dossier, nomPc) {
  try { fs.unlinkSync(path.join(dossier, nomPresence(nomPc))); } catch (_) { /* déjà absent */ }
}

// Autres PC dont le dernier signal date de moins de 5 minutes.
function autresPcActifs(dossier, nomPc, maintenant = Date.now()) {
  let noms;
  try { noms = fs.readdirSync(dossier); } catch (_) { return []; }
  const moi = nomPresence(nomPc);
  const actifs = [];
  for (const nom of noms) {
    if (!nom.startsWith(PREFIXE_PRESENCE) || !nom.endsWith('.json') || nom === moi) continue;
    try {
      const p = JSON.parse(fs.readFileSync(path.join(dossier, nom), 'utf8'));
      const age = maintenant - Date.parse(p.dernierSignal);
      if (Number.isFinite(age) && age >= -DELAI_PRESENCE_ACTIVE_MS && age < DELAI_PRESENCE_ACTIVE_MS) {
        actifs.push({ pc: String(p.pc || nom), minutes: Math.max(0, Math.round(age / 60000)) });
      }
    } catch (_) { /* fichier illisible ou en cours de synchronisation : ignoré */ }
  }
  return actifs;
}

// Copies en conflit laissées par la synchronisation à côté de data.json / bibliotheque.json.
// Motifs courants : « data (1).json », « data_Conflict_PC_2026… .json », « data-conflit… »,
// « data (copie en conflit…) .json », « data.json.conflict ». Les archives et sauvegardes
// de l'utilisateur (data_AVANT_…, data_16-12-2026_…) ne sont PAS des conflits.
const MOTIF_CONFLIT = /conflict|conflit|conflicted|\(\d+\)|copie|copy/i;
function copiesEnConflit(dossier) {
  let noms;
  try { noms = fs.readdirSync(dossier); } catch (_) { return []; }
  return noms
    .filter((nom) => /^(data|bibliotheque)/i.test(nom))
    .filter((nom) => nom !== 'data.json' && nom !== 'bibliotheque.json')
    .filter((nom) => MOTIF_CONFLIT.test(nom))
    .map((nom) => {
      let modifie = null;
      try { modifie = fs.statSync(path.join(dossier, nom)).mtime; } catch (_) { /* disparu */ }
      return { nom, modifie };
    });
}

// État du dossier de données choisi : 'introuvable' (dossier absent ou illisible),
// 'sans-data' (pas de data.json dedans), ou 'ok'. Ne crée jamais rien.
function etatDossierDonnees(dossier) {
  try {
    if (!dossier || !fs.statSync(dossier).isDirectory()) return 'introuvable';
  } catch (_) {
    return 'introuvable';
  }
  return fs.existsSync(path.join(dossier, 'data.json')) ? 'ok' : 'sans-data';
}

// Fichiers du dossier en version de schéma plus récente que celle de ce programme.
function fichiersTropRecents(dossier, versionProgramme) {
  const resultat = [];
  for (const nom of ['data.json', 'bibliotheque.json']) {
    try {
      const v = versionDuContenu(fs.readFileSync(path.join(dossier, nom), 'utf8'));
      if (v && comparerVersions(v, versionProgramme) === 1) resultat.push({ nom, version: v });
    } catch (_) { /* absent */ }
  }
  return resultat;
}

// Mode développement : il ne s'ouvre que sur un dossier de test, reconnu à son fichier
// marqueur, et jamais sur le dossier de données réglé pour l'application installée.
// Renvoie null si le dossier est accepté, sinon 'reel' ou 'sans-marqueur'.
const MARQUEUR_TEST = 'DONNEES-DE-TEST.txt';
function memeDossier(a, b) {
  if (!a || !b) return false;
  const norme = (p) => path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
  return norme(a) === norme(b);
}
function refusDossierDev(dossier, dossiersReels = []) {
  if (dossiersReels.some((reel) => memeDossier(reel, dossier))) return 'reel';
  return fs.existsSync(path.join(dossier, MARQUEUR_TEST)) ? null : 'sans-marqueur';
}
function estDossierDeTest(dossier) {
  try { return fs.statSync(dossier).isDirectory() && fs.existsSync(path.join(dossier, MARQUEUR_TEST)); } catch (_) { return false; }
}

// Copie horodatée de data.json et bibliotheque.json dans <données>\sauvegardes\, faite au
// premier lancement d'une nouvelle version (donc avant qu'elle ne réécrive les fichiers).
// Chaque copie est relue et comparée à l'original. Renvoie { ok, dossier } ou { ok: false, erreur }.
function horodatage(date) {
  const d = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${d(date.getMonth() + 1)}-${d(date.getDate())}_${d(date.getHours())}-${d(date.getMinutes())}-${d(date.getSeconds())}`;
}
function sauvegarderAvantVersion(dossier, version, maintenant = new Date()) {
  const cible = path.join(dossier, 'sauvegardes', `avant-version-${version}_${horodatage(maintenant)}`);
  try {
    fs.mkdirSync(cible, { recursive: true });
    let copies = 0;
    for (const nom of ['data.json', 'bibliotheque.json']) {
      const source = path.join(dossier, nom);
      if (!fs.existsSync(source)) continue;
      const contenu = fs.readFileSync(source);
      fs.writeFileSync(path.join(cible, nom), contenu);
      if (!fs.readFileSync(path.join(cible, nom)).equals(contenu)) throw new Error(`copie de ${nom} différente de l'original`);
      copies++;
    }
    if (!copies) throw new Error('aucun fichier de données à sauvegarder');
    return { ok: true, dossier: cible };
  } catch (err) {
    return { ok: false, erreur: err.message };
  }
}

module.exports = {
  MARQUEUR_TEST,
  memeDossier,
  refusDossierDev,
  estDossierDeTest,
  sauvegarderAvantVersion,
  PREFIXE_PRESENCE,
  DELAI_PRESENCE_ACTIVE_MS,
  nomPresence,
  signalerPresence,
  retirerPresence,
  autresPcActifs,
  copiesEnConflit,
  etatDossierDonnees,
  fichiersTropRecents,
};
