// test_serveur.js — Serveur local (launcher/serveur.js) : lecture/écriture, refus de
// conflit (409), garde-fou de version (423), archives doublées, dossier d'archives
// injoignable, archive forcée, origine non locale. Tout se passe dans un dossier
// temporaire : aucune donnée réelle n'est lue ni écrite.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { creerServeur, comparerVersions, lireVersionDonneesDuFront } = require('../launcher/serveur');

const RACINE = path.join(__dirname, '..');
const silencieux = { log() {}, warn() {}, error() {} };

function preparer(versionFichier = '7.1') {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'orgue-test-'));
  const donnees = path.join(dossier, 'donnees');
  fs.mkdirSync(donnees);
  const data = { version: versionFichier, matieres_premieres: [{ id: 'm1', nom: 'Ambre gris' }], accords: [], formules: [] };
  fs.writeFileSync(path.join(donnees, 'data.json'), JSON.stringify(data), 'utf8');
  return {
    dossier,
    dataJsonPath: path.join(donnees, 'data.json'),
    bibliothequeJsonPath: path.join(donnees, 'bibliotheque.json'),
    archivesNas: path.join(donnees, 'archives', 'donnees-auto'),
    archivesLocales: path.join(dossier, 'local', 'donnees-auto'),
  };
}

async function avecServeur(env, options, fn) {
  const serveur = creerServeur(Object.assign({
    publicDir: path.join(RACINE, 'src'),
    dataJsonPath: env.dataJsonPath,
    bibliothequeJsonPath: env.bibliothequeJsonPath,
    archivesData: [env.archivesNas, env.archivesLocales],
    archivesBibliotheque: [path.join(env.dossier, 'local', 'biblio-auto')],
    port: 0,
    versionDonnees: '7.1',
    journal: silencieux,
  }, options));
  const { port } = await serveur.demarrer();
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base, serveur);
  } finally {
    await serveur.arreter();
  }
}

const corps = (extra = {}) => JSON.stringify(Object.assign({ version: '7.1', matieres_premieres: [], accords: [], formules: [] }, extra));

const tests = [];
const test = (nom, fn) => tests.push({ nom, fn });

test('comparerVersions', async () => {
  assert.strictEqual(comparerVersions('7.1', '7.1'), 0);
  assert.strictEqual(comparerVersions('7.10', '7.9'), 1);
  assert.strictEqual(comparerVersions('7', '7.1'), -1);
  assert.strictEqual(comparerVersions('8.0', '7.1'), 1);
  assert.strictEqual(comparerVersions('x', '7.1'), null);
});

test('la version du front est lue dans app.js', async () => {
  assert.strictEqual(lireVersionDonneesDuFront(path.join(RACINE, 'src')), '7.1');
});

test('GET puis POST avec la bonne révision : écrit, archive dans les deux dossiers', async () => {
  const env = preparer();
  await avecServeur(env, {}, async (base) => {
    const r = await fetch(`${base}/api/data`);
    assert.strictEqual(r.status, 200);
    const revision = r.headers.get('x-revision');
    const p = await fetch(`${base}/api/data?base=${revision}`, { method: 'POST', body: corps({ note: 'é' }) });
    assert.strictEqual(p.status, 200);
    assert.strictEqual(JSON.parse(fs.readFileSync(env.dataJsonPath, 'utf8')).note, 'é');
    assert.strictEqual(fs.readdirSync(env.archivesNas).length, 1);
    assert.strictEqual(fs.readdirSync(env.archivesLocales).length, 1);
    assert.ok(!fs.existsSync(env.dataJsonPath + '.tmp'));
  });
});

test('POST avec une révision périmée : 409, fichier intact', async () => {
  const env = preparer();
  const avant = fs.readFileSync(env.dataJsonPath, 'utf8');
  await avecServeur(env, {}, async (base) => {
    const p = await fetch(`${base}/api/data?base=perimee`, { method: 'POST', body: corps() });
    assert.strictEqual(p.status, 409);
  });
  assert.strictEqual(fs.readFileSync(env.dataJsonPath, 'utf8'), avant);
});

test('fichier écrit par une version plus récente : 423, fichier intact, rien archivé', async () => {
  const env = preparer('7.2');
  const avant = fs.readFileSync(env.dataJsonPath, 'utf8');
  await avecServeur(env, {}, async (base) => {
    const p = await fetch(`${base}/api/data`, { method: 'POST', body: corps() });
    assert.strictEqual(p.status, 423);
    const json = await p.json();
    assert.strictEqual(json.versionDisque, '7.2');
  });
  assert.strictEqual(fs.readFileSync(env.dataJsonPath, 'utf8'), avant);
  assert.ok(!fs.existsSync(env.archivesNas));
});

