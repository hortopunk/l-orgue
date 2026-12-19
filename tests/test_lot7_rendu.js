#!/usr/bin/env node
// test_lot7_rendu.js — cas de test du lot 7 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §6 « Lot 7 », D2, Q6).
//
// Même mécanique que les tests des lots 3 à 6 : les vrais fichiers de src/js/ dans un contexte
// Node, sur les données d'EXEMPLE (app/exemple/), en mémoire ; aucun fichier n'est écrit.
// exemple/ n'a aucune correspondance : chaque cas part d'un état enrichi (voir enrichir()) :
//   - « Rose Otto Bulgaria » : correspondance exacte → Rose (alias), dans Cologne et Santal
//     (par le nom) et dans Brume (matiere_id direct) ;
//   - « Jasmin Sambac » : substitution → Méthyl dihydrojasmonate, mêmes trois formules ;
//   - « Orange Flower » : substitution → la référence Néroli, dans Santal ;
//   - « Civet Absolute » : laissé tel quel ; « Oakmoss Absolute » : non référencé (Cologne).
// Couvre : rendu des trois cas ; menu de l'éditeur (effets et nombres avant le clic, brouillon,
// Changer dans les deux sens, Défaire) ; zone « Alias » de la fiche (ajout, refus, retrait avec
// et sans formules, confirmation, annulation) ; « Utilisée par substitution » ; intégrité.
// Usage : node tests/test_lot7_rendu.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');
const ROSE = 'mp-ex-rose';
const HEDIONE = 'mp-ex-hedione';

const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
function chargerApplication({ enrichi = true } = {}) {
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
  if (enrichi) enrichir(app);
  return app;
}

function enrichir(app) {
  const ext = (nom) => ({ matiere_nom: nom, poids_g: 5, poids_parts: null, unite: 'g', flag: null, notes: '', original_reference: nom });
  const [cologne, santal] = app.biblio.formules;
  ['Rose Otto Bulgaria', 'Jasmin Sambac', 'Civet Absolute', 'Oakmoss Absolute'].forEach((n) => cologne.ingredients.push(ext(n)));
  ['Rose Otto Bulgaria', 'Jasmin Sambac', 'Orange Flower'].forEach((n) => santal.ingredients.push(ext(n)));
  const brume = app.data.formules.find((f) => f.id === 'fm-ex-brume');
  brume.ingredients.push({ matiere_id: HEDIONE, matiere_nom: 'Jasmin Sambac', poids_g: 3, poids_parts: null, unite: 'g', flag: null, notes: 'note perso', original_reference: 'Jasmin Sambac', is_alias: true, alias_reason: 'confirmed_alias' });
  brume.ingredients.push({ matiere_id: ROSE, matiere_nom: 'Rose Otto Bulgaria', poids_g: 2, poids_parts: null, unite: 'g', flag: null, notes: '', original_reference: 'Rose Otto Bulgaria', is_alias: true, alias_reason: 'confirmed_alias' });
  const t = '2026-11-12T10:00:00.000Z';
  const rec = (id, nom, cible, type) => ({ id, matiere_a_id: null, matiere_a_nom: nom, ...cible, score_similitude: 0.5, raison: 'levenshtein', status: 'confirmed', created_at: t, confirmed_at: t, confirmed_by: null, type_lien: type });
  app.data.alias_candidates.push(rec('11111111-1111-4111-8111-111111111111', 'Rose Otto Bulgaria', { matiere_b_id: ROSE, matiere_b_nom: 'Rose' }, 'exacte'));
  app.data.alias_candidates.push(rec('22222222-2222-4222-8222-222222222222', 'Jasmin Sambac', { matiere_b_id: HEDIONE, matiere_b_nom: 'Méthyl dihydrojasmonate' }, 'equivalence'));
  app.data.alias_candidates.push(rec('33333333-3333-4333-8333-333333333333', 'Orange Flower', { reference_b_id: 'ref-ex-neroli', matiere_b_nom: 'Néroli' }, 'equivalence'));
  app.data.alias_candidates.push({ id: '44444444-4444-4444-8444-444444444444', matiere_a_id: null, matiere_a_nom: 'Civet Absolute', score_similitude: null, raison: 'laisse_tel_quel', status: 'ignored', created_at: t, confirmed_at: null, confirmed_by: null });
  const rose = app.data.matieres_premieres.find((m) => m.id === ROSE);
  rose.alias = [...(rose.alias || []), 'Rose Otto Bulgaria'];
  app._versionData++;
}

