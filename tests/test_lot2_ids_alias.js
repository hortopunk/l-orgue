#!/usr/bin/env node
// test_lot2_ids_alias.js — cas de test du lot 2 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §4 « Cas de test », §6 « Lot 2 »).
//
// Charge les vrais fichiers de src/js/ dans un contexte Node (même mécanique que
// outils/ sur les données d'EXEMPLE (app/exemple/), en
// mémoire : aucun fichier n'est écrit. Couvre :
//   - D9.2 (import collé) : id inconnu → id neuf ; fiche recollée → même id, liens intacts ;
//     id d'un autre créateur ou d'une autre composition → élément neuf ; externe → bibliothèque ;
//     matiere_id d'une formule personnelle gardés ;
//   - D9.3 (références) : id `ref-` de la source gardé, fiche sans id signalée, réimport stable ;
//   - alias : lecture alias ∪ noms_commerciaux, écriture de l'import B.7 dans `alias`,
//     répartition à l'enregistrement de la fiche ;
//   - contrôle d'intégrité : `ok` sur l'exemple, unicité des id entre les deux fichiers.
// Usage : node tests/test_lot2_ids_alias.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');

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
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
  app.data = app._normaliserDataChargee(lire('data.json'));
  app.biblio = app._normaliserBibliotheque(lire('bibliotheque.json'));
  app.biblioChargee = true;
  app._versionData = 0;
  return { app, contexte };
}

// exemple/ n'est pas « ok » au départ : « Accord
// fougère » porte version_label sans parent_id, et ses externes portent des matiere_id
// (règle du format des données). Les cas vérifient donc qu'aucune NOUVELLE erreur n'apparaît.
const erreursDeDepart = (() => { const { app } = chargerApplication(); return new Set(app.validerIntegriteDataAuto().erreurs); })();
const nouvellesErreurs = (app) => app.validerIntegriteDataAuto().erreurs.filter((e) => !erreursDeDepart.has(e));
// Externe recollé « propre » : sans matiere_id (bibliotheque.json n'en porte pas).
const sansLiens = (f) => ({ ...copie(f), ingredients: f.ingredients.map((i) => ({ ...i, matiere_id: null })) });

const resultats = [];
function cas(nom, fn) {
  try {
    const detail = fn();
    resultats.push({ nom, ok: true, detail: detail || '' });
  } catch (err) {
    resultats.push({ nom, ok: false, detail: err.message });
  }
}
function verifier(cond, message) { if (!cond) throw new Error(message); }
const copie = (o) => JSON.parse(JSON.stringify(o));

// Colle `items` dans l'onglet `type` (aperçu puis confirmation), comme l'écran Importer.
function coller(app, type, items) {
  app._versionData++;
  app.previewImport(JSON.stringify(items), type);
  const apercu = copie(app.importBatch.previewResults);
  if (app.importBatch.confirmationPending) app.confirmerImport();
  app._versionData++;
  return apercu;
}

// Résolution de tous les ingrédients (état, cible, nom affiché) : « liens intacts ».
function resolutions(app) {
  const r = [];
  [...app.data.accords, ...app.data.formules, ...app.biblio.accords, ...app.biblio.formules].forEach((f) => (f.ingredients || []).forEach((ing, i) => {
    const x = app.resoudreIngredient(ing);
    r.push(`${f.id}/${i}:${x.etat}:${(x.matiere && x.matiere.id) || (x.reference && x.reference.id) || ''}:${app.ligneIngredient(ing).nom}`);
  }));
  return r.join('\n');
}

// ---------------------------------------------------------------------------
// D9.2 — import collé
// ---------------------------------------------------------------------------
cas('D9.2 · fiche recollée avec un prix modifié → même id, liens intacts', () => {
  const { app } = chargerApplication();
  const avant = resolutions(app);
  const fiche = copie(app.getMatiereById('mp-ex-bergamote'));
  const n = app.data.matieres_premieres.length;
  const apercu = coller(app, 'matieres', [{ ...fiche, cout_par_gramme: 0.42 }]);
  verifier(apercu.doublons.length === 1 && apercu.nouvellesEntrees.length === 0, 'devait être un doublon');
  verifier(app.data.matieres_premieres.length === n, 'une fiche a été ajoutée');
  verifier(app.getMatiereById('mp-ex-bergamote').cout_par_gramme === 0.42, 'prix non mis à jour');
  verifier(resolutions(app) === avant, 'résolution des ingrédients changée');
  return 'mp-ex-bergamote, 0.18 → 0.42';
});

