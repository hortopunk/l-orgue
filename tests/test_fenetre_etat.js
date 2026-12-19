// test_fenetre_etat.js — Mémoire de la fenêtre Electron (electron/fenetre-etat.js).
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const f = require('../electron/fenetre-etat');

const tests = [];
const test = (nom, fn) => tests.push({ nom, fn });
const ECRAN = [{ x: 0, y: 0, width: 1920, height: 1032 }];
const DEUX = [{ x: 0, y: 0, width: 1920, height: 1032 }, { x: 1920, y: 0, width: 2560, height: 1392 }];

test('bornes normales : restaurées, arrondies', () => {
  assert.deepStrictEqual(f.bornesRestaurables({ x: 960.4, y: 0, width: 960, height: 1032 }, ECRAN), { x: 960, y: 0, width: 960, height: 1032 });
});

test('taille sous le minimum 600 × 400 : refusée', () => {
  assert.strictEqual(f.bornesRestaurables({ x: 0, y: 0, width: 599, height: 800 }, ECRAN), null);
  assert.strictEqual(f.bornesRestaurables({ x: 0, y: 0, width: 800, height: 399 }, ECRAN), null);
});

test('écran débranché : la fenêtre qui y était ne revient pas hors de vue', () => {
  const surSecond = { x: 2500, y: 100, width: 1280, height: 900 };
  assert.ok(f.bornesRestaurables(surSecond, DEUX));
  assert.strictEqual(f.bornesRestaurables(surSecond, ECRAN), null);
});

test('barre du haut hors de l\'écran (fenêtre remontée trop haut) : refusée', () => {
  assert.strictEqual(f.bornesRestaurables({ x: 100, y: -200, width: 800, height: 600 }, ECRAN), null);
});

test('valeurs absentes ou fausses : refusées sans erreur', () => {
  assert.strictEqual(f.bornesRestaurables(null, ECRAN), null);
  assert.strictEqual(f.bornesRestaurables({ x: 'a', y: 0, width: 800, height: 600 }, ECRAN), null);
  assert.strictEqual(f.bornesRestaurables({ x: 0, y: 0, width: 800, height: 600 }, null), null);
});

test('lire / écrire : aller-retour, fichier absent ou illisible = null', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'orgue-fen-'));
  const fichier = path.join(d, 'fenetre.json');
  assert.strictEqual(f.lire(fichier), null);
  assert.ok(f.ecrire(fichier, { bornes: { x: 1, y: 2, width: 800, height: 600 }, agrandie: false }));
  assert.deepStrictEqual(f.lire(fichier), { bornes: { x: 1, y: 2, width: 800, height: 600 }, agrandie: false });
  fs.writeFileSync(fichier, '{pas du json');
  assert.strictEqual(f.lire(fichier), null);
});

let echecs = 0;
for (const { nom, fn } of tests) {
  try { fn(); console.log('  ok  ' + nom); } catch (e) { echecs++; console.log('  ÉCHEC  ' + nom + '\n        ' + e.message); }
}
console.log(`${tests.length - echecs}/${tests.length} tests réussis`);
process.exit(echecs ? 1 : 0);
