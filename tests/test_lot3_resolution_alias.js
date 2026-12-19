#!/usr/bin/env node
// test_lot3_resolution_alias.js — cas de test du lot 3 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §6 « Lot 3 »).
//
// Même mécanique que test_lot2_ids_alias.js : les vrais fichiers de src/js/ chargés dans un
// contexte Node, sur les données d'EXEMPLE (app/exemple/), en mémoire ; aucun fichier
// n'est écrit. exemple/ n'a aucune correspondance : chaque cas pose les siennes. Couvre :
//   - l'ordre de résolution en 6 étapes, lien cassé compris ;
//   - la règle déterministe d'un nom à plusieurs correspondances ;
//   - la fonction d'unicité (porteursDuNom) ;
//   - D1 option A : zone « Alias » d'une référence, « Ajouter à mon stock » et son annulation ;
//   - la migration du lot 3 (Q5, exactes → alias, collision, rejeu) ;
//   - le contrôle d'intégrité : aucune erreur nouvelle.
// Usage : node tests/test_lot3_resolution_alias.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');
const { migrer, controler } = require(path.join(RACINE, 'tests', 'outils', 'migrer_alias_fusion_lot3.js'));

const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
function chargerApplication(data = lire('data.json'), biblio = lire('bibliotheque.json')) {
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
  app.data = app._normaliserDataChargee(copie(data));
  app.biblio = app._normaliserBibliotheque(copie(biblio));
  app.biblioChargee = true;
  app._versionData = 0;
  // Bouchons d'écran : les gestes testés ouvrent une fiche et un toast.
  app.ouvrirDetailMatiere = () => {};
  app.ouvrirDetailReference = () => {};
  app.afficherToastAnnulation = (message, annuler) => { app._dernierAnnuler = annuler; };
  return { app, contexte };
}

const erreursDeDepart = (() => { const { app } = chargerApplication(); return new Set(app.validerIntegriteDataAuto().erreurs); })();
const nouvellesErreurs = (app) => app.validerIntegriteDataAuto().erreurs.filter((e) => !erreursDeDepart.has(e));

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
function copie(o) { return JSON.parse(JSON.stringify(o)); }

let n = 0;
// Correspondance confirmée nom libre → fiche (`mp-…`) ou référence (`ref-…`).
function corr(nom, cible, type = 'exacte', date = '2026-11-01T00:00:00.000Z') {
  n++;
  return {
    id: `corr-test-${String(n).padStart(3, '0')}`, matiere_a_id: null, matiere_a_nom: nom,
    ...(cible.startsWith('ref-') ? { reference_b_id: cible } : { matiere_b_id: cible }),
    matiere_b_nom: cible, score_similitude: 1, raison: 'test', status: 'confirmed',
    created_at: date, confirmed_at: date, confirmed_by: null, type_lien: type,
  };
}
const res = (app, ing) => {
  app._versionData++;
  const r = app.resoudreIngredient(ing);
  return `${r.etat}:${(r.matiere && r.matiere.id) || (r.reference && r.reference.id) || ''}`;
};
const ing = (nom, extra = {}) => ({ matiere_nom: nom, poids_g: 1, ...extra });

// ---------------------------------------------------------------------------
// Ordre de résolution
// ---------------------------------------------------------------------------
cas('Ordre · 1. matiere_id passe avant tout (nom d\'une autre fiche, correspondance)', () => {
  const { app } = chargerApplication();
  app.data.alias_candidates.push(corr('Rose', 'mp-ex-citron'));
  verifier(res(app, ing('Rose', { matiere_id: 'mp-ex-lavande' })) === 'stock:mp-ex-lavande', 'matiere_id ignoré');
});