cas('D9.2 · matière collée avec un id qui ne correspond à rien → id neuf', () => {
  const { app } = chargerApplication();
  coller(app, 'matieres', [{ id: 'mp-inconnu', nom: 'Matière collée inconnue' }]);
  const m = app.data.matieres_premieres.find((x) => x.nom === 'Matière collée inconnue');
  verifier(m, 'matière non créée');
  verifier(m.id !== 'mp-inconnu', `id collé gardé (${m.id})`);
  verifier(!app.getMatiereById('mp-inconnu'), 'mp-inconnu existe');
  return m.id;
});

cas('D9.2 · accord personnel collé avec l\'id d\'un autre (autre composition) → nouvel accord, id neuf', () => {
  const { app } = chargerApplication();
  const original = copie(app.data.accords.find((a) => a.id === 'acc-ex-chypre'));
  const n = app.data.accords.length;
  const colle = { ...copie(original), ingredients: original.ingredients.slice(0, 2) };
  const apercu = coller(app, 'accords', [colle]);
  verifier(apercu.nouvellesEntrees.length === 1 && apercu.doublons.length === 0, 'devait être nouveau');
  verifier((apercu.notes || []).some((t) => t.includes('acc-ex-chypre') && t.includes('autre composition')), 'note absente');
  verifier(app.data.accords.length === n + 1, 'accord non ajouté');
  const neuf = app.data.accords[app.data.accords.length - 1];
  verifier(neuf.id !== 'acc-ex-chypre', 'id collé gardé');
  verifier(JSON.stringify(app.data.accords.find((a) => a.id === 'acc-ex-chypre')) === JSON.stringify(original), 'accord existant modifié');
  verifier(neuf.ingredients.every((i, k) => i.matiere_id === colle.ingredients[k].matiere_id), 'matiere_id non gardés');
  return `${neuf.id} (matiere_id gardés : ${neuf.ingredients.map((i) => i.matiere_id).join(', ')})`;
});

cas('D9.2 · accord personnel recollé (même composition, notes changées) → même id', () => {
  const { app } = chargerApplication();
  const original = copie(app.data.accords.find((a) => a.id === 'acc-ex-chypre'));
  const n = app.data.accords.length;
  const apercu = coller(app, 'accords', [{ ...original, notes: 'Recollé' }]);
  verifier(apercu.doublons.length === 1, 'devait être un doublon');
  verifier(app.data.accords.length === n, 'accord ajouté');
  verifier(app.data.accords.find((a) => a.id === 'acc-ex-chypre').notes === 'Recollé', 'notes non mises à jour');
});

cas('D9.2 · accord externe collé avec l\'id d\'un accord d\'un autre créateur (cas Tabac / Tulipe) → bibliothèque, id neuf', () => {
  const { app } = chargerApplication();
  const original = copie(app.biblio.accords.find((a) => a.id === 'bib-acc-ex-poudre'));
  const nData = app.data.accords.length;
  const nBib = app.biblio.accords.length;
  const colle = { ...copie(original), createur: 'Autre créateur', ingredients: [
    { matiere_id: null, matiere_nom: 'Iris', poids_g: 1, original_reference: 'IRIS' },
    { matiere_id: null, matiere_nom: 'Vétiver', poids_g: 1, original_reference: 'VETIVER' },
  ] };
  const apercu = coller(app, 'accords', [colle]);
  verifier(apercu.nouvellesEntrees.length === 1, 'devait être nouveau');
  verifier((apercu.notes || []).some((t) => t.includes('autre créateur')), 'note « autre créateur » absente');
  verifier(app.data.accords.length === nData, 'rangé dans data.json');
  verifier(app.biblio.accords.length === nBib + 1, 'non rangé dans la bibliothèque');
  const neuf = app.biblio.accords[nBib];
  verifier(neuf.id !== 'bib-acc-ex-poudre' && neuf.origin === 'bibliotheque' && neuf.nom === original.nom, 'id, origine ou nom inattendu');
  verifier(JSON.stringify(app.biblio.accords.find((a) => a.id === 'bib-acc-ex-poudre')) === JSON.stringify(original), 'accord existant modifié');
  verifier(nouvellesErreurs(app).length === 0, `nouvelles erreurs d'intégrité : ${nouvellesErreurs(app).join(' ; ')}`);
  // Recollé tel quel : retrouvé par le nom ET le créateur, plus d'id neuf.
  const apercu2 = coller(app, 'accords', [colle]);
  verifier(apercu2.doublons.length === 1 && app.biblio.accords.length === nBib + 1, 'recollage : doublon attendu');
  verifier(apercu2.doublons[0].avant.id === neuf.id, 'recollage : mauvais accord retrouvé');
  return neuf.id;
});

