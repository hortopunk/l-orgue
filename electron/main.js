// main.js — Application de bureau L'Orgue (Electron).
//
// Rôle : démarrer le serveur local de launcher/serveur.js et afficher l'application dans
// sa propre fenêtre. L'interface (src/) parle à /api/data et /api/bibliotheque.
//
// Rangement :
//  - programme : dossier d'installation, remplacé à chaque mise à jour ;
//  - réglages de ce PC : %APPDATA%\l-orgue\reglages.json (dossier de données choisi) ;
//  - données : le dossier choisi (par exemple synchronisé avec un NAS), jamais touché par
//    l'installation ;
//  - sauvegardes : <données>\sauvegardes\ (automatiques, et avant chaque nouvelle version)
//    et %APPDATA%\l-orgue\archives\ (une copie par PC).
'use strict';

const { app, BrowserWindow, Menu, dialog, shell, ipcMain, screen } = require('electron');
const fenetreEtat = require('./fenetre-etat');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { creerServeur, lireVersionDonneesDuFront, revisionDe } = require('../launcher/serveur');
const gardeFous = require('./garde-fous');
const base = require('./base');
const { brancherMisesAJour } = require('./mises-a-jour');

const RACINE = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(RACINE, 'src');
// Mode développement : lancé depuis le code source (npm start) plutôt que depuis
// l'application installée. Ctrl+R recharge alors les fichiers de src/ sans rien
// réinstaller. Il a ses propres réglages, son propre port et son propre verrou d'exemplaire
// unique (lié au dossier de réglages) : il peut tourner à côté de l'application installée.
// Il ne s'ouvre que sur un dossier de test (garde-fous.refusDossierDev).
const DEVELOPPEMENT = !app.isPackaged;
app.setPath('userData', path.join(app.getPath('appData'), DEVELOPPEMENT ? 'l-orgue-dev' : 'l-orgue'));
const PORT_PAR_DEFAUT = DEVELOPPEMENT ? 3849 : 3848;
// Dossier de test proposé d'office en développement : donnees-test\ à côté du dépôt.
const DOSSIER_TEST_PAR_DEFAUT = path.join(__dirname, '..', '..', 'donnees-test');
// Dossier prévu pour une base neuve ou importée : Documents\L'Orgue\data (hors du dossier
// du programme, que les mises à jour remplacent). En développement : donnees-test\.
const DOSSIER_PREVU = DEVELOPPEMENT ? DOSSIER_TEST_PAR_DEFAUT : path.join(app.getPath('documents'), "L'Orgue", 'data');
// Réglages de L'Orgue 1.x, repris à la première ouverture de la version 2.
const REGLAGES_VERSION_1 = path.join(app.getPath('appData'), "L'Orgue", 'reglages.json');
const NOM_PC = os.hostname();
const INTERVALLE_PRESENCE_MS = 60 * 1000;
const INTERVALLE_SURVEILLANCE_MS = 3000;

let fenetre = null;
let serveur = null;
let reglages = null;
let minuteriePresence = null;
const revisionsConnues = { data: null, bibliotheque: null };
let dialogueRechargementOuvert = false;
let installationEnCours = false; // la fenêtre se ferme pour installer : ne pas quitter tout de suite
let misesAJour = null;

// ---------------------------------------------------------------------------
// Réglages de ce PC
// ---------------------------------------------------------------------------

function cheminReglages() {
  return path.join(app.getPath('userData'), 'reglages.json');
}

function lireDossierReglages(fichier) {
  try { return JSON.parse(fs.readFileSync(fichier, 'utf8')).dossierDonnees || null; } catch (_) { return null; }
}

function chargerReglages() {
  try {
    const brut = JSON.parse(fs.readFileSync(cheminReglages(), 'utf8'));
    return {
      dossierDonnees: brut.dossierDonnees || null,
      port: Number(brut.port) || PORT_PAR_DEFAUT,
      derniereVersion: brut.derniereVersion || null,
    };
  } catch (_) {
    // Première ouverture sur ce PC.
    let dossierDonnees = null;
    if (DEVELOPPEMENT) {
      if (gardeFous.estDossierDeTest(DOSSIER_TEST_PAR_DEFAUT)) dossierDonnees = DOSSIER_TEST_PAR_DEFAUT;
    } else {
      dossierDonnees = lireDossierReglages(REGLAGES_VERSION_1);
    }
    return { dossierDonnees, port: PORT_PAR_DEFAUT, derniereVersion: null };
  }
}

