#!/usr/bin/env node
// un tag (ou un type d'odeur) coché dans les filtres puis
// renommé sur la fiche ne laisse plus un filtre actif sans case pour le décocher (audit du
//, constat A5 de : le filtre suit le renommage, et un
// tag que plus aucune fiche ne porte ne filtre plus rien.
// Usage : node tests/test_audit_a5_filtre_tag.js   (code de sortie 1 si un cas échoue)
'use strict';

const { chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

// Écran i. Matières ; `mp-ex-cedre` reçoit un tag qu'elle est seule à porter, coché.
function charger() {
  const { app } = chargerApplication();
  app.currentScreen = 'matieres';
  const total = app.matieresFiltrees().length;
  const m = app.getMatiereById('mp-ex-cedre');
  m.tags = [...(m.tags || []), 'ambre gris'];
  app._versionData++;
  app.matieres.filtresTags['ambre gris'] = true;
  verifier(app.matieresFiltrees().length === 1, 'préparation : le filtre devrait garder 1 fiche');
  return { app, m, total };
}
// Enregistre la fiche comme le fait l'écran, avec un autre texte de tags.
function enregistrerTags(app, m, tags) {
  const base = app.demarrerEditionMatiere(m.id);
  base.tagsText = tags.join(', ');
  app.enregistrerFicheMatiere(m.id, base, app.demarrerEditionFicheTechnique(m.id));
  app._versionData++;
}
const coches = (filtres) => Object.keys(filtres).filter((k) => filtres[k]);
const visibles = (app) => app.getAllTags(app.sourceListeMatieres());

(async () => {
  await cas('A5 · tag coché puis renommé sur sa seule fiche : le filtre suit le renommage', () => {
    const { app, m } = charger();
    enregistrerTags(app, m, m.tags.map((t) => (t === 'ambre gris' ? 'ambre-gris' : t)));
    const liste = app.matieresFiltrees();
    verifier(liste.length === 1 && liste[0].id === m.id, `${liste.length} fiche(s) affichée(s)`);
    verifier(coches(app.matieres.filtresTags).join() === 'ambre-gris', `filtres cochés : ${coches(app.matieres.filtresTags)}`);
    verifier(coches(app.matieres.filtresTags).every((t) => visibles(app).includes(t)), 'un filtre coché n\'a pas de case');
  });

  await cas('A5 · tag coché puis retiré de sa seule fiche : le filtre est retiré, toute la liste revient', () => {
    const { app, m, total } = charger();
    enregistrerTags(app, m, m.tags.filter((t) => t !== 'ambre gris'));
    verifier(app.matieresFiltrees().length === total, `${app.matieresFiltrees().length} fiche(s) au lieu de ${total}`);
    verifier(coches(app.matieres.filtresTags).length === 0, `filtres cochés : ${coches(app.matieres.filtresTags)}`);
  });

  await cas('A5 · tag coché disparu par un autre chemin (fiche supprimée) : il ne filtre plus', () => {
    const { app, m, total } = charger();
    app.afficherToastAnnulation = () => {};
    app.supprimerMatierePremiere(m.id);
    app._versionData++;
    verifier(app.matieresFiltrees().length === total - 1, `${app.matieresFiltrees().length} fiche(s) au lieu de ${total - 1}`);
  });

  await cas('A5 · tag renommé mais encore porté par une autre fiche : le filtre reste sur l\'ancien', () => {
    const { app, m } = charger();
    const autre = app.getMatiereById('mp-ex-musc');
    autre.tags = [...(autre.tags || []), 'ambre gris'];
    enregistrerTags(app, m, m.tags.map((t) => (t === 'ambre gris' ? 'ambre-gris' : t)));
    const liste = app.matieresFiltrees();
    verifier(coches(app.matieres.filtresTags).join() === 'ambre gris', `filtres cochés : ${coches(app.matieres.filtresTags)}`);
    verifier(liste.length === 1 && liste[0].id === autre.id, 'la fiche qui porte encore le tag devrait rester seule');
  });

  await cas('A5 · type d\'odeur coché puis corrigé sur sa seule fiche : le filtre suit', () => {
    const { app } = chargerApplication();
    app.currentScreen = 'matieres';
    const m = app.getMatiereById('mp-ex-cedre');
    m.odor_type = 'crayon taillé';
    app._versionData++;
    verifier(app.getOdorTypesDivergents(app.sourceListeMatieres()).includes('crayon taillé'), 'préparation : type d\'odeur sans case');
    app.matieres.filtresOdorType['crayon taillé'] = true;
    const fiche = app.demarrerEditionFicheTechnique(m.id);
    fiche.odor_type = 'mine de crayon';
    app.enregistrerFicheMatiere(m.id, app.demarrerEditionMatiere(m.id), fiche);
    app._versionData++;
    const liste = app.matieresFiltrees();
    verifier(liste.length === 1 && liste[0].id === m.id, `${liste.length} fiche(s) affichée(s)`);
    verifier(coches(app.matieres.filtresOdorType).join() === 'mine de crayon', `filtres cochés : ${coches(app.matieres.filtresOdorType)}`);
  });

  await cas('Sans renommage : un tag coché filtre comme avant, les autres réglages ne bougent pas', () => {
    const { app, m } = charger();
    enregistrerTags(app, m, m.tags);
    verifier(app.matieresFiltrees().length === 1 && coches(app.matieres.filtresTags).join() === 'ambre gris', 'filtre modifié sans raison');
  });

  bilan();
})();
