#!/usr/bin/env node
// test_lot4_fusion.js — cas de test du lot 4 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §6 « Lot 4 », D9.4).
//
// Même mécanique que test_lot3_resolution_alias.js : les vrais fichiers de src/js/ chargés dans
// un contexte Node, sur les données d'EXEMPLE (app/exemple/), en mémoire ; aucun fichier n'est
// écrit. Chaque cas ajoute à exemple/ une fiche « doublon » et ce qui la cite. Couvre :
//   - la primitive « réécrire un id partout » (annexe A, brouillon de l'éditeur) ;
//   - la fusion avec formules, avec équivalence, avec exercice École, avec ancienne fusion ;
//   - les champs (gardé, complété, réuni, perdu ; quantité hors fusion ; aperçu = écrit) ;
//   - les blocages (exercice citant les deux fiches, deux renvois différents) ;
//   - la transaction (retour arrière si l'ancien id reste quelque part) ;
//   - l'annulation, la fusion bloquée par l'échec de l'archive ;
//   - D9.4 : renommage de mp-xxx, puis modèle vierge collé avec mp-xxx → fiche neuve ;
//   - la migration du lot 4 (deux étapes, rejeu) et le contrôle d'intégrité.
// Usage : node tests/test_lot4_fusion.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');
const { migrer, controler, NOUVEL_ID } = require(path.join(RACINE, 'tests', 'outils', 'migrer_alias_fusion_lot4.js'));

const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
function copie(o) { return JSON.parse(JSON.stringify(o)); }
function chargerApplication(data = lire('data.json'), biblio = lire('bibliotheque.json'), { archive = 200 } = {}) {
  const bouchon = new Proxy(function () {}, { get: () => bouchon, apply: () => bouchon });
  const contexte = {
    console: { log() {}, info() {}, warn() {}, error: console.error, debug() {} },
    window: {}, document: bouchon, localStorage: bouchon, navigator: {},
    crypto: require('crypto').webcrypto,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, structuredClone,
    // Archive forcée du launcher (POST /api/archive) : réponse simulée.
    fetch: async () => ({ ok: archive >= 200 && archive < 300, status: archive }),
  };
  contexte.window = contexte;
  vm.createContext(contexte);
  FICHIERS_APP.forEach((nom) => {
    vm.runInContext(fs.readFileSync(path.join(RACINE, 'src', 'js', nom), 'utf8'), contexte, { filename: nom });
  });
  const app = vm.runInContext('orgueApp()', contexte);
  app.data = app._normaliserDataChargee(copie(data));
  app.biblio = app._normaliserBibliotheque(copie(biblio));
  app.biblioChargee = true;
  app._versionData = 0;
  app.afficherToastAnnulation = () => {};
  return { app, contexte };
}

const erreursDeDepart = (() => { const { app } = chargerApplication(); return new Set(app.validerIntegriteDataAuto().erreurs); })();
const nouvellesErreurs = (app) => app.validerIntegriteDataAuto().erreurs.filter((e) => !erreursDeDepart.has(e));

const resultats = [];
async function cas(nom, fn) {
  try {
    const detail = await fn();
    resultats.push({ nom, ok: true, detail: detail || '' });
  } catch (err) {
    resultats.push({ nom, ok: false, detail: err.message });
  }
}
function verifier(cond, message) { if (!cond) throw new Error(message); }

