// migrer_alias_fusion_lot3.js — Migration du lot 3 du chantier alias / fusion
// (docs/rapports/PLAN_ALIAS_FUSION_2026-11-08.md, §5 principe 3, §6 « Lot 3 », Q5).
// Modèle : outils/migration/migrer_alias_fusion_lot2.js (même mécanique).
//
// Deux écritures, dans data.json seulement (bibliotheque.json n'est jamais écrit, D1) :
//   1. Q5 (décisions de l'auteur du 10/11) : « Hedione High Cis » → Hedione et
//      « Vetiver Bourbon “Signature” Oil » → Vetiver Acetate 53281 deviennent des
//      substitutions (`type_lien: 'equivalence'`) ; « Patchouli E.O. 10% » reste une
//      correspondance exacte.
//   2. Chaque nom d'une correspondance EXACTE confirmée vers une fiche du stock est ajouté
//      à `alias` de la fiche (fusion suivie). L'enregistrement est gardé.
//      Un nom porté par une AUTRE matière (fonction d'unicité de l'application,
//      porteursDuNom : noms et alias des fiches et des références, correspondances exactes
//      vers une référence) n'est pas écrit : il est listé dans le rapport.
//      Les équivalences ne deviennent jamais des alias.
//
// Usage (depuis app\) :
//   node outils/migration/migrer_alias_fusion_lot3.js [--donnees <dossier>]
//        SIMULATION (défaut) : n'écrit aucune donnée, écrit le rapport
//   ... --appliquer
//        1. sauvegarde datée de data.json et bibliotheque.json dans archives/sauvegardes-manuelles/
//           (empreinte SHA-256 vérifiée) ;
//        2. écriture atomique de data.json ;
//        3. relecture et mêmes contrôles sur le fichier écrit ; rejeu (rien à faire).
//   Options : --sans-sauvegarde (refusé sur app\data : essai sur une copie)
//             --rapport <fichier.md> (défaut : archives/alias-fusion/lot3/<mode>_<date>.md)
//
// Garanties : rien n'est écrit si un contrôle échoue (code de sortie 1) ; rejouée sur des
// fichiers déjà migrés, la migration ne trouve rien à faire et n'écrit rien. Parmi les
// contrôles, la résolution de chaque ingrédient (état, cible, nom affiché, type de lien) est
// recalculée avec le code de l'application avant et après : seul le type de lien des
// ingrédients Q5 peut changer.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const RACINE_APP = path.resolve(__dirname, '..', '..');
const RACINE_PROJET = path.resolve(RACINE_APP, '..');
const DOSSIER_SAUVEGARDES = path.join(RACINE_PROJET, 'archives', 'sauvegardes-manuelles');
const DOSSIER_RAPPORTS = path.join(RACINE_PROJET, 'archives', 'alias-fusion', 'lot3');
const FICHIERS_APP = ['utils.js', 'school.js', 'bibliotheque.js', 'alias-matching.js', 'app.js'];

// Q5 : nom externe exact (graphie des données) et fiche visée.
const Q5_EQUIVALENCES = [
  { nom: 'Hedione High Cis', cible: '72099be1-b23e-44b6-a69c-11cf0ff1f9c7', cibleNom: 'Hedione' },
  { nom: 'Vetiver Bourbon “Signature” Oil', cible: 'mp-vetiver-acetate-53281', cibleNom: 'Vetiver Acetate 53281' },
];
const Q5_RESTE_EXACTE = { nom: 'Patchouli E.O. 10%', cibleNom: 'Patchouli' };