cas('Ordre · 2. reference_id passe avant le nom ; renvoi vers le stock suivi', () => {
  const { app } = chargerApplication();
  verifier(res(app, ing('Rose', { reference_id: 'ref-ex-iris' })) === 'bibliotheque:ref-ex-iris', 'reference_id ignoré');
  app.data.matieres_premieres.find((m) => m.id === 'mp-ex-musc').reference_id = 'ref-ex-iris';
  verifier(res(app, ing('Rose', { reference_id: 'ref-ex-iris' })) === 'stock:mp-ex-musc', 'renvoi non suivi');
});

cas('Ordre · 3. nom, alias, nom commercial d\'une fiche → en stock (sans correspondance)', () => {
  const { app } = chargerApplication();
  app.data.matieres_premieres.find((m) => m.id === 'mp-ex-hedione').alias = ['Hedione'];
  app.data.matieres_premieres.find((m) => m.id === 'mp-ex-iso').noms_commerciaux = ['Iso E Super'];
  verifier(res(app, ing('ROSE')) === 'stock:mp-ex-rose', 'nom de fiche');
  verifier(res(app, ing('hédione')) === 'stock:mp-ex-hedione', 'alias');
  verifier(res(app, ing('Iso E Super')) === 'stock:mp-ex-iso', 'nom commercial');
  verifier(app.ligneIngredient(ing('hédione')).nom === 'Méthyl dihydrojasmonate', 'nom affiché ≠ nom de la fiche');
});

cas('Ordre · 3. exacte vers une fiche passe avant le nom d\'une autre fiche', () => {
  const { app } = chargerApplication();
  app.data.alias_candidates.push(corr('Rose', 'mp-ex-citron'));
  verifier(res(app, ing('Rose')) === 'stock:mp-ex-citron', 'la correspondance de l\'auteur doit primer');
});

cas('Ordre · 3. nom porté par deux matières → pas de résolution par le nom', () => {
  const { app } = chargerApplication();
  app.data.matieres_premieres.find((m) => m.id === 'mp-ex-ambre').noms_commerciaux = ['Iris'];
  // « Iris » : alias d'Ambroxyde et nom de la référence ref-ex-iris.
  verifier(res(app, ing('Iris')) === 'libre:', 'un nom ambigu ne doit pas se résoudre par le nom');
  app.data.alias_candidates.push(corr('Iris', 'ref-ex-iris', 'equivalence'));
  verifier(res(app, ing('Iris')) === 'bibliotheque:ref-ex-iris', 'l\'équivalence (étape 5) doit encore s\'appliquer');
});

cas('Ordre · 4. exacte vers une référence → bibliothèque ; renvoi → en stock', () => {
  const { app } = chargerApplication();
  app.data.alias_candidates.push(corr('Orris Butter', 'ref-ex-iris'));
  verifier(res(app, ing('Orris Butter')) === 'bibliotheque:ref-ex-iris', 'référence');
  app.data.matieres_premieres.push({ ...copie(app.getMatiereById('mp-ex-rose')), id: 'mp-ex-iris', nom: 'Iris (stock)', reference_id: 'ref-ex-iris' });
  verifier(res(app, ing('Orris Butter')) === 'stock:mp-ex-iris', 'renvoi');
});

cas('Ordre · 5. équivalence → cible, type « equivalence » ; 6. lien cassé → non référencée', () => {
  const { app } = chargerApplication();
  app.data.alias_candidates.push(corr('Jasmine Absolute', 'mp-ex-hedione', 'equivalence'));
  verifier(res(app, ing('Jasmine Absolute')) === 'stock:mp-ex-hedione', 'équivalence');
  verifier(app.getTypeLienIngredient(ing('Jasmine Absolute')) === 'equivalence', 'type de lien');
  app.data.alias_candidates.push(corr('Oud Assam', 'ref-ex-disparue'));
  verifier(res(app, ing('Oud Assam')) === 'libre:', 'référence disparue');
  verifier(res(app, ing('Rose', { reference_id: 'ref-ex-disparue' })) === 'stock:mp-ex-rose', 'reference_id cassé : le nom doit prendre le relais');
});