const fiche = (app, id) => app.data.matieres_premieres.find((m) => m.id === id);
const ingExterne = (app, i, nom) => app.biblio.formules[i].ingredients.find((x) => x.matiere_nom === nom);
const ingBrume = (app, nom) => app.data.formules.find((f) => f.id === 'fm-ex-brume').ingredients.find((x) => (x.original_reference || x.matiere_nom) === nom);
const etat = (app, ing) => { app._versionData++; const r = app.resoudreIngredient(ing); return `${r.etat}:${(r.matiere && r.matiere.id) || (r.reference && r.reference.id) || ''}`; };
const instantane = (app) => JSON.stringify({ d: app.data, b: app.biblio });
const erreursDeDepart = new Set(chargerApplication().validerIntegriteDataAuto().erreurs);
const nouvellesErreurs = (app) => app.validerIntegriteDataAuto().erreurs.filter((e) => !erreursDeDepart.has(e));
// Ingrédient de l'éditeur ouvert sur Brume, par nom d'origine.
const ligneEditeur = (app, nom) => app.builder.ingredients.find((x) => (x.original_reference || x.matiere_nom) === nom);
function ouvrirEditeur(app) { app.builderDemarrer('fm-ex-brume'); app.currentScreen = 'builder'; }

const resultats = [];
function cas(nom, fn) {
  try { resultats.push({ nom, ok: true, detail: fn() || '' }); } catch (err) { resultats.push({ nom, ok: false, detail: err.message }); }
}
function verifier(cond, message) { if (!cond) throw new Error(message); }

// --------------------------------------------------------------------------------- FORMULE
cas('Formule : correspondance = nom de la fiche, nom d\'origine en infobulle (D2)', () => {
  const app = chargerApplication();
  const ing = ingExterne(app, 0, 'Rose Otto Bulgaria');
  const l = app.ligneIngredient(ing);
  verifier(l.etat === 'stock' && l.nom === 'Rose' && l.lien === 'correspondance' && !l.remplacant, JSON.stringify(l));
  verifier(app.titreNomIngredient(ing) === 'Nom d’origine : Rose Otto Bulgaria', app.titreNomIngredient(ing));
  const direct = ingExterne(app, 0, 'Bergamote');
  verifier(app.titreNomIngredient(direct) === null, 'pas d\'infobulle quand le nom est celui de la fiche');
});

cas('Formule : substitution = nom d\'origine + « remplacé par » (fiche ou référence), sans « Initialement »', () => {
  const app = chargerApplication();
  const jas = ingExterne(app, 0, 'Jasmin Sambac');
  const l = app.ligneIngredient(jas);
  verifier(l.nom === 'Jasmin Sambac' && l.lien === 'substitution' && l.remplacant.id === HEDIONE && l.etat === 'stock', JSON.stringify({ nom: l.nom, lien: l.lien }));
  const orange = ingExterne(app, 1, 'Orange Flower');
  const lo = app.ligneIngredient(orange);
  verifier(lo.nom === 'Orange Flower' && lo.remplacant.id === 'ref-ex-neroli' && lo.etat === 'bibliotheque', JSON.stringify({ nom: lo.nom, etat: lo.etat }));
  verifier(app.noteFiche(jas) === '' && app.noteFiche(ingBrume(app, 'Jasmin Sambac')) === 'note perso', 'note');
  app.ouvrirRemplacant(jas);
  verifier(app.currentScreen === 'matiere_detail' && app.matieres.detailId === HEDIONE, 'lien vers la fiche');
  app.ouvrirRemplacant(orange);
  verifier(app.currentScreen === 'biblio_matiere_detail' && app.matieres.detailId === 'ref-ex-neroli', 'lien vers la référence');
});

