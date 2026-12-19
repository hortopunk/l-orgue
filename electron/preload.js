// preload.js — Barre de fenêtre de l'application de bureau, dans la DA de L'Orgue.
//
// La fenêtre est sans cadre (frame: false, main.js) : plus de barre de titre ni de menu
// Windows blancs, le fond de l'application monte jusqu'en haut. Ce script ajoute, par-dessus
// la page et sans toucher à src/ :
//  - une bande invisible en haut de la fenêtre pour la déplacer (double-clic = agrandir) ;
//  - les boutons réduire / agrandir-restaurer / fermer, en haut à droite ;
//  - un bouton de menu (et la touche Alt seule) qui ouvre le menu de l'application ;
//  - un badge « Lecture seule » quand l'application a été ouverte ainsi.
// Tout ce qui est cliquable dans la page reste cliquable : les zones « drag » de Chromium
// sont percées par chaque élément « no-drag » (boutons, liens, champs), où qu'il soit.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orgueBureau', {
  bureau: true,
  // Rubrique « Votre base » de V. Paramètres : état, et les trois gestes (lier un dossier
  // existant, importer des fichiers par copie, commencer une base neuve). Chaque geste
  // ouvre ses propres fenêtres de choix et de confirmation, puis relance L'Orgue.
  base: {
    etat: () => ipcRenderer.invoke('base:etat'),
    lier: () => ipcRenderer.invoke('base:lier'),
    importer: () => ipcRenderer.invoke('base:importer'),
    commencer: (avecExemples) => ipcRenderer.invoke('base:commencer', !!avecExemples),
  },
});

const HAUTEUR = 32;
const CSS = `
  #orgue-barre {
    position: fixed; top: 0; left: 0; right: 0; height: ${HAUTEUR}px;
    z-index: 2147483000; display: flex; align-items: stretch; justify-content: flex-end;
    -webkit-app-region: drag; pointer-events: none; user-select: none;
  }
  #orgue-barre > * { pointer-events: auto; }
  #orgue-barre .orgue-badge {
    align-self: center; margin-right: 12px; padding: 2px 10px; border-radius: 999px;
    font: 500 11px/18px 'Libre Baskerville', Georgia, serif; letter-spacing: .06em; text-transform: uppercase;
    color: #F2B45C; border: 1px solid rgba(242, 180, 92, .45); background: rgba(31, 19, 41, .6);
    -webkit-app-region: drag;
  }
  #orgue-barre button {
    -webkit-app-region: no-drag; width: 46px; height: ${HAUTEUR}px; border: 0; margin: 0; padding: 0;
    display: flex; align-items: center; justify-content: center; cursor: default;
    background: transparent; color: rgba(245, 234, 224, .72); transition: background-color .12s, color .12s;
  }
  #orgue-barre button:hover { background: rgba(245, 234, 224, .09); color: #F5EAE0; }
  #orgue-barre button:active { background: rgba(245, 234, 224, .16); }
  #orgue-barre button:focus-visible { outline: 1px solid rgba(245, 234, 224, .6); outline-offset: -3px; }
  #orgue-barre button.orgue-fermer:hover { background: #BA2328; color: #F5EAE0; }
  #orgue-barre button.orgue-fermer:active { background: #9A1C20; }
  #orgue-barre .orgue-sep { width: 1px; margin: 9px 6px; background: rgba(245, 234, 224, .14); }
  #orgue-barre svg { width: 10px; height: 10px; overflow: visible; }
  #orgue-barre svg * { fill: none; stroke: currentColor; stroke-width: 1; vector-effect: non-scaling-stroke; }
  /* Tout ce qui se clique dans la page reste cliquable sous la bande de déplacement. */
  button, a, input, select, textarea, label, summary, [role="button"], [contenteditable], [tabindex] { -webkit-app-region: no-drag; }
  /* Le bandeau de navigation sert aussi à déplacer la fenêtre, et laisse la place des boutons.
     Redimensionnement, lot 2 (DESIGN.md §4.6) : réserve = boutons (4 × 46 + séparateur 13 = 197 px)
     + 32 px, le même écart qu'entre deux entrées de nav, à tous les paliers où la barre se superpose.
     Badges compris : --orgue-reserve est mesurée sur la barre (majReserve, plus bas). */
  header.c-entete { -webkit-app-region: drag; padding-right: var(--orgue-reserve, 229px) !important; }
  /* Bandeaux d'alerte en haut de page (sauvegarde plus récente, conflit…) : leurs boutons
     ne doivent pas passer sous ceux de la fenêtre. */
  .relative.z-10.flex.items-center.justify-between.px-8.py-3 { padding-right: 200px !important; }
  #orgue-barre .orgue-badge.orgue-dev { color: #F5EAE0; border-color: rgba(245, 234, 224, .35); }
  /* Sous Atelier : les badges deviennent des points (texte en infobulle), pour que la nav
     complète du palier Bureau tienne sur une ligne avec ses 32 px d'écart. */
  @media (max-width: 1439.98px) {
    #orgue-barre .orgue-badge { font-size: 0; width: 8px; height: 8px; padding: 0; border: 0; background: #F2B45C; }
    #orgue-barre .orgue-badge.orgue-dev { background: rgba(245, 234, 224, .7); }
  }
  /* Étroit et Minimal : la barre devient une bande de 32 px au-dessus du bandeau
     (--decalage-fenetre, lu par style.css et components.css), qui retrouve sa marge à droite. */
  @media (max-width: 839.98px) {
    :root { --decalage-fenetre: ${HAUTEUR}px; }
    #orgue-barre {
      background: rgba(20, 11, 28, .45); border-bottom: 1px solid rgba(245, 234, 224, .08);
      -webkit-backdrop-filter: blur(16px) saturate(140%); backdrop-filter: blur(16px) saturate(140%);
    }
    header.c-entete { padding-right: 24px !important; }
    .relative.z-10.flex.items-center.justify-between.px-8.py-3 { padding-right: 32px !important; }
  }
  @media (max-width: 599.98px) {
    header.c-entete { padding-right: 16px !important; }
  }
`;