// Dossiers de vraies données connus sur ce PC (application installée, versions 1 et 2).
function dossiersReels() {
  return [
    lireDossierReglages(path.join(app.getPath('appData'), 'l-orgue', 'reglages.json')),
    lireDossierReglages(REGLAGES_VERSION_1),
  ].filter(Boolean);
}

// En développement, refuse tout dossier qui n'est pas un dossier de test. Renvoie true si
// le dossier est accepté (toujours vrai pour l'application installée).
async function dossierAdmisEnDev(dossier) {
  if (!DEVELOPPEMENT) return true;
  const refus = gardeFous.refusDossierDev(dossier, dossiersReels());
  if (!refus) return true;
  await boite({
    type: 'error',
    message: 'Mode développement : dossier refusé',
    detail: (refus === 'reel'
      ? `Ce dossier est celui des vraies données de L'Orgue installé sur ce PC :\n${dossier}\n\n`
      : `Ce dossier n'est pas un dossier de test (il ne contient pas le fichier ${gardeFous.MARQUEUR_TEST}) :\n${dossier}\n\n`)
      + 'Le mode développement ne s\'ouvre que sur une copie de test, par exemple le dossier donnees-test\\ à côté du code. Rien n\'a été ouvert ni modifié.',
    buttons: ['OK'],
  });
  return false;
}

function enregistrerReglages(r) {
  fs.mkdirSync(path.dirname(cheminReglages()), { recursive: true });
  const tmp = cheminReglages() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(r, null, 2), 'utf8');
  fs.renameSync(tmp, cheminReglages());
}

function dossierArchivesLocales() {
  return path.join(app.getPath('userData'), 'archives');
}

// ---------------------------------------------------------------------------
// Boîtes de dialogue
// ---------------------------------------------------------------------------

function boite(options) {
  const opts = Object.assign({ title: "L'Orgue", noLink: true }, options);
  return fenetre && !fenetre.isDestroyed()
    ? dialog.showMessageBox(fenetre, opts)
    : dialog.showMessageBox(opts);
}

async function demanderDossier(message) {
  const r = await dialog.showOpenDialog({
    title: message || 'Choisir le dossier qui contient data.json',
    buttonLabel: 'Utiliser ce dossier',
    properties: ['openDirectory'],
    defaultPath: reglages && reglages.dossierDonnees ? reglages.dossierDonnees : app.getPath('documents'),
  });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
}

// Premier lancement d'un nouvel utilisateur : copie les données d'exemple dans un dossier
// qui n'a pas encore de data.json. N'écrase jamais rien (ouverture en mode « wx »).
function creerDonneesExemple(dossier) {
  for (const nom of ['data.json', 'bibliotheque.json']) {
    const source = path.join(RACINE, 'exemples', nom);
    const cible = path.join(dossier, nom);
    if (fs.existsSync(cible)) continue;
    fs.writeFileSync(cible, fs.readFileSync(source), { flag: 'wx' });
  }
}

