// test_base.js — Création et import de la base (electron/base.js). Dossier temporaire uniquement.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const b = require('../electron/base');

const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orgue-base-'));
const RACINE = path.join(__dirname, '..');
const exemple = (nom) => fs.readFileSync(path.join(RACINE, 'exemples', nom));
const tests = [];
const test = (nom, fn) => tests.push({ nom, fn });
const LE_19 = new Date(2026, 11, 19, 18, 0, 0);

test('nature d\'un fichier : data, bibliothèque, ou rien', () => {
  assert.strictEqual(b.natureFichier(exemple('data.json').toString()), 'data');
  assert.strictEqual(b.natureFichier(exemple('bibliotheque.json').toString()), 'bibliotheque');
  assert.strictEqual(b.natureFichier('{pas du json'), null);
  assert.strictEqual(b.natureFichier('[]'), null);
  assert.strictEqual(b.natureFichier('{"nom":"x"}'), null);
});

test('base vide : créée, reconnue, jamais écrasée', () => {
  const d = path.join(dossier(), 'L\'Orgue', 'data');
  b.creerBaseVide(d, '7.1', LE_19);
  const contenu = fs.readFileSync(path.join(d, 'data.json'), 'utf8');
  assert.strictEqual(b.natureFichier(contenu), 'data');
  assert.strictEqual(JSON.parse(contenu).version, '7.1');
  assert.deepStrictEqual(JSON.parse(contenu).matieres_premieres, []);
  assert.throws(() => b.creerBaseVide(d, '7.1'), /EEXIST/);
  assert.strictEqual(fs.readFileSync(path.join(d, 'data.json'), 'utf8'), contenu);
});

test('import : copie fidèle, original renommé et conservé', () => {
  const source = dossier();
  const cible = path.join(dossier(), 'data');
  fs.writeFileSync(path.join(source, 'data.json'), exemple('data.json'));
  fs.writeFileSync(path.join(source, 'ma biblio.json'), exemple('bibliotheque.json'));
  const r = b.importerFichiers([path.join(source, 'data.json'), path.join(source, 'ma biblio.json')], cible, LE_19);
  assert.ok(r.ok, r.erreur);
  assert.ok(fs.readFileSync(path.join(cible, 'data.json')).equals(exemple('data.json')));
  assert.ok(fs.readFileSync(path.join(cible, 'bibliotheque.json')).equals(exemple('bibliotheque.json')));
  assert.deepStrictEqual(fs.readdirSync(source).sort(), ['data (importé le 19-12-2026).json', 'ma biblio (importé le 19-12-2026).json']);
  assert.ok(fs.readFileSync(path.join(source, 'data (importé le 19-12-2026).json')).equals(exemple('data.json')));
});

test('import : le fichier principal seul suffit ; deux imports le même jour ne se marchent pas dessus', () => {
  const source = dossier();
  fs.writeFileSync(path.join(source, 'data (importé le 19-12-2026).json'), 'déjà là');
  fs.writeFileSync(path.join(source, 'data.json'), exemple('data.json'));
  const r = b.importerFichiers([path.join(source, 'data.json')], path.join(dossier(), 'data'), LE_19);
  assert.ok(r.ok, r.erreur);
  assert.strictEqual(path.basename(r.originaux[0].apres), 'data (importé le 19-12-2026 2).json');
  assert.strictEqual(fs.readFileSync(path.join(source, 'data (importé le 19-12-2026).json'), 'utf8'), 'déjà là');
});

test('import refusé sans rien toucher : pas de data, fichier étranger, doublon, cible déjà remplie', () => {
  const source = dossier();
  fs.writeFileSync(path.join(source, 'bibliotheque.json'), exemple('bibliotheque.json'));
  fs.writeFileSync(path.join(source, 'notes.json'), '{"x":1}');
  fs.writeFileSync(path.join(source, 'data.json'), exemple('data.json'));
  fs.writeFileSync(path.join(source, 'data2.json'), exemple('data.json'));
  const cible = path.join(dossier(), 'data');
  const avant = fs.readdirSync(source).sort();
  assert.match(b.importerFichiers([path.join(source, 'bibliotheque.json')], cible).erreur, /fichier principal/);
  assert.match(b.importerFichiers([path.join(source, 'notes.json')], cible).erreur, /pas une base/);
  assert.match(b.importerFichiers([path.join(source, 'data.json'), path.join(source, 'data2.json')], cible).erreur, /même type/);
  fs.mkdirSync(cible, { recursive: true });
  fs.writeFileSync(path.join(cible, 'data.json'), 'base en service');
  assert.match(b.importerFichiers([path.join(source, 'data.json')], cible).erreur, /déjà data\.json/);
  assert.strictEqual(fs.readFileSync(path.join(cible, 'data.json'), 'utf8'), 'base en service');
  assert.deepStrictEqual(fs.readdirSync(source).sort(), avant);
});

test('import refusé si les fichiers sont déjà dans le dossier prévu', () => {
  const cible = dossier();
  fs.writeFileSync(path.join(cible, 'ancien.json'), exemple('data.json'));
  const r = b.importerFichiers([path.join(cible, 'ancien.json')], cible);
  assert.strictEqual(r.ok, false);
  assert.ok(fs.existsSync(path.join(cible, 'ancien.json')));
  assert.ok(!fs.existsSync(path.join(cible, 'data.json')));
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