// ---------------------------------------------------------------------------
// Nom à plusieurs correspondances
// ---------------------------------------------------------------------------
cas('Plusieurs correspondances · ordre fixe, indépendant de l\'ordre du tableau', () => {
  const issues = [];
  [false, true].forEach((inverser) => {
    const { app } = chargerApplication();
    const l = [
      corr('Mystère', 'ref-ex-santal', 'equivalence', '2026-01-01T00:00:00.000Z'),
      corr('Mystère', 'ref-ex-oud', 'exacte', '2026-06-01T00:00:00.000Z'),
      corr('Mystère', 'ref-ex-iris', 'exacte', '2026-03-01T00:00:00.000Z'),
    ];
    app.data.alias_candidates.push(...(inverser ? l.reverse() : l));
    issues.push(res(app, ing('Mystère')));
  });
  verifier(issues[0] === issues[1], `${issues.join(' ≠ ')}`);
  verifier(issues[0] === 'bibliotheque:ref-ex-iris', `exacte la plus ancienne attendue, obtenu ${issues[0]}`);
});

cas('Plusieurs correspondances · une cible disparue est sautée', () => {
  const { app } = chargerApplication();
  app.data.alias_candidates.push(
    corr('Mystère', 'ref-ex-disparue', 'exacte', '2026-01-01T00:00:00.000Z'),
    corr('Mystère', 'ref-ex-oud', 'exacte', '2026-06-01T00:00:00.000Z'),
  );
  verifier(res(app, ing('Mystère')) === 'bibliotheque:ref-ex-oud', 'lien cassé non sauté');
});

// ---------------------------------------------------------------------------
// Fonction d'unicité
// ---------------------------------------------------------------------------
cas('Unicité · porteursDuNom lit fiches, références, exactes vers une référence ; pas les équivalences', () => {
  const { app } = chargerApplication();
  app.data.alias_candidates.push(corr('Orris Butter', 'ref-ex-iris'), corr('Jasmine Absolute', 'mp-ex-hedione', 'equivalence'));
  app._versionData++;
  verifier(app.porteursDuNom('Orris Butter').map((p) => p.matiere.id).join() === 'ref-ex-iris', 'exacte vers une référence');
  verifier(app.porteursDuNom('Jasmine Absolute').length === 0, 'une équivalence ne porte pas de nom');
  verifier(app.porteursDuNom('néroli').map((p) => p.lieu).join() === 'bibliotheque', 'nom de la référence');
  verifier(!app.nomLibrePour('Orris Butter', app.getMatiereById('mp-ex-rose')), 'nom pris, déclaré libre');
  // Une fiche et sa référence d'origine sont une seule matière.
  app.data.matieres_premieres.push({ ...copie(app.getMatiereById('mp-ex-rose')), id: 'mp-ex-iris', nom: 'Iris', reference_id: 'ref-ex-iris' });
  app._versionData++;
  const p = app.porteursDuNom('Iris');
  verifier(p.length === 1 && p[0].lieu === 'stock' && p[0].matiere.id === 'mp-ex-iris', JSON.stringify(p.map((x) => x.matiere.id)));
});

// ---------------------------------------------------------------------------
// D1 option A — référence
// ---------------------------------------------------------------------------
cas('D1 · zone « Alias » d\'une référence : noms des exactes, pas des équivalences, rien en édition', () => {
  const { app } = chargerApplication();
  app.biblio.matieres.find((r) => r.id === 'ref-ex-iris').alias = ['Orris'];
  app.data.alias_candidates.push(corr('Orris Butter', 'ref-ex-iris'), corr('IRIS', 'ref-ex-iris'), corr('Violet Root', 'ref-ex-iris', 'equivalence'));
  app.matieres.detailId = 'ref-ex-iris';
  app._versionData++;
  const affiches = app.getFicheTechniqueDetail().noms_commerciaux;
  verifier(JSON.stringify(affiches) === JSON.stringify(['Orris', 'Orris Butter']), JSON.stringify(affiches));
  verifier(JSON.stringify(app.demarrerEditionFicheTechnique('ref-ex-iris').noms_commerciaux) === '["Orris"]', 'le brouillon d\'édition ne doit pas les reprendre');
  verifier(JSON.stringify(app.getReferenceById('ref-ex-iris').alias) === '["Orris"]', 'la référence a été modifiée');
});