// Obtient un dossier de données valide (contenant data.json), SANS_BASE si aucune base
// n'est liée, ou null si l'utilisateur quitte. Ne crée un fichier que si l'utilisateur le
// demande, dans un dossier sans data.json.
const SANS_BASE = Symbol('sans base');
async function obtenirDossierDonnees() {
  let dossier = reglages.dossierDonnees;
  // Aucune base liée sur ce PC : L'Orgue s'ouvre quand même, vide et sans rien écrire ;
  // l'interface explique comment lier ou créer une base (V. Paramètres → Votre base).
  if (!dossier) return SANS_BASE;

  for (;;) {
    const etat = gardeFous.etatDossierDonnees(dossier);
    if (etat === 'ok') {
      if (await dossierAdmisEnDev(dossier)) return dossier;
      const autre = await demanderDossier('Choisir un dossier de test');
      if (!autre) return null;
      dossier = autre;
      continue;
    }
    const boutons = etat === 'introuvable'
      ? ['Réessayer', 'Choisir un autre dossier', 'Quitter']
      : ['Réessayer', 'Choisir un autre dossier', 'Quitter', 'Commencer ici avec les données d\'exemple'];
    const { response } = await boite({
      type: 'warning',
      message: etat === 'introuvable' ? 'Dossier de données introuvable' : 'Aucun data.json dans ce dossier',
      detail: etat === 'introuvable'
        ? `Le dossier suivant est absent ou inaccessible :\n${dossier}\n\nSi c'est un dossier synchronisé, vérifiez que la synchronisation est active. Aucun fichier n'a été créé.`
        : `Le dossier suivant ne contient pas de data.json :\n${dossier}\n\nChoisissez le dossier où se trouvent vos données, ou commencez ici avec les données d'exemple (des matières et formules fictives, modifiables). Aucun fichier n'a été créé.`,
      buttons: boutons,
      defaultId: 0,
      cancelId: 2,
    });
    if (response === 2) return null;
    if (response === 1) {
      const autre = await demanderDossier();
      if (autre) dossier = autre;
    }
    if (response === 3) {
      try {
        creerDonneesExemple(dossier);
      } catch (err) {
        await boite({ type: 'error', message: 'Impossible de créer les données d\'exemple', detail: `${dossier}\n\n${err.message}`, buttons: ['OK'] });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Contrôles avant ouverture : version, autre PC, copies en conflit
// Renvoie { quitter } ou { lectureSeule: message|null }.
// ---------------------------------------------------------------------------

async function controlesAvantOuverture(dossier, versionDonnees) {
  let lectureSeule = null;

  const tropRecents = gardeFous.fichiersTropRecents(dossier, versionDonnees);
  if (tropRecents.length) {
    const liste = tropRecents.map((f) => `${f.nom} (v${f.version})`).join(', ');
    const { response } = await boite({
      type: 'warning',
      message: 'Vos données viennent d\'une version plus récente de L\'Orgue',
      detail: `${liste} a été enregistré par une version plus récente que celle de ce PC (données v${versionDonnees}). Mettez L'Orgue à jour sur ce PC.\n\nEn attendant, L'Orgue peut s'ouvrir en lecture seule : rien ne sera enregistré.`,
      buttons: ['Ouvrir en lecture seule', 'Quitter'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 1) return { quitter: true };
    lectureSeule = 'Lecture seule : vos données viennent d\'une version plus récente de L\'Orgue. Mettez ce PC à jour, rien n\'a été enregistré.';
  }

  const actifs = gardeFous.autresPcActifs(dossier, NOM_PC);
  if (actifs.length && !lectureSeule) {
    const qui = actifs.map((a) => `${a.pc} (${a.minutes < 1 ? 'à l\'instant' : `il y a ${a.minutes} min`})`).join(', ');
    const { response } = await boite({
      type: 'warning',
      message: 'L\'Orgue semble ouvert sur un autre PC',
      detail: `Dernier signal : ${qui}.\n\nSi les deux PC modifient les données avant que la synchronisation passe, l'une des deux versions peut être perdue ou dupliquée. Le plus sûr est de fermer L'Orgue sur l'autre PC, ou d'ouvrir celui-ci en lecture seule.\n\nSi L'Orgue s'est fermé anormalement sur l'autre PC (plantage, coupure), ce signal disparaît seul au bout de 5 minutes. Vous pouvez aussi choisir « Ouvrir quand même ».`,
      buttons: ['Ouvrir en lecture seule', 'Ouvrir quand même', 'Quitter'],
      defaultId: 0,
      cancelId: 2,
    });
    if (response === 2) return { quitter: true };
    if (response === 0) lectureSeule = `Lecture seule : L'Orgue était ouvert sur ${actifs[0].pc} à l'ouverture. Rien n'est enregistré sur ce PC.`;
  }

  const conflits = gardeFous.copiesEnConflit(dossier);
  if (conflits.length) {
    const liste = conflits.map((c) => `• ${c.nom}${c.modifie ? ` (modifié le ${c.modifie.toLocaleString('fr-FR')})` : ''}`).join('\n');
    const { response } = await boite({
      type: 'warning',
      message: 'Copies en conflit dans le dossier de données',
      detail: `La synchronisation a laissé ces fichiers à côté de vos données :\n${liste}\n\nL'Orgue ouvre data.json et bibliotheque.json, pas ces copies. Vérifiez si l'une d'elles contient un travail récent avant de continuer. Rien n'a été modifié.`,
      buttons: ['Continuer', 'Ouvrir le dossier', 'Quitter'],
      defaultId: 0,
      cancelId: 2,
    });
    if (response === 2) return { quitter: true };
    if (response === 1) shell.openPath(dossier);
  }

  return { lectureSeule };
}

// ---------------------------------------------------------------------------
// Surveillance des fichiers : la synchronisation peut remplacer data.json pendant
// que L'Orgue est ouvert. On propose alors de recharger ; le contrôle de révision du
// serveur (409) protège de toute façon contre l'écrasement.
// ---------------------------------------------------------------------------

function revisionSurDisque(chemin) {
  try { return revisionDe(fs.readFileSync(chemin, 'utf8')); } catch (_) { return null; }
}

function surveillerFichiers() {
  for (const [cle, fichier] of Object.entries(serveur.fichiers)) {
    revisionsConnues[cle] = revisionSurDisque(fichier.chemin);
    fs.watchFile(fichier.chemin, { interval: INTERVALLE_SURVEILLANCE_MS }, async () => {
      const revision = revisionSurDisque(fichier.chemin);
      if (!revision || revision === revisionsConnues[cle]) return;
      revisionsConnues[cle] = revision;
      if (dialogueRechargementOuvert || !fenetre || fenetre.isDestroyed()) return;
      dialogueRechargementOuvert = true;
      try {
        const { response } = await boite({
          type: 'info',
          message: `${fichier.nom} a été modifié en dehors de ce PC`,
          detail: 'La synchronisation a apporté une nouvelle version (sans doute enregistrée sur l\'autre PC). Rechargez pour travailler sur la version à jour.\n\nSi vous avez des modifications en cours ici, L\'Orgue refusera de toute façon d\'écraser la nouvelle version et vous proposera de choisir.',
          buttons: ['Recharger', 'Plus tard'],
          defaultId: 0,
          cancelId: 1,
        });
        if (response === 0 && fenetre && !fenetre.isDestroyed()) fenetre.webContents.reload();
      } finally {
        dialogueRechargementOuvert = false;
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Fenêtre et menu
// ---------------------------------------------------------------------------

// La fenêtre est sans cadre : pas de barre de menu Windows. Le menu s'ouvre depuis le
// bouton de la barre de L'Orgue (preload.js) ou la touche Alt, et ses raccourcis clavier
// sont gérés à la main (before-input-event, creerFenetre), menu d'application retiré.
let menuApplication = null;

function creerMenu(dossier, versionDonnees) {
  const ouvrirArchives = () => { fs.mkdirSync(dossierArchivesLocales(), { recursive: true }); shell.openPath(dossierArchivesLocales()); };
  const ouvrirSauvegardes = () => { const d = path.join(dossier, 'sauvegardes'); fs.mkdirSync(d, { recursive: true }); shell.openPath(d); };
  const modele = [
    { label: dossier ? 'Changer de base…' : 'Lier ma base…', click: changerDossier },
    { label: 'Ouvrir le dossier des données', enabled: !!dossier, click: () => shell.openPath(dossier) },
    { label: 'Ouvrir les sauvegardes', enabled: !!dossier, click: ouvrirSauvegardes },
    { label: 'Ouvrir les archives de ce PC', click: ouvrirArchives },
    { type: 'separator' },
    {
      label: 'Rechercher une mise à jour…',
      enabled: app.isPackaged,
      click: () => { if (misesAJour) misesAJour.verifierManuellement(); },
    },
    { type: 'separator' },
    {
      label: 'Affichage',
      submenu: [
        { label: 'Zoom avant', accelerator: 'CmdOrCtrl+Plus', click: () => zoomer(+0.5) },
        { label: 'Zoom arrière', accelerator: 'CmdOrCtrl+-', click: () => zoomer(-0.5) },
        { label: 'Taille normale', accelerator: 'CmdOrCtrl+0', click: () => zoomer(0) },
        { type: 'separator' },
        { label: 'Plein écran', accelerator: 'F11', click: () => fenetre && fenetre.setFullScreen(!fenetre.isFullScreen()) },
        { label: 'Recharger', accelerator: 'CmdOrCtrl+R', click: () => fenetre && fenetre.webContents.reload() },
        { label: 'Outils de développement', accelerator: 'CmdOrCtrl+Shift+I', click: () => fenetre && fenetre.webContents.toggleDevTools() },
      ],
    },
    {
      label: 'À propos de L\'Orgue',
      click: () => boite({
        type: 'info',
        message: `L'Orgue ${app.getVersion()}`,
        detail: `Schéma de données : v${versionDonnees}\nDossier de données : ${dossier || 'aucune base liée'}\nArchives de ce PC : ${dossierArchivesLocales()}\nPC : ${NOM_PC}`,
        buttons: ['OK'],
      }),
    },
    { type: 'separator' },
    { label: 'Quitter', accelerator: 'Alt+F4', click: () => app.quit() },
  ];
  menuApplication = Menu.buildFromTemplate(modele);
  Menu.setApplicationMenu(null);
}

function zoomer(pas) {
  if (!fenetre) return;
  const wc = fenetre.webContents;
  wc.setZoomLevel(pas === 0 ? 0 : Math.max(-3, Math.min(4, wc.getZoomLevel() + pas)));
}

// Raccourcis clavier du menu (sans barre de menu, Electron ne les gère plus seul).
function raccourci(input) {
  if (input.type !== 'keyDown') return null;
  const ctrl = input.control || input.meta;
  const k = String(input.key).toLowerCase();
  if (input.key === 'F11') return () => fenetre.setFullScreen(!fenetre.isFullScreen());
  if (input.key === 'F5' || (ctrl && !input.shift && k === 'r')) return () => fenetre.webContents.reload();
  if (input.key === 'F12' || (ctrl && input.shift && k === 'i')) return () => fenetre.webContents.toggleDevTools();
  if (ctrl && (k === '+' || k === '=')) return () => zoomer(+0.5);
  if (ctrl && k === '-') return () => zoomer(-0.5);
  if (ctrl && k === '0') return () => zoomer(0);
  return null;
}

// Barre de fenêtre (preload.js) : boutons réduire / agrandir / fermer et menu.
let lectureSeuleAffichee = null;
function envoyerEtatFenetre() {
  if (!fenetre || fenetre.isDestroyed()) return;
  fenetre.webContents.send('fenetre:etat', {
    agrandie: fenetre.isMaximized(),
    pleinEcran: fenetre.isFullScreen(),
    lectureSeule: !!lectureSeuleAffichee,
    developpement: DEVELOPPEMENT,
  });
}

function depuisNotreFenetre(e) {
  return fenetre && !fenetre.isDestroyed() && e.sender === fenetre.webContents;
}
ipcMain.on('fenetre:pret', (e) => { if (depuisNotreFenetre(e)) envoyerEtatFenetre(); });
ipcMain.on('fenetre:reduire', (e) => { if (depuisNotreFenetre(e)) fenetre.minimize(); });
ipcMain.on('fenetre:basculer-agrandir', (e) => {
  if (!depuisNotreFenetre(e)) return;
  if (fenetre.isMaximized()) fenetre.unmaximize(); else fenetre.maximize();
});
ipcMain.on('fenetre:fermer', (e) => { if (depuisNotreFenetre(e)) fenetre.close(); });
ipcMain.on('fenetre:menu', (e, pos) => {
  if (!depuisNotreFenetre(e) || !menuApplication) return;
  const x = Number(pos && pos.x), y = Number(pos && pos.y);
  menuApplication.popup({ window: fenetre, x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 32 });
});

async function changerDossier() {
  const nouveau = await demanderDossier('Choisir le dossier de votre base');
  if (!nouveau) return false;
  const etat = gardeFous.etatDossierDonnees(nouveau);
  if (etat !== 'ok') {
    await boite({ type: 'warning', message: 'Aucun data.json dans ce dossier', detail: `${nouveau}\n\nChoisissez le dossier où se trouvent déjà vos fichiers data.json et bibliotheque.json. Rien n'a été changé.`, buttons: ['OK'] });
    return false;
  }
  if (!(await dossierAdmisEnDev(nouveau))) return false;
  utiliserBase(nouveau);
  return true;
}

// Enregistre le dossier de la base pour ce PC et relance L'Orgue, pour que tous les
// contrôles d'ouverture (autre PC, conflits, sauvegarde avant version) s'y appliquent.
function utiliserBase(dossier) {
  reglages.dossierDonnees = dossier;
  enregistrerReglages(reglages);
  // Redémarrage complet : la fermeture passe par les contrôles habituels (sauvegarde en attente).
  app.relaunch();
  app.quit();
}

// Rubrique « Votre base » de V. Paramètres (preload.js → window.orgueBureau.base).
let etatBase = { sansBase: false, dossier: null };
ipcMain.handle('base:etat', (e) => {
  if (!depuisNotreFenetre(e)) return null;
  return { ...etatBase, dossierPrevu: DOSSIER_PREVU, prevuOccupe: fs.existsSync(path.join(DOSSIER_PREVU, 'data.json')), developpement: DEVELOPPEMENT };
});
ipcMain.handle('base:lier', async (e) => (depuisNotreFenetre(e) ? changerDossier() : false));
ipcMain.handle('base:commencer', async (e, avecExemples) => {
  if (!depuisNotreFenetre(e)) return false;
  // Le dossier prévu contient déjà une base (ancienne installation) : on la reprend.
  if (fs.existsSync(path.join(DOSSIER_PREVU, 'data.json'))) {
    const { response } = await boite({
      type: 'question',
      message: 'Une base existe déjà dans le dossier prévu',
      detail: `${DOSSIER_PREVU}\n\nL'Orgue va l'utiliser telle quelle : rien n'est écrasé.`,
      buttons: ['Utiliser cette base', 'Annuler'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 1) return false;
  } else {
    try {
      if (avecExemples) {
        fs.mkdirSync(DOSSIER_PREVU, { recursive: true });
        creerDonneesExemple(DOSSIER_PREVU);
      } else {
        base.creerBaseVide(DOSSIER_PREVU, lireVersionDonneesDuFront(PUBLIC_DIR));
      }
      if (DEVELOPPEMENT && !fs.existsSync(path.join(DOSSIER_PREVU, gardeFous.MARQUEUR_TEST))) {
        fs.writeFileSync(path.join(DOSSIER_PREVU, gardeFous.MARQUEUR_TEST), 'Données de test du mode développement.\n');
      }
    } catch (err) {
      await boite({ type: 'error', message: 'Impossible de créer la base', detail: `${DOSSIER_PREVU}\n\n${err.message}`, buttons: ['OK'] });
      return false;
    }
  }
  utiliserBase(DOSSIER_PREVU);
  return true;
});
ipcMain.handle('base:importer', async (e) => {
  if (!depuisNotreFenetre(e)) return false;
  const { canceled, filePaths } = await dialog.showOpenDialog(fenetre, {
    title: 'Choisir vos fichiers (data.json, et bibliotheque.json si vous l\'avez)',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Base de L\'Orgue', extensions: ['json'] }],
  });
  if (canceled || !filePaths.length) return false;
  const r = base.importerFichiers(filePaths, DOSSIER_PREVU);
  if (!r.ok) {
    await boite({ type: 'warning', message: 'Import impossible', detail: r.erreur, buttons: ['OK'] });
    return false;
  }
  const renommes = r.originaux.map((o) => (o.apres ? `• ${path.basename(o.avant)} → ${path.basename(o.apres)}` : `• ${path.basename(o.avant)} (laissé tel quel)`)).join('\n');
  await boite({
    type: 'info',
    message: 'Vos fichiers ont été copiés',
    detail: `Votre base est maintenant dans :\n${DOSSIER_PREVU}\n\nLes originaux sont conservés, renommés pour ne plus les confondre avec la base en service :\n${renommes}\n\nL'Orgue va redémarrer.`,
    buttons: ['OK'],
  });
  utiliserBase(DOSSIER_PREVU);
  return true;
});

// Taille, position et état agrandi mémorisés sur ce PC.
function fichierEtatFenetre() {
  return path.join(app.getPath('userData'), 'fenetre.json');
}

function creerFenetre(url, lectureSeule) {
  const etatMemorise = fenetreEtat.lire(fichierEtatFenetre());
  const bornes = fenetreEtat.bornesRestaurables(
    etatMemorise && etatMemorise.bornes,
    screen.getAllDisplays().map((d) => d.workArea),
  );
  fenetre = new BrowserWindow({
    ...(bornes || { width: 1400, height: 900 }),
    minWidth: fenetreEtat.MIN.largeur,
    minHeight: fenetreEtat.MIN.hauteur,
    title: `L'Orgue${DEVELOPPEMENT ? ' (développement)' : ''}${lectureSeule ? ' (lecture seule)' : ''}`,
    icon: path.join(__dirname, 'icone.png'),
    show: false,
    frame: false, // barre de titre dessinée par L'Orgue (preload.js)
    backgroundColor: '#1F1329',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  lectureSeuleAffichee = lectureSeule;
  if (lectureSeule) {
    fenetre.on('page-title-updated', (e) => e.preventDefault());
  }
  // Premier lancement, ou bornes inutilisables (écran débranché) : agrandie, comme avant.
  const agrandir = !bornes || !etatMemorise || etatMemorise.agrandie !== false;
  fenetre.once('ready-to-show', () => { if (agrandir) fenetre.maximize(); fenetre.show(); });
  fenetre.on('close', () => {
    if (!fenetre || fenetre.isDestroyed() || fenetre.isFullScreen()) return;
    fenetreEtat.ecrire(fichierEtatFenetre(), { bornes: fenetre.getNormalBounds(), agrandie: fenetre.isMaximized() });
  });
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'restore']) {
    fenetre.on(ev, envoyerEtatFenetre);
  }
  fenetre.webContents.on('before-input-event', (e, input) => {
    const action = raccourci(input);
    if (action) { e.preventDefault(); action(); }
  });

  // Liens externes : navigateur par défaut ; jamais de seconde fenêtre ni de navigation
  // hors de l'application dans cette fenêtre.
  fenetre.webContents.setWindowOpenHandler(({ url: cible }) => {
    if (/^https?:\/\//i.test(cible) && !cible.startsWith(url)) shell.openExternal(cible);
    return { action: 'deny' };
  });
  fenetre.webContents.on('will-navigate', (e, cible) => {
    if (!cible.startsWith(url)) {
      e.preventDefault();
      if (/^https?:\/\//i.test(cible)) shell.openExternal(cible);
    }
  });

  // L'interface pose un avertissement « beforeunload » quand une sauvegarde est en
  // attente. Dans Firefox, c'était la boîte native du navigateur ; Electron,
  // lui, bloquerait la fermeture en silence. On pose donc la question nous-mêmes.
  fenetre.webContents.on('will-prevent-unload', (e) => {
    const choix = dialog.showMessageBoxSync(fenetre, {
      type: 'warning',
      title: "L'Orgue",
      message: 'Des modifications ne sont pas encore enregistrées',
      detail: 'Attendez quelques secondes que l\'enregistrement se termine, puis réessayez. Si vous fermez maintenant, les dernières modifications restent seulement dans la copie de secours de ce PC.',
      buttons: ['Rester dans L\'Orgue', 'Fermer quand même'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (choix === 1) {
      e.preventDefault(); // ignore le beforeunload : la fermeture continue
    } else if (misesAJour) {
      misesAJour.fermetureAnnulee();
    }
  });

  fenetre.on('closed', () => { fenetre = null; });
  fenetre.loadURL(url);
}

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

async function demarrer() {
  reglages = chargerReglages();
  const versionDonnees = lireVersionDonneesDuFront(PUBLIC_DIR);

  const choix = await obtenirDossierDonnees();
  if (!choix) return app.quit();
  if (choix === SANS_BASE) return demarrerSansBase(versionDonnees);
  const dossier = choix;
  etatBase = { sansBase: false, dossier };
  if (dossier !== reglages.dossierDonnees || !fs.existsSync(cheminReglages())) {
    reglages.dossierDonnees = dossier;
    enregistrerReglages(reglages);
  }

  const controle = await controlesAvantOuverture(dossier, versionDonnees);
  if (controle.quitter) return app.quit();

  // Nouvelle version sur ce PC (ou premier lancement) : copie des données avant que cette
  // version ne les réécrive, et donc avant toute migration de format qu'elle apporterait.
  if (!controle.lectureSeule && reglages.derniereVersion !== app.getVersion()) {
    const sauvegarde = gardeFous.sauvegarderAvantVersion(dossier, app.getVersion());
    if (sauvegarde.ok) {
      reglages.derniereVersion = app.getVersion();
      enregistrerReglages(reglages);
    } else {
      const { response } = await boite({
        type: 'error',
        message: 'La sauvegarde de vos données a échoué',
        detail: `Avant d'ouvrir une nouvelle version, L'Orgue copie vos données dans :\n${path.join(dossier, 'sauvegardes')}\n\nCette copie a échoué (${sauvegarde.erreur}). Pour ne rien risquer, L'Orgue peut s'ouvrir en lecture seule : rien ne sera enregistré.`,
        buttons: ['Ouvrir en lecture seule', 'Quitter'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 1) return app.quit();
      controle.lectureSeule = 'Lecture seule : la sauvegarde de vos données avant cette nouvelle version a échoué. Rien n\'est enregistré.';
    }
  }

  const locales = dossierArchivesLocales();
  const automatiques = path.join(dossier, 'sauvegardes', 'automatiques');
  serveur = creerServeur({
    publicDir: PUBLIC_DIR,
    dataJsonPath: path.join(dossier, 'data.json'),
    bibliothequeJsonPath: path.join(dossier, 'bibliotheque.json'),
    archivesData: [path.join(automatiques, 'donnees'), path.join(locales, 'donnees-auto')],
    archivesBibliotheque: [path.join(automatiques, 'bibliotheque'), path.join(locales, 'bibliotheque-auto')],
    port: reglages.port,
    versionDonnees,
    surEcriture: (cle, revision) => { revisionsConnues[cle] = revision; },
  });
  serveur.definirLectureSeule(controle.lectureSeule);

  let adresse;
  try {
    adresse = await serveur.demarrer();
  } catch (err) {
    await boite({
      type: 'error',
      message: 'L\'Orgue ne peut pas démarrer',
      detail: err.code === 'EADDRINUSE'
        ? `Le port ${reglages.port} est déjà utilisé, sans doute par une autre copie de L'Orgue restée ouverte. Fermez-la, puis relancez L'Orgue.`
        : `Erreur du serveur local : ${err.message}`,
      buttons: ['Quitter'],
    });
    return app.quit();
  }

  // Présence de ce PC dans le dossier synchronisé, rafraîchie chaque minute.
  const debut = new Date().toISOString();
  gardeFous.signalerPresence(dossier, NOM_PC, debut);
  minuteriePresence = setInterval(() => gardeFous.signalerPresence(dossier, NOM_PC, debut), INTERVALLE_PRESENCE_MS);
  app.on('will-quit', () => {
    clearInterval(minuteriePresence);
    gardeFous.retirerPresence(dossier, NOM_PC);
    for (const fichier of Object.values(serveur.fichiers)) fs.unwatchFile(fichier.chemin);
  });

  creerMenu(dossier, versionDonnees);
  surveillerFichiers();
  // 127.0.0.1 plutôt que localhost : pas de détour par IPv6, Host admis par le serveur.
  creerFenetre(`http://127.0.0.1:${adresse.port}/`, controle.lectureSeule);

  // Mises à jour : seulement dans l'application installée (pas en développement).
  if (app.isPackaged) {
    misesAJour = brancherMisesAJour({
      boite,
      fenetre: () => fenetre,
      archiverDonnees: (motif) => serveur.archiverTout(motif),
      fichiersPresents: () => ({
        data: fs.existsSync(serveur.fichiers.data.chemin),
        bibliotheque: fs.existsSync(serveur.fichiers.bibliotheque.chemin),
      }),
      signalerInstallation: (oui) => { installationEnCours = oui; },
      quitter: () => app.quit(),
      journal: console,
    });
    // Après l'ouverture, pour ne pas retarder l'affichage.
    setTimeout(() => misesAJour.verifier(), 5000);
  }
}

// Ouverture sans base liée : interface vide, en lecture seule, rien n'est écrit (ni
// données, ni signal de présence, ni sauvegarde). L'interface propose de lier, d'importer
// ou de créer une base ; L'Orgue redémarre alors sur celle-ci.
async function demarrerSansBase(versionDonnees) {
  etatBase = { sansBase: true, dossier: null };
  const vide = path.join(app.getPath('userData'), 'sans-base');
  serveur = creerServeur({
    publicDir: PUBLIC_DIR,
    dataJsonPath: path.join(vide, 'data.json'),
    bibliothequeJsonPath: path.join(vide, 'bibliotheque.json'),
    archivesData: [],
    archivesBibliotheque: [],
    port: reglages.port,
    versionDonnees,
    donneesVides: base.donneesVides(versionDonnees),
  });
  serveur.definirLectureSeule('Aucune base n\'est liée : rien n\'est enregistré. Allez dans V. Paramètres, rubrique « Votre base ».');
  let adresse;
  try {
    adresse = await serveur.demarrer();
  } catch (err) {
    await boite({
      type: 'error',
      message: 'L\'Orgue ne peut pas démarrer',
      detail: err.code === 'EADDRINUSE'
        ? `Le port ${reglages.port} est déjà utilisé, sans doute par une autre copie de L'Orgue restée ouverte. Fermez-la, puis relancez L'Orgue.`
        : `Erreur du serveur local : ${err.message}`,
      buttons: ['Quitter'],
    });
    return app.quit();
  }
  creerMenu(null, versionDonnees);
  creerFenetre(`http://127.0.0.1:${adresse.port}/`, null);
  if (app.isPackaged) {
    misesAJour = brancherMisesAJour({
      boite,
      fenetre: () => fenetre,
      archiverDonnees: () => ({ data: true, bibliotheque: true }),
      fichiersPresents: () => ({ data: false, bibliotheque: false }),
      signalerInstallation: (oui) => { installationEnCours = oui; },
      quitter: () => app.quit(),
      journal: console,
    });
    setTimeout(() => misesAJour.verifier(), 5000);
  }
}

// Un seul exemplaire par PC : un second lancement ramène la fenêtre ouverte.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!fenetre) return;
    if (fenetre.isMinimized()) fenetre.restore();
    fenetre.focus();
  });
  app.whenReady().then(demarrer).catch(async (err) => {
    await dialog.showMessageBox({ type: 'error', title: "L'Orgue", message: 'Erreur au démarrage', detail: String(err && err.stack || err) });
    app.quit();
  });
  app.on('window-all-closed', () => { if (!installationEnCours) app.quit(); });
}