// Décision de l'auteur du 11/11 (relecture de la simulation) : ces correspondances exactes
// paraissent fausses (autre molécule, autre plante, autre grade, autre origine). Elles ne
// sont PAS écrites en alias ; les enregistrements restent tels quels, à trancher plus tard.
// Les dilutions, elles, sont écrites (précédent de « Patchouli E.O. 10% », Q5).
const ECARTES_AUTEUR = [
  { nom: 'Phenyl Ethyl Phenyl Acetate', fiche: 'Phenyl Ethyl Alcohol' },
  { nom: 'Phenyl Ethyl Acetate', fiche: 'Phenyl Ethyl Alcohol' },
  { nom: 'Ethyl Methyl Phenyl Glycidate', fiche: 'Phenyl Ethyl Alcohol' },
  { nom: 'Ethyl Phenyl Acetate', fiche: 'Phenyl Ethyl Alcohol' },
  { nom: 'Methyl Phenyl Acetate', fiche: 'Phenyl Ethyl Alcohol' },
  { nom: 'Irone Alpha', fiche: 'Ionone Alpha' },
  { nom: 'Ethyl Vanillin 10%', fiche: 'Vanilline' },
  { nom: 'Galbanum Pyrazine 10%', fiche: 'Galbanum "Signature" Oil' },
  { nom: 'Galbanum Resinoid 50% BB', fiche: 'Galbanum "Signature" Oil' },
  { nom: 'Peppermint Oil “Black Mitcham”', fiche: 'Spearmint "Signature" Oil' },
  { nom: 'Ylang Ylang III Oil, Organic', fiche: 'Ylang-Ylang Extra Oil, Org' },
  { nom: 'Ylang-ylang III Comoros', fiche: 'Ylang-Ylang Extra Oil, Org' },
  { nom: 'Benzoin Siam', fiche: 'Benzoin Sumatra Resinoid 50% TEC' },
  { nom: 'Cedarwood Virginia', fiche: 'Thujopsene Ex Cedar Wood' },
  { nom: 'Castoreum Synthetic', fiche: 'Castoreum Hyperessence 50% TEC' },
];

// L'application elle-même (mêmes fichiers que le golden master) : normalisation, suivre la
// fusion, fonction d'unicité et résolution sont les siennes, jamais réimplémentées.
function chargerApplication(data, biblio) {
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
  app.data = app._normaliserDataChargee(JSON.parse(JSON.stringify(data)));
  app.biblio = app._normaliserBibliotheque(JSON.parse(JSON.stringify(biblio)));
  app.biblioChargee = true;
  app._versionData = 0;
  return { app, normaliserTexte: contexte.normaliserTexte, aliasDeMatiere: contexte.aliasDeMatiere };
}

function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function lireArguments(argv) {
  const args = { donnees: path.join(RACINE_APP, 'data'), appliquer: false, rapport: null, sansSauvegarde: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--donnees') args.donnees = path.resolve(argv[++i]);
    else if (a === '--appliquer') args.appliquer = true;
    else if (a === '--rapport') args.rapport = path.resolve(argv[++i]);
    else if (a === '--sans-sauvegarde') args.sansSauvegarde = true;
    else throw new Error(`Argument inattendu : ${a}`);
  }
  if (args.sansSauvegarde && args.donnees === path.join(RACINE_APP, 'data')) throw new Error('Refus : --sans-sauvegarde est interdit sur app\\data.');
  return args;
}

const estNomLibre = (c) => c.status === 'confirmed' && c.matiere_a_id === null;
const estExacte = (c) => c.type_lien !== 'equivalence';