function preparerDemenagement() {
  const { app } = chargerApplication();
  // « Iris absolu » est déjà porté par une fiche : non copié, sa correspondance reste.
  app.data.matieres_premieres.find((m) => m.id === 'mp-ex-ambre').alias = ['Iris absolu'];
  app.data.alias_candidates.push(
    corr('Orris Butter', 'ref-ex-iris'), corr('Iris', 'ref-ex-iris'), corr('Iris absolu', 'ref-ex-iris'),
    corr('Violet Root', 'ref-ex-iris', 'equivalence'), corr('Santal Mysore', 'ref-ex-santal'),
  );
  app.data.formules.push({ ...copie(app.data.accords[0]), parent_id: null, version_label: null, id: 'fm-test-iris', nom: 'Test iris', ingredients: [ing('Iris', { reference_id: 'ref-ex-iris' }), ing('Orris Butter'), ing('Violet Root')] });
  app.biblio.formules[0].ingredients.push(ing('Orris Butter'), ing('Violet Root'));
  app._versionData++;
  return app;
}
const etats = (app) => {
  app._versionData++;
  return [...app.data.formules, ...app.biblio.formules].flatMap((f) => f.ingredients.map((i) => {
    const r = app.resoudreIngredient(i);
    return `${f.id}/${i.matiere_nom}:${r.etat}:${app.ligneIngredient(i).nom}:${r.matiere ? app.getTypeLienIngredient(i) : ''}`;
  }));
};

cas('D1 · « Ajouter à mon stock » : exactes → alias de la fiche, retirées ; équivalence et nom pris gardés', () => {
  const app = preparerDemenagement();
  const avant = etats(app);
  app.ajouterAMonStock('ref-ex-iris');
  app._versionData++;
  const fiche = app.data.matieres_premieres.find((m) => m.reference_id === 'ref-ex-iris');
  verifier(fiche, 'fiche non créée');
  verifier(JSON.stringify(fiche.alias) === '["Orris Butter"]', `alias : ${JSON.stringify(fiche.alias)}`);
  const restes = app.data.alias_candidates.filter((c) => c.reference_b_id === 'ref-ex-iris').map((c) => c.matiere_a_nom).sort();
  verifier(JSON.stringify(restes) === '["Iris absolu","Violet Root"]', `restent : ${JSON.stringify(restes)}`);
  verifier(app.data.alias_candidates.some((c) => c.matiere_a_nom === 'Santal Mysore'), 'correspondance d\'une autre référence retirée');
  const apres = etats(app);
  const changes = avant.map((a, i) => [a, apres[i]]).filter(([a, b]) => a.replace(':bibliotheque:', ':stock:').replace(/:$/, '') !== b.replace(/:exacte$/, '').replace(/:equivalence$/, '') && a !== b);
  verifier(apres.every((x) => !x.includes(':bibliotheque:Iris:')), 'un ingrédient Iris reste en bibliothèque');
  // Lot 7 : une substitution affiche le nom d'origine (« remplacé par Iris » à côté) ; la cible
  // est vérifiée par la résolution.
  verifier(apres.some((x) => x.endsWith('Violet Root:stock:Violet Root:equivalence')), `équivalence perdue : ${apres.filter((x) => x.includes('Violet')).join(' ; ')}`);
  const violet = app.biblio.formules.flatMap((f) => f.ingredients).find((i) => i.matiere_nom === 'Violet Root');
  verifier(violet && app.resoudreIngredient(violet).matiere === fiche, 'Violet Root ne mène pas à la nouvelle fiche Iris');
  verifier(apres.filter((x) => x.includes('Orris Butter')).every((x) => x.endsWith(':stock:Iris:exacte')), apres.filter((x) => x.includes('Orris')).join(' ; '));
  verifier(nouvellesErreurs(app).length === 0, nouvellesErreurs(app).join(' ; '));
  return `${changes.length} ligne(s) passées de bibliothèque à stock, noms affichés inchangés`;
});

