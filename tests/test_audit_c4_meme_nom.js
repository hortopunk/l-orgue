#!/usr/bin/env node
// « même nom » n'a plus qu'une définition (audit du,
// constat C4 de : la clé de nom de utils.js (`cleNom`, `memeNom`)
// sert à l'avertissement de doublon à la création ET aux propositions de fusion ; les
// recherches de matière de l'École ignorent casse et accents (`nomContient`).
// Usage : node tests/test_audit_c4_meme_nom.js   (code de sortie 1 si un cas échoue)
'use strict';

const { copie, source, chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

// Stock d'exemple + une fiche « Iso E Super™ » (l'exemple a déjà mp-ex-iso : renommée).
function charger() {
  const { app, contexte } = chargerApplication();
  app.getMatiereById('mp-ex-iso').nom = 'Iso E Super™';
  app._versionData++;
  app.currentScreen = 'matieres';
  return { app, contexte };
}
const avertissementDoublon = (app, nom) => {
  app.matieres.newMatiereForm = { nom, dilution: '100%', famille_olfactive: 'Boisé' };
  return app.nouvelleMatiereControles().avertissements.find((a) => /existe déjà/.test(a)) || null;
};

(async () => {
  await cas('C4 · créer « Iso E Super » quand « Iso E Super™ » existe : avertissement de doublon', () => {
    const { app } = charger();
    const a = avertissementDoublon(app, 'Iso E Super');
    verifier(a && /Iso E Super™/.test(a), `avertissement : ${a}`);
    return a;
  });

  await cas('C4 · casse, accents, ponctuation, parenthèses : même nom ; nom différent : pas d\'avertissement', () => {
    const { app } = charger();
    ['iso e super', 'ISO-E-SUPER®', 'Iso E Super (IFF)', '  Iso  E  Super '].forEach((nom) => {
      verifier(avertissementDoublon(app, nom), `pas d'avertissement pour « ${nom} »`);
    });
    ['Iso E', 'Iso E Super Plus', 'Cashmeran'].forEach((nom) => {
      verifier(!avertissementDoublon(app, nom), `avertissement à tort pour « ${nom} »`);
    });
  });

  await cas('C4 · la paire avertie à la création est celle que les propositions de fusion nomment « même nom »', () => {
    const { app, contexte } = charger();
    const neuve = { ...copie(app.getMatiereById('mp-ex-iso')), id: 'mp-ex-iso-bis', nom: 'Iso E Super', numero_cas: null, alias: [], noms_commerciaux: [] };
    app.getMatiereById('mp-ex-iso').numero_cas = null;
    verifier(avertissementDoublon(app, neuve.nom), 'la création n\'avertit pas');
    app.data.matieres_premieres.push(neuve);
    app._versionData++;
    const p = app.propositionsFusion().find((x) => [x.a && x.a.id, x.b && x.b.id, x.gardee && x.gardee.id, x.supprimee && x.supprimee.id].includes('mp-ex-iso-bis')
      || JSON.stringify(x).includes('mp-ex-iso-bis'));
    verifier(p && JSON.stringify(p.raisons).includes('Même nom aux symboles près'), `proposition : ${p && JSON.stringify(p.raisons)}`);
    verifier(contexte.memeNom('Iso E Super™', 'Iso E Super') === true, 'memeNom en désaccord');
  });

  await cas('C4 · une seule définition : cleNom / memeNom dans utils.js, plus de _cleNomFusion', () => {
    const { contexte } = charger();
    verifier(typeof contexte.cleNom === 'function' && typeof contexte.memeNom === 'function', 'cleNom / memeNom absentes de utils.js');
    verifier(contexte.cleNom('Hédione® (Firmenich)') === 'hedione' && contexte.cleNom('  ') === '', `clé : « ${contexte.cleNom('Hédione® (Firmenich)')} »`);
    verifier(contexte.memeNom('', '') === false, 'deux noms vides ne sont pas « le même nom »');
    const js = source('js/app.js');
    verifier(!/_cleNomFusion/.test(js), '_cleNomFusion existe encore dans app.js');
    verifier(/memeNom\(/.test(js.slice(js.indexOf('nouvelleMatiereControles() {'), js.indexOf('nouvelleMatiereControles() {') + 1600)), 'l\'avertissement de doublon ne passe pas par memeNom');
    verifier(/memeNom\(m1\.nom, m2\.nom\)/.test(js), 'les propositions de fusion ne passent pas par memeNom');
  });

  await cas('C4 · École : chercher « cedre » trouve « Cèdre », sans casse ni accents', () => {
    const { contexte } = charger();
    verifier(typeof contexte.nomContient === 'function', 'nomContient absente de utils.js');
    verifier(contexte.nomContient('Cèdre de Virginie', 'cedre') && contexte.nomContient('cedre atlas', 'CÈDRE'), 'accents ou casse non ignorés');
    verifier(contexte.nomContient('Cèdre', '') && !contexte.nomContient('Cèdre', 'musc') && !contexte.nomContient(null, 'musc'), 'cas limites');
    const html = source('index.html');
    const restes = html.match(/\.nom\.toLowerCase\(\)\.includes\(/g) || [];
    verifier(restes.length === 0, `${restes.length} recherche(s) de l'École comparent encore par toLowerCase()`);
    verifier((html.match(/nomContient\(m\.nom, /g) || []).length >= 12, 'les recherches de l\'École ne passent pas par nomContient');
    verifier(!/\.toLowerCase\(\)\.includes\(s\)/.test(source('js/school.js')), 'school.js compare encore par toLowerCase()');
  });

  bilan();
})();