// ---------------------------------------------------------------------------
// Migration (calcul pur : renvoie des copies, n'écrit rien)
// ---------------------------------------------------------------------------
function migrer(dataEntree, biblioEntree) {
  const data = JSON.parse(JSON.stringify(dataEntree));
  const mesures = { q5: [], q5Reste: null, bloquants: [], ecrits: [], dejaPortes: [], collisions: [], ciblesAbsentes: [], invisibles: [], ecartes: [], exactesStock: 0, equivalencesStock: 0 };

  // 1. Q5, sur les données brutes et sur la copie de l'application.
  Q5_EQUIVALENCES.forEach((q) => {
    const trouves = data.alias_candidates.filter((c) => estNomLibre(c) && c.matiere_a_nom === q.nom && c.matiere_b_id === q.cible);
    if (trouves.length !== 1) { mesures.bloquants.push(`Q5 « ${q.nom} » → ${q.cibleNom} : ${trouves.length} correspondance(s) trouvée(s), 1 attendue.`); return; }
    const c = trouves[0];
    mesures.q5.push({ id: c.id, nom: q.nom, cible: q.cibleNom, avant: c.type_lien || 'exacte', change: estExacte(c) });
    if (estExacte(c)) c.type_lien = 'equivalence';
  });
  const patchouli = data.alias_candidates.filter((c) => estNomLibre(c) && c.matiere_a_nom === Q5_RESTE_EXACTE.nom);
  mesures.q5Reste = patchouli.map((c) => ({ id: c.id, cible: c.matiere_b_nom, type: c.type_lien || 'exacte' }));
  if (patchouli.length !== 1 || !estExacte(patchouli[0])) mesures.bloquants.push(`Q5 « ${Q5_RESTE_EXACTE.nom} » : une correspondance exacte attendue.`);
  if (mesures.bloquants.length) return { data, mesures, bloque: true, rien: false };

  // 2. Exactes vers une fiche → alias. L'unicité est celle de l'application, sur les
  // données après Q5 ; les noms écrits pendant ce passage sont suivis à part.
  const { app, normaliserTexte, aliasDeMatiere } = chargerApplication(data, biblioEntree);
  const cle = (n) => normaliserTexte((n == null ? '' : String(n)).trim());
  const ajoutesParCle = new Map(); // cle → id de la fiche qui vient de le recevoir
  const brutesParId = new Map(data.matieres_premieres.map((m) => [m.id, m]));
  data.alias_candidates.forEach((c) => {
    if (!estNomLibre(c) || !c.matiere_b_id) return;
    if (!estExacte(c)) { mesures.equivalencesStock++; return; }
    mesures.exactesStock++;
    const cibleId = app._suivreFusion(c.matiere_b_id);
    const fiche = app.getMatiereById(cibleId);
    if (!fiche || fiche.status === 'archived_alias') { mesures.ciblesAbsentes.push({ nom: c.matiere_a_nom, cible: c.matiere_b_id }); return; }
    const brute = brutesParId.get(fiche.id);
    const k = cle(c.matiere_a_nom);
    const nomsFiche = new Set([brute.nom, ...aliasDeMatiere(brute)].map(cle));
    if (!k || nomsFiche.has(k)) { mesures.dejaPortes.push({ nom: c.matiere_a_nom, fiche: fiche.nom }); return; }
    if (ECARTES_AUTEUR.some((e) => e.nom === c.matiere_a_nom && e.fiche === fiche.nom)) {
      mesures.ecartes.push({ nom: c.matiere_a_nom, fiche: fiche.nom });
      return;
    }
    // Graphie portant un caractère invisible de la zone privée (cas réel : « Galaxolide® »
    // suivi de U+F0E3, collé le 06/11) : pas écrite, elle s'afficherait comme un doublon.
    if (/[-]/.test(c.matiere_a_nom)) {
      mesures.invisibles.push({ nom: c.matiere_a_nom, code: [...c.matiere_a_nom].filter((x) => /[-]/.test(x)).map((x) => `U+${x.codePointAt(0).toString(16).toUpperCase()}`).join(', '), fiche: fiche.nom });
      return;
    }
    const autres = app.porteursDuNom(c.matiere_a_nom).filter((p) => app._groupeMatiere(p.matiere) !== app._groupeMatiere(fiche));
    const autreAjout = ajoutesParCle.has(k) && ajoutesParCle.get(k) !== fiche.id ? brutesParId.get(ajoutesParCle.get(k)) : null;
    if (autres.length || autreAjout) {
      mesures.collisions.push({
        nom: c.matiere_a_nom, fiche: fiche.nom, id: fiche.id,
        autres: [...autres.map((p) => `${p.matiere.nom} (${p.lieu === 'stock' ? 'stock' : 'bibliothèque'}, ${p.matiere.id})`),
          ...(autreAjout ? [`${autreAjout.nom} (stock, ${autreAjout.id}, même passage)`] : [])],
      });
      return;
    }
    brute.alias = [...(Array.isArray(brute.alias) ? brute.alias : []), String(c.matiere_a_nom).trim()];
    ajoutesParCle.set(k, fiche.id);
    const ligne = mesures.ecrits.find((e) => e.id === fiche.id);
    if (ligne) ligne.noms.push(String(c.matiere_a_nom).trim());
    else mesures.ecrits.push({ id: fiche.id, fiche: fiche.nom, noms: [String(c.matiere_a_nom).trim()], suivie: cibleId !== c.matiere_b_id ? c.matiere_b_id : null });
  });

  const rien = JSON.stringify(data) === JSON.stringify(dataEntree);
  return { data, mesures, rien, bloque: false };
}