cas('D1 · annulation (8 s) : fiche retirée, référence et correspondances remises à l\'identique', () => {
  const app = preparerDemenagement();
  const corrAvant = JSON.stringify(app.data.alias_candidates);
  const biblioAvant = JSON.stringify(app.biblio.matieres);
  const fichesAvant = JSON.stringify(app.data.matieres_premieres);
  const avant = etats(app);
  app.ajouterAMonStock('ref-ex-iris');
  app._dernierAnnuler();
  app._versionData++;
  verifier(JSON.stringify(app.data.alias_candidates) === corrAvant, 'correspondances différentes (contenu ou ordre)');
  verifier(JSON.stringify(app.biblio.matieres) === biblioAvant, 'bibliothèque différente');
  verifier(JSON.stringify(app.data.matieres_premieres) === fichesAvant, 'fiches différentes');
  verifier(JSON.stringify(etats(app)) === JSON.stringify(avant), 'résolution différente');
});

// ---------------------------------------------------------------------------
// Migration du lot 3
// ---------------------------------------------------------------------------
function donneesMigration() {
  const data = lire('data.json');
  const biblio = lire('bibliotheque.json');
  data.matieres_premieres.find((m) => m.id === 'mp-ex-ambre').alias = ['Ambrox'];
  data.matieres_premieres.find((m) => m.id === 'mp-ex-patchouli').alias = [];
  data.alias_candidates.push(
    // Q5 : les trois noms réels, ici vers des fiches d'exemple aux id de data/ (la migration
    // les cherche par nom et id de cible).
    { ...corr('Hedione High Cis', '72099be1-b23e-44b6-a69c-11cf0ff1f9c7') },
    { ...corr('Vetiver Bourbon “Signature” Oil', 'mp-vetiver-acetate-53281') },
    { ...corr('Patchouli E.O. 10%', 'mp-ex-patchouli') },
    corr('Hedione®', 'mp-ex-hedione'), corr('HEDIONE®', 'mp-ex-hedione'), corr('Méthyl dihydrojasmonate', 'mp-ex-hedione'),
    corr('Ambrox', 'mp-ex-musc'), // nom porté par une autre fiche : collision
    corr('Neroli', 'mp-ex-bergamote'), // nom d'une référence : collision
    corr('Bois de rose', 'mp-ex-rose', 'equivalence'),
    corr('Galaxolide', 'mp-ex-musc'),
  );
  // Fiches cibles des enregistrements Q5 (ids de data/).
  data.matieres_premieres.push(
    { ...copie(data.matieres_premieres.find((m) => m.id === 'mp-ex-hedione')), id: '72099be1-b23e-44b6-a69c-11cf0ff1f9c7', nom: 'Hedione', alias: [] },
    { ...copie(data.matieres_premieres.find((m) => m.id === 'mp-ex-vetiver')), id: 'mp-vetiver-acetate-53281', nom: 'Vetiver Acetate 53281', alias: [] },
  );
  data.formules.push({ ...copie(data.accords[0]), parent_id: null, version_label: null, id: 'fm-test-q5', nom: 'Test Q5', ingredients: [ing('Hedione High Cis'), ing('Hedione®'), ing('Ambrox'), ing('Bois de rose')] });
  return { data, biblio };
}

