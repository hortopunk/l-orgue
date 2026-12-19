#!/usr/bin/env node
// test_lot5_propositions.js — cas de test du lot 5 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §6 « Lot 5 », Q1).
//
// Même mécanique que test_lot4_fusion.js : les vrais fichiers de src/js/ dans un contexte
// Node, sur les données d'EXEMPLE (app/exemple/), en mémoire ; aucun fichier n'est écrit.
// exemple/ n'a aucune proposition : chaque cas ajoute la fiche qui en crée une. Couvre :
//   - les quatre raisons (CAS, nom en commun, même nom aux symboles près, noms proches) et
//     leur certitude ;
//   - les dilutions différentes (CAS seul : jamais ; autre raison : avertissement, Q1) ;
//   - l'avertissement « fournisseurs différents » sur un CAS commun ;
//   - la liste calculée sans écriture, le sens par défaut ;
//   - « Distinctes », « Proposer à nouveau », ancien pending_review repris ;
//   - la fusion d'une paire proposée la retire ; « Distinctes » suit une fusion ;
//   - les noms portés aussi par la bibliothèque (cas « Ambroxan ») ;
//   - le contrôle d'intégrité.
// Usage : node tests/test_lot5_propositions.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');

const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
const copie = (o) => JSON.parse(JSON.stringify(o));
function chargerApplication(data = lire('data.json'), biblio = lire('bibliotheque.json')) {
  const bouchon = new Proxy(function () {}, { get: () => bouchon, apply: () => bouchon });
  const contexte = {
    console: { log() {}, info() {}, warn() {}, error: console.error, debug() {} },
    window: {}, document: bouchon, localStorage: bouchon, navigator: {},
    crypto: require('crypto').webcrypto,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, structuredClone,
    fetch: async () => ({ ok: true, status: 200 }),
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
  return { app };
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

const fiche = (app, id) => app.data.matieres_premieres.find((m) => m.id === id);
// Ajoute une copie de `baseId` (même CAS, mêmes famille et fiche) sous un autre id.
function ajouter(app, baseId, champs) {
  const m = { ...copie(fiche(app, baseId)), alias: [], noms_commerciaux: [], ...champs };
  app.data.matieres_premieres.push(m);
  app._versionData++;
  return m;
}
const propositionDe = (app, idA, idB) => app.propositionsFusion().find((p) => [p.gardee.id, p.supprimee.id].sort().join('|') === [idA, idB].sort().join('|'));

(async () => {
  await cas('exemple/ tel quel : aucune proposition, rien d\'écrit', () => {
    const { app } = chargerApplication();
    const avant = JSON.stringify(app.data);
    verifier(app.propositionsFusion().length === 0, `${app.propositionsFusion().length} proposition(s)`);
    verifier(JSON.stringify(app.data) === avant, 'la liste a écrit dans les données');
  });

  await cas('Même CAS → forte ; sens par défaut : la plus ancienne gardée', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-linalol-2', nom: 'Linalool', cree_le: '2026-06-01T00:00:00.000Z' });
    const p = propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-2');
    verifier(p && p.certitude === 'forte' && p.raisons.some((r) => /Même CAS 78-70-6/.test(r)), JSON.stringify(p && p.raisons));
    verifier(p.gardee.id === 'mp-ex-linalol', `gardée : ${p.gardee.nom}`);
    verifier(p.alertes.length === 0, 'aucun avertissement attendu (même fournisseur)');
    return p.raisons.join(' · ');
  });

  await cas('Même CAS, fournisseurs différents → avertissement « origine »', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-patchouli', { id: 'mp-ex-patchouli-2', nom: 'Patchouli Indonésie', fournisseur: 'Autre maison' });
    const p = propositionDe(app, 'mp-ex-patchouli', 'mp-ex-patchouli-2');
    verifier(p && p.alertes.some((a) => /Fournisseurs différents/.test(a)), JSON.stringify(p && p.alertes));
    return p.alertes[0];
  });

  await cas('Même CAS, dilutions différentes, noms différents → jamais proposée', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-hedione', { id: 'mp-ex-hedione-10', nom: 'MDJ dix pour cent', dilution: '10%' });
    verifier(!propositionDe(app, 'mp-ex-hedione', 'mp-ex-hedione-10'), 'proposée par le seul CAS');
  });

  await cas('Q1 · même nom aux symboles près, dilutions différentes → proposée, avertissement, moyenne', () => {
    const { app } = chargerApplication();
    fiche(app, 'mp-ex-hedione').nom = 'Hedione';
    ajouter(app, 'mp-ex-hedione', { id: 'mp-ex-hedione-10', nom: 'Hedione®', dilution: '10 %' });
    const p = propositionDe(app, 'mp-ex-hedione', 'mp-ex-hedione-10');
    verifier(p && p.certitude === 'moyenne', `certitude : ${p && p.certitude}`);
    verifier(p.raisons.includes('Même nom aux symboles près') && !p.raisons.some((r) => /CAS/.test(r)), JSON.stringify(p.raisons));
    verifier(/Dilutions différentes/.test(p.alertes[0]), JSON.stringify(p.alertes));
    return p.alertes[0];
  });

  await cas('Nom en commun (alias de l\'une = nom de l\'autre) → forte', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-musc', { id: 'mp-ex-galaxo', nom: 'Galaxolide', numero_cas: null, alias: ['Musc polycyclique'] });
    const p = propositionDe(app, 'mp-ex-musc', 'mp-ex-galaxo');
    verifier(p && p.certitude === 'forte' && p.raisons.some((r) => r === 'Nom en commun : Musc polycyclique'), JSON.stringify(p && p.raisons));
  });

  await cas('Noms proches → faible, score affiché ; noms sans rapport → rien', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-patchouli', { id: 'mp-ex-patchouli-dark', nom: 'Patchouli Oil', numero_cas: null });
    ajouter(app, 'mp-ex-rose', { id: 'mp-ex-oud', nom: 'Oud synthétique', numero_cas: null, famille_olfactive: 'Boisé' });
    const p = propositionDe(app, 'mp-ex-patchouli', 'mp-ex-patchouli-dark');
    verifier(p && /Noms proches \(score \d+ %\)/.test(p.raisons[0]) && ['faible', 'moyenne'].includes(p.certitude), JSON.stringify(p));
    verifier(!app.propositionsFusion().some((x) => [x.gardee.id, x.supprimee.id].includes('mp-ex-oud')), 'paire sans rapport proposée');
    return `${p.raisons[0]}, ${p.certitude}`;
  });

  await cas('« Distinctes » : la paire disparaît, l\'enregistrement est `rejected`, « Proposer à nouveau » la remet', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-linalol-2', nom: 'Linalool' });
    const p = propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-2');
    const n = app.data.alias_candidates.length;
    app.declarerDistinctes(p);
    verifier(!propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-2'), 'toujours proposée');
    const e = app.data.alias_candidates[n];
    verifier(app.data.alias_candidates.length === n + 1 && e.status === 'rejected' && /^distinctes : Même CAS/.test(e.raison) && e.score_similitude === 1, JSON.stringify(e));
    const d = app.pairesDeclareesDistinctes();
    verifier(d.length === 1 && d[0].a.id && d[0].b.id, 'liste des distinctes');
    verifier(nouvellesErreurs(app).length === 0 && app.validerIntegriteDataAuto().avertissements.length === 0, 'intégrité');
    app.proposerANouveau(d[0].id);
    verifier(propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-2') && app.data.alias_candidates.length === n, 'non reproposée');
  });

  await cas('« Distinctes » sur une paire qui a un ancien `pending_review` : il passe en `rejected`', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-linalol-2', nom: 'Linalool' });
    app.data.alias_candidates.push({ id: 'ancien', matiere_a_id: 'mp-ex-linalol-2', matiere_a_nom: 'Linalool', matiere_b_id: 'mp-ex-linalol', matiere_b_nom: 'Linalol', score_similitude: 0.8, raison: 'levenshtein', status: 'pending_review', created_at: '2026-08-01T00:00:00.000Z', confirmed_at: null, confirmed_by: null });
    const n = app.data.alias_candidates.length;
    app.declarerDistinctes(propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-2'));
    const e = app.data.alias_candidates.find((c) => c.id === 'ancien');
    verifier(app.data.alias_candidates.length === n && e.status === 'rejected' && e.score_similitude === 0.8, JSON.stringify(e));
  });

  await cas('Fusionner une paire proposée la retire de la liste', async () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-linalol-2', nom: 'Linalool' });
    const p = propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-2');
    app.choisirPaireFusion(p.gardee.id, p.supprimee.id);
    verifier(await app.fusionnerFiches(p.gardee.id, p.supprimee.id), app.parametres.fusionErreur);
    verifier(app.propositionsFusion().length === 0, 'paire encore proposée');
  });

  await cas('Une paire distincte suit la fusion de l\'une de ses fiches', async () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-linalol-2', nom: 'Linalool' });
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-linalol-3', nom: 'Linalyl', numero_cas: null, fournisseur: 'Autre' });
    app.declarerDistinctes(propositionDe(app, 'mp-ex-linalol', 'mp-ex-linalol-3') || { gardee: fiche(app, 'mp-ex-linalol'), supprimee: fiche(app, 'mp-ex-linalol-3'), raisons: ['test'], score: 1 });
    verifier(await app.fusionnerFiches('mp-ex-linalol', 'mp-ex-linalol-2'), app.parametres.fusionErreur);
    const d = app.pairesDeclareesDistinctes();
    verifier(d.length === 1 && [d[0].a.id, d[0].b.id].sort().join('|') === 'mp-ex-linalol|mp-ex-linalol-3', JSON.stringify(d.map((x) => [x.a.id, x.b.id])));
    verifier(nouvellesErreurs(app).length === 0, 'intégrité');
  });

  await cas('Nom porté aussi par une référence (cas « Ambroxan ») : signalé, jamais proposé', () => {
    const { app } = chargerApplication();
    fiche(app, 'mp-ex-ambre').noms_commerciaux = ['Iris'];
    app._versionData++;
    const c = app.collisionsAvecBibliotheque();
    verifier(c.length === 1 && c[0].nom === 'Iris' && c[0].fiche.id === 'mp-ex-ambre' && c[0].reference.id === 'ref-ex-iris', JSON.stringify(c.map((x) => [x.nom, x.fiche.id, x.reference.id])));
    verifier(app.propositionsFusion().length === 0, 'une référence ne se fusionne pas');
  });

  await cas('Fiches archivées par une ancienne fusion : jamais proposées', () => {
    const { app } = chargerApplication();
    ajouter(app, 'mp-ex-linalol', { id: 'mp-ex-vieux', nom: 'Linalool', status: 'archived_alias', alias_of_id: 'mp-ex-linalol' });
    verifier(app.propositionsFusion().length === 0, 'archivée proposée');
  });

  const largeur = Math.max(...resultats.map((r) => r.nom.length));
  resultats.forEach((r) => console.log(`${r.ok ? '✅' : '❌'} ${r.nom.padEnd(largeur)}${r.detail ? `  — ${r.detail}` : ''}`));
  const echecs = resultats.filter((r) => !r.ok).length;
  console.log(`\n${resultats.length - echecs} / ${resultats.length} cas conformes.`);
  process.exit(echecs ? 1 : 0);
})();