// Résolution de chaque ingrédient, par l'application : la carte que la migration ne doit
// pas changer (hors type de lien des noms Q5).
function resolutions(data, biblio) {
  const { app } = chargerApplication(data, biblio);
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
  return { r, app };
}

function controler(dataAvant, biblio, data, mesures) {
  const res = [];
  const ok = (nom, vrai, detail) => res.push({ nom, ok: !!vrai, detail: detail || '' });
  const sans = (o, cles) => { const c = { ...o }; cles.forEach((k) => delete c[k]); return JSON.stringify(c); };

  ok('Autres clés de data.json inchangées', sans(dataAvant, ['matieres_premieres', 'alias_candidates']) === sans(data, ['matieres_premieres', 'alias_candidates']));

  // Fiches : seul `alias` change, et seulement par ajout en fin de liste des noms du rapport.
  const ecritsParId = new Map(mesures.ecrits.map((e) => [e.id, e.noms]));
  const fichesOk = dataAvant.matieres_premieres.length === data.matieres_premieres.length
    && dataAvant.matieres_premieres.every((m, i) => {
      const n = data.matieres_premieres[i];
      if (sans(m, ['alias']) !== sans(n, ['alias'])) return false;
      const attendu = [...(Array.isArray(m.alias) ? m.alias : []), ...(ecritsParId.get(m.id) || [])];
      return JSON.stringify(attendu) === JSON.stringify(Array.isArray(n.alias) ? n.alias : (m.alias === undefined ? [] : n.alias));
    });
  ok('Fiches : seul « alias » change, exactement les noms du rapport', fichesOk);
  ok('Fiches archivées par fusion intactes', data.matieres_premieres.filter((m) => m.status === 'archived_alias')
    .every((m) => JSON.stringify(m) === JSON.stringify(dataAvant.matieres_premieres.find((x) => x.id === m.id))));

  // Correspondances : seuls les 2 enregistrements Q5 changent, sur type_lien seulement.
  const idsQ5 = new Set(mesures.q5.map((q) => q.id));
  const corrOk = dataAvant.alias_candidates.length === data.alias_candidates.length
    && dataAvant.alias_candidates.every((c, i) => {
      const n = data.alias_candidates[i];
      if (!idsQ5.has(c.id)) return JSON.stringify(c) === JSON.stringify(n);
      return sans(c, ['type_lien']) === sans(n, ['type_lien']) && n.type_lien === 'equivalence';
    });
  ok('Correspondances : seul « type_lien » des 2 enregistrements Q5 change', corrOk);
  ok('Q5 : « Patchouli E.O. 10% » reste exacte', data.alias_candidates.some((c) => estNomLibre(c) && c.matiere_a_nom === Q5_RESTE_EXACTE.nom && estExacte(c)));

  const { app, normaliserTexte } = chargerApplication(data, biblio);
  const cle = (n) => normaliserTexte((n == null ? '' : String(n)).trim());
  // Chaque exacte vers une fiche est portée par sa fiche, ou expliquée dans le rapport.
  const expliques = new Set([...mesures.collisions, ...mesures.ciblesAbsentes, ...mesures.invisibles, ...mesures.ecartes].map((x) => cle(x.nom)));
  const manquants = data.alias_candidates.filter((c) => estNomLibre(c) && c.matiere_b_id && estExacte(c)).filter((c) => {
    const fiche = app.getMatiereById(app._suivreFusion(c.matiere_b_id));
    if (!fiche) return !expliques.has(cle(c.matiere_a_nom));
    const noms = new Set([fiche.nom, ...(fiche.alias || []), ...(fiche.noms_commerciaux || [])].map(cle));
    return !noms.has(cle(c.matiere_a_nom)) && !expliques.has(cle(c.matiere_a_nom));
  });
  ok('Chaque exacte vers une fiche est un nom de la fiche, ou listée', manquants.length === 0, manquants.slice(0, 5).map((c) => c.matiere_a_nom).join(' ; '));
  // Aucune équivalence n'est devenue un alias.
  const equivEnAlias = data.alias_candidates.filter((c) => estNomLibre(c) && !estExacte(c)).filter((c) =>
    data.matieres_premieres.some((m) => (m.alias || []).some((n) => cle(n) === cle(c.matiere_a_nom)))
    && !dataAvant.matieres_premieres.some((m) => (m.alias || []).some((n) => cle(n) === cle(c.matiere_a_nom))));
  ok('Aucune substitution écrite en alias', equivEnAlias.length === 0, equivEnAlias.map((c) => c.matiere_a_nom).join(' ; '));
  // Unicité : chaque nom écrit n'est porté que par sa fiche.
  const partages = [];
  mesures.ecrits.forEach((e) => e.noms.forEach((n) => {
    const p = app.porteursDuNom(n);
    if (p.length !== 1 || p[0].matiere.id !== e.id) partages.push(`${e.fiche} · ${n}`);
  }));
  ok('Chaque nom écrit n\'est porté que par sa fiche', partages.length === 0, partages.slice(0, 5).join(' ; '));
  ok('Aucun alias en double dans une fiche', data.matieres_premieres.every((m) => {
    const k = (m.alias || []).map(cle);
    return new Set(k).size === k.length;
  }));

  // Résolution : identique, sauf le type de lien des ingrédients Q5.
  const avant = resolutions(dataAvant, biblio).r;
  const apres = resolutions(data, biblio).r;
  const nomsQ5 = new Set(Q5_EQUIVALENCES.map((q) => cle(q.nom)));
  const ecarts = [];
  let typesQ5 = 0;
  avant.forEach((a, k) => {
    const b = apres.get(k);
    if (!b) { ecarts.push(`${k} disparu`); return; }
    // Alias / fusion, lot 7 : une substitution affiche le nom d'origine ; un nom Q5 passé en
    // substitution change donc aussi de nom affiché (le nom de la fiche → le sien), et lui seul.
    const q5Substitution = nomsQ5.has(cle(a.nom)) && a.type === 'exacte' && b.type === 'equivalence';
    const afficheAttendu = q5Substitution ? b.affiche === b.nom : a.affiche === b.affiche;
    if (a.etat !== b.etat || a.cible !== b.cible || !afficheAttendu) { ecarts.push(`${k} ${a.nom}`); return; }
    if (a.type !== b.type) {
      if (nomsQ5.has(cle(a.nom)) && a.type === 'exacte' && b.type === 'equivalence') typesQ5++;
      else ecarts.push(`${k} ${a.nom} (type ${a.type} → ${b.type})`);
    }
  });
  mesures.typesQ5 = typesQ5;
  ok('Résolution inchangée (état, cible, nom affiché) ; type de lien changé pour les seuls noms Q5',
    ecarts.length === 0 && avant.size === apres.size, ecarts.length ? ecarts.slice(0, 5).join(' ; ') : `${avant.size} ingrédients, ${typesQ5} passent en substitution`);
  return res;
}