cas('Migration · Q5, exactes → alias, collisions et invisibles listés, contrôles ✅, rejeu vide', () => {
  const { data, biblio } = donneesMigration();
  const r = migrer(data, biblio);
  verifier(!r.bloque, r.mesures.bloquants.join(' ; '));
  const controles = controler(data, biblio, r.data, r.mesures);
  verifier(controles.every((c) => c.ok), controles.filter((c) => !c.ok).map((c) => `${c.nom} ${c.detail}`).join(' ; '));
  const q5 = r.data.alias_candidates.filter((c) => ['Hedione High Cis', 'Vetiver Bourbon “Signature” Oil'].includes(c.matiere_a_nom));
  verifier(q5.length === 2 && q5.every((c) => c.type_lien === 'equivalence'), 'Q5 non appliqué');
  const fiche = (id) => r.data.matieres_premieres.find((m) => m.id === id);
  verifier(JSON.stringify(fiche('mp-ex-hedione').alias) === '["Hedione®"]', `Hedione : ${JSON.stringify(fiche('mp-ex-hedione').alias)}`);
  verifier(JSON.stringify(fiche('mp-ex-patchouli').alias) === '["Patchouli E.O. 10%"]', 'Patchouli E.O. 10% doit devenir un alias');
  verifier(!(fiche('72099be1-b23e-44b6-a69c-11cf0ff1f9c7').alias || []).length, 'Hedione High Cis écrit en alias');
  verifier(JSON.stringify(fiche('mp-ex-musc').alias || []) === '[]', `musc : ${JSON.stringify(fiche('mp-ex-musc').alias)}`);
  verifier(JSON.stringify(r.mesures.collisions.map((c) => c.nom).sort()) === '["Ambrox","Neroli"]', JSON.stringify(r.mesures.collisions.map((c) => c.nom)));
  verifier(r.mesures.invisibles.length === 1, 'caractère invisible non détecté');
  verifier(!r.data.matieres_premieres.some((m) => (m.alias || []).includes('Bois de rose')), 'substitution écrite en alias');
  const rejeu = migrer(r.data, biblio);
  verifier(rejeu.rien && !rejeu.bloque, 'rejeu : il reste quelque chose à faire');
  return `${r.mesures.ecrits.reduce((s, e) => s + e.noms.length, 0)} nom(s) écrit(s), ${r.mesures.collisions.length} collision(s), ${r.mesures.typesQ5} ingrédient(s) Q5`;
});

cas('Migration · sans les enregistrements Q5 → arrêtée, rien d\'écrit', () => {
  const r = migrer(lire('data.json'), lire('bibliotheque.json'));
  verifier(r.bloque && r.mesures.bloquants.length === 3, JSON.stringify(r.mesures.bloquants));
});

// ---------------------------------------------------------------------------
// Intégrité
// ---------------------------------------------------------------------------
cas('Intégrité · exemple/ migré puis déménagement : aucune erreur nouvelle', () => {
  const { data, biblio } = donneesMigration();
  const r = migrer(data, biblio);
  const { app } = chargerApplication(r.data, biblio);
  app.data.alias_candidates.push(corr('Orris Butter', 'ref-ex-iris'));
  app.ajouterAMonStock('ref-ex-iris');
  app._versionData++;
  verifier(nouvellesErreurs(app).length === 0, nouvellesErreurs(app).join(' ; '));
  return `statut ${app.validerIntegriteDataAuto().statut} (de départ : ${[...erreursDeDepart].join(' ; ') || 'aucune erreur'})`;
});

const largeur = Math.max(...resultats.map((r) => r.nom.length));
resultats.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.nom.padEnd(largeur)}${r.detail ? `  — ${r.detail}` : ''}`));
const echecs = resultats.filter((r) => !r.ok).length;
console.log(`\n${resultats.length - echecs} / ${resultats.length} cas conformes.`);
process.exit(echecs ? 1 : 0);