cas('D9.2 · accord externe recollé (même créateur, même composition) → mis à jour dans la bibliothèque', () => {
  const { app } = chargerApplication();
  const original = copie(app.biblio.accords.find((a) => a.id === 'bib-acc-ex-poudre'));
  const nBib = app.biblio.accords.length;
  const apercu = coller(app, 'accords', [{ ...sansLiens(original), notes: 'Recollé' }]);
  verifier(apercu.doublons.length === 1, `doublon attendu : ${JSON.stringify(apercu.validationErrors)}`);
  verifier(app.biblio.accords.length === nBib, 'accord ajouté');
  const a = app.biblio.accords.find((x) => x.id === 'bib-acc-ex-poudre');
  verifier(a.notes === 'Recollé' && a.origin === 'bibliotheque', 'non mis à jour');
});

cas('D9.2 · accord externe collé avec des matiere_id → refusé (aucun lien perdu)', () => {
  const { app } = chargerApplication();
  const apercu = coller(app, 'accords', [{ nom: 'Externe lié', origin: 'bibliotheque', ingredients: [{ matiere_id: 'mp-ex-rose', matiere_nom: 'Rose', poids_g: 1 }] }]);
  verifier(apercu.validationErrors.length === 1 && apercu.validationErrors[0].includes('matiere_id'), 'erreur attendue');
  verifier(!app.biblio.accords.some((a) => a.nom === 'Externe lié') && !app.data.accords.some((a) => a.nom === 'Externe lié'), 'importé malgré tout');
});

// ---------------------------------------------------------------------------
// D9.3 — références
// ---------------------------------------------------------------------------
function importerReferences(app, fiches) {
  app.previewImportReferences(JSON.stringify(fiches));
  const apercu = copie(app.importBatch.importReferences);
  if (app.importBatch.confirmationPending) app.confirmerImportReferences();
  app._versionData++;
  return apercu;
}

cas('D9.3 · fiche de source avec id ref- → référence créée avec cet id', () => {
  const { app } = chargerApplication();
  importerReferences(app, [{ id: 'ref-pn-5392-40-5', nom: 'Citral', numero_cas: '5392-40-5' }]);
  verifier(app.getReferenceById('ref-pn-5392-40-5'), 'référence absente ou id changé');
});

cas('D9.3 · fiche de source sans id ref- → signalée, non créée', () => {
  const { app } = chargerApplication();
  const n = app.biblio.matieres.length;
  const apercu = importerReferences(app, [{ nom: 'Sans id', numero_cas: '1-11-1' }, { id: 'mp-xxx', nom: 'Id de modèle', numero_cas: '2-22-2' }]);
  verifier(app.biblio.matieres.length === n, 'une référence a été créée');
  verifier(apercu.ignorees.length === 2 && apercu.ignorees.every((x) => x.precision.includes('ref-')), 'non signalées');
});

cas('D9.3 · réimport de la bibliothèque → mêmes id ref-, résolution identique', () => {
  const { app } = chargerApplication();
  const avant = resolutions(app);
  const ids = app.biblio.matieres.map((r) => r.id).join(',');
  const apercu = importerReferences(app, copie(app.biblio.matieres));
  verifier(apercu.creees.length === 0 && apercu.alias.length === 0, 'réimport : créations ou alias');
  verifier(app.biblio.matieres.map((r) => r.id).join(',') === ids, 'id changés');
  verifier(resolutions(app) === avant, 'résolution changée');
  return `${apercu.ignorees.length} ignorées`;
});