const ICONES = {
  menu: '<svg viewBox="0 0 10 10"><path d="M0 1.5H10M0 5H10M0 8.5H10"/></svg>',
  reduire: '<svg viewBox="0 0 10 10"><path d="M0 5.5H10"/></svg>',
  agrandir: '<svg viewBox="0 0 10 10"><rect x="0.5" y="0.5" width="9" height="9"/></svg>',
  restaurer: '<svg viewBox="0 0 10 10"><rect x="0.5" y="2.5" width="7" height="7"/><path d="M2.5 2.5V0.5H9.5V7.5H7.5"/></svg>',
  fermer: '<svg viewBox="0 0 10 10"><path d="M0 0L10 10M10 0L0 10"/></svg>',
};

function bouton(classe, titre, icone, action) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = classe;
  b.title = titre;
  b.setAttribute('aria-label', titre);
  b.innerHTML = icone;
  b.addEventListener('click', action);
  return b;
}

function installer() {
  if (document.getElementById('orgue-barre')) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const barre = document.createElement('div');
  barre.id = 'orgue-barre';

  const badge = document.createElement('span');
  badge.className = 'orgue-badge';
  badge.textContent = 'Lecture seule';
  badge.title = 'Lecture seule';
  badge.hidden = true;
  const badgeDev = document.createElement('span');
  badgeDev.className = 'orgue-badge orgue-dev';
  badgeDev.textContent = 'DEV';
  badgeDev.title = 'Mode développement, sur des données de test : Ctrl+R recharge les fichiers de src/';
  badgeDev.hidden = true;
  // Repère permanent du mode développement, visible aussi en plein écran et à toutes les
  // largeurs (la barre peut être masquée, et ses badges réduits à un point).
  const coinDev = document.createElement('div');
  coinDev.id = 'orgue-coin-dev';
  coinDev.textContent = 'DEV · données de test';
  coinDev.hidden = true;
  coinDev.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483001;pointer-events:none;'
    + 'padding:3px 10px;border-radius:999px;background:#BA2328;color:#F5EAE0;'
    + "font:600 11px/18px 'Libre Baskerville',Georgia,serif;letter-spacing:.06em;box-shadow:0 2px 8px rgba(0,0,0,.35);";

  const menu = bouton('orgue-menu', 'Menu (Alt)', ICONES.menu, () => ouvrirMenu());
  const agrandir = bouton('orgue-agrandir', 'Agrandir', ICONES.agrandir, () => ipcRenderer.send('fenetre:basculer-agrandir'));
  const sep = document.createElement('span');
  sep.className = 'orgue-sep';

  barre.append(
    badgeDev,
    badge,
    menu,
    sep,
    bouton('orgue-reduire', 'Réduire', ICONES.reduire, () => ipcRenderer.send('fenetre:reduire')),
    agrandir,
    bouton('orgue-fermer', 'Fermer', ICONES.fermer, () => ipcRenderer.send('fenetre:fermer')),
  );
  document.body.appendChild(barre);
  document.body.appendChild(coinDev);

  // Réserve à droite du bandeau = de son premier élément visible (badge ou bouton) au bord
  // de la fenêtre, + 32 px d'écart avec la nav (DESIGN.md §4.6). Mesurée, car la largeur des
  // badges dépend de leur texte et du palier (texte ou point).
  function majReserve() {
    const premier = [...barre.children].find((el) => !el.hidden && el.getClientRects().length);
    // Plein écran : barre masquée, le bandeau reprend sa marge normale (px-8).
    if (!premier) { document.documentElement.style.setProperty('--orgue-reserve', '32px'); return; }
    const reserve = Math.ceil(barre.getBoundingClientRect().right - premier.getBoundingClientRect().left) + 32;
    document.documentElement.style.setProperty('--orgue-reserve', `${reserve}px`);
  }
  window.addEventListener('resize', majReserve);
  majReserve();

  function ouvrirMenu() {
    const r = menu.getBoundingClientRect();
    ipcRenderer.send('fenetre:menu', { x: Math.round(r.left), y: Math.round(r.bottom) });
  }

  // Alt seul (pressé puis relâché sans autre touche) ouvre le menu, comme sous Windows.
  let altSeul = false;
  window.addEventListener('keydown', (e) => { altSeul = e.key === 'Alt' && !e.repeat; }, true);
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt' && altSeul) { e.preventDefault(); ouvrirMenu(); }
    altSeul = false;
  }, true);
  window.addEventListener('mousedown', () => { altSeul = false; }, true);

  ipcRenderer.on('fenetre:etat', (_e, etat) => {
    const agrandie = !!etat.agrandie;
    agrandir.innerHTML = agrandie ? ICONES.restaurer : ICONES.agrandir;
    agrandir.title = agrandie ? 'Restaurer' : 'Agrandir';
    agrandir.setAttribute('aria-label', agrandir.title);
    badge.hidden = !etat.lectureSeule;
    badgeDev.hidden = !etat.developpement;
    coinDev.hidden = !etat.developpement;
    const nbBadges = (etat.lectureSeule ? 1 : 0) + (etat.developpement ? 1 : 0);
    document.documentElement.classList.toggle('orgue-avec-badge', nbBadges === 1);
    document.documentElement.classList.toggle('orgue-avec-deux-badges', nbBadges === 2);
    barre.style.display = etat.pleinEcran ? 'none' : 'flex';
    majReserve();
  });
  ipcRenderer.send('fenetre:pret');
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', installer);
} else {
  installer();
}