test('fichier en version plus ancienne : écriture acceptée', async () => {
  const env = preparer('7.0');
  await avecServeur(env, {}, async (base) => {
    const p = await fetch(`${base}/api/data`, { method: 'POST', body: corps() });
    assert.strictEqual(p.status, 200);
  });
});

test('un dossier d\'archives injoignable n\'empêche ni l\'autre archive ni l\'écriture', async () => {
  const env = preparer();
  // Un FICHIER à la place du dossier : mkdir et copie échouent, comme un lecteur absent.
  fs.mkdirSync(path.dirname(env.archivesNas), { recursive: true });
  fs.writeFileSync(env.archivesNas, 'pas un dossier');
  await avecServeur(env, {}, async (base) => {
    const p = await fetch(`${base}/api/data`, { method: 'POST', body: corps({ note: 'ok' }) });
    assert.strictEqual(p.status, 200);
  });
  assert.strictEqual(fs.readdirSync(env.archivesLocales).length, 1);
  assert.strictEqual(JSON.parse(fs.readFileSync(env.dataJsonPath, 'utf8')).note, 'ok');
});

test('archive forcée et archiverTout : un exemplaire par dossier, suffixe du motif', async () => {
  const env = preparer();
  await avecServeur(env, {}, async (base, serveur) => {
    const p = await fetch(`${base}/api/archive?motif=fusion`, { method: 'POST' });
    assert.strictEqual(p.status, 200);
    assert.ok((await p.json()).archive.endsWith('_avant-fusion.json'));
    const r = serveur.archiverTout('maj-1.1.0');
    assert.ok(r.data.endsWith('_avant-maj-1.1.0.json'));
    assert.strictEqual(r.bibliotheque, null); // bibliotheque.json absent : rien à archiver
    assert.strictEqual(fs.readdirSync(env.archivesNas).length, 2);
    assert.strictEqual(fs.readdirSync(env.archivesLocales).length, 2);
  });
});

test('archive forcée sans aucun dossier joignable : 500 (le remplacement sera refusé)', async () => {
  const env = preparer();
  for (const d of [env.archivesNas, env.archivesLocales]) {
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.writeFileSync(d, 'pas un dossier');
  }
  await avecServeur(env, {}, async (base) => {
    const p = await fetch(`${base}/api/archive`, { method: 'POST' });
    assert.strictEqual(p.status, 500);
  });
});

test('bibliothèque absente : GET vide avec révision « absent », puis création', async () => {
  const env = preparer();
  await avecServeur(env, {}, async (base) => {
    const r = await fetch(`${base}/api/bibliotheque`);
    assert.strictEqual(r.headers.get('x-revision'), 'absent');
    const p = await fetch(`${base}/api/bibliotheque?base=absent`, { method: 'POST', body: JSON.stringify({ version: '7.1', matieres: [], accords: [], formules: [] }) });
    assert.strictEqual(p.status, 200);
    assert.ok(fs.existsSync(env.bibliothequeJsonPath));
  });
});

test('origine non locale refusée, fichiers statiques servis', async () => {
  const env = preparer();
  await avecServeur(env, {}, async (base) => {
    const p = await fetch(`${base}/api/data`, { method: 'POST', body: corps(), headers: { Origin: 'http://exemple.com' } });
    assert.strictEqual(p.status, 403);
    const page = await fetch(`${base}/`);
    assert.strictEqual(page.status, 200);
    assert.ok((await page.text()).includes('<html'));
  });
});

test('lecture seule : POST et archive refusés en 423, fichier intact ; surEcriture appelée sinon', async () => {
  const env = preparer();
  const avant = fs.readFileSync(env.dataJsonPath, 'utf8');
  const ecritures = [];
  await avecServeur(env, { surEcriture: (cle, rev) => ecritures.push([cle, rev]) }, async (base, serveur) => {
    serveur.definirLectureSeule('Ouvert sur un autre PC');
    const p = await fetch(`${base}/api/data`, { method: 'POST', body: corps() });
    assert.strictEqual(p.status, 423);
    assert.strictEqual((await p.json()).error, 'Ouvert sur un autre PC');
    assert.strictEqual((await fetch(`${base}/api/archive`, { method: 'POST' })).status, 423);
    assert.strictEqual(fs.readFileSync(env.dataJsonPath, 'utf8'), avant);
    assert.strictEqual(ecritures.length, 0);
    serveur.definirLectureSeule(null);
    const ok = await fetch(`${base}/api/data`, { method: 'POST', body: corps() });
    assert.strictEqual(ok.status, 200);
    assert.deepStrictEqual(ecritures.map((e) => e[0]), ['data']);
    assert.strictEqual(ecritures[0][1], (await ok.json()).revision);
  });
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
