// migrer_alias_fusion_lot4.js — Migrations du lot 4 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §5 principes 3 et 4, §6 « Lot 4 », D9.4).
// Modèle : outils/migration/migrer_alias_fusion_lot3.js (même mécanique).
//
// Deux étapes, à lancer l'une après l'autre :
//   --etape fusions : les fiches archivées par une ANCIENNE fusion (`status: 'archived_alias'`,
//       cas réels : Hedione® → Hedione, Absolue de Labdanum → Hydrocarboresine) sont fusionnées
//       à nouveau par la NOUVELLE fusion de l'application (_executerFusion, app.js) : la fiche
//       disparaît, ses références sont réécrites vers la fiche qui l'a remplacée (chaîne
//       `alias_of_id` suivie), son nom et ses alias rejoignent `alias` de celle-ci, les champs
//       vides de celle-ci sont complétés ; les valeurs perdues sont listées dans le rapport.
//   --etape mp-xxx : D9.4, l'id `mp-xxx` (Acétate de Linalyle, copié du modèle de
//       FORMATS_VIERGES.md) devient NOUVEL_ID, par la primitive de réécriture
//       (_renommerIdMatiere, app.js).
// Les écritures sont celles de l'application, en transaction (contrôle d'intégrité et ancien id
// introuvable partout, sinon tout est défait) ; ce script ne réimplémente rien.
//
// Usage (depuis app\) :
//   node outils/migration/migrer_alias_fusion_lot4.js --etape fusions|mp-xxx [--donnees <dossier>]
//        SIMULATION (défaut) : n'écrit aucune donnée, écrit le rapport
//   ... --appliquer
//        1. sauvegarde datée de data.json et bibliotheque.json dans archives/sauvegardes-manuelles/
//           (empreinte SHA-256 vérifiée) ;
//        2. écriture atomique de data.json (et de bibliotheque.json s'il change : jamais sur
//           app\data, où il ne cite aucun id de matière, §6bis règle 1) ;
//        3. relecture et mêmes contrôles sur le fichier écrit ; rejeu (rien à faire).
//   Options : --sans-sauvegarde (refusé sur app\data : essai sur une copie)
//             --rapport <fichier.md> (défaut : archives/alias-fusion/lot4/<etape>_<mode>_<date>.md)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RACINE_APP = path.resolve(__dirname, '..', '..');
const RACINE_PROJET = path.resolve(RACINE_APP, '..');
const DOSSIER_SAUVEGARDES = path.join(RACINE_PROJET, 'archives', 'sauvegardes-manuelles');
const DOSSIER_RAPPORTS = path.join(RACINE_PROJET, 'archives', 'alias-fusion', 'lot4');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];
const ETAPES = ['fusions', 'mp-xxx'];

// D9.4 — UUID tiré et écrit dans le plan avant exécution (règle 1 : id d'une
// fiche créée dans l'appli). Fixe : la simulation et l'application écrivent le même.
const ANCIEN_ID = 'mp-xxx';
const NOUVEL_ID = '1de18d70-5458-438d-839f-6467d2ddb1aa';

const copie = (o) => JSON.parse(JSON.stringify(o));

// L'application elle-même, sur les données BRUTES (copies) : ses écritures portent alors sur
// l'objet qui sera enregistré, sans la normalisation du chargement (qui ajouterait des écarts
// étrangers à la migration). `normaliser` sert aux contrôles de résolution.
function chargerApplication(data, biblio, { normaliser = false } = {}) {
  const bouchon = new Proxy(function () {}, { get: () => bouchon, apply: () => bouchon });
  const contexte = {
    console: { log() {}, info() {}, warn() {}, error: console.error, debug() {} },
    window: {}, document: bouchon, localStorage: bouchon, navigator: {},
    crypto: crypto.webcrypto,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, structuredClone,
  };
  contexte.window = contexte;
  vm.createContext(contexte);
  FICHIERS_APP.forEach((nom) => {
    vm.runInContext(fs.readFileSync(path.join(RACINE_APP, 'src', 'js', nom), 'utf8'), contexte, { filename: nom });
  });
  const app = vm.runInContext('orgueApp()', contexte);
  app.data = normaliser ? app._normaliserDataChargee(copie(data)) : copie(data);
  app.biblio = normaliser ? app._normaliserBibliotheque(copie(biblio)) : copie(biblio);
  app.biblioChargee = true;
  app._versionData = 0;
  return app;
}

