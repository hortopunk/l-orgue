// base.js — Création, liaison et import de la base de données de L'Orgue (data.json et
// bibliotheque.json), sans dépendance à Electron (testé par tests/test_base.js).
//
// Règles :
//  - rien n'est jamais écrasé : un dossier qui contient déjà data.json n'est pas rempli ;
//  - un import COPIE les fichiers (jamais de déplacement), vérifie chaque copie octet
//    pour octet, puis renomme l'original en « … (importé le JJ-MM-AAAA).json » pour qu'on
//    ne le confonde plus avec la base en service.
'use strict';

const fs = require('fs');
const path = require('path');

// Base neuve : même forme que exemples/data.json, collections vides.
function donneesVides(version, maintenant = new Date()) {
  return {
    version,
    matieres_premieres: [],
    accords: [],
    formules: [],
    alias_candidates: [],
    exercices_ecole: [],
    custom_roles: [],
    categories: [],
    meta: { modifie_le: maintenant.toISOString(), source: 'Base neuve de L\'Orgue', note: '' },
  };
}

// Nature d'un fichier JSON d'après son contenu : 'data', 'bibliotheque' ou null.
function natureFichier(contenu) {
  let json;
  try { json = JSON.parse(contenu); } catch (_) { return null; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  if (Array.isArray(json.matieres_premieres)) return 'data';
  if (Array.isArray(json.matieres) && Array.isArray(json.formules)) return 'bibliotheque';
  return null;
}

// Écrit une base vide dans `dossier` (créé au besoin). Refuse si data.json existe déjà.
function creerBaseVide(dossier, version, maintenant = new Date()) {
  fs.mkdirSync(dossier, { recursive: true });
  fs.writeFileSync(path.join(dossier, 'data.json'), `${JSON.stringify(donneesVides(version, maintenant), null, 2)}\n`, { flag: 'wx' });
}

function dateCourte(d) {
  const z = (n) => String(n).padStart(2, '0');
  return `${z(d.getDate())}-${z(d.getMonth() + 1)}-${d.getFullYear()}`;
}

// Nom libre à côté de `chemin` : « data (importé le 19-12-2026).json », puis « … 2 », etc.
function nomImporte(chemin, maintenant) {
  const ext = path.extname(chemin);
  const base = path.basename(chemin, ext);
  for (let i = 1; ; i++) {
    const suffixe = i === 1 ? '' : ` ${i}`;
    const candidat = path.join(path.dirname(chemin), `${base} (importé le ${dateCourte(maintenant)}${suffixe})${ext}`);
    if (!fs.existsSync(candidat)) return candidat;
  }
}

// Importe des fichiers choisis par l'utilisateur dans `cible`.
// Renvoie { ok: true, copies: [...], originaux: [{ avant, apres }] } ou { ok: false, erreur }.
// En cas d'erreur, rien n'est laissé à moitié : les copies déjà faites sont retirées et
// aucun original n'est renommé.
function importerFichiers(chemins, cible, maintenant = new Date()) {
  const choisis = {};
  for (const chemin of chemins) {
    let contenu;
    try { contenu = fs.readFileSync(chemin); } catch (err) { return { ok: false, erreur: `Lecture impossible : ${chemin} (${err.message})` }; }
    const nature = natureFichier(contenu.toString('utf8'));
    if (!nature) return { ok: false, erreur: `Ce fichier n'est pas une base de L'Orgue : ${path.basename(chemin)}` };
    if (choisis[nature]) return { ok: false, erreur: `Deux fichiers du même type ont été choisis : ${path.basename(choisis[nature].chemin)} et ${path.basename(chemin)}` };
    choisis[nature] = { chemin, contenu };
  }
  if (!choisis.data) return { ok: false, erreur: 'Il faut au moins le fichier principal (data.json), celui qui contient vos matières et vos formules.' };
  fs.mkdirSync(cible, { recursive: true });
  for (const nature of Object.keys(choisis)) {
    if (fs.existsSync(path.join(cible, `${nature}.json`))) {
      return { ok: false, erreur: `Le dossier prévu contient déjà ${nature}.json : rien n'a été importé, pour ne rien écraser.\n${cible}` };
    }
    if (path.resolve(path.dirname(choisis[nature].chemin)).toLowerCase() === path.resolve(cible).toLowerCase()) {
      return { ok: false, erreur: 'Ces fichiers sont déjà dans le dossier prévu : liez plutôt ce dossier.' };
    }
  }
  const copies = [];
  try {
    for (const [nature, { contenu }] of Object.entries(choisis)) {
      const dest = path.join(cible, `${nature}.json`);
      fs.writeFileSync(dest, contenu, { flag: 'wx' });
      copies.push(dest);
      if (!fs.readFileSync(dest).equals(contenu)) throw new Error(`la copie de ${nature}.json diffère de l'original`);
    }
  } catch (err) {
    for (const c of copies) { try { fs.unlinkSync(c); } catch (_) { /* déjà absent */ } }
    return { ok: false, erreur: `Copie impossible (${err.message}). Rien n'a été importé.` };
  }
  // Copies vérifiées : les originaux sont renommés (jamais supprimés). Un renommage
  // impossible (fichier en lecture seule, clé retirée) n'annule pas l'import.
  const originaux = [];
  for (const { chemin } of Object.values(choisis)) {
    try {
      const apres = nomImporte(chemin, maintenant);
      fs.renameSync(chemin, apres);
      originaux.push({ avant: chemin, apres });
    } catch (_) {
      originaux.push({ avant: chemin, apres: null });
    }
  }
  return { ok: true, copies, originaux };
}

module.exports = { donneesVides, natureFichier, creerBaseVide, importerFichiers, nomImporte };
