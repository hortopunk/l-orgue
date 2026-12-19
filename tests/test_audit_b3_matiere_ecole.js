#!/usr/bin/env node
// supprimer une matière encore citée par un exercice de
// l'École :
//   - le message de suppression nomme les exercices concernés ;
//   - la conversion de l'exercice ne crée plus de ligne sans nom au lien cassé : la ligne
//     garde le nom de la matière supprimée, sans `matiere_id`.
// Données : exemple/ (l'exercice ex-exemple-1 cite mp-ex-iso, mp-ex-cedre, mp-ex-musc).
// Usage : node tests/test_audit_b3_matiere_ecole.js   (code de sortie 1 si un cas échoue)
'use strict';

const { chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

function charger() {
  const vu = { toast: null, restaurer: null };
  const { app } = chargerApplication();
  app.afficherToastAnnulation = (message, restaurer) => { vu.toast = message; vu.restaurer = restaurer; };
  app.afficherToastConversion = () => {};
  // Sans navigateur, pas de $watch('data') : le cache des fiches est invalidé à la main.
  const supprimer = app.supprimerMatierePremiere.bind(app);
  app.supprimerMatierePremiere = (id) => { supprimer(id); app._versionData++; };
  return { app, vu };
}
function convertir(app) {
  const exercice = app.data.exercices_ecole[0];
  app.ecole.currentExerciseId = exercice.id;
  app.ecole.conversion.type = 'accord';
  app.ecole.conversion.etapeId = exercice.etapes[0].id;
  const fait = app.confirmerConversionEcole();
  return { fait, accord: fait ? app.getFormuleById(exercice.accord_final_id) : null };
}
const erreurs = (app) => app.validerIntegriteDataAuto().erreurs;

(async () => {
  await cas('B3 · la suppression nomme l\'exercice qui cite la matière', () => {
    const { app, vu } = charger();
    app.supprimerMatierePremiere('mp-ex-cedre');
    verifier(/1 exercice de l'École/.test(vu.toast) && /Premier accord boisé/.test(vu.toast), `message : ${vu.toast}`);
    return vu.toast;
  });

  await cas('Matière citée par aucun exercice : le message ne parle pas de l\'École', () => {
    const { app, vu } = charger();
    app.supprimerMatierePremiere('mp-ex-linalol');
    verifier(vu.toast && !/École/.test(vu.toast), `message : ${vu.toast}`);
  });

  await cas('B3 · conversion après suppression : la ligne garde le nom, sans lien cassé', () => {
    const { app } = charger();
    const avant = new Set(erreurs(app));
    const nom = app.getMatiereById('mp-ex-cedre').nom;
    app.supprimerMatierePremiere('mp-ex-cedre');
    const { fait, accord } = convertir(app);
    verifier(fait && accord, 'conversion refusée');
    verifier(accord.ingredients.length === 3, `${accord.ingredients.length} lignes au lieu de 3`);
    verifier(accord.ingredients.every((i) => i.matiere_nom && i.matiere_nom.trim()), `ligne sans nom : ${JSON.stringify(accord.ingredients.map((i) => i.matiere_nom))}`);
    verifier(accord.ingredients.every((i) => !i.matiere_id || app.getMatiereById(i.matiere_id)), 'un matiere_id ne mène à aucune fiche');
    const ligne = accord.ingredients.find((i) => !i.matiere_id);
    verifier(ligne && ligne.matiere_nom === nom, `nom de la ligne : ${ligne && ligne.matiere_nom}`);
    verifier(ligne.poids_parts > 0, 'la proportion de la ligne est perdue');
    // Aucune erreur d'intégrité qui vienne de l'accord créé (l'exercice, lui, cite toujours
    // la fiche supprimée : c'est ce que le message de suppression annonce).
    const nouvelles = erreurs(app).filter((e) => !avant.has(e) && e.includes(accord.id));
    verifier(nouvelles.length === 0, `erreurs sur l'accord créé : ${nouvelles.join(' ; ')}`);
    return `ligne « ${ligne.matiere_nom} », ${ligne.poids_parts} parts`;
  });

  await cas('B3 · rôles et signature de l\'origine École : aucun id de fiche supprimée', () => {
    const { app } = charger();
    const exercice = app.data.exercices_ecole[0];
    exercice.matieres_roles.forEach((m) => { m.role = 'base'; });
    app.supprimerMatierePremiere('mp-ex-cedre');
    const { accord } = convertir(app);
    const ids = accord.origine_ecole.roles_matieres.map((r) => r.matiere_id);
    verifier(ids.length === 2 && !ids.includes('mp-ex-cedre'), `rôles : ${ids}`);
  });

  await cas('B3 · fiche supprimée avant ce correctif (nom inconnu) : ligne nommée, sans lien', () => {
    const { app } = charger();
    const liste = app.data.matieres_premieres;
    liste.splice(liste.findIndex((m) => m.id === 'mp-ex-cedre'), 1); // sans passer par la suppression
    const { fait, accord } = convertir(app);
    verifier(fait, 'conversion refusée');
    const ligne = accord.ingredients.find((i) => !i.matiere_id);
    verifier(ligne && /mp-ex-cedre/.test(ligne.matiere_nom), `ligne : ${JSON.stringify(ligne)}`);
    verifier(!accord.ingredients.some((i) => i.matiere_id === 'mp-ex-cedre'), 'lien cassé conservé');
    return ligne.matiere_nom;
  });

  await cas('« Annuler » la suppression : la fiche revient, l\'exercice est comme avant', () => {
    const { app, vu } = charger();
    const avant = JSON.stringify(app.data);
    app.supprimerMatierePremiere('mp-ex-cedre');
    vu.restaurer();
    verifier(JSON.stringify(app.data) === avant, 'données différentes après annulation');
  });

  await cas('Sans suppression : la conversion est inchangée (3 lignes liées et nommées)', () => {
    const { app } = charger();
    const { accord } = convertir(app);
    verifier(accord.ingredients.length === 3 && accord.ingredients.every((i) => i.matiere_id && i.matiere_nom === app.getMatiereById(i.matiere_id).nom), 'lignes inattendues');
  });

  bilan();
})();