function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function lireArguments(argv) {
  const args = { donnees: path.join(RACINE_APP, 'data'), appliquer: false, rapport: null, sansSauvegarde: false, etape: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--donnees') args.donnees = path.resolve(argv[++i]);
    else if (a === '--appliquer') args.appliquer = true;
    else if (a === '--rapport') args.rapport = path.resolve(argv[++i]);
    else if (a === '--sans-sauvegarde') args.sansSauvegarde = true;
    else if (a === '--etape') args.etape = argv[++i];
    else throw new Error(`Argument inattendu : ${a}`);
  }
  if (!ETAPES.includes(args.etape)) throw new Error(`--etape attendu : ${ETAPES.join(' ou ')}.`);
  if (args.sansSauvegarde && args.donnees === path.join(RACINE_APP, 'data')) throw new Error('Refus : --sans-sauvegarde est interdit sur app\\data.');
  return args;
}

const decrireEcriture = (e) => {
  const p = e.porteur;
  const lieux = { ingredient: 'ingrédient', ingredient_biblio: 'ingrédient (bibliothèque)', correspondance: 'correspondance', fiche: 'fiche archivée', fiche_nom: 'fiche archivée (nom suivi)', ecole: 'École', origine_ecole: 'formule issue de l\'École', brouillon: 'brouillon', fiche_elle_meme: 'la fiche elle-même' };
  const nom = p ? (p.nom || p.matiere_a_nom || p.id) : '';
  const porteurId = e.lieu === 'fiche_elle_meme' ? `${e.avant} → ${e.apres}` : (p ? p.id : null);
  return { lieu: lieux[e.lieu] || e.lieu, porteur: nom, porteurId, cle: String(e.cle), avant: e.avant, apres: e.apres };
};

// ---------------------------------------------------------------------------
// Migration (calcul sur des copies : n'écrit aucun fichier)
// ---------------------------------------------------------------------------
function migrer(dataEntree, biblioEntree, etape) {
  const app = chargerApplication(dataEntree, biblioEntree);
  const mesures = { etape, bloquants: [], fusions: [], renommage: null };

  if (etape === 'fusions') {
    const archivees = app.data.matieres_premieres.filter((m) => m.status === 'archived_alias').map((m) => m.id);
    archivees.forEach((id) => {
      const b = app.getMatiereById(id);
      const gardeeId = app._suivreFusion(id);
      const a = app.getMatiereById(gardeeId);
      if (!a || a.id === b.id || a.status === 'archived_alias') {
        mesures.bloquants.push(`« ${b.nom} » (${id}) : fiche qui l'a remplacée introuvable ou archivée (${b.alias_of_id}).`);
        return;
      }
      const r = app._executerFusion(a.id, b.id);
      if (!r.ok) { mesures.bloquants.push(`« ${b.nom} » → « ${a.nom} » : ${r.erreur}`); return; }
      const ap = r.apercu;
      mesures.fusions.push({
        supprimee: { id: b.id, nom: b.nom }, gardee: { id: a.id, nom: a.nom },
        lignes: ap.lignes.map((l) => ({ libelle: l.libelle, champ: l.champ, gardee: l.gardee, supprimee: l.supprimee, apres: l.apres, etat: l.etat, perdus: l.perdus || [] })),
        resultat: copie(ap.resultat),
        nomsAjoutes: ap.nomsAjoutes, nomsPerdus: ap.nomsPerdus,
        ecritures: ap.ecritures.map(decrireEcriture),
        candidatsRetires: ap.candidatsRetires.map((x) => ({ id: x.c.id, a: x.c.matiere_a_nom, b: x.c.matiere_b_nom, status: x.c.status })),
      });
    });
  } else {
    const fiche = app.getMatiereById(ANCIEN_ID);
    if (fiche) {
      const r = app._renommerIdMatiere(ANCIEN_ID, NOUVEL_ID);
      if (!r.ok) mesures.bloquants.push(`Renommage ${ANCIEN_ID} → ${NOUVEL_ID} : ${r.erreur}`);
      else mesures.renommage = { nom: fiche.nom, ecritures: r.ecritures.map(decrireEcriture) };
    }
  }

  const data = app.data;
  const biblio = app.biblio;
  const rien = !mesures.bloquants.length && JSON.stringify(data) === JSON.stringify(dataEntree) && JSON.stringify(biblio) === JSON.stringify(biblioEntree);
  return { data, biblio, mesures, rien, bloque: mesures.bloquants.length > 0 };
}

