#!/usr/bin/env node
// le drapeau `hasUnsavedChanges` (41 affectations,
// 0 lecture) est retiré : la
// seule source de « à enregistrer » est le $watch('data') (et celui de `biblio`), qui arme
// l'écriture. Aucun commentaire ne doit plus s'appuyer sur le drapeau.
// Usage : node tests/test_audit_c1_drapeau_sauvegarde.js   (code de sortie 1 si un cas échoue)
'use strict';

const { source, chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

const FICHIERS = ['js/app.js', 'js/school.js', 'js/bibliotheque.js', 'js/alias-matching.js', 'js/utils.js', 'index.html'];

(async () => {
  await cas('C1 · plus aucune occurrence de hasUnsavedChanges dans le code de src/ (hors commentaires)', () => {
    // Les commentaires qui racontent le retrait peuvent nommer le drapeau ; le code, non.
    const code = (f) => source(f).split(/\r?\n/).filter((l) => !/^\s*(\/\/|<!--)/.test(l)).join('\n');
    const restes = FICHIERS.map((f) => [f, (code(f).match(/hasUnsavedChanges/g) || []).length]).filter(([, n]) => n > 0);
    verifier(restes.length === 0, restes.map(([f, n]) => `${f} : ${n}`).join(' ; '));
  });

  await cas('C1 · l\'état de l\'application ne porte plus le drapeau, même après des écritures', () => {
    const { app } = chargerApplication();
    verifier(!('hasUnsavedChanges' in app), 'le drapeau est encore déclaré');
    app.afficherToastAnnulation = () => {};
    app.supprimerFormule('acc-ex-chypre');
    app.supprimerMatierePremiere('mp-ex-linalol');
    app.fixerVersionsActivesAuto({ accords: [], formules: [{ id: 'm', parent_id: null, est_version_active: false }], matieres: [] });
    verifier(!('hasUnsavedChanges' in app), 'une écriture repose encore le drapeau');
  });

  await cas('C1 · le $watch(\'data\') reste ce qui arme l\'enregistrement', () => {
    const js = source('js/app.js');
    const debut = js.indexOf("this.$watch('data'");
    const watch = js.slice(debut, js.indexOf('{ deep: true }', debut));
    verifier(debut !== -1 && /this\.declencherAutosaveDebounce\(\)/.test(watch), 'le $watch(\'data\') n\'arme plus l\'autosave');
  });

  await cas('C1 · une correction faite au chargement est bien dans les données qui seront écrites', () => {
    // Deux actives dans une lignée : le chargement en garde une. Rien n'est « marqué » :
    // la correction est dans l'état, et part avec la prochaine écriture de data.json.
    const { app } = chargerApplication();
    const mere = { ...JSON.parse(JSON.stringify(app.data.formules[0])), id: 'fm-c1', nom: 'C1', parent_id: null, est_version_active: true };
    const version = { ...JSON.parse(JSON.stringify(mere)), id: 'fm-c1-v1', parent_id: 'fm-c1', version_label: 'V1', est_version_active: true };
    const charge = app._normaliserDataChargee({ ...JSON.parse(JSON.stringify(app.data)), formules: [mere, version] });
    app.data = charge;
    const actives = charge.formules.filter((f) => f.est_version_active).map((f) => f.id);
    verifier(actives.length === 1, `actives après chargement : ${actives}`);
    const payload = app._construirePayloadSauvegarde();
    verifier(payload.formules.filter((f) => f.est_version_active).length === 1, 'la correction n\'est pas dans le payload d\'écriture');
  });

  bilan();
})();