let n = 0;
function corr(nom, cible, type = 'exacte') {
  n++;
  return {
    id: `corr-test-${String(n).padStart(3, '0')}`, matiere_a_id: null, matiere_a_nom: nom, matiere_b_id: cible,
    matiere_b_nom: `fiche visée par « ${nom} »`, score_similitude: 1, raison: 'test', status: 'confirmed',
    created_at: '2026-11-01T00:00:00.000Z', confirmed_at: '2026-11-01T00:00:00.000Z', confirmed_by: null, type_lien: type,
  };
}
function paire(a, b, status = 'pending_review') {
  n++;
  return { id: `paire-test-${n}`, matiere_a_id: a, matiere_a_nom: `fiche A ${n}`, matiere_b_id: b, matiere_b_nom: `fiche B ${n}`, score_similitude: 0.9, raison: 'test', status, created_at: '2026-11-01T00:00:00.000Z', confirmed_at: null, confirmed_by: null };
}
const res = (app, ing) => {
  app._versionData++;
  const r = app.resoudreIngredient(ing);
  return `${r.etat}:${(r.matiere && r.matiere.id) || (r.reference && r.reference.id) || ''}`;
};
const fiche = (app, id) => app.data.matieres_premieres.find((m) => m.id === id);

// Doublon de « Méthyl dihydrojasmonate » (mp-ex-hedione) : autre nom, autre fournisseur, un
// champ que la fiche gardée n'a pas, une quantité à elle.
function ajouterDoublonHedione(app, extra = {}) {
  const base = copie(fiche(app, 'mp-ex-hedione'));
  const b = {
    ...base, id: 'mp-ex-hedione-bis', nom: 'Hedione®', fournisseur: 'Autre fournisseur', quantite_totale_g: 15,
    limite_ifra_pct: 4, tags: ['jasmin', 'radiant'], alias: ['Hedione Firmenich'], noms_commerciaux: ['Claigeon'], notes: 'Notes du doublon.', ...extra,
  };
  fiche(app, 'mp-ex-hedione').limite_ifra_pct = null;
  fiche(app, 'mp-ex-hedione').tags = ['radiant', 'floral'];
  app.data.matieres_premieres.push(b);
  app._versionData++;
  return b;
}
const instantaneDonnees = (app) => JSON.stringify({ data: app.data, biblio: app.biblio, builder: app.builder.ingredients });