// Résolution de chaque ingrédient, par l'application (données normalisées, comme à l'écran).
function resolutions(data, biblio) {
  const app = chargerApplication(data, biblio, { normaliser: true });
  const r = new Map();
  [['data/accords', app.data.accords], ['data/formules', app.data.formules],
    ['bibliotheque/accords', app.biblio.accords], ['bibliotheque/formules', app.biblio.formules]].forEach(([lieu, liste]) => {
    liste.forEach((f) => (f.ingredients || []).forEach((ing, i) => {
      const x = app.resoudreIngredient(ing);
      r.set(`${lieu}/${f.id}/${i}`, {
        nom: ing.original_reference || ing.matiere_nom,
        etat: x.etat,
        cible: (x.matiere && x.matiere.id) || (x.reference && x.reference.id) || null,
        affiche: app.ligneIngredient(ing).nom,
        type: x.matiere ? app.getTypeLienIngredient(ing) : ((x.correspondance && x.correspondance.type_lien) || null),
      });
    }));
  });
  return { r, integrite: app.validerIntegriteDataAuto() };
}

// Remplace chaque id de `remplacements` (ancien → nouveau) dans une valeur JSON, sur les
// chaînes entières seulement.
function remplacerIds(valeur, remplacements) {
  if (typeof valeur === 'string') return remplacements.has(valeur) ? remplacements.get(valeur) : valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => remplacerIds(v, remplacements));
  if (valeur && typeof valeur === 'object') return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, remplacerIds(v, remplacements)]));
  return valeur;
}

function controler(dataAvant, biblioAvant, data, biblio, mesures) {
  const res = [];
  const ok = (nom, vrai, detail) => res.push({ nom, ok: !!vrai, detail: detail || '' });
  const sans = (o, cles) => { const c = { ...o }; cles.forEach((k) => delete c[k]); return c; };
  const json = JSON.stringify;

  let remplacements;
  if (mesures.etape === 'fusions') {
    remplacements = new Map(mesures.fusions.map((f) => [f.supprimee.id, f.gardee.id]));
    const idsSupprimes = new Set(remplacements.keys());
    const idsGardes = new Set(remplacements.values());
    ok('Aucune fiche archivée par fusion ne reste', !data.matieres_premieres.some((m) => m.status === 'archived_alias'));
    ok('Fiches supprimées : exactement les fiches archivées', dataAvant.matieres_premieres.filter((m) => m.status === 'archived_alias').length === idsSupprimes.size
      && data.matieres_premieres.length === dataAvant.matieres_premieres.length - idsSupprimes.size && !data.matieres_premieres.some((m) => idsSupprimes.has(m.id)));
    // Fiches gardées : changent exactement de `resultat` (plus modifie_le) ; les autres, en rien.
    const parGardee = new Map(mesures.fusions.map((f) => [f.gardee.id, f]));
    const fichesOk = data.matieres_premieres.every((m) => {
      const avant = dataAvant.matieres_premieres.find((x) => x.id === m.id);
      if (!avant) return false;
      if (!idsGardes.has(m.id)) return json(remplacerIds(avant, remplacements)) === json(m);
      const attendu = { ...remplacerIds(avant, remplacements) };
      mesures.fusions.filter((f) => f.gardee.id === m.id).forEach((f) => Object.assign(attendu, f.resultat));
      return json(sans(attendu, ['modifie_le'])) === json(sans(m, ['modifie_le'])) && parGardee.has(m.id);
    });
    ok('Fiches gardées : seuls les champs montrés dans le rapport changent (et modifie_le) ; autres fiches intactes', fichesOk);
    // Correspondances : celles retirées sont exactement celles du rapport ; les autres ne
    // changent que par le remplacement des id.
    const retirees = new Set(mesures.fusions.flatMap((f) => f.candidatsRetires.map((c) => c.id)));
    const attendues = dataAvant.alias_candidates.filter((c) => !retirees.has(c.id)).map((c) => remplacerIds(c, remplacements));
    ok('Correspondances : ids réécrits, paires « gardée ↔ gardée » retirées, rien d\'autre', json(attendues) === json(data.alias_candidates),
      `${retirees.size} retirée(s)`);
    ok('Autres clés de data.json : seuls les id remplacés changent',
      json(remplacerIds(sans(dataAvant, ['matieres_premieres', 'alias_candidates']), remplacements)) === json(sans(data, ['matieres_premieres', 'alias_candidates'])));
    const restes = [...idsSupprimes].filter((id) => json(data).includes(`"${id}"`) || json(biblio).includes(`"${id}"`));
    ok('Ancien id introuvable partout', restes.length === 0, restes.join(', '));
  } else {
    remplacements = new Map([[ANCIEN_ID, NOUVEL_ID]]);
    ok('data.json : seules les occurrences de l\'id changent', json(remplacerIds(dataAvant, remplacements)) === json(data));
    ok('bibliotheque.json : seules les occurrences de l\'id changent', json(remplacerIds(biblioAvant, remplacements)) === json(biblio));
    ok(`« ${ANCIEN_ID} » introuvable ; « ${NOUVEL_ID} » porté par une seule fiche`, !json(data).includes(`"${ANCIEN_ID}"`) && !json(biblio).includes(`"${ANCIEN_ID}"`)
      && data.matieres_premieres.filter((m) => m.id === NOUVEL_ID).length === (mesures.renommage ? 1 : data.matieres_premieres.filter((m) => m.id === NOUVEL_ID).length));
  }

  // Résolution : identique, sauf l'id de la cible là où il est remplacé.
  const avant = resolutions(dataAvant, biblioAvant);
  const apres = resolutions(data, biblio);
  const ecarts = [];
  let ciblesRenommees = 0;
  avant.r.forEach((a, k) => {
    const b = apres.r.get(k);
    if (!b) { ecarts.push(`${k} disparu`); return; }
    const cibleAttendue = remplacements.has(a.cible) ? remplacements.get(a.cible) : a.cible;
    if (a.etat !== b.etat || cibleAttendue !== b.cible || a.affiche !== b.affiche || a.type !== b.type) ecarts.push(`${k} ${a.nom}`);
    else if (a.cible !== b.cible) ciblesRenommees++;
  });
  mesures.ciblesRenommees = ciblesRenommees;
  mesures.ingredients = avant.r.size;
  ok('Résolution inchangée (état, nom affiché, type de lien ; cible au remplacement d\'id près)', ecarts.length === 0 && avant.r.size === apres.r.size,
    ecarts.length ? ecarts.slice(0, 5).join(' ; ') : `${avant.r.size} ingrédients, ${ciblesRenommees} dont seul l'id de la cible change`);
  const erreursAvant = new Set(avant.integrite.erreurs);
  const nouvelles = apres.integrite.erreurs.filter((e) => !erreursAvant.has(e));
  ok('Intégrité : aucune nouvelle erreur', nouvelles.length === 0, nouvelles.length ? nouvelles.slice(0, 3).join(' ; ') : `${apres.integrite.statut}, ${apres.integrite.erreurs.length} erreur(s), ${apres.integrite.avertissements.length} avertissement(s)`);
  return res;
}

