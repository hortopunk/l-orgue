// serveur.js — Serveur local de L'Orgue, démarré par electron/main.js.
// Il sert src/ (front Alpine), expose /api/data et /api/bibliotheque (lecture/écriture de
// data.json et bibliotheque.json, schéma des données) et /api/archive, et archive les deux
// fichiers. Aucun chemin n'est déduit ici : tout vient des options de creerServeur().
//
// Deux protections au service de l'intégrité des données :
//  - plusieurs dossiers d'archives par fichier (ex. NAS + disque local du PC) : chaque
//    archive est copiée dans chacun, l'échec d'un dossier n'empêche pas les autres ;
//  - garde-fou de version (option versionDonnees) : un fichier écrit par une version
//    PLUS RÉCENTE de L'Orgue (autre PC déjà mis à jour) n'est jamais réécrit par celle-ci,
//    qui pourrait perdre des champs qu'elle ne connaît pas. Réponse 423, rien n'est écrit.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function nowInParis() {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(new Date());

  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    day: get('day'),
    month: get('month'),
    year: get('year'),
    hour: get('hour').replace('24', '00'),
    minute: get('minute'),
    second: get('second')
  };
}

function archiveFileName(prefixe = 'data_') {
  const t = nowInParis();
  return `${prefixe}${t.day}-${t.month}-${t.year}_${t.hour}-${t.minute}-${t.second}.json`;
}

function logTimestamp() {
  const t = nowInParis();
  return `${t.day}/${t.month}/${t.year} ${t.hour}:${t.minute}`;
}