cas('Formule : laissé tel quel = non référencée avec mention, sorti du compte du bandeau', () => {
  const app = chargerApplication();
  const civet = ingExterne(app, 0, 'Civet Absolute');
  const l = app.ligneIngredient(civet);
  verifier(l.etat === 'libre' && l.nom === 'Civet Absolute' && l.laisse === true && l.lien === null, JSON.stringify(l));
  verifier(app.ligneIngredient(ingExterne(app, 0, 'Oakmoss Absolute')).laisse === false, 'Oakmoss non laissé');
  app.formules.detailId = app.biblio.formules[0].id;
  const e = app.etatsIngredientsFiche();
  verifier(e.libre === 1 && e.laisses === 1 && e.bibliotheque === 3, JSON.stringify(e));
  const p = app.phraseBandeauFiche();
  verifier(p.tete === '5 matières sur 10' && p.suite.includes('1 non référencée, 1 laissée telle quelle.'), p.tete + p.suite);
  verifier(app.nbNonReferencesFiche() === 1, 'compteur « Faire correspondre »');
  return p.tete + p.suite;
});

// --------------------------------------------------------------------------------- ÉDITEUR
cas('Éditeur : menu calculé avant le clic, avec l\'effet et le nombre de formules', () => {
  const app = chargerApplication();
  ouvrirEditeur(app);
  const jas = ligneEditeur(app, 'Jasmin Sambac');
  const rose = ligneEditeur(app, 'Rose Otto Bulgaria');
  verifier(app.builderLienReglable(jas) && app.builderLibelleMenuLien(jas) === 'Substitution ▾', 'libellé substitution');
  verifier(app.builderLibelleMenuLien(rose) === 'Correspondance ▾', 'libellé correspondance');
  verifier(app.builderLigneLien(jas).nom === 'Jasmin Sambac' && app.builderLigneLien(jas).remplacant.id === HEDIONE, 'ligne substitution');
  verifier(app.builderLigneLien(rose).nom === 'Rose' && app.builderLigneLien(rose).detail === 'alias de cette fiche · nom d’origine : Rose Otto Bulgaria', app.builderLigneLien(rose).detail);
  app.builderOuvrirMenuLien(rose);
  verifier(app.builderMenuLienOuvert(rose) && !app.builderMenuLienOuvert(jas), 'menu ouvert sur la bonne ligne');
  const [changer, defaire] = app.builder.effetsLien;
  verifier(changer.titre === 'Changer en substitution' && changer.effet === '« Rose Otto Bulgaria » n’est plus un alias de Rose ; le nom d’origine s’affiche, avec un lien vers Rose. Touche 3 formules, celle-ci comprise.', changer.effet);
  verifier(defaire.titre === 'Défaire' && defaire.effet === '« Rose Otto Bulgaria » redevient non référencé dans 3 formules, celle-ci comprise.', defaire.effet);
  app.builderOuvrirMenuLien(jas);
  verifier(app.builder.effetsLien[0].effet === '« Jasmin Sambac » devient un alias de Méthyl dihydrojasmonate ; la formule affiche Méthyl dihydrojasmonate. Touche 3 formules, celle-ci comprise.', app.builder.effetsLien[0].effet);
  return `${changer.effet} / ${defaire.effet}`;
});

cas('Éditeur : le choix reste un brouillon jusqu\'à l\'enregistrement, « Annuler » l\'oublie', () => {
  const app = chargerApplication();
  const avant = instantane(app);
  ouvrirEditeur(app);
  const rose = ligneEditeur(app, 'Rose Otto Bulgaria');
  app.builderChoisirMenuLien(rose, 'equivalence');
  verifier(app.builderLibelleMenuLien(rose) === 'Substitution ▾' && app.builderLigneLien(rose).nom === 'Rose Otto Bulgaria', 'affichage du brouillon');
  verifier(app.builder.menuLien === null, 'menu refermé');
  verifier(instantane(app) === avant, 'rien d\'écrit avant l\'enregistrement');
  app._builderReset();
  verifier(instantane(app) === avant, 'Annuler : rien d\'écrit');
});