// ---------------------------------------------------------------------------
// Alias
// ---------------------------------------------------------------------------
cas('Alias · import B.7 : même CAS, autre nom → écrit dans alias (pas dans noms_commerciaux)', () => {
  const { app } = chargerApplication();
  const ref = app.getReferenceById('ref-ex-neroli');
  const ncAvant = JSON.stringify(ref.noms_commerciaux);
  const apercu = importerReferences(app, [{ id: 'ref-ex-neroli-bis', nom: 'Neroli Oil Tunisia', numero_cas: '8016-38-4' }]);
  verifier(apercu.alias.length === 1, 'alias non proposé');
  verifier(ref.alias.includes('Neroli Oil Tunisia'), 'non écrit dans alias');
  verifier(JSON.stringify(ref.noms_commerciaux) === ncAvant, 'noms_commerciaux modifié');
  // Réimport : le nom est déjà connu (lu dans alias).
  const apercu2 = importerReferences(app, [{ id: 'ref-ex-neroli-bis', nom: 'Neroli Oil Tunisia', numero_cas: '8016-38-4' }]);
  verifier(apercu2.alias.length === 0 && apercu2.ignorees.length === 1, 'réimport : alias en double');
});

cas('Alias · lecture alias ∪ noms_commerciaux (fiche, recherche, matching)', () => {
  const { app, contexte } = chargerApplication();
  const m = app.getMatiereById('mp-ex-hedione');
  m.alias = ['Hedione'];
  m.noms_commerciaux = ['hédione', 'Kharismal'];
  const liste = contexte.aliasDeMatiere(m);
  verifier(JSON.stringify(liste) === JSON.stringify(['Hedione', 'Kharismal']), `union : ${JSON.stringify(liste)}`);
  verifier(JSON.stringify(app.getFicheTechnique(m).noms_commerciaux) === JSON.stringify(liste), 'fiche');
  const noms = app._nomsComparablesMatiere(m);
  verifier(noms.includes('Hedione') && noms.includes('Kharismal'), 'matching');
});

cas('Alias · enregistrement de la fiche : retrait des deux champs, ajout dans les deux, collision non copiée', () => {
  const { app } = chargerApplication();
  const m = app.getMatiereById('mp-ex-hedione');
  m.alias = ['Hedione', 'Claigeon'];
  m.noms_commerciaux = ['Hedione', 'Claigeon', 'Nom porté ailleurs'];
  const r = app._repartirAutresNoms(m, ['hedione', 'Nom porté ailleurs', 'Kharismal']);
  verifier(JSON.stringify(r.alias) === JSON.stringify(['hedione', 'Kharismal']), `alias : ${JSON.stringify(r.alias)}`);
  verifier(JSON.stringify(r.noms_commerciaux) === JSON.stringify(['hedione', 'Nom porté ailleurs', 'Kharismal']), `noms_commerciaux : ${JSON.stringify(r.noms_commerciaux)}`);
});

// ---------------------------------------------------------------------------
// Intégrité
// ---------------------------------------------------------------------------
cas('Intégrité · exemple/ : aucune erreur nouvelle après tous les gestes du lot', () => {
  const { app } = chargerApplication();
  coller(app, 'matieres', [{ ...copie(app.getMatiereById('mp-ex-bergamote')), cout_par_gramme: 0.42 }, { id: 'mp-inconnu', nom: 'Inconnue' }]);
  coller(app, 'accords', [{ ...sansLiens(app.biblio.accords[0]), createur: 'Autre', ingredients: [{ matiere_nom: 'Iris', poids_g: 1 }] }]);
  importerReferences(app, [{ id: 'ref-ex-neroli-bis', nom: 'Neroli Oil Tunisia', numero_cas: '8016-38-4' }, { nom: 'Sans id' }]);
  const r = app.validerIntegriteDataAuto();
  verifier(nouvellesErreurs(app).length === 0, nouvellesErreurs(app).join(' ; '));
  return `statut ${r.statut} (de départ : ${[...erreursDeDepart].join(' ; ') || 'aucune erreur'})`;
});

cas('Intégrité · un id présent dans les deux fichiers → erreur', () => {
  const { app } = chargerApplication();
  app.biblio.accords.push({ ...copie(app.biblio.accords[0]), id: 'acc-ex-chypre' });
  const r = app.validerIntegriteDataAuto();
  verifier(r.statut === 'fail' && r.erreurs.some((e) => e.includes('acc-ex-chypre')), r.statut);
});

const largeur = Math.max(...resultats.map((r) => r.nom.length));
resultats.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.nom.padEnd(largeur)}${r.detail ? `  — ${r.detail}` : ''}`));
const echecs = resultats.filter((r) => !r.ok).length;
console.log(`\n${resultats.length - echecs} / ${resultats.length} cas conformes.`);
console.log('Non couvert ici : « modèle vierge collé avec mp-xxx → fiche neuve », qui suppose le renommage de mp-xxx (D9.4, lot 4).');
process.exit(echecs ? 1 : 0);
