#!/usr/bin/env node
// test_lot6_correspondance.js — cas de test du lot 6 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §6 « Lot 6 », D3, Q4).
//
// Même mécanique que les tests des lots 3 à 5 : les vrais fichiers de src/js/ dans un contexte
// Node, sur les données d'EXEMPLE (app/exemple/), en mémoire ; aucun fichier n'est écrit.
// exemple/ n'a aucun nom non référencé : chaque cas ajoute « Orange Blossom Absolute » à une
// formule personnelle et à une formule de la bibliothèque. Couvre :
//   - « Correspondance » vers une fiche → alias ; nom porté ailleurs → pas d'alias ;
//     vers une référence → rien d'écrit ; « Substitution » → jamais d'alias ;
//   - « Créer et lier » ; l'annulation qui retire les alias ;
//   - « Laisser tel quel » : résolution inchangée, compteurs, liste, « Reprendre »,
//     annulation, décision posée ensuite, mode groupe, intégrité ;
//   - les phrases des gestes, le toast hors de iv. Correspondances.
// Usage : node tests/test_lot6_correspondance.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');
const NOM = 'Orange Blossom Absolute';

const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
const copie = (o) => JSON.parse(JSON.stringify(o));
function chargerApplication() {
  const bouchon = new Proxy(function () {}, { get: () => bouchon, apply: () => bouchon });
  const contexte = {
    console: { log() {}, info() {}, warn() {}, error: console.error, debug() {} },
    window: {}, document: bouchon, localStorage: bouchon, navigator: {},
    crypto: require('crypto').webcrypto,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, structuredClone,
  };
  contexte.window = contexte;
  vm.createContext(contexte);
  FICHIERS_APP.forEach((nom) => {
    vm.runInContext(fs.readFileSync(path.join(RACINE, 'src', 'js', nom), 'utf8'), contexte, { filename: nom });
  });
  const app = vm.runInContext('orgueApp()', contexte);
  app.data = app._normaliserDataChargee(lire('data.json'));
  app.biblio = app._normaliserBibliotheque(lire('bibliotheque.json'));
  app.biblioChargee = true;
  app._versionData = 0;
  app.toasts = [];
  app.afficherToastAnnulation = (message, annuler) => { app.toasts.push({ message, annuler }); };
  app.currentScreen = 'correspondances';
  return app;
}
// Un nom non référencé dans une formule personnelle et une formule de la bibliothèque.
function avecNomLibre(app, nom = NOM) {
  app.data.formules[0].ingredients.push({ matiere_id: null, matiere_nom: nom, poids_g: 1 });
  app.biblio.formules[0].ingredients.push({ matiere_nom: nom, poids_g: 1 });
  app._versionData++;
  return { perso: app.data.formules[0].ingredients.at(-1), externe: app.biblio.formules[0].ingredients.at(-1) };
}
const erreursDeDepart = new Set(chargerApplication().validerIntegriteDataAuto().erreurs);
const etat = (app, ing) => { app._versionData++; const r = app.resoudreIngredient(ing); return `${r.etat}:${(r.matiere && r.matiere.id) || (r.reference && r.reference.id) || ''}`; };
const fiche = (app, id) => app.data.matieres_premieres.find((m) => m.id === id);
const instantane = (app) => JSON.stringify({ d: app.data, b: app.biblio });

const resultats = [];
function cas(nom, fn) {
  try { resultats.push({ nom, ok: true, detail: fn() || '' }); } catch (err) { resultats.push({ nom, ok: false, detail: err.message }); }
}
function verifier(cond, message) { if (!cond) throw new Error(message); }