(async () => {
  // -------------------------------------------------------------------------
  // Primitive
  // -------------------------------------------------------------------------
  await cas('Primitive · trouve chaque champ de l\'annexe A, brouillon compris, sans rien écrire', () => {
    const { app } = chargerApplication();
    const id = 'mp-ex-cedre';
    app.data.alias_candidates.push(corr('Cedarwood', id), { ...paire('mp-ex-vetiver', id), alternatives: [{ matiere_id: id, nom: 'x', score: 0.7 }] });
    app.data.matieres_premieres.push({ ...copie(fiche(app, 'mp-ex-musc')), id: 'mp-ex-vieux', nom: 'Vieux', status: 'archived_alias', alias_of_id: id });
    const e = app.data.exercices_ecole[0];
    e.matieres_impact = [{ matiere_id: id, force: null, tenue: null }];
    e.matieres_vecteurs = [id];
    e.matiere_signature_id = id;
    e.accords_accessoires = [{ id: 'acc-1', matieres: [id] }];
    app.data.formules[0].origine_ecole = { roles_matieres: [{ matiere_id: id, role: 'base' }], matiere_signature_id: id };
    app.builder.ingredients = [{ matiere_id: id, matiere_nom: 'Cèdre' }];
    const avant = instantaneDonnees(app);
    const plan = app._planReecritureIdMatiere(id, 'nouvel-id');
    verifier(instantaneDonnees(app) === avant, 'le plan a modifié les données');
    const lieux = plan.reduce((m, x) => ({ ...m, [x.lieu]: (m[x.lieu] || 0) + 1 }), {});
    // ingrédients : Accord fougère (data) ; correspondances : nom libre, paire, alternative ;
    // fiche : alias_of_id ; École : rôle, étape, impact, vecteur, signature, accessoire ;
    // origine_ecole : rôle et signature ; brouillon : 1.
    verifier(lieux.ingredient === 2 && lieux.correspondance === 3 && lieux.fiche === 1 && lieux.ecole === 6 && lieux.origine_ecole === 2 && lieux.brouillon === 1,
      `plan inattendu : ${JSON.stringify(lieux)}`);
    app._appliquerEcritures(plan);
    app._defaireEcritures(plan);
    verifier(instantaneDonnees(app) === avant, 'défaire ne remet pas l\'état d\'avant');
    return JSON.stringify(lieux);
  });

  // -------------------------------------------------------------------------
  // Fusion
  // -------------------------------------------------------------------------
  await cas('Fusion avec formules · fiche supprimée, ingrédients réécrits, nom en alias, champs', async () => {
    const { app } = chargerApplication();
    const b = ajouterDoublonHedione(app);
    app.data.formules[0].ingredients.push({ matiere_id: b.id, matiere_nom: 'Hedione®', poids_g: 1 });
    const ingPerso = app.data.formules[0].ingredients[app.data.formules[0].ingredients.length - 1];
    const apercu = app.apercuFusionFiches('mp-ex-hedione', b.id);
    const qte = fiche(app, 'mp-ex-hedione').quantite_totale_g;
    verifier(await app.fusionnerFiches('mp-ex-hedione', b.id), `fusion refusée : ${app.parametres.fusionErreur}`);
    const a = fiche(app, 'mp-ex-hedione');
    verifier(!fiche(app, b.id), 'la fiche supprimée existe encore');
    verifier(ingPerso.matiere_id === 'mp-ex-hedione', 'ingrédient non réécrit');
    verifier(res(app, { matiere_nom: 'Hedione®' }) === 'stock:mp-ex-hedione', 'le nom de la fiche supprimée ne se résout pas');
    verifier(['Hedione®', 'Hedione Firmenich', 'Claigeon'].every((x) => a.alias.includes(x)), `alias : ${JSON.stringify(a.alias)}`);
    verifier(a.fournisseur === 'Fournisseur exemple', 'la fiche gardée doit gagner');
    verifier(apercu.lignes.find((l) => l.champ === 'fournisseur').etat === 'perdu', 'valeur perdue non montrée');
    verifier(a.limite_ifra_pct === 4 && apercu.lignes.find((l) => l.champ === 'limite_ifra_pct').etat === 'complete', 'champ vide non complété');
    verifier(JSON.stringify(a.tags) === JSON.stringify(['radiant', 'floral', 'jasmin']), `tags : ${JSON.stringify(a.tags)}`);
    verifier(a.quantite_totale_g === qte && !apercu.lignes.some((l) => l.champ === 'quantite_totale_g'), 'la quantité doit rester hors fusion (Q2)');
    verifier(app._occurrencesId(b.id).length === 0, 'ancien id encore présent');
    verifier(nouvellesErreurs(app).length === 0, `nouvelles erreurs : ${nouvellesErreurs(app).join(' ; ')}`);
    verifier(Object.entries(apercu.resultat).every(([k, v]) => JSON.stringify(a[k]) === JSON.stringify(v)), 'l\'aperçu diffère de ce qui est écrit');
    verifier(/fusionnée dans/.test(app.parametres.fusionMessage), 'pas de compte rendu');
    return app.parametres.fusionMessage;
  });

  await cas('Fusion avec équivalence · correspondances réécrites, résolution externe suivie, paire retirée', async () => {
    const { app } = chargerApplication();
    const b = ajouterDoublonHedione(app);
    app.data.alias_candidates.push(corr('Jasmine Absolute', b.id, 'equivalence'), corr('Hedione HC', b.id),
      paire('mp-ex-hedione', b.id), paire(b.id, 'mp-ex-linalol'));
    const ext = { matiere_nom: 'Jasmine Absolute', poids_g: 1 };
    app.biblio.formules[0].ingredients.push(ext);
    verifier(res(app, ext) === `stock:${b.id}`, 'préparation');
    verifier(await app.fusionnerFiches('mp-ex-hedione', b.id), app.parametres.fusionErreur);
    verifier(res(app, ext) === 'stock:mp-ex-hedione' && app.getTypeLienIngredient(ext) === 'equivalence', 'équivalence non suivie');
    verifier(res(app, { matiere_nom: 'Hedione HC' }) === 'stock:mp-ex-hedione', 'exacte non suivie');
    verifier(!app.data.alias_candidates.some((c) => c.matiere_a_id === 'mp-ex-hedione' && c.matiere_b_id === 'mp-ex-hedione'), 'paire gardée ↔ gardée non retirée');
    verifier(app.data.alias_candidates.some((c) => c.matiere_a_id === 'mp-ex-hedione' && c.matiere_b_id === 'mp-ex-linalol'), 'paire avec une 3e fiche non réécrite');
    verifier(!fiche(app, 'mp-ex-hedione').alias.includes('Jasmine Absolute'), 'une substitution ne doit pas devenir un alias');
  });

  await cas('Fusion avec exercice École · rôles, étapes, signature et origine_ecole réécrits', async () => {
    const { app } = chargerApplication();
    const b = { ...copie(fiche(app, 'mp-ex-cedre')), id: 'mp-ex-cedre-bis', nom: 'Cedarwood Virginia', alias: [], noms_commerciaux: [] };
    app.data.matieres_premieres.push(b);
    const e = app.data.exercices_ecole[0];
    e.matieres_roles.find((m) => m.matiere_id === 'mp-ex-cedre').matiere_id = b.id;
    e.matieres_impact.find((m) => m.matiere_id === 'mp-ex-cedre').matiere_id = b.id;
    e.etapes[0].matieres_impliquees = e.etapes[0].matieres_impliquees.map((id) => (id === 'mp-ex-cedre' ? b.id : id));
    e.matiere_signature_id = b.id;
    app.data.formules[0].origine_ecole = { roles_matieres: [{ matiere_id: b.id, role: 'base' }], matiere_signature_id: b.id };
    app._versionData++;
    verifier(await app.fusionnerFiches('mp-ex-cedre', b.id), app.parametres.fusionErreur);
    verifier(e.matieres_roles.some((m) => m.matiere_id === 'mp-ex-cedre') && e.etapes[0].matieres_impliquees.includes('mp-ex-cedre') && e.matiere_signature_id === 'mp-ex-cedre', 'École non réécrite');
    verifier(app.data.formules[0].origine_ecole.roles_matieres[0].matiere_id === 'mp-ex-cedre' && app.data.formules[0].origine_ecole.matiere_signature_id === 'mp-ex-cedre', 'origine_ecole non réécrite');
    verifier(app._occurrencesId(b.id).length === 0, 'ancien id encore présent');
  });

  await cas('Fusion bloquée · un exercice cite les deux fiches ; deux renvois différents', async () => {
    const { app } = chargerApplication();
    const b = { ...copie(fiche(app, 'mp-ex-cedre')), id: 'mp-ex-cedre-bis', nom: 'Cedarwood Virginia', alias: [], noms_commerciaux: [] };
    app.data.matieres_premieres.push(b);
    app.data.exercices_ecole[0].matieres_impact = [{ matiere_id: b.id, force: null, tenue: null }];
    app._versionData++;
    const avant = instantaneDonnees(app);
    verifier(!(await app.fusionnerFiches('mp-ex-cedre', b.id)) && /exercice/.test(app.parametres.fusionErreur), 'exercice : fusion non bloquée');
    verifier(instantaneDonnees(app) === avant, 'données modifiées malgré le blocage');
    app.data.exercices_ecole[0].matieres_impact = [];
    fiche(app, 'mp-ex-cedre').reference_id = 'ref-a';
    b.reference_id = 'ref-b';
    app._versionData++;
    verifier(!(await app.fusionnerFiches('mp-ex-cedre', b.id)) && /références différentes/.test(app.parametres.fusionErreur), 'renvois : fusion non bloquée');
    return app.parametres.fusionErreur;
  });

  await cas('Fusion d\'une fiche archivée par une ancienne fusion · chaîne alias_of_id réécrite', async () => {
    const { app } = chargerApplication();
    const b = ajouterDoublonHedione(app);
    const vieux = { ...copie(fiche(app, 'mp-ex-musc')), id: 'mp-ex-vieux', nom: 'Vieux nom', status: 'archived_alias', alias_of_id: b.id, alias_of_nom: b.nom };
    app.data.matieres_premieres.push(vieux);
    verifier(await app.fusionnerFiches('mp-ex-hedione', b.id), app.parametres.fusionErreur);
    verifier(vieux.alias_of_id === 'mp-ex-hedione' && vieux.alias_of_nom === 'Méthyl dihydrojasmonate', 'chaîne de fusion non réécrite');
  });

  await cas('Brouillon de l\'éditeur ouvert · ses lignes suivent la fusion', async () => {
    const { app } = chargerApplication();
    const b = ajouterDoublonHedione(app);
    app.builder.ingredients = [{ matiere_id: b.id, matiere_nom: 'Hedione®', poids_g: 1 }];
    verifier(await app.fusionnerFiches('mp-ex-hedione', b.id), app.parametres.fusionErreur);
    verifier(app.builder.ingredients[0].matiere_id === 'mp-ex-hedione', 'brouillon non réécrit');
  });

  await cas('Transaction · l\'ancien id reste dans un champ hors annexe A → tout est défait', () => {
    const { app } = chargerApplication();
    const b = ajouterDoublonHedione(app);
    app.data.formules[0].ingredients.push({ matiere_id: b.id, matiere_nom: 'Hedione®', poids_g: 1 });
    app.data.formules[0].champ_inconnu = b.id;
    const avant = instantaneDonnees(app);
    app.hasUnsavedChanges = false;
    const r = app._executerFusion('mp-ex-hedione', b.id);
    verifier(!r.ok && /encore cité/.test(r.erreur), `fusion non refusée : ${r.erreur}`);
    verifier(instantaneDonnees(app) === avant, 'données non remises à l\'identique');
    verifier(fiche(app, b.id) && app.getMatiereById(b.id), 'fiche supprimée non remise');
    verifier(app.hasUnsavedChanges === false && !app.peutAnnulerFusion(), 'rien ne doit être marqué à sauvegarder');
    return r.erreur;
  });

  await cas('Annulation · « Annuler ce geste » remet données, fiche et références à l\'identique', async () => {
    const { app } = chargerApplication();
    const b = ajouterDoublonHedione(app);
    app.data.formules[0].ingredients.push({ matiere_id: b.id, matiere_nom: 'Hedione®', poids_g: 1 });
    app.data.alias_candidates.push(corr('Jasmine Absolute', b.id, 'equivalence'), paire('mp-ex-hedione', b.id), paire('mp-ex-linalol', b.id));
    app.data.exercices_ecole[0].matiere_signature_id = b.id;
    const avant = instantaneDonnees(app);
    const indexB = app.data.matieres_premieres.indexOf(b);
    verifier(await app.fusionnerFiches('mp-ex-hedione', b.id), app.parametres.fusionErreur);
    verifier(app.peutAnnulerFusion(), 'pas d\'annulation proposée');
    app.annulerDerniereFusion();
    verifier(instantaneDonnees(app) === avant, 'état d\'avant non retrouvé');
    verifier(app.data.matieres_premieres.indexOf(b) === indexB && app.getMatiereById(b.id) === b, 'fiche non remise à sa place');
    verifier(res(app, { matiere_nom: 'Jasmine Absolute' }) === `stock:${b.id}`, 'résolution non rétablie');
    verifier(!app.peutAnnulerFusion() && /Annulé/.test(app.parametres.fusionMessage), 'état de l\'annulation');
  });

  await cas('Archive impossible · la fusion n\'a pas lieu, rien ne change', async () => {
    const { app } = chargerApplication(undefined, undefined, { archive: 500 });
    const b = ajouterDoublonHedione(app);
    const avant = instantaneDonnees(app);
    app.hasUnsavedChanges = false;
    verifier(!(await app.fusionnerFiches('mp-ex-hedione', b.id)), 'fusion faite malgré l\'échec de l\'archive');
    verifier(/Archive de sécurité impossible/.test(app.parametres.fusionErreur), `message : ${app.parametres.fusionErreur}`);
    verifier(instantaneDonnees(app) === avant && !app.hasUnsavedChanges && !app.parametres.fusionEnCours, 'données modifiées');
    return app.parametres.fusionErreur;
  });

  await cas('Écran Fusions · choisir une paire ouvre l\'aperçu sans rien fusionner', () => {
    const { app } = chargerApplication();
    app.choisirPaireFusion('mp-ex-hedione', 'mp-ex-linalol');
    verifier(app.apercuFusion() && app.apercuFusion().supprimee.id === 'mp-ex-linalol', 'paire non choisie');
    verifier(fiche(app, 'mp-ex-linalol'), 'rien ne doit être fusionné sans geste');
  });

  // -------------------------------------------------------------------------
  // D9.4 et migration
  // -------------------------------------------------------------------------
  const modeleVierge = () => {
    const texte = fs.readFileSync(path.join(RACINE, 'docs', 'FORMATS_VIERGES.md'), 'utf8');
    const bloc = texte.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1];
    const m = JSON.parse(bloc.replace(/"([a-z]+) \| [^"]*"/g, '"$1"'));
    return { ...m, nom: 'Nouvelle matière collée', type_matiere: 'commerciale', status: 'active' };
  };
  const avecMpXxx = () => {
    const data = lire('data.json');
    const acetate = { ...copie(data.matieres_premieres.find((m) => m.id === 'mp-ex-linalol')), id: 'mp-xxx', nom: 'Acétate de Linalyle', numero_cas: '115-95-7' };
    data.matieres_premieres.push(acetate);
    data.accords[0].ingredients.push({ matiere_id: 'mp-xxx', matiere_nom: 'Acétate de Linalyle', poids_parts: 1, unite: 'parts' });
    data.alias_candidates.push(corr('Linalyl Acetate', 'mp-xxx'));
    const biblio = lire('bibliotheque.json');
    biblio.formules[0].ingredients.push({ matiere_nom: 'Linalyl Acetate', poids_g: 1 });
    return { data, biblio };
  };

  await cas('D9.4 · avant le renommage, le modèle vierge collé retombe sur la fiche mp-xxx', () => {
    const { data, biblio } = avecMpXxx();
    const { app } = chargerApplication(data, biblio);
    app.previewImport(JSON.stringify([modeleVierge()]), 'matieres');
    const p = app.importBatch.previewResults;
    verifier(p.doublons.length === 1 && p.nouvellesEntrees.length === 0, `aperçu : ${p.doublons.length} doublon(s), ${p.nouvellesEntrees.length} nouvelle(s)`);
  });

  await cas('D9.4 · migration mp-xxx, puis modèle vierge collé → fiche neuve', () => {
    const { data, biblio } = avecMpXxx();
    const r = migrer(data, biblio, 'mp-xxx');
    verifier(!r.bloque && !r.rien, r.mesures.bloquants.join(' ; '));
    const c = controler(data, biblio, r.data, r.biblio, r.mesures);
    verifier(c.every((x) => x.ok), c.filter((x) => !x.ok).map((x) => `${x.nom} ${x.detail}`).join(' ; '));
    verifier(r.mesures.ciblesRenommees === 2, `cibles renommées : ${r.mesures.ciblesRenommees} (attendu : l'ingrédient perso et l'externe)`);
    verifier(migrer(r.data, r.biblio, 'mp-xxx').rien, 'rejeu');
    const { app } = chargerApplication(r.data, r.biblio);
    app.previewImport(JSON.stringify([modeleVierge()]), 'matieres');
    const p = app.importBatch.previewResults;
    verifier(p.nouvellesEntrees.length === 1 && p.doublons.length === 0, `aperçu : ${p.doublons.length} doublon(s)`);
    app.confirmerImport();
    const neuve = app.data.matieres_premieres.find((m) => m.nom === 'Nouvelle matière collée');
    verifier(neuve && neuve.id !== 'mp-xxx' && neuve.id !== NOUVEL_ID, `id de la fiche collée : ${neuve && neuve.id}`);
    verifier(app.getMatiereById(NOUVEL_ID).nom === 'Acétate de Linalyle', 'la fiche renommée a changé');
    return `fiche neuve ${neuve.id}`;
  });

  await cas('Migration · étape fusions sur une ancienne fusion, contrôles, rejeu', () => {
    const data = lire('data.json');
    const biblio = lire('bibliotheque.json');
    const vieux = { ...copie(data.matieres_premieres.find((m) => m.id === 'mp-ex-hedione')), id: 'mp-ex-vieux', nom: 'Hedione®', fournisseur: 'Autre', status: 'archived_alias', alias_of_id: 'mp-ex-hedione', alias_of_nom: 'Méthyl dihydrojasmonate', merged_date: '2026-08-22T00:00:00.000Z', noms_commerciaux: ['Claigeon'] };
    data.matieres_premieres.push(vieux);
    data.alias_candidates.push(corr('Hedione®', 'mp-ex-vieux'), paire('mp-ex-hedione', 'mp-ex-vieux', 'confirmed'));
    biblio.formules[0].ingredients.push({ matiere_nom: 'Hedione®', poids_g: 1 });
    const r = migrer(data, biblio, 'fusions');
    verifier(!r.bloque && r.mesures.fusions.length === 1, r.mesures.bloquants.join(' ; '));
    const c = controler(data, biblio, r.data, r.biblio, r.mesures);
    verifier(c.every((x) => x.ok), c.filter((x) => !x.ok).map((x) => `${x.nom} ${x.detail}`).join(' ; '));
    const f = r.mesures.fusions[0];
    verifier(f.nomsAjoutes.join('|') === 'Hedione®|Claigeon', `noms : ${f.nomsAjoutes}`);
    verifier(f.candidatsRetires.length === 1 && f.lignes.find((l) => l.champ === 'fournisseur').etat === 'perdu', 'rapport');
    verifier(r.data.alias_candidates.find((x) => x.matiere_a_nom === 'Hedione®').matiere_b_id === 'mp-ex-hedione', 'correspondance non réécrite');
    verifier(migrer(r.data, r.biblio, 'fusions').rien, 'rejeu');
  });

  await cas('Intégrité · un id de l\'École qui ne mène à aucune fiche est une erreur', () => {
    const { app } = chargerApplication();
    app.data.exercices_ecole[0].matiere_signature_id = 'mp-inexistant';
    const e = nouvellesErreurs(app);
    verifier(e.length === 1 && /introuvable/.test(e[0]), `erreurs : ${e.join(' ; ')}`);
    return e[0];
  });

  await cas('Intégrité · exemple/ tel quel : aucune erreur nouvelle', () => {
    const { app } = chargerApplication();
    const r = app.validerIntegriteDataAuto();
    verifier(nouvellesErreurs(app).length === 0, 'erreurs');
    return `statut ${r.statut} (de départ : ${[...erreursDeDepart].join(' ; ')})`;
  });

  const largeur = Math.max(...resultats.map((r) => r.nom.length));
  resultats.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.nom.padEnd(largeur)}${r.detail ? `  — ${r.detail}` : ''}`));
  const echecs = resultats.filter((r) => !r.ok).length;
  console.log(`\n${resultats.length - echecs} / ${resultats.length} cas conformes.`);
  process.exit(echecs ? 1 : 0);
})();