cas('Éditeur : « Changer en substitution » à l\'enregistrement → type equivalence, alias retiré, 3 formules', () => {
  const app = chargerApplication();
  ouvrirEditeur(app);
  app.builderChoisirMenuLien(ligneEditeur(app, 'Rose Otto Bulgaria'), 'equivalence');
  const r = app.builderSauvegarder();
  verifier(r && r.ok, 'enregistrement');
  verifier(!fiche(app, ROSE).alias.includes('Rose Otto Bulgaria'), 'alias retiré');
  const c = app.data.alias_candidates.find((x) => x.id === '11111111-1111-4111-8111-111111111111');
  verifier(c && c.type_lien === 'equivalence', 'type de la correspondance');
  const l = app.ligneIngredient(ingExterne(app, 1, 'Rose Otto Bulgaria'));
  verifier(l.lien === 'substitution' && l.nom === 'Rose Otto Bulgaria' && l.remplacant.id === ROSE, 'Santal : substitution');
  verifier(app.ligneIngredient(ingBrume(app, 'Rose Otto Bulgaria')).lien === 'substitution', 'Brume : substitution');
  verifier(nouvellesErreurs(app).length === 0, nouvellesErreurs(app).join(' ; '));
});

cas('Éditeur : « Changer en correspondance » → exacte et alias ajouté ; nom porté ailleurs → pas d\'alias, dit d\'avance', () => {
  const app = chargerApplication();
  ouvrirEditeur(app);
  app.builderChoisirMenuLien(ligneEditeur(app, 'Jasmin Sambac'), 'exacte');
  app.builderSauvegarder();
  verifier(fiche(app, HEDIONE).alias.includes('Jasmin Sambac'), 'alias ajouté');
  verifier(app.data.alias_candidates.find((x) => x.id === '22222222-2222-4222-8222-222222222222').type_lien === 'exacte', 'type');
  const l = app.ligneIngredient(ingExterne(app, 0, 'Jasmin Sambac'));
  verifier(l.lien === 'correspondance' && l.nom === 'Méthyl dihydrojasmonate', 'Cologne : nom de la fiche');
  // Nom porté par une autre fiche : « Lavande » ajouté à Brume en substitution vers Rose.
  const app2 = chargerApplication();
  const brume = app2.data.formules.find((f) => f.id === 'fm-ex-brume');
  brume.ingredients.push({ matiere_id: ROSE, matiere_nom: 'Lavande', poids_g: 1, original_reference: 'Lavande' });
  app2.data.alias_candidates.push({ id: '55555555-5555-4555-8555-555555555555', matiere_a_id: null, matiere_a_nom: 'Lavande', matiere_b_id: ROSE, matiere_b_nom: 'Rose', score_similitude: 0.3, raison: 'levenshtein', status: 'confirmed', created_at: '2026-11-12', confirmed_at: '2026-11-12', confirmed_by: null, type_lien: 'equivalence' });
  app2._versionData++;
  ouvrirEditeur(app2);
  const lav = ligneEditeur(app2, 'Lavande');
  app2.builderOuvrirMenuLien(lav);
  const effet = app2.builder.effetsLien[0].effet;
  verifier(effet.includes('« Lavande » ne devient pas un alias : ce nom est déjà porté par Lavande.'), effet);
  app2.builderChoisirMenuLien(lav, 'exacte');
  app2.builderSauvegarder();
  verifier(!(fiche(app2, ROSE).alias || []).includes('Lavande'), 'pas d\'alias écrit');
  return effet;
});

cas('Éditeur : « Défaire » → alias et correspondances retirés, la formule éditée perd le lien, les autres liens directs restent', () => {
  const app = chargerApplication();
  // Une deuxième formule personnelle porte le nom avec un matiere_id direct (Jardin).
  const jardin = app.data.formules.find((f) => f.id === 'fm-ex-jardin');
  jardin.ingredients.push({ matiere_id: ROSE, matiere_nom: 'Rose Otto Bulgaria', poids_g: 1, original_reference: 'Rose Otto Bulgaria' });
  app._versionData++;
  ouvrirEditeur(app);
  const rose = ligneEditeur(app, 'Rose Otto Bulgaria');
  app.builderOuvrirMenuLien(rose);
  const defaire = app.builder.effetsLien[1].effet;
  verifier(defaire === '« Rose Otto Bulgaria » redevient non référencé dans 3 formules, celle-ci comprise. 1 autre formule garde son lien direct vers Rose.', defaire);
  app.builderChoisirMenuLien(rose, 'aucun');
  verifier(app.builderLibelleMenuLien(rose) === 'Défait ▾' && app.builderLigneLien(rose).detail === 'non référencée à l’enregistrement', 'brouillon défait');
  app.builderSauvegarder();
  verifier(!(fiche(app, ROSE).alias || []).includes('Rose Otto Bulgaria'), 'alias retiré');
  verifier(!app.data.alias_candidates.some((c) => c.matiere_a_nom === 'Rose Otto Bulgaria'), 'correspondance retirée');
  const b = ingBrume(app, 'Rose Otto Bulgaria');
  verifier(b.matiere_id === null && b.matiere_nom === 'Rose Otto Bulgaria' && etat(app, b) === 'libre:', 'Brume : non référencée');
  verifier(etat(app, ingExterne(app, 0, 'Rose Otto Bulgaria')) === 'libre:' && etat(app, ingExterne(app, 1, 'Rose Otto Bulgaria')) === 'libre:', 'externes non référencés');
  verifier(etat(app, jardin.ingredients.at(-1)) === `stock:${ROSE}`, 'Jardin garde son lien direct');
  verifier(nouvellesErreurs(app).length === 0, nouvellesErreurs(app).join(' ; '));
  return defaire;
});