// ---------------------------------------------------------------------------
// Rapport
// ---------------------------------------------------------------------------
const ETATS = { garde: 'gardé', complete: '**complété**', reunie: '**réuni**', perdu: '⚠️ **perdu**' };

function rapport(args, r, controles, ecrit, sauvegardes) {
  const l = [];
  const m = r.mesures;
  const titre = m.etape === 'fusions' ? 'fiches archivées par une ancienne fusion → nouvelle fusion' : `D9.4, renommage de \`${ANCIEN_ID}\``;
  l.push(`# Alias / fusion, lot 4 : ${titre} — rapport ${args.appliquer ? 'd\'exécution' : 'de simulation'}`, '');
  l.push(`${aujourdhui()} · données : \`${path.relative(RACINE_PROJET, args.donnees) || args.donnees}\` · ${ecrit.length ? `écrit : ${ecrit.join(', ')}` : 'aucun fichier écrit'}${r.rien ? ' (rien à faire)' : ''}`, '');
  if (sauvegardes.length) {
    l.push('Sauvegardes :', '');
    sauvegardes.forEach((s) => l.push(`- \`${path.relative(RACINE_PROJET, s.chemin)}\` (SHA-256 \`${s.empreinte.slice(0, 16)}…\`, identique à l'original)`));
    l.push('');
  }
  if (m.bloquants.length) {
    l.push('## ⚠️ Bloquants (migration arrêtée)', '');
    m.bloquants.forEach((b) => l.push(`- ${b}`));
    l.push('');
  }
  const cellule = (t) => String(t == null ? '' : t).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  if (m.etape === 'fusions') {
    l.push(`## Fusions (${m.fusions.length})`, '');
    if (!m.fusions.length && !m.bloquants.length) l.push('Aucune fiche archivée par fusion.', '');
    m.fusions.forEach((f) => {
      l.push(`### « ${f.supprimee.nom} » (\`${f.supprimee.id}\`) → « ${f.gardee.nom} » (\`${f.gardee.id}\`)`, '');
      l.push('| Champ | Gardée | Supprimée | Après | Effet |', '|---|---|---|---|---|');
      f.lignes.forEach((x) => l.push(`| ${x.libelle} | ${cellule(x.gardee)} | ${cellule(x.supprimee)} | ${cellule(x.apres)} | ${ETATS[x.etat] || x.etat} |`));
      l.push('');
      l.push(`- Alias ajoutés à « ${f.gardee.nom} » : ${f.nomsAjoutes.length ? f.nomsAjoutes.map((n) => `« ${n} »`).join(', ') : 'aucun'}.`);
      if (f.nomsPerdus.length) l.push(`- ⚠️ Noms non repris (portés par une autre matière) : ${f.nomsPerdus.map((p) => `« ${p.nom} » (${p.porteurs.join(', ')})`).join(', ')}.`);
      const complete = f.lignes.filter((x) => x.etat === 'complete' || x.etat === 'reunie').map((x) => x.libelle);
      const perdus = f.lignes.filter((x) => x.etat === 'perdu' && x.champ !== 'noms').map((x) => x.libelle);
      l.push(`- Champs complétés ou réunis : ${complete.length ? complete.join(', ') : 'aucun'}.`);
      l.push(`- ⚠️ Valeurs de la fiche supprimée perdues : ${perdus.length ? perdus.join(', ') : 'aucune'}.`);
      l.push(`- Quantité en stock : hors fusion (Q2), celle de « ${f.gardee.nom} » reste.`);
      if (f.candidatsRetires.length) l.push(`- Propositions de fusion de cette paire retirées : ${f.candidatsRetires.map((c) => `\`${c.id}\` (${c.a} ↔ ${c.b}, ${c.status})`).join(', ')}.`);
      l.push('', `Réécritures (${f.ecritures.length}) :`, '', '| Où | Porteur | Champ | Avant | Après |', '|---|---|---|---|---|');
      f.ecritures.forEach((e) => l.push(`| ${e.lieu} | ${cellule(e.porteur)}${e.porteurId ? ` (\`${e.porteurId}\`)` : ''} | ${e.cle} | \`${cellule(e.avant)}\` | \`${cellule(e.apres)}\` |`));
      l.push('');
    });
  } else if (m.renommage) {
    l.push(`## Renommage : « ${m.renommage.nom} » \`${ANCIEN_ID}\` → \`${NOUVEL_ID}\``, '');
    l.push(`Réécritures (${m.renommage.ecritures.length}) :`, '', '| Où | Porteur | Champ |', '|---|---|---|');
    m.renommage.ecritures.forEach((e) => l.push(`| ${e.lieu} | ${cellule(e.porteur)}${e.porteurId ? ` (\`${e.porteurId}\`)` : ''} | ${e.cle} |`));
    l.push('');
  } else if (!m.bloquants.length) {
    l.push(`## Renommage`, '', `Aucune fiche \`${ANCIEN_ID}\` : rien à faire.`, '');
  }
  if (m.ingredients != null) l.push(`Résolution recalculée sur ${m.ingredients} ingrédients ; ${m.ciblesRenommees} ne changent que par l'id de leur cible.`, '');
  if (controles.length) {
    l.push('## Contrôles', '', '| Contrôle | Résultat | Détail |', '|---|---|---|');
    controles.forEach((c) => l.push(`| ${c.nom} | ${c.ok ? '✅' : '❌'} | ${cellule(c.detail)} |`));
    l.push('');
  }
  return l.join('\n');
}

// ---------------------------------------------------------------------------
// Exécution
// ---------------------------------------------------------------------------
const empreinte = (texte) => crypto.createHash('sha256').update(texte).digest('hex');

function ecrireAtomique(chemin, contenu) {
  fs.writeFileSync(chemin + '.tmp', contenu, 'utf8');
  fs.renameSync(chemin + '.tmp', chemin);
}

function sauvegarder(brut, nomFichier, etape) {
  fs.mkdirSync(DOSSIER_SAUVEGARDES, { recursive: true });
  const base = nomFichier.replace(/\.json$/, '');
  const suffixe = etape === 'fusions' ? 'fusions' : 'mp-xxx';
  let chemin = path.join(DOSSIER_SAUVEGARDES, `${base}_avant_alias_fusion_lot4_${suffixe}_${aujourdhui()}.json`);
  for (let i = 2; fs.existsSync(chemin); i++) {
    chemin = path.join(DOSSIER_SAUVEGARDES, `${base}_avant_alias_fusion_lot4_${suffixe}_${aujourdhui()}_${i}.json`);
  }
  fs.writeFileSync(chemin, brut, 'utf8');
  if (empreinte(fs.readFileSync(chemin, 'utf8')) !== empreinte(brut)) throw new Error(`Sauvegarde ${chemin} différente de l'original : rien n'est écrit.`);
  return { chemin, empreinte: empreinte(brut) };
}

function main() {
  const args = lireArguments(process.argv.slice(2));
  const surDonneesReelles = args.donnees === path.join(RACINE_APP, 'data');
  const cheminData = path.join(args.donnees, 'data.json');
  const cheminBiblio = path.join(args.donnees, 'bibliotheque.json');
  const brutData = fs.readFileSync(cheminData, 'utf8');
  const brutBiblio = fs.readFileSync(cheminBiblio, 'utf8');
  const dataAvant = JSON.parse(brutData);
  const biblioAvant = JSON.parse(brutBiblio);

  const r = migrer(dataAvant, biblioAvant, args.etape);
  const controles = r.bloque || r.rien ? [] : controler(dataAvant, biblioAvant, r.data, r.biblio, r.mesures);
  const biblioChange = JSON.stringify(r.biblio) !== JSON.stringify(biblioAvant);
  if (surDonneesReelles && biblioChange) controles.push({ nom: 'bibliotheque.json non modifié (app\\data)', ok: false, detail: 'la migration modifierait bibliotheque.json' });
  const echec = !!r.bloque || controles.some((c) => !c.ok);

  const ecrit = [];
  const sauvegardes = [];
  if (args.appliquer && !echec && !r.rien) {
    if (!args.sansSauvegarde) {
      sauvegardes.push(sauvegarder(brutData, 'data.json', args.etape));
      sauvegardes.push(sauvegarder(brutBiblio, 'bibliotheque.json', args.etape));
    }
    if (fs.readFileSync(cheminData, 'utf8') !== brutData || fs.readFileSync(cheminBiblio, 'utf8') !== brutBiblio) {
      throw new Error('Les fichiers ont changé pendant la migration : rien n\'est écrit.');
    }
    ecrireAtomique(cheminData, JSON.stringify(r.data));
    ecrit.push('data.json');
    if (biblioChange) { ecrireAtomique(cheminBiblio, JSON.stringify(r.biblio)); ecrit.push('bibliotheque.json'); }
    const relu = JSON.parse(fs.readFileSync(cheminData, 'utf8'));
    const reluBiblio = JSON.parse(fs.readFileSync(cheminBiblio, 'utf8'));
    const relus = controler(dataAvant, biblioAvant, relu, reluBiblio, r.mesures);
    controles.push({ nom: 'Relecture des fichiers écrits', ok: relus.every((c) => c.ok), detail: relus.filter((c) => !c.ok).map((c) => c.nom).join(' ; ') });
    if (!biblioChange) controles.push({ nom: 'bibliotheque.json inchangé', ok: fs.readFileSync(cheminBiblio, 'utf8') === brutBiblio, detail: '' });
    const rejeu = migrer(relu, reluBiblio, args.etape);
    controles.push({ nom: 'Rejeu : rien à faire', ok: rejeu.rien && !rejeu.bloque, detail: '' });
  }

  const md = rapport(args, r, controles, ecrit, sauvegardes);
  const cheminRapport = args.rapport || path.join(DOSSIER_RAPPORTS, `${args.etape}_${args.appliquer ? 'execution' : 'simulation'}_${aujourdhui()}.md`);
  fs.mkdirSync(path.dirname(cheminRapport), { recursive: true });
  fs.writeFileSync(cheminRapport, md + '\n', 'utf8');
  console.log(md);
  console.log(`\nRapport : ${cheminRapport}`);
  process.exit(echec || controles.some((c) => !c.ok) ? 1 : 0);
}

if (require.main === module) {
  try { main(); } catch (err) { console.error(`[migration lot 4] ${err.message}`); process.exit(2); }
}

module.exports = { migrer, controler, ANCIEN_ID, NOUVEL_ID };
