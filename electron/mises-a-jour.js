// mises-a-jour.js — Mises à jour de l'application de bureau, proposées à l'ouverture.
//
// Source : les « Releases » du dépôt GitHub hortopunk/l-orgue (déclaré dans
// package.json → build.publish ; electron-builder en tire app-update.yml).
//
// Règles :
//  - rien n'est téléchargé ni installé sans l'accord de l'utilisateur ;
//  - sans internet, ou si GitHub ne répond pas, L'Orgue s'ouvre normalement, sans message ;
//  - AUCUNE installation sans archive réussie des données. L'archive est faite APRÈS la
//    fermeture de la fenêtre, donc après la dernière sauvegarde de l'interface : elle
//    contient exactement ce qui est sur le disque au moment d'installer.
'use strict';

function texteNotes(notes) {
  if (!notes) return '';
  const brut = Array.isArray(notes) ? notes.map((n) => n.note || '').join('\n') : String(notes);
  const texte = brut.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return texte.length > 600 ? texte.slice(0, 600) + '…' : texte;
}

/**
 * @param {object} ctx
 * @param {function} ctx.boite            (options) => Promise<{response}> : boîte de dialogue
 * @param {function} ctx.fenetre          () => BrowserWindow|null
 * @param {function} ctx.archiverDonnees  (motif) => { data, bibliotheque } : archive forcée
 * @param {function} ctx.fichiersPresents () => { data: bool, bibliotheque: bool }
 * @param {function} ctx.signalerInstallation (bool) : empêche l'app de quitter seule
 *        quand la fenêtre se ferme pour l'installation
 * @param {function} ctx.quitter          () : quitter l'application
 * @param {object}  ctx.journal           { log, warn, error }
 * @param {object}  [autoUpdater]         injectable pour les tests (electron-updater sinon)
 */
function brancherMisesAJour(ctx, autoUpdater = require('electron-updater').autoUpdater) {
  const journal = ctx.journal || console;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false; // jamais d'installation en douce à la fermeture
  autoUpdater.logger = { info: (m) => journal.log(`[maj] ${m}`), warn: (m) => journal.warn(`[maj] ${m}`), error: (m) => journal.error(`[maj] ${m}`), debug() {} };

  let versionProposee = null;
  let verificationManuelle = false; // demandée par le menu : on répond même s'il n'y a rien

  autoUpdater.on('error', (err) => {
    // Pas d'internet, dépôt injoignable, fichier absent : silencieux, l'app continue.
    journal.warn(`[maj] verification ou telechargement impossible : ${err && err.message}`);
    const f = ctx.fenetre();
    if (f && !f.isDestroyed()) f.setProgressBar(-1);
    if (verificationManuelle) {
      verificationManuelle = false;
      ctx.boite({
        type: 'warning',
        message: 'Impossible de vérifier les mises à jour',
        detail: 'GitHub n\'a pas répondu : pas de connexion internet, ou aucune version n\'est encore publiée. L\'Orgue continue normalement.',
        buttons: ['OK'],
      });
    }
  });

  autoUpdater.on('update-not-available', () => {
    if (!verificationManuelle) return;
    verificationManuelle = false;
    ctx.boite({
      type: 'info',
      message: 'L\'Orgue est à jour',
      detail: `Vous utilisez la dernière version (${autoUpdater.currentVersion}).`,
      buttons: ['OK'],
    });
  });

  autoUpdater.on('update-available', async (info) => {
    verificationManuelle = false;
    versionProposee = info.version;
    const notes = texteNotes(info.releaseNotes);
    const { response } = await ctx.boite({
      type: 'info',
      message: `Une nouvelle version de L'Orgue est disponible : ${info.version}`,
      detail: `Vous utilisez la version ${autoUpdater.currentVersion}.${notes ? `\n\nNouveautés :\n${notes}` : ''}\n\nAvant l'installation, vos données sont archivées (dans le dossier de données et sur ce PC). L'installation ne touche pas à vos données.`,
      buttons: ['Télécharger et installer', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response !== 0) return;
    autoUpdater.downloadUpdate().catch(() => { /* signalé par 'error' */ });
  });

  autoUpdater.on('download-progress', (p) => {
    const f = ctx.fenetre();
    if (f && !f.isDestroyed()) f.setProgressBar(Math.max(0, Math.min(1, (p.percent || 0) / 100)));
  });

  autoUpdater.on('update-downloaded', async () => {
    const f = ctx.fenetre();
    if (f && !f.isDestroyed()) f.setProgressBar(-1);
    const { response } = await ctx.boite({
      type: 'info',
      message: `La version ${versionProposee} est prête à être installée`,
      detail: 'L\'Orgue va se fermer, archiver vos données, installer la nouvelle version puis se relancer. Si une sauvegarde est encore en attente, L\'Orgue vous le dira avant de fermer.',
      buttons: ['Installer maintenant', 'Plus tard'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response !== 0) return;
    installerApresFermeture();
  });

  // Ferme d'abord la fenêtre (l'interface termine ses sauvegardes, ou demande confirmation),
  // PUIS archive ce qui est sur le disque, PUIS installe. Si la fermeture est annulée par
  // l'utilisateur, rien ne se passe ; si l'archive échoue, on n'installe pas.
  function installerApresFermeture() {
    const f = ctx.fenetre();
    if (!f || f.isDestroyed()) return archiverPuisInstaller();
    ctx.signalerInstallation(true);
    fenetreEnAttente = f;
    f.once('closed', archiverPuisInstaller);
    f.close();
  }

  // Appelée par main.js quand l'utilisateur annule la fermeture (« Rester dans L'Orgue ») :
  // l'installation est abandonnée, L'Orgue continue normalement.
  let fenetreEnAttente = null;
  function fermetureAnnulee() {
    if (!fenetreEnAttente) return;
    if (!fenetreEnAttente.isDestroyed()) fenetreEnAttente.removeListener('closed', archiverPuisInstaller);
    fenetreEnAttente = null;
    ctx.signalerInstallation(false);
  }

  async function archiverPuisInstaller() {
    const motif = `maj-${versionProposee}`;
    const presents = ctx.fichiersPresents();
    let archives;
    try {
      archives = ctx.archiverDonnees(motif);
    } catch (err) {
      archives = { data: null, bibliotheque: null };
      journal.error(`[maj] archive avant mise a jour impossible : ${err.message}`);
    }
    const echec = (presents.data && !archives.data) || (presents.bibliotheque && !archives.bibliotheque);
    if (echec) {
      await ctx.boite({
        type: 'error',
        message: 'Mise à jour annulée',
        detail: 'L\'archive de vos données avant la mise à jour n\'a pas pu être faite (dossier d\'archives inaccessible ?). Par sécurité, rien n\'a été installé. Relancez L\'Orgue pour continuer avec la version actuelle.',
        buttons: ['Quitter'],
      });
      ctx.signalerInstallation(false);
      ctx.quitter();
      return;
    }
    journal.log(`[maj] donnees archivees (${archives.data || '-'}, ${archives.bibliotheque || '-'}), installation de ${versionProposee}`);
    // isSilent = false : l'installeur s'affiche ; isForceRunAfter = true : relance après.
    autoUpdater.quitAndInstall(false, true);
  }

  return {
    fermetureAnnulee,
    verifier() {
      autoUpdater.checkForUpdates().catch(() => { /* signalé par 'error' */ });
    },
    verifierManuellement() {
      verificationManuelle = true;
      autoUpdater.checkForUpdates().catch(() => { /* signalé par 'error' */ });
    },
  };
}

module.exports = { brancherMisesAJour, texteNotes };