// Compare deux numéros de version "7.1", "7.10", "8" segment par segment.
// Renvoie -1, 0 ou 1 ; null si l'un des deux n'est pas un numéro lisible.
function comparerVersions(a, b) {
  const segments = (v) => String(v ?? '').trim().split('.').map((n) => parseInt(n, 10));
  const sa = segments(a);
  const sb = segments(b);
  if (sa.some((n) => !Number.isFinite(n)) || sb.some((n) => !Number.isFinite(n))) return null;
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
    const x = sa[i] || 0;
    const y = sb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

// Version du schéma portée par un contenu JSON (champ racine "version"), ou null.
function versionDuContenu(contenu) {
  try {
    const obj = JSON.parse(String(contenu).replace(/^﻿/, ''));
    return obj && typeof obj === 'object' && obj.version != null ? String(obj.version) : null;
  } catch (_) {
    return null;
  }
}

// Lit la constante VERSION_DONNEES dans src/js/app.js : la version de schéma que connaît
// CE code. Une seule source de vérité (app.js), jamais recopiée à la main ailleurs.
function lireVersionDonneesDuFront(publicDir) {
  const source = fs.readFileSync(path.join(publicDir, 'js', 'app.js'), 'utf8');
  const m = source.match(/const\s+VERSION_DONNEES\s*=\s*['"]([^'"]+)['"]/);
  return m ? m[1] : null;
}

function revisionDe(contenu) {
  return crypto.createHash('sha1').update(contenu, 'utf8').digest('hex');
}

// Throttle d'archivage : n'archive un fichier avant écrasement que si plus
// de 10 min se sont écoulées depuis son dernier archivage. Horodatage tenu PAR FICHIER.
const INTERVALLE_MIN_ARCHIVAGE_MS = 10 * 60 * 1000;

// Rotation : au-delà de 100 archives à la racine d'un dossier, les plus
// anciennes (par mtime, jamais par nom : JJ-MM-AAAA ne se trie pas) partent dans
// <dossier>/archives_anciennes/. Aucune suppression : purge manuelle par l'utilisateur.
const LIMITE_ARCHIVES_RACINE = 100;

// Plafond du corps POST, compté en octets : 50 Mo.
const LIMITE_CORPS_POST_OCTETS = 50 * 1024 * 1024;

// Révision annoncée quand le fichier n'existe pas encore (bibliothèque).
const REVISION_ABSENT = 'absent';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

// Index.html jamais conservé (serveur éteint = erreur franche, pas de
// page fantôme) ; les autres fichiers sont revalidés à chaque chargement.
function enTetesCache(ext) {
  if (ext === '.html') {
    return {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    };
  }
  return { 'Cache-Control': 'no-cache' };
}

const JSON_SANS_CACHE = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

function enListe(valeur) {
  if (!valeur) return [];
  return (Array.isArray(valeur) ? valeur : [valeur]).filter(Boolean);
}

/**
 * @param {object} options
 * @param {string} options.publicDir            dossier src/ à servir
 * @param {string} options.dataJsonPath         chemin de data.json
 * @param {string} options.bibliothequeJsonPath chemin de bibliotheque.json
 * @param {string|string[]} options.archivesData        dossier(s) d'archives de data.json
 * @param {string|string[]} options.archivesBibliotheque dossier(s) d'archives de la bibliothèque
 * @param {number} options.port                 port d'écoute (boucle locale uniquement)
 * @param {string|null} [options.versionDonnees] version de schéma connue de ce code ; si
 *        fournie, un fichier en version plus récente n'est jamais réécrit (423)
 * @param {object} [options.journal]            { log, warn, error } (console par défaut)
 * @param {function} [options.surEcriture]      appelée (cle, revision) après chaque écriture
 *        réussie : permet à l'appelant de reconnaître ses propres écritures sur le disque
 */
function creerServeur(options) {
  const journal = options.journal || console;
  const PUBLIC_DIR = path.resolve(options.publicDir);
  const versionDonnees = options.versionDonnees || null;
  let portEcoute = options.port;
  // Lecture seule (message affiché à l'utilisateur), ou null.
  // Posée par l'application de bureau quand L'Orgue est ouvert sur l'autre PC et que
  // l'utilisateur choisit de consulter sans écrire.
  let lectureSeule = null;

  // Les deux fichiers partagent EXACTEMENT le même
  // mécanisme (révision SHA-1, 409, écriture atomique, archivage) : une implémentation,
  // paramétrée par ce descripteur. `champs` = tableaux exigés au POST ; `vide` = réponse
  // du GET quand le fichier n'existe pas (null = 503 ; pour data.json, une base vide est servie
  // seulement quand aucune base n'est liée : option donneesVides, en lecture seule).
  const FICHIERS = {
    data: {
      nom: 'data.json',
      chemin: options.dataJsonPath,
      archives: enListe(options.archivesData),
      prefixe: 'data_',
      champs: ['matieres_premieres', 'accords', 'formules'],
      vide: options.donneesVides || null,
      horodatageDerniereArchive: 0,
    },
    bibliotheque: {
      nom: 'bibliotheque.json',
      chemin: options.bibliothequeJsonPath,
      archives: enListe(options.archivesBibliotheque),
      prefixe: 'bibliotheque_',
      champs: ['matieres', 'accords', 'formules'],
      vide: { version: '7.1', matieres: [], accords: [], formules: [], meta: { modifie_le: null, source: '', note: '' } },
      horodatageDerniereArchive: 0,
    },
  };

  function rotationArchives(fichier, dossier) {
    const fichiersArchive = fs.readdirSync(dossier)
      .filter((nom) => nom.startsWith(fichier.prefixe) && nom.endsWith('.json'))
      .map((nom) => {
        const chemin = path.join(dossier, nom);
        return { nom, chemin, mtime: fs.statSync(chemin).mtime.getTime() };
      });

    if (fichiersArchive.length <= LIMITE_ARCHIVES_RACINE) return;

    fichiersArchive.sort((a, b) => a.mtime - b.mtime);
    const dossierAnciennes = path.join(dossier, 'archives_anciennes');
    if (!fs.existsSync(dossierAnciennes)) fs.mkdirSync(dossierAnciennes, { recursive: true });

    const nombreADeplacer = fichiersArchive.length - LIMITE_ARCHIVES_RACINE;
    for (let i = 0; i < nombreADeplacer; i++) {
      fs.renameSync(fichiersArchive[i].chemin, path.join(dossierAnciennes, fichiersArchive[i].nom));
    }
    journal.log(`[${logTimestamp()}] rotation archives (${dossier}) : ${nombreADeplacer} fichier(s) deplace(s) vers archives_anciennes/`);
  }

  // Copie le fichier dans chacun de ses dossiers d'archives. Renvoie le nom de l'archive
  // si AU MOINS une copie a réussi, null sinon (chaque échec est journalisé).
  function archiverFichier(fichier, nomArchive) {
    if (!fs.existsSync(fichier.chemin)) return null;
    let reussie = false;
    for (const dossier of fichier.archives) {
      try {
        if (!fs.existsSync(dossier)) fs.mkdirSync(dossier, { recursive: true });
        fs.copyFileSync(fichier.chemin, path.join(dossier, nomArchive));
        reussie = true;
        journal.log(`[${logTimestamp()}] ${fichier.nom} archive vers ${path.join(dossier, nomArchive)}`);
        try {
          rotationArchives(fichier, dossier);
        } catch (err) {
          journal.error(`[archive] Rotation impossible dans ${dossier} (${err.message})`);
        }
      } catch (err) {
        journal.error(`[archive] Archivage de ${fichier.nom} impossible dans ${dossier} (${err.message})`);
      }
    }
    return reussie ? nomArchive : null;
  }

  function serveStatic(req, res) {
    let reqPath = decodeURIComponent(req.url.split('?')[0]);
    if (reqPath === '/') reqPath = '/index.html';

    // Path.join normalise les '..' AVANT le contrôle, et le contrôle
    // compare des frontières de DOSSIER (préfixe + séparateur), pas du texte.
    const filePath = path.join(PUBLIC_DIR, reqPath);
    if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403, enTetesCache('.html'));
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404, enTetesCache('.html'));
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, Object.assign(
        { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' },
        enTetesCache(ext)
      ));
      res.end(content);
    });
  }

  function handleGetData(req, res, fichier) {
    try {
      if (!fs.existsSync(fichier.chemin)) {
        if (fichier.vide) {
          res.writeHead(200, Object.assign({ 'X-Revision': REVISION_ABSENT }, JSON_SANS_CACHE));
          res.end(JSON.stringify(fichier.vide));
          return;
        }
        res.writeHead(503, JSON_SANS_CACHE);
        res.end(JSON.stringify({ error: `${fichier.nom} introuvable à ${fichier.chemin}` }));
        return;
      }
      const content = fs.readFileSync(fichier.chemin, 'utf8');
      res.writeHead(200, Object.assign({ 'X-Revision': revisionDe(content) }, JSON_SANS_CACHE));
      res.end(content);
    } catch (err) {
      journal.error(`[data] Erreur de lecture de ${fichier.nom} (${fichier.chemin}) : ${err.message}`);
      res.writeHead(500, JSON_SANS_CACHE);
      res.end(JSON.stringify({ error: `Lecture de ${fichier.nom} impossible.` }));
    }
  }

  function refuserLectureSeule(req, res) {
    req.resume();
    res.writeHead(423, JSON_SANS_CACHE);
    res.end(JSON.stringify({ error: lectureSeule, lectureSeule: true }));
  }

  function handlePostData(req, res, fichier) {
    if (lectureSeule) return refuserLectureSeule(req, res);
    // SetEncoding('utf8') OBLIGATOIRE : sans lui, un caractère accentué à
    // cheval sur deux chunks devenait U+FFFD (corruption silencieuse constatée en 08/2026).
    req.setEncoding('utf8');
    let body = '';
    let octetsRecus = 0;
    let corpsTropGros = false;
    req.on('data', (chunk) => {
      if (corpsTropGros) return;
      octetsRecus += Buffer.byteLength(chunk, 'utf8');
      if (octetsRecus > LIMITE_CORPS_POST_OCTETS) {
        corpsTropGros = true;
        body = '';
        journal.error(`[data] POST refuse : corps > ${Math.round(LIMITE_CORPS_POST_OCTETS / 1024 / 1024)} Mo (limite PHASE 9.3).`);
        res.writeHead(413, JSON_SANS_CACHE);
        res.end(JSON.stringify({ error: `Corps de requete trop volumineux (limite ${Math.round(LIMITE_CORPS_POST_OCTETS / 1024 / 1024)} Mo).` }));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (corpsTropGros) return;
      let obj;
      try {
        obj = JSON.parse(body);
      } catch (err) {
        res.writeHead(400, JSON_SANS_CACHE);
        res.end(JSON.stringify({ error: 'JSON invalide.' }));
        return;
      }

      const formeValide = obj && typeof obj === 'object' && !Array.isArray(obj)
        && fichier.champs.every((champ) => Array.isArray(obj[champ]));
      if (!formeValide) {
        res.writeHead(400, JSON_SANS_CACHE);
        res.end(JSON.stringify({ error: `Structure inattendue : ${fichier.champs.join('/')} requis.` }));
        return;
      }

      // Contenu actuel du disque : sert à la révision (409) et au garde-fou de version.
      let contenuDisque = null;
      try {
        if (fs.existsSync(fichier.chemin)) contenuDisque = fs.readFileSync(fichier.chemin, 'utf8');
      } catch (err) {
        journal.error(`[data] Lecture de ${fichier.nom} impossible avant ecriture (${err.message})`);
        res.writeHead(500, JSON_SANS_CACHE);
        res.end(JSON.stringify({ error: `Lecture de ${fichier.nom} impossible.` }));
        return;
      }

      // Garde-fou de version (voir l'en-tête du fichier).
      if (versionDonnees && contenuDisque !== null) {
        const versionDisque = versionDuContenu(contenuDisque);
        if (versionDisque && comparerVersions(versionDisque, versionDonnees) === 1) {
          journal.error(`[${logTimestamp()}] ecriture refusee : ${fichier.nom} est en version ${versionDisque}, plus recente que celle de ce programme (${versionDonnees})`);
          res.writeHead(423, JSON_SANS_CACHE);
          res.end(JSON.stringify({
            error: `${fichier.nom} a été enregistré par une version plus récente de L'Orgue (données v${versionDisque}). Mettez L'Orgue à jour sur ce PC : rien n'a été écrit.`,
            versionDisque,
            versionProgramme: versionDonnees,
          }));
          return;
        }
      }

      // Concurrence optimiste (autre onglet, autre PC, ou fichier modifié à la main).
      const base = new URL(req.url, 'http://localhost').searchParams.get('base');
      if (base && contenuDisque !== null) {
        const revision = revisionDe(contenuDisque);
        if (revision !== base) {
          journal.log(`[${logTimestamp()}] ecriture refusee : ${fichier.nom} modifie depuis le chargement (autre onglet, autre PC ou fichier)`);
          res.writeHead(409, JSON_SANS_CACHE);
          res.end(JSON.stringify({ error: `${fichier.nom} a ete modifie depuis votre chargement.`, revision }));
          return;
        }
      }

      // L'archive n'est qu'un filet : son échec est journalisé,
      // l'écriture continue et la prochaine sauvegarde retentera l'archive.
      if (contenuDisque !== null) {
        const maintenant = Date.now();
        if (maintenant - fichier.horodatageDerniereArchive > INTERVALLE_MIN_ARCHIVAGE_MS) {
          if (archiverFichier(fichier, archiveFileName(fichier.prefixe))) {
            fichier.horodatageDerniereArchive = maintenant;
          }
        }
      }

      // Écriture atomique : fichier temporaire puis renommage.
      const tmpPath = fichier.chemin + '.tmp';
      try {
        fs.writeFileSync(tmpPath, body, 'utf8');
        fs.renameSync(tmpPath, fichier.chemin);
        journal.log(`[${logTimestamp()}] ${fichier.nom} ecrit (${fichier.chemin})`);
        if (options.surEcriture) {
          try { options.surEcriture(fichier === FICHIERS.data ? 'data' : 'bibliotheque', revisionDe(body)); } catch (_) { /* l'écriture a réussi */ }
        }
        res.writeHead(200, JSON_SANS_CACHE);
        res.end(JSON.stringify({ ok: true, revision: revisionDe(body) }));
      } catch (err) {
        journal.error(`[data] Erreur lors de l'ecriture de ${fichier.nom} (${err.message})`);
        try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) { /* rien de plus à faire */ }
        res.writeHead(500, JSON_SANS_CACHE);
        res.end(JSON.stringify({ error: `Ecriture de ${fichier.nom} impossible.` }));
      }
    });
  }

  // Archive FORCÉE de data.json avant un remplacement de toute la base. Ignore
  // l'intervalle de 10 min. Un échec (aucun dossier d'archives joignable) renvoie 500 :
  // l'application refuse alors le remplacement.
  function handlePostArchive(req, res) {
    if (lectureSeule) return refuserLectureSeule(req, res);
    req.resume();
    try {
      if (!fs.existsSync(FICHIERS.data.chemin)) {
        res.writeHead(200, JSON_SANS_CACHE);
        res.end(JSON.stringify({ ok: true, archive: null }));
        return;
      }
      const motif = new URL(req.url, 'http://localhost').searchParams.get('motif');
      const suffixe = motif && /^[a-z-]{1,30}$/.test(motif) ? motif : 'remplacement';
      const nom = archiverFichier(FICHIERS.data, archiveFileName().replace(/\.json$/, `_avant-${suffixe}.json`));
      if (!nom) throw new Error('aucun dossier d\'archives joignable');
      FICHIERS.data.horodatageDerniereArchive = Date.now();
      res.writeHead(200, JSON_SANS_CACHE);
      res.end(JSON.stringify({ ok: true, archive: nom }));
    } catch (err) {
      journal.error(`[archive] Archive forcee impossible (${err.message})`);
      res.writeHead(500, JSON_SANS_CACHE);
      res.end(JSON.stringify({ error: 'Archive impossible.' }));
    }
  }

  // LOCAL STRICT : Host doit désigner cette machine sur ce port
  // (ferme le DNS rebinding) ; Origin, quand il est présent, doit être l'application.
  const HOTES_LOCAUX = ['localhost', '127.0.0.1', '[::1]'];
  function requeteLocale(req) {
    const hotesAdmis = HOTES_LOCAUX.map((h) => `${h}:${portEcoute}`);
    const hote = String(req.headers.host || '').toLowerCase();
    if (!hotesAdmis.includes(hote)) return false;
    const origine = req.headers.origin;
    if (origine === undefined) return true;
    return hotesAdmis.some((h) => origine.toLowerCase() === `http://${h}`);
  }

  // Une exception synchrone (URL invalide) ne doit jamais arrêter le serveur.
  function traiterRequete(req, res) {
    try {
      aiguillerRequete(req, res);
    } catch (err) {
      journal.error(`[${logTimestamp()}] requete invalide (${req.method} ${req.url}) : ${err.message}`);
      req.resume();
      if (!res.headersSent) res.writeHead(400, enTetesCache('.html'));
      res.end('Bad request');
    }
  }

  function aiguillerRequete(req, res) {
    if (!requeteLocale(req)) {
      journal.error(`[${logTimestamp()}] requete refusee : origine non locale (Host "${req.headers.host || ''}", Origin "${req.headers.origin || ''}")`);
      req.resume();
      res.writeHead(403, JSON_SANS_CACHE);
      res.end(JSON.stringify({ error: 'Requete refusee : origine non locale.' }));
      return;
    }
    const chemin = req.url.split('?')[0];
    if (chemin === '/api/archive' && req.method === 'POST') return handlePostArchive(req, res);
    if (chemin === '/api/data' || chemin === '/api/bibliotheque') {
      const fichier = chemin === '/api/data' ? FICHIERS.data : FICHIERS.bibliotheque;
      if (req.method === 'GET') return handleGetData(req, res, fichier);
      if (req.method === 'POST') return handlePostData(req, res, fichier);
      res.writeHead(405, enTetesCache('.html'));
      res.end('Method not allowed');
      return;
    }
    serveStatic(req, res);
  }

  const server = http.createServer(traiterRequete);
  const serverIPv6 = http.createServer(traiterRequete);

  // Démarre l'écoute sur 127.0.0.1 (et ::1 si possible). Rejette si le port est pris.
  function demarrer() {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(options.port, '127.0.0.1', () => {
        server.off('error', reject);
        portEcoute = server.address().port;
        server.on('error', (err) => journal.error(`[server] Erreur serveur : ${err.message}`));
        // Second serveur facultatif pour « localhost » résolu en IPv6 ; son échec est sans conséquence.
        serverIPv6.on('error', (err) => {
          if (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT') return;
          journal.warn(`[server] Ecoute IPv6 (::1) indisponible (${err.code || err.message}) : l'application reste joignable par http://127.0.0.1:${portEcoute}.`);
        });
        serverIPv6.listen(portEcoute, '::1');
        resolve({ port: portEcoute, url: `http://localhost:${portEcoute}` });
      });
    });
  }

  function arreter() {
    return Promise.all([server, serverIPv6].map((s) => new Promise((resolve) => {
      if (!s.listening) return resolve();
      s.close(() => resolve());
    })));
  }

  // Archive forcée des deux fichiers (ex. avant une mise à jour du programme).
  // Renvoie { data, bibliotheque } : nom de l'archive, ou null si fichier absent / échec.
  function archiverTout(motif) {
    const suffixe = /^[a-z0-9.-]{1,40}$/.test(motif || '') ? motif : 'manuel';
    const resultat = {};
    for (const [cle, fichier] of Object.entries(FICHIERS)) {
      resultat[cle] = archiverFichier(fichier, archiveFileName(fichier.prefixe).replace(/\.json$/, `_avant-${suffixe}.json`));
    }
    return resultat;
  }

  function definirLectureSeule(message) {
    lectureSeule = message || null;
  }

  return { demarrer, arreter, archiverTout, definirLectureSeule, fichiers: FICHIERS };
}

module.exports = {
  creerServeur,
  comparerVersions,
  versionDuContenu,
  lireVersionDonneesDuFront,
  revisionDe,
};
