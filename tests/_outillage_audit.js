// Outillage commun aux tests des correctifs d'audit du
//. Ce n'est pas un test : lancé seul, il ne fait rien.
//
// Même mécanique que test_lot4_fusion.js : les vrais fichiers de src/js/ chargés dans un
// contexte Node, sur les données d'EXEMPLE (app/exemple/) ou fabriquées, en mémoire ;
// aucun fichier n'est écrit.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const DONNEES = path.join(RACINE, 'exemples');

const lire = (f) => JSON.parse(fs.readFileSync(path.join(DONNEES, f), 'utf8'));
const copie = (o) => JSON.parse(JSON.stringify(o));
const source = (nom) => fs.readFileSync(path.join(RACINE, 'src', nom), 'utf8');

// `surcharges` : globales du contexte à remplacer (fetch, confirm, localStorage...).
function chargerApplication({ data = lire('data.json'), biblio = lire('bibliotheque.json'), surcharges = {} } = {}) {
  const bouchon = new Proxy(function () {}, { get: () => bouchon, apply: () => bouchon });
  const contexte = {
    console: { log() {}, info() {}, warn() {}, error: console.error, debug() {} },
    window: {}, document: bouchon, localStorage: bouchon, navigator: {},
    crypto: require('crypto').webcrypto,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, structuredClone,
    fetch: async () => ({ ok: true, status: 200 }),
    confirm: () => true, alert() {},
    ...surcharges,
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
  app._initialLoadDone = true;
  return { app, contexte };
}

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
function bilan() {
  const largeur = Math.max(...resultats.map((r) => r.nom.length));
  resultats.forEach((r) => console.log(`${r.ok ? 'OK    ' : 'ECHEC '} ${r.nom.padEnd(largeur)}${r.detail ? `  — ${r.detail}` : ''}`));
  const echecs = resultats.filter((r) => !r.ok).length;
  console.log(`\n${resultats.length - echecs} / ${resultats.length} cas conformes.`);
  process.exit(echecs ? 1 : 0);
}

module.exports = { RACINE, lire, copie, source, chargerApplication, cas, verifier, bilan };