// ---------------------------------------------------------------------------
// Rapport
// ---------------------------------------------------------------------------
function rapport(args, r, controles, ecrit, sauvegardes) {
  const l = [];
  const m = r.mesures;
  l.push(`# Alias / fusion, lot 3 : correspondances exactes → alias, corrections Q5 — rapport ${args.appliquer ? 'd\'exécution' : 'de simulation'}`, '');
  l.push(`${aujourdhui()} · données : \`${path.relative(RACINE_PROJET, args.donnees) || args.donnees}\` · ${ecrit ? 'data.json écrit (bibliotheque.json jamais écrit)' : 'aucun fichier écrit'}${r.rien ? ' (rien à faire)' : ''}`, '');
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
  const nEcrits = m.ecrits.reduce((s, e) => s + e.noms.length, 0);
  l.push('## Mesures', '', '| Mesure | Valeur |', '|---|---|');
  l.push(`| Correspondances confirmées vers une fiche (après Q5) | ${m.exactesStock} exactes, ${m.equivalencesStock} substitutions |`);
  l.push(`| Noms écrits dans \`alias\` | **${nEcrits}**, sur ${m.ecrits.length} fiches |`);
  l.push(`| Non écrits : déjà le nom ou un alias de la fiche | ${m.dejaPortes.length} |`);
  l.push(`| **Non écrits : nom porté par une autre matière** | **${m.collisions.length}** |`);
  l.push(`| Non écrits : fiche visée introuvable | ${m.ciblesAbsentes.length} |`);
  l.push(`| Non écrits : caractère invisible dans le nom | ${m.invisibles.length} |`);
  l.push(`| Non écrits : écartés par l'auteur (correspondance douteuse, gardée) | ${m.ecartes.length} / ${ECARTES_AUTEUR.length} |`);
  l.push(`| Q5 : passées en substitution | ${m.q5.filter((q) => q.change).length} (${m.typesQ5 != null ? `${m.typesQ5} ingrédients` : '—'}) |`, '');

  l.push('## Q5 (décisions de l\'auteur du 10/11)', '', '| Nom externe | Fiche | Avant | Après |', '|---|---|---|---|');
  m.q5.forEach((q) => l.push(`| ${q.nom} | ${q.cible} | ${q.avant} | equivalence${q.change ? '' : ' (déjà)'} |`));
  (m.q5Reste || []).forEach((q) => l.push(`| ${Q5_RESTE_EXACTE.nom} | ${q.cible} | ${q.type} | ${q.type} (reste une correspondance, devient un alias) |`));
  l.push('');
  if (m.collisions.length) {
    l.push('## Noms portés par une autre matière (non écrits, propositions de fusion du lot 5)', '', '| Nom | Fiche visée | Aussi porté par |', '|---|---|---|');
    m.collisions.forEach((c) => l.push(`| ${c.nom} | ${c.fiche} | ${c.autres.join(' ; ')} |`));
    l.push('');
  } else {
    l.push('## Noms portés par une autre matière', '', 'Aucun.', '');
  }
  if (m.ciblesAbsentes.length) {
    l.push('## Fiche visée introuvable (non écrits)', '');
    m.ciblesAbsentes.forEach((x) => l.push(`- « ${x.nom} » → \`${x.cible}\``));
    l.push('');
  }
  if (m.ecartes.length) {
    l.push('## Écartés par l\'auteur le 11/11 (non écrits ; la correspondance exacte reste, à trancher)', '', '| Nom | Fiche visée |', '|---|---|');
    m.ecartes.forEach((x) => l.push(`| ${x.nom} | ${x.fiche} |`));
    l.push('');
  }
  if (m.invisibles.length) {
    l.push('## Caractère invisible dans le nom (non écrits ; la correspondance continue de résoudre l\'ingrédient)', '');
    m.invisibles.forEach((x) => l.push(`- ${JSON.stringify(x.nom)} → ${x.fiche} (${x.code})`));
    l.push('');
  }
  if (m.ecrits.length) {
    l.push('## Noms écrits dans `alias`', '', '| Fiche | Noms ajoutés |', '|---|---|');
    m.ecrits.forEach((e) => l.push(`| ${e.fiche}${e.suivie ? ` (fusion suivie depuis \`${e.suivie}\`)` : ''} | ${e.noms.join(' · ')} |`));
    l.push('');
  }
  if (m.dejaPortes.length) {
    l.push('## Déjà portés par la fiche (non écrits)', '');
    l.push(m.dejaPortes.map((x) => `${x.nom} (${x.fiche})`).join(' · '), '');
  }
  if (controles.length) {
    l.push('## Contrôles', '', '| Contrôle | Résultat | Détail |', '|---|---|---|');
    controles.forEach((c) => l.push(`| ${c.nom} | ${c.ok ? '✅' : '❌'} | ${c.detail} |`));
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

function sauvegarder(brut, nomFichier) {
  fs.mkdirSync(DOSSIER_SAUVEGARDES, { recursive: true });
  const base = nomFichier.replace(/\.json$/, '');
  let chemin = path.join(DOSSIER_SAUVEGARDES, `${base}_avant_alias_fusion_lot3_${aujourdhui()}.json`);
  for (let i = 2; fs.existsSync(chemin); i++) {
    chemin = path.join(DOSSIER_SAUVEGARDES, `${base}_avant_alias_fusion_lot3_${aujourdhui()}_${i}.json`);
  }
  fs.writeFileSync(chemin, brut, 'utf8');
  if (empreinte(fs.readFileSync(chemin, 'utf8')) !== empreinte(brut)) throw new Error(`Sauvegarde ${chemin} différente de l'original : rien n'est écrit.`);
  return { chemin, empreinte: empreinte(brut) };
}

function main() {
  const args = lireArguments(process.argv.slice(2));
  const cheminData = path.join(args.donnees, 'data.json');
  const cheminBiblio = path.join(args.donnees, 'bibliotheque.json');
  const brutData = fs.readFileSync(cheminData, 'utf8');
  const brutBiblio = fs.readFileSync(cheminBiblio, 'utf8');
  const dataAvant = JSON.parse(brutData);
  const biblio = JSON.parse(brutBiblio);

  const r = migrer(dataAvant, biblio);
  const controles = r.bloque ? [] : controler(dataAvant, biblio, r.data, r.mesures);
  const echec = !!r.bloque || controles.some((c) => !c.ok);

  let ecrit = false;
  const sauvegardes = [];
  if (args.appliquer && !echec && !r.rien) {
    if (!args.sansSauvegarde) {
      sauvegardes.push(sauvegarder(brutData, 'data.json'));
      sauvegardes.push(sauvegarder(brutBiblio, 'bibliotheque.json'));
    }
    if (fs.readFileSync(cheminData, 'utf8') !== brutData || fs.readFileSync(cheminBiblio, 'utf8') !== brutBiblio) {
      throw new Error('Les fichiers ont changé pendant la migration : rien n\'est écrit.');
    }
    ecrireAtomique(cheminData, JSON.stringify(r.data));
    ecrit = true;
    const relu = JSON.parse(fs.readFileSync(cheminData, 'utf8'));
    const relus = controler(dataAvant, biblio, relu, r.mesures);
    controles.push({ nom: 'Relecture du fichier écrit', ok: relus.every((c) => c.ok), detail: relus.filter((c) => !c.ok).map((c) => c.nom).join(' ; ') });
    controles.push({ nom: 'bibliotheque.json inchangé', ok: fs.readFileSync(cheminBiblio, 'utf8') === brutBiblio, detail: '' });
    const rejeu = migrer(relu, biblio);
    controles.push({ nom: 'Rejeu : rien à faire', ok: rejeu.rien && !rejeu.bloque, detail: '' });
  }

  const md = rapport(args, r, controles, ecrit, sauvegardes);
  const cheminRapport = args.rapport || path.join(DOSSIER_RAPPORTS, `${args.appliquer ? 'execution' : 'simulation'}_${aujourdhui()}.md`);
  fs.mkdirSync(path.dirname(cheminRapport), { recursive: true });
  fs.writeFileSync(cheminRapport, md + '\n', 'utf8');
  console.log(md);
  console.log(`\nRapport : ${cheminRapport}`);
  process.exit(echec || controles.some((c) => !c.ok) ? 1 : 0);
}

if (require.main === module) {
  try { main(); } catch (err) { console.error(`[migration lot 3] ${err.message}`); process.exit(2); }
}

module.exports = { migrer, controler };