// ----------------------------------------------------------------------------- FICHE MATIÈRE
cas('Fiche : ajout accepté, avec le nombre de formules résolues ; « Annuler ce geste »', () => {
  const app = chargerApplication();
  const avant = instantane(app);
  app.ouvrirDetailMatiere(HEDIONE);
  app.matieres.aliasSaisie = 'Oakmoss Absolute';
  app.ajouterAliasSaisi();
  verifier(fiche(app, HEDIONE).alias.includes('Oakmoss Absolute'), 'alias écrit');
  verifier(app.matieres.aliasMessage.texte === '« Oakmoss Absolute » ajouté : 1 formule affiche désormais Méthyl dihydrojasmonate.', app.matieres.aliasMessage.texte);
  verifier(etat(app, ingExterne(app, 0, 'Oakmoss Absolute')) === `stock:${HEDIONE}`, 'résolu');
  app.annulerGesteAlias();
  verifier(instantane(app) === avant, 'annulation à l\'identique');
  app.matieres.aliasSaisie = 'Patchouli Noir';
  app.ajouterAliasSaisi();
  return app.matieres.aliasMessage.texte;
});

cas('Fiche : ajout refusé (autre fiche → fusion ; référence → pas de fusion ; déjà porté par la fiche)', () => {
  const app = chargerApplication();
  const avant = instantane(app);
  app.ouvrirDetailMatiere(HEDIONE);
  app.matieres.aliasSaisie = 'rose otto bulgaria';
  app.ajouterAliasSaisi();
  const m1 = app.matieres.aliasMessage;
  verifier(m1.genre === 'refus' && m1.fusionAvecId === ROSE && m1.texte.includes('Un nom ne peut désigner qu’une fiche'), m1.texte);
  app.proposerFusionAlias();
  verifier(app.currentScreen === 'fusions' && app.parametres.matiereFusion1 === HEDIONE && app.parametres.matiereFusion2 === ROSE, 'écran Fusions sur la paire');
  app.ouvrirDetailMatiere(HEDIONE);
  app.matieres.aliasSaisie = 'Néroli';
  app.ajouterAliasSaisi();
  const m2 = app.matieres.aliasMessage;
  verifier(m2.genre === 'refus' && m2.fusionAvecId === null && m2.texte.includes('la référence Néroli'), m2.texte);
  app.matieres.aliasSaisie = 'méthyl dihydrojasmonate';
  app.ajouterAliasSaisi();
  verifier(app.matieres.aliasMessage.genre === 'info', 'déjà porté');
  verifier(instantane(app) === avant, 'aucune écriture');
  return [m1.texte, m2.texte].join(' / ');
});

