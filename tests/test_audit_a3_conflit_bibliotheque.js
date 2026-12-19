#!/usr/bin/env node
// un conflit d'écriture (409) sur bibliotheque.json
// ne doit plus avoir pour seule issue de perdre les modifications (audit du,
// constat A3 de : téléchargement de la version en mémoire, et
// copie de secours dans le navigateur avant tout rechargement.
// Le launcher est simulé (fetch), le stockage du navigateur aussi ; rien n'est écrit.
// Usage : node tests/test_audit_a3_conflit_bibliotheque.js   (code de sortie 1 si un cas échoue)
'use strict';

const { lire, copie, source, chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

// Application dont le launcher répond 409 à l'écriture de la bibliothèque et sert `disque`
// à la lecture ; `stockage` joue localStorage ; `telecharges` reçoit ce qui est téléchargé.
function charger({ stockagePlein = false, confirme = true } = {}) {
  const vu = { stockage: new Map(), telecharges: [], questions: [] };
  const disque = lire('bibliotheque.json');
  const { app, contexte } = chargerApplication({
    surcharges: {
      fetch: async (url, options = {}) => {
        if (options.method === 'POST') return { ok: false, status: 409, json: async () => ({}) };
        return { ok: true, status: 200, headers: { get: () => 'rev-disque' }, json: async () => copie(disque) };
      },
      localStorage: {
        getItem: (k) => (vu.stockage.has(k) ? vu.stockage.get(k) : null),
        setItem: (k, v) => { if (stockagePlein) throw new Error('quota'); vu.stockage.set(k, String(v)); },
        removeItem: (k) => { vu.stockage.delete(k); },
      },
      confirm: (q) => { vu.questions.push(q); return confirme; },
    },
  });
  contexte.telechargerJSON = (donnees, nom) => { vu.telecharges.push({ donnees: copie(donnees), nom }); };
  return { app, vu, disque };
}
// 20 références « importées » dans cet onglet, puis l'écriture refusée par le launcher.
async function enConflit(options) {
  const r = charger(options);
  for (let i = 1; i <= 20; i++) r.app.biblio.matieres.push({ ...copie(r.app.biblio.matieres[0]), id: `ref-import-${i}`, nom: `Import ${i}` });
  await r.app.sauvegarderBibliotheque();
  verifier(r.app.sauvegardeBiblio.etat === 'conflit', `état : ${r.app.sauvegardeBiblio.etat}`);
  return r;
}
const nImports = (biblio) => biblio.matieres.filter((m) => /^ref-import-/.test(m.id)).length;

(async () => {
  await cas('A3 · en conflit, « Télécharger ma bibliothèque » donne la version en mémoire', async () => {
    const { app, vu } = await enConflit();
    app.telechargerBibliotheque();
    verifier(vu.telecharges.length === 1 && vu.telecharges[0].nom === 'bibliotheque.json', `téléchargé : ${JSON.stringify(vu.telecharges.map((t) => t.nom))}`);
    verifier(nImports(vu.telecharges[0].donnees) === 20, 'le fichier téléchargé ne contient pas les 20 imports');
    verifier(nImports(app.biblio) === 20 && app.sauvegardeBiblio.etat === 'conflit', 'télécharger ne doit rien changer');
  });

  await cas('A3 · le conflit garde une copie de secours dans le navigateur', async () => {
    const { app } = await enConflit();
    const c = app.copieSecoursBibliotheque();
    verifier(c && nImports(c.biblio) === 20 && c.timestamp, 'pas de copie de secours, ou copie incomplète');
    verifier(app.sauvegardeBiblio.copieSecours === true, 'la copie n\'est pas signalée à l\'écran');
  });

  await cas('A3 · recharger : confirmation, version du disque en mémoire, copie de secours gardée', async () => {
    const { app, vu, disque } = await enConflit();
    await app.rechargerBibliothequeApresConflit();
    verifier(vu.questions.length === 1 && /copie/i.test(vu.questions[0]), `confirmation : ${JSON.stringify(vu.questions)}`);
    verifier(nImports(app.biblio) === 0 && app.biblio.matieres.length === disque.matieres.length, 'la version du disque n\'est pas rechargée');
    verifier(app.sauvegardeBiblio.etat === 'enregistre', `état : ${app.sauvegardeBiblio.etat}`);
    const c = app.copieSecoursBibliotheque();
    verifier(c && nImports(c.biblio) === 20 && app.sauvegardeBiblio.copieSecours === true, 'la copie de secours a disparu avec le rechargement');
    app.telechargerCopieSecoursBibliotheque();
    verifier(vu.telecharges.length === 1 && nImports(vu.telecharges[0].donnees) === 20 && /secours/.test(vu.telecharges[0].nom), 'la copie de secours ne se télécharge pas');
    app.effacerCopieSecoursBibliotheque();
    verifier(app.copieSecoursBibliotheque() === null && app.sauvegardeBiblio.copieSecours === false, 'la copie ne s\'efface pas');
  });

  await cas('A3 · recharger refusé à la confirmation : rien ne change', async () => {
    const { app } = await enConflit({ confirme: false });
    await app.rechargerBibliothequeApresConflit();
    verifier(nImports(app.biblio) === 20 && app.sauvegardeBiblio.etat === 'conflit', 'rechargé malgré le refus');
  });

  await cas('A3 · stockage du navigateur plein : pas de rechargement sans copie, téléchargement proposé', async () => {
    const { app, vu } = await enConflit({ stockagePlein: true });
    verifier(app.sauvegardeBiblio.copieSecours === false, 'copie annoncée alors qu\'elle a échoué');
    await app.rechargerBibliothequeApresConflit();
    verifier(vu.questions.length === 1 && /Télécharger/.test(vu.questions[0]) && /perdues/.test(vu.questions[0]), `confirmation : ${JSON.stringify(vu.questions)}`);
  });

  await cas('A3 · l\'écran propose les issues (bandeau, détail de l\'indicateur)', () => {
    const html = source('index.html');
    ['telechargerBibliotheque()', 'rechargerBibliothequeApresConflit()', 'telechargerCopieSecoursBibliotheque()', 'effacerCopieSecoursBibliotheque()']
      .forEach((appel) => verifier(html.includes(`@click="${appel}"`), `aucun bouton n'appelle ${appel}`));
    const { app } = charger();
    app.sauvegardeBiblio.etat = 'conflit';
    verifier(!/Rechargez la page\.$/.test(app.detailEtatSauvegarde()), `détail : ${app.detailEtatSauvegarde()}`);
  });

  bilan();
})();
