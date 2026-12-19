#!/usr/bin/env node
// test_version_active.js — invariant « une seule version active par lignée » au chargement
// (audit du 14/11/2026, constat B1 de outils/audit/JUGEMENT.md).
//
// Même mécanique que test_lot4_fusion.js : les vrais fichiers de src/js/ chargés dans un
// contexte Node ; les lignées sont fabriquées en mémoire, aucun fichier n'est lu ni écrit.
// Usage : node tests/test_version_active.js   (code de sortie 1 si un cas échoue)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RACINE = path.resolve(__dirname, '..');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];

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

// Une lignée : la mère puis ses versions ; `actives` liste ce qui est actif au départ
// ('mere', 'V1', 'V2'...).
function lignee(versions, actives) {
  const mere = { id: 'm', type: 'formule', nom: 'Essai', parent_id: null, version_label: '', est_version_active: actives.includes('mere') };
  const enfants = versions.map((label) => ({
    id: label, type: 'formule', nom: 'Essai', parent_id: 'm', version_label: label, est_version_active: actives.includes(label),
  }));
  return { accords: [], formules: [mere, ...enfants], matieres: [] };
}
function activesApres(data) {
  app.fixerVersionsActivesAuto(data);
  return data.formules.filter(f => f.est_version_active === true).map(f => (f.parent_id ? f.version_label : 'mere')).join(',');
}

const CAS = [
  // [intitulé, versions, actives au départ, actives attendues]
  ['mère seule active, sans version : inchangé', [], ['mere'], 'mere'],
  ['mère seule inactive, sans version : la mère devient active', [], [], 'mere'],
  ['B1 — mère active, une version inactive : la mère RESTE active', ['V1'], ['mere'], 'mere'],
  ['B1 — mère active, deux versions inactives : la mère RESTE active', ['V1', 'V2'], ['mere'], 'mere'],
  ['une version active, mère inactive : inchangé', ['V1', 'V2'], ['V2'], 'V2'],
  ['9.4 — mère ET une version actives : la mère est désactivée, la version gardée', ['V1', 'V2'], ['mere', 'V2'], 'V2'],
  ['aucune active, des versions existent : le plus petit libellé', ['V2', 'V1'], [], 'V1'],
  ['deux versions actives : le plus petit libellé seul', ['V1', 'V2'], ['V1', 'V2'], 'V1'],
  ['mère et deux versions actives : le plus petit libellé seul', ['V1', 'V2'], ['mere', 'V1', 'V2'], 'V1'],
];

let echecs = 0;
CAS.forEach(([intitule, versions, actives, attendu]) => {
  const obtenu = activesApres(lignee(versions, actives));
  const ok = obtenu === attendu;
  if (!ok) echecs++;
  console.log(`${ok ? 'OK    ' : 'ECHEC '} ${intitule}${ok ? '' : ` — attendu "${attendu}", obtenu "${obtenu}"`}`);
});

// Second passage : une lignée conforme ne doit plus rien signaler.
const stable = lignee(['V1'], ['mere']);
app.fixerVersionsActivesAuto(stable);
const rapport = app.fixerVersionsActivesAuto(stable);
const okStable = rapport && Array.isArray(rapport.corrections) && rapport.corrections.length === 0;
if (!okStable) echecs++;
console.log(`${okStable ? 'OK    ' : 'ECHEC '} lignée conforme : aucune correction signalée`);

console.log(`\n${CAS.length + 1 - echecs}/${CAS.length + 1} cas réussis`);
process.exit(echecs ? 1 : 0);