cas('Fiche : retrait d\'un alias porté par des formules → avertissement, « Garder », puis confirmation et annulation (Q6)', () => {
  const app = chargerApplication();
  const avant = instantane(app);
  app.ouvrirDetailMatiere(ROSE);
  app.demanderRetraitAlias('Rose Otto Bulgaria');
  verifier(JSON.stringify(app.matieres.aliasRetrait) === JSON.stringify({ nom: 'Rose Otto Bulgaria', n: 2, direct: 1 }), JSON.stringify(app.matieres.aliasRetrait));
  verifier(instantane(app) === avant, 'rien avant confirmation');
  app.garderAlias();
  verifier(app.matieres.aliasRetrait === null && instantane(app) === avant, 'Garder');
  app.demanderRetraitAlias('Rose Otto Bulgaria');
  app.confirmerRetraitAlias();
  verifier(!fiche(app, ROSE).alias.includes('Rose Otto Bulgaria'), 'alias retiré');
  verifier(!app.data.alias_candidates.some((c) => c.matiere_a_nom === 'Rose Otto Bulgaria'), 'correspondance exacte retirée');
  verifier(etat(app, ingExterne(app, 0, 'Rose Otto Bulgaria')) === 'libre:', 'Cologne non référencée');
  verifier(etat(app, ingBrume(app, 'Rose Otto Bulgaria')) === `stock:${ROSE}`, 'Brume garde son lien direct');
  verifier(app.matieres.aliasMessage.texte === '« Rose Otto Bulgaria » n’est plus un alias de Rose : 2 formules à refaire correspondre.', app.matieres.aliasMessage.texte);
  verifier(nouvellesErreurs(app).length === 0, nouvellesErreurs(app).join(' ; '));
  app.annulerGesteAlias();
  verifier(instantane(app) === avant, 'annulation à l\'identique (alias, correspondance à sa place, modifie_le)');
  return 'avertissement, confirmation, annulation';
});

cas('Fiche : retrait d\'un alias qu\'aucune formule ne porte → immédiat, annulable ; noms_commerciaux aussi', () => {
  const app = chargerApplication();
  const lav = fiche(app, 'mp-ex-lavande');
  lav.noms_commerciaux = ['Lavender Oil'];
  lav.alias = ['Lavender Oil'];
  app._versionData++;
  const avant = instantane(app);
  app.ouvrirDetailMatiere('mp-ex-lavande');
  app.demanderRetraitAlias('lavender oil');
  verifier(app.matieres.aliasRetrait === null, 'pas de confirmation');
  verifier(lav.alias.length === 0 && lav.noms_commerciaux.length === 0, 'retiré des deux champs');
  verifier(app.matieres.aliasMessage.texte === '« lavender oil » n’est plus un alias de Lavande.' && app.matieres.aliasMessage.annulable, app.matieres.aliasMessage.texte);
  app.annulerGesteAlias();
  verifier(instantane(app) === avant, 'annulation');
});

cas('Fiche : « Utilisée par substitution dans… » (noms, formules des deux fichiers)', () => {
  const app = chargerApplication();
  const s = app.substitutionsVersFiche(HEDIONE);
  verifier(s.length === 1 && s[0].nom === 'Jasmin Sambac', JSON.stringify(s));
  verifier(s[0].formules.map((f) => f.nom).join(' / ') === 'Brume de cèdre / Cologne de démonstration / Santal de démonstration', s[0].formules.map((f) => f.nom).join(' / '));
  verifier(app.substitutionsVersFiche(ROSE).length === 0, 'Rose : aucune substitution');
  // Après « Changer en substitution » sur Rose Otto Bulgaria, Rose a son bloc.
  ouvrirEditeur(app);
  app.builderChoisirMenuLien(ligneEditeur(app, 'Rose Otto Bulgaria'), 'equivalence');
  app.builderSauvegarder();
  verifier(app.substitutionsVersFiche(ROSE).length === 1 && app.substitutionsVersFiche(ROSE)[0].formules.length === 3, 'Rose : 1 nom, 3 formules');
  return `${s[0].nom} : ${s[0].formules.length} formules`;
});

cas('exemple/ sans enrichissement : rendu inchangé, aucun bloc, aucune erreur nouvelle', () => {
  const app = chargerApplication({ enrichi: false });
  const tous = app._toutesFormules().flatMap((f) => f.ingredients || []);
  verifier(tous.every((i) => app.ligneIngredient(i).lien !== 'substitution'), 'aucune substitution');
  verifier(app.data.matieres_premieres.every((m) => app.substitutionsVersFiche(m.id).length === 0), 'aucun bloc');
  verifier(nouvellesErreurs(app).length === 0, 'intégrité');
});

const ko = resultats.filter((r) => !r.ok);
resultats.forEach((r) => console.log(`${r.ok ? 'OK ' : 'ÉCHEC'}  ${r.nom}${r.detail ? `\n       ${r.detail}` : ''}`));
console.log(`\n${resultats.length - ko.length} / ${resultats.length} cas réussis.`);
process.exit(ko.length ? 1 : 0);
