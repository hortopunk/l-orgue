#!/usr/bin/env node
// « Annuler ce geste » d'une fusion ne doit plus
// écraser ce qui a été fait depuis (audit du, constat A2 de
//. L'annulation immédiate reste couverte par test_lot4_fusion.js.
// Usage : node tests/test_audit_a2_annulation_fusion.js   (code de sortie 1 si un cas échoue)
'use strict';

const { copie, source, chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

const fiche = (app, id) => app.data.matieres_premieres.find((m) => m.id === id);

// Une application avec un doublon de mp-ex-hedione, déjà fusionné dans la fiche gardée.
async function apresFusion() {
  const { app } = chargerApplication();
  const b = { ...copie(fiche(app, 'mp-ex-hedione')), id: 'mp-ex-hedione-bis', nom: 'Hedione®', notes: 'Notes du doublon.' };
  app.data.matieres_premieres.push(b);
  app.data.formules[0].ingredients.push({ matiere_id: b.id, matiere_nom: 'Hedione®', poids_g: 1 });
  app._versionData++;
  verifier(await app.fusionnerFiches('mp-ex-hedione', b.id), `fusion refusée : ${app.parametres.fusionErreur}`);
  verifier(app.peutAnnulerFusion(), 'juste après la fusion, l\'annulation doit être proposée');
  return { app, b };
}

(async () => {
  await cas('Sans modification · l\'annulation reste proposée et remet la fiche', async () => {
    const { app, b } = await apresFusion();
    verifier(app.peutAnnulerFusion() && app.peutAnnulerFusion(), 'l\'annulation ne doit pas disparaître à la lecture');
    app.annulerDerniereFusion();
    verifier(fiche(app, b.id), 'fiche supprimée non remise');
    verifier(/Annulé/.test(app.parametres.fusionMessage), `message : ${app.parametres.fusionMessage}`);
  });

  await cas('A2 · la fiche gardée est modifiée après la fusion : annulation retirée, rien d\'écrasé', async () => {
    const { app, b } = await apresFusion();
    fiche(app, 'mp-ex-hedione').notes = 'Notes saisies après la fusion.';
    verifier(app.peutAnnulerFusion() === false, 'l\'annulation est encore proposée');
    app.annulerDerniereFusion();
    verifier(fiche(app, 'mp-ex-hedione').notes === 'Notes saisies après la fusion.', 'les notes saisies après la fusion ont été écrasées');
    verifier(!fiche(app, b.id), 'la fiche supprimée est revenue malgré le refus');
    verifier(!/Annulé/.test(app.parametres.fusionMessage), `message trompeur : ${app.parametres.fusionMessage}`);
  });

  await cas('A2 · une autre donnée change (nouvelle fiche) : annulation retirée', async () => {
    const { app } = await apresFusion();
    app.data.matieres_premieres.push({ ...copie(fiche(app, 'mp-ex-cedre')), id: 'mp-ex-neuve', nom: 'Fiche neuve' });
    verifier(app.peutAnnulerFusion() === false, 'l\'annulation est encore proposée');
  });

  await cas('A2 · modification puis retour à la même valeur : l\'annulation ne revient pas', async () => {
    const { app } = await apresFusion();
    const a = fiche(app, 'mp-ex-hedione');
    const notes = a.notes;
    a.notes = 'Autre chose.';
    app._perimerAnnulationFusionSiModifie(); // ce que fait le $watch('data') dans le navigateur
    a.notes = notes;
    verifier(app.peutAnnulerFusion() === false, 'l\'annulation est revenue');
  });

  await cas('A2 · this.data réaffecté à l\'identique (rechargement) : annulation retirée, message honnête', async () => {
    const { app, b } = await apresFusion();
    app.data = app._normaliserDataChargee(copie(app.data));
    verifier(app.peutAnnulerFusion() === false, 'l\'annulation est encore proposée sur d\'anciens objets');
    const message = app.parametres.fusionMessage;
    app.annulerDerniereFusion();
    verifier(!fiche(app, b.id) && app.parametres.fusionMessage === message, 'annulation annoncée alors que rien ne peut être défait');
  });

  await cas('A2 · la bibliothèque est rechargée : annulation retirée', async () => {
    const { app } = await apresFusion();
    app.biblio = app._normaliserBibliotheque(copie(app.biblio));
    verifier(app.peutAnnulerFusion() === false, 'l\'annulation est encore proposée');
  });

  await cas('A2 · le $watch(\'data\') retire l\'annulation périmée', () => {
    const js = source('js/app.js');
    const watch = js.slice(js.indexOf("this.$watch('data'"), js.indexOf("this.$watch('data'") + 600);
    verifier(/_perimerAnnulationFusionSiModifie\(\)/.test(watch), 'le $watch(\'data\') n\'appelle pas _perimerAnnulationFusionSiModifie()');
  });

  bilan();
})();
