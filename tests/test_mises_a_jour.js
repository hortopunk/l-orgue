// test_mises_a_jour.js — Déroulé d'une mise à jour (electron/mises-a-jour.js), avec un
// faux electron-updater et une fausse fenêtre : rien n'est téléchargé ni installé.
// Vérifie surtout la règle « aucune installation sans archive réussie des données ».
'use strict';

const assert = require('assert');
const EventEmitter = require('events');
const { brancherMisesAJour, texteNotes } = require('../electron/mises-a-jour');

function faux({ reponses, archive, presents = { data: true, bibliotheque: true } }) {
  const journalTrace = [];
  const updater = new EventEmitter();
  Object.assign(updater, {
    currentVersion: '1.1.0',
    telecharge: 0,
    installe: 0,
    checkForUpdates() { return Promise.resolve(); },
    downloadUpdate() { this.telecharge++; return Promise.resolve(); },
    quitAndInstall() { this.installe++; },
  });
  const fenetre = new EventEmitter();
  fenetre.detruite = false;
  fenetre.isDestroyed = () => fenetre.detruite;
  fenetre.setProgressBar = () => {};
  fenetre.close = () => { fenetre.detruite = true; fenetre.emit('closed'); };
  const etat = { installation: [], quitte: 0, archives: [], boites: [] };
  const ctx = {
    boite: async (o) => { etat.boites.push(o.message); return { response: reponses.shift() }; },
    fenetre: () => (fenetre.detruite ? null : fenetre),
    archiverDonnees: (motif) => { etat.archives.push(motif); return archive; },
    fichiersPresents: () => presents,
    signalerInstallation: (oui) => etat.installation.push(oui),
    quitter: () => { etat.quitte++; },
    journal: { log: (m) => journalTrace.push(m), warn: (m) => journalTrace.push(m), error: (m) => journalTrace.push(m) },
  };
  const maj = brancherMisesAJour(ctx, updater);
  return { updater, fenetre, etat, maj };
}

const attendre = () => new Promise((r) => setImmediate(r));
const tests = [];
const test = (nom, fn) => tests.push({ nom, fn });

test('accepté : téléchargement, fermeture, archive, puis installation', async () => {
  const f = faux({ reponses: [0, 0], archive: { data: 'data_x_avant-maj-1.2.0.json', bibliotheque: 'b.json' } });
  f.updater.emit('update-available', { version: '1.2.0', releaseNotes: '<p>Nouveau</p>' });
  await attendre();
  assert.strictEqual(f.updater.telecharge, 1);
  f.updater.emit('update-downloaded', {});
  await attendre(); await attendre();
  assert.deepStrictEqual(f.etat.archives, ['maj-1.2.0']);
  assert.strictEqual(f.updater.installe, 1);
  assert.deepStrictEqual(f.etat.installation, [true]);
});

test('« Plus tard » à la proposition : rien n\'est téléchargé', async () => {
  const f = faux({ reponses: [1], archive: {} });
  f.updater.emit('update-available', { version: '1.2.0' });
  await attendre();
  assert.strictEqual(f.updater.telecharge, 0);
  assert.strictEqual(f.updater.installe, 0);
});

test('« Plus tard » après téléchargement : ni archive ni installation', async () => {
  const f = faux({ reponses: [0, 1], archive: {} });
  f.updater.emit('update-available', { version: '1.2.0' });
  await attendre();
  f.updater.emit('update-downloaded', {});
  await attendre();
  assert.strictEqual(f.etat.archives.length, 0);
  assert.strictEqual(f.updater.installe, 0);
  assert.strictEqual(f.fenetre.detruite, false);
});

test('archive ratée : PAS d\'installation, l\'app quitte', async () => {
  const f = faux({ reponses: [0, 0, 0], archive: { data: null, bibliotheque: 'b.json' } });
  f.updater.emit('update-available', { version: '1.2.0' });
  await attendre();
  f.updater.emit('update-downloaded', {});
  await attendre(); await attendre(); await attendre();
  assert.strictEqual(f.updater.installe, 0);
  assert.strictEqual(f.etat.quitte, 1);
  assert.ok(f.etat.boites.includes('Mise à jour annulée'));
  assert.deepStrictEqual(f.etat.installation, [true, false]);
});

test('bibliothèque absente : son archive manquante n\'empêche pas l\'installation', async () => {
  const f = faux({ reponses: [0, 0], archive: { data: 'd.json', bibliotheque: null }, presents: { data: true, bibliotheque: false } });
  f.updater.emit('update-available', { version: '1.2.0' });
  await attendre();
  f.updater.emit('update-downloaded', {});
  await attendre(); await attendre();
  assert.strictEqual(f.updater.installe, 1);
});

test('fermeture annulée par l\'utilisateur : pas d\'archive, pas d\'installation', async () => {
  const f = faux({ reponses: [0, 0], archive: { data: 'd', bibliotheque: 'b' } });
  // La fenêtre refuse de se fermer (sauvegarde en attente, « Rester dans L'Orgue »).
  f.fenetre.close = () => { f.maj.fermetureAnnulee(); };
  f.updater.emit('update-available', { version: '1.2.0' });
  await attendre();
  f.updater.emit('update-downloaded', {});
  await attendre(); await attendre();
  f.fenetre.emit('closed'); // une fermeture ultérieure ordinaire ne doit plus installer
  await attendre();
  assert.strictEqual(f.etat.archives.length, 0);
  assert.strictEqual(f.updater.installe, 0);
  assert.deepStrictEqual(f.etat.installation, [true, false]);
});

test('erreur réseau : silencieuse', async () => {
  const f = faux({ reponses: [], archive: {} });
  f.updater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
  await attendre();
  assert.strictEqual(f.etat.boites.length, 0);
});

test('notes de version : HTML retiré, longueur bornée', async () => {
  assert.strictEqual(texteNotes('<h2>1.2.0</h2><ul><li>Plus rapide</li></ul>'), '1.2.0 Plus rapide');
  assert.ok(texteNotes('x'.repeat(2000)).length <= 601);
  assert.strictEqual(texteNotes(null), '');
});

(async () => {
  let echecs = 0;
  for (const { nom, fn } of tests) {
    try {
      await fn();
      console.log(`OK   ${nom}`);
    } catch (err) {
      echecs++;
      console.log(`ECHEC ${nom}\n     ${err.stack}`);
    }
  }
  console.log(`\n${tests.length - echecs}/${tests.length} tests reussis`);
  process.exit(echecs ? 1 : 0);
})();