cas('Correspondance vers une fiche → le nom devient un alias, les deux formules en stock', () => {
  const app = chargerApplication();
  const { perso, externe } = avecNomLibre(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('mp-ex-rose', 0.4, 'exacte');
  verifier(fiche(app, 'mp-ex-rose').alias.includes(NOM), 'alias non écrit');
  verifier(perso.matiere_id === 'mp-ex-rose' && etat(app, externe) === 'stock:mp-ex-rose', 'résolution');
  verifier(app.data.alias_candidates.some((c) => c.matiere_a_nom === NOM && c.status === 'confirmed' && c.matiere_b_id === 'mp-ex-rose'), 'enregistrement');
  verifier(/Nouvel alias de « Rose » : « Orange Blossom Absolute »/.test(app.correspondance.dernierResultat), app.correspondance.dernierResultat);
  verifier(app.toasts.length === 0, 'pas de toast sur iv. Correspondances');
  return app.correspondance.dernierResultat;
});

cas('Correspondance d\'un nom porté par une autre matière → pas d\'alias, dit dans le compte rendu', () => {
  const app = chargerApplication();
  avecNomLibre(app);
  fiche(app, 'mp-ex-hedione').noms_commerciaux = [NOM];
  // Le nom est alors résolu par l'étape 3 : on force la popup quand même.
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('mp-ex-rose', null, 'exacte');
  verifier(!(fiche(app, 'mp-ex-rose').alias || []).includes(NOM), 'alias écrit malgré l\'unicité');
  verifier(/n'est pas devenu un alias : ce nom est déjà porté par Méthyl dihydrojasmonate/.test(app.correspondance.dernierResultat), app.correspondance.dernierResultat);
});

cas('Substitution → jamais d\'alias ; vocabulaire « Substitution »', () => {
  const app = chargerApplication();
  const { externe } = avecNomLibre(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('mp-ex-rose', null, 'equivalence');
  verifier(!(fiche(app, 'mp-ex-rose').alias || []).includes(NOM), 'alias écrit pour une substitution');
  verifier(etat(app, externe) === 'stock:mp-ex-rose' && app.getTypeLienIngredient(externe) === 'equivalence', 'résolution');
  verifier(/^Substitution : /.test(app.correspondance.dernierResultat), app.correspondance.dernierResultat);
});

cas('Correspondance vers une référence → rien d\'écrit dans la bibliothèque, ni alias', () => {
  const app = chargerApplication();
  const { externe } = avecNomLibre(app);
  const avant = JSON.stringify(app.biblio.matieres);
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('ref-ex-neroli', null, 'exacte');
  verifier(JSON.stringify(app.biblio.matieres) === avant, 'référence modifiée');
  verifier(etat(app, externe) === 'bibliotheque:ref-ex-neroli', 'résolution');
  verifier(app.nomsCorrespondancesExactesReference('ref-ex-neroli').some((c) => c.matiere_a_nom === NOM), 'zone Alias de la référence');
});

cas('Créer et lier : nom différent → alias de la nouvelle fiche ; même nom → pas d\'alias', () => {
  const app = chargerApplication();
  avecNomLibre(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.correspondance.nouvelleFicheNom = 'Absolue de fleur d\'oranger';
  app.creerFicheEtCorrespondre();
  const f = app.data.matieres_premieres.find((m) => m.nom === 'Absolue de fleur d\'oranger');
  verifier(f && JSON.stringify(f.alias) === JSON.stringify([NOM]), `alias : ${JSON.stringify(f && f.alias)}`);
  const app2 = chargerApplication();
  avecNomLibre(app2);
  app2.ouvrirPopupCorrespondance(NOM);
  app2.creerFicheEtCorrespondre();
  const f2 = app2.data.matieres_premieres.find((m) => m.nom === NOM);
  verifier(f2 && !(f2.alias || []).length, `alias : ${JSON.stringify(f2 && f2.alias)}`);
});

cas('Annuler une correspondance → alias, enregistrement et ingrédients comme avant', () => {
  const app = chargerApplication();
  avecNomLibre(app);
  const avant = instantane(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('mp-ex-rose', 0.4, 'exacte');
  app.annulerDerniereCorrespondance();
  verifier(instantane(app) === avant, 'état d\'avant non retrouvé');
});

cas('Laisser tel quel : résolution inchangée, sort des compteurs, entre dans la liste', () => {
  const app = chargerApplication();
  const { perso, externe } = avecNomLibre(app);
  verifier(app.getNbMatieresNonReferencees() === 1 && app.getNbIngredientsNonReferences(app.data.formules[0]) === 1, 'préparation');
  app.ouvrirPopupCorrespondance(NOM);
  app.laisserTelQuel();
  const e = app.data.alias_candidates.at(-1);
  verifier(e.status === 'ignored' && e.matiere_a_id === null && e.matiere_a_nom === NOM && !e.matiere_b_id && !e.reference_b_id && !e.type_lien, JSON.stringify(e));
  verifier(etat(app, perso) === 'libre:' && etat(app, externe) === 'libre:', 'la résolution a changé');
  verifier(app.getNbMatieresNonReferencees() === 0, 'toujours dans la liste');
  verifier(app.getNbIngredientsNonReferences(app.data.formules[0]) === 0 && app.getNbIngredientsNonReferences(app.biblio.formules[0]) === 0, 'toujours compté dans les formules');
  const l = app.getNomsLaissesTelQuel();
  verifier(l.length === 1 && l[0].nom === NOM && l[0].count === 2 && l[0].nbFormules === 2, JSON.stringify(l));
  const r = app.validerIntegriteDataAuto();
  verifier(r.erreurs.filter((x) => !erreursDeDepart.has(x)).length === 0 && r.avertissements.length === 0, `intégrité : ${r.avertissements.join(' ; ')}`);
  verifier(app.validerPhase3Complet().erreurs.every((x) => !/status="ignored"/.test(x)), 'statut refusé');
  return app.correspondance.dernierResultat;
});

cas('Laisser tel quel : « Annuler ce geste », puis « Reprendre »', () => {
  const app = chargerApplication();
  avecNomLibre(app);
  const avant = instantane(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.laisserTelQuel();
  app.annulerDerniereCorrespondance();
  verifier(instantane(app) === avant && app.getNbMatieresNonReferencees() === 1, 'annulation');
  app.ouvrirPopupCorrespondance(NOM);
  app.laisserTelQuel();
  app.reprendreNomLaisse(app.getNomsLaissesTelQuel()[0].id);
  verifier(instantane(app) === avant && app.getNbMatieresNonReferencees() === 1 && app.getNomsLaissesTelQuel().length === 0, 'reprise');
});

cas('Décision posée sur un nom laissé tel quel : l\'enregistrement `ignored` part, l\'annulation le remet', () => {
  const app = chargerApplication();
  const { externe } = avecNomLibre(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.laisserTelQuel();
  const apresLaisser = instantane(app);
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('mp-ex-rose', null, 'equivalence');
  verifier(!app.data.alias_candidates.some((c) => c.status === 'ignored') && etat(app, externe) === 'stock:mp-ex-rose', 'ignored non retiré');
  app.annulerDerniereCorrespondance();
  verifier(instantane(app) === apresLaisser, 'ignored non remis à sa place');
});

cas('Mode groupe : Laisser tel quel s\'applique à chaque nom du groupe', () => {
  const app = chargerApplication();
  avecNomLibre(app);
  avecNomLibre(app, 'Neroli Bigarade');
  app.ouvrirPopupCorrespondance(NOM);
  app.correspondance.nomsGroupe = [NOM, 'Neroli Bigarade'];
  app.laisserTelQuel();
  verifier(app.getNbMatieresNonReferencees() === 0 && app.getNomsLaissesTelQuel().length === 2, 'groupe');
  verifier(/^2 noms laissés tels quels/.test(app.correspondance.dernierResultat), app.correspondance.dernierResultat);
});

cas('Phrases des gestes, avec les vrais noms', () => {
  const app = chargerApplication();
  app.ouvrirPopupCorrespondance(NOM);
  const rose = fiche(app, 'mp-ex-rose');
  const neroli = app.biblio.matieres.find((m) => m.id === 'ref-ex-neroli');
  const c = app.effetGesteCorrespondance(rose, 'exacte');
  const s = app.effetGesteCorrespondance(neroli, 'equivalence');
  verifier(c === '« Orange Blossom Absolute » devient un autre nom de Rose. La formule affichera Rose.', c);
  verifier(s === 'Le nom reste « Orange Blossom Absolute », avec un lien vers Néroli (bibliothèque), qui le remplace.', s);
  return `${c} / ${s}`;
});

cas('Hors de iv. Correspondances : toast d\'annulation, qui défait le geste', () => {
  const app = chargerApplication();
  avecNomLibre(app);
  const avant = instantane(app);
  app.currentScreen = 'formule_detail';
  app.ouvrirPopupCorrespondance(NOM);
  app.choisirCorrespondance('mp-ex-rose', null, 'exacte');
  verifier(app.toasts.length === 1 && /Correspondance/.test(app.toasts[0].message), 'pas de toast');
  app.toasts[0].annuler();
  verifier(instantane(app) === avant, 'le toast n\'annule pas');
});

const largeur = Math.max(...resultats.map((r) => r.nom.length));
resultats.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.nom.padEnd(largeur)}${r.detail ? `  — ${r.detail}` : ''}`));
const echecs = resultats.filter((r) => !r.ok).length;
console.log(`\n${resultats.length - echecs} / ${resultats.length} cas conformes.`);
process.exit(echecs ? 1 : 0);
