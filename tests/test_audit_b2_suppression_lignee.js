#!/usr/bin/env node
// supprimer une mère ne laisse plus ses versions
// orphelines dans le fichier.
// Choix de l'auteur : toute la lignée (mère + versions) part ensemble, après une
// confirmation qui annonce les versions. Données : exemple/ (acc-ex-fougere a une version V2).
// Usage : node tests/test_audit_b2_suppression_lignee.js   (code de sortie 1 si un cas échoue)
'use strict';

const { chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

// Application dont confirm() répond `reponse` et note la question ; le toast d'annulation
// garde le message et la fonction de restauration.
function charger(reponse) {
  const vu = { questions: [], toast: null, restaurer: null };
  const { app } = chargerApplication({ surcharges: { confirm: (q) => { vu.questions.push(q); return reponse; } } });
  app.afficherToastAnnulation = (message, restaurer) => { vu.toast = message; vu.restaurer = restaurer; };
  return { app, vu };
}
const ids = (app) => app.data.accords.map((a) => a.id).join(',');
const orphelines = (app) => [...app.data.accords, ...app.data.formules]
  .filter((f) => f.parent_id && !app.getFormuleById(f.parent_id)).map((f) => f.id);

(async () => {
  await cas('B2 · mère avec version : la confirmation annonce la version, toute la lignée part', () => {
    const { app, vu } = charger(true);
    app.supprimerFormule('acc-ex-fougere');
    verifier(vu.questions.length === 1 && /sa version/.test(vu.questions[0]) && /V2/.test(vu.questions[0]), `confirmation : ${JSON.stringify(vu.questions)}`);
    verifier(!app.getFormuleById('acc-ex-fougere') && !app.getFormuleById('acc-ex-fougere-v2'), `il reste : ${ids(app)}`);
    verifier(orphelines(app).length === 0, `versions orphelines : ${orphelines(app)}`);
    verifier(/sa version/.test(vu.toast), `message d'annulation : ${vu.toast}`);
    verifier(!app.validerIntegriteDataAuto().erreurs.some((e) => /orphelin/i.test(e)), 'le contrôle d\'intégrité voit une version orpheline');
    return vu.questions[0];
  });

  await cas('B2 · confirmation refusée : rien n\'est supprimé, aucun toast', () => {
    const { app, vu } = charger(false);
    const avant = JSON.stringify(app.data);
    app.supprimerFormule('acc-ex-fougere');
    verifier(JSON.stringify(app.data) === avant, 'données modifiées malgré le refus');
    verifier(vu.toast === null, 'toast affiché malgré le refus');
  });

  await cas('B2 · « Annuler » remet la mère et ses versions à leur place', () => {
    const { app, vu } = charger(true);
    const avant = JSON.stringify(app.data);
    app.supprimerFormule('acc-ex-fougere');
    vu.restaurer();
    verifier(JSON.stringify(app.data) === avant, `ordre ou contenu différent : ${ids(app)}`);
  });

  await cas('Mère sans version : pas de confirmation, suppression annulable comme avant', () => {
    const { app, vu } = charger(true);
    const avant = JSON.stringify(app.data);
    app.supprimerFormule('acc-ex-chypre');
    verifier(vu.questions.length === 0, 'confirmation demandée pour une mère seule');
    verifier(!app.getFormuleById('acc-ex-chypre') && /Accord « .* » supprimé\.$/.test(vu.toast), `toast : ${vu.toast}`);
    vu.restaurer();
    verifier(JSON.stringify(app.data) === avant, 'restauration incomplète');
  });

  await cas('Version seule : pas de confirmation, la mère reste', () => {
    const { app, vu } = charger(true);
    app.supprimerFormule('acc-ex-fougere-v2');
    verifier(vu.questions.length === 0, 'confirmation demandée pour une version');
    verifier(app.getFormuleById('acc-ex-fougere') && !app.getFormuleById('acc-ex-fougere-v2'), `il reste : ${ids(app)}`);
  });

  bilan();
})();
