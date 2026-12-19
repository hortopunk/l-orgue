// fenetre-etat.js — Taille, position et état agrandi de la fenêtre, mémorisés sur CE PC
// (dossier userData, jamais sur le NAS) et restaurés à l'ouverture si l'écran existe encore.
// Redimensionnement, lot 2. Fonctions pures, testées par
// outils/tests/test_fenetre_etat.js.
'use strict';

const fs = require('fs');

// Taille minimale de la fenêtre : 600 px couvre le tiers d'un écran 1920, 400 px le quart
// d'un portable à 125 % (vue scindée Windows). En dessous, seul le zoom fait passer au
// palier Minimal (DESIGN.md §4.8).
const MIN = { largeur: 600, hauteur: 400 };

function lire(fichier) {
  try {
    const etat = JSON.parse(fs.readFileSync(fichier, 'utf8'));
    return etat && typeof etat === 'object' ? etat : null;
  } catch {
    return null;
  }
}

function ecrire(fichier, etat) {
  try {
    fs.writeFileSync(fichier, JSON.stringify(etat));
    return true;
  } catch {
    return false;
  }
}

// Bornes mémorisées utilisables telles quelles : des nombres, une taille au moins égale au
// minimum, et un haut de fenêtre (la barre où l'on attrape la fenêtre) visible sur au moins
// 100 × 32 px de la zone de travail d'un écran branché. Sinon null : la fenêtre s'ouvre
// agrandie, comme avant.
function bornesRestaurables(bornes, zones) {
  if (!bornes || !Array.isArray(zones)) return null;
  const { x, y, width, height } = bornes;
  if (![x, y, width, height].every(Number.isFinite)) return null;
  if (width < MIN.largeur || height < MIN.hauteur) return null;
  const barreVisible = zones.some((z) => {
    const gauche = Math.max(x, z.x);
    const droite = Math.min(x + width, z.x + z.width);
    const haut = Math.max(y, z.y);
    const bas = Math.min(y + 32, z.y + z.height);
    return droite - gauche >= 100 && bas - haut >= 32;
  });
  if (!barreVisible) return null;
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}

module.exports = { MIN, lire, ecrire, bornesRestaurables };
