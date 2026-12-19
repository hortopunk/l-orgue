// test_garde_fous.js — Contrôles de l'application de bureau (electron/garde-fous.js) :
// présence de l'autre PC, copies en conflit de la synchronisation, dossier de données,
// version trop récente. Dossier temporaire uniquement.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const g = require('../electron/garde-fous');

const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orgue-gf-'));
const tests = [];
const test = (nom, fn) => tests.push({ nom, fn });

test('présence : l\'autre PC récent est signalé, pas moi, pas un signal vieux de 10 min', () => {
  const d = dossier();
  const t = Date.parse('2026-12-16T12:00:00Z');
  assert.ok(g.signalerPresence(d, 'PC-SALON', 'x', t - 2 * 60000));
  g.signalerPresence(d, 'PC-BUREAU', 'x', t);
  g.signalerPresence(d, 'PC-ANCIEN', 'x', t - 10 * 60000);
  const actifs = g.autresPcActifs(d, 'PC-BUREAU', t);
  assert.deepStrictEqual(actifs, [{ pc: 'PC-SALON', minutes: 2 }]);
  g.retirerPresence(d, 'PC-SALON');
  assert.deepStrictEqual(g.autresPcActifs(d, 'PC-BUREAU', t), []);
});

test('présence : fichier illisible ignoré, dossier absent = aucun', () => {
  const d = dossier();
  fs.writeFileSync(path.join(d, '.orgue-presence-X.json'), '{pas du json');
  assert.deepStrictEqual(g.autresPcActifs(d, 'MOI'), []);
  assert.deepStrictEqual(g.autresPcActifs(path.join(d, 'absent'), 'MOI'), []);
  assert.strictEqual(g.signalerPresence(path.join(d, 'absent'), 'MOI', 'x'), false);
});

test('copies en conflit : détectées ; archives et sauvegardes ignorées', () => {
  const d = dossier();
  for (const nom of ['data.json', 'bibliotheque.json', 'data (1).json', 'data_Conflict_PC-SALON_2026-12-16.json',
    'bibliotheque (copie en conflit).json', 'data_16-12-2026_10-00-00.json', 'data_AVANT_fusion.json', 'notes.txt']) {
    fs.writeFileSync(path.join(d, nom), '{}');
  }
  const noms = g.copiesEnConflit(d).map((c) => c.nom).sort();
  assert.deepStrictEqual(noms, ['bibliotheque (copie en conflit).json', 'data (1).json', 'data_Conflict_PC-SALON_2026-12-16.json']);
});

test('état du dossier : introuvable, sans-data, ok — sans rien créer', () => {
  const d = dossier();
  assert.strictEqual(g.etatDossierDonnees(path.join(d, 'absent')), 'introuvable');
  assert.strictEqual(g.etatDossierDonnees(null), 'introuvable');
  assert.strictEqual(g.etatDossierDonnees(d), 'sans-data');
  assert.deepStrictEqual(fs.readdirSync(d), []);
  fs.writeFileSync(path.join(d, 'data.json'), '{}');
  assert.strictEqual(g.etatDossierDonnees(d), 'ok');
});

test('version trop récente : seul le fichier plus récent est signalé', () => {
  const d = dossier();
  fs.writeFileSync(path.join(d, 'data.json'), JSON.stringify({ version: '7.2' }));
  fs.writeFileSync(path.join(d, 'bibliotheque.json'), JSON.stringify({ version: '7.1' }));
  assert.deepStrictEqual(g.fichiersTropRecents(d, '7.1'), [{ nom: 'data.json', version: '7.2' }]);
  assert.deepStrictEqual(g.fichiersTropRecents(d, '7.2'), []);
});

test('mode développement : refuse un dossier sans marqueur et le dossier des vraies données', () => {
  const reel = dossier();
  const testOk = dossier();
  fs.writeFileSync(path.join(testOk, g.MARQUEUR_TEST), 'test');
  assert.strictEqual(g.refusDossierDev(reel, []), 'sans-marqueur');
  assert.strictEqual(g.refusDossierDev(testOk, []), null);
  assert.ok(g.estDossierDeTest(testOk));
  assert.ok(!g.estDossierDeTest(reel));
  assert.ok(!g.estDossierDeTest(path.join(reel, 'absent')));
  // Le dossier réglé pour l'application installée est refusé même s'il porte le marqueur,
  // quelle que soit l'écriture du chemin (casse, barre finale).
  fs.writeFileSync(path.join(reel, g.MARQUEUR_TEST), 'test');
  assert.strictEqual(g.refusDossierDev(reel, [reel.toUpperCase() + path.sep]), 'reel');
});

test('sauvegarde avant nouvelle version : copie fidèle et horodatée dans sauvegardes\\', () => {
  const d = dossier();
  fs.writeFileSync(path.join(d, 'data.json'), '{"version":"7.1","é":1}');
  fs.writeFileSync(path.join(d, 'bibliotheque.json'), '{"version":"7.1"}');
  const r = g.sauvegarderAvantVersion(d, '2.0.0', new Date(2026, 11, 19, 18, 5, 9));
  assert.ok(r.ok, r.erreur);
  assert.strictEqual(path.basename(r.dossier), 'avant-version-2.0.0_2026-12-19_18-05-09');
  assert.strictEqual(path.dirname(r.dossier), path.join(d, 'sauvegardes'));
  assert.strictEqual(fs.readFileSync(path.join(r.dossier, 'data.json'), 'utf8'), '{"version":"7.1","é":1}');
  assert.ok(fs.existsSync(path.join(r.dossier, 'bibliotheque.json')));
  // Les originaux ne bougent pas, et la copie n'est pas prise pour un conflit.
  assert.ok(fs.existsSync(path.join(d, 'data.json')));
  assert.deepStrictEqual(g.copiesEnConflit(d), []);
});

test('sauvegarde avant nouvelle version : échec signalé sans données', () => {
  const r = g.sauvegarderAvantVersion(dossier(), '2.0.0');
  assert.strictEqual(r.ok, false);
  assert.ok(r.erreur);
});

let echecs = 0;
for (const { nom, fn } of tests) {
  try {
    fn();
    console.log(`OK   ${nom}`);
  } catch (err) {
    echecs++;
    console.log(`ECHEC ${nom}\n     ${err.stack}`);
  }
}
console.log(`\n${tests.length - echecs}/${tests.length} tests reussis`);
process.exit(echecs ? 1 : 0);
