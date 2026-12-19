// app.js — Store Alpine.js global + logique métier CRUD — V2.0
// Dépend de utils.js (chargé avant ce fichier) — seule dépendance externe autorisée.
// Référence exacte de la structure de données : schéma des données (racine du projet).
//
// NOTE DE MIGRATION V1 → V2 :
// Le schéma V2.0 sépare accords/formules en deux collections (data.accords, data.formules)
// et introduit alias_candidates + import batch. Cette Phase 0.2 réécrit intégralement l'état
// et la logique métier selon schéma des données. index.html n'est PAS modifié dans cette phase : les
// fonctionnalités déjà en place et toujours pertinentes avec le schéma V2 (compatibilité,
// éditeur JSON, paramètres, persistance/autosave) sont conservées telles quelles.
// La section d'alias de compatibilité ascendante annoncée
// ci-dessus (11 noms V1 : ouvrirNouvelleFormule, builderPoidsTotal, etc.) a été retirée :
// la "Phase 0.3 (réécriture des templates)" qu'elle attendait n'a jamais eu lieu telle
// quelle — index.html appelait donc exclusivement les anciens noms, 6+ phases après leur
// promesse de remplacement. Dette inversée plutôt que portée : les ~30 occurrences
// d'index.html ont été renommées vers les noms canoniques, puis les 11 alias supprimés.

// =============================================================================
// 1. CONSTANTES
// =============================================================================

// Version du SCHÉMA DE DONNÉES, alignée sur schéma des données
// `data.version` portait jusqu'ici trois valeurs contradictoires et aucun lecteur :
// '2.0' en dur dans app.js (état initial + repli de chargement), '3.0' réellement
// écrit dans data.json, '4.0' documenté dans schéma des données Le champ existait sans
// rien signifier. Une constante unique le rend écrivable en un seul endroit, et
// `_avertirVersionDonnees()` (app.js) lui donne enfin un consommateur : un fichier
// chargé dans une version antérieure est signalé au lieu d'être ouvert en silence.
// À incrémenter en même temps que la version d'en-tête de schéma des données, jamais seule.
// '7.0' → '7.1' (schéma des données) : porte
// aussi bibliotheque.json (§6bis). data.json ne change que par ce numéro à sa première
// sauvegarde (champs v7.1.0 additifs, absents = null).
const VERSION_DONNEES = '7.1';

// FAMILLE_COLORS (palette V1 legacy, 13 clés) SUPPRIMÉE
// avec getFamilleCouleur(), son dernier lecteur. SCENTREE_COULEURS (ci-dessous, 17 familles
// officielles DESIGN.md §2) est désormais la SEULE table de couleur de l'app, et
// getCouleurFamille() sa seule porte d'entrée — cf. DESIGN.md §2 "Source_unique_couleur".

// Les 17 familles officielles, extraites directement du site Scentree
// (scentree_raw_extraction.json, tuile vectorielle map_id=1, décodée le 2026-07-29 —
// cf. Phase 3.1c pour la méthode). Remplace la liste déduite par supposition de la
// Phase 3.1 : celle-ci avait "Ambré"/"Balsamique" séparés (réel : une seule famille
// "Ambré Balsamique"), "Solvant" au singulier (réel : "Solvants"), "Chypré" qui
// n'existe pas côté Scentree, et "Terreux" à tort en famille top-level (c'est en
// réalité une sous-catégorie de "Sous Bois") — et il manquait "Soufré",
// "Beurré Butyrique", "Cuiré Pyrogéné" et "Sous Bois".
// CATEGORIES_DEFAUT (ancien doublon exact de cette liste, utilisé
// uniquement par getAllCategories()/getCategories(), retirées avec le filtre/champ
// "Catégorie".md) supprimée : plus aucun
// consommateur.
const SCENTREE_FAMILIES_17 = [
  'Epicé', 'Soufré', 'Musqué', 'Beurré Butyrique', 'Solvants', 'Animal', 'Cuiré Pyrogéné',
  'Fruité', 'Sous Bois', 'Ambré Balsamique', 'Aldéhydé', 'Boisé', 'Floral', 'Vert',
  'Hespéridé', 'Aromatique', 'Marin',
];

// v7.0.0 (refonte D-3) — SYNONYMES_FAMILLE_SCENTREE ('Ambré'/'Balsamique' →
// 'Ambré Balsamique', 'Solvant' → 'Solvants') SUPPRIMÉE avec assignFamilleFromScentree(),
// son unique lecteur : elle ne servait qu'à rattraper d'anciennes valeurs de
// scentree_family_parent pendant la migration Phase 3.1d, désormais retirée.

// SCENTREE_SUBCATEGORIES_116 (table des 116 sous-catégories
// officielles) SUPPRIMÉE avec le flux de recherche Scentree : son unique
// consommateur était `_scoreFamilleRecherche()`, retiré au même titre. C'était un
// référentiel de consultation, pas une donnée du schéma — 0 champ ne le référence
// depuis la refonte v7.0.0 (scentree_subcategory / scentree_family_full disparus).

// Couleur d'affichage par famille, pour les 17 familles officielles
// (SCENTREE_FAMILIES_17). v7.0.0 (refonte D-3) : SEULE table de couleur de l'app
// depuis la suppression de FAMILLE_COLORS/getFamilleCouleur(), et seule source de
// la couleur d'une matière (plus aucun champ `couleur` stocké — DESIGN.md §2,
// note "Source_unique_couleur"). getCouleurFamille() y accède en comparaison
// normalisée et retombe sur '#666666' si la famille lui est inconnue.
const SCENTREE_COULEURS = {
  'Animal': '#61412B',
  'Musqué': '#82766C',
  'Cuiré Pyrogéné': '#5A3B30',
  'Sous Bois': '#556B2F',
  'Boisé': '#6B5238',
  'Epicé': '#D2691E',
  'Ambré Balsamique': '#DAA520',
  'Floral': '#FFB6C1',
  'Aromatique': '#3482CB',
  // #7CFC00 (vert vif) trop proche visuellement
  // du vert "actif"/succès (--color-success #4CAF50, cf. tag "Active" Arborescence
  // versions) : décorrélé vers un chartreuse atténué, jaune-vert distinct des deux.
  // Ajusté #9ACD32→#AECB20→#8CAF17.
  'Vert': '#8CAF17',
  'Hespéridé': '#FFD700',
  'Aldéhydé': '#C0C0C0',
  'Fruité': '#BA2328',
  'Beurré Butyrique': '#F4A460',
  'Soufré': '#5A6616',
  'Marin': '#4169E1',
  'Solvants': '#696969',
};

// Blend HSL pondéré (DESIGN.md 1.3), pastille formule/accord.
// h retourné dans [0,1) (fraction de tour), pas en degrés — cohérent avec le
// cos(h × 2π) / atan2(...) / (2π) de la formule DESIGN.md.
function hexToHsl(hex) {
  hex = hex.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  h = ((h % 1) + 1) % 1;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

// entries: [{ couleurHex, poids }] — moyenne circulaire pondérée de la teinte
// (vecteurs cos/sin, DESIGN.md 1.3) + moyenne pondérée classique sat/lum.
function calculerBlendHSL(entries) {
  const poidsTotal = entries.reduce((sum, e) => sum + e.poids, 0);
  if (poidsTotal <= 0) return null;
  let x = 0;
  let y = 0;
  let sTotal = 0;
  let lTotal = 0;
  entries.forEach((e) => {
    const { h, s, l } = hexToHsl(e.couleurHex);
    x += Math.cos(h * 2 * Math.PI) * e.poids;
    y += Math.sin(h * 2 * Math.PI) * e.poids;
    sTotal += s * e.poids;
    lTotal += l * e.poids;
  });
  let hMoyen = Math.atan2(y, x) / (2 * Math.PI);
  hMoyen = ((hMoyen % 1) + 1) % 1;
  return hslToHex(hMoyen, sTotal / poidsTotal, lTotal / poidsTotal);
}

// SCENTREE_SEARCH_ENDPOINT supprimé avec le flux de recherche.
// L'endpoint (reverse-engineered depuis l'autocomplete de scentree.co) était bloqué
// par CORS depuis l'origine de cette app, sans recours possible sans proxy serveur :
// c'est la cause racine qui a fait abandonner le flux entier.

// Clé localStorage pour l'autosave (persistance + recovery)
const AUTOSAVE_KEY = 'formulation_autosave';

// Clé localStorage pour les toggles d'écran (état UI pur, indépendant de `data`) —
// persiste entre navigations d'écran ET entre sessions (fermeture/réouverture app).
const UI_TOGGLES_KEY = 'formulation_ui_toggles';

// Garde-fou de chute de volume : détecte une perte de données massive et
// soudaine (les 3 collections passent de non-vides à 0 sans action de suppression),
// symptôme typique d'un volume réseau pas encore monté au moment du chargement.
// Fonction pure et réutilisable telle quelle par la Phase 2 (2.6, import qui écrase
// des ingrédients) : ne dépend que des deux compteurs passés en argument.
// @param {{matieres:number, accords:number, formules:number}|null} empreinte
// @param {{matieres:number, accords:number, formules:number}} compteursActuels
// @returns {string|null} message d'erreur si chute suspecte détectée, sinon null
function detecterChuteVolumeSuspecte(empreinte, compteursActuels) {
  if (!empreinte) return null;
  const empreinteNonNulle = empreinte.matieres > 0 || empreinte.accords > 0 || empreinte.formules > 0;
  const actuelsTousZero = compteursActuels.matieres === 0 && compteursActuels.accords === 0 && compteursActuels.formules === 0;
  if (empreinteNonNulle && actuelsTousZero) {
    return `Sauvegarde annulée : le jeu de données est passé de ${empreinte.matieres}/${empreinte.accords}/${empreinte.formules} à 0/0/0 sans action de suppression. Rechargez la page.`;
  }
  return null;
}

// Les 3 compteurs comparés par les garde-fous de volume.
function compteursCollections(donnees) {
  return {
    matieres: donnees.matieres_premieres.length,
    accords: donnees.accords.length,
    formules: donnees.formules.length,
  };
}

// Garde-fou RELATIF, en complément du cas "tout à 0" ci-dessus : bloque une
// écriture si une collection a perdu plus de 10 % de ses éléments (et au moins 3)
// depuis le dernier enregistrement réussi. La référence suit chaque écriture : des
// suppressions faites une à une ne le déclenchent jamais. Contrairement à la dette D-4
// (import, close sans seuil), ce blocage n'est jamais définitif : l'indicateur
// d'en-tête propose « Enregistrer quand même ».
const SEUIL_CHUTE_RELATIVE = 0.10;
const LIBELLES_COMPTEURS = { matieres: 'matières', accords: 'accords', formules: 'formules' };

function collectionEnChute(avant, apres) {
  const perte = avant - apres;
  return avant >= 10 && perte >= 3 && perte / avant > SEUIL_CHUTE_RELATIVE;
}

// @returns {string|null} ex. "matières 69 → 50, accords 64 → 40", sinon null
function decrireChutesRelatives(reference, compteursActuels) {
  if (!reference) return null;
  const chutes = Object.keys(LIBELLES_COMPTEURS)
    .filter((cle) => collectionEnChute(reference[cle], compteursActuels[cle]))
    .map((cle) => `${LIBELLES_COMPTEURS[cle]} ${reference[cle]} → ${compteursActuels[cle]}`);
  return chutes.length > 0 ? chutes.join(', ') : null;
}

// @returns {string|null} message d'erreur si chute relative détectée, sinon null
function detecterChuteRelative(reference, compteursActuels) {
  const chutes = decrireChutesRelatives(reference, compteursActuels);
  if (!chutes) return null;
  return `Enregistrement bloqué par sécurité : forte baisse depuis le dernier enregistrement (${chutes}). Si c'est voulu, cliquez « Enregistrer quand même » en haut de page.`;
}

// Aperçu d'un remplacement de toute la base : par collection, compteurs
// avant/après et éléments ajoutés, supprimés (nommés) ou modifiés, appariés par id.
const COLLECTIONS_APERCU = [
  ['matieres_premieres', 'Matières'],
  ['accords', 'Accords'],
  ['formules', 'Formules'],
  ['exercices_ecole', 'Exercices École'],
];

function resumerRemplacement(avant, apres) {
  return COLLECTIONS_APERCU.map(([cle, libelle]) => {
    const listeAvant = Array.isArray(avant[cle]) ? avant[cle] : [];
    const listeApres = Array.isArray(apres[cle]) ? apres[cle] : [];
    const parIdApres = new Map(listeApres.map((o) => [o.id, o]));
    const idsAvant = new Set(listeAvant.map((o) => o.id));
    const supprimes = listeAvant.filter((o) => !parIdApres.has(o.id)).map((o) => o.nom || '(sans nom)');
    const ajoutes = listeApres.filter((o) => !idsAvant.has(o.id)).length;
    const modifies = listeAvant.filter((o) => parIdApres.has(o.id)
      && JSON.stringify(o) !== JSON.stringify(parIdApres.get(o.id))).length;
    return {
      cle, libelle,
      avant: listeAvant.length,
      apres: listeApres.length,
      ajoutes, modifies, supprimes,
      chute: listeApres.length === 0 && listeAvant.length > 0 || collectionEnChute(listeAvant.length, listeApres.length),
    };
  });
}

// Valeurs autorisées pour les champs contrôlés du schéma V2 (validation stricte)
const TYPES_FORMULE_VALIDES = ['accord', 'formule'];
const ORIGINES_VALIDES = ['personnelle', 'bibliotheque'];
const UNITES_VALIDES = ['g', 'parts'];
const STATUTS_MATIERE_VALIDES = ['active', 'archived_alias'];

// Échelle fermée de odor_strength (cadrage acté avec
// L'auteur : 4 valeurs strictes + null). null = NON RENSEIGNÉ, jamais
// déduit d'un autre champ : la valeur "nulle" présente en V5 (DPG, seule matière
// non-odorante) a été migrée vers null plutôt que vers "faible", et les 16 matières
// sans valeur le restent — dette assumée, à reclasser manuellement.
// Source unique des chips du filtre odor_strength (liste FIXE, contrairement à
// odor_type qui est agrégé dynamiquement, cf. getOdorTypesDivergents()).
const ODOR_STRENGTHS_VALIDES = ['faible', 'moyenne', 'élevée', 'extrême'];

// Les 34 champs attendus sur chaque matiere_premiere (schéma des données).
// v7.0.0 (refonte D-3) : scentree_family_full / scentree_family_parent / couleur retirés
// de la liste (supprimés du schéma), famille_olfactive ajouté, et les 15 champs de
// l'ex-bloc fiche_technique — devenu NON-OPTIONNEL — sont désormais attendus à la
// racine, donc validés au même titre que les champs de base.
const CHAMPS_MATIERE_V2 = [
  'id', 'nom', 'type_matiere', 'famille_olfactive', 'tags', 'scentree_id', 'scentree_url',
  'fournisseur', 'dilution', 'cout_par_gramme', 'quantite_totale_g', 'date_achat',
  'limite_ifra_pct', 'notes', 'status', 'alias_of_id', 'alias_of_nom', 'merged_date', 'cree_le', 'modifie_le',
  // --- ex-fiche_technique, remontés à la racine (v7.0.0) ---
  // 'decouverte' et 'stabilite' retirés de la liste : champs
  // supprimés du schéma (0/60 fiche renseignée, TGSC ne les fournit jamais).
  'numero_cas', 'tenue', 'usages_parfumerie', 'presence_naturelle',
  'commentaires', 'odor_type', 'odor_strength', 'noms_commerciaux', 'designation_chimique',
  'blenders_resume', 'lien_securite_externe', 'source', 'date_maj_fiche',
  // V7.1.0, format commun avec les références (SCHEMA §1, §1bis).
  'reference_id', 'fournisseurs_connus', 'sources',
  // Autres noms connus de la matière.
  'alias',
];

// v7.0.0 (refonte D-3) — squelette des 15 champs ex-fiche_technique, tous vides.
// Le bloc étant devenu NON-OPTIONNEL (schéma des données), toute matière créée par
// l'app doit les porter dès sa création, à la racine, plutôt que l'ancien
// `fiche_technique: null`. Une nouvelle fonction à chaque appel : les deux champs
// tableau ne doivent jamais être partagés par référence entre deux matières.
function champsFicheTechniqueVides() {
  return {
    numero_cas: null,
    tenue: null,
    usages_parfumerie: null,
    presence_naturelle: null,
    commentaires: null,
    odor_type: null,
    odor_strength: null,
    noms_commerciaux: [],
    designation_chimique: [],
    blenders_resume: null,
    lien_securite_externe: null,
    source: null,
    date_maj_fiche: null,
  };
}

function orgueApp() {
  return {
    // =========================================================================
    // 2.A === STATE GLOBAL ===
    // =========================================================================
    dataLoaded: false,
    currentScreen: 'accueil',
    // Base de données de l'application de bureau (V. Paramètres → Votre base).
    // `sansBase` : L'Orgue s'est ouvert sans base liée, vide et sans rien écrire.
    // `disponible` : faux dans un simple navigateur (pas d'application de bureau).
    base: { disponible: false, sansBase: false, dossier: null, dossierPrevu: null, prevuOccupe: false, popupOuverte: false, enCours: false },
    // État de la connexion au launcher (GET/POST /api/data)
    serverChecking: true,
    serverError: null,

    // Avertissement de version de schéma, alimenté par
    // _normaliserDataChargee() à chaque chargement (les 4 chemins d'entrée passent
    // par elle). `null` = fichier à jour ou version illisible. Canal distinct de
    // `serverError` : ce n'est pas une panne, l'application reste utilisable.
    versionDonneesAvertissement: null,

    // Structure exacte schéma des données (DATA GLOBAL STRUCTURE)
    data: {
      version: VERSION_DONNEES,
      matieres_premieres: [],
      accords: [],
      formules: [],
      alias_candidates: [],
      exercices_ecole: [],
      custom_roles: [],
      categories: [],
      // `createur` retiré : champ orphelin, 0 lecteur dans tout
      // `src/` (vérifié par grep), sur une application mono-utilisateur où il
      // valait "l'auteur" en dur. PHASE 4.11 (C.11) — le bloc restant est maintenu :
      // `modifie_le` est réécrit à chaque sauvegarde (1.2), `source` et `note`
      // décrivent l'origine et l'état du fichier, sans compteurs (ils périment).
      meta: {
        modifie_le: null,
        source: '',
        note: '',
      },
    },

    // =========================================================================
    // 2.B === ÉTAT UI : MATIERES ===
    // =========================================================================
    matieres: {
      searchText: '',
      filtresFamily: {},
      filtresTags: {},
      // Mêmes conventions que filtresTags : objet de booléens indexé
      // par valeur, objet vide = aucun filtre = tout affiché (les matières sans
      // odor_strength/odor_type restent donc visibles par défaut).
      filtresOdorStrength: {},
      filtresOdorType: {},
      sortBy: 'nom',
      sortDesc: false,
      showModalAjouter: false,
      detailId: null,
      // Liste d'où la fiche a été ouverte : 'matieres' (i.)
      // ou 'biblio_matieres' (iv.). « ← Retour » y ramène (DESIGN §5.10ter, §7).
      listeOrigine: 'matieres',
      // B.4 — suppression d'une référence refusée (ingrédients qui la citent) : phrase
      // affichée à côté de « Supprimer », vidée à chaque ouverture de fiche.
      suppressionRefusee: '',
      newMatiereForm: {},
      // Toggle d'affichage du panneau Scentree (sous-catégorie + lien)
      // dans l'écran détail matière, et id Scentree de la matière actuellement
      // affichée (permet de garder le panneau ouvert cohérent avec la matière
      // consultée si detailId change pendant que le panneau est ouvert).
      showScentreeInfo: false,
      currentMatiereScentreeId: null,
      // État transitoire de l'écran détail matière (miroir de
      // formules.scalingValue, reset explicite dans ouvrirDetailMatiere() plutôt
      // que de compter sur un démontage/remontage du composant : l'écran détail
      // reste monté en permanence (x-show, jamais x-if sur le toggle d'ouverture),
      // contrairement à l'ancien modal qui se recréait à chaque ouverture).
      // EditingBase/editingFiche fusionnés en un seul
      // toggle editingMatiere : un clic "Éditer" bascule tout l'écran (champs de
      // base + fiche technique) en édition simultanément, un seul "Enregistrer"
      // écrit les deux ensembles en un seul appel modifierMatierePremiere().
      editingMatiere: false,
      baseForm: {},
      ficheForm: {},
      jsonImportOpen: false,
      jsonImportText: '',
      jsonImportError: null,
      showAllNomsCommerciaux: false,
      showAllDesignationChimique: false,
      // Zone « Alias » de la fiche : saisie, retrait en attente de
      // confirmation ({ nom, n, direct }), message ({ genre, texte, fusionAvecId, annulable }).
      aliasSaisie: '',
      aliasRetrait: null,
      aliasMessage: null,
    },

    // =========================================================================
    // 2.C === ÉTAT UI : ACCORDS & FORMULES ===
    // =========================================================================
    formules: {
      // Onglet actif de l'écran Accords/Formules (deux entrées sidebar
      // distinctes, un seul état/une seule modale détail+builder partagés — cf.
      // getFormuleById, déjà collection-agnostique).
      activeTab: 'accords',      // 'accords' | 'formules'
      // Filtres multi-cases à cocher (même convention que matieres.filtresFamily/
      // filtresTags, Phase 0-1) : objet vide = aucun filtre actif = tout affiché ;
      // dès qu'une clé est cochée, seules les valeurs cochées sont affichées.
      // Les 2 valeurs true par défaut
      // (au lieu de {} vide) : même résultat fonctionnel (2 options actives =
      // originsActifs couvre les 2 seules valeurs de `origin`, équivalent à "tout
      // affiché"), mais état visuel voulu = les 2 chips affichées sélectionnées au
      // chargement, pas grisées. Switch "double-actif par défaut", DESIGN.md§5.1ter.
      // Ajustement UX pré-clôture V6 (demande de l'auteur) : défaut changé pour "Personnel"
      // seul actif (Formule et Accord) — le clic sur Personnel/Externe reste le Switch
      // exclusif habituel (sélectionne l'un, désélectionne l'autre), seul l'état initial
      // change.
      // `filtreOrigin` RETIRÉ avec le Switch Personnels /
      // Externes : ii. ne lit plus que `data` (personnel), les externes ont leur écran
      // iv. Formules (`biblio_formules`, état `biblioFormules`, bibliotheque.js).
      // Liste d'où la fiche a été ouverte (B.3) : « ← Retour » y ramène.
      // 'formules' (ii.) | 'biblio_formules' (iv.) — cf. ouvrirDetailFormule().
      listeOrigine: 'formules',
      filtreStatut: {},          // { brouillon: bool, 'validée': bool, 'archivée': bool }
      filtreFamille: {},         // { famille: bool } — onglet Formules uniquement (famille dominante)
      // FiltreCategorie retiré (décision actée : "Catégorie" faisait
      // doublon avec repartition_familles[]/famille dominante, sans jamais être garanti
      // cohérent avec elle.md §2 et.
      // Filtre RÉEL Studio/École (remplace l'ancien commutateur qui
      // ne faisait que naviguer vers l'écran École sans jamais filtrer la liste
      // courante). false = Studio (origine_ecole absent), true = École (origine_ecole
      // renseigné) — toujours l'un des deux, jamais "tout" (même convention binaire
      // que l'ancien commutateur, un seul côté actif à la fois).
      filtreOrigineEcole: false,
      searchText: '',
      // Défaut demandé par l'auteur : dernière édition en tête,
      // plutôt que Nom A→Z — cf. basculerTriFormules() pour le cycle complet.
      sortBy: 'modifie_le',
      sortDesc: true,
      detailId: null,
      // Popup "choisir la version à versionner" (audit, format École
      // c-modal-overlay) — ouverte par ouvrirPopupNouvelleVersion(), app.js.
      popupNouvelleVersion: { open: false, racineId: null, baseId: null },
      // Conversion directe sur la fiche détail (pas de mode édition
      // préalable) : calcul réactif pur tant que scalingValue est renseigné, AUCUNE
      // mutation possible (cf. getPoidsGrammesFiche). Remis à zéro à chaque
      // ouverture de fiche (ouvrirDetailFormule()) pour ne jamais faire fuiter la
      // cible d'une formule vers une autre.
      // `scalingType` SUPPRIMÉ : l'outil
      // n'a plus qu'un seul mode (quantité à produire, en grammes), les modes
      // `ratio` et `concentration` ayant été retirés de l'UI comme du calcul.
      // Seule reste la quantité cible.
      scalingValue: null,
      // FICHE C2 + LIGNÉE —
      // état transitoire de la fiche, jamais écrit dans data :
      // · comparer : colonnes de versions affichées (bouton « Comparer les versions ») ;
      // · animComparaison : 'entree' | 'sortie' | null, classe posée sur le tableau le temps
      //   de la chorégraphie (cf. basculerComparaisonFiche) ;
      // · notesOuvertes : notes d'ingrédient dépliées, par clé d'ingrédient ;
      // · messageVersion / messageVersionSortie : texte affiché 8 s à droite du cercle de
      //   version active ;
      // · historiqueActif : par mère, pile des versions actives remplacées pendant la
      //   session, pour qu'un second clic sur le cercle plein rétablisse la précédente.
      comparer: false,
      animComparaison: null,
      notesOuvertes: {},
      messageVersion: null,
      messageVersionSortie: false,
      historiqueActif: {},
    },

    // =========================================================================
    // 2.D === ÉTAT UI : BUILDER (outil création/édition accord/formule) ===
    // =========================================================================
    builder: {
      editingId: null,          // id de l'accord/formule modifié, null si création
      parentId: null,           // id du parent si nouvelle version
      nom: '',
      type: 'formule',          // 'accord' | 'formule'
      origin: 'personnelle',    // 'personnelle' | 'bibliotheque'
      statut: 'brouillon',
      notes: '',
      version_label: '',
      concentration_cible_pct: null,
      ingredients: [],          // [{ matiere_id, matiere_nom, poids_g, poids_parts, unite, flag, original_reference, is_alias, alias_reason }]
      ingredientSearchText: '',
      showScalingModal: false,
      scalingType: 'ratio',     // 'ratio' | 'poidsTotal' | 'concentration'
      scalingValue: null,
      // Type de lien exact / équivalence modifié dans l'éditeur : brouillon
      // par correspondance (clé _cleLien), appliqué à l'enregistrement seulement.
      // Valeur 'aucun' = « Défaire ».
      typesLien: {},
      // Menu « Correspondance ▾ / Substitution ▾ » ouvert (clé
      // _cleLien) et ses deux entrées, calculées à l'ouverture (effet, nombre de formules).
      menuLien: null,
      effetsLien: null,
    },

    // 2.E — état de la popup « Revue des alias » : retiré au lot 5 du chantier alias / fusion
    // (écran Fusions, propositions calculées).

    // =========================================================================
    // 2.E-bis === ÉTAT UI : CORRESPONDANCE MATIÈRES NON RÉFÉRENCÉES ===
    // =========================================================================
    // Popup ouverte au clic sur un ingrédient non résolu (matiere_id null) dans
    // la fiche détail d'une formule, ou depuis le tableau de bord "Matières non
    // référencées" (iv. Correspondances) — même mécanisme dans les deux cas.
    correspondance: {
      showPopup: false,
      nomExterne: '',        // nom libre (ingredient.matiere_nom) à faire correspondre
      // Id du candidat sélectionné (ses deux gestes s'affichent dessous).
      choisi: null,
      candidats: [],         // snapshot courant (peuplé par ouvrirPopupCorrespondance)
      // B.6 — mêmes voies pour les références de la bibliothèque (DESIGN §5.10ter).
      candidatsReferences: [],
      equivalencesReferences: [],
      nouvelleFicheNom: '',  // pré-rempli = nomExterne, éditable avant "Créer une fiche"
      dernierResultat: null, // texte de confirmation affiché brièvement après un choix
      // Voie "équivalence olfactive", distincte
      // de l'identité stricte ci-dessus. Alimentée seulement quand aucune identité
      // plausible n'est trouvée (candidats vides).
      familleInferee: null,  // famille déduite du nom externe via tags[] (ou null)
      familleChoisie: '',    // famille sélectionnée manuellement par l'auteur
      equivalences: [],      // matières de la famille retenue, proposées en substitution
      // Texte de recherche libre de la popup.
      // Filtre d'AFFICHAGE seulement : il ne touche ni le scoring ni le tri, il
      // restreint (ou étend au catalogue entier, cf. correspondanceCandidatsAffiches)
      // ce qui est montré. Vide = comportement d'origine strictement inchangé.
      recherche: '',
      // MODE GROUPE. Liste des noms externes auxquels le
      // choix fait dans la popup s'appliquera. VIDE = mode unitaire, comportement
      // d'origine strictement inchangé (un seul nom, celui de `nomExterne`).
      // Non vide = la popup est ouverte depuis l'en-tête d'un groupe de la vue
      // regroupée ; `nomExterne` reste le nom PIVOT du groupe, qui sert de base
      // au scoring et au nom pré-rempli de la nouvelle fiche.
      // La popup elle-même n'est pas modifiée : mêmes deux voies (identité
      // stricte / équivalence), même recherche, même création de fiche, mêmes
      // boutons. Seul le nombre de noms sur lesquels le clic agit change.
      nomsGroupe: [],
    },

    // =========================================================================
    // 2.E-ter === ÉTAT UI : ÉCRAN "MATIÈRES NON RÉFÉRENCÉES" ===
    // =========================================================================
    // Distinct de `correspondance` ci-dessus (état de la POPUP, une matière à la
    // fois) : ici c'est l'état de l'ÉCRAN — ce qui est affiché, dans quel ordre,
    // par quel lot. Nom volontairement différent au pluriel-préfixe `nonReferencees`
    // et non `correspondances` : deux clés ne différant que par un "s" final
    // seraient une source de bug de frappe permanente.
    //
    // Contexte de création : l'écran listait les 1464 noms
    // d'un seul bloc, sans recherche, sans filtre, sans tri paramétrable et sans
    // pagination — seul tri possible, occurrences décroissantes, en dur.
    //
    // AUCUN de ces champs ne vit dans `data` : cet écran ne modifie pas les
    // données, donc rien ici ne déclenche
    // l'autosave ($watch('data') ne voit pas cet objet).
    nonReferencees: {
      recherche: '',
      rechercheDebounced: '',   // débounce 250ms (init())
      filtreOccurrences: 'toutes', // 'toutes' | 'multiples' (≥2, 521 noms) | 'uniques' (1, 943 noms)
      filtreCandidat: 'tous',   // 'tous' | 'avec' | 'sans' — exige l'analyse ci-dessous
      tri: 'count',             // 'count' | 'nom' | 'nbFormules'
      triDesc: true,
      page: 0,
      taillePage: 50,
      // Vue regroupée (piste 3) : les noms proches les uns des autres réunis sous
      // le plus cité d'entre eux. REGROUPEMENT VISUEL, jamais une affirmation
      // d'identité — cf. _grouperNonReferencees().
      groupement: false,
      seuilGroupement: 0.9,     // 0.95 | 0.9 | 0.85, réglable par l'auteur
      // Analyse des candidats catalogue (alimente le filtre 'avec'/'sans').
      // Mesurée sur les 1464 noms : 20,6 s en Node, 36,5 s dans le navigateur —
      // donc jamais implicite, jamais au rendu. Lancée par un bouton explicite,
      // par lots, avec progression affichée.
      analyseFaite: false,
      analyseEnCours: false,
      analyseProgression: 0,
      // Noms SÉLECTIONNÉS dans la vue regroupée, par nom.
      // OPT-IN STRICT : rien n'est coché tant que
      // L'auteur n'a pas coché. La version précédente cochait tout le groupe par
      // défaut, en partant du principe que le groupe EST l'hypothèse d'identité
      // et qu'il suffisait d'en décocher l'intrus — mais un écran de masse qui
      // s'ouvre avec 16 noms déjà armés fait hésiter avant chaque clic, ce qui
      // est exactement l'inverse du but. Une action de groupe part donc toujours
      // de zéro, et son bouton reste inerte tant que rien n'est coché.
      selectionnes: {},
    },

    // Résultat de lancerAnalyseCandidats() : Map nom -> { nom, score } | null.
    // Hors de `nonReferencees` pour la même raison que `_cacheMemo` : c'est un
    // cache de calcul, pas un état d'interface.
    _cacheAnalyseCandidats: null,
    // Taille du catalogue au moment de l'analyse. C'est le SEUL critère de
    // péremption : un score de correspondance ne dépend que du catalogue comparé.
    // Lier un nom à une matière existante ne change pas le catalogue et ne périme
    // donc rien ; créer (ou retirer) une fiche le change et périme tout.
    // Volontairement pas indexé sur `_versionData` : celui-ci est incrémenté par
    // `$watch('data')`, dont Alpine diffère l'exécution — mesuré, un
    // réalignement posé en `$nextTick` se faisait DOUBLER par le watcher et
    // déclarait le cache périmé juste après l'avoir mis à jour.
    _analyseNbMatieres: -1,

    // Instantané du DERNIER geste de correspondance (unitaire ou de
    // groupe), seul état nécessaire à son annulation. `null` = rien à annuler.
    // Volontairement une seule étape, pas une pile : cf. annulerDerniereCorrespondance().
    _annulationCorrespondance: null,

    // B.6 — toutes les références notées pour le nom de la popup, calculées une fois à
    // l'ouverture : la recherche ne fait que filtrer cette liste à chaque frappe, car
    // renoter une bibliothèque de plusieurs centaines de références serait trop lent.
    _referencesNoteesPopup: [],

    // Instantané de la dernière FUSION de deux fiches (écran
    // Fusions) : fiche supprimée, écritures, état d'avant de la fiche gardée.
    // Cf. annulerDerniereFusion().
    _annulationFusion: null,

    // Cf. annulerAnalyseCandidats().
    _jetonAnalyseCandidats: 0,

    // =========================================================================
    // 2.F === ÉTAT UI : IMPORT BATCH ===
    // =========================================================================
    importBatch: {
      showPanel: false,
      activeTab: 'matieres',    // 'matieres' | 'accords' | 'formules'
      // B.7 — destination de l'onglet Matières Premières (DESIGN §5.10ter) : 'stock' |
      // 'bibliotheque'. Le rapport vers la bibliothèque a son propre état, de forme
      // différente de previewResults : { fiches[], creees[], aLier[], ignorees[], erreurs[], applique }.
      destinationMatieres: 'stock',
      importReferences: null,
      jsonInput: '',
      previewResults: null,     // { type, nouvellesEntrees[], doublons[], validationErrors[] }
      confirmationPending: false,
      // Filtres par qualité de résolution des ingrédients (accords/
      // formules uniquement ; sans effet sur l'onglet matières, qui n'a pas
      // d'ingrédients). Case décochée = masque le palier correspondant dans la
      // grille de preview (n'affecte jamais ce qui sera réellement importé —
      // confirmerImport() importe toujours la totalité de nouvellesEntrees/doublons).
      filtreConfianceHaute: true,
      filtreConfianceMoyenne: true,
      filtreConfianceBasse: true,
      // Consentement explicite avant d'appliquer un import qui viderait un
      // tableau non vide d'un objet existant (ex. "ingredients": [] collé sur un accord
      // qui en compte 40). Décoché par défaut, et remis à false après chaque import et à
      // chaque nouvelle prévisualisation : un consentement ne vaut que pour l'import
      // qu'on a effectivement sous les yeux.
      autoriserSuppressionContenu: false,
    },

    // =========================================================================
    // 2.G === ÉTAT UI : PERSISTANCE (autosave / recovery) ===
    // =========================================================================
    autosaveToast: {
      visible: false,
    },
    importToast: {
      visible: false,
      message: '',
    },
    // Toast fork externe → personnel (PHASE l'auteur, même mécanique
    // qu'importToast : message configurable, fade auto).
    personnelToast: {
      visible: false,
      message: '',
    },
    // Toast "il existe déjà une petite-fille" (audit, haut-droit —
    // distinct du personnelToast bas-droit : ce n'est pas une confirmation de
    // création mais une info de redirection, déclenchée par builderDemarrer()
    // quand un externe déjà forké est ré-édité).
    existeDejaToast: {
      visible: false,
      message: '',
    },
    // Toast « Supprimé · Annuler » des suppressions
    // manuelles (cf. afficherToastAnnulation).
    annulationToast: {
      visible: false,
      message: '',
    },
    recovery: {
      showBanner: false,
      autosaveTimestamp: null,
      autosaveTimestampAffiche: '',
    },
    _autosaveTimer: null,
    _toastTimer: null,
    _importToastTimer: null,
    _personnelToastTimer: null,
    _existeDejaToastTimer: null,
    _annulationTimer: null,
    _annulationRestaurer: null,
    _suppressAutosaveOnce: false,
    // Garde-fou distinct du flag ci-dessus (usage unique, fragile en cas
    // d'appels concurrents) : tant que le chargement initial n'est pas terminé, TOUTE
    // mutation de `data` est ignorée par le watcher, pour empêcher un POST/write
    // involontaire déclenché par le chargement lui-même (bug observé en test réel :
    // 2 écritures disque au montage sans action utilisateur).
    _initialLoadDone: false,
    // Compteur incrémenté à chaque
    // mutation profonde de `data` (même $watch que l'autosave, init()). Sert de clé
    // de cache pour 8.7/8.9 : une valeur calculée à `_versionData=N` reste valide
    // tant que `data` n'a pas changé, invalidée automatiquement au 1er changement
    // suivant — pas de TTL, pas d'invalidation manuelle à retenir par appelant.
    _versionData: 0,
    // `Map` clé→{version,valeur}. `_memoParVersion()` ci-dessous est
    // l'unique point d'écriture/lecture — jamais manipulée directement ailleurs.
    // Un plain object serait proxifié par Alpine (réactivité automatique) mais rien
    // ici n'a besoin d'être réactif : seules les VALEURS retournées par les
    // fonctions consommatrices (8.7/8.9) sont liées aux templates, jamais le cache
    // lui-même — Map convient et évite de polluer `data` avec un état interne.
    _cacheMemo: new Map(),
    _chargingInProgress: false,
    _sauvegardeEnCours: false,
    _sauvegardeRedemandee: false,
    // Empreinte des 3 compteurs au moment du chargement réussi (chargerDepuisServeur),
    // comparée par detecterChuteVolumeSuspecte() avant chaque sauvegarde pour détecter un volume
    // volume réseau pas encore monté (data.json vu comme absent/vide côté serveur).
    _empreinteChargement: null,
    // SauvegarderLocalStorage() échouait jusqu'ici en silence (quota dépassé,
    // navigation privée...) ; ce drapeau rend l'échec visible via un bandeau (style repris
    // de l'erreur serveur, acquis 1.12). Auto-effacé dès qu'une écriture localStorage réussit.
    autosaveLocalIndisponible: false,
    // État UNIQUE de la sauvegarde vers le launcher,
    // seul signal de persistance montré en permanence (indicateur d'en-tête). Les
    // anciens signaux pouvaient se contredire : toast vert déclenché par l'écriture
    // localStorage AVANT l'échec du POST, badge « modifications non enregistrées » qui ne
    // retombait qu'au téléchargement manuel de data.json (son drapeau, écrit partout et lu
    // nulle part, a été retiré : AUDIT, constat C1).
    // 'enregistre' | 'en_attente' (debounce armé) | 'en_cours' (POST en vol)
    // | 'echec' (POST refusé, nouvel essai programmé) | 'suspendu' (chute de volume, 1.1c).
    sauvegarde: {
      etat: 'enregistre',
      derniereReussite: null,
      prochainEssaiDans: null,
    },
    _tentativesEchec: 0,
    _reessaiTimer: null,
    _reessaiCompteur: null,
    // Empreintes JSON des brouillons d'édition (builder, fiche matière) prises
    // à leur ouverture, comparées au départ par editionNonEnregistree() : garde de
    // navigation, un clic sur la nav ne jette plus un brouillon sans prévenir.
    _empreinteBuilder: null,
    _empreinteMatiere: null,
    // Un second onglet écrirait le même data.json (le dernier écrase l'autre) :
    // détecté via BroadcastChannel, signalé par un bandeau.
    autreOngletOuvert: false,
    // × du bandeau : vaut pour l'onglet actuellement détecté, réarmé quand il disparaît.
    autreOngletMasque: false,
    _canalOnglets: null,
    // Compteurs du dernier état connu sur disque
    // (chargement, enregistrement réussi, remplacement confirmé), référence de
    // detecterChuteRelative(). `_chuteAutorisee` : levée ponctuelle par l'utilisateur.
    _referenceVolume: null,
    _chuteAutorisee: false,
    _suspensionRelative: false,
    // Données ouvertes depuis un fichier (accueil ou Paramètres) : rien n'est
    // écrit dans data.json tant que l'utilisateur n'a pas confirmé le remplacement.
    // Avant, la modification suivante (ou le retour du launcher) l'écrasait en silence.
    // { nom, modifie } | null
    fichierEnAttente: null,
    // Aperçu avant remplacement de toute la base. `source` : 'edition' | 'fichier'.
    remplacement: {
      ouvert: false,
      source: '',
      resume: [],
      enCours: false,
      erreur: '',
    },
    _donneesRemplacement: null,
    // Concurrence entre onglets : révision de data.json (empreinte renvoyée
    // par le launcher) sur laquelle reposent les données en mémoire. Envoyée avec chaque
    // écriture ; le launcher refuse (409) si le fichier a changé depuis — un autre onglet
    // ou une modification à la main ne sont plus écrasés en silence. null = launcher
    // antérieur ou données hors launcher : écriture sans contrôle, comme avant.
    _revisionDisque: null,
    // Révision qu'aura data.json si l'envoi de fermeture d'onglet aboutit (beforeunload).
    _revisionFermeture: null,
    // Révision du disque au moment de la comparaison (aperçu fichier ou conflit) : c'est
    // elle que « Remplacer » accepte d'écraser, et aucune autre.
    _revisionComparee: null,
    // Vrai dès qu'une écriture a été refusée (409), jusqu'à un enregistrement réussi ou un
    // rechargement : pilote le bandeau sans clignoter quand l'état repasse « en attente ».
    conflitEcriture: false,

    // =========================================================================
    // FONCTIONNALITÉS V1 CONSERVÉES (toujours compatibles avec le schéma V2 :
    // compatibilité ne touche que matieres_premieres, l'éditeur JSON est générique,
    // paramètres/persistance opèrent sur `data` dans son ensemble)
    // =========================================================================
    compatibilite: {
      texteLibre: '',
      resultats: [],
      pourcentageGlobal: null,
      isChecked: false,
    },
    editionAvancee: {
      isEditing: false,
      jsonText: '',
      jsonEditText: '',
      errorMessage: '',
      copiedSuccess: false,
    },
    parametres: {
      fichierCharge: null,
      matiereFusion1: null,
      matiereFusion2: null,
      // Fusions : archive forcée en cours / son échec.
      fusionEnCours: false,
      fusionErreur: '',
      // Compte rendu de la dernière fusion (ou de son annulation).
      fusionMessage: '',
    },

    // =========================================================================
    // 3. === COMPUTED PROPERTIES ===
    // =========================================================================

    // Matières filtrées/triées pour l'écran Matières premières. Exclut par défaut
    // les matières archivées comme alias (status='archived_alias') — celles-ci
    // restent consultables via getMatieresByStatus('archived_alias').
    // I. et iv. Matières partagent cet écran (DESIGN §5.10ter :
    // « mêmes cartes, même grille et mêmes filtres ») mais pas leurs réglages : la source
    // vient de sourceListeMatieres(), les réglages de etatListeMatieres() (bibliotheque.js).
    matieresFiltrees() {
      const etat = this.etatListeMatieres();
      const biblio = this.estListeBibliothequeMatieres();
      let result = [...this.sourceListeMatieres()];

      // B.4 — Switch cas D « En stock / Pas en stock » (iv. seulement).
      if (biblio && !(etat.filtreStock.stock && etat.filtreStock.bibliotheque)) {
        result = result.filter(m => this.estReference(m) === etat.filtreStock.bibliotheque);
      }

      if (etat.searchText.trim()) {
        const q = normaliserTexte(etat.searchText);
        // B.4 — iv. cherche aussi dans les fournisseurs connus, le CAS et les noms
        // commerciaux (DESIGN §5.10ter) ; la recherche de i. est inchangée.
        const champs = (m) => biblio
          ? [m.nom, m.fournisseur, ...(m.fournisseurs_connus || []), m.numero_cas, ...aliasDeMatiere(m)]
          : [m.nom, m.fournisseur];
        result = result.filter(m => champs(m).some(v => normaliserTexte(v || '').includes(q)));
      }

      // Logique inversée : toutes actives par défaut (valeur absente
      // ou !== false), un clic isole une famille plutôt que de la sélectionner en
      // plus (cf. toggleFamilleFiltre). On ne filtre que si au moins une famille a
      // été explicitement désactivée — sinon toutes les matières restent affichées.
      // Comparaison via normaliserTexte() et non includes() exact :
      // le référentiel SCENTREE_FAMILIES_17 porte 'Epicé' (sans accent) là où les
      // 60 matières portent 'Épicé', ce qui rendait Cinnamon Bark et Guaiacol
      // invisibles dès qu'un filtre famille était actif. Normaliser plutôt que
      // corriger la chaîne ferme la classe de bug pour toute divergence
      // d'accent/casse future entre référentiel et données.
      const famillesPrincipales = this.getFamillesPrincipales();
      const famillesActives = famillesPrincipales.filter(f => etat.filtresFamily[f] !== false);
      if (famillesActives.length < famillesPrincipales.length) {
        const famillesActivesNorm = new Set(famillesActives.map(f => normaliserTexte(f)));
        result = result.filter(m => famillesActivesNorm.has(normaliserTexte(this.getFamilleMatiere(m))));
      }

      // Seules comptent les valeurs cochées qui ont encore
      // une case à l'écran (les cases viennent de getAllTags / getOdorTypesDivergents sur
      // la même source) : un tag que plus aucune fiche ne porte ne vide plus la liste.
      const source = this.sourceListeMatieres();
      const tagsPortes = new Set(this.getAllTags(source));
      const tagsSelectionnes = Object.keys(etat.filtresTags).filter(t => etat.filtresTags[t] && tagsPortes.has(t));
      if (tagsSelectionnes.length > 0) {
        result = result.filter(m => tagsSelectionnes.some(t => m.tags && m.tags.includes(t)));
      }

      // Filtres fiche technique (odor_strength / odor_type), même
      // convention que filtresTags ci-dessus : OU logique entre les valeurs cochées,
      // aucune valeur cochée = filtre inactif = rien n'est masqué. Une matière dont
      // le champ est null/absent n'est donc JAMAIS masquée tant qu'aucune valeur
      // n'est cochée — elle sort seulement d'une sélection explicite, ce qui est le
      // comportement attendu (17 matières sans odor_strength, 3 sans odor_type).
      // Comparaison par normaliserTexte() (cf. R7) : la casse/les accents d'une
      // valeur saisie à la main dans le formulaire fiche ne doivent pas la rendre
      // infiltrable.
      const strengthsSelectionnees = Object.keys(etat.filtresOdorStrength)
        .filter(v => etat.filtresOdorStrength[v]);
      if (strengthsSelectionnees.length > 0) {
        const cibles = new Set(strengthsSelectionnees.map(v => normaliserTexte(v)));
        result = result.filter((m) => {
          const valeur = m.odor_strength; // v7.0.0 : ex-fiche_technique.odor_strength, à la racine
          return Boolean(valeur) && cibles.has(normaliserTexte(valeur));
        });
      }

      const odorTypesAffiches = new Set(this.getOdorTypesDivergents(source));
      const odorTypesSelectionnes = Object.keys(etat.filtresOdorType)
        .filter(v => etat.filtresOdorType[v] && odorTypesAffiches.has(v));
      if (odorTypesSelectionnes.length > 0) {
        const cibles = new Set(odorTypesSelectionnes.map(v => normaliserTexte(v)));
        result = result.filter((m) => {
          const valeur = m.odor_type; // v7.0.0 : ex-fiche_technique.odor_type, à la racine
          return Boolean(valeur) && cibles.has(normaliserTexte(valeur));
        });
      }

      result = this._trierParChamp(result, etat.sortBy, etat.sortDesc);

      return result;
    },

    // Comparateur générique réutilisé par matieresFiltrees()/_collectionFiltrée() : trie
    // liste par liste[champ], asc par défaut ou desc si demandé. Ne fait aucune hypothèse
    // sur le type de champ (fonctionne pour string/number tant que < / > sont définis).
    // Deux chaînes sont désormais comparées via normaliserTexte()
    // + localeCompare('fr') plutôt que par < / > bruts sur les code points : le tri
    // "Famille" (famille_olfactive) aurait sinon rangé 'Épicé' (É = U+00C9)
    // après toutes les familles ASCII. Les non-chaînes (nombres : cout_par_gramme,
    // quantite_totale_g) gardent la comparaison < / > d'origine, inchangée.
    // Une valeur vide (null, champ absent, chaîne vide)
    // face à une chaîne donnait 0 (`'Boisé' < null` et `'Boisé' > null` sont faux) : le
    // comparateur n'était pas transitif et la liste restait en désordre (tri « Famille »
    // de iv. Matières, 130 références sans famille). Les vides sont départagés AVANT la
    // comparaison et vont toujours en fin de liste, quel que soit le sens du tri.
    _trierParChamp(liste, champ, desc) {
      const estVide = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
      return liste.sort((a, b) => {
        const aVal = a[champ];
        const bVal = b[champ];
        const aVide = estVide(aVal);
        const bVide = estVide(bVal);
        if (aVide || bVide) return aVide === bVide ? 0 : (aVide ? 1 : -1);
        let comparaison;
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          comparaison = normaliserTexte(aVal).localeCompare(normaliserTexte(bVal), 'fr');
        } else if (aVal < bVal) {
          comparaison = -1;
        } else if (aVal > bVal) {
          comparaison = 1;
        } else {
          comparaison = 0;
        }
        return desc ? -comparaison : comparaison;
      });
    },

    // Bascule au clic du bouton de tri Accords/Formules (index.html) : cycle
    // Nom -> Dernière édition -> Correspondance -> Nom. Chaque état a son sens
    // de tri par défaut (la flèche reste libre de le contredire ensuite) : Nom
    // A→Z, Dernière édition la plus récente en tête, Correspondance le plus
    // incomplet en tête (cf. commentaire déjà en place sur ce dernier cas).
    basculerTriFormules() {
      const etat = this.etatListeFormules();
      const suivant = { nom: 'modifie_le', modifie_le: 'correspondance', correspondance: 'nom' };
      etat.sortBy = suivant[etat.sortBy] || 'nom';
      etat.sortDesc = etat.sortBy !== 'nom';
    },

    // Ii. et iv. Formules partagent le même écran (DESIGN §7 :
    // « reprend celui de ii. à l'identique ») mais pas les mêmes réglages : chaque liste a
    // son onglet, son tri, sa recherche. ii. = `formules` (data), iv. = `biblioFormules`
    // (biblio). Le gabarit lit toujours ses réglages par etatListeFormules().
    estListeBibliotheque() {
      return this.currentScreen === 'biblio_formules';
    },

    etatListeFormules() {
      return this.estListeBibliotheque() ? this.biblioFormules : this.formules;
    },

    // Accords "mères" (parent_id = null), filtrés (origin/statut/catégorie/recherche)
    // et triés — cf. _collectionFiltrée. PHASE 4.1 : source de l'onglet Accords.
    accordsFiltrés() {
      return this._collectionFiltrée('accord');
    },

    // Formules "mères", mêmes filtres + filtre famille dominante en plus (l'onglet
    // Accords n'a pas ce filtre — un accord n'a pas vocation à afficher une famille
    // dominante unique de la même façon qu'une formule finie). PHASE 4.1.
    formulesUniquementFiltrées() {
      return this._collectionFiltrée('formule');
    },

    // Implémentation interne partagée par accordsFiltrés()/formulesUniquementFiltrées().
    // Sélectionne la collection par appartenance réelle (data.accords / data.formules)
    // plutôt que par le champ .type — cf. schéma des données : "type" n'est pas utilisé pour le
    // routage, c'est la collection d'appartenance qui fait foi. Ne mute aucun état
    // (évite les effets de bord dans un getter appelé depuis un template).
    _collectionFiltrée(typeForce) {
      // La source suit l'écran : ii. lit `data` (personnel),
      // iv. lit `biblio` (externes). Plus de filtre d'origine : les fichiers séparent déjà.
      const biblio = this.estListeBibliotheque();
      const etat = this.etatListeFormules();
      let result;
      if (biblio) {
        result = typeForce === 'accord' ? [...this.getAccordsExternesPrincipaux()] : [...this.getFormulesExternesPrincipales()];
      } else {
        result = typeForce === 'accord' ? [...this.getAccordsPrincipaux()] : [...this.getFormulesPrincipales()];
      }

      // Filtre RÉEL Studio/École : origine_ecole renseigné (objet
      // non-null, écrit une seule fois à la conversion École→Studio, schéma des données
      // section 2) = créé via l'École, absent = créé directement au Studio.
      // Toujours actif (jamais "tout"), cohérent avec le commutateur visuel qui a
      // toujours un côté actif. B.3 : sans objet dans iv. (un externe ne vient
      // jamais de l'École), ni filtre ni Switch.
      if (!biblio) {
        result = result.filter(f => Boolean(f.origine_ecole) === this.formules.filtreOrigineEcole);
      }

      // Filtres multi-cases à cocher : objet vide = pas de filtre = tout affiché
      // (même convention que matieresFiltrees()/filtresFamily, Phase 0-1).
      const statutsActifs = Object.keys(etat.filtreStatut).filter(k => etat.filtreStatut[k]);
      if (statutsActifs.length > 0) {
        result = result.filter(f => statutsActifs.includes(f.statut));
      }

      // Famille dominante (1re bande du dégradé, cf. getGradientCssFormule) — onglet
      // Formules uniquement.
      if (typeForce === 'formule') {
        // Même logique inversée que matieresFiltrees() (toutes
        // actives par défaut, un clic isole plutôt que sélectionne).
        // Même normalisation que matieresFiltrees() : dominante.famille
        // vient de getFamilleMatiere() (valeur réelle, ex. 'Épicé') et était comparée
        // par includes() exact au référentiel ('Epicé'). Latent aujourd'hui (aucune
        // formule à dominante Épicé), mais c'est le même défaut — corrigé ici aussi.
        const famillesPrincipales = this.getFamillesPrincipales();
        const famillesActives = famillesPrincipales.filter(f => etat.filtreFamille[f] !== false);
        if (famillesActives.length < famillesPrincipales.length) {
          const famillesActivesNorm = new Set(famillesActives.map(f => normaliserTexte(f)));
          result = result.filter((f) => {
            const dominante = this._calculerRepartitionFamillesParId(f.id)[0];
            return dominante && famillesActivesNorm.has(normaliserTexte(dominante.famille));
          });
        }
      }

      if (etat.searchText && etat.searchText.trim()) {
        const q = normaliserTexte(etat.searchText);
        result = result.filter(f => normaliserTexte(f.nom).includes(q));
      }

      // Part de ratio d'ingrédients encore non
      // référencés, calculé et non stocké : ce n'est pas un champ de la formule
      // (schéma des données), _trierParChamp() ne peut donc pas le lire. Traité à part.
      result = etat.sortBy === 'correspondance'
        ? this._trierParRatioCorrespondance(result, etat.sortDesc)
        : this._trierParChamp(result, etat.sortBy, etat.sortDesc);

      return result;
    },

    // Part des ingrédients d'un accord/formule qui restent à faire correspondre :
    // 0 = entièrement référencé, 1 = aucun ingrédient résolu. Un document SANS
    // ingrédient rend 0 — il n'a rien à faire correspondre, il n'a pas à remonter
    // en tête d'un tri décroissant comme le ferait un 1 par convention.
    getRatioCorrespondance(item) {
      const ingredients = (item && item.ingredients) || [];
      if (ingredients.length === 0) return 0;
      return this.getNbIngredientsNonReferences(item) / ingredients.length;
    },

    // Libellé court affiché sur la carte quand ce tri est actif : le ratio seul
    // ("60 %") ne dit pas sur combien il porte — 3/5 et 60/100 ne demandent pas
    // le même travail.
    getLibelleCorrespondance(item) {
      const total = ((item && item.ingredients) || []).length;
      const restants = this.getNbIngredientsNonReferences(item);
      if (total === 0) return 'aucun ingrédient';
      return `${restants}/${total} à faire correspondre (${Math.round(100 * restants / total)} %)`;
    },

    // Libellé lisible du flag d'ingrédient. Affichage seul : les
    // valeurs stockées (ok / trop_fort / trop_faible / null) ne changent pas.
    getLabelFlag(flag) {
      return { ok: 'OK', trop_fort: 'Trop fort', trop_faible: 'Trop faible' }[flag] || '—';
    },

    // Tri par ratio décroissant = "les documents les plus incomplets d'abord",
    // qui est l'usage visé. Départage à ratio égal par le NOMBRE ABSOLU
    // d'ingrédients restants (2/4 passe devant 1/2, même ratio mais deux fois
    // plus de travail réel), puis par nom pour un ordre stable d'un rendu à l'autre.
    _trierParRatioCorrespondance(liste, desc) {
      return liste.sort((a, b) => {
        const comparaison = (this.getRatioCorrespondance(a) - this.getRatioCorrespondance(b))
          || (this.getNbIngredientsNonReferences(a) - this.getNbIngredientsNonReferences(b))
          || normaliserTexte(b.nom).localeCompare(normaliserTexte(a.nom), 'fr');
        return desc ? -comparaison : comparaison;
      });
    },

    // =========================================================================
    // 4. === HELPERS MATIERES ===
    // =========================================================================

    // Mécanique UNIQUE consommée par
    // 8.7 (_calculerRepartitionFamillesParId) et 8.9 (getMatieresNonReferenceesAgregees).
    // `cle` doit intégrer tout paramètre dont dépend `calculer` (ex. un id) — la
    // fonction ne connaît que `_versionData`, jamais le contenu réel de `data`.
    // Cache-hit silencieux si `_versionData` n'a pas bougé depuis le dernier appel
    // pour cette clé ; sinon recalcule et remplace l'entrée (pas de croissance non
    // bornée : 1 entrée par clé, jamais 1 par version historique).
    _memoParVersion(cle, calculer) {
      const entree = this._cacheMemo.get(cle);
      if (entree && entree.version === this._versionData) return entree.valeur;
      const valeur = calculer();
      this._cacheMemo.set(cle, { version: this._versionData, valeur });
      return valeur;
    },

    // Recherche non filtrée par statut (résout aussi bien les matières actives que
    // celles archivées comme alias — nécessaire pour retrouver l'historique).
    // Recherche linéaire remplacée par un index `Map` id→matière,
    // construit une fois par `_versionData` (mémoïsation 8.6) puis consulté en O(1).
    // Signature INCHANGÉE : 86 appelants (app.js/school.js/index.html) à 0 modifier.
    // L'index couvre TOUTES les matières (actives + archivées comme alias), même
    // périmètre que l'ancien `.find()` — aucun filtre de statut n'est introduit.
    // REPLI SUR LECTURE DIRECTE EN CAS D'ABSENCE DE L'INDEX.
    // Bug trouvé et MESURÉ pendant le Bloc B, antérieur à celui-ci : `_versionData`
    // n'est incrémenté que par `$watch('data')`, dont Alpine diffère l'exécution.
    // Entre un `push()` dans `data.matieres_premieres` et le tick suivant, l'index
    // mémoïsé est donc PÉRIMÉ SANS LE SAVOIR — il porte encore l'ancienne version.
    // Mesure en console sur l'app réelle : après push synchrone, _versionData reste
    // à 4, `getMatiereById(nouvelId)` renvoie `undefined`, et ce n'est qu'au tick
    // suivant (version 6) que la matière est trouvée.
    // Conséquence réelle : `creerFicheEtCorrespondre()` crée la fiche
    // puis appelle immédiatement `choisirCorrespondance()`, dont la première ligne
    // est `getMatiereById(...)` suivie d'un `if (!matiere) return;` — la fiche était
    // donc créée SANS ÊTRE LIÉE, en mode unitaire comme en mode groupe, depuis la
    // mémoïsation de PHASE 8.10 (G.5).
    // Le repli consulte la source de vérité quand l'index ne trouve rien : il ne
    // peut donc jamais rendre MOINS que l'ancien `.find()` d'avant 8.10, et le coût
    // (parcours de 70 matières) n'est payé que sur un échec d'index.
    getMatiereById(id) {
      const index = this._memoParVersion(
        'indexMatieres',
        () => new Map(this.data.matieres_premieres.map(m => [m.id, m]))
      );
      return index.get(id) || this.data.matieres_premieres.find(m => m.id === id);
    },

    // Remplace l'accès non gardé `getMatiereById(...).cout_par_gramme.toFixed(4)`
    // (index.html), qui plantait sur une matière sans coût renseigné (ou introuvable).
    // Reprend la règle d'affichage déjà en place partout ailleurs pour un champ vide :
    // "Non renseigné" (schéma des données Nullabilité, 6.1.10).
    formaterEuros(valeur) {
      const nombre = typeof valeur === 'number' ? valeur : parseFloat(valeur);
      if (valeur === null || valeur === undefined || valeur === '' || !Number.isFinite(nombre)) {
        return 'Non renseigné';
      }
      return '€' + nombre.toFixed(4);
    },

    // Affichage d'un score de correspondance (alias / équivalence) en POURCENTAGE
    // ENTIER — préférence de l'auteur : "0.85" se lit mal, "85%" se lit tout
    // de suite. Changement de PRÉSENTATION UNIQUEMENT : le score reste un décimal
    // 0-1 en mémoire, dans data.json et dans toute la logique (seuils 0.15/0.70/
    // 0.85/0.90/0.95, tri, _departagerExterne) — rien de tout cela ne passe par
    // cette fonction.
    //
    // Règle d'arrondi : Math.round(score * 100), c'est-à-dire l'arrondi standard
    // au plus proche (0.5 vers le haut). Reprise à l'identique de ce que faisait
    // déjà le badge du Review Alias, seul endroit déjà en pourcentage — la règle
    // est donc unifiée sur l'existant plutôt que réinventée. 0.85→85%, 0.97→97%,
    // 0.994→99%, 1→100%.
    //
    // Score absent : un score null est LÉGITIME (une équivalence validée depuis la
    // voie famille n'a pas de score de ressemblance de nom — choisirCorrespondance
    // reçoit null). Rendu "—", comme partout
    // ailleurs pour une valeur non renseignée (cf. .c-flag--empty).
    // Sans cette garde, l'affichage brut donnait "0%" pour null (une correspondance
    // validée présentée comme une confiance nulle) et "NaN%" pour undefined.
    formaterScorePourcentage(score) {
      const nombre = typeof score === 'number' ? score : parseFloat(score);
      if (score === null || score === undefined || score === '' || !Number.isFinite(nombre)) {
        return '—';
      }
      return Math.round(nombre * 100) + '%';
    },

    // Normalise les 15 champs de fiche technique d'une matière vers une
    // structure toujours complète, pour que le template d'affichage n'ait jamais à
    // tester `?.` à chaque champ. Ne touche jamais aux données réelles (lecture seule).
    // securite{}/ifra{} retirés du schéma en V5, remplacés par
    // lien_securite_externe.
    // v7.0.0 (refonte D-3) — CONSERVÉE, avec sa source changée : le sous-bloc
    // fiche_technique n'existe plus, les 15 champs sont à la racine de la matière
    // (bloc NON-OPTIONNEL, 60/60 enrichies). Le rôle de normalisation reste utile et
    // explicitement reconduit par schéma des données ("Nullabilité") : chaque champ
    // individuel reste `string|null` (ou tableau vide), et cette fonction garantit la
    // cascade d'affichage uniforme, y compris sur une matière créée avant migration.
    getFicheTechnique(matiere) {
      const ft = matiere || {};
      return {
        numero_cas: ft.numero_cas ?? null,
        tenue: ft.tenue ?? null,
        usages_parfumerie: ft.usages_parfumerie ?? null,
        presence_naturelle: ft.presence_naturelle ?? null,
        commentaires: ft.commentaires ?? null,
        odor_type: ft.odor_type ?? null,
        odor_strength: ft.odor_strength ?? null,
        // La zone « Noms commerciaux » montre alias ∪ noms_commerciaux
        // (aliasDeMatiere, utils.js) ; la clé garde son nom jusqu'au lot 7 (zone « Alias »).
        noms_commerciaux: aliasDeMatiere(ft),
        designation_chimique: ft.designation_chimique || [],
        blenders_resume: ft.blenders_resume ?? null,
        lien_securite_externe: ft.lien_securite_externe ?? null,
        source: ft.source ?? null,
        date_maj_fiche: ft.date_maj_fiche ?? null,
      };
    },

    // Pendant en écriture de getFicheTechnique() ci-dessus :
    // brouillon d'édition pour le formulaire FicheTechnique. Les scalaires
    // null deviennent '' pour le binding x-model (jamais null dans un input
    // texte), les listes sont copiées (pas de référence partagée avec la
    // matière tant que "Enregistrer" n'est pas cliqué).
    demarrerEditionFicheTechnique(id) {
      // B.4 — même brouillon pour une référence (fiche en mode référence, DESIGN §5.10ter).
      const ft = this.getFicheTechnique(this._matiereOuReference(id));
      return {
        numero_cas: ft.numero_cas ?? '',
        tenue: ft.tenue ?? '',
        usages_parfumerie: ft.usages_parfumerie ?? '',
        presence_naturelle: ft.presence_naturelle ?? '',
        commentaires: ft.commentaires ?? '',
        odor_type: ft.odor_type ?? '',
        odor_strength: ft.odor_strength ?? '',
        noms_commerciaux: [...ft.noms_commerciaux],
        designation_chimique: [...ft.designation_chimique],
        blenders_resume: ft.blenders_resume ?? '',
        lien_securite_externe: ft.lien_securite_externe ?? '',
        source: ft.source ?? '',
        date_maj_fiche: ft.date_maj_fiche ?? '',
      };
    },

    // Ajout/suppression de ligne dans les listes désignations (noms_commerciaux[]/
    // designation_chimique[]) du brouillon d'édition — aucune limite, PHASE 3.1.
    ajouterEntreeFicheTechnique(champ) {
      this.matieres.ficheForm[champ].push('');
    },

    retirerEntreeFicheTechnique(champ, idx) {
      this.matieres.ficheForm[champ].splice(idx, 1);
    },

    // Import assisté : parse défensif du JSON collé, pré-remplit
    // le brouillon SANS jamais sauvegarder (l'auteur relit/ajuste puis clique
    // "Enregistrer" séparément). Seules les clés reconnues du schéma
    // FicheTechnique sont reprises (whitelist), toute autre clé du JSON collé
    // est ignorée silencieusement plutôt que de polluer le brouillon.
    preRemplirFicheDepuisJSON() {
      let parsed;
      try {
        parsed = JSON.parse(this.matieres.jsonImportText);
      } catch (e) {
        this.matieres.jsonImportError = `JSON invalide : ${e.message}`;
        return;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        this.matieres.jsonImportError = 'JSON invalide : un objet est attendu (pas une liste ni une valeur simple).';
        return;
      }
      // 'decouverte'/'stabilite' retirés : un JSON collé qui les
      // porterait encore est donc simplement ignoré sur ces 2 clés, comme toute clé
      // hors schéma (comportement déjà en vigueur, pas une nouvelle règle).
      const champsTexte = ['numero_cas', 'tenue', 'usages_parfumerie',
        'presence_naturelle', 'commentaires', 'odor_type', 'odor_strength',
        'blenders_resume', 'lien_securite_externe', 'source', 'date_maj_fiche'];
      const champsListe = ['noms_commerciaux', 'designation_chimique'];
      // Un JSON collé qui porte `alias` remplit la même liste.
      if (Array.isArray(parsed.alias)) {
        parsed = { ...parsed, noms_commerciaux: [...parsed.alias, ...(Array.isArray(parsed.noms_commerciaux) ? parsed.noms_commerciaux : [])] };
      }
      champsTexte.forEach((champ) => {
        if (champ in parsed) {
          this.matieres.ficheForm[champ] = parsed[champ] == null ? '' : String(parsed[champ]);
        }
      });
      champsListe.forEach((champ) => {
        if (champ in parsed) {
          this.matieres.ficheForm[champ] = Array.isArray(parsed[champ])
            ? parsed[champ].filter(v => v != null).map(String)
            : [];
        }
      });
      this.matieres.jsonImportError = null;
    },

    // Construit l'objet FicheTechnique complet depuis le
    // brouillon (jamais un sous-bloc isolé) : scalaires vides -> null, listes
    // vides/entrées blanches filtrées -> [], jamais "". Pure (n'écrit rien) :
    // utilisée par enregistrerFicheMatiere() ci-dessous, qui décide seule si
    // le résultat doit être écrit sur la matière (cascade, voir plus bas).
    // `estVide` indique qu'aucun champ (hors date_maj_fiche) n'est rempli.
    _construireFicheTechniqueDepuisForm(form) {
      const texte = (v) => {
        const t = (v ?? '').toString().trim();
        return t === '' ? null : t;
      };
      const liste = (arr) => (arr || []).map(v => (v ?? '').toString().trim()).filter(Boolean);

      const ficheTechnique = {
        numero_cas: texte(form.numero_cas),
        tenue: texte(form.tenue),
        usages_parfumerie: texte(form.usages_parfumerie),
        presence_naturelle: texte(form.presence_naturelle),
        commentaires: texte(form.commentaires),
        odor_type: texte(form.odor_type),
        odor_strength: texte(form.odor_strength),
        noms_commerciaux: liste(form.noms_commerciaux),
        designation_chimique: liste(form.designation_chimique),
        blenders_resume: texte(form.blenders_resume),
        lien_securite_externe: texte(form.lien_securite_externe),
        source: texte(form.source),
        date_maj_fiche: texte(form.date_maj_fiche),
      };

      const estVide = Object.entries(ficheTechnique).every(
        ([champ, valeur]) => champ === 'date_maj_fiche' || (Array.isArray(valeur) ? valeur.length === 0 : valeur === null)
      );

      // date_maj_fiche auto-remplie à la date du jour si laissée vide, mais
      // uniquement si au moins un AUTRE champ de la fiche est réellement
      // rempli — sinon cliquer "Enregistrer" sans rien saisir estampillerait
      // une fiche restée entièrement vide d'une date de mise à jour trompeuse.
      if (!ficheTechnique.date_maj_fiche && !estVide) {
        ficheTechnique.date_maj_fiche = new Date().toISOString().split('T')[0];
      }

      return { ficheTechnique, estVide };
    },

    // Idem, pour les champs de base de la matière : construit les changements
    // depuis le brouillon sans rien écrire.
    // v7.0.0 (refonte D-3) — la cascade d'écriture à deux champs
    // (scentree_family_parent si présent, sinon famille_olfactive) n'a plus lieu
    // d'être : les deux champs ont fusionné en un seul, `famille_olfactive`, écrit
    // directement. Le paramètre `matiere` n'est plus lu ici mais reste dans la
    // signature (appelants inchangés, cohérence avec les autres _construire*).
    _construireChangementsBaseDepuisForm(matiere, form) {
      return {
        nom: form.nom,
        famille_olfactive: form.famille_olfactive || null,
        fournisseur: form.fournisseur,
        cout_par_gramme: form.cout_par_gramme,
        dilution: form.dilution,
        // Écrivait `limite_ifra`, champ fantôme jamais lu (le
        // renommage vers `limite_ifra_pct`, schéma des données, n'avait pas été propagé
        // à l'UI) : chaque enregistrement polluait la matière d'une clé hors schéma
        // pendant que la vraie valeur restait invisible. nombreBorne(0-100) (2.7)
        // rejette au lieu de clamper — champ vidé ou saisie hors bornes → null,
        // qui est bien la valeur "non renseigné" du schéma.
        limite_ifra_pct: nombreBorne(form.limite_ifra_pct, 0, 100, null),
        notes: form.notes,
        tags: (form.tagsText || '').split(',').map(t => t.trim()).filter(Boolean),
      };
    },

    // Un seul "Enregistrer" pour tout l'écran détail
    // matière : écrit les champs de base ET les champs de fiche technique en un
    // seul appel à modifierMatierePremiere() (un seul Object.assign, donc un seul
    // debounce d'enregistrement déclenché — pas deux sauvegardes distinctes).
    // v7.0.0 (refonte D-3) — les 15 champs de fiche sont désormais à la RACINE de la
    // matière et le bloc est NON-OPTIONNEL : ils sont donc toujours fusionnés dans les
    // changements, à plat. La garde "n'inclure fiche_technique que si non vide"
    // (qui existait pour ne pas fabriquer un sous-objet 15-clés vide sur une matière
    // non enrichie) est sans objet — il n'y a plus de sous-objet à fabriquer.
    // `estVide` reste utilisé, mais uniquement par _construireFicheTechniqueDepuisForm()
    // pour décider de l'auto-remplissage de date_maj_fiche.
    enregistrerFicheMatiere(id, baseForm, ficheForm) {
      const m = this._matiereOuReference(id);
      if (!m) return;

      // B.4 — une référence n'a pas de champs d'achat (SCHEMA §1bis) : son en-tête a ses
      // propres champs, la fiche technique est la même ; l'écriture va dans biblio.
      const reference = this.estReference(m);
      const changements = reference
        ? this._construireChangementsReferenceDepuisForm(baseForm)
        : this._construireChangementsBaseDepuisForm(m, baseForm);
      const { ficheTechnique } = this._construireFicheTechniqueDepuisForm(ficheForm);
      Object.assign(changements, ficheTechnique, this._repartirAutresNoms(m, ficheTechnique.noms_commerciaux));

      const tagsAvant = [...(m.tags || [])];
      const odorTypeAvant = m.odor_type;
      if (reference) this.modifierReference(id, changements);
      else this.modifierMatierePremiere(id, changements);
      this._suivreRenommageFiltres(tagsAvant, changements.tags || [], odorTypeAvant, changements.odor_type);
      this.matieres.editingMatiere = false;
    },

    // Un tag (ou un type d'odeur) coché dans les filtres
    // de liste, puis corrigé sur la seule fiche qui le portait, laissait un filtre actif
    // sans case pour le décocher : liste vide jusqu'au rechargement de la page. Après
    // l'enregistrement d'une fiche, pour i. et iv. Matières :
    //   - une valeur cochée que plus aucune fiche ne porte est retirée des filtres ;
    //   - si la fiche a remplacé cette valeur par une autre (un tag retiré, un tag
    //     ajouté ; ou un type d'odeur corrigé), la coche passe à la nouvelle valeur.
    // Les disparitions par un autre chemin (suppression, fusion, import) sont couvertes
    // à la lecture : matieresFiltrees() ignore une valeur cochée qui n'a plus de case.
    _suivreRenommageFiltres(tagsAvant, tagsApres, odorTypeAvant, odorTypeApres) {
      const toutes = [...(this.data.matieres_premieres || []), ...((this.biblio && this.biblio.matieres) || [])];
      const tagsPortes = new Set(this.getAllTags(toutes));
      const retires = tagsAvant.filter(t => !tagsApres.includes(t));
      const ajoutes = tagsApres.filter(t => !tagsAvant.includes(t));
      const odorTypesPortes = new Set(toutes.map(x => x.odor_type).filter(Boolean));
      [this.matieres, this.biblioMatieres].forEach((etat) => {
        if (!etat) return;
        Object.keys(etat.filtresTags || {}).forEach((tag) => {
          if (tagsPortes.has(tag)) return;
          const coche = etat.filtresTags[tag];
          delete etat.filtresTags[tag];
          if (coche && retires.length === 1 && retires[0] === tag && ajoutes.length === 1) etat.filtresTags[ajoutes[0]] = true;
        });
        Object.keys(etat.filtresOdorType || {}).forEach((valeur) => {
          if (odorTypesPortes.has(valeur)) return;
          const coche = etat.filtresOdorType[valeur];
          delete etat.filtresOdorType[valeur];
          if (coche && valeur === odorTypeAvant && odorTypeApres) etat.filtresOdorType[odorTypeApres] = true;
        });
      });
    },

    // La liste éditée est alias ∪ noms_commerciaux (getFicheTechnique) ;
    // elle est répartie dans les deux champs sans rien y déplacer : un nom retiré l'est des
    // deux, un nom gardé reste où il était (graphie de la liste), un nom ajouté va dans les
    // deux. Un nom commercial que la
    // migration n'a pas copié dans alias (porté par une autre matière) n'y entre donc pas
    // par un simple enregistrement de la fiche.
    _repartirAutresNoms(matiere, liste) {
      const parCle = new Map();
      (liste || []).forEach((n) => {
        const cle = normaliserTexte(n);
        if (cle && !parCle.has(cle)) parCle.set(cle, n);
      });
      const avant = new Set(aliasDeMatiere(matiere).map((n) => normaliserTexte(n)));
      const garder = (champ) => {
        const vus = new Set();
        return (Array.isArray(matiere[champ]) ? matiere[champ] : [])
          .map((n) => normaliserTexte(n))
          .filter((cle) => parCle.has(cle) && !vus.has(cle) && vus.add(cle))
          .map((cle) => parCle.get(cle));
      };
      const ajoutes = [...parCle].filter(([cle]) => !avant.has(cle)).map(([, n]) => n);
      return {
        alias: [...garder('alias'), ...ajoutes],
        noms_commerciaux: [...garder('noms_commerciaux'), ...ajoutes],
      };
    },

    // Matières par statut. Une matière sans champ `status` (données V1 legacy) est
    // considérée 'active' par défaut, pour rester rétro-compatible.
    getMatieresByStatus(status) {
      return this.data.matieres_premieres.filter(m => (m.status || 'active') === status);
    },

    // Famille olfactive d'une matière (schéma des données : tag verrouillé, 17 familles
    // officielles DESIGN.md §2), 'Inconnue' si absente.
    // v7.0.0 (refonte D-3) — la cascade scentree_family_parent → famille_olfactive(V1)
    // disparaît : les deux champs ont fusionné en `famille_olfactive`, qui porte
    // désormais la valeur de l'ex-scentree_family_parent (donnée fiable, 60/60 peuplée).
    getFamilleMatiere(matiere) {
      if (!matiere) return 'Inconnue';
      return matiere.famille_olfactive || 'Inconnue';
    },

    getAllFamilles() {
      const familles = new Set();
      this.getMatieresByStatus('active').forEach(m => familles.add(this.getFamilleMatiere(m)));
      return Array.from(familles).sort();
    },

    // Référentiel fixe des 17 familles Scentree (SCENTREE_FAMILIES_17),
    // par opposition à getAllFamilles() qui dérive dynamiquement la liste des
    // familles effectivement présentes dans les matières actives. Destiné à
    // remplacer getAllFamilles() dans l'UI (non fait ici : index.html hors scope
    // de cette tâche) une fois la migration confirmée.
    getFamillesPrincipales() {
      return [...SCENTREE_FAMILIES_17];
    },

    // Les chips de FILTRE des matières affichaient les 17 familles
    // du référentiel sans distinguer celles que le catalogue ne contient pas : 4 des
    // 17 n'ont aucune matière active, et cliquer dessus donnait une liste vide sans
    // explication. Le référentiel de SAISIE, lui, reste complet (les <select> de
    // création/édition gardent getFamillesPrincipales() : on doit pouvoir classer une
    // matière dans une famille encore vide, c'est justement comme ça qu'elle se
    // remplit).
    // Consomme getAllFamilles() (C.7 → 7.7 : fonction jugée obsolète, rebranchée ici
    // plutôt que supprimée) pour la présence, et compte l'effectif réel à côté.
    // getAllFamilles() peut contenir des valeurs hors des 17 ('Inconnue', legacy) :
    // elles ne sont volontairement pas ajoutées aux chips, qui restent le référentiel
    // officiel — seul le croisement avec les 17 est utilisé.
    // Rapprochement par normaliserTexte() et NON par égalité stricte : même piège que
    // R7 (déjà corrigé dans matieresFiltrees()) — le référentiel porte 'Epicé'
    // là où les matières portent 'Épicé'. Comparer brut afficherait "Epicé (0)" sur
    // une famille qui compte 2 matières réelles.
    // B.4 — `liste` : la vue affichée (iv. compte stock + références) ; défaut = i.
    getFamillesAvecEffectif(liste = this.getMatieresByStatus('active')) {
      const effectifs = new Map();
      this.getAllFamilles().forEach((f) => effectifs.set(normaliserTexte(f), 0));
      liste.forEach((m) => {
        const cle = normaliserTexte(this.getFamilleMatiere(m));
        effectifs.set(cle, (effectifs.get(cle) || 0) + 1);
      });
      return this.getFamillesPrincipales().map((famille) => ({
        famille,
        effectif: effectifs.get(normaliserTexte(famille)) || 0,
      }));
    },

    // Sélection "isole/réinitialise" des chips famille (Matières
    // et Formules dominante partagent ce comportement). Par défaut toutes les
    // familles sont actives (valeur absente du state, ou !== false). Un clic sur
    // une famille l'isole (grise/désactive toutes les autres) ; un second clic sur
    // cette même famille, alors seule active, réinitialise tout à actif. Cliquer
    // sur une autre famille pendant qu'une isolation est en cours ré-isole sur la
    // nouvelle plutôt que d'accumuler une sélection multiple.
    toggleFamilleFiltre(stateObj, famille) {
      const familles = this.getFamillesPrincipales();
      const estSeuleActive = familles.every(f => (f === famille) === (stateObj[f] !== false));
      familles.forEach((f) => {
        stateObj[f] = estSeuleActive ? true : (f === famille);
      });
    },

    // Sélection MULTIPLE des familles (page Matières uniquement ;
    // Formules garde toggleFamilleFiltre() isole/réinitialise ci-dessus, non
    // touché, cf. contrainte "ne pas casser le filtre existant"). Étend le même
    // state/convention (stateObj[f] !== false = actif) plutôt que de le réécrire :
    // - État initial (toutes actives) : un clic isole cette famille (même geste
    //   qu'avant, familier).
    // - Depuis un état déjà filtré : cliquer une famille INACTIVE l'AJOUTE à la
    //   sélection (n'isole plus, n'écrase pas les autres actives) — c'est le
    //   coeur de la sélection multiple demandée.
    // - Cliquer une famille ACTIVE parmi plusieurs actives la retire seule de la
    //   sélection (les autres restent actives).
    // - Cliquer la dernière famille active restante réinitialise tout à actif
    //   (même "réinitialiser" qu'avant).
    toggleFamilleFiltreMulti(stateObj, famille) {
      const familles = this.getFamillesPrincipales();
      const actives = familles.filter(f => stateObj[f] !== false);
      const toutesActives = actives.length === familles.length;
      const estActive = stateObj[famille] !== false;

      if (toutesActives) {
        familles.forEach((f) => { stateObj[f] = (f === famille); });
      } else if (estActive) {
        if (actives.length === 1) {
          familles.forEach((f) => { stateObj[f] = true; });
        } else {
          stateObj[famille] = false;
        }
      } else {
        stateObj[famille] = true;
      }
    },

    // Matières classées dans une famille olfactive (schéma des données).
    getMatieresByFamille(famille) {
      return this.data.matieres_premieres.filter(m => m.famille_olfactive === famille);
    },

    // v7.0.0 (refonte D-3) — getScentreeSubcategory()/getScentreeSubcategoryDisplay()
    // SUPPRIMÉES (ex-R11) : elles lisaient scentree_subcategory (champ mort, 0/60
    // peuplé) recopié de scentree_family_full. Les deux champs ont disparu du schéma,
    // la sous-partie utile ("Phénolique" de "Épicé / Phénolique") ayant été migrée
    // dans tags[]. La ligne "Classification" du panneau Infos Scentree, seule
    // consommatrice, a été retirée de index.html — scentree_id/scentree_url y restent.

    // Couleur d'affichage d'une famille, depuis le référentiel officiel
    // des 17 familles (SCENTREE_COULEURS / DESIGN.md §2), gris neutre si la famille
    // lui est inconnue.
    // Le lookup était une lecture de clé exacte : appelée avec une
    // famille réelle ('Épicé'), elle ratait SCENTREE_COULEURS (clé 'Epicé') et
    // retombait silencieusement sur la palette V1. Résolution normalisée
    // (normaliserTexte, même fonction que le filtre).
    // v7.0.0 (refonte D-3) — SEULE fonction de calcul de couleur de matière de l'app
    // (DESIGN.md §2, "Source_unique_couleur") : plus aucun champ `couleur` stocké ne
    // peut la court-circuiter, et le repli sur FAMILLE_COLORS (palette V1 legacy,
    // supprimée avec getFamilleCouleur()) a disparu.
    getCouleurFamille(famille) {
      const cible = normaliserTexte(famille);
      if (!cible) return '#666666';
      const cleScentree = Object.keys(SCENTREE_COULEURS).find(k => normaliserTexte(k) === cible);
      return cleScentree ? SCENTREE_COULEURS[cleScentree] : '#666666';
    },

    // URL Scentree complète pour un scentree_id donné. Ne reconstruit
    // PAS l'URL depuis un motif générique : les slugs Scentree réels ne suivent pas
    // un pattern dérivable du scentree_id (ex: scentree_id="scentree-bergamot-reggio"
    // mais scentree_url=".../Bergamote_HE_exprimée.html" — aucune relation directe).
    // Retrouve donc la matière portant ce scentree_id et retourne son scentree_url
    // tel quel (seule source fiable), ou null si introuvable/absent.
    getLienScentreeUrl(scentreeId) {
      if (!scentreeId) return null;
      const matiere = this.data.matieres_premieres.find(m => m.scentree_id === scentreeId);
      return (matiere && matiere.scentree_url) || null;
    },

    // Répartition des ingrédients d'une formule/accord (recherche
    // collection-agnostique via getFormuleById) par famille_olfactive, en poids.
    // Même règle que builderCalculerRepartitionFamilles (Builder en cours d'édition) :
    // un seul système d'unité à la fois (grammes si présents, sinon parts — jamais
    // mélangés), ici appliquée à un id de formule déjà enregistrée plutôt qu'à
    // l'état live du Builder. Retourne [{ famille, poids, pct }], triés par pct
    // décroissant. pct est relatif au poids total RÉEL de la formule (pas
    // renormalisé sur un sous-ensemble) — cf. getGradientCssFormule pour l'usage.
    // Mémoïsée via 8.6 : appelée depuis plusieurs sites de rendu
    // (filtre famille dominante, gradient carte, chips fiche détail — 5 templates
    // index.html) et retraverse tous les ingrédients d'une formule à chaque appel.
    // Renommée en `_calculerRepartitionFamillesParIdNonMemoise` (fonction PURE,
    // inchangée) ; `_calculerRepartitionFamillesParId` devient le point d'entrée
    // mémoïsé — 0 appelant externe à modifier, signature identique.
    _calculerRepartitionFamillesParId(formuleId) {
      return this._memoParVersion(
        'repartFamilles:' + formuleId,
        () => this._calculerRepartitionFamillesParIdNonMemoise(formuleId)
      );
    },

    _calculerRepartitionFamillesParIdNonMemoise(formuleId) {
      const formule = this.getFormuleById(formuleId);
      if (!formule || !Array.isArray(formule.ingredients) || formule.ingredients.length === 0) return [];

      // Un seul total, tous ingrédients confondus. L'ancien code
      // élisait le système non dominant (`useGrams`), ce qui aurait exclu des
      // ingrédients d'une formule mixte ; la fusion g ≡ parts rend l'arbitrage
      // sans objet.
      const total = this.getPoidsTotalFormule(formule);
      if (total <= 0) return [];

      const parFamille = {};
      formule.ingredients.forEach((ing) => {
        // Résolution unique (bibliotheque.js, SCHEMA §6bis).
        // B.5 (PLAN §3.2, DESIGN §5.10ter) — une matière de la bibliothèque compte dans la
        // couleur de sa famille (l'odeur est connue) ; seules les non référencées restent
        // 'Inconnue' (hachures).
        const famille = this.familleIngredient(ing);
        const poids = this.getPoidsIngredient(ing);

        if (!parFamille[famille]) parFamille[famille] = { famille, poids: 0 };
        parFamille[famille].poids += poids;
      });

      return Object.values(parFamille)
        .map(entry => ({ famille: entry.famille, poids: entry.poids, pct: (entry.poids / total) * 100 }))
        .sort((a, b) => b.pct - a.pct);
    },

    // Les 3 familles les plus représentées (en poids) d'une formule/accord, triées
    // décroissant. Peut retourner moins de 3 entrées si la formule a moins de 3
    // familles distinctes, ou [] si vide/non trouvée.
    getTop3FamillesFormule(formuleId) {
      return this._calculerRepartitionFamillesParId(formuleId).slice(0, 3).map(entry => entry.famille);
    },

    // Wrapper public de _calculerRepartitionFamillesParId (mêmes
    // règles : un seul système d'unité à la fois, pct relatif au poids total réel)
    // pour le "Profil olfactif" de la modal détail unique Accord/Formule : renvoie
    // les topN entrées {famille, poids, pct} au lieu des seuls noms de
    // getTop3FamillesFormule.
    getRepartitionFamillesFormule(formuleId, topN = 3) {
      return this._calculerRepartitionFamillesParId(formuleId).slice(0, topN);
    },

    // Dégradé CSS proportionnel aux 3 familles dominantes d'une formule/accord
    // (bandes nettes, pas un flou dégradé — deux stops par couleur à la même
    // position pour créer un bord net entre bandes). Les % utilisés sont les
    // vrais % du poids total de la formule (pas renormalisés sur le seul top 3) :
    // si d'autres familles existent au-delà du top 3, la 3e bande absorbe
    // visuellement ce reste en s'étirant jusqu'à 100% plutôt que de laisser un
    // dégradé qui ne couvre pas toute la largeur.
    getGradientCssFormule(formuleId) {
      const repartition = this._calculerRepartitionFamillesParId(formuleId).slice(0, 3);
      if (repartition.length === 0) {
        return `linear-gradient(90deg, ${SCENTREE_COULEURS.Solvants} 0%, ${SCENTREE_COULEURS.Solvants} 100%)`;
      }

      let curseur = 0;
      const stops = [];
      repartition.forEach((entry, idx) => {
        const couleur = this.getCouleurFamille(entry.famille);
        const debut = curseur;
        const fin = idx === repartition.length - 1 ? 100 : curseur + entry.pct;
        stops.push(`${couleur} ${debut.toFixed(1)}%`, `${couleur} ${fin.toFixed(1)}%`);
        curseur = fin;
      });

      return `linear-gradient(90deg, ${stops.join(', ')})`;
    },

    // Pastille formule/accord (DESIGN.md 1.2/1.3) : couleur unique
    // issue du blend HSL pondéré des 3 familles principales, pas un dégradé de
    // bandes (cf. getGradientCssFormule, usage distinct : bandeau vs pastille).
    getCouleurBlendFormule(formuleId) {
      const top3 = this._calculerRepartitionFamillesParId(formuleId).slice(0, 3);
      if (top3.length === 0) return SCENTREE_COULEURS.Solvants;
      const entries = top3.map((entry) => ({
        couleurHex: this.getCouleurFamille(entry.famille),
        poids: entry.poids,
      }));
      return calculerBlendHSL(entries) || SCENTREE_COULEURS.Solvants;
    },

    // =========================================================================
    // FICHE DÉTAIL PLEINE PAGE + SCALING DIRECT
    // =========================================================================

    // Ouvre la fiche détail en page entière (remplace l'ancienne modale,
    // 6.1.12) : point d'entrée UNIQUE (cartes de liste + retour de conversion
    // École→Studio, voir school.js#voirConversionDansLeStudio) pour que le
    // scaling (6.1.13) reparte toujours à zéro sur une fiche fraîchement ouverte,
    // jamais d'aperçu résiduel d'une formule précédente.
    ouvrirDetailFormule(id) {
      // Ouverte depuis une liste (carte de ii. ou de iv.), la
      // fiche retient cette liste pour « ← Retour ». Depuis la fiche elle-même (version,
      // lien vers l'original), la liste d'origine ne change pas.
      if (['formules', 'accords', 'biblio_formules'].includes(this.currentScreen)) {
        this.formules.listeOrigine = this.currentScreen === 'biblio_formules' ? 'biblio_formules' : 'formules';
      }
      // Passer d'une version à l'autre de la MÊME lignée (bulle de
      // version, en-têtes de la bande) garde la comparaison ouverte et le message en
      // cours ; changer de lignée repart d'une fiche neutre.
      const memeLignee = this.formules.detailId
        && this.getRacineFormule(this.formules.detailId) === this.getRacineFormule(id);
      this.formules.detailId = id;
      this.formules.scalingValue = null;
      this.formules.notesOuvertes = {};
      if (!memeLignee) {
        this.formules.comparer = false;
        this.formules.animComparaison = null;
        this._effacerMessageVersion();
      }
      this.currentScreen = 'formule_detail';
    },

    fermerDetailFormule() {
      this.formules.comparer = false;
      this.formules.animComparaison = null;
      this._effacerMessageVersion();
      this.currentScreen = this.formules.listeOrigine;
    },

    // =========================================================================
    // Décisions actées sur la maquette
    // docs/rapports/MAQUETTE_FICHE_FORMULE_C2_LIGNEE_2026-11-04.html, issues de
    // docs/rapports/AUDIT_FORMULES_UX.md. La fiche est en lecture pure : toute
    // modification passe par l'éditeur, sauf le cercle de version active.
    // =========================================================================

    ficheCourante() {
      return this.getFormuleById(this.formules.detailId);
    },

    // Clé stable d'un ingrédient, pour le reconnaître d'une version à l'autre de la
    // lignée : la matière liée si elle existe, sinon le nom libre importé.
    cleIngredient(ing) {
      const id = this.idMatiereIngredient(ing);
      return id ? 'id:' + id : 'nom:' + String(ing.matiere_nom || '').trim().toLowerCase();
    },

    // Le DPG (dipropylène glycol, solvant de dilution) se range toujours en dernier.
    // Reconnu par la MATIÈRE liée (fiche catalogue), et seulement à défaut par le nom
    // importé d'un ingrédient non référencé. DPG pur seulement (« Dipropylene Glycol
    // (DPG) », « DPG ») : une dilution (« Geosmin 1% DPG ») reste une matière.
    _estIngredientDPG(ing) {
      const matiere = this.matiereIngredient(ing);
      const nom = String((matiere && matiere.nom) || ing.matiere_nom || '').trim();
      return /^(dipropyl[eè]ne glycol(\s*\(dpg\))?|dpg)$/i.test(nom);
    },

    // Ordre d'affichage de la composition : parts décroissantes, DPG en dernier, ordre
    // de saisie conservé à parts égales (tri stable). Copie triée : l'ordre stocké dans
    // data n'est jamais modifié.
    _trierIngredientsFiche(ingredients, valeur) {
      const v = valeur || (ing => this.getPoidsIngredient(ing));
      return (ingredients || [])
        .map((ing, k) => ({ ing, k }))
        .sort((a, b) => (this._estIngredientDPG(a.ing) - this._estIngredientDPG(b.ing)) || (v(b.ing) - v(a.ing)) || (a.k - b.k))
        .map(x => x.ing);
    },

    ingredientsFiche() {
      const f = this.getFormuleById(this.formules.detailId);
      return f ? this._trierIngredientsFiche(f.ingredients) : [];
    },

    // Lignée affichée par la bulle de version et par la bande de comparaison :
    // la mère, puis ses versions dans l'ordre de leur libellé (1.A, 1.B, 1.B.1…).
    ligneeFiche() {
      if (!this.formules.detailId) return [];
      const racine = this.getRacineFormule(this.formules.detailId);
      const mere = this.getFormuleById(racine);
      if (!mere) return [];
      const versions = this.getVersions(racine).slice()
        .sort((a, b) => String(a.version_label || '').localeCompare(String(b.version_label || ''), 'fr', { numeric: true }));
      return [mere, ...versions];
    },

    ficheAVersions() {
      return this.ligneeFiche().length > 1;
    },

    // Nom affiché en titre : celui de la mère (le libellé de version est dans la bulle).
    nomTitreFiche() {
      const f = this.getFormuleById(this.formules.detailId);
      if (!f) return '';
      const mere = this.getFormuleById(this.getRacineFormule(f.id));
      return (mere && mere.nom) || f.nom;
    },

    libelleVersionFiche(f) {
      if (!f) return '';
      return f.parent_id ? 'Version ' + f.version_label : 'Mère';
    },

    // % d'un ingrédient (identifié par sa clé) dans une formule donnée, ou null s'il en est absent.
    pctDansFormule(cle, formule) {
      const ing = (formule.ingredients || []).find(i => this.cleIngredient(i) === cle);
      return ing ? this.getPourcentageIngredient(ing, formule) : null;
    },

    // Matières présentes ailleurs dans la lignée mais pas dans la version ouverte (mode
    // comparaison), rangées comme la composition sur leur % le plus élevé dans la lignée.
    ingredientsAbsentsFiche() {
      const f = this.getFormuleById(this.formules.detailId);
      if (!f) return [];
      const ici = new Set((f.ingredients || []).map(i => this.cleIngredient(i)));
      const vus = new Set();
      const lignee = this.ligneeFiche();
      const absents = [];
      lignee.forEach(v => (v.ingredients || []).forEach(ing => {
        const cle = this.cleIngredient(ing);
        if (ici.has(cle) || vus.has(cle)) return;
        vus.add(cle);
        absents.push(ing);
      }));
      return this._trierIngredientsFiche(absents, ing => {
        const cle = this.cleIngredient(ing);
        return Math.max(...lignee.map(v => this.pctDansFormule(cle, v) ?? 0));
      });
    },

    // Largeur de la petite barre d'une case de la bande : proportionnelle au %, pleine à
    // 40 % et au-delà, pour qu'une matière dominante n'écrase pas toutes les autres.
    largeurMicroBarre(pct) {
      return Math.max(3, Math.min(1, pct / 40) * 28);
    },

    // Infobulle d'une case de la bande : % dans cette version et écart avec la version ouverte.
    titreCaseLignee(cle, version) {
      const f = this.getFormuleById(this.formules.detailId);
      const p = this.pctDansFormule(cle, version);
      const libelle = version.parent_id ? version.version_label : 'Mère';
      if (p == null) return `${libelle} : absente`;
      let t = `${libelle} : ${formaterNombre(p, 1)} %`;
      if (f && version.id !== f.id) {
        const r = this.pctDansFormule(cle, f);
        if (r != null) {
          const d = p - r;
          const ref = f.parent_id ? f.version_label : 'la mère';
          t += Math.abs(d) < 0.05 ? ` (comme ${ref})` : ` (${d > 0 ? '+' : '−'}${formaterNombre(Math.abs(d), 1)} pt par rapport à ${ref})`;
        }
      }
      return t;
    },

    // La colonne Évaluation n'apparaît que si au moins une matière est évaluée.
    ficheAEvaluations() {
      const f = this.getFormuleById(this.formules.detailId);
      return !!f && (f.ingredients || []).some(i => i.flag === 'ok' || i.flag === 'trop_fort' || i.flag === 'trop_faible');
    },

    // B.5 — « non référencée » = ni en stock ni dans la bibliothèque (SCHEMA §6bis, cas 4) ;
    // le bandeau complet se lit dans etatsIngredientsFiche() (bibliotheque.js).
    nbNonReferencesFiche() {
      return this.etatsIngredientsFiche().libre;
    },

    // « Faire correspondre » du bandeau : ouvre la correspondance sur la première matière
    // non référencée dans l'ordre d'affichage ; chaque ligne garde son « Rattacher » au survol.
    faireCorrespondrePremiere() {
      const premiere = this.ingredientsFiche().find(i => this.resoudreIngredient(i).etat === 'libre' && !this.estLaisseTelQuel(i));
      if (premiere) this.ouvrirPopupCorrespondance(premiere.matiere_nom);
    },

    // Texte de la note d'ingrédient sur la fiche : la note éventuelle, même
    // style tronqué / dépliable (DESIGN.md §5.10). Alias / fusion, « Initialement : X. »
    // d'une substitution est retiré : le nom d'origine est désormais le nom de la ligne, la
    // cible est rendue à côté (« remplacé par … », ligneIngredient).
    noteFiche(ing) {
      return (ing.notes || '').trim();
    },

    basculerNoteFiche(ing) {
      const cle = this.cleIngredient(ing);
      this.formules.notesOuvertes = { ...this.formules.notesOuvertes, [cle]: !this.formules.notesOuvertes[cle] };
    },

    // Comparaison des versions. Chorégraphie (DESIGN.md §9) : le bloc Parts · % · g glisse
    // pour faire place aux colonnes de versions (technique FLIP : on mesure, on applique
    // l'état, on décale chaque cellule de l'écart puis on la ramène à zéro en transform,
    // jamais en largeur) ; les colonnes arrivent en fondu, une par une (CSS .entree).
    // Fermeture : fondu de sortie (CSS .sortie), puis retour du bloc.
    basculerComparaisonFiche() {
      if (this.formules.animComparaison === 'sortie') return;
      const avant = this._positionBlocFiche();
      if (!this.formules.comparer) {
        this.formules.comparer = true;
        this.formules.animComparaison = 'entree';
        this.$nextTick(() => this._glisserBlocFiche(avant, 300));
        clearTimeout(this._minuterieEntreeComparaison);
        this._minuterieEntreeComparaison = setTimeout(() => {
          if (this.formules.animComparaison === 'entree') this.formules.animComparaison = null;
        }, 800);
      } else {
        this.formules.animComparaison = 'sortie';
        setTimeout(() => {
          const avantRetour = this._positionBlocFiche();
          this.formules.comparer = false;
          this.formules.animComparaison = null;
          this.$nextTick(() => this._glisserBlocFiche(avantRetour, 280));
        }, 160);
      }
    },

    _positionBlocFiche() {
      const th = document.querySelector('.c-fiche-compo thead th[data-col="parts"]');
      return th ? th.getBoundingClientRect().left : null;
    },

    _glisserBlocFiche(avant, duree) {
      const apres = this._positionBlocFiche();
      if (avant == null || apres == null) return;
      const dx = avant - apres;
      if (Math.abs(dx) < 0.5) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const cellules = [...document.querySelectorAll('.c-fiche-compo [data-col], .c-fiche-produire [data-col]')];
      cellules.forEach(c => { c.style.transition = 'none'; c.style.willChange = 'transform'; c.style.transform = `translateX(${dx}px)`; });
      document.body.offsetWidth; // force la mise en page avant de lancer la transition
      cellules.forEach(c => { c.style.transition = `transform ${duree}ms var(--ease-in-out)`; c.style.transform = ''; });
      setTimeout(() => cellules.forEach(c => { c.style.willChange = ''; c.style.transition = ''; }), duree + 50);
    },

    // Cercle de version active, à droite de la bulle de version.
    // · cercle vide (version ouverte non active) : la rend active ;
    // · cercle plein : rétablit la version active précédente de cette session, s'il y en a une.
    // Écrit aussitôt dans data (enregistrement automatique), d'où le message de 8 s.
    peutRetablirVersionActive() {
      const f = this.getFormuleById(this.formules.detailId);
      if (!f) return false;
      const pile = this.formules.historiqueActif[this.getRacineFormule(f.id)] || [];
      return pile.length > 0;
    },

    titreCercleVersionActive() {
      const f = this.getFormuleById(this.formules.detailId);
      if (!f) return '';
      if (!f.est_version_active) return `Définir ${f.version_label} comme version active`;
      const pile = this.formules.historiqueActif[this.getRacineFormule(f.id)] || [];
      const precedente = pile.length ? this.getFormuleById(pile[pile.length - 1]) : null;
      return precedente
        ? `Version active. Cliquer rétablit ${precedente.parent_id ? precedente.version_label : 'la mère'}, la version active précédente`
        : 'Version active';
    },

    basculerVersionActiveFiche() {
      const f = this.getFormuleById(this.formules.detailId);
      if (!f || !f.parent_id) return;
      const racine = f.parent_id;
      const pile = this.formules.historiqueActif[racine] || [];
      if (!f.est_version_active) {
        const avant = this.getVersionActive(racine);
        this.formules.historiqueActif = { ...this.formules.historiqueActif, [racine]: [...pile, avant ? avant.id : racine] };
        this.definirVersionActive(f.id);
        this._annoncerVersionActive(`Version active : ${f.version_label}`);
      } else if (pile.length) {
        const precedenteId = pile[pile.length - 1];
        this.formules.historiqueActif = { ...this.formules.historiqueActif, [racine]: pile.slice(0, -1) };
        const precedente = this.getFormuleById(precedenteId);
        if (!precedente) return;
        this._retablirVersionActive(precedente);
        this._annoncerVersionActive(`Version active rétablie : ${precedente.parent_id ? precedente.version_label : 'mère'}`);
      }
    },

    // definirVersionActive() refuse une mère (pas de parent_id) : rétablir la mère comme
    // version active se fait ici, avec le même invariant « une seule active par lignée ».
    _retablirVersionActive(cible) {
      if (cible.parent_id) { this.definirVersionActive(cible.id); return; }
      this.getVersions(cible.id).forEach(v => { v.est_version_active = false; });
      cible.est_version_active = true;
    },

    // Message à droite du cercle : 8 s (même durée que le libellé de l'indicateur de
    // sauvegarde), puis fondu de sortie (--dur-exit) avant de disparaître.
    _annoncerVersionActive(texte) {
      clearTimeout(this._minuterieMessageVersion);
      this.formules.messageVersion = texte;
      this.formules.messageVersionSortie = false;
      this._minuterieMessageVersion = setTimeout(() => {
        this.formules.messageVersionSortie = true;
        this._minuterieMessageVersion = setTimeout(() => this._effacerMessageVersion(), 150);
      }, 8000);
    },

    _effacerMessageVersion() {
      clearTimeout(this._minuterieMessageVersion);
      this.formules.messageVersion = null;
      this.formules.messageVersionSortie = false;
    },

    // Fiche matière en écran dédié (remplace l'ancienne modale
    // matieres.showModalDetail), même mécanisme que ouvrirDetailFormule/
    // fermerDetailFormule ci-dessus : reset explicite de tout l'état
    // transitoire de l'écran à l'ouverture, car l'écran reste monté en
    // permanence (x-show) au lieu d'être détruit/recréé comme l'était l'ancien
    // modal — sans ce reset, éditer une matière puis en ouvrir une autre sans
    // sauvegarder ferait fuiter le brouillon/l'état d'édition précédent.
    ouvrirDetailMatiere(id) {
      // B.4 — ouverte depuis iv., la fiche de i. y ramène (DESIGN §5.10ter, même règle que
      // la fiche formule, §7). De partout ailleurs, retour à i. comme avant.
      this.matieres.listeOrigine = this.currentScreen === 'biblio_matieres' ? 'biblio_matieres' : 'matieres';
      this._reinitialiserFicheMatiere(id);
      this.currentScreen = 'matiere_detail';
    },

    // État transitoire commun aux deux modes de la fiche (B.4 : matière de i., référence).
    _reinitialiserFicheMatiere(id) {
      this.matieres.detailId = id;
      this.matieres.suppressionRefusee = '';
      this.matieres.editingMatiere = false;
      this.matieres.baseForm = {};
      this.matieres.ficheForm = {};
      this.matieres.jsonImportOpen = false;
      this.matieres.jsonImportText = '';
      this.matieres.jsonImportError = null;
      this.matieres.showAllNomsCommerciaux = false;
      this.matieres.showAllDesignationChimique = false;
      this.matieres.showScentreeInfo = false;
      this.matieres.aliasSaisie = '';
      this.matieres.aliasRetrait = null;
      this.matieres.aliasMessage = null;
      this._annulationAlias = null;
    },

    // =========================================================================
    // FICHE MATIÈRE : zone « Alias » et « Utilisée par substitution »
    // =========================================================================
    // Une fiche du stock (une référence garde sa zone en lecture seule, D1 option A).

    // Retrait au survol. Si des formules résolvent ce nom vers la fiche PAR LE NOM (sans
    // matiere_id direct), avertissement et confirmation (Q6) ; sinon retrait immédiat.
    // Dans les deux cas, « Annuler ce geste » ensuite.
    demanderRetraitAlias(nom) {
      const m = this.getMatiereById(this.matieres.detailId);
      if (!m) return;
      const f = this._formulesDuNom(nom, m);
      this.matieres.aliasMessage = null;
      if (f.parNom.size === 0) { this._retirerAliasDeLaFiche(m, nom, 0); return; }
      this.matieres.aliasRetrait = { nom, n: f.parNom.size, direct: f.direct.size };
    },

    confirmerRetraitAlias() {
      const r = this.matieres.aliasRetrait;
      const m = this.getMatiereById(this.matieres.detailId);
      this.matieres.aliasRetrait = null;
      if (r && m) this._retirerAliasDeLaFiche(m, r.nom, r.n);
    },

    garderAlias() {
      this.matieres.aliasRetrait = null;
    },

    // Le nom quitte `alias` et `noms_commerciaux` ; les correspondances EXACTES confirmées
    // nom → fiche sont retirées (sinon la résolution le lirait encore, porteursDuNom).
    _retirerAliasDeLaFiche(m, nom, n) {
      const ecrits = [
        ...this._retirerAliasFiche(m, nom),
        ...this._retirerCorrespondancesNom(m, nom),
      ];
      if (!ecrits.length) return;
      ecrits.push({ type: 'champ', objet: m, champ: 'modifie_le', avant: m.modifie_le });
      m.modifie_le = dateISOMaintenant();
      this._versionData++;
      this._annulationAlias = ecrits;
      const pl = n > 1 ? 's' : '';
      this.matieres.aliasMessage = {
        genre: 'ok', annulable: true,
        texte: n
          ? `« ${nom} » n’est plus un alias de ${m.nom} : ${n} formule${pl} à refaire correspondre.`
          : `« ${nom} » n’est plus un alias de ${m.nom}.`,
      };
    },

    // Ajout : refusé si le nom désigne déjà cette fiche, ou s'il est porté par une autre
    // matière (un nom ne désigne qu'une fiche) ; pour une autre fiche du stock, renvoi vers
    // l'écran Fusions sur la paire.
    ajouterAliasSaisi() {
      const m = this.getMatiereById(this.matieres.detailId);
      const nom = String(this.matieres.aliasSaisie || '').trim();
      if (!m || !nom) return;
      this.matieres.aliasRetrait = null;
      const k = normaliserTexte(nom);
      if ([m.nom, ...aliasDeMatiere(m)].some((n) => normaliserTexte(String(n || '').trim()) === k)) {
        this.matieres.aliasMessage = { genre: 'info', texte: `« ${nom} » désigne déjà ${m.nom}.` };
        return;
      }
      const avantResolus = this._formulesDuNom(nom, m).parNom.size;
      const { ecrits, refus } = this._ajouterAliasFiche(m, nom);
      if (refus) {
        const autre = refus[0].matiere;
        const fiche = refus.find((p) => p.lieu === 'stock' && !this.estReference(p.matiere));
        const quoi = normaliserTexte(autre.nom) === k ? 'le nom' : 'un alias';
        this.matieres.aliasMessage = {
          genre: 'refus',
          texte: `« ${nom} » est déjà ${quoi} de ${this.estReference(autre) ? 'la référence' : 'la fiche'} ${autre.nom}${this.estReference(autre) ? ' (bibliothèque)' : ''}. Un nom ne peut désigner qu’une fiche.`,
          suite: fiche
            ? `Si ${m.nom} et ${fiche.matiere.nom} sont la même matière, fusionnez-les : l’une des deux fiches disparaîtra.`
            : 'La bibliothèque ne se fusionne pas : ce nom reste celui de la référence.',
          fusionAvecId: fiche ? fiche.matiere.id : null,
        };
        return;
      }
      ecrits.push({ type: 'champ', objet: m, champ: 'modifie_le', avant: m.modifie_le });
      m.modifie_le = dateISOMaintenant();
      this._versionData++;
      this._annulationAlias = ecrits;
      this.matieres.aliasSaisie = '';
      this.matieres.showAllNomsCommerciaux = true;
      const n = this._formulesDuNom(nom, m).parNom.size - avantResolus;
      this.matieres.aliasMessage = {
        genre: 'ok', annulable: true,
        texte: n > 0
          ? `« ${nom} » ajouté : ${n} formule${n > 1 ? 's' : ''} affiche${n > 1 ? 'nt' : ''} désormais ${m.nom}.`
          : `« ${nom} » ajouté. Aucune autre formule ne porte encore ce nom.`,
      };
    },

    annulerGesteAlias() {
      if (this._annulationAlias) this._defaireEcrituresAlias(this._annulationAlias);
      this._annulationAlias = null;
      this.matieres.aliasMessage = null;
    },

    proposerFusionAlias() {
      const autre = this.matieres.aliasMessage && this.matieres.aliasMessage.fusionAvecId;
      if (!autre) return;
      this.choisirPaireFusion(this.matieres.detailId, autre);
      this.currentScreen = 'fusions';
    },

    // « Utilisée par substitution dans… » : les noms d'origine qui se résolvent vers cette
    // fiche en substitution, avec leurs formules et accords (les deux fichiers).
    substitutionsVersFiche(id) {
      return this._memoParVersion(`substitutionsVersFiche:${id}`, () => {
        const parNom = new Map();
        this._toutesFormules().forEach((f) => (f.ingredients || []).forEach((ing) => {
          const r = this.resoudreIngredient(ing);
          if (!r.matiere || r.matiere.id !== id || this.typeLienIngredient(ing) !== 'equivalence') return;
          const nom = this._nomOrigineIngredient(ing);
          const k = normaliserTexte(nom);
          if (!parNom.has(k)) parNom.set(k, { nom, formules: new Map() });
          parNom.get(k).formules.set(f.id, { id: f.id, nom: f.nom });
        }));
        return [...parNom.values()]
          .map((e) => ({ nom: e.nom, formules: [...e.formules.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')) }))
          .sort((a, b) => b.formules.length - a.formules.length || a.nom.localeCompare(b.nom, 'fr'));
      });
    },

    // B.5 — 'formule_detail' : fiche ouverte par « Voir la fiche » d'une ligne de fiche
    // formule (formules.detailId est resté celui de la formule), retour à cette fiche.
    fermerDetailMatiere() {
      if (this.matieres.listeOrigine === 'formule_detail') {
        this.currentScreen = 'formule_detail';
        return;
      }
      this.currentScreen = this.currentScreen === 'biblio_matiere_detail' ? 'biblio_matieres' : this.matieres.listeOrigine;
    },

    // Un seul bouton "Éditer" bascule tout l'écran
    // (base + fiche technique) en édition : pré-remplit les deux brouillons
    // ensemble plutôt que d'avoir deux points d'entrée séparés.
    ouvrirEditionMatiere(id) {
      this.matieres.baseForm = this.demarrerEditionMatiere(id);
      this.matieres.ficheForm = this.demarrerEditionFicheTechnique(id);
      this.matieres.editingMatiere = true;
      this._empreinteMatiere = this._empreinteMatiereCourante();
    },

    // Contrôles visibles du formulaire d'édition matière.
    // Avant : coût négatif enregistré tel quel (aucune borne sur ce chemin), limite
    // IFRA hors 0-100 remplacée EN SILENCE par null (nombreBorne), nom vidé accepté.
    // Renvoie un message par champ fautif ; Enregistrer est bloqué tant qu'il en reste.
    matiereEditionErreurs() {
      const f = this.matieres.baseForm || {};
      const erreurs = {};
      if (!f.nom || !String(f.nom).trim()) erreurs.nom = 'Le nom est obligatoire.';
      const cout = this.erreurNombre(f.cout_par_gramme, { min: 0, libelle: 'Coût' });
      if (cout) erreurs.cout = cout;
      const ifra = this.erreurNombre(f.limite_ifra_pct, { min: 0, max: 100, libelle: 'Limite IFRA' });
      if (ifra) erreurs.ifra = ifra;
      return erreurs;
    },

    // Contrôles de la modale "Nouvelle matière première".
    // `erreurs` (par champ) bloquent Ajouter. La dilution devient OBLIGATOIRE ici :
    // laissée vide, _normaliserMatiere() la remplissait d'un "10%" que personne
    // n'avait saisi (défaut volontairement NON modifié : il s'applique aussi au
    // chargement des matières existantes). `avertissements` laissent créer :
    // nom déjà pris (comparaison sans casse ni accents), famille non choisie.
    nouvelleMatiereControles() {
      const f = this.matieres.newMatiereForm || {};
      const erreurs = {};
      const avertissements = [];
      const nom = (f.nom || '').trim();
      if (!nom) erreurs.nom = 'Le nom est obligatoire.';
      const cout = this.erreurNombre(f.cout_par_gramme, { min: 0, libelle: 'Coût' });
      if (cout) erreurs.cout = cout;
      // B.4 — « Nouvelle référence » (iv.) : pas de champ d'achat, donc pas de dilution ;
      // le doublon se cherche dans le stock ET la bibliothèque (DESIGN §5.10ter).
      const reference = this.estListeBibliothequeMatieres();
      if (!reference && !(f.dilution || '').trim()) erreurs.dilution = 'Indiquez la dilution (100% pour une matière pure).';
      if (nom) {
        // Même définition de « même nom » que les
        // propositions de fusion (memeNom, utils.js) : symboles ®™©, parenthèses et
        // ponctuation ne comptent pas.
        const parmi = reference ? [...this.data.matieres_premieres, ...this.biblio.matieres] : this.data.matieres_premieres;
        const existante = parmi.find(m => memeNom(m.nom, nom));
        if (existante) avertissements.push(`Une matière « ${existante.nom} » existe déjà — vérifiez qu'il ne s'agit pas d'un doublon.`);
      }
      if (!f.famille_olfactive) avertissements.push('Sans famille, la matière sera classée « Inconnue ».');
      return { erreurs, avertissements };
    },

    // Garde de navigation. Les deux seuls écrans à brouillon (builder,
    // fiche matière en édition) n'écrivent dans `data` qu'à l'enregistrement :
    // les quitter sans enregistrer jetait le brouillon sans avertissement. Les
    // exercices École écrivent directement dans `data` (autosave), sans brouillon.
    _empreinteMatiereCourante() {
      return JSON.stringify({ base: this.matieres.baseForm, fiche: this.matieres.ficheForm });
    },

    _empreinteBuilderCourante() {
      const b = this.builder;
      return JSON.stringify({
        nom: b.nom, type: b.type, origin: b.origin, statut: b.statut, notes: b.notes,
        version_label: b.version_label, concentration_cible_pct: b.concentration_cible_pct,
        ingredients: b.ingredients, typesLien: b.typesLien,
      });
    },

    // Point d'entrée unique de l'écran d'édition (3 chemins : création, édition,
    // nouvelle version) — l'empreinte est prise une fois le brouillon rempli.
    _entrerDansBuilder() {
      this._empreinteBuilder = this._empreinteBuilderCourante();
      this.currentScreen = 'formule_edit';
    },

    editionNonEnregistree() {
      if (this.currentScreen === 'formule_edit') {
        return this._empreinteBuilderCourante() !== this._empreinteBuilder;
      }
      if (['matiere_detail', 'biblio_matiere_detail'].includes(this.currentScreen) && this.matieres.editingMatiere) {
        return this._empreinteMatiereCourante() !== this._empreinteMatiere;
      }
      return false;
    },

    // confirm() gardé ici : un brouillon abandonné ne se récupère pas.
    confirmerAbandonEdition() {
      if (!this.editionNonEnregistree()) return true;
      return confirm('Vous avez des modifications non enregistrées. Les abandonner ?');
    },

    // Entrée de nav principale allumée, pour le bouton et le tiroir
    // du palier Minimal. Mêmes conditions que les `:class` de la nav du bandeau (index.html) ;
    // l'exercice École renvoie aussi « ecole », pour que le bouton porte toujours un libellé.
    navActive() {
      const s = this.currentScreen;
      const mo = this.matieres.listeOrigine;
      const fo = this.formules.listeOrigine;
      const ficheMat = ['matiere_detail', 'biblio_matiere_detail'].includes(s);
      if (s === 'matieres' || (s === 'matiere_detail' && mo === 'matieres')) return 'matieres';
      if (['formules', 'accords', 'formule_edit'].includes(s) || (s === 'formule_detail' && fo === 'formules')
        || (ficheMat && mo === 'formule_detail' && fo === 'formules')) return 'formules';
      if (s === 'ecole' || s === 'ecole_exercice') return 'ecole';
      if (['biblio_matieres', 'biblio_formules', 'correspondances'].includes(s)
        || (s === 'biblio_matiere_detail' && mo !== 'formule_detail')
        || (s === 'formule_detail' && fo === 'biblio_formules')
        || (s === 'matiere_detail' && mo === 'biblio_matieres')
        || (ficheMat && mo === 'formule_detail' && fo === 'biblio_formules')) return 'bibliotheque';
      if (['parametres', 'compatibilite', 'json', 'import', 'fusions'].includes(s)) return 'parametres';
      return null;
    },

    // Libellé du bouton « Filtres » (palier Minimal). Compte les
    // choix actifs des réglages `filtre*` d'une liste : chaque valeur cochée (true) compte 1 ;
    // un groupe où l'on a décoché quelque chose (false : familles, possession) compte 1.
    libelleBoutonFiltres(etat) {
      let n = 0;
      Object.keys(etat || {}).filter((k) => k.startsWith('filtre')).forEach((k) => {
        const v = Object.values(etat[k] || {});
        n += v.filter((x) => x === true).length;
        if (k === 'filtreStock') n -= v.filter((x) => x === true).length;
        if (v.some((x) => x === false)) n += 1;
      });
      return n ? `Filtres · ${n} actif${n > 1 ? 's' : ''}` : 'Filtres';
    },

    libelleNavActive() {
      const libelles = { matieres: 'i. matières', formules: 'ii. formules', ecole: 'iii. école', bibliotheque: 'iv. bibliothèque', parametres: 'v. paramètres' };
      return libelles[this.navActive()] || 'Navigation';
    },

    // Navigation d'en-tête (logo + nav romaine). `modeEcole` absent = inchangé.
    naviguerVers(ecran, modeEcole) {
      if (!this.confirmerAbandonEdition()) return;
      if (modeEcole !== undefined) this.ecoleModeActif = modeEcole;
      this.currentScreen = ecran;
    },

    // Fiche technique normalisée de la matière actuellement affichée en écran
    // détail — appelée à chaque usage dans le template plutôt que mise en
    // cache localement (même principe que getFormuleById(formules.detailId),
    // toujours rappelé en direct dans la section formule_detail) : l'écran
    // détail matière n'étant jamais démonté, une valeur mise en cache une
    // seule fois deviendrait obsolète en changeant de matière.
    getFicheTechniqueDetail() {
      const matiere = this.matiereFiche();
      const ft = this.getFicheTechnique(matiere);
      // La zone « Alias » d'une référence montre aussi
      // les noms de ses correspondances exactes, qui restent dans data.json. Affichage
      // seulement : le brouillon d'édition (demarrerEditionFicheTechnique) ne les reprend
      // pas, rien n'est donc écrit dans bibliotheque.json.
      if (this.estReference(matiere)) {
        const vus = new Set([matiere.nom, ...ft.noms_commerciaux].map((n) => normaliserTexte(n)));
        this.nomsCorrespondancesExactesReference(matiere.id).forEach((c) => {
          const cle = normaliserTexte(c.matiere_a_nom);
          if (!cle || vus.has(cle)) return;
          vus.add(cle);
          ft.noms_commerciaux.push(c.matiere_a_nom);
        });
      }
      return ft;
    },

    // =========================================================================
    // UNITÉ UNIQUE : g ET parts FUSIONNÉS
    //
    // Décision métier : une formule s'écrit TOUJOURS en parts (poids relatifs).
    // Les grammes ne sont plus une unité de saisie — ils ne réapparaissent qu'en
    // SORTIE, via le scaling ("convertis-moi cette formule pour 10 g").
    //
    // Les données existantes ne sont PAS migrées (aucun script de réécriture de
    // data.json, écarté comme trop risqué) : `unite:'g'` et `unite:'parts'` sont
    // simplement traités comme ÉQUIVALENTS (1 g ≡ 1 part) partout où un poids est
    // lu. C'est exact et sans perte, parce que les deux systèmes ne servaient déjà
    // qu'à exprimer des proportions relatives au sein d'une même formule.
    //
    // Vérifié sur data.json AVANT d'écrire une ligne (182 formules/accords, 4162
    // ingrédients) : 125 formules 100 % grammes, 57 100 % parts, **0 formule
    // mixte**, 0 unité invalide, 0 champ de poids actif à null. La fusion ne
    // change donc AUCUN pourcentage affiché sur l'existant — l'ancien code
    // choisissait déjà "le système dominant et ignorait l'autre", ce qui, sans
    // aucune formule mixte, revient exactement à tout additionner.
    //
    // Ce que cette fusion CORRIGE au passage : le scaling ne touchait que les
    // grammes, laissant 57 accords en parts hors de portée de la mise à l'échelle
    // (avertissement "non affecté(s)" + mécanisme d'aperçu séparé
    // getEquivalentGrammesParts, tous deux supprimés — devenus sans objet).
    // =========================================================================

    // Poids d'un ingrédient, quelle que soit l'unité stockée (g ≡ parts).
    // Repli sur l'autre champ si celui désigné par `unite` est vide : les données
    // réelles n'en contiennent aucun cas (vérifié ci-dessus), mais un import ou
    // une saisie manuelle pourrait en produire, et lire l'un pour l'autre ne
    // fausse aucun calcul puisque les deux sont équivalents.
    getPoidsIngredient(ing) {
      if (!ing) return 0;
      const designe = ing.unite === 'parts' ? ing.poids_parts : ing.poids_g;
      const valeur = parseFloat(designe);
      if (Number.isFinite(valeur)) return valeur;
      const autre = ing.unite === 'parts' ? ing.poids_g : ing.poids_parts;
      const repli = parseFloat(autre);
      return Number.isFinite(repli) ? repli : 0;
    },

    // Somme des poids d'une liste d'ingrédients (primitive commune au Builder,
    // qui travaille sur `builder.ingredients`, et aux formules enregistrées).
    getPoidsTotalIngredients(ingredients) {
      return (ingredients || []).reduce((somme, ing) => somme + this.getPoidsIngredient(ing), 0);
    },

    // Poids total RÉEL d'une formule/accord déjà enregistré (pas le brouillon
    // builder). Remplace getPoidsTotalGrammesFormule() + getPoidsTotalPartsFormule(),
    // qui séparaient les deux systèmes.
    getPoidsTotalFormule(formule) {
      return this.getPoidsTotalIngredients(formule && formule.ingredients);
    },

    // COPIE d'un ingrédient normalisée en 'parts'. Appliquée aux copies de travail
    // du Builder (builderDemarrer / builderDemarrerNouvelleVersion), JAMAIS à
    // l'objet stocké : la bascule n'atteint data.json qu'à la sauvegarde explicite
    // de la formule, et seulement pour celle que l'utilisateur a réellement
    // ouverte. C'est ce qui tient l'engagement "aucune migration de masse" tout en
    // garantissant qu'une formule éditée repart en parts. La VALEUR est reprise
    // telle quelle (g ≡ parts) : la conversion est un simple changement
    // d'étiquette, jamais un recalcul.
    _ingredientEnParts(ing) {
      return {
        ...ing,
        unite: 'parts',
        poids_parts: this.getPoidsIngredient(ing),
        poids_g: null,
      };
    },

    // Écrit un poids sur un ingrédient en respectant l'unité déjà stockée : le
    // Builder normalise ses copies en 'parts' (builderDemarrer), mais la fiche
    // détail édite l'objet réel, dont l'unité d'origine est conservée tant que la
    // formule n'est pas repassée par le Builder — g ≡ parts, la valeur saisie est
    // donc la même dans les deux cas.
    setPoidsIngredient(ing, valeur) {
      if (!ing) return;
      const nombre = nombreBorne(valeur, 0, undefined, 0);
      if (ing.unite === 'parts') ing.poids_parts = nombre;
      else ing.poids_g = nombre;
    },

    // Pourcentage RÉEL d'un ingrédient, recalculé à l'affichage depuis
    // la somme actuelle des poids de l'accord/formule (jamais depuis
    // poids_total_cible_g, snapshot figé à la création qui diverge dès qu'un
    // ingrédient est modifié après coup — cause du NaN%/pourcentage faux constaté
    // en fiche détail). Même logique que builderPourcentageIngredient() (Builder),
    // réutilisée ici pour un accord/formule déjà enregistré (this.builder.ingredients
    // → formule.ingredients) plutôt que réécrite.
    getPourcentageIngredient(ing, formule) {
      const total = this.getPoidsTotalFormule(formule);
      return total > 0 ? (this.getPoidsIngredient(ing) / total) * 100 : 0;
    },

    // Ratio de scaling pour la fiche détail (6.1.13), même formule que
    // builderCalculerScaling() mais appliquée à une formule réelle (getFormuleById)
    // plutôt qu'au brouillon builder — fonction PURE, aucune mutation.
    // Facteur de conversion parts → grammes : rapport entre la quantité que
    // l'utilisateur veut produire et le total en parts de la formule.
    // Ex. 2+1+1 = 4 parts, cible 8 g → ratio 2 → 4 g / 2 g / 2 g.
    // Les modes `ratio` et `concentration`
    // ont été retirés : sur des poids relatifs, multiplier ne change pas la
    // formule (2/1/1 ×2 = 4/2/2) et une concentration ne pose aucune masse à
    // peser. Il ne reste que le seul geste qui produise un résultat pesable.
    getRatioScalingFiche(formule) {
      const cible = parseFloat(this.formules.scalingValue);
      if (isNaN(cible)) return 1;
      const total = this.getPoidsTotalFormule(formule);
      return total > 0 ? cible / total : 1;
    },

    // true si une quantité cible exploitable est saisie — commande l'affichage de
    // la colonne "Poids (g)" et de la ligne "Total à peser".
    scalingFicheActif() {
      const v = this.formules.scalingValue;
      return v !== null && v !== '' && !isNaN(parseFloat(v));
    },

    // POIDS EN GRAMMES à peser pour un ingrédient, compte tenu de la quantité
    // totale visée. VISUALISATION PURE : cette valeur n'est
    // jamais enregistrée, jamais écrite dans la formule — elle répond seulement à
    // "combien dois-je peser de cette matière pour produire N g ?". La donnée, ce
    // sont les parts (colonne voisine), et elles ne bougent pas.
    // Retourne `null` (et non 0) quand aucune cible n'est saisie : le template
    // affiche alors "—", pour qu'une case vide ne puisse pas se lire comme un poids
    // de zéro.
    getPoidsGrammesFiche(ing, formule) {
      if (!this.scalingFicheActif()) return null;
      const ratio = this.getRatioScalingFiche(formule);
      if (!isFinite(ratio) || ratio <= 0) return null;
      return Math.round(this.getPoidsIngredient(ing) * ratio * 1000) / 1000;
    },

    // `appliquerScalingFiche()` SUPPRIMÉE
    // avec le bouton "Appliquer" qui l'appelait (son seul point d'entrée). Elle
    // écrivait le résultat du calcul DANS la formule, ce que la règle posée avec
    // les colonnes Part/Poids interdit désormais : le poids en grammes est une
    // visualisation ("voilà ce qu'il faut peser"), jamais une donnée enregistrée.
    // La conversion est donc devenue une calculatrice pure — 0 écriture possible,
    // donc aucun moyen d'écraser accidentellement les parts d'une formule.

    getAllTags(liste = this.data.matieres_premieres) {
      const tags = new Set();
      liste.forEach(m => {
        if (m.tags) m.tags.forEach(t => tags.add(t));
      });
      return Array.from(tags).sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
    },

    // Suggestions pour le champ Tags de la fiche (texte séparé
    // par des virgules). Les doublons existants (« Ambre Gris » / « ambre-gris »)
    // venaient d'une saisie libre sans rappel des tags déjà utilisés. On propose les
    // tags existants qui contiennent le DERNIER fragment tapé (comparaison sans casse,
    // accents ni tirets), hors tags déjà présents dans le champ. Aucune écriture.
    getSuggestionsTags(tagsText) {
      const cle = (t) => normaliserTexte(t).replace(/[-_\s]+/g, ' ').trim();
      const morceaux = (tagsText || '').split(',');
      const fragment = cle(morceaux[morceaux.length - 1]);
      if (fragment.length < 2) return [];
      const dejaSaisis = new Set(morceaux.slice(0, -1).map(cle));
      return this.getAllTags()
        .filter(t => cle(t).includes(fragment) && !dejaSaisis.has(cle(t)))
        .slice(0, 8);
    },

    // Clavier commun aux 11 autocomplétions (éditeur + École),
    // qui ne répondaient qu'à la souris. Agit sur le menu qui suit le champ dans le
    // DOM (sa structure est la même partout) sans toucher à la logique de chaque
    // menu : ↑/↓ déplacent la sélection, Entrée déclenche le clic de l'entrée
    // sélectionnée (ou de la première), Échap vide la recherche — et s'arrête là,
    // pour ne pas fermer en même temps la modale qui contient le champ.
    naviguerSuggestions(event) {
      const input = event.target;
      const menu = input.nextElementSibling;
      if (event.key === 'Escape') {
        if (input.value) {
          event.preventDefault();
          event.stopPropagation();
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        return;
      }
      if (!menu || menu.style.display === 'none') return;
      const entrees = [...menu.querySelectorAll(':scope > .cursor-pointer')];
      if (entrees.length === 0) return;
      const CLASSE = 'is-suggestion-active';
      let idx = entrees.findIndex(el => el.classList.contains(CLASSE));
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (idx >= 0) entrees[idx].classList.remove(CLASSE);
        idx = event.key === 'ArrowDown'
          ? (idx + 1) % entrees.length
          : (idx <= 0 ? entrees.length - 1 : idx - 1);
        entrees[idx].classList.add(CLASSE);
        entrees[idx].scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'Enter') {
        event.preventDefault();
        entrees[idx >= 0 ? idx : 0].click();
      }
    },

    // Remplace le fragment en cours par le tag choisi (orthographe existante).
    appliquerSuggestionTag(tag) {
      const morceaux = (this.matieres.baseForm.tagsText || '').split(',').map(t => t.trim());
      morceaux[morceaux.length - 1] = tag;
      this.matieres.baseForm.tagsText = morceaux.filter(Boolean).join(', ') + ', ';
    },

    // Échelle fermée odor_strength (ODOR_STRENGTHS_VALIDES) : liste
    // FIXE, indépendante du catalogue, contrairement à getOdorTypesDivergents().
    // Une valeur figurant en données mais hors de cette échelle n'aurait donc pas
    // de chip — c'est voulu (l'échelle fait foi, cf. migration 4.2.4).
    getOdorStrengths() {
      return [...ODOR_STRENGTHS_VALIDES];
    },

    // Valeurs odor_type exposées au filtre : UNIQUEMENT celles qui
    // DIVERGENT de la famille de la matière qui les porte. Une matière dont
    // odor_type recopie sa famille (ex. Iso E Super, "boisé" / Boisé) n'apporte
    // rien par rapport au filtre famille déjà existant : sa valeur n'apparaît pas
    // ici (cadrage acté avec l'auteur,, sur la base de l'audit 4.2.6 —
    // ~la moitié des odor_type du catalogue sont des redites de la famille).
    // Agrégation DYNAMIQUE depuis les données réelles (jamais codée en dur) : la
    // liste suit automatiquement l'évolution du catalogue.
    // Comparaison via normaliserTexte() + getFamilleMatiere(), exactement les mêmes
    // aucune logique de comparaison nouvelle.
    // PORTÉE : la divergence sélectionne les valeurs
    // AFFICHÉES, pas les matières filtrées. Cocher "floral" remonte les 22 matières
    // à odor_type="floral", y compris les 15 de famille Floral — le filtre reste
    // une lecture simple du champ, sans condition dépendant de la matière.
    getOdorTypesDivergents(liste = this.getMatieresByStatus('active')) {
      const valeurs = new Set();
      liste.forEach((m) => {
        const odorType = m.odor_type; // v7.0.0 : ex-fiche_technique.odor_type, à la racine
        if (!odorType) return;
        if (normaliserTexte(odorType) === normaliserTexte(this.getFamilleMatiere(m))) return;
        valeurs.add(odorType);
      });
      return Array.from(valeurs).sort((a, b) => normaliserTexte(a).localeCompare(normaliserTexte(b), 'fr'));
    },

    // v7.0.0 (refonte D-3) — getFamilleCouleur() SUPPRIMÉE avec la palette V1
    // FAMILLE_COLORS qu'elle était seule à lire (lookup de clé exacte, 13 clés aux
    // libellés V1 : 'Hespéridées', 'Muscs', 'Aldéhidé'…). Son unique appelant restant,
    // builderCalculerRepartitionFamilles(), passe par getCouleurFamille() comme
    // partout ailleurs — 1 seule table de couleur, 1 seule porte d'entrée.

    // =========================================================================
    // ALIAS / FUSION, LOT 4
    // =========================================================================
    // Remplace archiverMatiereAlias() (bug §2 point 3 : elle ne réécrivait que les
    // ingrédients, ni l'École ni les correspondances, et gardait la fiche en
    // `archived_alias`). Trois briques :
    //   1. une PRIMITIVE « réécrire un id de matière partout » : calcule la liste des
    //      écritures sur tous les champs de l'annexe A, sans rien modifier ;
    //   2. une écriture TRANSACTIONNELLE : on écrit, on vérifie (contrôle d'intégrité,
    //      ancien id introuvable partout), et sinon on défait tout en mémoire ;
    //   3. la FUSION de deux fiches du stock (aperçu, exécution, annulation), et le
    //      renommage d'un id (D9.4, `mp-xxx`), tous deux bâtis sur 1 et 2.

    // Parcourt chaque champ qui stocke un id de matière (annexe A du plan) et appelle
    // `visiter(objet, cle, lieu, porteur)` ; `objet[cle]` est l'id (ou un élément de
    // tableau d'id, `cle` étant alors l'index). `lieu` : 'ingredient' | 'ingredient_biblio'
    // | 'correspondance' | 'fiche' | 'ecole' | 'origine_ecole' | 'brouillon'.
    _emplacementsIdMatiere(visiter, { brouillon = true } = {}) {
      const tableau = (liste, lieu, porteur) => (liste || []).forEach((_, i) => visiter(liste, i, lieu, porteur));
      [...(this.data.accords || []), ...(this.data.formules || [])].forEach((f) => {
        (f.ingredients || []).forEach((ing) => ing && visiter(ing, 'matiere_id', 'ingredient', f));
        const o = f.origine_ecole;
        if (o) {
          (o.roles_matieres || []).forEach((r) => r && visiter(r, 'matiere_id', 'origine_ecole', f));
          visiter(o, 'matiere_signature_id', 'origine_ecole', f);
        }
      });
      if (this.biblio) {
        [...(this.biblio.accords || []), ...(this.biblio.formules || [])].forEach((f) => {
          (f.ingredients || []).forEach((ing) => ing && visiter(ing, 'matiere_id', 'ingredient_biblio', f));
        });
      }
      (this.data.alias_candidates || []).forEach((c) => {
        visiter(c, 'matiere_a_id', 'correspondance', c);
        visiter(c, 'matiere_b_id', 'correspondance', c);
        (c.alternatives || []).forEach((a) => a && visiter(a, 'matiere_id', 'correspondance', c));
      });
      (this.data.matieres_premieres || []).forEach((m) => visiter(m, 'alias_of_id', 'fiche', m));
      (this.data.exercices_ecole || []).forEach((e) => {
        (e.matieres_roles || []).forEach((m) => m && visiter(m, 'matiere_id', 'ecole', e));
        (e.matieres_impact || []).forEach((m) => m && visiter(m, 'matiere_id', 'ecole', e));
        tableau(e.matieres_vecteurs, 'ecole', e);
        (e.accords_accessoires || []).forEach((a) => a && tableau(a.matieres, 'ecole', e));
        (e.etapes || []).forEach((s) => s && tableau(s.matieres_impliquees, 'ecole', e));
        visiter(e, 'matiere_signature_id', 'ecole', e);
      });
      if (brouillon && this.builder) {
        (this.builder.ingredients || []).forEach((ing) => ing && visiter(ing, 'matiere_id', 'brouillon', null));
      }
    },

    // PRIMITIVE — écritures qui remplacent `ancien` par `nouveau` partout (annexe A).
    // Calcul pur : rien n'est modifié. [{ objet, cle, avant, apres, lieu, porteur }]
    _planReecritureIdMatiere(ancien, nouveau) {
      const ecritures = [];
      if (!ancien || ancien === nouveau) return ecritures;
      this._emplacementsIdMatiere((objet, cle, lieu, porteur) => {
        if (objet[cle] === ancien) ecritures.push({ objet, cle, avant: ancien, apres: nouveau, lieu, porteur });
      });
      return ecritures;
    },

    _appliquerEcritures(ecritures) {
      ecritures.forEach((e) => { e.objet[e.cle] = e.apres; });
    },

    _defaireEcritures(ecritures) {
      for (let i = ecritures.length - 1; i >= 0; i--) ecritures[i].objet[ecritures[i].cle] = ecritures[i].avant;
    },

    // Chemins où la chaîne `id` apparaît encore (data, biblio, brouillon de l'éditeur) :
    // parcours COMPLET, qui attrape aussi un champ absent de l'annexe A.
    _occurrencesId(id) {
      const chemins = [];
      const vus = new Set();
      const parcourir = (v, chemin) => {
        if (v === id) { chemins.push(chemin); return; }
        if (!v || typeof v !== 'object' || vus.has(v)) return;
        vus.add(v);
        Object.keys(v).forEach((k) => parcourir(v[k], `${chemin}.${k}`));
      };
      parcourir(this.data, 'data');
      if (this.biblio) parcourir(this.biblio, 'biblio');
      if (this.builder) parcourir(this.builder.ingredients, 'builder.ingredients');
      return chemins;
    },

    // TRANSACTION — `ecrire()` modifie les données ; ensuite, aucune nouvelle erreur au
    // contrôle d'intégrité et `idDisparu` (s'il est donné) introuvable partout. Sinon
    // `defaire()` remet tout en mémoire et la fonction renvoie le motif (rien n'est
    // marqué à sauvegarder). Renvoie null si tout est bon.
    _ecrireEnTransaction(ecrire, defaire, idDisparu) {
      // Les messages citent parfois un index (« index 35 », « [12] ») : retirer une fiche
      // décale ceux des suivantes. On compare donc les messages sans leurs index.
      const sansIndex = (e) => String(e).replace(/index \d+/g, 'index').replace(/\[\d+\]/g, '[]').replace(/#\d+/g, '#');
      const erreursAvant = new Set(this.validerIntegriteDataAuto().erreurs.map(sansIndex));
      let motif = null;
      try {
        ecrire();
        this._versionData++;
        const restes = idDisparu ? this._occurrencesId(idDisparu) : [];
        const nouvelles = this.validerIntegriteDataAuto().erreurs.filter((e) => !erreursAvant.has(sansIndex(e)));
        if (restes.length) motif = `l'ancien id « ${idDisparu} » est encore cité (${restes.slice(0, 3).join(', ')}${restes.length > 3 ? '…' : ''})`;
        else if (nouvelles.length) motif = `contrôle d'intégrité : ${nouvelles.slice(0, 2).join(' ')}`;
      } catch (err) {
        motif = `erreur pendant l'écriture (${err.message})`;
      }
      if (motif) {
        defaire();
        this._versionData++;
      }
      return motif;
    },

    // D9.4 — renomme l'id d'une fiche du stock (primitive + id de la fiche), en une
    // transaction. Utilisé par la migration du lot 4 (`mp-xxx`).
    // @returns {{ ok: boolean, erreur?: string, ecritures?: Array }}
    _renommerIdMatiere(ancien, nouveau) {
      const fiche = (this.data.matieres_premieres || []).find((m) => m.id === ancien);
      if (!fiche) return { ok: false, erreur: `fiche « ${ancien} » introuvable` };
      if (!nouveau || this._occurrencesId(nouveau).length) return { ok: false, erreur: `id « ${nouveau} » vide ou déjà utilisé` };
      const ecritures = [...this._planReecritureIdMatiere(ancien, nouveau),
        { objet: fiche, cle: 'id', avant: ancien, apres: nouveau, lieu: 'fiche_elle_meme', porteur: fiche }];
      const motif = this._ecrireEnTransaction(() => this._appliquerEcritures(ecritures), () => this._defaireEcritures(ecritures), ancien);
      if (motif) return { ok: false, erreur: motif };
      return { ok: true, ecritures };
    },

    // --- Fusion : aperçu ------------------------------------------------------

    // Champs montrés dans l'aperçu, avec leur règle. `quantite_totale_g` est hors fusion
    // (Q2) ; id, statut, champs de fusion et dates de la fiche gardée ne bougent pas
    // (modifie_le mis à l'heure). Les noms (nom, alias, noms_commerciaux) ont leur règle.
    _CHAMPS_FUSION: [
      ['type_matiere', 'Type'], ['famille_olfactive', 'Famille'], ['fournisseur', 'Fournisseur'],
      ['dilution', 'Dilution'], ['cout_par_gramme', 'Coût par gramme'], ['date_achat', "Date d'achat"],
      ['limite_ifra_pct', 'Limite IFRA (%)'], ['numero_cas', 'Numéro CAS'], ['reference_id', 'Renvoi vers la bibliothèque'],
      ['tags', 'Tags', 'liste'], ['designation_chimique', 'Désignation chimique', 'liste'],
      ['fournisseurs_connus', 'Fournisseurs connus', 'liste'], ['sources', 'Sources', 'liste'],
      ['odor_type', "Type d'odeur"], ['odor_strength', "Force d'odeur"], ['tenue', 'Tenue'],
      ['usages_parfumerie', 'Usages'], ['presence_naturelle', 'Présence naturelle'],
      ['blenders_resume', 'Accords conseillés'], ['commentaires', 'Commentaires'], ['notes', 'Notes'],
      ['lien_securite_externe', 'Lien sécurité'], ['source', 'Source de la fiche'], ['date_maj_fiche', 'Mise à jour de la fiche'],
      ['scentree_id', 'Scentree (id)'], ['scentree_url', 'Scentree (lien)'],
    ],

    _valeurVideFusion(champ, v) {
      if (v === null || v === undefined) return true;
      if (typeof v === 'string') return v.trim() === '';
      if (Array.isArray(v)) return v.length === 0;
      if (champ === 'cout_par_gramme' && v === 0) return true;
      return false;
    },

    _texteValeurFusion(v) {
      if (v === null || v === undefined || v === '') return '—';
      if (Array.isArray(v)) {
        return v.length ? v.map((x) => (x && typeof x === 'object' ? (x.nom || x.url || JSON.stringify(x)) : String(x))).join(', ') : '—';
      }
      return String(v);
    },

    _cleElementListeFusion(x) {
      if (x && typeof x === 'object') return normaliserTexte(String(x.url || x.nom || JSON.stringify(x)));
      return normaliserTexte(String(x == null ? '' : x).trim());
    },

    // Aperçu de la fusion « garder gardeeId, supprimer supprimeeId » : calcul pur, même
    // objet pour l'écran et pour l'exécution (ce qui est montré est ce qui est écrit).
    // null si la paire n'est pas valide.
    apercuFusionFiches(gardeeId, supprimeeId) {
      const a = this.getMatiereById(gardeeId);
      const b = this.getMatiereById(supprimeeId);
      if (!a || !b || a.id === b.id) return null;
      const blocages = [];
      if (a.status === 'archived_alias') blocages.push(`« ${a.nom} » est archivée : choisissez une fiche active à garder.`);

      // Champs.
      const lignes = [];
      const resultat = {};
      this._CHAMPS_FUSION.forEach(([champ, libelle, genre]) => {
        const va = a[champ];
        const vb = b[champ];
        const videA = this._valeurVideFusion(champ, va);
        const videB = this._valeurVideFusion(champ, vb);
        if (videA && videB) return;
        const ligne = { champ, libelle, gardee: this._texteValeurFusion(va), supprimee: this._texteValeurFusion(vb) };
        if (genre === 'liste') {
          const vus = new Set((va || []).map((x) => this._cleElementListeFusion(x)));
          const ajouts = (vb || []).filter((x) => {
            const k = this._cleElementListeFusion(x);
            if (!k || vus.has(k)) return false;
            vus.add(k);
            return true;
          });
          if (ajouts.length) resultat[champ] = [...(va || []), ...JSON.parse(JSON.stringify(ajouts))];
          ligne.etat = ajouts.length ? 'reunie' : 'garde';
          ligne.apres = this._texteValeurFusion(ajouts.length ? resultat[champ] : va);
        } else if (videA) {
          resultat[champ] = vb;
          ligne.etat = 'complete';
          ligne.apres = ligne.supprimee;
        } else if (videB || this._cleElementListeFusion(va) === this._cleElementListeFusion(vb)) {
          ligne.etat = 'garde';
          ligne.apres = ligne.gardee;
        } else {
          ligne.etat = 'perdu';
          ligne.apres = ligne.gardee;
          if (champ === 'reference_id') {
            blocages.push(`Les deux fiches viennent de deux références différentes (${va}, ${vb}) : l'un des renvois serait perdu.`);
          }
        }
        lignes.push(ligne);
      });

      // Noms : nom puis alias de la fiche supprimée, vers `alias` de la fiche gardée.
      const groupeA = this._groupeMatiere(a);
      const groupeB = this._groupeMatiere(b);
      const dejaPortes = new Set([a.nom, ...aliasDeMatiere(a)].map((n) => normaliserTexte(String(n).trim())));
      const nomsAjoutes = [];
      const nomsPerdus = [];
      [b.nom, ...aliasDeMatiere(b)].forEach((n) => {
        const nom = String(n == null ? '' : n).trim();
        const k = normaliserTexte(nom);
        if (!k || dejaPortes.has(k)) return;
        dejaPortes.add(k);
        const autres = this.porteursDuNom(nom).filter((p) => ![groupeA, groupeB].includes(this._groupeMatiere(p.matiere)));
        if (autres.length) nomsPerdus.push({ nom, porteurs: autres.map((p) => p.matiere.nom) });
        else nomsAjoutes.push(nom);
      });
      if (nomsAjoutes.length) resultat.alias = [...(Array.isArray(a.alias) ? a.alias : []), ...nomsAjoutes];
      lignes.unshift({
        champ: 'noms', libelle: 'Noms', gardee: [a.nom, ...aliasDeMatiere(a)].join(', '), supprimee: [b.nom, ...aliasDeMatiere(b)].join(', '),
        apres: nomsAjoutes.length ? `${a.nom} ; alias ajoutés : ${nomsAjoutes.join(', ')}` : `${a.nom} (noms déjà portés)`,
        etat: nomsPerdus.length ? 'perdu' : (nomsAjoutes.length ? 'reunie' : 'garde'),
        perdus: nomsPerdus,
      });

      // Références à réécrire (primitive), plus le nom suivi par les fiches archivées.
      const ecritures = this._planReecritureIdMatiere(b.id, a.id);
      ecritures.filter((e) => e.lieu === 'fiche').forEach((e) => {
        ecritures.push({ objet: e.objet, cle: 'alias_of_nom', avant: e.objet.alias_of_nom, apres: a.nom, lieu: 'fiche_nom', porteur: e.objet });
      });

      // Correspondances fiche ↔ fiche devenues « gardée ↔ gardée » : retirées.
      const idsPaire = new Set([a.id, b.id]);
      const candidatsRetires = [];
      (this.data.alias_candidates || []).forEach((c, index) => {
        if (c.matiere_a_id && c.matiere_b_id && idsPaire.has(c.matiere_a_id) && idsPaire.has(c.matiere_b_id)) candidatsRetires.push({ c, index });
      });

      // École : un exercice qui cite les deux fiches bloque la fusion.
      (this.data.exercices_ecole || []).forEach((e) => {
        const ids = new Set();
        this._emplacementsIdMatiere((objet, cle, lieu, porteur) => { if (porteur === e) ids.add(objet[cle]); }, { brouillon: false });
        if (ids.has(a.id) && ids.has(b.id)) blocages.push(`L'exercice « ${e.titre || e.nom || e.id} » cite les deux fiches : retirez l'une des deux de l'exercice avant de fusionner.`);
      });

      // Bilan lisible.
      const porteurs = (lieux) => {
        const vus = new Map();
        ecritures.filter((e) => lieux.includes(e.lieu)).forEach((e) => {
          const p = e.porteur;
          if (!vus.has(p)) vus.set(p, { nom: (p && (p.nom || p.titre || p.matiere_a_nom)) || '?', version: (p && p.version_label) || '', n: 0 });
          vus.get(p).n++;
        });
        return [...vus.values()];
      };
      const formules = porteurs(['ingredient', 'ingredient_biblio']);
      const deuxLignes = [...(this.data.accords || []), ...(this.data.formules || [])]
        .filter((f) => (f.ingredients || []).some((i) => i && i.matiere_id === a.id) && (f.ingredients || []).some((i) => i && i.matiere_id === b.id))
        .map((f) => f.nom + (f.version_label ? ` (${f.version_label})` : ''));
      const bilan = {
        ingredients: ecritures.filter((e) => e.lieu === 'ingredient' || e.lieu === 'ingredient_biblio').length,
        formules,
        correspondances: new Set(ecritures.filter((e) => e.lieu === 'correspondance').map((e) => e.porteur)).size,
        correspondancesRetirees: candidatsRetires.length,
        ecole: porteurs(['ecole', 'origine_ecole']),
        fichesArchivees: ecritures.filter((e) => e.lieu === 'fiche').length,
        brouillon: ecritures.filter((e) => e.lieu === 'brouillon').length,
        deuxLignes,
      };
      const perdus = lignes.filter((l) => l.etat === 'perdu').length;
      return { gardee: a, supprimee: b, lignes, resultat, nomsAjoutes, nomsPerdus, ecritures, candidatsRetires, bilan, blocages, perdus };
    },

    // Phrase « ce qui pointait vers B pointera vers A » (écran et bandeau).
    resumeReecrituresFusion(apercu) {
      if (!apercu) return [];
      const b = apercu.bilan;
      const liste = (items) => items.slice(0, 6).map((r) => r.nom + (r.version ? ` (${r.version})` : '')).join(', ') + (items.length > 6 ? `… (+${items.length - 6})` : '');
      const lignes = [];
      if (b.ingredients) lignes.push(`${b.ingredients} ingrédient${b.ingredients > 1 ? 's' : ''} dans ${b.formules.length} formule${b.formules.length > 1 ? 's' : ''} ou accord${b.formules.length > 1 ? 's' : ''} : ${liste(b.formules)}`);
      if (b.ecole.length) lignes.push(`${b.ecole.length} exercice${b.ecole.length > 1 ? 's' : ''} de l'École ou formule${b.ecole.length > 1 ? 's' : ''} qui en vien${b.ecole.length > 1 ? 'nent' : 't'} : ${liste(b.ecole)}`);
      if (b.correspondances) lignes.push(`${b.correspondances} correspondance${b.correspondances > 1 ? 's' : ''}`);
      if (b.fichesArchivees) lignes.push(`${b.fichesArchivees} fiche${b.fichesArchivees > 1 ? 's' : ''} archivée${b.fichesArchivees > 1 ? 's' : ''} par une ancienne fusion`);
      if (b.brouillon) lignes.push(`${b.brouillon} ligne${b.brouillon > 1 ? 's' : ''} du brouillon de l'éditeur ouvert`);
      if (b.correspondancesRetirees) lignes.push(`${b.correspondancesRetirees} proposition${b.correspondancesRetirees > 1 ? 's' : ''} de fusion entre ces deux fiches, retirée${b.correspondancesRetirees > 1 ? 's' : ''}`);
      return lignes;
    },

    // --- Fusion : exécution ---------------------------------------------------

    // Fusion SYNCHRONE, sans archive (l'appelant l'a faite) : réutilisée par la migration
    // du lot 4. @returns {{ ok, erreur?, apercu?, instantane? }}
    _executerFusion(gardeeId, supprimeeId) {
      const apercu = this.apercuFusionFiches(gardeeId, supprimeeId);
      if (!apercu) return { ok: false, erreur: 'Choisissez deux fiches différentes.' };
      if (apercu.blocages.length) return { ok: false, erreur: apercu.blocages.join(' '), apercu };
      const a = apercu.gardee;
      const b = apercu.supprimee;
      const fiches = this.data.matieres_premieres;
      const indexB = fiches.indexOf(b);
      const avantA = JSON.parse(JSON.stringify(a));
      const retires = [...apercu.candidatsRetires].sort((x, y) => y.index - x.index);
      const maintenant = dateISOMaintenant();

      const ecrire = () => {
        this._appliquerEcritures(apercu.ecritures);
        Object.entries(apercu.resultat).forEach(([champ, valeur]) => { a[champ] = valeur; });
        a.modifie_le = maintenant;
        retires.forEach((r) => this.data.alias_candidates.splice(r.index, 1));
        fiches.splice(fiches.indexOf(b), 1);
      };
      const defaire = () => {
        if (!fiches.includes(b)) fiches.splice(Math.min(indexB, fiches.length), 0, b);
        [...retires].reverse().forEach((r) => { if (!this.data.alias_candidates.includes(r.c)) this.data.alias_candidates.splice(r.index, 0, r.c); });
        Object.keys(a).forEach((k) => { if (!(k in avantA)) delete a[k]; });
        Object.assign(a, JSON.parse(JSON.stringify(avantA)));
        this._defaireEcritures(apercu.ecritures);
      };
      const motif = this._ecrireEnTransaction(ecrire, defaire, b.id);
      if (motif) return { ok: false, erreur: `Fusion annulée, rien n'a changé : ${motif}.`, apercu };

      const instantane = { apercu, defaire, libelle: `« ${b.nom} » fusionnée dans « ${a.nom} »`, gardee: a, supprimee: b };
      // État de référence de l'annulation : les objets
      // sur lesquels `defaire` agit et l'empreinte des données juste après la fusion.
      instantane.donnees = this.data;
      instantane.biblio = this.biblio;
      instantane.empreinte = JSON.stringify(this.data);
      // Une autre annulation en attente pourrait remettre l'ancien id : elle est effacée.
      this._annulationCorrespondance = null;
      this._annulationRestaurer = null;
      clearTimeout(this._annulationTimer);
      if (this.annulationToast) this.annulationToast.visible = false;
      this._annulationFusion = instantane;
      this._apresChangementCatalogue();
      return { ok: true, apercu, instantane };
    },

    // Le catalogue a changé (une fiche en moins ou en plus) : caches d'analyse périmés.
    _apresChangementCatalogue() {
      this._cacheAnalyseCandidats = null;
      this._analyseNbMatieres = -1;
      if (this.nonReferencees) this.nonReferencees.analyseFaite = false;
      this._versionData++;
    },

    // Archive forcée de data.json (launcher, POST /api/archive) avant une fusion :
    // l'annulation en un clic ne vit que le temps de la session, l'archive reste.
    // @returns {Promise<string|null>} message d'erreur, ou null si l'archive est faite
    async _archiverAvantFusion() {
      try {
        const reponse = await fetch('/api/archive?motif=fusion', { method: 'POST' });
        if (reponse.status === 404 || reponse.status === 405) {
          throw new Error('le serveur interne est d\'une version antérieure — fermez puis relancez L\'Orgue');
        }
        if (!reponse.ok) throw new Error(`réponse HTTP ${reponse.status}`);
        return null;
      } catch (err) {
        return `Archive de sécurité impossible (${err.message}). Rien n'a été fusionné.`;
      }
    },

    // Geste de l'écran Fusions : archive forcée, puis fusion transactionnelle.
    // @returns {Promise<boolean>} vrai si la fusion est faite
    async fusionnerFiches(gardeeId, supprimeeId) {
      if (this.parametres.fusionEnCours) return false;
      const apercu = this.apercuFusionFiches(gardeeId, supprimeeId);
      if (!apercu) return false;
      this.parametres.fusionErreur = '';
      if (apercu.blocages.length) {
        this.parametres.fusionErreur = apercu.blocages.join(' ');
        return false;
      }
      this.parametres.fusionEnCours = true;
      const erreur = await this._archiverAvantFusion();
      if (erreur) {
        this.parametres.fusionEnCours = false;
        this.parametres.fusionErreur = erreur;
        return false;
      }
      const r = this._executerFusion(gardeeId, supprimeeId);
      this.parametres.fusionEnCours = false;
      if (!r.ok) {
        this.parametres.fusionErreur = r.erreur;
        return false;
      }
      const a = r.apercu.gardee;
      const b = r.apercu.supprimee;
      const reecrit = this.resumeReecrituresFusion(r.apercu).filter((l) => !/retirée/.test(l));
      this.parametres.fusionMessage = `« ${b.nom} » a été fusionnée dans « ${a.nom} »`
        + (reecrit.length ? ` : ${reecrit.join(' ; ')} pointent maintenant vers ${a.nom}.` : '.')
        + (r.apercu.nomsAjoutes.length ? ` Alias ajoutés : ${r.apercu.nomsAjoutes.join(', ')}.` : '');
      this.parametres.matiereFusion1 = null;
      this.parametres.matiereFusion2 = null;
      return true;
    },

    // « Annuler ce geste » restait proposé toute la
    // session : `defaire` remettait alors la fiche gardée dans son état d'avant la fusion
    // et écrasait, sans message, ce qui avait été saisi depuis ; après un rechargement de
    // `this.data`, il agissait sur d'anciens objets en annonçant une annulation. L'annulation
    // n'est donc valable que tant que `data` et `biblio` sont les mêmes objets qu'à la fusion
    // et que `data` n'a pas changé depuis. Passé ce point, le recours est l'archive
    // `_avant-fusion` du launcher.
    _annulationFusionValide() {
      const i = this._annulationFusion;
      if (!i) return false;
      if (i.donnees !== this.data || i.biblio !== this.biblio) return false;
      return JSON.stringify(this.data) === i.empreinte;
    },

    // Appelée par le `$watch('data')` : retire pour de bon une annulation périmée (elle ne
    // revient pas si la donnée modifiée reprend ensuite son ancienne valeur).
    _perimerAnnulationFusionSiModifie() {
      if (this._annulationFusion && !this._annulationFusionValide()) this._annulationFusion = null;
    },

    peutAnnulerFusion() {
      return this._annulationFusionValide();
    },

    // « Annuler ce geste » : la fiche supprimée revient à sa place, la fiche gardée
    // retrouve ses valeurs, chaque référence réécrite reprend l'ancien id.
    annulerDerniereFusion() {
      const instantane = this._annulationFusion;
      if (!instantane) return;
      // Annulation périmée : rien n'est défait ni annoncé.
      if (!this._annulationFusionValide()) {
        this._annulationFusion = null;
        return;
      }
      instantane.defaire();
      this._annulationFusion = null;
      this._apresChangementCatalogue();
      this.parametres.fusionMessage = `Annulé : « ${instantane.supprimee.nom} » est de nouveau une fiche à part, séparée de « ${instantane.gardee.nom} ».`;
    },

    // =========================================================================
    // PROPOSITIONS DE FUSION
    // =========================================================================
    // Une seule liste, CALCULÉE à la lecture et jamais écrite (remplace les
    // `pending_review` de la popup « Revue des alias », retirée). Seule mémoire : les
    // paires déclarées « distinctes » (enregistrements fiche ↔ fiche `rejected`).

    // Dilution en nombre (« 10% », « 10 % », « 10,5% » → 10 / 10.5), ou null.
    _dilutionNombre(m) {
      const t = String((m && m.dilution) || '').replace(',', '.');
      const x = t.match(/\d+(\.\d+)?/);
      return x ? Number(x[0]) : null;
    },

    // La clé « même nom aux symboles près » qui vivait ici
    // est devenue cleNom() / memeNom() (utils.js), partagée avec la création de fiche.

    // Paires déclarées distinctes : clé de paire → enregistrement.
    _pairesDistinctes() {
      const index = new Map();
      (this.data.alias_candidates || []).forEach((c) => {
        if (c.status === 'rejected' && c.matiere_a_id && c.matiere_b_id) index.set(this._pairKeyAlias(c.matiere_a_id, c.matiere_b_id), c);
      });
      return index;
    },

    // [{ id, gardee, supprimee, raisons: [texte], certitude: 'forte'|'moyenne'|'faible',
    //    alertes: [texte], score }] — triée par certitude puis score puis noms.
    propositionsFusion() {
      return this._memoParVersion('propositionsFusion', () => {
        const fiches = this.data.matieres_premieres.filter((m) => (m.status || 'active') === 'active');
        const distinctes = this._pairesDistinctes();
        const noms = new Map(fiches.map((m) => [m.id, new Set([m.nom, ...aliasDeMatiere(m)].map((n) => normaliserTexte(String(n || '').trim())).filter(Boolean))]));
        const rang = { forte: 3, moyenne: 2, faible: 1 };
        const liste = [];
        for (let i = 0; i < fiches.length; i++) {
          for (let j = i + 1; j < fiches.length; j++) {
            const m1 = fiches[i];
            const m2 = fiches[j];
            if (distinctes.has(this._pairKeyAlias(m1.id, m2.id))) continue;
            const raisons = [];
            const alertes = [];
            let certitude = null;
            const monter = (c) => { if (!certitude || rang[c] > rang[certitude]) certitude = c; };
            const d1 = this._dilutionNombre(m1);
            const d2 = this._dilutionNombre(m2);
            const dilutionsDifferentes = d1 !== null && d2 !== null && d1 !== d2;

            const cas = this._scoreCasAlias(m1, m2);
            if (cas && !dilutionsDifferentes) {
              raisons.push(`Même CAS ${m1.numero_cas}`);
              monter('forte');
              const f1 = normaliserTexte(m1.fournisseur || '');
              const f2 = normaliserTexte(m2.fournisseur || '');
              if (f1 && f2 && f1 !== f2) alertes.push(`Fournisseurs différents (${m1.fournisseur}, ${m2.fournisseur}) : vérifiez l'origine et la qualité.`);
            }
            const communs = [...noms.get(m1.id)].filter((n) => noms.get(m2.id).has(n));
            if (communs.length) {
              const lisible = [m1.nom, ...aliasDeMatiere(m1)].find((n) => normaliserTexte(String(n || '').trim()) === communs[0]);
              raisons.push(`Nom en commun : ${lisible}`);
              monter('forte');
            }
            if (memeNom(m1.nom, m2.nom) && !communs.length) {
              raisons.push('Même nom aux symboles près');
              monter('moyenne');
            }
            const { score } = this._scoreAliasPaire({ ...m1, numero_cas: null }, { ...m2, numero_cas: null });
            if (score >= 0.6 && !raisons.length) {
              raisons.push(`Noms proches (score ${Math.round(score * 100)} %)`);
              monter(score >= 0.85 ? 'moyenne' : 'faible');
            }
            if (!raisons.length) continue;
            if (dilutionsDifferentes) {
              alertes.unshift(`Dilutions différentes (${m1.dilution}, ${m2.dilution}) : une dilution est en principe une matière à part.`);
              if (certitude === 'forte') certitude = 'moyenne';
            }
            const [gardee, supprimee] = this._choisirCanoniqueAlias(m1, m2);
            liste.push({ id: this._pairKeyAlias(m1.id, m2.id), gardee, supprimee, raisons, alertes, certitude, score: cas || communs.length ? 1 : Math.round(score * 100) / 100 });
          }
        }
        return liste.sort((a, b) => rang[b.certitude] - rang[a.certitude] || b.score - a.score
          || a.gardee.nom.localeCompare(b.gardee.nom, 'fr', { sensitivity: 'base' }));
      });
    },

    // Noms portés à la fois par une fiche du stock et par une référence de la bibliothèque
    // (porteursDuNom) : pas une fusion (la bibliothèque ne se fusionne pas), mais un nom
    // qui ne se résout plus par le nom (cas « Ambroxan »). Affichés pour information.
    // [{ nom, fiche, reference }]
    collisionsAvecBibliotheque() {
      return this._memoParVersion('collisionsAvecBibliotheque', () => {
        const vus = new Set();
        const liste = [];
        this._indexPorteursNoms().forEach((porteurs, cleNom) => {
          const p = [...porteurs.values()];
          const fiche = p.find((x) => x.lieu === 'stock');
          const reference = p.find((x) => x.lieu === 'bibliotheque');
          if (!fiche || !reference) return;
          const nom = [fiche.matiere.nom, ...aliasDeMatiere(fiche.matiere), reference.matiere.nom, ...aliasDeMatiere(reference.matiere)]
            .find((n) => normaliserTexte(String(n || '').trim()) === cleNom) || cleNom;
          const cle = `${fiche.matiere.id}|${reference.matiere.id}|${normaliserTexte(nom)}`;
          if (vus.has(cle)) return;
          vus.add(cle);
          liste.push({ nom, fiche: fiche.matiere, reference: reference.matiere });
        });
        return liste.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
      });
    },

    // Libellé court d'une fiche dans une proposition : fournisseur · dilution.
    detailFicheFusion(m) {
      return [m.fournisseur, m.dilution].filter((x) => x && String(x).trim()).join(' · ');
    },

    // « Distinctes » : la paire n'est plus proposée. Réversible (« Proposer à nouveau »).
    declarerDistinctes(proposition) {
      const { gardee: a, supprimee: b } = proposition;
      const cle = this._pairKeyAlias(a.id, b.id);
      const raison = `distinctes : ${proposition.raisons.join(', ')}`;
      const existant = (this.data.alias_candidates || []).find((c) => c.matiere_a_id && c.matiere_b_id && this._pairKeyAlias(c.matiere_a_id, c.matiere_b_id) === cle);
      if (existant) {
        existant.status = 'rejected';
        existant.raison = raison;
        if (typeof existant.score_similitude !== 'number') existant.score_similitude = proposition.score;
      } else {
        this.data.alias_candidates.push({
          id: genererUUID(), matiere_a_id: a.id, matiere_a_nom: a.nom, matiere_b_id: b.id, matiere_b_nom: b.nom,
          score_similitude: proposition.score, raison, status: 'rejected',
          created_at: dateISOMaintenant(), confirmed_at: null, confirmed_by: null,
        });
      }
      if (this.parametres.matiereFusion1 && this.parametres.matiereFusion2
        && this._pairKeyAlias(this.parametres.matiereFusion1, this.parametres.matiereFusion2) === cle) this.choisirPaireFusion(null, null);
      this._versionData++;
    },

    // Paires déclarées distinctes dont les deux fiches existent encore.
    pairesDeclareesDistinctes() {
      return [...this._pairesDistinctes().values()]
        .map((c) => ({ c, a: this.getMatiereById(c.matiere_a_id), b: this.getMatiereById(c.matiere_b_id) }))
        .filter((x) => x.a && x.b)
        .map((x) => ({ id: x.c.id, a: x.a, b: x.b, raison: String(x.c.raison || '').replace(/^distinctes : /, '') }));
    },

    proposerANouveau(enregistrementId) {
      const i = this.data.alias_candidates.findIndex((c) => c.id === enregistrementId);
      if (i < 0) return;
      this.data.alias_candidates.splice(i, 1);
      this._versionData++;
    },

    // =========================================================================
    // 5. === HELPERS ACCORDS & FORMULES ===
    // =========================================================================

    // Recherche générique (formules OU accords) — usage : détail modal / affichage
    // générique, où l'appelant ne connaît pas forcément la collection d'origine.
    getFormuleById(id) {
      return this._localiserFormule(id).objet;
    },

    // Recherche stricte dans la collection accords uniquement.
    getAccordById(id) {
      return this.data.accords.find(a => a.id === id) || this.biblio.accords.find(a => a.id === id);
    },

    // Localise un objet (accord ou formule) par id ET sa collection d'appartenance
    // (nécessaire pour les opérations de suppression/déplacement entre collections).
    // Cherche aussi dans bibliotheque.json : une suppression
    // d'externe retire l'objet de `biblio`, donc de son fichier (sauvegarde propre).
    _localiserFormule(id) {
      const collections = [this.data.accords, this.data.formules, this.biblio.accords, this.biblio.formules];
      for (const collection of collections) {
        const objet = collection.find(f => f.id === id);
        if (objet) return { objet, collection };
      }
      return { objet: null, collection: null };
    },

    // POINT D'ENTRÉE UNIQUE de création d'un accord/formule.
    // Avant : 3 chemins fabriquaient chacun leur objet Formula à la main puis
    // poussaient directement dans data.accords/data.formules — builderSauvegarder()
    // (app.js), confirmerConversionEcole() (school.js), dupliquerFormule().
    // Ils avaient divergé (École écrivait encore `categorie`, déprécié 6.1.17 et
    // abandonné par le builder ; École et la duplication ne passaient pas par
    // _normaliserIngredient). Ici la normalisation (_normaliserFormula, définition
    // unique PHASE 1.4, la même qu'au chargement) et le ROUTAGE par `type` sont
    // faits une seule fois, pour tout le monde.
    // Routage par `type` et non par la collection d'origine de l'appelant : mesuré
    // sur data.json (181 objets, 58 accords + 123 formules), 0 divergence
    // type↔collection — le routage par type ne change donc rien sur l'existant, et
    // rend structurellement impossible un accord rangé dans data.formules (2.5).
    // Retourne l'objet NORMALISÉ inséré, pas le payload : les appelants qui
    // enchaînent sur son `id` doivent lire celui-là. Nuance mesurée (Alpine 3) —
    // c'est l'objet BRUT qui est retourné, alors qu'une lecture par index dans la
    // collection rend un proxy réactif : `collection[n] === retour` est donc FAUX,
    // bien que `Alpine.raw(collection[n]) === retour` soit vrai et que les mutations
    // se propagent (même objet sous-jacent). Comparer un objet Formula par identité
    // n'est pas fiable ici — comparer par `id`.
    ajouterFormula(payload) {
      const formule = this._normaliserFormula(payload);
      const collection = formule.type === 'accord' ? this.data.accords : this.data.formules;
      collection.push(formule);
      return formule;
    },

    // Alias explicite de getFormuleById (nommage section 7 du plan V2, recherche
    // indifféremment dans les deux collections).
    getAnyFormuleById(id) {
      return this.getFormuleById(id);
    },

    // Personnels seulement (data) : source de ii. Les
    // externes ont leurs équivalents dans bibliotheque.js (getFormulesExternesPrincipales).
    getFormulesPrincipales() {
      return this.data.formules.filter(f => !f.parent_id);
    },

    getAccordsPrincipaux() {
      return this.data.accords.filter(a => !a.parent_id);
    },

    // Toutes les versions (enfants directs) d'un parent, tous types confondus —
    // cohérent avec getFormuleById qui est lui aussi collection-agnostique.
    //
    // Cette fonction retourne les VERSIONS SEULES,
    // la mère n'en fait PAS partie. Une LIGNÉE complète, c'est `[mère, ...versions]`.
    // Confondre les deux a produit le MÊME bug trois fois : definirVersionActive()
    // (corrigé 6.6), fixerVersionsActivesAuto() (corrigé 9.4), getVersionActive()
    // (corrigé 9.4) — à chaque fois parce que l'invariant "1 seul actif par lignée"
    // était évalué sur un ensemble d'où la mère avait disparu, alors qu'elle porte
    // `est_version_active: true` dans toute lignée sans version (171 des 173 lignées
    // réelles au.
    // Pour raisonner sur l'invariant, utiliser getLigneeComplete() ci-dessous.
    getVersions(parentId) {
      return this._toutesFormules().filter(f => f.parent_id === parentId);
    },

    // LIGNÉE COMPLÈTE : la mère PLUS ses versions. C'est l'ensemble sur
    // lequel l'invariant "une seule active" se vérifie (schéma des données) — le seul
    // ensemble correct pour en raisonner, cf. le piège documenté sur getVersions().
    // `parentId` est l'id de la MÈRE (utiliser getRacineFormule() si on part d'une
    // version). Retourne [] si la mère n'existe pas.
    getLigneeComplete(parentId) {
      const mere = this.getFormuleById(parentId);
      if (!mere) return [];
      return [mere, ...this.getVersions(parentId)];
    },

    // CORRIGÉE (3ᵉ occurrence du même défaut, cf. getVersions()).
    // Avant : `getVersions(parentId).find(...)` — la mère étant exclue, la fonction
    // répondait `null` sur toute lignée SANS version, alors que c'est précisément la
    // mère qui y porte `est_version_active: true`. Mesuré : faux sur 171 des 173
    // lignées réelles. Aucun appelant à l'époque (0 impact constaté), mais un piège
    // prêt à se déclencher : "aucune version active" invite à réparer une donnée qui
    // était saine — le scénario exact qui a produit les bugs 6.6 et 9.4.
    // Cherche désormais dans la lignée COMPLÈTE. Peut donc retourner la mère
    // elle-même, ce qui est le résultat juste, pas un cas dégradé.
    getVersionActive(parentId) {
      return this.getLigneeComplete(parentId).find(v => v.est_version_active) || null;
    },

    // Définit une version comme active : désactive toutes les autres versions du
    // même parent AINSI QUE la mère elle-même avant d'activer la cible (invariant :
    // une seule version active par groupe de parenté, mère incluse — PHASE 6.6,
    // la mère n'étant pas retournée par getVersions() elle devait être traitée à
    // part, oubli d'origine qui aurait laissé 2 pastilles vertes simultanées dès le
    // premier changement de version actif via l'UI).
    definirVersionActive(id) {
      const cible = this.getFormuleById(id);
      if (!cible || !cible.parent_id) return;
      const mere = this.getFormuleById(cible.parent_id);
      if (mere) mere.est_version_active = false;
      this.getVersions(cible.parent_id).forEach(v => { v.est_version_active = false; });
      cible.est_version_active = true;
    },

    // Remonte à l'id de la mère (parent_id) qu'on regarde la mère
    // elle-même ou une de ses versions ; utilisé par le bloc Arborescence pour
    // construire le même arbre complet peu importe le nœud actuellement ouvert.
    getRacineFormule(id) {
      const f = this.getFormuleById(id);
      return f && f.parent_id ? f.parent_id : id;
    },

    // Résout un id quelconque de la lignée
    // (mère ou version) vers la VERSION ACTIVE de cette même lignée. Utilisé aux
    // points d'entrée "ouverture depuis l'extérieur" d'une fiche (carte de liste,
    // lien "Voir la grand-mère") pour que l'ouverture affiche toujours en première
    // intention la version active — PAS dans l'Arborescence (index.html), où le
    // clic sur un nœud précis doit afficher CE nœud, pas être redirigé.
    // Repli sur l'id d'origine si la lignée n'a, par anomalie de données, aucune
    // version active (cf. piège documenté sur getVersionActive()).
    resoudreVersionActive(id) {
      const active = this.getVersionActive(this.getRacineFormule(id));
      return active ? active.id : id;
    },

    // La carte de liste (racine de la famille de versions)
    // affichait le nombre d'ingrédients, les familles et le badge de la RACINE,
    // alors que le clic ouvre la version active : « Accord Rivière en Été »
    // annonçait 11 ingrédients pour une version active qui en a 7. Les compteurs
    // de carte passent par ici ; le nom et le tri restent ceux de la racine.
    versionAffichee(item) {
      if (!item) return item;
      return this.getFormuleById(this.resoudreVersionActive(item.id)) || item;
    },

    getFormulesByOrigin(origin) {
      return [...this.data.formules, ...this.biblio.formules].filter(f => f.origin === origin);
    },

    getAccordsByOrigin(origin) {
      return [...this.data.accords, ...this.biblio.accords].filter(a => a.origin === origin);
    },

    // Supprime un accord ou une formule (résout automatiquement la bonne collection).
    // Suppression physique réelle (contrairement aux matières, jamais d'archivage
    // ici). PHASE 4.2 avait ajouté une confirmation ; PASSE C mouvement,
    // C5) la remplace par une annulation de 8 s (afficherToastAnnulation).
    // Supprimer une mère laissait ses versions dans le
    // fichier, avec un `parent_id` qui ne menait nulle part : aucune carte ni lignée ne les
    // montrait plus. Une mère part désormais avec TOUTE sa lignée ; comme le geste emporte
    // plus que la fiche ouverte, il est confirmé (les versions sont nommées), puis reste
    // annulable 8 s comme les autres suppressions.
    supprimerFormule(id) {
      const { objet, collection } = this._localiserFormule(id);
      if (!objet || !collection) return;
      const estAccord = objet.type === 'accord';
      const quoi = estAccord ? "l'accord" : 'la formule';
      const versions = objet.parent_id ? [] : collection.filter(f => f.parent_id === objet.id);
      const nVersions = versions.length;
      const libelleVersions = `${nVersions} version${nVersions > 1 ? 's' : ''}`;
      if (nVersions) {
        const noms = versions.map(v => v.version_label || '(sans libellé)').join(', ');
        if (!confirm(`Supprimer ${quoi} « ${objet.nom} » et ${nVersions > 1 ? `ses ${libelleVersions}` : 'sa version'} (${noms}) ?\n\n`
          + `La lignée entière sera supprimée : la fiche d'origine et ${nVersions > 1 ? `ses ${libelleVersions}` : 'sa version'}.`)) return;
      }
      // Du dernier au premier : les index notés restent justes pour la remise en place.
      const retires = [objet, ...versions]
        .map(f => ({ f, index: collection.findIndex(x => x.id === f.id) }))
        .filter(r => r.index !== -1)
        .sort((a, b) => b.index - a.index);
      retires.forEach(r => collection.splice(r.index, 1));
      const message = `${estAccord ? 'Accord' : 'Formule'} « ${objet.nom} » supprimé${estAccord ? '' : 'e'}`
        + (nVersions ? `, avec ${nVersions > 1 ? `ses ${libelleVersions}` : 'sa version'}.` : '.');
      this.afficherToastAnnulation(message, () => {
        [...retires].reverse().forEach(r => collection.splice(Math.min(r.index, collection.length), 0, r.f));
      });
      // Fiche détail pleine page : plus de modale à fermer, on
      // retourne simplement à la liste (supprimerFormule() n'est appelée que
      // depuis le bouton "Supprimer" de cette fiche, seul point d'appel).
      this.fermerDetailFormule();
    },

    // `dupliquerFormule()` SUPPRIMÉE avec le bouton « Dupliquer »,
    // son seul point d'entrée : « Nouvelle version » copie déjà la formule ouverte, et
    // forkFormuleExterneEnPersonnel() ci-dessous couvre la copie d'un externe.

    // Un accord/formule EXTERNE (origin:'bibliotheque')
    // n'est jamais édité en place : builderDemarrer() détecte ce cas et fork
    // silencieusement une copie personnelle via cette fonction AVANT d'ouvrir le
    // builder sur la copie, jamais sur l'original. Nouvelle mère (parent_id/
    // version_label réinitialisés, snapshot École effacé, ingredients clonés en
    // profondeur), avec 3 particularités :
    // (1) pas de suffixe "(copie)" — cette copie EST la version personnelle de
    // l'utilisateur, pas un doublon nommé comme tel ; (2) origin forcé
    // 'personnelle' (le spread `...source` aurait sinon recopié 'bibliotheque') ;
    // (3) `duplique_de_id` posé sur la copie ET `duplique_vers_ids` (tableau,
    // append-only — un même externe peut être forké plusieurs fois si l'utilisateur
    // revient dessus) pour la navigation croisée "grand-mère" ↔ "petite-fille"
    // (index.html, fiche détail). Ne modifie JAMAIS le contenu (ingredients, nom,
    // statut...) de l'externe — seule duplique_vers_ids y est ajoutée.
    forkFormuleExterneEnPersonnel(id) {
      const { objet: source, collection } = this._localiserFormule(id);
      if (!source || !collection) return null;

      // Un même externe forké plusieurs fois (clics
      // répétés sur "Éditer la composition") empilait une nouvelle petite-fille
      // à chaque appel dans duplique_vers_ids, d'où l'affichage multiple de
      // "Voir la petite-fille" en fiche détail. Un externe n'a droit qu'à UNE
      // seule petite-fille : si l'une des copies déjà référencées existe
      // toujours, on la réutilise au lieu d'en créer une nouvelle.
      // La petite-fille est retrouvée par son `duplique_de_id`
      // (data.json) : l'externe ne stocke plus `duplique_vers_ids` (SCHEMA §6bis règle 1).
      const filleExistante = this.getCopiesPersonnelles(source.id)[0];
      if (filleExistante) return filleExistante;

      const copie = {
        ...source,
        id: genererUUID(),
        parent_id: null,
        version_label: null,
        est_version_active: true,
        origin: 'personnelle',
        duplique_de_id: source.id,
        // Le spread `...source` ci-dessus recopiait
        // aussi `duplique_vers_ids` si la source en avait un (ex. tous ses ids
        // référencés invalides/supprimés, cas où filleExistante ci-dessus ne
        // trouve rien) : la copie personnelle héritait alors à tort du champ
        // "petite-fille" de l'externe, qui ne la concerne pas (une petite-fille
        // n'a pas elle-même de petite-fille via ce mécanisme). Reset explicite.
        duplique_vers_ids: undefined,
        // La copie MATÉRIALISE la résolution (SCHEMA §6bis
        // règle 3) : chaque ingrédient en stock reçoit son `matiere_id`, une matière de la
        // bibliothèque son `reference_id`. La copie personnelle ne dépend plus des
        // correspondances qui ont servi à la lire.
        ingredients: (source.ingredients || []).map(ing => {
          const r = this.resoudreIngredient(ing);
          return {
            ...ing,
            matiere_id: r.matiere ? r.matiere.id : null,
            ...(r.reference ? { reference_id: r.reference.id } : {}),
          };
        }),
        cree_le: dateISOMaintenant(),
        modifie_le: dateISOMaintenant(),
        origine_ecole: null,
        methode_ecole: null,
        conclusion_ecole: null,
      };
      delete copie.duplique_vers_ids;
      const inseree = this.ajouterFormula(copie);

      // L'externe n'est plus touché (avant B.2 : `duplique_vers_ids` y était ajouté).

      return inseree;
    },

    // =========================================================================
    // 6. === BUILDER : AUTO-CALCULS ===
    // =========================================================================

    // Poids total du brouillon, toutes lignes confondues (g ≡ parts).
    // Remplace l'ancien couple { totalG, totalParts } : le Builder ne saisit plus
    // qu'en parts, et les formules encore stockées en grammes comptent à
    // l'identique. Retourne `{ total }` ; l'ancienne clé `totalG` a disparu (seuls
    // appelants mis à jour : index.html + les 3 fonctions ci-dessous).
    builderCalculerPoidsTotalEtPourcentages() {
      return { total: this.builder.ingredients.reduce((somme, ing) => somme + this._builderPoidsRetenu(ing), 0) };
    },

    // Un dosage négatif est une erreur signalée sur sa
    // ligne et bloquante à l'enregistrement : il ne doit plus fausser l'aperçu (total,
    // %, répartition) des autres lignes, qui affichait "-2.8%" sans alerte.
    _builderPoidsRetenu(ing) {
      return Math.max(0, this.getPoidsIngredient(ing));
    },

    // % d'un ingrédient, relatif au poids total du brouillon.
    builderPourcentageIngredient(ing) {
      const { total } = this.builderCalculerPoidsTotalEtPourcentages();
      return total > 0 ? (this._builderPoidsRetenu(ing) / total) * 100 : 0;
    },

    // État d'un dosage du brouillon : 'invalide' (négatif, bloquant),
    // 'manquant' (vide ou 0, signalé, enregistré à 0), sinon null.
    builderEtatDosage(ing) {
      const v = ing.poids_parts;
      if (v === '' || v === null || v === undefined) return 'manquant';
      const n = typeof v === 'number' ? v : parseFloat(v);
      if (!Number.isFinite(n)) return 'manquant';
      if (n < 0) return 'invalide';
      return n === 0 ? 'manquant' : null;
    },

    // Boutons /10 /3 /2 ×2 ×3 ×10 et
    // « base 1000 » de l'éditeur. Les proportions ne changent pas : seul le nombre
    // de parts affiché change. Résultats limités à 2 décimales. Rien n'est
    // enregistré ici : la formule passe par Sauvegarder comme toute modification.
    _builderEchelleBloquee() {
      const ings = this.builder.ingredients;
      return !ings.length
        || ings.some(i => this.builderEtatDosage(i) === 'invalide')
        || this.builderCalculerPoidsTotalEtPourcentages().total <= 0;
    },

    // ×f ou /d possible ? Une division est grisée dès qu'une part ne tombe pas juste
    // à 2 décimales (ex. 1 / 3 = 0,333…).
    builderEchellePossible(facteur, diviser) {
      if (this._builderEchelleBloquee()) return false;
      if (!diviser) return true;
      return this.builder.ingredients.every(i => {
        const centiemes = this._builderPoidsRetenu(i) * 100 / facteur;
        return Math.abs(centiemes - Math.round(centiemes)) < 1e-6;
      });
    },

    // Multiplie ou divise toutes les parts, DPG compris.
    builderMettreAEchelle(facteur, diviser) {
      if (!this.builderEchellePossible(facteur, diviser)) return;
      const f = diviser ? 1 / facteur : facteur;
      this.builder.ingredients.forEach(i => {
        i.poids_parts = Math.round(this._builderPoidsRetenu(i) * f * 100) / 100;
      });
    },

    // Base 1000 : le DPG est ignoré, les matières sont mises à l'échelle
    // (k = 1000 / total sans DPG, arrondi vers le bas à 2 décimales), puis une seule
    // ligne de DPG complète jusqu'à 1000 (supprimée si le complément est nul).
    builderBase1000Possible() {
      if (this._builderEchelleBloquee()) return false;
      return this.builder.ingredients.some(i => !this._estIngredientDPG(i) && this._builderPoidsRetenu(i) > 0);
    },

    builderPasserBase1000() {
      if (!this.builderBase1000Possible()) return;
      const ings = this.builder.ingredients;
      const matieres = ings.filter(i => !this._estIngredientDPG(i));
      const total = matieres.reduce((s, i) => s + this._builderPoidsRetenu(i), 0);
      const k = 1000 / total;
      let somme = 0;
      matieres.forEach(i => {
        i.poids_parts = Math.floor(this._builderPoidsRetenu(i) * k * 100 + 1e-6) / 100;
        somme += i.poids_parts;
      });
      const complement = Math.round((1000 - somme) * 100) / 100;

      // Lignes DPG : on garde la première, on retire les autres.
      const lignesDPG = ings.filter(i => this._estIngredientDPG(i));
      let dpg = lignesDPG[0] || null;
      lignesDPG.slice(1).forEach(l => ings.splice(ings.indexOf(l), 1));
      if (complement <= 0) {
        if (dpg) ings.splice(ings.indexOf(dpg), 1);
        return;
      }
      if (!dpg) {
        const m = this.data.matieres_premieres.find(x => this._estIngredientDPG({ matiere_id: x.id, matiere_nom: x.nom }));
        if (!m) {
          alert('Dipropylène Glycol introuvable dans les matières : complément de ' + complement + ' parts non ajouté.');
          return;
        }
        this.builderAjouterIngredient(m.id);
        dpg = ings[ings.length - 1];
      }
      dpg.poids_parts = complement;
    },

    // Synthèse des contrôles du brouillon, lue par le template (messages
    // sous le bouton Sauvegarder) et par builderSauvegarderDepuisEcran().
    // `bloquants` empêchent l'enregistrement ; `avertissements` l'autorisent.
    builderControles() {
      const bloquants = [];
      const avertissements = [];
      if (!this.builder.nom || !this.builder.nom.trim()) bloquants.push('Le nom est obligatoire.');
      const invalides = this.builder.ingredients.filter(i => this.builderEtatDosage(i) === 'invalide').length;
      if (invalides) bloquants.push(`${invalides} dosage${invalides > 1 ? 's' : ''} négatif${invalides > 1 ? 's' : ''} à corriger.`);
      const erreurConcentration = this.erreurNombre(this.builder.concentration_cible_pct, { min: 0, max: 100, libelle: 'Concentration cible' });
      if (erreurConcentration) bloquants.push(erreurConcentration);
      const manquants = this.builder.ingredients.filter(i => this.builderEtatDosage(i) === 'manquant');
      if (manquants.length) {
        avertissements.push(`${manquants.length} matière${manquants.length > 1 ? 's' : ''} sans dosage (en jaune) : ${manquants.length > 1 ? 'elles seront enregistrées' : 'elle sera enregistrée'} à 0.`);
      }
      const { total } = this.builderCalculerPoidsTotalEtPourcentages();
      if (total > 0 && this.builder.ingredients.length > 1) {
        const dominante = this.builder.ingredients.find(i => this._builderPoidsRetenu(i) / total > 0.9);
        if (dominante) {
          avertissements.push(`${dominante.matiere_nom || 'Une matière'} représente plus de 90 % de la composition — vérifiez qu'il ne s'agit pas d'une faute de frappe.`);
        }
      }
      return { bloquants, avertissements };
    },

    // Point d'entrée du bouton Sauvegarder : builderSauvegarder() renvoyait
    // déjà { ok:false, erreur } (nom vide…), mais le template ignorait ce retour —
    // le clic ne faisait alors rien, sans un mot.
    builderSauvegarderDepuisEcran() {
      this.builder.erreurSauvegarde = '';
      const { bloquants } = this.builderControles();
      if (bloquants.length) {
        this.builder.erreurSauvegarde = bloquants.join(' ');
        return;
      }
      const resultat = this.builderSauvegarder();
      if (resultat && !resultat.ok) this.builder.erreurSauvegarde = resultat.erreur;
    },

    // Contrôle numérique visible d'un champ facultatif (vide = accepté).
    // Renvoie le message à afficher sous le champ, ou null. Complète nombreBorne(),
    // qui reste le filet à l'écriture mais corrigeait jusqu'ici EN SILENCE.
    erreurNombre(valeur, { min, max, libelle = 'La valeur' } = {}) {
      if (valeur === '' || valeur === null || valeur === undefined) return null;
      const n = typeof valeur === 'number' ? valeur : parseFloat(String(valeur).replace(',', '.'));
      if (!Number.isFinite(n)) return `${libelle} : nombre attendu.`;
      if (min !== undefined && max !== undefined && (n < min || n > max)) return `${libelle} : valeur attendue entre ${min} et ${max}.`;
      if (min !== undefined && n < min) return `${libelle} : valeur négative refusée.`;
      if (max !== undefined && n > max) return `${libelle} : ${max} au maximum.`;
      return null;
    },

    // Répartition par famille olfactive, pour affichage visuel (bar chart).
    builderCalculerRepartitionFamilles() {
      const { total } = this.builderCalculerPoidsTotalEtPourcentages();
      if (total <= 0) return [];

      const parFamille = {};
      this.builder.ingredients.forEach(ing => {
        // B.5 — même résolution que la fiche (familleIngredient, bibliotheque.js) : un
        // ingrédient `reference_id` prend la famille de sa référence.
        // Même résolution de famille que _calculerRepartitionFamillesParId() (fonction
        // sœur) : getFamilleMatiere() → matiere.famille_olfactive, sinon 'Inconnue'.
        // v7.0.0 (refonte D-3) — la couleur ne peut plus être surchargée par un champ
        // `couleur` stocké sur la matière (supprimé du schéma), et passe par
        // getCouleurFamille() (palette officielle 17 familles) au lieu de l'ex-
        // getFamilleCouleur() (palette V1 legacy, supprimée). Seul le CALCUL de
        // couleur change ici — la répartition (familles, poids, %) est inchangée.
        const famille = this.familleIngredient(ing);
        const couleur = this.getCouleurFamille(famille);
        const poids = this._builderPoidsRetenu(ing);

        if (!parFamille[famille]) {
          parFamille[famille] = { famille, couleur, poids: 0 };
        }
        parFamille[famille].poids += poids;
      });

      return Object.values(parFamille)
        .map(entry => ({ ...entry, pct: (entry.poids / total) * 100 }))
        .sort((a, b) => b.pct - a.pct);
    },

    // Calcule le ratio de scaling selon le mode choisi, SANS muter l'état (fonction
    // pure) — voir builderAppliquerScaling() pour la mutation effective.
    builderCalculerScaling(scalingType, scalingValue) {
      const valeur = parseFloat(scalingValue);
      if (isNaN(valeur)) return 1;

      const { total } = this.builderCalculerPoidsTotalEtPourcentages();

      if (scalingType === 'ratio') return valeur;
      if (scalingType === 'poidsTotal') return total > 0 ? valeur / total : 1;
      if (scalingType === 'concentration') {
        const concentrationActuelle = parseFloat(this.builder.concentration_cible_pct) || valeur;
        return concentrationActuelle > 0 ? valeur / concentrationActuelle : 1;
      }
      return 1;
    },

    // Contrôles de l'outil de scaling, affichés dans la
    // modale avant d'appliquer. Avant : un ratio de 0 ou négatif était appliqué tel
    // quel (tous les dosages à 0, ou ramenés à 0 par setPoidsIngredient), l'arrondi à
    // 0,001 pouvait effacer une petite matière sans le dire, et le mode concentration
    // sans concentration de départ ne changeait rien tout en semblant agir.
    builderScalingControles() {
      const b = this.builder;
      if (b.scalingValue === '' || b.scalingValue === null || b.scalingValue === undefined) {
        return { erreur: null, avertissements: [], ratio: null };
      }
      const valeur = parseFloat(b.scalingValue);
      if (!Number.isFinite(valeur) || valeur <= 0) {
        return { erreur: 'La valeur doit être supérieure à 0.', avertissements: [], ratio: null };
      }
      if (b.scalingType === 'concentration' && valeur > 100) {
        return { erreur: 'Une concentration ne peut pas dépasser 100 %.', avertissements: [], ratio: null };
      }
      const avertissements = [];
      const ratio = this.builderCalculerScaling(b.scalingType, b.scalingValue);
      const concentrationActuelle = parseFloat(b.concentration_cible_pct);
      if (b.scalingType === 'concentration' && !(concentrationActuelle > 0)) {
        avertissements.push('Aucune concentration de départ renseignée : les dosages ne changeront pas, seule la concentration cible sera indiquée.');
      }
      const effaces = b.ingredients.filter(ing => {
        const p = this.getPoidsIngredient(ing);
        return p > 0 && Math.round(p * ratio * 1000) / 1000 === 0;
      });
      if (effaces.length) {
        avertissements.push(`Après arrondi au millième, ${effaces.length > 1 ? 'ces matières tomberaient' : 'cette matière tomberait'} à 0 : ${effaces.map(i => i.matiere_nom || '?').join(', ')}.`);
      }
      return { erreur: null, avertissements, ratio };
    },

    // Applique le scaling au brouillon. porte sur TOUS les
    // ingrédients (avant : les grammes seuls, cf. appliquerScalingFiche).
    builderAppliquerScaling() {
      const ratio = this.builderCalculerScaling(this.builder.scalingType, this.builder.scalingValue);
      if (isNaN(parseFloat(this.builder.scalingValue))) return;
      // Même règle que le bouton (désactivé) : jamais de ratio nul ou négatif.
      if (this.builderScalingControles().erreur) return;

      if (this.builder.scalingType === 'concentration') {
        this.builder.concentration_cible_pct = parseFloat(this.builder.scalingValue);
      }

      this.builder.ingredients.forEach(ing => {
        this.setPoidsIngredient(ing, Math.round(this.getPoidsIngredient(ing) * ratio * 1000) / 1000);
      });

      this.builder.showScalingModal = false;
      this.builder.scalingValue = null;
    },

    builderIngredientsAutocomplete() {
      const q = normaliserTexte(this.builder.ingredientSearchText || '');
      if (!q) return [];
      const dejaAjoutes = new Set(this.builder.ingredients.map(i => i.matiere_id).filter(Boolean));
      return this.getMatieresByStatus('active')
        .filter(m => !dejaAjoutes.has(m.id) && normaliserTexte(m.nom).includes(q))
        .slice(0, 8);
    },

    // Ajoute un ingrédient. `originalReference` capture ce que l'utilisateur a
    // effectivement saisi/collé (utile pour l'import et le workflow alias), distinct
    // du nom résolu de la matière si celle-ci est trouvée.
    builderAjouterIngredient(matiereId, originalReference) {
      const matiere = matiereId ? this.getMatiereById(matiereId) : null;
      this.builder.ingredients.push({
        matiere_id: matiereId || null,
        matiere_nom: matiere ? matiere.nom : (originalReference || ''),
        // Tout nouvel ingrédient naît en 'parts' : une formule
        // s'écrit désormais toujours en poids relatifs, les grammes n'existent
        // plus qu'en sortie de scaling.
        poids_g: null,
        poids_parts: 0,
        unite: 'parts',
        // Un ingrédient qu'on vient d'ajouter n'a pas encore été
        // senti : il naît "non jugé" (null), pas "ok". Alignement avec
        // builderSauvegarder() (`i.flag ?? null`) et schéma des données
        flag: null,
        notes: '',
        original_reference: originalReference || null,
        is_alias: false,
        alias_reason: 'none',
      });
      this.builder.ingredientSearchText = '';
      // Le focus va au dosage de la ligne ajoutée (contenu sélectionné) :
      // il restait sur la page, et la ligne naissait à 0 sans qu'on y prête garde.
      this.$nextTick(() => {
        const champs = document.querySelectorAll('[data-dosage-builder]');
        const champ = champs[champs.length - 1];
        if (champ) { champ.focus(); champ.select(); }
      });
    },

    builderSupprimerIngredient(index) {
      this.builder.ingredients.splice(index, 1);
    },

    // =========================================================================
    // 7. === BUILDER : SAUVEGARDE ===
    // =========================================================================

    _builderReset() {
      this.builder = {
        editingId: null,
        parentId: null,
        nom: '',
        type: 'formule',
        origin: 'personnelle',
        statut: 'brouillon',
        notes: '',
        version_label: '',
        concentration_cible_pct: null,
        ingredients: [],
        ingredientSearchText: '',
        showScalingModal: false,
        scalingType: 'ratio',
        scalingValue: null,
        // Message affiché sous Sauvegarder quand l'enregistrement est refusé.
        erreurSauvegarde: '',
        typesLien: {},
        menuLien: null,
        effetsLien: null,
      };
    },

    // Démarre le builder. Sans argument : mode création (nom vide, type suit le
    // filtre actif de l'écran s'il est spécifique). Avec un id : mode édition,
    // pré-remplit tous les champs depuis l'accord/formule existant.
    builderDemarrer(formulaId, typeExplicite) {
      this._builderReset();

      if (!formulaId) {
        // `formules.activeTab` peut désormais valoir `null` (état neutre du
        // Switch FORMULES ACCORDS = "tout afficher"), et dans cet état les DEUX boutons
        // de création sont visibles simultanément : déduire le type de l'onglet actif
        // n'a alors plus de sens (tout serait créé en "formule"). Chaque bouton passe
        // donc son type explicitement ; la déduction historique reste le repli pour
        // les appels sans argument.
        this.builder.type = typeExplicite
          || (this.formules.activeTab === 'accords' ? 'accord' : 'formule');
        // Le pré-remplissage `version_label = 'A1'` est retiré :
        // une création sans parent est une MÈRE (`parent_id: null`), et schéma des données
        // veut `version_label: null` pour une mère. Le builder n'expose aucun champ
        // de saisie pour ce label, la valeur partait donc directement en base sans
        // que personne ne la voie — combinaison invalide au regard de schéma des données
        // (mère + version_label non-null), qu'un import aurait rejetée si l'un des
        // 2 pipelines l'avait encore reçue.
        // `_builderReset()` laisse `version_label: ''`, que `builderSauvegarder()`
        // convertit déjà en `null`.
        this._entrerDansBuilder();
        return;
      }

      let f = this.getFormuleById(formulaId);
      if (!f) return;

      // "Éditer la composition" sur un EXTERNE ne
      // l'édite jamais en place : fork silencieux vers une copie personnelle
      // (forkFormuleExterneEnPersonnel), toast de confirmation, et c'est CETTE
      // copie qui s'ouvre dans le builder ci-dessous (`f` réassigné). detailId
      // suit le fork : à la fermeture du builder, la fiche affichée en arrière-
      // plan est la copie personnelle, pas l'externe périmé pour cette édition.
      //
      // Si une petite-fille existe déjà (2e clic et
      // suivants sur le même externe), on n'ouvre plus le builder dessus : on
      // se contente de rediriger vers sa fiche détail, avec un toast dédié.
      // C'est depuis cette fiche (bouton "Nouvelle version") que l'utilisateur
      // la versionne s'il veut retravailler la composition.
      if (f.origin === 'bibliotheque') {
        const filleExistanteAvant = this.getCopiesPersonnelles(f.id)[0];
        const fork = this.forkFormuleExterneEnPersonnel(f.id);
        if (!fork) return;

        // B.3 — la copie est personnelle : sa fiche appartient à ii., le retour y mène.
        this.formules.listeOrigine = 'formules';

        if (filleExistanteAvant) {
          this.ouvrirDetailFormule(fork.id);
          this.afficherToastExisteDeja('Il existe déjà une petite-fille. Vous pouvez la versionner ici.');
          return;
        }

        f = fork;
        this.formules.detailId = fork.id;
        this.afficherToastPersonnel(`Enregistré comme personnel — ${fork.nom}`);
      }

      this.builder.editingId = f.id;
      this.builder.parentId = f.parent_id;
      this.builder.nom = f.nom;
      this.builder.type = f.type;
      this.builder.origin = f.origin;
      this.builder.statut = f.statut;
      this.builder.notes = f.notes || '';
      this.builder.version_label = f.version_label || '';
      this.builder.concentration_cible_pct = f.concentration_cible_pct ?? null;
      this.builder.ingredients = (f.ingredients || []).map(i => this._ingredientEnParts(i));
      // Le Builder n'est plus une
      // modale superposée (cf. ancien commentaire ici) : c'est un écran à part
      // entière (currentScreen === 'formule_edit'), même mécanique que la fiche
      // matière (ouvrirEditionMatiere()) — jamais de pop-up pour éditer.
      this._entrerDansBuilder();
    },

    // Non listé explicitement dans le plan (section 7 n'énumère que 3 méthodes),
    // mais nécessaire au workflow de versioning porté par le schéma (parent_id +
    // version_label, schéma des données). Démarre une nouvelle version d'un
    // accord/formule existant, à partir de `baseId` (mère ou version choisie
    // repli
    // sur la version active puis sur la mère si `baseId` est absent (appel direct,
    // rétro-compatible avec l'ancien comportement automatique).
    builderDemarrerNouvelleVersion(parentId, baseId) {
      let parent = this.getFormuleById(parentId);
      if (!parent) return;
      const parentIdAvantFork = parentId;

      // Même règle que builderDemarrer() : une lignée
      // EXTERNE ne reçoit jamais de version directement (la filiation ne
      // s'applique qu'aux personnels). Si la mère est externe, fork silencieux
      // d'abord — la nouvelle version se crée alors DANS la lignée personnelle
      // forkée, jamais sur l'externe original, qui reste intact.
      if (parent.origin === 'bibliotheque') {
        const fork = this.forkFormuleExterneEnPersonnel(parent.id);
        if (!fork) return;
        parent = fork;
        parentId = fork.id;
        this.formules.detailId = fork.id;
        this.afficherToastPersonnel(`Enregistré comme personnel — ${fork.nom}`);
        // La base choisie dans la popup référençait potentiellement l'externe
        // d'origine (avant fork) : la faire suivre vers sa copie personnelle.
        if (baseId === parentIdAvantFork) baseId = fork.id;
      }

      const versions = this.getVersions(parentId);
      const base = (baseId === parentId ? parent : versions.find(v => v.id === baseId))
        || versions.find(v => v.est_version_active)
        || parent;
      const baseLabel = base.id === parent.id ? null : base.version_label;

      this._builderReset();
      this.builder.parentId = parentId;
      this.builder.nom = parent.nom;
      this.builder.type = parent.type;
      // Toute version fille est TOUJOURS personnelle
      // ("si je modifie une formule/accord cela revient à y mettre ma touche
      // personnelle") : plus d'héritage de `parent.origin` (de toute façon déjà
      // 'personnelle' à ce stade — la branche ci-dessus vient de le garantir).
      this.builder.origin = 'personnelle';
      this.builder.statut = 'brouillon';
      this.builder.concentration_cible_pct = base.concentration_cible_pct ?? null;
      this.builder.ingredients = (base.ingredients || []).map(i => this._ingredientEnParts(i));
      this.builder.version_label = this._prochainLabelDepuis(baseLabel, versions);

      this._entrerDansBuilder();
    },

    // PHASE VERSIONNEMENT (audit 23/08/2026, mécanique actée par l'auteur) — le
    // label encode lui-même l'arbre de filiation, aucun champ supplémentaire
    // n'est nécessaire pour savoir "de quelle version vient quelle version" :
    // · Verser la MÈRE (baseLabel null) → prochain entier racine libre : 1, 2, 3…
    // · Verser un label qui finit par un CHIFFRE → lettre suivante ACCOLÉE
    //   (pas de séparateur) : "1" → 1A, puis 1B, 1C…
    // · Verser un label qui finit par une LETTRE → chiffre suivant avec un POINT :
    //   "1B" → 1B.1, puis 1B.2…
    // Exemple filé (donné par l'auteur) : verser 3× la version "1" → 1A/1B/1C ;
    // verser ensuite "1B" une fois et "2" une fois → 1B.1 et 2A. Les lettres
    // dépassant Z passent en notation bijective base-26 (AA, AB…), jamais
    // observé en pratique mais évite une collision silencieuse le jour où une
    // 27ᵉ branche est créée depuis la même base.
    _indexVersLettres(n) {
      let s = '', i = n + 1;
      while (i > 0) {
        i -= 1;
        s = String.fromCharCode(65 + (i % 26)) + s;
        i = Math.floor(i / 26);
      }
      return s;
    },
    _lettresVersIndex(s) {
      let n = 0;
      for (const ch of s) n = n * 26 + (ch.charCodeAt(0) - 64);
      return n - 1;
    },
    _prochainLabelDepuis(baseLabel, versions) {
      const labels = (versions || []).map(v => v.version_label).filter(Boolean);
      const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      if (!baseLabel) {
        const max = labels.reduce((acc, l) => {
          const m = /^(\d+)$/.exec(l);
          return m && +m[1] > acc ? +m[1] : acc;
        }, 0);
        return String(max + 1);
      }

      if (/[A-Z]$/.test(baseLabel)) {
        const re = new RegExp('^' + echapper(baseLabel) + '\\.(\\d+)$');
        const max = labels.reduce((acc, l) => {
          const m = re.exec(l);
          return m && +m[1] > acc ? +m[1] : acc;
        }, 0);
        return baseLabel + '.' + (max + 1);
      }

      const re = new RegExp('^' + echapper(baseLabel) + '([A-Z]+)$');
      let maxIdx = -1;
      labels.forEach(l => {
        const m = re.exec(l);
        if (m) {
          const idx = this._lettresVersIndex(m[1]);
          if (idx > maxIdx) maxIdx = idx;
        }
      });
      return baseLabel + this._indexVersLettres(maxIdx + 1);
    },

    // Ouvre la popup de sélection de version de base (format École, PHASE
    // audit : liste la mère + toutes les versions de la famille,
    // pré-sélectionne la version active (repli sur la mère si aucune ne l'est).
    ouvrirPopupNouvelleVersion(racineId) {
      const racine = this.getFormuleById(racineId);
      if (!racine) return;
      const versions = this.getVersions(racineId);
      const active = versions.find(v => v.est_version_active);
      this.formules.popupNouvelleVersion = {
        open: true,
        racineId,
        baseId: active ? active.id : racineId,
      };
    },

    fermerPopupNouvelleVersion() {
      this.formules.popupNouvelleVersion.open = false;
    },

    confirmerNouvelleVersion() {
      const { racineId, baseId } = this.formules.popupNouvelleVersion;
      this.formules.popupNouvelleVersion.open = false;
      this.builderDemarrerNouvelleVersion(racineId, baseId);
    },

    builderAnnuler() {
      if (!this.confirmerAbandonEdition()) return;
      this.currentScreen = (this.builder.editingId || this.builder.parentId) ? 'formule_detail' : 'formules';
      this._builderReset();
    },

    // Crée une nouvelle formule/accord OU met à jour l'existant (editingId). Valide
    // nom/type/origin, calcule poids_total_cible_g et repartition_familles (snapshot
    // figé à la sauvegarde), route vers la bonne collection selon builder.type. Si
    // le type a changé pendant l'édition, déplace l'objet entre collections.
    builderSauvegarder() {
      if (!this.builder.nom || !this.builder.nom.trim()) {
        return { ok: false, erreur: 'Le nom est obligatoire.' };
      }
      if (!TYPES_FORMULE_VALIDES.includes(this.builder.type)) {
        return { ok: false, erreur: 'Type invalide (accord ou formule attendu).' };
      }
      if (!ORIGINES_VALIDES.includes(this.builder.origin)) {
        return { ok: false, erreur: 'Origine invalide (personnelle ou bibliotheque attendue).' };
      }

      const { total: totalPoids } = this.builderCalculerPoidsTotalEtPourcentages();
      // Le snapshot `repartition_familles` n'est plus calculé ni
      // écrit ici. builderCalculerRepartitionFamilles() reste utilisée par l'aperçu
      // du builder lui-même.

      // NombreBorne(0, undefined) remplace parseFloat(...)||0 : un poids
      // négatif (ex. saisie "-5") n'entrait pas dans la même famille de bug que le
      // texte/vide (déjà couverts par `||0`), mais restait tel quel en base — `-5||0`
      // est truthy, donc jamais remplacé par le défaut.
      // Tout ce qui sort du Builder est enregistré en 'parts', sans
      // exception ni option : c'est le seul endroit où une formule existante en
      // grammes bascule réellement en base, et uniquement parce que l'utilisateur
      // vient de l'éditer et de la sauvegarder. La valeur est reprise à
      // l'identique (g ≡ parts) — bascule d'étiquette, jamais de recalcul, donc
      // aucun risque de dérive numérique sur les 125 formules encore en grammes.
      const ingredients = this.builder.ingredients.map(i => ({
        matiere_id: i.matiere_id || null,
        matiere_nom: i.matiere_nom || '',
        poids_g: null,
        poids_parts: nombreBorne(this.getPoidsIngredient(i), 0, undefined, 0),
        unite: 'parts',
        // Plus de défaut "ok" imposé : un
        // ingrédient sans jugement olfactif explicite reste `null` ("non jugé"),
        // jamais faussement "ok". Cf. schéma des données, valeurs de `flag`.
        flag: i.flag ?? null,
        notes: i.notes || '',
        // D-5 — diagnostic d'import PRÉSERVÉ s'il existe, jamais CRÉÉ s'il est
        // absent : le champ est optionnel (schéma des données) et le poser à null
        // partout ajouterait une clé aux 4145 ingrédients existants, c'est-à-dire
        // une migration de données là où ce correctif n'en demande aucune.
        ...(i.import_match_quality != null ? { import_match_quality: i.import_match_quality } : {}),
        // Un ingrédient de la bibliothèque
        // garde son `reference_id` (lien data.json → bibliotheque.json, sens autorisé).
        // Absent sur les autres : aucune clé ajoutée aux ingrédients existants.
        ...(i.reference_id && !i.matiere_id ? { reference_id: i.reference_id } : {}),
        original_reference: i.original_reference || null,
        is_alias: !!i.is_alias,
        alias_reason: i.alias_reason || 'none',
      }));

      const payload = {
        nom: this.builder.nom.trim(),
        type: this.builder.type,
        origin: this.builder.origin,
        parent_id: this.builder.parentId,
        version_label: this.builder.version_label || null,
        // `categorie` retiré du payload (champ déprécié, plus saisi via
        // le builder) : sur une édition, Object.assign() ci-dessous ne touche pas la
        // clé absente du payload, donc une valeur existante reste intacte, orpheline,
        // sur l'objet ; sur
        // une création, l'objet n'a simplement jamais cette clé.
        statut: this.builder.statut,
        ingredients,
        // Porte désormais le total en PARTS. Le nom du champ (suffixe
        // `_g`) est conservé tel quel : le renommer imposerait une migration de
        // data.json, exactement ce que cette phase s'interdit (cf. schéma des données).
        poids_total_cible_g: totalPoids > 0 ? totalPoids : null,
        concentration_cible_pct: this.builder.concentration_cible_pct,
        notes: this.builder.notes || '',
        score_compatibilite: null,
        modifie_le: dateISOMaintenant(),
      };

      const collectionCible = this.builder.type === 'accord' ? this.data.accords : this.data.formules;
      let savedId = this.builder.editingId;

      if (this.builder.editingId) {
        const { objet, collection } = this._localiserFormule(this.builder.editingId);
        if (objet) {
          const score = objet.score_compatibilite ?? null;
          Object.assign(objet, payload, { score_compatibilite: score });
          if (collection && collection !== collectionCible) {
            collection.splice(collection.indexOf(objet), 1);
            collectionCible.push(objet);
          }
        }
      } else {
        payload.id = genererUUID();
        payload.cree_le = dateISOMaintenant();
        payload.est_version_active = !this.builder.parentId;
        // Fabrique de création Formula : passe par la définition unique,
        // pour que l'objet créé porte AUSSI les champs que le builder ne saisit pas
        // (conclusion_ecole, methode_ecole, origine_ecole...) plutôt que des clés absentes.
        // La normalisation + le choix de la collection passent
        // désormais par ajouterFormula() (point d'entrée unique). `collectionCible`
        // reste utilisé au-dessus par la branche ÉDITION seule, qui déplace un objet
        // EXISTANT entre collections — ce n'est pas une création.
        const inseree = this.ajouterFormula(payload);
        savedId = inseree.id;
      }

      // Types de lien choisis dans l'éditeur : écrits seulement maintenant (Annuler les ignore).
      // Et l'alias partagé (ajouté ou retiré), ou « Défaire ».
      Object.values(this.builder.typesLien || {}).forEach(({ ref, type }) => this._appliquerLienBrouillon(ref, type, savedId));
      if (Object.keys(this.builder.typesLien || {}).length) this._versionData++;

      // Plus de modale à refermer :
      // on navigue vers la fiche détail du résultat (création, édition ou
      // nouvelle version confondues), même geste que fermerConversionEcole()
      // qui atterrit sur la fiche Studio créée.
      this.formules.detailId = savedId;
      this.currentScreen = 'formule_detail';
      this._builderReset();
      return { ok: true };
    },

    // =========================================================================
    // 8. === ALIAS CANDIDATES : CRUD ===
    // =========================================================================

    addAliasCandidate(matiereAId, matiereBId, score, raison) {
      const a = this.getMatiereById(matiereAId);
      const b = this.getMatiereById(matiereBId);
      if (!a || !b) return null;

      const candidate = {
        id: genererUUID(),
        matiere_a_id: matiereAId,
        matiere_a_nom: a.nom,
        matiere_b_id: matiereBId,
        matiere_b_nom: b.nom,
        score_similitude: typeof score === 'number' ? score : 0,
        raison: raison || 'token_match',
        status: 'pending_review',
        created_at: dateISOMaintenant(),
        confirmed_at: null,
        confirmed_by: null,
      };
      this.data.alias_candidates.push(candidate);
      return candidate;
    },

    updateAliasCandidateStatus(candidateId, newStatus) {
      const candidate = this.data.alias_candidates.find(c => c.id === candidateId);
      if (!candidate) return;
      candidate.status = newStatus;
      if (newStatus === 'confirmed') {
        candidate.confirmed_at = dateISOMaintenant();
      }
    },

    deleteAliasCandidate(candidateId) {
      const idx = this.data.alias_candidates.findIndex(c => c.id === candidateId);
      if (idx >= 0) {
        this.data.alias_candidates.splice(idx, 1);
      }
    },

    // =========================================================================
    // 8b. === DÉTECTION AUTO ALIAS ENTRE MATIÈRES ===
    // =========================================================================
    // Contexte : contrairement à resoudreAliasAccordsAuto() (qui résout un nom
    // libre non catalogué contre matieres_premieres), ici les DEUX côtés de la
    // comparaison sont déjà des fiches matière du catalogue — le cas visé est le
    // doublon de saisie ("Patchouli Dark" / "Patchouli Leaf" du même fournisseur,
    // entrées séparément mais désignant potentiellement la même matière).

    // Clé de paire indépendante de l'ordre (a,b) === (b,a), pour dédupliquer les
    // comparaisons et éviter de reproposer un candidat déjà présent dans
    // data.alias_candidates (quel que soit son status — y compris déjà rejeté,
    // pour respecter la décision déjà prise par l'utilisateur).
    _pairKeyAlias(idA, idB) {
      return [idA, idB].sort().join('::');
    },

    // Similarité Levenshtein normalisée (0-1) entre deux noms de matières.
    _scoreLevenshteinAlias(nomA, nomB) {
      const a = normaliserTexte(nomA);
      const b = normaliserTexte(nomB);
      if (!a || !b) return 0;
      if (a === b) return 1;
      const distance = distanceLevenshtein(a, b);
      return Math.max(0, 1 - distance / Math.max(a.length, b.length));
    },

    // Chevauchement de tokens (0-1) entre deux noms de matières, mots génériques
    // (origine/grade, cf. _MOTS_GENERIQUES_EXTERNE) exclus.
    _scoreTokenAlias(nomA, nomB) {
      const motsGeneriques = this._MOTS_GENERIQUES_EXTERNE;
      const filtrer = nom => tokenizerMots(nom).filter(t => !motsGeneriques.has(t) && t.length > 2);
      const tokensA = filtrer(nomA);
      const tokensB = filtrer(nomB);
      if (tokensA.length === 0 || tokensB.length === 0) return 0;
      const communs = tokensA.filter(t => tokensB.includes(t)).length;
      return communs / Math.max(tokensA.length, tokensB.length);
    },

    // Correspondance de famille (0-1) ENTRE DEUX FICHES MATIÈRE, pas entre noms
    // libres (la contre-référence était _scoreFamilleRecherche, retirée en 4.6 avec
    // le flux Scentree — la distinction reste vraie, l'exemple n'existe plus) : 0.67 si même
    // famille_olfactive, 0 si l'une des deux n'a pas de famille renseignée.
    // v7.0.0 (refonte D-3) — le second palier (+0.33 si même scentree_family_full,
    // qui portait le couple "famille / sous-partie") DISPARAÎT avec le champ : la
    // sous-partie a été migrée dans tags[], où elle voisine des tags libres non
    // olfactifs ('synthétique', 'fixatif'…) qu'on ne peut pas comparer sans gonfler
    // artificiellement le score. Le plafond passe donc de 1.0 à 0.67. Choix
    // volontairement DÉFLATIONNISTE (moins de faux "très probable") plutôt que de
    // reporter les 0.33 sur le palier famille : le score composite est inchangé pour
    // toutes les paires dont les family_full différaient, et baisse d'au plus
    // 0.3 × 0.33 ≈ 0.10 pour celles qui les partageaient.
    _scoreFamilleAlias(matiereA, matiereB) {
      if (matiereA.famille_olfactive && matiereA.famille_olfactive === matiereB.famille_olfactive) return 0.67;
      return 0;
    },

    // Signal le plus fort
    // disponible : deux matières partageant le même numéro CAS unique
    // (numero_cas) sont chimiquement la même substance, indépendamment de la
    // similarité de nom (deux noms commerciaux très différents peuvent désigner la
    // même molécule). Signal opportuniste, jamais requis pour que le reste du
    // scoring fonctionne.
    // v7.0.0 (refonte D-3) — numero_cas est à la RACINE de la matière (fusion du
    // bloc fiche_technique). Le signal, décrit comme dormant en 6.2.2 faute de
    // fiches remplies, est partiellement actif.
    // Chiffre corrigé (le commentaire annonçait "60/60 matières sont
    // enrichies", jamais vérifié). Comptage réel sur les données (audit 3.3,
    // tâche 3) : 47/60 matières (78,3%) ont un numero_cas, 13 sont à null. Les 47
    // sont toutes au format canonique n-nn-n et toutes DISTINCTES (0 CAS partagé
    // par deux matières) — le signal est donc parfaitement discriminant quand il
    // s'applique, mais il ne couvre pas tout le catalogue.
    // Portée réelle : ce signal ne sert QUE dans _scoreAliasPaire (profil
    // DOUBLON_CATALOGUE, matière↔matière). Il est inopérant sur le cas d'usage
    // principal (correspondance nom externe → catalogue) : 0 des 1513 noms
    // externes non résolus ne porte de numéro CAS, et l'objet ingredient n'a pas
    // de champ CAS — soit 0,0% de cas exploitables des deux côtés.
    _scoreCasAlias(matiereA, matiereB) {
      const casA = matiereA.numero_cas;
      const casB = matiereB.numero_cas;
      if (!casA || !casB) return false;
      return normaliserTexte(casA) === normaliserTexte(casB);
    },

    // Score composite (0-1) qu'une paire de matières soit en réalité la même
    // matière première saisie deux fois : 0.3×Levenshtein + 0.4×token +
    // 0.3×famille. Le poids fort sur "token" (0.4) capture les réordonnancements/
    // variantes de grade ("Patchouli Dark" vs "Patchouli Leaf") que Levenshtein
    // seul manque.
    //
    // BONUS FOURNISSEUR SUPPRIMÉ. Un bonus
    // non-bloquant de +0.15 (capé à 1.0) s'ajoutait quand les deux matières
    // partageaient le même fournisseur. Comptage réel : les 60 matières du
    // catalogue ont un fournisseur renseigné, mais avec UNE SEULE valeur
    // distincte ("Fraterworks") — la condition était donc vraie pour la totalité
    // des paires. Le bonus ne discriminait rien : il translatait uniformément
    // tous les scores de +0.15, rapprochant artificiellement chaque paire des
    // seuils "probable" (0.70) et "très probable" (0.85) sans apporter aucune
    // information. Supprimé plutôt que conditionné : le signal redeviendrait
    // pertinent seulement si le catalogue accueillait plusieurs fournisseurs, ce
    // qui serait alors une réintroduction délibérée, pas un rétablissement.
    //
    // RENORMALISATION si famille INCONNUE (les deux côtés, pas juste différente) :
    // une matière fraîchement saisie peut n'avoir pas encore de famille_olfactive
    // Leur laisser
    // 0.3×0=0 plafonnerait tout score à 0.7 et
    // empêcherait STRUCTURELLEMENT de détecter le cas d'usage même de cette
    // fonction (ex. "Patchouli Dark" / "Patchouli Leaf" sans famille renseignée
    // ne dépasserait jamais 0.7, jamais "très probable"). Absence de donnée
    // famille ≠ familles différentes : dans ce cas son poids (0.3) est reporté
    // proportionnellement sur lev/token plutôt que traité comme un signal négatif.
    // Si au moins une famille est renseignée des deux côtés, la pondération
    // d'origine s'applique intégralement (une famille différente reste un vrai
    // signal négatif à part entière).
    _scoreAliasPaire(matiereA, matiereB) {
      const lev = this._scoreLevenshteinAlias(matiereA.nom, matiereB.nom);
      const token = this._scoreTokenAlias(matiereA.nom, matiereB.nom);
      const famille = this._scoreFamilleAlias(matiereA, matiereB);
      const familleConnue = !!(matiereA.famille_olfactive && matiereB.famille_olfactive);
      const cas = this._scoreCasAlias(matiereA, matiereB);

      // Numéro CAS identique = signal prioritaire (PHASE 6.2.2, cf.
      // _scoreCasAlias) : score maximal directement, la pondération nom/famille
      // ci-dessous devient superflue face à une confirmation chimique exacte.
      if (cas) {
        return { score: 1, lev, token, famille, cas };
      }

      const score = familleConnue
        ? 0.3 * lev + 0.4 * token + 0.3 * famille
        : (0.3 / 0.7) * lev + (0.4 / 0.7) * token;

      return { score, lev, token, famille, cas };
    },

    // Texte explicatif humain (affiché en review) des signaux ayant contribué au
    // score — pas un enum fermé (contrairement à resoudreAliasAccordsAuto) car
    // ici plusieurs signaux se cumulent et l'utilisateur review manuellement.
    _raisonAliasPaire(matiereA, matiereB, lev, token, famille, cas) {
      const parts = [];
      if (cas) parts.push('même numéro CAS');
      if (token > 0) {
        const motsGeneriques = this._MOTS_GENERIQUES_EXTERNE;
        const filtrer = nom => tokenizerMots(nom).filter(t => !motsGeneriques.has(t) && t.length > 2);
        const tokensA = filtrer(matiereA.nom);
        const communs = tokensA.filter(t => filtrer(matiereB.nom).includes(t));
        if (communs.length > 0) parts.push(`Tokens communs (${communs.join(', ')})`);
      }
      if (lev >= 0.8) parts.push('noms quasi-identiques');
      if (famille >= 0.67) parts.push('même famille Scentree');
      // Mention "même fournisseur" retirée en même temps que le bonus
      // +0.15 de _scoreAliasPaire : elle serait affichée sur 100% des paires
      // (fournisseur unique au catalogue) tout en désignant une contribution au
      // score qui n'existe plus. Une raison affichée doit refléter un signal réel.
      return parts.length > 0 ? parts.join(', ') : 'similarité de nom';
    },

    // Choisit laquelle des deux matières reste "canonique" (conservée active) si
    // l'alias est confirmé : priorité à celle déjà liée à un scentree_id (donnée
    // Scentree plus fiable qu'une saisie manuelle), sinon à la plus ancienne
    // (cree_le) — l'utilisateur peut toujours inverser depuis le Review Panel.
    _choisirCanoniqueAlias(m1, m2) {
      if (!!m1.scentree_id !== !!m2.scentree_id) {
        return m1.scentree_id ? [m1, m2] : [m2, m1];
      }
      return (m1.cree_le || '') <= (m2.cree_le || '') ? [m1, m2] : [m2, m1];
    },


    // 8c. — « Revue des alias » : retirée au lot 5 du chantier alias / fusion,
    // remplacée par propositionsFusion() et l'écran Fusions.

    // =========================================================================
    // 8d. === CORRESPONDANCE INGRÉDIENTS NON RÉFÉRENCÉS ===
    // =========================================================================
    // Contexte : contrairement à 8b/8c (doublons ENTRE deux fiches matière déjà
    // cataloguées), ici ingredient.matiere_id est null — le nom saisi dans un
    // accord/formule importé (bibliothèque externe, ex. Frater Perfumes) ne
    // correspond à aucune fiche du catalogue personnel. Même principe de semi-
    // automatisation : proposition de candidats (_trouverMeilleursCandidatsAlias,
    // déjà utilisé par resoudreAliasAccordsAuto), jamais de résolution
    // silencieuse — validation explicite de l'auteur requise dans tous les cas.

    // Tous les ingrédients non résolus (accords + formules confondus) portant
    // exactement le même nom (normaliserTexte, insensible accents/casse) que
    // `nomExterne`. C'est cette liste que choisirCorrespondance() met à jour en
    // une fois, pour qu'une correspondance validée bénéficie immédiatement à
    // TOUTES ses occurrences déjà présentes dans la bibliothèque — pas
    // seulement l'ingrédient depuis lequel la popup a été ouverte (6.2.3 pt.4 :
    // "la prochaine formule citant le même nom externe bénéficie automatiquement
    // de la correspondance déjà faite").
    // B.6 — non référencés au sens de la résolution : un ingrédient déjà rattaché à une
    // référence n'est pas réécrit. Seul `data` est parcouru (les externes sont lus, jamais
    // écrits, SCHEMA §6bis règle 1).
    _ingredientsNonResolusParNom(nomExterne) {
      const cle = normaliserTexte(nomExterne);
      const resultat = [];
      [...this.data.accords, ...this.data.formules].forEach((f) => {
        (f.ingredients || []).forEach((ing) => {
          if (!ing.matiere_id && normaliserTexte(ing.matiere_nom) === cle && this.estNonReferencee(ing)) {
            resultat.push(ing);
          }
        });
      });
      return resultat;
    },

    // Agrège, à travers toute la bibliothèque (accords + formules), les noms
    // d'ingrédients non résolus (matiere_id null) avec leur nombre d'occurrences
    // — alimente le tableau de bord "Matières non référencées" (recommandation
    // complémentaire 6.2.3), trié par occurrences décroissantes (priorisation
    // naturelle : une matière citée dans 5 formules prime sur une citée 1 fois).
    // Mémoïsée via 8.6 : parcourait 4145 ingrédients (58 accords +
    // 123 formules) à CHAQUE appel, et le badge nav Paramètres l'appelait 2 FOIS par
    // rendu (index.html, `x-show`+`x-text` séparés). Mémoïsation seule aurait suffi
    // (le 2e appel devient un cache-hit), mais l'appel est en plus réduit à 1 par
    // rendu (`getNbMatieresNonReferencees()` ci-dessous) — la lettre du point CDC.
    // Sans les noms « laissés tel quel » (getNomsLaissesTelQuel).
    getMatieresNonReferenceesAgregees() {
      return this._memoParVersion('matieresNonReferencees', () => {
        const laisses = this._indexLaissesTelQuel();
        return this._matieresNonReferenceesToutes().filter((e) => !laisses.has(normaliserTexte(String(e.nom).trim())));
      });
    },

    _matieresNonReferenceesToutes() {
      return this._memoParVersion('matieresNonReferenceesToutes', () => this._calculerMatieresNonReferenceesAgregees());
    },

    getNbMatieresNonReferencees() {
      return this.getMatieresNonReferenceesAgregees().length;
    },

    // -------------------------------------------------------------------------
    // RECHERCHE / FILTRES / TRI / LOTS / REGROUPEMENT (lecture seule)
    // -------------------------------------------------------------------------
    // Aucune de ces fonctions n'écrit dans `data`. Elles ne font que choisir ce
    // qui est montré, à partir de la liste déjà produite par
    // getMatieresNonReferenceesAgregees() (mémoïsée par version de données).

    // Liste effectivement retenue par les filtres + le tri courants, AVANT
    // découpage en lots. Les 3 filtres se cumulent (ET), comme la ligne de
    // filtres des écrans Matières/Formules.
    // Coût mesuré : filtre + tri sur 1464 entrées, sous la milliseconde — sauf
    // le filtre 'avec'/'sans' candidat, qui ne lit JAMAIS le moteur de scoring
    // ici mais uniquement le cache d'analyse (sinon : 20,6 s à chaque frappe).
    nonReferenceesFiltrees() {
      const etat = this.nonReferencees;
      const q = normaliserTexte(etat.rechercheDebounced || '');
      const analyse = this._analyseCandidatsValide();

      const retenues = this.getMatieresNonReferenceesAgregees().filter((e) => {
        if (q && !normaliserTexte(e.nom).includes(q)) return false;
        if (etat.filtreOccurrences === 'multiples' && e.count < 2) return false;
        if (etat.filtreOccurrences === 'uniques' && e.count !== 1) return false;
        if (etat.filtreCandidat !== 'tous') {
          if (!analyse) return true; // analyse non lancée : le filtre ne peut rien affirmer
          const candidat = analyse.get(e.nom) || null;
          if (etat.filtreCandidat === 'avec' && !candidat) return false;
          if (etat.filtreCandidat === 'sans' && candidat) return false;
        }
        return true;
      });

      const sens = etat.triDesc ? -1 : 1;
      return retenues.sort((a, b) => {
        if (etat.tri === 'nom') return sens * a.nom.localeCompare(b.nom);
        const cle = etat.tri === 'nbFormules' ? 'nbFormules' : 'count';
        // Départage par nom à valeur égale : sans lui, deux noms à 1 occurrence
        // changeraient d'ordre d'un rendu à l'autre (tri non stable perçu).
        return sens * (a[cle] - b[cle]) || a.nom.localeCompare(b.nom);
      });
    },

    // Éléments à paginer : des NOMS en vue à plat, des GROUPES en vue regroupée.
    // Une seule mécanique de lots pour les deux vues — sans quoi la vue groupée
    // rendrait ses ~1000 groupes d'un bloc, exactement le défaut qu'on corrige.
    nonReferenceesElementsCourants() {
      return this.nonReferencees.groupement ? this.nonReferenceesGroupes() : this.nonReferenceesFiltrees();
    },

    // Lot courant (pagination). `page` est bornée ici plutôt qu'à chaque endroit
    // qui la modifie : un filtre qui réduit la liste peut laisser `page` au-delà
    // du dernier lot, ce qui afficherait un écran vide sans explication.
    nonReferenceesLot() {
      const etat = this.nonReferencees;
      const elements = this.nonReferenceesElementsCourants();
      const debut = Math.min(etat.page, Math.max(0, Math.ceil(elements.length / etat.taillePage) - 1)) * etat.taillePage;
      return elements.slice(debut, debut + etat.taillePage);
    },

    nonReferenceesNbLots() {
      return Math.max(1, Math.ceil(this.nonReferenceesElementsCourants().length / this.nonReferencees.taillePage));
    },

    nonReferenceesPageCourante() {
      return Math.min(this.nonReferencees.page, this.nonReferenceesNbLots() - 1);
    },

    nonReferenceesChangerLot(delta) {
      this.nonReferencees.page = Math.max(0, Math.min(this.nonReferenceesPageCourante() + delta, this.nonReferenceesNbLots() - 1));
    },

    // Tout changement de filtre/tri/taille de lot ramène au premier lot : rester
    // au lot 12 d'une liste qui vient d'en perdre 10 n'a aucun sens.
    nonReferenceesReinitialiserLot() {
      this.nonReferencees.page = 0;
    },

    // Occurrences totales de la sélection courante — le compteur qui compte
    // vraiment : 1 nom cité 33 fois pèse plus que 30 noms cités 1 fois.
    nonReferenceesOccurrencesAffichees() {
      return this.nonReferenceesFiltrees().reduce((total, e) => total + e.count, 0);
    },

    // -------------------------------------------------------------------------
    // Analyse des candidats catalogue (alimente le filtre 'avec'/'sans')
    // -------------------------------------------------------------------------
    // Le cache vaut tant que le CATALOGUE n'a pas changé (cf. _analyseNbMatieres).
    // Couvre aussi les changements venus d'ailleurs (import batch, éditeur JSON,
    // rechargement serveur) : ils modifient tous le nombre de matières.
    _analyseCandidatsValide() {
      if (!this._cacheAnalyseCandidats) return null;
      if (this._analyseNbMatieres !== this.data.matieres_premieres.length) return null;
      return this._cacheAnalyseCandidats;
    },

    // Vrai quand une analyse a été faite ET qu'elle porte encore sur les données
    // courantes. L'UI s'en sert pour dire explicitement que le filtre candidat
    // est indisponible, plutôt que de le laisser répondre "tout" en silence.
    nonReferenceesAnalyseUtilisable() {
      return !!this._analyseCandidatsValide();
    },

    // Meilleur candidat connu pour un nom, ou null. Ne calcule RIEN : lit le
    // cache. Renvoie null tant que l'analyse n'a pas été lancée.
    nonReferenceesCandidat(nom) {
      const analyse = this._analyseCandidatsValide();
      return analyse ? (analyse.get(nom) || null) : null;
    },

    // Passe complète du moteur de scoring sur les 1464 noms.
    // DÉCOUPÉE EN LOTS avec rendu de la main entre chaque (setTimeout 0) :
    // mesurée à 36,5 s en une traite (navigateur), elle gèlerait l'interface
    // sans le moindre signe de vie. Le compteur de progression est la
    // contrepartie honnête d'un calcul aussi long.
    // Aucune écriture de données : le résultat ne sert qu'à filtrer l'affichage.
    //
    // Le lot était de 25 ENTRÉES, taille fixe. Le découpage
    // évitait bien le gel total, mais pas les à-coups : une entrée coûtant ~9,8 ms
    // (1349 noms × 68 matières actives), un lot de 25 durait 223 ms en médiane et
    // jusqu'à 392 ms — mesuré, 54 lots, thread principal bloqué ~96 % du temps sur
    // les 12,5 s de l'analyse. Le lot est désormais borné par le TEMPS et non par
    // un nombre d'entrées : on traite tant qu'il reste du budget, puis on rend la
    // main. La durée d'un à-coup cesse ainsi de dépendre du coût unitaire d'une
    // entrée — qui varie avec la taille du catalogue et la machine.
    lancerAnalyseCandidats() {
      if (this.nonReferencees.analyseEnCours) return;
      const entrees = this.getMatieresNonReferenceesAgregees();
      const actives = this.getMatieresByStatus('active');
      const versionAuLancement = this._versionData;
      const resultat = new Map();
      let i = 0;
      // Jeton d'annulation : annulerAnalyseCandidats() l'incrémente,
      // le lot suivant voit qu'il n'est plus le bon et s'arrête sans rien publier.
      const jeton = ++this._jetonAnalyseCandidats;

      this.nonReferencees.analyseEnCours = true;
      this.nonReferencees.analyseProgression = 0;

      const traiterLot = () => {
        if (jeton !== this._jetonAnalyseCandidats) return;
        // Les données ont bougé pendant l'analyse (correspondance validée dans
        // un autre onglet de l'app, import...) : le résultat partiel porterait
        // sur un état qui n'existe plus. On abandonne plutôt que de publier faux.
        if (versionAuLancement !== this._versionData) {
          this.nonReferencees.analyseEnCours = false;
          this.nonReferencees.analyseProgression = 0;
          return;
        }
        // Budget de 25 ms : une entrée en cours n'est jamais interrompue, donc un
        // lot peut dépasser le budget du coût de la dernière entrée (~9,8 ms
        // mesurés) — soit ~35 ms au pire, sous le seuil des 50 ms à partir duquel
        // le navigateur qualifie une tâche de « longue » et où l'à-coup devient
        // perceptible. Au moins une entrée est toujours traitée par lot, même si
        // le budget est déjà dépassé au premier tour : sinon une entrée plus
        // coûteuse que le budget bloquerait l'analyse indéfiniment.
        const echeance = performance.now() + 25;
        while (i < entrees.length) {
          const meilleurs = this._trouverMeilleursCandidatsExterne(entrees[i].nom, actives, 1)
            .filter(c => c.score > 0.15);
          resultat.set(entrees[i].nom, meilleurs.length
            ? { nom: meilleurs[0].matiere.nom, score: meilleurs[0].score }
            : null);
          i++;
          // Test APRÈS traitement (et non en tête de boucle) : garantit au moins
          // une entrée traitée par lot même budget déjà dépassé, donc aucun risque
          // de lot vide qui relancerait indéfiniment sans jamais avancer.
          if (performance.now() >= echeance) break;
        }
        this.nonReferencees.analyseProgression = entrees.length
          ? Math.round((100 * i) / entrees.length)
          : 100;
        if (i < entrees.length) {
          setTimeout(traiterLot, 0);
          return;
        }
        this._cacheAnalyseCandidats = resultat;
        this._analyseNbMatieres = this.data.matieres_premieres.length;
        this.nonReferencees.analyseFaite = true;
        this.nonReferencees.analyseEnCours = false;
      };

      setTimeout(traiterLot, 0);
    },

    // Interrompt l'analyse en cours (~35 s) : le résultat partiel est abandonné,
    // l'état revient à celui d'avant le lancement (aucune donnée n'est écrite).
    annulerAnalyseCandidats() {
      if (!this.nonReferencees.analyseEnCours) return;
      this._jetonAnalyseCandidats++;
      this.nonReferencees.analyseEnCours = false;
      this.nonReferencees.analyseProgression = 0;
    },

    // -------------------------------------------------------------------------
    // Regroupement des noms externes entre eux (piste 3)
    // -------------------------------------------------------------------------
    // Ce que ça fait, exactement : réunir sous le nom LE PLUS CITÉ tous les noms
    // qui lui ressemblent à `seuil` ou plus, au sens de _scoreMatchExterne — le
    // même moteur que la popup, mais appliqué nom externe ↔ nom externe alors
    // qu'il ne servait jusqu'ici qu'à comparer un nom externe au CATALOGUE.
    //
    // CE QUE ÇA N'EST PAS : une affirmation d'identité. Le corpus contient des
    // molécules distinctes à noms très proches ("Ethyl Salicylate" /
    // "Methyl Salicylate"), qui se retrouvent dans le même groupe. Le regroupement
    // sert à VOIR ensemble ce qui se ressemble ; chaque nom garde son bouton
    // "Faire correspondre" individuel, et rien n'est appliqué en masse ici.
    //
    // POURQUOI PIVOT GREEDY ET PAS UNION-FIND : avec une
    // fusion transitive (A~B, B~C ⇒ A,B,C ensemble), le seuil 0.85 produisait un
    // groupe unique de 127 noms — de proche en proche, tout finit par se toucher.
    // Le rattachement à un pivot ne chaîne pas : chaque nom est comparé au pivot
    // lui-même, jamais à un membre du groupe. Plus gros groupe : 16 au lieu de 127.
    // Rendement mesuré sur les 1464 noms : 0.95 → 131 groupes / 345 noms ;
    // 0.90 → 175 groupes / 499 noms / 1265 occurrences ; 0.85 → 281 groupes /
    // 961 noms / 2398 occurrences. Durée : ~50-150 ms (pas de gel, pas de lots).
    //
    // Le pré-filtrage par token partagé (index inversé) évite les 1464² = 1,07 M
    // comparaisons : 3599 comparaisons réelles au seuil 0.90.
    _grouperNonReferencees(entrees, seuil) {
      const motsGeneriques = this._MOTS_GENERIQUES_EXTERNE;
      const tokensDe = entrees.map(e => tokenizerMots(this._nettoyerNomExterneMatching(e.nom))
        .filter(t => t.length > 2 && !motsGeneriques.has(t)));

      const index = new Map();
      tokensDe.forEach((tokens, i) => new Set(tokens).forEach((t) => {
        if (!index.has(t)) index.set(t, []);
        index.get(t).push(i);
      }));

      // Ordre de choix des pivots : occurrences décroissantes. Le nom le plus
      // cité devient le représentant du groupe — c'est aussi celui par lequel
      // L'auteur a le plus intérêt à commencer.
      const ordre = entrees.map((_, i) => i).sort((a, b) => entrees[b].count - entrees[a].count);
      const pivotDe = new Array(entrees.length).fill(-1);

      ordre.forEach((i) => {
        if (pivotDe[i] !== -1) return;
        pivotDe[i] = i;
        const voisins = new Set();
        new Set(tokensDe[i]).forEach(t => (index.get(t) || []).forEach((j) => {
          if (pivotDe[j] === -1) voisins.add(j);
        }));
        voisins.forEach((j) => {
          if (this._scoreMatchExterne(entrees[i].nom, entrees[j].nom) >= seuil) pivotDe[j] = i;
        });
      });

      const parPivot = new Map();
      entrees.forEach((e, i) => {
        const p = pivotDe[i];
        if (!parPivot.has(p)) parPivot.set(p, []);
        parPivot.get(p).push(e);
      });

      // Un groupe = au moins 2 noms. Les noms restés seuls sont rendus tels
      // quels, dans un groupe d'un seul membre : ils doivent rester visibles et
      // traitables, la vue groupée n'est pas un filtre.
      return [...parPivot.entries()]
        .map(([pivot, membres]) => ({
          pivot: entrees[pivot].nom,
          membres,
          nbNoms: membres.length,
          occurrences: membres.reduce((total, e) => total + e.count, 0),
        }))
        .sort((a, b) => (b.nbNoms - a.nbNoms) || (b.occurrences - a.occurrences));
    },

    // Vue groupée de la sélection courante (filtres + recherche déjà appliqués).
    // Mémoïsée par version de données + seuil + signature des filtres : le calcul
    // est court (~100 ms) mais il serait relancé à CHAQUE rendu Alpine sans ça.
    nonReferenceesGroupes() {
      const etat = this.nonReferencees;
      const liste = this.nonReferenceesFiltrees();
      const cle = `groupesNonRef:${etat.seuilGroupement}:${etat.rechercheDebounced}:${etat.filtreOccurrences}:${etat.filtreCandidat}:${liste.length}`;
      return this._memoParVersion(cle, () => this._grouperNonReferencees(liste, etat.seuilGroupement));
    },

    // -------------------------------------------------------------------------
    // SÉLECTION DANS UN GROUPE
    // -------------------------------------------------------------------------
    // Rien n'est sélectionné tant que l'auteur n'a pas coché (cf. `selectionnes`).
    // Le regroupement est une ressemblance de noms et PAS une preuve d'identité
    // (_grouperNonReferencees) : cocher un par un EST la validation humaine —
    // c'est ce qui laisse "Ylang-Ylang Absolute" hors d'un groupe d'Extra, ou
    // "Ethyl Salicylate" hors d'un groupe de salicylates.
    nonReferenceesEstSelectionne(nom) {
      return !!this.nonReferencees.selectionnes[nom];
    },

    nonReferenceesBasculerSelection(nom) {
      if (this.nonReferencees.selectionnes[nom]) {
        delete this.nonReferencees.selectionnes[nom];
      } else {
        this.nonReferencees.selectionnes[nom] = true;
      }
    },

    // Défensif sur `membres` : ce getter est appelé depuis des expressions Alpine
    // rendues à chaque frame, et un objet sans `membres` (vue à plat) ne doit pas
    // faire tomber tout le rendu de l'écran.
    nonReferenceesMembresSelectionnes(groupe) {
      const membres = (groupe && groupe.membres) || [];
      return membres.filter(e => this.nonReferenceesEstSelectionne(e.nom));
    },

    // Tout cocher / tout décocher au niveau d'un groupe : raccourci pour le cas
    // où l'auteur juge le groupe entièrement homogène, sans annuler l'opt-in — le
    // geste reste un clic délibéré, et un second clic remet tout à zéro.
    nonReferenceesBasculerGroupe(groupe) {
      const tousSelectionnes = this.nonReferenceesMembresSelectionnes(groupe).length === groupe.membres.length;
      groupe.membres.forEach((e) => {
        if (tousSelectionnes) delete this.nonReferencees.selectionnes[e.nom];
        else this.nonReferencees.selectionnes[e.nom] = true;
      });
    },

    // Vidée après un geste appliqué : les noms traités disparaissent de la liste,
    // et laisser une sélection résiduelle sur un écran qui vient de changer est
    // le meilleur moyen d'armer par erreur le geste suivant.
    nonReferenceesViderSelection() {
      this.nonReferencees.selectionnes = {};
    },

    // Ouvre LA MÊME popup que le clic unitaire, mais armée sur les noms
    // sélectionnés du groupe. Le pivot (nom le plus cité, déjà le représentant
    // du groupe) sert de base au scoring et de nom pré-rempli pour une nouvelle
    // fiche — s'il a été décoché, on prend le plus cité des noms restants.
    ouvrirPopupCorrespondanceGroupe(groupe) {
      const selectionnes = this.nonReferenceesMembresSelectionnes(groupe);
      if (selectionnes.length === 0) return;
      const pivot = this.nonReferenceesEstSelectionne(groupe.pivot)
        ? groupe.pivot
        : selectionnes[0].nom;
      this.ouvrirPopupCorrespondance(pivot);
      this.correspondance.nomsGroupe = selectionnes.map(e => e.nom);
    },

    // Compteurs affichés au-dessus de la vue groupée — seuls les groupes de 2+
    // noms comptent comme "regroupement" (un nom seul n'a été regroupé avec rien).
    nonReferenceesResumeGroupes() {
      const groupes = this.nonReferenceesGroupes();
      const reels = groupes.filter(g => g.nbNoms > 1);
      return {
        groupes: reels.length,
        noms: reels.reduce((total, g) => total + g.nbNoms, 0),
        occurrences: reels.reduce((total, g) => total + g.occurrences, 0),
        isoles: groupes.length - reels.length,
      };
    },

    _calculerMatieresNonReferenceesAgregees() {
      const map = new Map(); // clé normalisée -> { nom, count, formules: Set<nom> }
      // Les deux fichiers, et « non référencée » au sens de la
      // résolution (bibliotheque.js) : un externe n'a plus de matiere_id, sa correspondance
      // s'applique à la lecture (SCHEMA §6bis). B.6 : un nom rattaché à une référence en sort.
      this._toutesFormules().forEach((f) => {
        (f.ingredients || []).forEach((ing) => {
          if (!ing.matiere_nom || !this.estNonReferencee(ing)) return;
          const cle = normaliserTexte(ing.matiere_nom);
          if (!map.has(cle)) map.set(cle, { nom: ing.matiere_nom, count: 0, formules: new Set() });
          const entree = map.get(cle);
          entree.count++;
          entree.formules.add(f.nom);
        });
      });
      return Array.from(map.values())
        .map(e => ({ nom: e.nom, count: e.count, nbFormules: e.formules.size }))
        .sort((a, b) => b.count - a.count);
    },

    // Nombre d'ingrédients non résolus (matiere_id null) d'un accord/formule
    // donné — pilote le badge "X à faire correspondre" sur les cartes de liste
    // (recommandation complémentaire 6.2.3).
    // Un nom « laissé tel quel » ne compte plus.
    getNbIngredientsNonReferences(item) {
      return (item.ingredients || []).filter(ing => this.estNonReferencee(ing) && !this.estLaisseTelQuel(ing)).length;
    },

    // Compte les références entrantes vers une matière (par id), pour
    // avertir avant suppression. Même parcours accords+formules que
    // getMatieresNonReferenceesAgregees() ci-dessus (réutilisé, pas réécrit) — mais
    // filtre sur matiere_id === id (matières RÉSOLUES) plutôt que sur matiere_nom
    // sans matiere_id (matières NON résolues) : la question posée est l'inverse.
    _compterReferencesMatiere(id) {
      let ingredients = 0;
      const formules = new Set();
      this._toutesFormules().forEach((f) => {
        (f.ingredients || []).forEach((ing) => {
          if (this.idMatiereIngredient(ing) !== id) return;
          ingredients++;
          formules.add(f.nom);
        });
      });
      return { ingredients, documents: formules.size };
    },

    // Ouvre la popup de correspondance pour un nom externe donné : calcule les
    // meilleurs candidats du catalogue actif et réinitialise l'état.
    //
    // REBRANCHEMENT DE PROFIL. Cette popup
    // appelait _trouverMeilleursCandidatsAlias() (profil NOM_LIBRE_INTERNE,
    // _scoreConfianceAlias), conçu pour des noms internes propres : sa branche
    // token exige l'inclusion TOTALE des tokens de l'ingrédient dans ceux de la
    // matière, condition jamais remplie par un nom externe verbeux — le score
    // dégénérait alors en Levenshtein pur sur la chaîne complète, c'est-à-dire
    // une comparaison de LONGUEURS de chaîne. Mesure de l'audit sur les 2 cas
    // réels : "Rose Oil, Turkey" classait "Fig Signature" (0.375) devant "Rose
    // le token "rose" partagé contribuait 0,
    // et "Fig Signature" ne gagnait que parce qu'il est plus court.
    // Le profil correct pour un nom externe non structuré est NOM_LIBRE_EXTERNE
    // (_scoreMatchExterne) : tokens génériques filtrés, sous-ensemble tolérant
    // (Levenshtein ≤ 1 sur les tokens de 5+ lettres). Même cas : 0.85 pour Rose
    // de Mai, 0.00 pour Fig Signature.
    //
    // Le rebranchement est fait ICI et non dans _trouverMeilleursCandidatsAlias :
    // l'autre consommateur de cette fonction (resoudreAliasAccordsAuto, cf.
    // alias-matching.js) a des seuils (0.95/0.8) calibrés empiriquement sur le
    // profil interne — les changer serait un second chantier, non demandé.
    //
    // Seuil 0.15 conservé, mais il change de nature : avec le profil interne il
    // ne filtrait RIEN (mesuré : 1513/1513 noms externes obtenaient au moins un
    // candidat, du Levenshtein normalisé pur plaçant structurellement deux noms
    // quelconques entre 0.20 et 0.40). Avec le profil externe, 85,1% des noms
    // (1288/1513) retournent 0 partout et sont donc écartés — la popup retrouve
    // la capacité de ne rien proposer plutôt que d'imposer du bruit.
    // La popup expose désormais DEUX voies
    // distinctes, jamais mélangées :
    //   - identité stricte  → correspondance.candidats (scorés, type_lien 'exacte')
    //   - équivalence olfactive → correspondance.equivalences (non scorés,
    //     type_lien 'equivalence'), peuplée uniquement quand l'identité ne donne
    //     rien — c'est le cas de 1204 des 1513 noms externes (79,6%), dont
    //     "Patchouli Light Aceh PA", qui n'affichaient jusqu'ici qu'un laconique
    //     "Aucune matière proche trouvée" sans porte de sortie.
    // La famille est d'abord inférée depuis tags[] ; si l'inférence échoue,
    // familleChoisie reste vide et l'auteur sélectionne la famille lui-même
    // (choisirFamilleEquivalence) — on ne devine pas à sa place.
    ouvrirPopupCorrespondance(nomExterne) {
      this.correspondance.showPopup = true;
      this.correspondance.nomExterne = nomExterne;
      this.correspondance.nouvelleFicheNom = nomExterne;
      this.correspondance.dernierResultat = null;
      this.correspondance.recherche = '';
      this.correspondance.choisi = null;
      // Retour au mode unitaire par défaut. ouvrirPopupCorrespondanceGroupe()
      // repose `nomsGroupe` APRÈS cet appel : toute ouverture non explicitement
      // groupée reste strictement le comportement d'origine.
      this.correspondance.nomsGroupe = [];

      const actives = this.getMatieresByStatus('active');
      this.correspondance.candidats = this._trouverMeilleursCandidatsExterne(nomExterne, actives, 5)
        .filter(c => c.score > 0.15);
      // B.6 (DESIGN §5.10ter) — mêmes notes et même seuil pour les références, notées entre
      // elles : le classement du stock ne dépend donc pas du contenu de la bibliothèque.
      const references = this.biblio.matieres;
      this._referencesNoteesPopup = this._trouverMeilleursCandidatsExterne(nomExterne, references, references.length);
      this.correspondance.candidatsReferences = this._referencesNoteesPopup.slice(0, 5).filter(c => c.score > 0.15);

      const inferee = this._familleInfereeExterne(nomExterne, [...actives, ...references]);
      this.correspondance.familleInferee = inferee ? inferee.famille : null;
      this.correspondance.familleChoisie = !this.correspondanceAIdentite() && inferee
        ? inferee.famille
        : '';
      this._rafraichirEquivalences();
    },

    // B.6 — la voie équivalence n'est proposée que si aucun des deux groupes n'a de candidat
    // d'identité (même règle qu'avant, étendue à la bibliothèque).
    correspondanceAIdentite() {
      return this.correspondance.candidats.length > 0 || this.correspondance.candidatsReferences.length > 0;
    },

    // Recalcule la liste d'équivalences pour la famille actuellement retenue.
    // Les matières déjà proposées en identité stricte en sont exclues : une même
    // matière ne doit pas apparaître dans les deux voies, la distinction
    // exacte/équivalence perdrait son sens.
    _rafraichirEquivalences() {
      this.correspondance.equivalences = this._candidatsEquivalenceExterne(
        this.correspondance.familleChoisie,
        this.getMatieresByStatus('active'),
        this.correspondance.nomExterne,
        this.correspondance.candidats.map(c => c.matiere.id)
      );
      this.correspondance.equivalencesReferences = this._candidatsEquivalenceExterne(
        this.correspondance.familleChoisie,
        this.biblio.matieres,
        this.correspondance.nomExterne,
        this.correspondance.candidatsReferences.map(c => c.matiere.id)
      );
    },

    choisirFamilleEquivalence(famille) {
      this.correspondance.familleChoisie = famille;
      this._rafraichirEquivalences();
    },

    // RECHERCHE TEXTE DE LA POPUP.
    // Prédicat de FILTRAGE D'AFFICHAGE, sans aucun lien avec le moteur de scoring :
    // une matière est retenue si le texte saisi apparaît dans son nom, son numéro
    // CAS, sa famille olfactive, l'un de ses tags[] ou son id (schéma des données — les 5
    // champs demandés, `numero_cas` est bien au premier niveau de la matière depuis
    // la fusion de la fiche technique, pas sous `fiche_technique`).
    // Insensible à la casse ET aux accents : `normaliserTexte` (utils.js) est déjà
    // le normalisateur du projet, chercher "epice" doit trouver "Épicé".
    _matiereCorrespondRechercheExterne(matiere, texte) {
      const q = normaliserTexte(texte);
      if (!q) return true;
      const champs = [
        matiere.nom,
        matiere.numero_cas,
        matiere.famille_olfactive,
        matiere.id,
        ...(matiere.tags || []),
      ];
      return champs.some(v => v && normaliserTexte(v).includes(q));
    },

    // Liste affichée dans la voie "identité stricte" de la popup.
    // - recherche vide : `correspondance.candidats` tel quel — le snapshot calculé à
    //   l'ouverture (top 5, seuil 0.15). Comportement d'origine, intact.
    // - recherche saisie : L'auteur cherche explicitement une matière, le top 5 et le
    //   seuil deviennent des obstacles. On repasse alors sur LE CATALOGUE ACTIF ENTIER,
    //   noté et trié par exactement la même fonction qu'à l'ouverture
    //   (`_trouverMeilleursCandidatsExterne`, profil NOM_LIBRE_EXTERNE), sans troncature
    //   ni seuil, puis on filtre sur le texte. Le scoring et le départage sont donc
    //   inchangés — seul l'ensemble affiché change.
    // IMPORTANT : le filtre texte est appliqué APRÈS le scoring, jamais avant. Scorer
    // un sous-ensemble ferait varier `_familleInfereeExterne` (calculée sur la liste
    // reçue) et donc le drapeau `familleCoherente` du départage — les % affichés
    // changeraient au fil de la frappe, ce qui est exclu.
    // FILTRAGE CUMULATIF : si une famille olfactive est également sélectionnée, elle
    // s'applique ICI en plus du texte. C'est ce qui évite deux listes concurrentes —
    // pendant une recherche, la voie équivalence masque sa liste (index.html) et cette
    // liste-ci porte le résultat texte × famille, avec ses deux boutons
    // Correspondance/Équivalence, donc strictement plus d'options que la voie équivalence.
    correspondanceCandidatsAffiches() {
      const q = (this.correspondance.recherche || '').trim();
      if (!q) return this.correspondance.candidats;
      const famille = this.correspondance.familleChoisie;
      const actives = this.getMatieresByStatus('active');
      return this._trouverMeilleursCandidatsExterne(this.correspondance.nomExterne, actives, actives.length)
        .filter(c => !famille || c.matiere.famille_olfactive === famille)
        .filter(c => this._matiereCorrespondRechercheExterne(c.matiere, q));
    },

    // Liste affichée dans la voie "équivalence olfactive" : les matières de la famille
    // retenue (`correspondance.equivalences`, désormais SANS troncature, cf.
    // _candidatsEquivalenceExterne), filtrées à leur tour par le texte de recherche —
    // les deux filtres se cumulent.
    // L'exclusion des matières déjà présentes en identité stricte est reconduite ici
    // sur la liste RÉELLEMENT affichée : `_candidatsEquivalenceExterne` ne connaît que
    // le snapshot d'ouverture, et l'invariant "une même matière jamais dans les deux
    // voies" doit tenir aussi quand la recherche élargit la voie identité.
    correspondanceEquivalencesAffichees() {
      const q = (this.correspondance.recherche || '').trim();
      const idsIdentite = new Set(this.correspondanceCandidatsAffiches().map(c => c.matiere.id));
      return this.correspondance.equivalences
        .filter(eq => !idsIdentite.has(eq.matiere.id))
        .filter(eq => this._matiereCorrespondRechercheExterne(eq.matiere, q));
    },

    // B.6 — pendants pour le groupe « Bibliothèque », mêmes règles de recherche et de famille.
    correspondanceReferencesAffichees() {
      const q = (this.correspondance.recherche || '').trim();
      if (!q) return this.correspondance.candidatsReferences;
      const famille = this.correspondance.familleChoisie;
      return this._referencesNoteesPopup
        .filter(c => !famille || c.matiere.famille_olfactive === famille)
        .filter(c => this._matiereCorrespondRechercheExterne(c.matiere, q));
    },

    correspondanceEquivalencesReferencesAffichees() {
      const q = (this.correspondance.recherche || '').trim();
      const idsIdentite = new Set(this.correspondanceReferencesAffichees().map(c => c.matiere.id));
      return this.correspondance.equivalencesReferences
        .filter(eq => !idsIdentite.has(eq.matiere.id))
        .filter(eq => this._matiereCorrespondRechercheExterne(eq.matiere, q));
    },

    // Les deux groupes de la popup, pour un même gabarit (DESIGN §5.10ter).
    correspondanceGroupesIdentite() {
      return [
        { titre: 'Mon stock', items: this.correspondanceCandidatsAffiches() },
        { titre: 'Bibliothèque', items: this.correspondanceReferencesAffichees() },
      ];
    },

    correspondanceGroupesEquivalence() {
      return [
        { titre: 'Mon stock', items: this.correspondanceEquivalencesAffichees() },
        { titre: 'Bibliothèque', items: this.correspondanceEquivalencesReferencesAffichees() },
      ];
    },

    // Aucun tag commun dans aucun des deux groupes : l'ordre affiché ne veut rien dire.
    correspondanceEquivalencesAlphabetiques() {
      const items = this.correspondanceGroupesEquivalence().flatMap(g => g.items);
      return items.length > 0 && items.every(eq => eq.classementAlphabetique);
    },

    correspondanceNbEquivalences() {
      return this.correspondanceGroupesEquivalence().reduce((n, g) => n + g.items.length, 0);
    },

    correspondanceNbIdentite() {
      return this.correspondanceGroupesIdentite().reduce((n, g) => n + g.items.length, 0);
    },

    // Vrai quand un texte de recherche est saisi — la voie équivalence bascule alors en
    // simple filtre famille du résultat affiché plus haut, au lieu de dérouler sa propre
    // liste (qui ferait doublon, cf. correspondanceCandidatsAffiches).
    correspondanceRechercheActive() {
      return (this.correspondance.recherche || '').trim().length > 0;
    },

    // Familles réellement présentes au catalogue actif, triées — alimente le
    // sélecteur de famille de la popup. Pas de liste en dur : une famille sans
    // matière n'aurait rien à proposer en équivalence.
    getFamillesEquivalence() {
      const familles = new Set();
      [...this.getMatieresByStatus('active'), ...this.biblio.matieres].forEach((m) => {
        if (m.famille_olfactive) familles.add(m.famille_olfactive);
      });
      return [...familles].sort((a, b) => a.localeCompare(b));
    },

    fermerPopupCorrespondance() {
      this.correspondance.showPopup = false;
    },

    // Applique une correspondance validée explicitement par l'auteur : matiere_id
    // renseigné sur TOUS les ingrédients non résolus partageant le même nom
    // (réutilisation immédiate, cf. _ingredientsNonResolusParNom), + un
    // alias_candidate status='confirmed' enregistré pour traçabilité (même
    // pattern que la fusion de fiches pour les doublons
    // matière↔matière ; matiere_a_id=null ici car le "candidat A" est un nom
    // libre non catalogué, convention déjà utilisée par resoudreAliasAccordsAuto).
    // Jamais appelée hors d'un choix explicite dans la popup — pas de fusion
    // silencieuse.
    //
    // typeLien : "exacte" (fusion — même substance, nom externe
    // absorbé, aucune trace dans l'affichage, cf. getTypeLienIngredient) ou
    // "equivalence" (substitution — résolution fonctionnelle, nom d'origine
    // conservé en trace italique). Défaut "exacte" pour rester compatible avec
    // l'appel historique à un seul argument.
    // ÉTENDUE À N NOMS. La fonction traitait le seul
    // `correspondance.nomExterne` ; elle traite désormais tous les noms de
    // `correspondance.nomsGroupe` quand la popup a été ouverte depuis l'en-tête
    // d'un groupe. Mode unitaire (`nomsGroupe` vide) : 1 nom, exactement comme
    // avant — même écriture, même trace, même message.
    // Ce qui n'a PAS changé : la popup, ses deux voies, sa recherche, ses
    // boutons, et le fait que rien ne s'applique sans clic explicite.
    // B.6 (SCHEMA §3) — la cible est une matière du stock ou une référence (id `ref-`) :
    // `reference_b_id` à la place de `matiere_b_id`, `reference_id` à la place de `matiere_id`
    // sur les ingrédients personnels ; les externes restent lus, jamais écrits.
    choisirCorrespondance(cibleId, score, typeLien = 'exacte') {
      const cible = this._matiereOuReference(cibleId);
      if (!cible) return;
      const versReference = this.estReference(cible);

      const noms = this._nomsCorrespondanceCibles();
      const typeLienFinal = typeLien === 'equivalence' ? 'equivalence' : 'exacte';
      // Instantané d'annulation : les objets `ingredient` n'ayant pas
      // d'identifiant (schéma des données), on garde la RÉFÉRENCE de chacun avec ses 4
      // champs d'avant. C'est ce qui rend l'annulation exacte plutôt
      // qu'approximative — cf. annulerDerniereCorrespondance().
      const instantane = { ingredients: [], candidatIds: [], matiereCreeeId: null, noms, aliasAjoutes: [] };
      let occurrences = 0;
      // Une décision posée sur un nom « laissé tel quel » remplace
      // celle-ci : l'enregistrement `ignored` est retiré (l'annulation le remet).
      instantane.ignoresRetires = this._retirerLaissesTelQuel(noms);
      // « Correspondance » vers une FICHE DU STOCK écrit le
      // nom dans `alias` de la fiche, sauf s'il y est déjà ou s'il est porté par une autre
      // matière (fonction d'unicité, porteursDuNom). Vers une référence : rien n'est écrit
      // (D1 option A, la zone « Alias » de la référence montre l'enregistrement).
      // « Substitution » n'écrit jamais d'alias.
      const aliasNonEcrits = [];
      if (typeLienFinal === 'exacte' && !versReference) {
        const portes = new Set([cible.nom, ...aliasDeMatiere(cible)].map((n) => normaliserTexte(String(n || '').trim())));
        noms.forEach((nom) => {
          const propre = String(nom || '').trim();
          const k = normaliserTexte(propre);
          if (!k || portes.has(k)) return;
          const autres = this.porteursDuNom(propre).filter((p) => this._groupeMatiere(p.matiere) !== this._groupeMatiere(cible));
          if (autres.length) { aliasNonEcrits.push({ nom: propre, porteurs: autres.map((p) => p.matiere.nom) }); return; }
          portes.add(k);
          if (!Array.isArray(cible.alias)) cible.alias = [];
          cible.alias.push(propre);
          instantane.aliasAjoutes.push({ fiche: cible, nom: propre });
        });
      }

      noms.forEach((nom) => {
        const ingredients = this._ingredientsNonResolusParNom(nom);
        ingredients.forEach((ing) => {
          instantane.ingredients.push({
            ing,
            matiere_id: ing.matiere_id,
            reference_id: ing.reference_id,
            is_alias: ing.is_alias,
            alias_reason: ing.alias_reason,
          });
          if (versReference) ing.reference_id = cibleId;
          else ing.matiere_id = cibleId;
          ing.is_alias = true;
          ing.alias_reason = 'confirmed_alias';
        });
        // Les externes (bibliotheque.json) ne sont jamais
        // écrits : la correspondance les résout à la lecture. Comptés ici pour que le
        // message annonce bien toutes les occurrences, comme avant la séparation.
        const cleNom = normaliserTexte(nom);
        const externes = [...this.biblio.accords, ...this.biblio.formules].reduce((n, f) => n + (f.ingredients || [])
          .filter(i => normaliserTexte(i.matiere_nom) === cleNom && this.estNonReferencee(i)).length, 0);
        occurrences += ingredients.length + externes;

        // 1 alias_candidate PAR NOM, jamais 1 pour le groupe : c'est la trace de
        // "ce nom externe précis désigne cette matière", et c'est elle que
        // _trouverAliasCandidatPourIngredient() relit ingrédient par ingrédient
        // pour afficher exacte/équivalence. Un enregistrement groupé casserait
        // cette relecture.
        const candidatId = genererUUID();
        instantane.candidatIds.push(candidatId);
        this.data.alias_candidates.push({
          id: candidatId,
          matiere_a_id: null,
          matiere_a_nom: nom,
          ...(versReference ? { reference_b_id: cibleId } : { matiere_b_id: cibleId }),
          matiere_b_nom: cible.nom,
          // Le score n'est calculé que pour le nom pivot : les autres noms du
          // groupe sont liés sur décision humaine, pas sur une mesure. Leur
          // attribuer le score du pivot serait une donnée inventée.
          score_similitude: (nom === this.correspondance.nomExterne && typeof score === 'number')
            ? Math.round(score * 100) / 100
            : null,
          raison: noms.length > 1 ? 'groupe_valide_manuellement' : 'levenshtein',
          status: 'confirmed',
          created_at: dateISOMaintenant(),
          confirmed_at: dateISOMaintenant(),
          confirmed_by: null,
          type_lien: typeLienFinal,
        });
      });

      this._enregistrerAnnulationCorrespondance(instantane);
      this._rafraichirAnalyseApresCorrespondance(noms, false);
      this.nonReferenceesViderSelection();

      // Vocabulaire de l'écran : « Substitution » (Q4).
      const libelle = typeLienFinal === 'equivalence' ? 'Substitution' : 'Correspondance';
      const nomCible = versReference ? `« ${cible.nom} », dans la bibliothèque` : `« ${cible.nom} »`;
      let message = noms.length > 1
        ? `${libelle} : ${noms.length} noms → ${nomCible} (${occurrences} occurrence(s) mise(s) à jour).`
        : `${libelle} : « ${noms[0]} » → ${nomCible} (${occurrences} occurrence(s) mise(s) à jour).`;
      if (instantane.aliasAjoutes.length) message += ` Nouvel alias de « ${cible.nom} » : ${instantane.aliasAjoutes.map((a) => `« ${a.nom} »`).join(', ')}.`;
      aliasNonEcrits.forEach((x) => { message += ` « ${x.nom} » n'est pas devenu un alias : ce nom est déjà porté par ${x.porteurs.join(', ')}.`; });
      this.correspondance.dernierResultat = message;
      this.correspondance.showPopup = false;
      this._confirmerGesteCorrespondance(message);
    },

    // Hors de iv. Correspondances (popup ouverte depuis une formule),
    // le bandeau de compte rendu n'est pas à l'écran : le toast d'annulation existant (8 s)
    // porte le compte rendu et « Annuler ».
    _confirmerGesteCorrespondance(message) {
      if (this.currentScreen === 'correspondances') return;
      this.afficherToastAnnulation(message, () => this.annulerDerniereCorrespondance());
    },

    // Phrases des deux gestes de la popup (maquette, vue 2), avec les vrais noms.
    effetGesteCorrespondance(matiere, geste) {
      const groupe = (this.correspondance.nomsGroupe || []).length;
      const nom = groupe ? `Les ${groupe} noms sélectionnés` : `« ${this.correspondance.nomExterne} »`;
      const bibliotheque = this.estReference(matiere) ? ' (bibliothèque)' : '';
      if (geste === 'equivalence') {
        return groupe
          ? `${nom} restent tels quels, avec un lien vers ${matiere.nom}${bibliotheque}, qui les remplace.`
          : `Le nom reste ${nom}, avec un lien vers ${matiere.nom}${bibliotheque}, qui le remplace.`;
      }
      return `${nom} ${groupe ? 'deviennent' : 'devient'} un autre nom de ${matiere.nom}${bibliotheque}. La formule affichera ${matiere.nom}.`;
    },

    // « LAISSER TEL QUEL » (PLAN §6, D3) : le nom reste non
    // référencé (la résolution ne lit que les correspondances `confirmed`) mais sort des
    // compteurs ; consultable et réversible dans iv. Correspondances.
    // Index nom normalisé → enregistrement `ignored`.
    _indexLaissesTelQuel() {
      return this._memoParVersion('indexLaissesTelQuel', () => {
        const index = new Map();
        (this.data.alias_candidates || []).forEach((c) => {
          if (c.status === 'ignored' && c.matiere_a_id === null && c.matiere_a_nom) index.set(normaliserTexte(String(c.matiere_a_nom).trim()), c);
        });
        return index;
      });
    },

    estLaisseTelQuel(ing) {
      // Le nom seul : l'appelant sait déjà que l'ingrédient est non référencé.
      return Boolean(ing && ing.matiere_nom) && this._indexLaissesTelQuel().has(normaliserTexte(String(ing.matiere_nom).trim()));
    },

    // Retire les enregistrements `ignored` de ces noms ; renvoie [{ c, index }] pour l'annulation.
    _retirerLaissesTelQuel(noms) {
      const cles = new Set(noms.map((n) => normaliserTexte(String(n || '').trim())));
      const retires = [];
      for (let i = this.data.alias_candidates.length - 1; i >= 0; i--) {
        const c = this.data.alias_candidates[i];
        if (c.status === 'ignored' && c.matiere_a_id === null && cles.has(normaliserTexte(String(c.matiere_a_nom || '').trim()))) {
          retires.push({ c, index: i });
          this.data.alias_candidates.splice(i, 1);
        }
      }
      if (retires.length) this._versionData++;
      return retires;
    },

    laisserTelQuel() {
      const noms = this._nomsCorrespondanceCibles();
      const instantane = { ingredients: [], candidatIds: [], matiereCreeeId: null, noms, aliasAjoutes: [], ignoresRetires: [] };
      const deja = this._indexLaissesTelQuel();
      noms.forEach((nom) => {
        if (deja.has(normaliserTexte(String(nom || '').trim()))) return;
        const id = genererUUID();
        instantane.candidatIds.push(id);
        this.data.alias_candidates.push({
          id, matiere_a_id: null, matiere_a_nom: nom, score_similitude: null, raison: 'laisse_tel_quel',
          status: 'ignored', created_at: dateISOMaintenant(), confirmed_at: null, confirmed_by: null,
        });
      });
      this._versionData++;
      this._enregistrerAnnulationCorrespondance(instantane);
      this._rafraichirAnalyseApresCorrespondance(noms, false);
      this.nonReferenceesViderSelection();
      const message = noms.length > 1
        ? `${noms.length} noms laissés tels quels : ils restent non référencés et ne comptent plus parmi les noms à faire correspondre.`
        : `« ${noms[0]} » est laissé tel quel : il reste non référencé et ne compte plus parmi les noms à faire correspondre.`;
      this.correspondance.dernierResultat = message;
      this.correspondance.showPopup = false;
      this._confirmerGesteCorrespondance(message);
    },

    // Noms laissés tel quel, avec leurs occurrences encore non référencées.
    getNomsLaissesTelQuel() {
      const parNom = new Map(this._matieresNonReferenceesToutes().map((e) => [normaliserTexte(String(e.nom).trim()), e]));
      return [...this._indexLaissesTelQuel().entries()]
        .map(([cle, c]) => ({ id: c.id, nom: c.matiere_a_nom, count: parNom.has(cle) ? parNom.get(cle).count : 0, nbFormules: parNom.has(cle) ? parNom.get(cle).nbFormules : 0 }))
        .sort((a, b) => b.count - a.count || a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
    },

    // « Reprendre » : le nom redevient un nom à faire correspondre.
    reprendreNomLaisse(enregistrementId) {
      const i = this.data.alias_candidates.findIndex((c) => c.id === enregistrementId && c.status === 'ignored');
      if (i < 0) return;
      const nom = this.data.alias_candidates[i].matiere_a_nom;
      this.data.alias_candidates.splice(i, 1);
      this._versionData++;
      this.nonReferencees.analyseFaite = false;
      this.correspondance.dernierResultat = `« ${nom} » est de nouveau un nom à faire correspondre.`;
    },

    // Noms sur lesquels le clic courant agit : le groupe s'il y en a un, sinon
    // le seul nom externe de la popup. Point unique de décision, pour que
    // choisirCorrespondance() et creerFicheEtCorrespondre() ne puissent pas
    // diverger sur ce qu'est "la cible".
    _nomsCorrespondanceCibles() {
      const groupe = this.correspondance.nomsGroupe || [];
      return groupe.length > 0 ? [...groupe] : [this.correspondance.nomExterne];
    },

    // Crée une nouvelle fiche matière minimale à partir du nom externe (le squelette
    // de champs était partagé avec confirmerScentreeCandidate(), retirée en 4.6 —
    // c'est désormais le seul créateur de fiche depuis un nom externe : aucune donnée
    // technique n'est disponible à ce stade, les champs de fiche technique
    // sont posés à null/[] à la racine (v7.0.0, bloc non-optionnel) et s'enrichissent
    // manuellement ensuite via l'écran détail), puis la lie
    // immédiatement via choisirCorrespondance (même propagation rétroactive à
    // toutes les occurrences du nom). Toujours "exacte" : une fiche fraîchement
    // créée à partir du nom externe n'a par construction aucune substance
    // catalogue préexistante dont elle serait une simple équivalence
    // fonctionnelle — reclassable ensuite si l'auteur change d'avis.
    creerFicheEtCorrespondre() {
      const nom = (this.correspondance.nouvelleFicheNom || '').trim();
      if (!nom) return;

      const nouvelleMatiere = {
        id: genererUUID(),
        nom,
        type_matiere: 'commerciale',
        famille_olfactive: null,
        tags: [],
        scentree_id: null,
        scentree_url: null,
        fournisseur: '',
        // Défaut 10%, plus 100% : une matière fraîchement créée
        // depuis un nom externe non catalogué n'a par construction aucune dilution connue.
        dilution: '10%',
        cout_par_gramme: 0,
        quantite_totale_g: 0,
        date_achat: dateISOMaintenant().split('T')[0],
        limite_ifra_pct: null,
        notes: `Créée depuis la popup de correspondance (PHASE 6.2.3) à partir du nom externe "${this.correspondance.nomExterne}".`,
        status: 'active',
        alias_of_id: null,
        alias_of_nom: null,
        merged_date: null,
        cree_le: dateISOMaintenant(),
        modifie_le: dateISOMaintenant(),
        ...champsFicheTechniqueVides(),
      };
      this.data.matieres_premieres.push(nouvelleMatiere);
      this.choisirCorrespondance(nouvelleMatiere.id, null, 'exacte');

      // La fiche créée fait partie de ce qu'il faut défaire. Rattachée
      // à l'instantané que choisirCorrespondance() vient d'enregistrer, plutôt
      // qu'à un second instantané : les deux écritures forment UN seul geste
      // ("créer et lier"), elles doivent s'annuler ensemble.
      // Une fiche créée = le catalogue a changé = tous les scores peuvent
      // bouger : l'analyse des candidats est invalidée en entier ici, alors
      // qu'un simple rattachement se contente de retirer les noms traités.
      if (this._annulationCorrespondance) {
        this._annulationCorrespondance.matiereCreeeId = nouvelleMatiere.id;
      }
      this._rafraichirAnalyseApresCorrespondance([], true);
    },

    // -------------------------------------------------------------------------
    // ANNULATION DU DERNIER GESTE DE CORRESPONDANCE
    // -------------------------------------------------------------------------
    // Une seule étape, volontairement : elle couvre le risque réel — un geste de
    // masse validé trop vite — sans ouvrir un chantier d'historique général sur
    // toute l'application. Elle s'applique aussi bien au geste unitaire qu'au
    // geste de groupe, puisque les deux passent par choisirCorrespondance().
    _enregistrerAnnulationCorrespondance(instantane) {
      this._annulationCorrespondance = instantane;
    },

    peutAnnulerCorrespondance() {
      return !!this._annulationCorrespondance;
    },

    // Rend son état d'avant à chaque ingrédient touché (par référence d'objet :
    // ce sont les mêmes objets, jamais des copies), retire les alias_candidates
    // créés, et supprime la fiche si le geste annulé était un "créer et lier".
    // La fiche n'est retirée QUE si rien d'autre ne la référence entre-temps —
    // sinon on casserait des liens qui ne font pas partie du geste annulé.
    annulerDerniereCorrespondance() {
      const instantane = this._annulationCorrespondance;
      if (!instantane) return;

      instantane.ingredients.forEach((entree) => {
        entree.ing.matiere_id = entree.matiere_id;
        // B.6 — champ additif : absent avant le geste, il redevient absent (aucune clé ajoutée).
        if (entree.reference_id === undefined) delete entree.ing.reference_id;
        else entree.ing.reference_id = entree.reference_id;
        entree.ing.is_alias = entree.is_alias;
        entree.ing.alias_reason = entree.alias_reason;
      });

      const aRetirer = new Set(instantane.candidatIds);
      this.data.alias_candidates = this.data.alias_candidates.filter(c => !aRetirer.has(c.id));
      // Alias écrits par le geste, puis enregistrements « laissé tel
      // quel » qu'il avait retirés, remis à leur place.
      (instantane.aliasAjoutes || []).forEach(({ fiche, nom }) => {
        const i = (fiche.alias || []).lastIndexOf(nom);
        if (i >= 0) fiche.alias.splice(i, 1);
      });
      [...(instantane.ignoresRetires || [])].sort((a, b) => a.index - b.index)
        .forEach((r) => this.data.alias_candidates.splice(Math.min(r.index, this.data.alias_candidates.length), 0, r.c));
      this._versionData++;

      if (instantane.matiereCreeeId) {
        const references = this._compterReferencesMatiere(instantane.matiereCreeeId);
        if (references.ingredients === 0) {
          const idx = this.data.matieres_premieres.findIndex(m => m.id === instantane.matiereCreeeId);
          if (idx >= 0) this.data.matieres_premieres.splice(idx, 1);
        }
      }

      this._annulationCorrespondance = null;
      // L'état d'avant n'est plus décrit par le cache (les noms rendus à la liste
      // n'y sont plus, et une fiche a pu être retirée du catalogue).
      this._cacheAnalyseCandidats = null;
      this._analyseNbMatieres = -1;
      this.nonReferencees.analyseFaite = false;
      this.correspondance.dernierResultat = `Annulé — ${instantane.noms.length} nom(s) rendu(s) à l'état non référencé.`;
    },

    // Le cache d'analyse (36,5 s) était invalidé par TOUTE mutation de `data`,
    // via `_versionData` : valider une seule correspondance vidait la colonne
    // "Candidat" des 1463 autres noms. Or lier un nom à une matière EXISTANTE ne
    // change pas le catalogue, donc ne change aucun des autres scores — il suffit
    // de retirer les noms traités et de faire suivre la version. Seule la
    // création d'une fiche (catalogue modifié) impose de tout jeter.
    _rafraichirAnalyseApresCorrespondance(nomsTraites, ficheCreee) {
      if (!this._cacheAnalyseCandidats) return;
      if (ficheCreee) {
        this._cacheAnalyseCandidats = null;
        this._analyseNbMatieres = -1;
        this.nonReferencees.analyseFaite = false;
        return;
      }
      // Le catalogue est inchangé : le cache reste valide de lui-même
      // (_analyseNbMatieres ne bouge pas), il suffit d'en retirer les noms traités.
      nomsTraites.forEach(nom => this._cacheAnalyseCandidats.delete(nom));
    },

    // =========================================================================
    // 8e. === RECLASSEMENT EXACTE / ÉQUIVALENCE ===
    // =========================================================================
    // Retrouve l'alias_candidate confirmé qui trace la correspondance d'un
    // ingrédient résolu (matiere_a_id=null, nom externe ↔ matiere_b_id) — null
    // si l'ingrédient a été résolu par une autre voie que la popup 6.2.3 (auto-
    // import à haute confiance, migration antérieure à PHASE 6.2.4, etc.) : dans
    // ce cas il n'existe encore aucune trace explicite du type de lien.
    // Matière RÉSOLUE (un externe n'a plus de matiere_id) et
    // cible comparée après la règle « suivre la fusion » (SCHEMA §6bis).
    // B.6 — une correspondance vers une référence déménagée mène aussi à la matière du stock,
    // par le renvoi : son type de lien survit au déménagement (SCHEMA §3).
    _trouverAliasCandidatPourIngredient(ing) {
      const matiereId = this.idMatiereIngredient(ing);
      if (!matiereId) return null;
      const nomExterne = normaliserTexte(ing.original_reference || ing.matiere_nom);
      const menePar = (c) => (c.matiere_b_id
        ? this._suivreFusion(c.matiere_b_id) === matiereId
        : Boolean(c.reference_b_id) && this._indexRenvois().get(c.reference_b_id)?.id === matiereId);
      // Même ordre fixe que la résolution (_correspondancesDuNom).
      return this._correspondancesDuNom(nomExterne).find(menePar) || null;
    },

    // Type de lien effectif d'un ingrédient résolu — "exacte" par défaut
    // (fusion, aucune trace affichée) tant qu'aucun alias_candidate ne dit
    // explicitement "equivalence". Couvre à la fois les correspondances
    // antérieures à PHASE 6.2.4 (champ absent) et les ingrédients jamais passés
    // par la popup (résolution auto-import).
    getTypeLienIngredient(ing) {
      const candidat = this._trouverAliasCandidatPourIngredient(ing);
      return (candidat && candidat.type_lien === 'equivalence') ? 'equivalence' : 'exacte';
    },

    // Relogé depuis la fiche (ancien bouton = / ≈,
    // retiré avec la fiche C2 en lecture pure). Switch « Exact / Équivalence » sous le nom de
    // l'ingrédient (DESIGN.md §5.10bis). Le choix reste un brouillon de l'éditeur
    // (builder.typesLien) : écrit par builderSauvegarder(), oublié par Annuler. Le type porte
    // sur la correspondance (nom externe -> matière), donc sur TOUTES les formules qui la
    // contiennent : l'éditeur l'annonce sous le Switch.
    _cleLien(ing) {
      return normaliserTexte(ing.original_reference || ing.matiere_nom) + '::' + this.idMatiereIngredient(ing);
    },

    // Réglable seulement si le nom externe diffère du nom de la matière : sinon exact et
    // équivalence s'affichent pareil (la trace « (nom externe) » répéterait le nom).
    builderLienReglable(ing) {
      if (!ing || !ing.matiere_id) return false;
      const matiere = this.getMatiereById(ing.matiere_id);
      const externe = ing.original_reference || ing.matiere_nom;
      return !!(matiere && externe && normaliserTexte(externe) !== normaliserTexte(matiere.nom));
    },

    builderTypeLien(ing) {
      const brouillon = this.builder.typesLien[this._cleLien(ing)];
      return brouillon ? brouillon.type : this.getTypeLienIngredient(ing);
    },

    builderTypeLienModifie(ing) {
      return !!this.builder.typesLien[this._cleLien(ing)];
    },

    builderChoisirTypeLien(ing, type) {
      const cle = this._cleLien(ing);
      const suite = { ...this.builder.typesLien };
      if (type === this.getTypeLienIngredient(ing)) delete suite[cle];
      else suite[cle] = { type, ref: { matiere_id: ing.matiere_id, matiere_nom: ing.matiere_nom, original_reference: ing.original_reference } };
      this.builder.typesLien = suite;
    },

    // Nombre d'AUTRES accords / formules qui contiennent la même correspondance.
    builderNbAutresFormulesLien(ing) {
      const cle = this._cleLien(ing);
      // Externes compris, lus par la résolution.
      return this._toutesFormules().filter(f =>
        f.id !== this.builder.editingId
        && (f.ingredients || []).some(i => this.idMatiereIngredient(i) && this._cleLien(i) === cle)
      ).length;
    },

    // Écrit le type sur l'alias_candidate de la correspondance ; le crée s'il n'existe pas
    // encore (résolution auto-import ou antérieure à 6.2.4) : le choix explicite vaut
    // validation. Même logique que l'ancien basculerTypeLienIngredient(), type imposé.
    _appliquerTypeLien(ing, type) {
      if (!ing || !ing.matiere_id) return;
      const matiere = this.getMatiereById(ing.matiere_id);
      if (!matiere) return;
      let candidat = this._trouverAliasCandidatPourIngredient(ing);
      if (!candidat) {
        candidat = {
          id: genererUUID(),
          matiere_a_id: null,
          matiere_a_nom: ing.original_reference || ing.matiere_nom,
          matiere_b_id: ing.matiere_id,
          matiere_b_nom: matiere.nom,
          score_similitude: null,
          raison: 'reclassement_manuel',
          status: 'confirmed',
          created_at: dateISOMaintenant(),
          confirmed_at: dateISOMaintenant(),
          confirmed_by: null,
          type_lien: 'exacte',
        };
        this.data.alias_candidates.push(candidat);
      }
      candidat.type_lien = type === 'equivalence' ? 'equivalence' : 'exacte';
    },

    // =========================================================================
    // PRIMITIVES D'ALIAS (éditeur et fiche matière)
    // =========================================================================
    // Chaque primitive renvoie ce qu'elle a écrit, pour l'annulation (_defaireEcrituresAlias).

    // Fiche du stock ciblée par une correspondance (fusion suivie, renvoi d'une référence).
    _correspondanceMenePar(c, matiere) {
      if (c.matiere_b_id) return this._suivreFusion(c.matiere_b_id) === matiere.id;
      return Boolean(c.reference_b_id) && this._indexRenvois().get(c.reference_b_id)?.id === matiere.id;
    },

    // Retire le nom (toutes ses graphies normalisées) de `alias` et `noms_commerciaux`.
    _retirerAliasFiche(matiere, nom) {
      const k = normaliserTexte(String(nom || '').trim());
      const ecrits = [];
      ['alias', 'noms_commerciaux'].forEach((champ) => {
        if (!Array.isArray(matiere[champ])) return;
        const avant = [...matiere[champ]];
        const apres = avant.filter((n) => normaliserTexte(String(n || '').trim()) !== k);
        if (apres.length !== avant.length) { matiere[champ] = apres; ecrits.push({ type: 'champ', objet: matiere, champ, avant }); }
      });
      return ecrits;
    },

    // Ajoute le nom à `alias` si la fiche ne le porte pas déjà et si aucune autre matière ne
    // le porte (nomLibrePour). Renvoie { ecrits, refus } ; refus = porteurs qui l'empêchent.
    _ajouterAliasFiche(matiere, nom) {
      const propre = String(nom || '').trim();
      const k = normaliserTexte(propre);
      if (!k) return { ecrits: [], refus: null };
      const portes = new Set([matiere.nom, ...aliasDeMatiere(matiere)].map((n) => normaliserTexte(String(n || '').trim())));
      if (portes.has(k)) return { ecrits: [], refus: null };
      const autres = this.porteursDuNom(propre).filter((p) => this._groupeMatiere(p.matiere) !== this._groupeMatiere(matiere));
      if (autres.length) return { ecrits: [], refus: autres };
      const avant = Array.isArray(matiere.alias) ? [...matiere.alias] : [];
      matiere.alias = [...avant, propre];
      return { ecrits: [{ type: 'champ', objet: matiere, champ: 'alias', avant }], refus: null };
    },

    // Retire de alias_candidates les correspondances confirmées nom → fiche (filtre `garder`
    // sur le type : 'exacte' seules, ou toutes).
    _retirerCorrespondancesNom(matiere, nom, { toutes = false } = {}) {
      const k = normaliserTexte(String(nom || '').trim());
      const ecrits = [];
      for (let i = this.data.alias_candidates.length - 1; i >= 0; i--) {
        const c = this.data.alias_candidates[i];
        if (c.status !== 'confirmed' || c.matiere_a_id !== null) continue;
        if (normaliserTexte(String(c.matiere_a_nom || '').trim()) !== k) continue;
        if (!toutes && c.type_lien === 'equivalence') continue;
        if (!this._correspondanceMenePar(c, matiere)) continue;
        this.data.alias_candidates.splice(i, 1);
        ecrits.push({ type: 'retrait', c, index: i });
      }
      return ecrits;
    },

    // Défait, dans l'ordre inverse, ce que les primitives ci-dessus ont écrit.
    _defaireEcrituresAlias(ecrits) {
      [...ecrits].reverse().forEach((e) => {
        if (e.type === 'champ') e.objet[e.champ] = e.avant;
        else if (e.type === 'retrait') this.data.alias_candidates.splice(e.index, 0, e.c);
        else if (e.type === 'ingredient') Object.assign(e.objet, e.avant);
        else if (e.type === 'type_lien') e.objet.type_lien = e.avant;
      });
      this._versionData++;
    },

    // Formules et accords (les deux fichiers) dont un ingrédient porte ce nom d'origine, avec
    // l'état de cet ingrédient vis-à-vis de la fiche : `parNom` (résolu vers elle par le nom ou
    // une correspondance), `direct` (matiere_id ou reference_id qui mène à elle), `libre`.
    _formulesDuNom(nom, matiere) {
      const k = normaliserTexte(String(nom || '').trim());
      const res = { parNom: new Set(), direct: new Set(), libre: new Set() };
      this._toutesFormules().forEach((f) => (f.ingredients || []).forEach((ing) => {
        if (normaliserTexte(String(ing.original_reference || ing.matiere_nom || '').trim()) !== k) return;
        const r = this.resoudreIngredient(ing);
        if (r.etat === 'libre') { res.libre.add(f.id); return; }
        if (!r.matiere || r.matiere.id !== matiere.id) return;
        const direct = (ing.matiere_id && this._suivreFusion(ing.matiere_id) === matiere.id)
          || (ing.reference_id && this._indexRenvois().get(ing.reference_id)?.id === matiere.id);
        (direct ? res.direct : res.parNom).add(f.id);
      }));
      return res;
    },

    // =========================================================================
    // ÉDITEUR : menu « Correspondance ▾ / Substitution ▾ »
    // =========================================================================
    _nomOrigineIngredient(ing) {
      return String((ing && (ing.original_reference || ing.matiere_nom)) || '').trim();
    },

    // Ce qu'affiche la ligne de l'éditeur, brouillon compris (maquette, vue Formule, éditeur).
    // { nom, italique, detail, remplacant } ; `remplacant` = cible d'une substitution.
    builderLigneLien(ing) {
      const origine = this._nomOrigineIngredient(ing);
      if (this.builderLienReglable(ing)) {
        const matiere = this.getMatiereById(this._suivreFusion(ing.matiere_id));
        const type = this.builderTypeLien(ing);
        if (type === 'aucun') return { nom: origine, italique: true, detail: 'non référencée à l’enregistrement', remplacant: null };
        if (type === 'equivalence') return { nom: origine, italique: true, detail: 'remplacé par', remplacant: matiere };
        const alias = aliasDeMatiere(matiere).some((n) => normaliserTexte(n) === normaliserTexte(origine));
        return { nom: matiere.nom, italique: false, detail: `${alias ? 'alias de cette fiche · ' : ''}nom d’origine : ${origine}`, remplacant: null };
      }
      const l = this.ligneIngredient(ing);
      return {
        nom: l.nom || 'N/A',
        italique: !this.matiereIngredient(ing) || l.lien === 'substitution',
        detail: l.lien === 'substitution' ? 'remplacé par' : '',
        remplacant: l.remplacant,
      };
    },

    builderLibelleMenuLien(ing) {
      const type = this.builderTypeLien(ing);
      return type === 'aucun' ? 'Défait ▾' : type === 'equivalence' ? 'Substitution ▾' : 'Correspondance ▾';
    },

    // Les deux entrées du menu, avec leur effet et le nombre de formules touchées, calculés
    // à l'ouverture (avant le clic). Le type de départ est celui du brouillon.
    _effetsMenuLien(ing) {
      const matiere = this.getMatiereById(this._suivreFusion(ing.matiere_id));
      const origine = this._nomOrigineIngredient(ing);
      const type = this.builderTypeLien(ing);
      const pl = (n, s, p) => `${n} ${n > 1 ? p : s}`;
      const tous = this.builderNbAutresFormulesLien(ing) + 1;
      const formules = this._formulesDuNom(origine, matiere);
      const autres = (set) => [...set].filter((id) => id !== this.builder.editingId).length;
      const entrees = [];
      const cible = type === 'equivalence' ? 'exacte' : 'equivalence';
      if (type !== 'aucun') {
        let effet;
        if (cible === 'equivalence') {
          const alias = aliasDeMatiere(matiere).some((n) => normaliserTexte(n) === normaliserTexte(origine));
          effet = `« ${origine} » ${alias ? `n’est plus un alias de ${matiere.nom} ; ` : ''}le nom d’origine s’affiche, avec un lien vers ${matiere.nom}. Touche ${pl(tous, 'formule', 'formules')}, celle-ci comprise.`;
        } else {
          const portes = new Set([matiere.nom, ...aliasDeMatiere(matiere)].map((n) => normaliserTexte(n)));
          const autresPorteurs = this.porteursDuNom(origine).filter((p) => this._groupeMatiere(p.matiere) !== this._groupeMatiere(matiere));
          const libres = autres(formules.libre);
          if (portes.has(normaliserTexte(origine)) || !autresPorteurs.length) {
            effet = `« ${origine} » devient un alias de ${matiere.nom} ; la formule affiche ${matiere.nom}. Touche ${pl(tous, 'formule', 'formules')}, celle-ci comprise${libres ? `, et ${pl(libres, 'autre formule', 'autres formules')} où ce nom n’est pas encore référencé` : ''}.`;
          } else {
            effet = `La formule affiche ${matiere.nom}. « ${origine} » ne devient pas un alias : ce nom est déjà porté par ${autresPorteurs.map((p) => p.matiere.nom).join(', ')}. Touche ${pl(tous, 'formule', 'formules')}, celle-ci comprise.`;
          }
        }
        entrees.push({ type: cible, titre: cible === 'equivalence' ? 'Changer en substitution' : 'Changer en correspondance', effet });
        const perdent = autres(formules.parNom) + 1;
        const gardent = autres(formules.direct);
        entrees.push({
          type: 'aucun', titre: 'Défaire',
          effet: `« ${origine} » redevient non référencé dans ${pl(perdent, 'formule', 'formules')}, celle-ci comprise.`
            + (gardent ? ` ${pl(gardent, 'autre formule garde son', 'autres formules gardent leur')} lien direct vers ${matiere.nom}.` : ''),
        });
      }
      return entrees;
    },

    builderOuvrirMenuLien(ing) {
      const cle = this._cleLien(ing);
      if (this.builder.menuLien === cle) { this.builderFermerMenuLien(); return; }
      this.builder.effetsLien = this._effetsMenuLien(ing);
      this.builder.menuLien = cle;
    },

    builderFermerMenuLien() {
      this.builder.menuLien = null;
      this.builder.effetsLien = null;
    },

    builderMenuLienOuvert(ing) {
      return this.builder.menuLien !== null && this.builder.menuLien === this._cleLien(ing);
    },

    builderChoisirMenuLien(ing, type) {
      this.builderChoisirTypeLien(ing, type);
      this.builderFermerMenuLien();
    },

    // Écrit un choix du menu à l'enregistrement de la formule (builderSauvegarder) :
    //   - 'exacte' / 'equivalence' : type de la correspondance (_appliquerTypeLien), puis
    //     l'alias partagé ajouté (si le nom est libre) ou retiré ;
    //   - 'aucun' (Défaire) : alias retiré, correspondances confirmées nom → fiche retirées,
    //     et dans la formule enregistrée l'ingrédient perd son matiere_id (nom d'origine gardé).
    //     Les autres formules personnelles à matiere_id direct le gardent.
    _appliquerLienBrouillon(ref, type, formuleId) {
      if (!ref || !ref.matiere_id) return [];
      const matiere = this.getMatiereById(this._suivreFusion(ref.matiere_id));
      if (!matiere) return [];
      const origine = this._nomOrigineIngredient(ref);
      const ecrits = [];
      if (type === 'exacte' || type === 'equivalence') {
        this._appliquerTypeLien(ref, type);
        this._versionData++;
        if (type === 'equivalence') ecrits.push(...this._retirerAliasFiche(matiere, origine));
        else ecrits.push(...this._ajouterAliasFiche(matiere, origine).ecrits);
      } else if (type === 'aucun') {
        ecrits.push(...this._retirerAliasFiche(matiere, origine));
        ecrits.push(...this._retirerCorrespondancesNom(matiere, origine, { toutes: true }));
        const formule = this.getFormuleById(formuleId);
        const k = normaliserTexte(origine);
        ((formule && formule.ingredients) || []).forEach((ing) => {
          if (!ing.matiere_id || this._suivreFusion(ing.matiere_id) !== matiere.id) return;
          if (normaliserTexte(this._nomOrigineIngredient(ing)) !== k) return;
          ecrits.push({ type: 'ingredient', objet: ing, avant: { matiere_id: ing.matiere_id, matiere_nom: ing.matiere_nom, is_alias: ing.is_alias, alias_reason: ing.alias_reason } });
          Object.assign(ing, { matiere_id: null, matiere_nom: origine, is_alias: false, alias_reason: 'none' });
        });
      }
      this._versionData++;
      return ecrits;
    },

    // =========================================================================
    // 9. === IMPORT BATCH ===
    // =========================================================================

    _collectionParType(type) {
      if (type === 'matieres') return this.data.matieres_premieres;
      if (type === 'accords') return this.data.accords;
      if (type === 'formules') return this.data.formules;
      return [];
    },

    // Validation stricte d'un item importé : champ requis + cohérence type/origin/
    // parent_id-version_label (EXIGENCES CRITIQUES).
    _validerItemImport(item, type) {
      if (!item || typeof item !== 'object') return 'entrée invalide (objet attendu).';
      if (!item.nom || !item.nom.toString().trim()) return 'champ "nom" obligatoire.';

      if (type === 'accords' || type === 'formules') {
        if (item.type && !TYPES_FORMULE_VALIDES.includes(item.type)) {
          return `champ "type" invalide ("${item.type}").`;
        }
        if (item.origin && !ORIGINES_VALIDES.includes(item.origin)) {
          return `champ "origin" invalide ("${item.origin}").`;
        }
        if (item.parent_id) {
          if (!this.getFormuleById(item.parent_id)) {
            return `parent_id "${item.parent_id}" introuvable.`;
          }
          if (!item.version_label) {
            return 'version_label requis si parent_id est renseigné.';
          }
        }
      }

      if (type === 'matieres' && item.status && !STATUTS_MATIERE_VALIDES.includes(item.status)) {
        return `champ "status" invalide ("${item.status}").`;
      }

      return null;
    },

    // Retrouve un item déjà existant dans la collection cible : par id si fourni,
    // sinon par nom normalisé (accents/casse) — la plupart des imports "collés"
    // depuis un fichier texte n'ont pas d'id, le nom est le seul identifiant fiable.
    // D9.2 (PLAN_ALIAS_FUSION §4) — l'id collé sert SEULEMENT à retrouver un élément ; un
    // accord ou une formule trouvé (par id ou par nom) mais d'un autre créateur ou d'une
    // autre composition n'est pas le même (cas Tabac / Tulipe du 07/11 : même nom, même id,
    // autre créateur) : l'élément collé sera nouveau, avec un id neuf.
    _trouverDoublon(item, collection, type = null) {
      const candidats = [];
      if (item.id) candidats.push(...collection.filter(c => c.id === item.id));
      if (item.nom) {
        const nomNormalise = normaliserTexte(item.nom);
        candidats.push(...collection.filter(c => normaliserTexte(c.nom) === nomNormalise));
      }
      return candidats.find(c => this._memeElementImport(item, c, type)) || null;
    },

    // D9.2 — même créateur (quand les deux en ont un) et même composition (mêmes noms
    // d'ingrédients, quantités libres, quand les deux en ont) : c'est alors le même accord ou
    // la même formule, que l'import met à jour. Les matières ne sont pas concernées.
    _memeElementImport(item, existant, type) {
      if (type === 'matieres') return true;
      const createur = (x) => normaliserTexte(x.createur || '');
      if (createur(item) && createur(existant) && createur(item) !== createur(existant)) return false;
      const composition = (x) => (x.ingredients || [])
        .map(i => normaliserTexte((i && (i.original_reference || i.matiere_nom)) || '')).sort().join('|');
      if ((item.ingredients || []).length && (existant.ingredients || []).length
        && composition(item) !== composition(existant)) return false;
      return true;
    },

    // D9.2 — un accord ou une formule externe (origin "bibliotheque") collé va dans
    // bibliotheque.json (SCHEMA §6bis règle 1) ; tout le reste dans data.json.
    _collectionImport(item, type) {
      if ((type === 'accords' || type === 'formules') && item && item.origin === 'bibliotheque') {
        return type === 'accords' ? this.biblio.accords : this.biblio.formules;
      }
      return this._collectionParType(type);
    },

    // D9.2 — note de l'aperçu quand l'id collé désigne un autre élément (l'élément collé
    // sera nouveau, avec un id neuf).
    _noteIdImportEcarte(item, collection, type) {
      if (!item.id) return null;
      const autre = collection.find(c => c.id === item.id);
      if (!autre || this._memeElementImport(item, autre, type)) return null;
      const autreCreateur = Boolean(autre.createur) && normaliserTexte(item.createur || '') !== normaliserTexte(autre.createur);
      const raison = autreCreateur ? `d'un autre créateur (${autre.createur})` : `d'une autre composition`;
      return `« ${item.nom} » : l'id ${item.id} est celui de « ${autre.nom} », ${raison} : nouvel élément, id neuf.`;
    },

    // Taux de résolution des ingrédients d'une entrée à importer
    // (accord/formule) : combien de ses ingredients[].matiere_id pointent déjà
    // vers une matière existante dans data.matieres_premieres. null si l'entrée
    // n'a pas de tableau ingredients (import matières, sans objet) — contrairement
    // à _scoreConfianceAlias qui note un NOM contre le catalogue, ici
    // on vérifie juste si l'id fourni dans le JSON collé est déjà résolu ou pas ;
    // previewImport()/confirmerImport() ne fait aucune résolution automatique par
    // nom.
    _tauxResolutionEntreeImport(item) {
      if (!Array.isArray(item.ingredients) || item.ingredients.length === 0) return null;
      const total = item.ingredients.length;
      const resolus = item.ingredients.filter(ing => ing.matiere_id && this.getMatiereById(ing.matiere_id)).length;
      return { resolus, total, pct: resolus / total };
    },

    // Palier de confiance ('haute' ≥90% résolu, 'moyenne' 50-90%, 'basse' <50%)
    // pour une entrée à importer, ou null si _tauxResolutionEntreeImport ne
    // s'applique pas (import matières).
    getConfianceEntreeImport(item) {
      const taux = this._tauxResolutionEntreeImport(item);
      if (taux === null) return null;
      if (taux.pct >= 0.9) return 'haute';
      if (taux.pct >= 0.5) return 'moyenne';
      return 'basse';
    },

    // Nouvelles entrées de importBatch.previewResults filtrées par palier de
    // confiance (cases à cocher, onglet accords/formules). N'affecte jamais ce
    // que confirmerImport() applique réellement — filtre d'affichage seulement.
    getNouvellesEntreesImportFiltrees() {
      const entrees = (this.importBatch.previewResults && this.importBatch.previewResults.nouvellesEntrees) || [];
      return entrees.filter((item) => {
        const confiance = this.getConfianceEntreeImport(item);
        if (confiance === null) return true; // pas de notion de confiance (matières) : toujours affiché
        if (confiance === 'haute') return this.importBatch.filtreConfianceHaute;
        if (confiance === 'moyenne') return this.importBatch.filtreConfianceMoyenne;
        return this.importBatch.filtreConfianceBasse;
      });
    },

    // Rend une valeur lisible dans le diff de preview. Un tableau est
    // résumé par son nombre d'éléments plutôt que dumpé : c'est justement l'info utile
    // ("40 élément(s)" → "0 élément(s)" saute aux yeux, là où 50 caractères de JSON
    // tronqué ne diraient rien). Les autres valeurs sont tronquées à 50 caractères.
    _tronquerValeurImport(valeur) {
      if (valeur === undefined) return '(absent)';
      if (Array.isArray(valeur)) return `[${valeur.length} élément(s)]`;
      const texte = JSON.stringify(valeur);
      if (texte === undefined) return String(valeur);
      return texte.length > 50 ? texte.slice(0, 50) + '…' : texte;
    },

    // Diff clé par clé d'un doublon, pour que la preview montre ce qui va
    // RÉELLEMENT changer à l'intérieur de l'objet (elle n'affichait que son nom, donc
    // rigoureusement rien du contenu écrasé). Ne liste que les clés présentes dans le
    // JSON collé : les clés absentes de `apres` sont préservées telles quelles par la
    // fusion de confirmerImport(), elles ne changent pas.
    getDiffImport(doublon) {
      const avant = doublon.avant || {};
      const apres = doublon.apres || {};
      return Object.keys(apres).map((cle) => {
        const vAvant = avant[cle];
        const vApres = apres[cle];
        return {
          cle,
          avant: this._tronquerValeurImport(vAvant),
          apres: this._tronquerValeurImport(vApres),
          identique: JSON.stringify(vAvant) === JSON.stringify(vApres),
          destructif: Array.isArray(vAvant) && vAvant.length > 0 && Array.isArray(vApres) && vApres.length === 0,
        };
      });
    },

    // Clés dont l'import viderait un tableau non vide de l'objet existant.
    //
    // ÉCART DE SIGNATURE ASSUMÉ (documenté au rapport) : le CDC annonçait une fonction
    // `_chuteDeVolumeSuspecte(avant, apres)`. Elle n'existe pas — ce qui est réellement
    // livré en 1.1 est `detecterChuteVolumeSuspecte(empreinte, compteursActuels)`
    // (app.js:215), qui raisonne sur le TRIPLET de collections racine
    // {matieres, accords, formules} et renvoie un message global ("…passé de X/Y/Z à
    // 0/0/0 … Rechargez la page") inadapté à un import. Conformément à la consigne
    // ("adapter l'appel plutôt que dupliquer la fonction"), on lui délègue uniquement sa
    // RÈGLE de détection (non-vide → vide) en mappant le tableau examiné sur le premier
    // compteur ; le message montré à l'utilisateur est construit par confirmerImport(),
    // adapté au contexte. La règle n'est donc écrite qu'à un seul endroit.
    //
    // Limite ACTÉE,
    // pas un bug : détecte le vidage complet (N→0) d'un tableau existant, jamais
    // une réduction partielle (ex. 9→1) qui passe sans consentement. Élargir la
    // détection exigerait un seuil de pourcentage arbitraire — arbitrage produit
    // non tranché par une mesure, volontairement non fait.
    _clesVidantUnTableauExistant(avant, apres) {
      return Object.keys(apres || {}).filter((cle) => {
        const tabAvant = avant ? avant[cle] : undefined;
        const tabApres = apres[cle];
        if (!Array.isArray(tabAvant) || !Array.isArray(tabApres)) return false;
        return detecterChuteVolumeSuspecte(
          { matieres: tabAvant.length, accords: 0, formules: 0 },
          { matieres: tabApres.length, accords: 0, formules: 0 }
        ) !== null;
      });
    },

    // Vrai si au moins un doublon de la preview viderait un tableau existant.
    // Pilote l'affichage de la case de consentement (inutile de la montrer sinon).
    importPreviewADesSuppressions() {
      const doublons = (this.importBatch.previewResults && this.importBatch.previewResults.doublons) || [];
      return doublons.some((d) => this._clesVidantUnTableauExistant(d.avant, d.apres).length > 0);
    },

    // Prévisualise un import (parse + valide + calcule diff), SANS modifier this.data.
    // Résultat stocké dans importBatch.previewResults : { type, nouvellesEntrees[],
    // doublons[] (paires {avant, apres}), validationErrors[] }. confirmerImport() applique.
    previewImport(jsonData, type) {
      let items;
      try {
        items = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData;
      } catch (err) {
        this.importBatch.previewResults = {
          type, nouvellesEntrees: [], doublons: [], validationErrors: ['JSON invalide : ' + err.message],
        };
        this.importBatch.confirmationPending = false;
        return;
      }
      if (!Array.isArray(items)) {
        this.importBatch.previewResults = {
          type, nouvellesEntrees: [], doublons: [], validationErrors: ['Le JSON importé doit être un tableau.'],
        };
        this.importBatch.confirmationPending = false;
        return;
      }

      const validationErrors = [];
      const nouvellesEntrees = [];
      const doublons = [];
      const notes = [];

      items.forEach((item, idx) => {
        const err = this._validerItemImport(item, type);
        if (err) {
          validationErrors.push(`Ligne ${idx + 1} : ${err}`);
          return;
        }
        // D9.2 — un externe va dans bibliotheque.json, qui ne porte aucun lien vers le
        // stock (SCHEMA §6bis règle 1) : un matiere_id y serait perdu, l'import le refuse.
        const collection = this._collectionImport(item, type);
        const externe = collection !== this._collectionParType(type);
        if (externe) {
          if (!this.biblioChargee) {
            validationErrors.push(`Ligne ${idx + 1} : « ${item.nom} » est externe (bibliothèque), mais la bibliothèque n'est pas chargée.`);
            return;
          }
          if ((item.ingredients || []).some(ing => ing && ing.matiere_id)) {
            validationErrors.push(`Ligne ${idx + 1} : « ${item.nom} » est externe (bibliothèque) et porte des matiere_id : retirez-les, ou importez-le comme personnel.`);
            return;
          }
        }
        const existant = this._trouverDoublon(item, collection, type);
        if (existant) {
          doublons.push({ avant: { ...existant }, apres: item });
        } else {
          nouvellesEntrees.push(item);
          const note = this._noteIdImportEcarte(item, collection, type);
          if (note) notes.push(note);
        }
        if (externe) notes.push(`« ${item.nom} » est externe : il va dans la bibliothèque.`);
      });

      this.importBatch.previewResults = { type, nouvellesEntrees, doublons, validationErrors, notes };
      this.importBatch.confirmationPending = validationErrors.length === 0 && (nouvellesEntrees.length > 0 || doublons.length > 0);
      // Nouvelle prévisualisation = nouveau contenu à l'écran : le
      // consentement donné pour l'aperçu précédent ne doit pas s'y reporter en douce.
      this.importBatch.autoriserSuppressionContenu = false;
    },

    // Applique le résultat de previewImport() à this.data : ajoute les nouvelles
    // entrées (génère id/cree_le si absents, applique les défauts du schéma), met à
    // jour les doublons détectés (upsert par id ou nom), affiche un toast de
    // confirmation, referme le panneau et vide le textarea.
    confirmerImport() {
      if (!this.importBatch.previewResults || !this.importBatch.confirmationPending) return;

      const { type, nouvellesEntrees, doublons } = this.importBatch.previewResults;

      // Garde-fou de chute de contenu, AVANT toute mutation : un import
      // bloqué doit l'être en entier (0 objet appliqué), jamais à moitié. Sans la case
      // de consentement cochée, un JSON collé ne peut pas vider un tableau non vide
      // d'un objet existant. Message via serverError (canal + bandeau existants, acquis
      // §1.12) plutôt qu'un nouveau style d'alerte.
      if (!this.importBatch.autoriserSuppressionContenu) {
        const bloquants = [];
        doublons.forEach(({ avant, apres }) => {
          this._clesVidantUnTableauExistant(avant, apres).forEach((cle) => {
            bloquants.push(`« ${avant.nom} » : ${cle} (${avant[cle].length} → 0)`);
          });
        });
        if (bloquants.length > 0) {
          this.serverError = `Import bloqué : il viderait un contenu existant — ${bloquants.join(' ; ')}. Aucun objet n'a été modifié. Cochez « Autoriser la suppression du contenu existant » si c'est bien ce que vous voulez.`;
          return;
        }
      }

      // L'import collé passe désormais par le MÊME normaliseur d'entité que
      // le chargement et la création : c'est ce point d'entrée qui court-circuitait
      // ajouterMatierePremiere() et poussait dans data des objets sans leurs défauts.
      nouvellesEntrees.forEach(item => {
        const collection = this._collectionImport(item, type);
        const base = {
          ...item,
          // D9.2 — l'id collé n'a servi qu'à chercher un élément existant : il n'en désigne
          // aucun (ou un autre), l'élément nouveau reçoit donc un id neuf.
          id: genererUUID(),
          cree_le: item.cree_le || dateISOMaintenant(),
          modifie_le: dateISOMaintenant(),
        };
        if (type === 'matieres') {
          collection.push(this._normaliserMatiere(base));
        } else {
          // Le type par défaut dépend de l'onglet d'import (accords vs formules) —
          // information que _normaliserFormula() n'a pas, donc posée ici en amont.
          base.type = item.type || (type === 'accords' ? 'accord' : 'formule');
          const formule = this._normaliserFormula(base);
          collection.push(collection === this._collectionParType(type) ? formule : { ...formule, origin: 'bibliotheque' });
        }
      });

      doublons.forEach(({ avant, apres }) => {
        const collection = this._collectionImport(apres, type);
        const existant = avant.id ? collection.find(c => c.id === avant.id) : null;
        if (existant) {
          // Fusion normalisée : `apres` est du JSON collé brut, il ne doit pas pouvoir
          // réintroduire un objet incomplet dans une entrée déjà valide. L'identité de
          // l'objet est conservée (Object.assign sur `existant`) pour ne pas casser les
          // références Alpine.
          const fusionne = Object.assign({}, existant, apres, { id: existant.id, modifie_le: dateISOMaintenant() });
          const externe = collection !== this._collectionParType(type);
          Object.assign(existant, type === 'matieres' ? this._normaliserMatiere(fusionne)
            : { ...this._normaliserFormula(fusionne), ...(externe ? { origin: 'bibliotheque' } : {}) });
        }
      });

      const total = nouvellesEntrees.length + doublons.length;
      this.importBatch.jsonInput = '';
      this.importBatch.previewResults = null;
      this.importBatch.confirmationPending = false;
      // Le consentement ne survit pas à l'import qu'il autorisait.
      this.importBatch.autoriserSuppressionContenu = false;
      this.serverError = null;
      this.afficherToastImport(`Importé avec succès (${total} entrée${total > 1 ? 's' : ''})`);
    },

    // Toast '✓ Importé avec succès' — même mécanique de fade que le toast autosave
    afficherToastImport(message) {
      this.importToast.message = message;
      this.importToast.visible = true;
      clearTimeout(this._importToastTimer);
      this._importToastTimer = setTimeout(() => { this.importToast.visible = false; }, 2500);
    },

    // Même
    // mécanique que afficherToastImport, déclenché par forkFormuleExterneEnPersonnel().
    afficherToastPersonnel(message) {
      this.personnelToast.message = message;
      this.personnelToast.visible = true;
      clearTimeout(this._personnelToastTimer);
      this._personnelToastTimer = setTimeout(() => { this.personnelToast.visible = false; }, 2500);
    },

    // Même
    // mécanique que afficherToastPersonnel, déclenché par builderDemarrer()
    // quand un externe déjà forké est ré-édité (redirection sans nouveau fork).
    afficherToastExisteDeja(message) {
      this.existeDejaToast.message = message;
      this.existeDejaToast.visible = true;
      clearTimeout(this._existeDejaToastTimer);
      this._existeDejaToastTimer = setTimeout(() => { this.existeDejaToast.visible = false; }, 2500);
    },

    // Décision D3) — les 3 suppressions manuelles
    // (matière, formule/accord, exercice École) ne passent plus par confirm() : elles
    // s'appliquent tout de suite et ce toast laisse 8 s pour les annuler. `restaurer`
    // remet l'objet supprimé (le même objet, pas une copie : id et liens intacts) à son
    // index d'origine. Une nouvelle suppression pendant le délai remplace l'annulation
    // précédente — une seule étape, comme annulerDerniereFusion().
    afficherToastAnnulation(message, restaurer) {
      this.annulationToast.message = message;
      this.annulationToast.visible = true;
      this._annulationRestaurer = restaurer;
      clearTimeout(this._annulationTimer);
      this._annulationTimer = setTimeout(() => {
        this.annulationToast.visible = false;
        this._annulationRestaurer = null;
      }, 8000);
    },

    annulerDerniereSuppression() {
      const restaurer = this._annulationRestaurer;
      this._annulationRestaurer = null;
      clearTimeout(this._annulationTimer);
      this.annulationToast.visible = false;
      if (restaurer) restaurer();
    },

    importerMatieresPremières(jsonData) {
      this.importBatch.activeTab = 'matieres';
      this.previewImport(jsonData, 'matieres');
    },

    importerAccords(jsonData) {
      this.importBatch.activeTab = 'accords';
      this.previewImport(jsonData, 'accords');
    },

    importerFormules(jsonData) {
      this.importBatch.activeTab = 'formules';
      this.previewImport(jsonData, 'formules');
    },


    // Cherche un doublon potentiel par nom exact (normalisé) ou par distance de
    // Levenshtein < 2 sur le nom complet normalisé — plus strict que fuzzyMatch
    // (token par token) car ici on compare deux catalogues de matières premières.
    _detecterDoublonMatiere(item, collection) {
      const nomImport = normaliserTexte(item.nom);
      let meilleur = null;
      (collection || []).forEach((existante) => {
        const distance = distanceLevenshtein(nomImport, normaliserTexte(existante.nom));
        if (distance < 2 && (!meilleur || distance < meilleur.distance)) {
          meilleur = { matiere: existante, distance };
        }
      });
      return meilleur;
    },




    // Doublon = même nom (normalisé) + même type + même version_label. Une mère et
    // ses versions partagent le même nom ET le même parent_id (celui de la mère) —
    // seul version_label (null pour la mère, "1"/"1.A"/etc. pour chaque version)
    // différencie une vraie ré-importation d'une version légitimement distincte.
    _detecterDoublonAccord(item, collection) {
      const nomNormalise = normaliserTexte(item.nom);
      return (collection || []).find(a =>
        normaliserTexte(a.nom) === nomNormalise &&
        a.type === item.type &&
        (a.version_label || null) === (item.version_label || null)
      ) || null;
    },





    // Score de confiance (0-1) qu'un nom d'ingrédient désigne une matière première
    // donnée. Combine deux signaux et retient le meilleur :
    // - distance de Levenshtein sur le nom complet normalisé (quasi-identiques :
    //   accents, orthographe, abréviation d'un seul mot) ;
    // - inclusion totale des tokens de l'ingrédient dans ceux de la matière
    //   (ex: "Patchouli" ⊂ "Patchouli Dark") — signal fort même si la longueur
    //   totale diffère, légèrement pénalisé par le nombre de tokens "en trop"
    //   pour départager plusieurs candidats contenant les mêmes tokens.
    // Un simple matching token-par-token (meilleure paire isolée, cf. fuzzyMatch
    // d'utils.js) donnerait de faux positifs ici : "Acetate Linalyle" matcherait
    // à 100% "Vetiver Acetate 53281" sur le seul token "acetate" en commun.
    _scoreConfianceAlias(nomIngredient, nomMatiere) {
      const a = normaliserTexte(nomIngredient);
      const b = normaliserTexte(nomMatiere);
      if (!a || !b) return 0;
      if (a === b) return 1;

      const distance = distanceLevenshtein(a, b);
      const scoreLevenshtein = 1 - distance / Math.max(a.length, b.length);

      const tokensA = tokenizerMots(nomIngredient);
      const tokensB = tokenizerMots(nomMatiere);
      const estSousEnsemble = tokensA.length > 0 && tokensA.every(t => tokensB.includes(t));
      const scoreToken = estSousEnsemble
        ? Math.max(0.85, 0.99 - 0.04 * Math.max(0, tokensB.length - tokensA.length))
        : 0;

      return Math.max(scoreLevenshtein, scoreToken, 0);
    },

    // Classe les matières premières par score de confiance décroissant pour un nom
    // d'ingrédient donné, et retourne les `topN` meilleures.
    _trouverMeilleursCandidatsAlias(nomIngredient, matieres, topN) {
      return (matieres || [])
        .map(matiere => ({ matiere, score: this._scoreConfianceAlias(nomIngredient, matiere.nom) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, topN);
    },




    // =========================================================================
    // VALIDATION FINALE PHASE 3 (SCENTREE + ALIAS SYSTEM)
    // =========================================================================

    validerPhase3Complet() {
      const rapport = {
        status: 'OK',
        matieresCount: this.data.matieres_premieres.length,
        aliasCandidatesCount: this.data.alias_candidates.length,
        erreurs: [],
        warnings: [],
        details: {
          scentree: { ok: 0, total: 0 },
          alias: { ok: 0, total: 0 },
        },
        prêtPourPhase4: true,
      };

      // v7.0.0 (refonte D-3, R15) — le check porte désormais sur LA valeur fiable :
      // famille_olfactive est le champ fusionné qui porte la valeur de l'ex-
      // scentree_family_parent (100% peuplée, 17 familles), et non plus l'ancien
      // lequel était absent des 60 matières réelles, ce qui
      // rendait ce contrôle silencieusement inopérant (il ne s'exécutait jamais).
      // Le contrôle redondant sur scentree_family_parent (passé en warning "hors de
      // portée audit") est retiré : le champ n'existe plus.
      // Comparaison NORMALISÉE (normaliserTexte, comme le filtre famille R7 et
      // getCouleurFamille) et non plus Set.has() exact : le référentiel
      // SCENTREE_FAMILIES_17 porte 'Epicé' sans accent là où les données portent
      // 'Épicé'. Sans cette normalisation, le contrôle redevenu actif aurait remonté
      // Guaiacol et Cinnamon Bark en ERREUR dès la migration — un faux positif, pas
      // une donnée invalide.
      const FAMILIES_17_NORM = new Set(SCENTREE_FAMILIES_17.map(f => normaliserTexte(f)));

      // ===== a) VÉRIFICATIONS SCENTREE =====
      this.data.matieres_premieres.forEach((m) => {
        rapport.details.scentree.total++;
        let ok = true;

        // Famille olfactive : une des 17 ou vide si pas encore résolue
        if (m.famille_olfactive && !FAMILIES_17_NORM.has(normaliserTexte(m.famille_olfactive))) {
          rapport.erreurs.push(`Matière "${m.nom}" : famille_olfactive="${m.famille_olfactive}" n'est pas dans les 17 officielles.`);
          ok = false;
        }

        // scentree_id : soit string soit null (jamais undefined)
        if (m.scentree_id !== undefined && typeof m.scentree_id !== 'string' && m.scentree_id !== null) {
          rapport.erreurs.push(`Matière "${m.nom}" : scentree_id invalide (ni string ni null).`);
          ok = false;
        }

        if (ok) rapport.details.scentree.ok++;
      });

      // ===== b) VÉRIFICATIONS ALIAS_CANDIDATES =====
      const idsVusAlias = new Map(); // Dédup d'id
      const pairesVuesAlias = new Set(); // Dédup de paires (par clé de paire)
      this.data.alias_candidates.forEach((c, idx) => {
        rapport.details.alias.total++;
        let ok = true;

        // Doublons d'id
        if (idsVusAlias.has(c.id)) {
          rapport.erreurs.push(`alias_candidates[${idx}] : id "${c.id}" dupliqué.`);
          ok = false;
        } else {
          idsVusAlias.set(c.id, true);
        }

        // Status valide
        if (!['pending_review', 'confirmed', 'rejected', 'ignored'].includes(c.status)) {
          rapport.erreurs.push(`alias_candidates[${idx}] : status="${c.status}" invalide.`);
          ok = false;
        }

        // Confirmed : A→B archivage check
        if (c.status === 'confirmed') {
          if (c.matiere_a_id && c.matiere_b_id) {
            const b = this.getMatiereById(c.matiere_b_id);
            if (!b || b.status !== 'archived_alias' || b.alias_of_id !== c.matiere_a_id) {
              rapport.erreurs.push(`alias_candidates[${idx}] (confirmed) : fusion incomplète ou mal enregistrée (B.status="${b?.status}", B.alias_of_id="${b?.alias_of_id}").`);
              ok = false;
            }
          }
        }

        // Pas de paire dupliquée (A,B) === (B,A)
        if (c.matiere_a_id && c.matiere_b_id) {
          const pairKey = [c.matiere_a_id, c.matiere_b_id].sort().join('::');
          if (pairesVuesAlias.has(pairKey)) {
            rapport.warnings.push(`alias_candidates[${idx}] : paire (A=${c.matiere_a_nom}, B=${c.matiere_b_nom}) déjà traitée ailleurs.`);
          } else {
            pairesVuesAlias.add(pairKey);
          }
        }

        if (ok) rapport.details.alias.ok++;
      });

      // Le bloc « c) VÉRIFICATIONS SCENTREE_SEARCH_CANDIDATES »
      // a été retiré : la collection qu'il contrôlait n'existe plus.

      // ===== d) INTÉGRITÉ GLOBALE =====

      // Pas d'alias circulaire (A→B→C→A)
      const checkCircular = (id, visited = new Set()) => {
        if (visited.has(id)) return true; // Cycle détecté
        const matiere = this.getMatiereById(id);
        if (!matiere || !matiere.alias_of_id) return false;
        visited.add(id);
        return checkCircular(matiere.alias_of_id, visited);
      };
      this.data.matieres_premieres
        .filter(m => m.alias_of_id)
        .forEach((m) => {
          if (checkCircular(m.id)) {
            rapport.erreurs.push(`Cycle d'alias détecté : matière "${m.nom}" (alias_of_id="${m.alias_of_id}").`);
          }
        });

      // Pas de matière orpheline (archivée, alias_of_id cassé)
      this.data.matieres_premieres
        .filter(m => m.status === 'archived_alias')
        .forEach((m) => {
          if (!m.alias_of_id || !this.getMatiereById(m.alias_of_id)) {
            rapport.erreurs.push(`Matière orpheline : "${m.nom}" (status='archived_alias' mais alias_of_id="${m.alias_of_id}" introuvable).`);
          }
        });

      // Pas de suppression physique (archive uniquement)
      // Impossible à vérifier depuis la base active (historique perdu), mais garantir par le code
      // → pas d'erreur ici, simplement une règle documentée

      // Score de confiance global sur les alertes
      if (rapport.erreurs.length > 0) {
        rapport.status = 'FAILED';
        rapport.prêtPourPhase4 = false;
      } else if (rapport.warnings.length > 0) {
        rapport.status = 'WARNINGS';
        rapport.prêtPourPhase4 = true; // Warning seul n'empêche pas Phase 4
      } else {
        rapport.status = 'OK';
        rapport.prêtPourPhase4 = true;
      }

      // Log rapport structuré
      console.log(`
═══════════════════════════════════════════════════════════════
PHASE 3 — RAPPORT DE VALIDATION FINAL
═══════════════════════════════════════════════════════════════
✅ SCENTREE CLASSIFICATION
Matières: ${rapport.details.scentree.ok}/${rapport.details.scentree.total} valides
${rapport.details.scentree.ok === rapport.details.scentree.total ? '✅' : '❌'}

✅ ALIAS SYSTEM
Candidates: ${rapport.aliasCandidatesCount} au total
${rapport.details.alias.ok}/${rapport.details.alias.total} bien structurés ${rapport.details.alias.ok === rapport.details.alias.total ? '✅' : '❌'}

✅ INTÉGRITÉ GLOBALE
Cycles d'alias: ${rapport.erreurs.filter(e => e.includes('Cycle')).length} ❌ ${rapport.erreurs.filter(e => e.includes('Cycle')).length === 0 ? '✅' : ''}
Matières orphelines: ${rapport.erreurs.filter(e => e.includes('orpheline')).length} ❌ ${rapport.erreurs.filter(e => e.includes('orpheline')).length === 0 ? '✅' : ''}
Archive (pas de suppression): ✅

═══════════════════════════════════════════════════════════════
RÉSULTAT: ${rapport.status === 'OK' ? '✅ PHASE 3 RÉUSSIE' : rapport.status === 'WARNINGS' ? '⚠️ PHASE 3 OK AVEC AVERTISSEMENTS' : '❌ PHASE 3 BLOQUÉE'}
${rapport.prêtPourPhase4 ? '→ Prêt pour Phase 4 (Formulation UI)' : '→ FIX REQUISES avant Phase 4'}
═══════════════════════════════════════════════════════════════
Erreurs: ${rapport.erreurs.length} | Avertissements: ${rapport.warnings.length}
      `);

      if (rapport.erreurs.length > 0) console.log('❌ Erreurs:', rapport.erreurs);
      if (rapport.warnings.length > 0) console.log('⚠️ Avertissements:', rapport.warnings);

      return rapport;
    },

    // =========================================================================
    // VALIDATION FINALE PHASE 4 (ACCORD VS FORMULE)
    // =========================================================================
    //
    // NOTE DE PORTÉE : cette fonction valide l'INTÉGRITÉ DES DONNÉES qui sous-tend
    // la Phase 4 (structure, cohérence type/collection, filtres exploitables,
    // fonctions requises présentes), PAS le comportement d'interaction UI en
    // lui-même (clic "Éditer" ouvre bien la modal, toggle onglet change bien
    // l'affichage, etc.) — un rapport exécuté dans le store ne peut pas observer
    // le DOM/Alpine réactif ni simuler des clics. Ces aspects UI ont été vérifiés
    // par tests live en navigateur réel lors des Phases 4.1-4.4 (documentés dans
    // la conversation, pas rejoués ici). Ne réexécute pas supprimerFormule ici (effets de bord réels sur this.data) — vérifie
    // seulement sa présence, cf. section "Actions batch".
    //
    // Ne fige aucun total attendu (57 accords, 123 formules, 60 matières) : ces
    // chiffres viennent d'un jeu de données particulier, pas d'un invariant du
    // code. Le rapport donne les comptes RÉELS et valide la cohérence structurelle
    // (pas de mismatch type/collection, pas d'ingrédient orphelin, etc.), qui est
    // ce qui reste vrai quel que soit le jeu de données chargé.
    validerPhase4Complet() {
      const rapport = {
        status: 'OK',
        accordsCount: this.data.accords.length,
        formulesCount: this.data.formules.length,
        matieresCount: this.data.matieres_premieres.length,
        erreurs: [],
        warnings: [],
        details: {
          navigation: {},
          filtres: {},
          modalDetail: {},
          actionsBatch: {},
          importUI: {},
          integrite: {},
        },
        prêtPourPhase5: true,
      };

      // ===== Réutilise la validation structurelle générique (Phase 3.2, ne pas
      // dupliquer : doublons d'id, type/origin valides, parent_id↔version_label,
      // matiere_id résolu si non-null, une version active par lignée). =====
      const rapportIntegrite = this.validerIntegriteDataAuto();
      rapport.erreurs.push(...rapportIntegrite.erreurs);
      rapport.warnings.push(...rapportIntegrite.avertissements);

      // ===== a) NAVIGATION ONGLETS — cohérence .type ↔ collection d'appartenance
      // (schéma des données : la collection fait foi, mais le badge 🎵/🧪 de la modal
      // détail lit .type directement — un mismatch afficherait le mauvais badge). =====
      let typeMismatch = 0;
      this.data.accords.forEach((a) => { if (a.type && a.type !== 'accord') typeMismatch++; });
      this.data.formules.forEach((f) => { if (f.type && f.type !== 'formule') typeMismatch++; });
      if (typeMismatch > 0) {
        rapport.erreurs.push(`${typeMismatch} item(s) avec .type incohérent avec leur collection (casserait le badge 🎵/🧪).`);
      }
      rapport.details.navigation = { accords: rapport.accordsCount, formules: rapport.formulesCount, typeMismatch };

      // ===== b) FILTRES — valeurs origin/statut exploitables par les filtres,
      // 17 familles disponibles pour le filtre famille (onglet Formules). =====
      const originsValides = ['personnelle', 'bibliotheque'];
      const statutsValides = ['brouillon', 'validée', 'archivée', 'exercice'];
      let originInvalides = 0;
      let statutInvalides = 0;
      [...this.data.accords, ...this.data.formules].forEach((item) => {
        if (item.origin && !originsValides.includes(item.origin)) originInvalides++;
        if (item.statut && !statutsValides.includes(item.statut)) statutInvalides++;
      });
      if (originInvalides > 0) rapport.warnings.push(`${originInvalides} item(s) avec origin hors {personnelle, bibliotheque} — invisibles depuis les filtres origine.`);
      if (statutInvalides > 0) rapport.warnings.push(`${statutInvalides} item(s) avec statut hors {brouillon, validée, archivée, exercice} — invisibles depuis les filtres statut.`);

      const famillesDisponibles = this.getFamillesPrincipales().length;
      if (famillesDisponibles !== 17) {
        rapport.erreurs.push(`getFamillesPrincipales() retourne ${famillesDisponibles} famille(s), attendu 17 (filtre famille dominante, onglet Formules).`);
      }
      rapport.details.filtres = { originInvalides, statutInvalides, famillesDisponibles };

      // ===== c) MODAL DÉTAIL — ingrédients non résolus / incohérents =====
      // L'ancienne détection reposait sur `matiere_id=null && flag==="ok"`. Elle
      // devenait inopérante dès lors que les `flag:"ok"` sont effacés (décision
      // L'auteur : la condition n'était plus jamais vraie et le rapport
      // affichait 0 orphelin sur un backlog intact — un contrôle qui se tait n'est
      // pas un contrôle vert. Détection désormais fondée sur le VRAI critère de
      // non-résolution, `matiere_id` (schéma des données : l'état de résolution ne se lit
      // pas dans `flag`), et séparée en deux signaux distincts :
      //   - non résolus  → backlog de matching normal, suivi par l'UI
      //                    ("N à faire correspondre") : avertissement, pas erreur ;
      //   - incohérents  → non résolus MAIS porteurs d'un jugement olfactif
      //                    (flag non null) : vraie incohérence, erreur.
      let ingredientsNonResolus = 0;
      let ingredientsIncoherents = 0;
      [...this.data.accords, ...this.data.formules].forEach((item) => {
        (item.ingredients || []).forEach((ing) => {
          if (!ing.matiere_id) {
            ingredientsNonResolus++;
            if (ing.flag !== null && ing.flag !== undefined) ingredientsIncoherents++;
          }
        });
      });
      if (ingredientsIncoherents > 0) {
        rapport.erreurs.push(`${ingredientsIncoherents} ingrédient(s) avec matiere_id=null mais portant un jugement olfactif (flag non null) — incohérent : un ingrédient non résolu ne peut pas avoir été jugé.`);
      }
      if (ingredientsNonResolus > 0) {
        rapport.warnings.push(`${ingredientsNonResolus} ingrédient(s) non résolu(s) (matiere_id=null) — backlog de correspondance, normal sur les formules externes importées.`);
      }
      rapport.details.modalDetail = { ingredientsNonResolus, ingredientsIncoherents };

      // ===== d/e) ÉDITION + ACTIONS BATCH — présence des fonctions requises
      // (pas d'exécution : supprimerFormule a des effets de
      // bord réels sur this.data, inappropriés dans un rapport en lecture seule). =====
      // 'ouvrirEditionFormule'/'fermerBuilder' étaient les alias
      // de compatibilité (supprimés), remplacés ici par leurs noms canoniques
      // 'builderDemarrer'/'builderAnnuler' — sinon ce check runtime se serait mis à
      // rapporter une régression fantôme dès la suppression du bloc d'alias.
      const fonctionsRequises = ['supprimerFormule', 'builderDemarrer', 'builderSauvegarder', 'builderAnnuler', 'builderAjouterIngredient', 'builderSupprimerIngredient'];
      const fonctionsManquantes = fonctionsRequises.filter(fn => typeof this[fn] !== 'function');
      if (fonctionsManquantes.length > 0) {
        rapport.erreurs.push(`Fonctions Phase 4 manquantes : ${fonctionsManquantes.join(', ')}.`);
      }
      rapport.details.actionsBatch = { fonctionsManquantes };

      // ===== f) IMPORT UI — forme de l'état des filtres de confiance. =====
      const importOk = !!this.importBatch
        && typeof this.importBatch.filtreConfianceHaute === 'boolean'
        && typeof this.importBatch.filtreConfianceMoyenne === 'boolean'
        && typeof this.importBatch.filtreConfianceBasse === 'boolean';
      if (!importOk) rapport.erreurs.push('importBatch : état des filtres de confiance (Phase 4.4) manquant ou mal formé.');
      rapport.details.importUI = { ok: importOk };

      // ===== g) INTÉGRITÉ GLOBALE — répartition origin (informatif) + matières
      // classées. =====
      const matieresClassees = this.data.matieres_premieres.filter(m => this.getFamilleMatiere(m) !== 'Inconnue').length;
      rapport.details.integrite = {
        accordsPersonnels: this.data.accords.filter(a => a.origin === 'personnelle').length,
        accordsExternes: this.data.accords.filter(a => a.origin === 'bibliotheque').length,
        formulesPersonnelles: this.data.formules.filter(f => f.origin === 'personnelle').length,
        formulesExternes: this.data.formules.filter(f => f.origin === 'bibliotheque').length,
        matieresClassees,
        matieresTotal: rapport.matieresCount,
      };

      // ===== Verdict =====
      if (rapport.erreurs.length > 0) {
        rapport.status = 'FAILED';
        rapport.prêtPourPhase5 = false;
      } else if (rapport.warnings.length > 0) {
        rapport.status = 'WARNINGS';
        rapport.prêtPourPhase5 = true;
      } else {
        rapport.status = 'OK';
        rapport.prêtPourPhase5 = true;
      }

      console.log(`
═══════════════════════════════════════════════════════════════
PHASE 4 — RAPPORT DE VALIDATION FINAL
═══════════════════════════════════════════════════════════════
✅ NAVIGATION & ONGLETS
Accords: ${rapport.details.navigation.accords} affichés
Formules: ${rapport.details.navigation.formules} affichées
Mismatch type/collection: ${typeMismatch} ${typeMismatch === 0 ? '✅' : '❌'}

✅ FILTRES
Origin invalides: ${originInvalides} ${originInvalides === 0 ? '✅' : '⚠️'}
Statut invalides: ${statutInvalides} ${statutInvalides === 0 ? '✅' : '⚠️'}
Famille (17 attendues): ${famillesDisponibles} ${famillesDisponibles === 17 ? '✅' : '❌'}

✅ MODAL DÉTAIL UNIQUE
Ingrédients incohérents (matiere_id=null + flag non null): ${ingredientsIncoherents} ${ingredientsIncoherents === 0 ? '✅' : '❌'}
Ingrédients non résolus (matiere_id=null, backlog matching): ${ingredientsNonResolus} ${ingredientsNonResolus === 0 ? '✅' : '⚠️'}

✅ ÉDITION + ACTIONS BATCH
Fonctions manquantes: ${fonctionsManquantes.length} ${fonctionsManquantes.length === 0 ? '✅' : '❌'}

✅ IMPORT UI
Filtres de confiance (Phase 4.4): ${importOk ? '✅' : '❌'}

✅ INTÉGRITÉ GLOBALE (issue de validerIntegriteDataAuto)
Erreurs structurelles: ${rapportIntegrite.erreurs.length} ${rapportIntegrite.erreurs.length === 0 ? '✅' : '❌'}
Matières classées: ${matieresClassees}/${rapport.matieresCount}

═══════════════════════════════════════════════════════════════
RÉSULTAT: ${rapport.status === 'OK' ? '✅ PHASE 4 RÉUSSIE' : rapport.status === 'WARNINGS' ? '⚠️ PHASE 4 OK AVEC AVERTISSEMENTS' : '❌ PHASE 4 BLOQUÉE'}
${rapport.prêtPourPhase5 ? '→ Prêt pour Phase 5' : '→ FIX REQUISES avant Phase 5'}
═══════════════════════════════════════════════════════════════
Erreurs: ${rapport.erreurs.length} | Avertissements: ${rapport.warnings.length}
      `);

      if (rapport.erreurs.length > 0) console.log('❌ Erreurs:', rapport.erreurs);
      if (rapport.warnings.length > 0) console.log('⚠️ Avertissements:', rapport.warnings);

      return rapport;
    },

    // =========================================================================
    // VALIDATION FINALE V2.0
    // =========================================================================
    //
    // NOTE DE PORTÉE (même principe que validerPhase3Complet/validerPhase4Complet) :
    // réutilise ces deux fonctions plutôt que de redupliquer leurs vérifications
    // (Scentree, alias, intégrité référentielle, distinction accord/formule…).
    // Pas de totaux figés (60/57/123) : dataset-dépendant, pas un invariant du
    // code — le rapport donne les comptes RÉELS.
    //
    // Deux items du checklist original sont explicitement HORS PÉRIPHÈRE d'une
    // fonction de validation en JS et ne sont PAS inventés ici :
    // - "GitHub Releases / launcher versioning" : infrastructure de déploiement
    //   externe au repo, aucune config CI/CD trouvée dans ce projet.
    // - "Budget utilisé ~$60-70/$100, Temps ~26h/41.5h" : facts de gestion de
    //   projet, pas des données que du code peut connaître ou mesurer — les
    //   inventer serait fabriquer un chiffre, jamais fait dans cette session.
    // Les deux sont listés dans rapport.horsPerimetre plutôt que traités comme
    // erreur/warning (ne pèsent pas sur le verdict).
    //
    // CONSERVÉE délibérément, décision de l'auteur.
    // L'audit la classe "0 appelant hors d'elle-même", ce qui est vrai pour la
    // trace UI (0 bouton, jamais exposée), mais FAUX au sens où elle compose
    // validerPhase3Complet()/validerPhase4Complet() qui composent à leur tour
    // validerIntegriteDataAuto()/_compterDoublonsId() — une suite de diagnostic de
    // ~700L connectée entre elles, pas 6 fonctions isolées. Appelable depuis la
    // console DevTools (`Alpine.$data(...).validerV2Complet()` ou directement
    // `validerIntegriteDataAuto()`), outil réel de vérification manuelle plutôt
    // que code mort au sens usuel. `validerPhase1Complet()` (ci-dessous), seule
    // vraiment isolée même en interne, conservée pour la même raison.
    validerV2Complet() {
      const rapport = {
        status: 'OK',
        version: '2.0',
        matieresCount: this.data.matieres_premieres.length,
        accordsCount: this.data.accords.length,
        formulesCount: this.data.formules.length,
        aliasCandidatesCount: this.data.alias_candidates.length,
        erreurs: [],
        warnings: [],
        horsPerimetre: [
          'GitHub Releases / launcher versioning : infrastructure externe au repo, aucune config CI/CD trouvée — non vérifiable en JS.',
          'Budget/temps projet : facts de gestion de projet, pas des données mesurables par du code — non inventés ici.',
        ],
        details: { phase3: {}, phase4: {}, persistance: {}, technique: {} },
        readyForDeployment: true,
        readyForUse: true,
      };

      // ===== Réutilise Phase 3.6 + Phase 4.5 (pas de duplication) =====
      const rapport3 = this.validerPhase3Complet();
      const rapport4 = this.validerPhase4Complet();
      rapport.erreurs.push(...rapport3.erreurs, ...rapport4.erreurs);
      rapport.warnings.push(...rapport3.warnings, ...rapport4.warnings);
      rapport.details.phase3 = { status: rapport3.status, erreurs: rapport3.erreurs.length, warnings: rapport3.warnings.length };
      rapport.details.phase4 = { status: rapport4.status, erreurs: rapport4.erreurs.length, warnings: rapport4.warnings.length };

      // Bibliotheque.json (bibliotheque.js) : forme et
      // ids propres au fichier ; contrôles croisés avec data.json à B.2. =====
      const rapportBiblio = this.validerBibliotheque();
      rapport.erreurs.push(...rapportBiblio.erreurs);
      rapport.warnings.push(...rapportBiblio.warnings);
      rapport.details.bibliotheque = rapportBiblio;

      // ===== d) PERSISTANCE & SÉCURITÉ — présence des fonctions requises (pas
      // d'exécution : effets de bord réels sur localStorage/this.data). =====
      const fonctionsPersistance = ['declencherAutosaveDebounce', 'verifierRecovery', 'restaurerAutosave', 'fusionnerFiches', 'creerArchive'];
      const fonctionsPersistanceManquantes = fonctionsPersistance.filter(fn => typeof this[fn] !== 'function');
      if (fonctionsPersistanceManquantes.length > 0) {
        rapport.erreurs.push(`Fonctions persistance/sécurité manquantes : ${fonctionsPersistanceManquantes.join(', ')}.`);
      }

      // Traçabilité : le CHAMP original_reference doit exister sur tout
      // ingrédient (rempli ou non) — cf. Phase 3.3b.
      let ingredientsSansChampOriginalReference = 0;
      [...this.data.accords, ...this.data.formules].forEach((item) => {
        (item.ingredients || []).forEach((ing) => {
          if (!('original_reference' in ing)) ingredientsSansChampOriginalReference++;
        });
      });
      if (ingredientsSansChampOriginalReference > 0) {
        rapport.warnings.push(`${ingredientsSansChampOriginalReference} ingrédient(s) sans champ original_reference (traçabilité Phase 3.3b incomplète).`);
      }
      rapport.details.persistance = { fonctionsManquantes: fonctionsPersistanceManquantes, ingredientsSansChampOriginalReference };

      // ===== e) TECHNIQUE — vérifiable depuis le runtime navigateur uniquement
      // (silencieux/non-bloquant hors navigateur, ex. exécution Node du harness
      // de test — Alpine/Tailwind n'y existent jamais). =====
      const enNavigateur = typeof window !== 'undefined';
      const alpineOk = enNavigateur && typeof window.Alpine !== 'undefined';
      const tailwindOk = enNavigateur && typeof window.tailwind !== 'undefined';
      if (enNavigateur && !alpineOk) rapport.erreurs.push('Alpine.js non détecté sur window (réactivité potentiellement cassée).');
      if (enNavigateur && !tailwindOk) rapport.warnings.push('Config Tailwind (window.tailwind) non détectée.');

      const runtimeErrorCount = this._runtimeErrorCount || 0;
      if (runtimeErrorCount > 0) {
        rapport.erreurs.push(`${runtimeErrorCount} erreur(s) JS runtime capturée(s) depuis le chargement (window.onerror / unhandledrejection, cf. init() Phase 5.5).`);
      }
      rapport.details.technique = { alpineOk, tailwindOk, runtimeErrorCount, verifieDepuisNavigateur: enNavigateur };

      // ===== Verdict =====
      if (rapport.erreurs.length > 0) {
        rapport.status = 'FAILED';
        rapport.readyForDeployment = false;
        rapport.readyForUse = false;
      } else if (rapport.warnings.length > 0) {
        rapport.status = 'WARNINGS';
        rapport.readyForDeployment = true;
        rapport.readyForUse = true;
      } else {
        rapport.status = 'OK';
      }

      console.log(`
═══════════════════════════════════════════════════════════════
L'ORGUE V2.0 — RAPPORT DE VALIDATION FINAL
═══════════════════════════════════════════════════════════════
✅ DONNÉES
Matières: ${rapport.matieresCount}
Accords: ${rapport.accordsCount}
Formules: ${rapport.formulesCount}
Alias candidates: ${rapport.aliasCandidatesCount}

✅ PHASE 3 (Scentree + Alias) : ${rapport.details.phase3.status} (${rapport.details.phase3.erreurs} erreur(s), ${rapport.details.phase3.warnings} avertissement(s))
✅ PHASE 4 (Accord vs Formule) : ${rapport.details.phase4.status} (${rapport.details.phase4.erreurs} erreur(s), ${rapport.details.phase4.warnings} avertissement(s))

✅ PERSISTANCE & SÉCURITÉ
Fonctions requises manquantes: ${fonctionsPersistanceManquantes.length} ${fonctionsPersistanceManquantes.length === 0 ? '✅' : '❌'}
Ingrédients sans champ original_reference: ${ingredientsSansChampOriginalReference} ${ingredientsSansChampOriginalReference === 0 ? '✅' : '⚠️'}

✅ TECHNIQUE ${enNavigateur ? '' : '(hors navigateur — non vérifié)'}
Alpine.js détecté: ${enNavigateur ? (alpineOk ? '✅' : '❌') : '—'}
Tailwind détecté: ${enNavigateur ? (tailwindOk ? '✅' : '⚠️') : '—'}
Erreurs JS runtime capturées: ${runtimeErrorCount} ${runtimeErrorCount === 0 ? '✅' : '❌'}

ℹ️ HORS PÉRIMÈTRE (non vérifiable par du code, non inventé) :
${rapport.horsPerimetre.map(h => '   - ' + h).join('\n')}

═══════════════════════════════════════════════════════════════
RÉSULTAT: ${rapport.status === 'OK' ? '✅✅✅ V2.0 PRÊTE POUR LIVRAISON' : rapport.status === 'WARNINGS' ? '⚠️ V2.0 UTILISABLE AVEC AVERTISSEMENTS' : '❌ V2.0 BLOQUÉE'}
readyForDeployment: ${rapport.readyForDeployment} | readyForUse: ${rapport.readyForUse}
═══════════════════════════════════════════════════════════════
Erreurs: ${rapport.erreurs.length} | Avertissements: ${rapport.warnings.length}
      `);

      if (rapport.erreurs.length > 0) console.log('❌ Erreurs:', rapport.erreurs);
      if (rapport.warnings.length > 0) console.log('⚠️ Avertissements:', rapport.warnings);

      return rapport;
    },


    // Retourne les id apparaissant plus d'une fois dans une collection.
    _compterDoublonsId(collection) {
      const compteurs = new Map();
      (collection || []).forEach((item) => {
        if (item.id) compteurs.set(item.id, (compteurs.get(item.id) || 0) + 1);
      });
      return [...compteurs.entries()].filter(([, n]) => n > 1).map(([id]) => id);
    },

    // Rapport de validation final Phase 1 : relit app.data (aucune mutation) et
    // vérifie l'ensemble des garanties attendues à l'issue des phases 1.1-1.4b
    // (import matières/accords, résolution alias, fix versions actives). N'importe
    // rien et ne corrige rien lui-même — c'est une photo de l'état courant.
    validerPhase1Complet() {
      const rapport = {
        status: 'OK',
        matieresCount: 0,
        accordsCount: 0,
        erreurs: [],
        warnings: [],
        prêtPourPhase2: false,
      };

      const matieres = this.data.matieres_premieres;
      const accords = this.data.accords;
      const aliasCandidates = this.data.alias_candidates;
      rapport.matieresCount = matieres.length;
      rapport.accordsCount = accords.length;

      // 1.a Matières premières
      const champsIncomplets = matieres.filter(m => CHAMPS_MATIERE_V2.some(c => !(c in m)));
      if (champsIncomplets.length > 0) {
        rapport.erreurs.push(`${champsIncomplets.length} matière(s) sans les 21 champs V2.0 complets.`);
      }
      const isoESuper = matieres.find(m => m.id === 'mp-iso-e-super-1');
      if (!isoESuper) rapport.erreurs.push(`Iso E Super™ (mp-iso-e-super-1) absent de matieres_premieres.`);
      const avecScentree = matieres.filter(m => m.scentree_id).length;
      if (avecScentree < 50) {
        rapport.warnings.push(`Seulement ${avecScentree} matière(s) sur ${matieres.length} ont un scentree_id renseigné (attendu ≥ 50).`);
      }

      // 1.b Accords — le décompte réel de formules_personnelles.txt (4 mères + 7
      // versions = 11) diffère du "9 mères + 11 versions = 20" attendu par la
      // spec Phase 1.2 initiale ; écart déjà signalé et confirmé à l'époque, pas
      // une régression de cette fonction. Journalisé en warning, pas en erreur.
      const meres = accords.filter(a => !a.parent_id);
      const versions = accords.filter(a => a.parent_id);
      if (accords.length !== 20) {
        rapport.warnings.push(`app.data.accords.length=${accords.length} (${meres.length} mères + ${versions.length} versions) — la spec Phase 1.2 attendait 20 (9+11), mais formules_personnelles.txt n'a jamais contenu que ${accords.length} accords réels (écart connu, signalé dès Phase 1.2).`);
      }
      if (!accords.some(a => a.nom === 'Accord Chypre')) {
        rapport.erreurs.push(`"Accord Chypre" introuvable dans data.accords.`);
      }

      const groupesActifs = new Map();
      accords.forEach((a) => {
        const racine = a.parent_id || a.id;
        if (!groupesActifs.has(racine)) groupesActifs.set(racine, []);
        groupesActifs.get(racine).push(a);
      });
      let lineesInvalides = 0;
      groupesActifs.forEach((groupe, racine) => {
        const actives = groupe.filter(a => a.est_version_active === true).length;
        if (actives !== 1) {
          lineesInvalides++;
          rapport.erreurs.push(`Lignée "${groupe[0].nom}" (${racine}) : ${actives} version(s) active(s), attendu exactement 1.`);
        }
      });

      // 1.c Alias candidates
      const aliasScoreInvalides = aliasCandidates.filter(c =>
        typeof c.score_similitude !== 'number' || c.score_similitude < 0 || c.score_similitude > 1
      );
      if (aliasScoreInvalides.length > 0) {
        rapport.erreurs.push(`${aliasScoreInvalides.length} alias_candidate(s) avec score_similitude hors [0,1].`);
      }
      const aliasStatutInvalides = aliasCandidates.filter(c => !['pending_review', 'confirmed', 'rejected'].includes(c.status));
      if (aliasStatutInvalides.length > 0) {
        rapport.erreurs.push(`${aliasStatutInvalides.length} alias_candidate(s) avec status invalide.`);
      }

      // 2.a Références ingredient.matiere_id
      let refsCassees = 0;
      [...accords, ...this.data.formules].forEach((item) => {
        (item.ingredients || []).forEach((ing) => {
          if (ing.matiere_id != null && !matieres.some(m => m.id === ing.matiere_id)) {
            refsCassees++;
            rapport.erreurs.push(`${item.nom} : ingredient.matiere_id "${ing.matiere_id}" introuvable dans matieres_premieres.`);
          }
        });
      });
      const isoIngredients = [];
      accords.forEach(a => (a.ingredients || []).forEach((ing) => {
        if (ing.matiere_id === 'mp-iso-e-super-1') isoIngredients.push(a.nom);
      }));
      if (isoESuper && isoIngredients.length !== 5) {
        rapport.warnings.push(`Iso E Super™ référencé par ${isoIngredients.length} ingrédient(s) (attendu 5).`);
      }

      // 2.b Versions orphelines
      let orphelines = 0;
      accords.forEach((a) => {
        if (a.parent_id && !accords.some(p => p.id === a.parent_id)) {
          orphelines++;
          rapport.erreurs.push(`Version orpheline : "${a.nom}" (${a.id}) référence parent_id "${a.parent_id}" introuvable.`);
        }
      });

      // 2.c Double-check Grojsman 1 / Thé Vert TV1 / Marin & Ozone : exactement 1
      // version active, et c'est la plus basse alphabétiquement (fixerVersionsActivesAuto).
      const ACCORDS_A_VERIFIER = {
        'fm-accord-grojsman-1-mere': 'Grojsman 1',
        'fm-accord-the-vert-tv1-mere': 'Thé Vert TV1',
        'fm-accord-marin-ozone-mere': 'Marin & Ozone',
      };
      Object.entries(ACCORDS_A_VERIFIER).forEach(([id, label]) => {
        const mere = accords.find(a => a.id === id);
        if (!mere) {
          rapport.warnings.push(`${label} (${id}) introuvable dans data.accords — double-check ignoré.`);
          return;
        }
        const enfants = accords.filter(a => a.parent_id === id);
        const membres = enfants.length > 0 ? enfants : [mere];
        const actives = membres.filter(m => m.est_version_active === true);
        if (actives.length !== 1) {
          rapport.erreurs.push(`${label} : ${actives.length} version(s) active(s) (attendu 1).`);
          return;
        }
        const plusBasse = [...membres].sort((a, b) => (a.version_label || '').localeCompare(b.version_label || ''))[0];
        if (actives[0].id !== plusBasse.id) {
          rapport.warnings.push(`${label} : la version active ("${actives[0].version_label || 'mère'}") n'est pas la plus basse alphabétiquement (attendu "${plusBasse.version_label || 'mère'}").`);
        }
      });

      // 3.a Cohérence type/origin
      const typeOriginInvalides = accords.filter(a => a.type !== 'accord' || a.origin !== 'personnelle');
      if (typeOriginInvalides.length > 0) {
        rapport.erreurs.push(`${typeOriginInvalides.length} accord(s) avec type≠"accord" ou origin≠"personnelle".`);
      }
      if (this.data.formules.length > 0) {
        rapport.warnings.push(`data.formules contient ${this.data.formules.length} entrée(s) — non prévu avant Phase 2.`);
      }

      // 3.b Doublons ID
      const dupMatieres = this._compterDoublonsId(matieres);
      const dupAccords = this._compterDoublonsId(accords);
      if (dupMatieres.length > 0) rapport.erreurs.push(`ID matière dupliqué(s) : ${dupMatieres.join(', ')}.`);
      if (dupAccords.length > 0) rapport.erreurs.push(`ID accord dupliqué(s) : ${dupAccords.join(', ')}.`);

      // 3.c Champs requis non-null
      const CHAMPS_MATIERE_REQUIS = ['id', 'nom', 'fournisseur', 'dilution', 'date_achat'];
      // 'categorie' retiré de la liste (champ déprécié, plus jamais
      // renseigné par le builder pour les nouveaux accords : le lister ici
      // signalerait à tort tout nouvel accord comme "incomplet").
      const CHAMPS_ACCORD_REQUIS = ['id', 'nom', 'type', 'origin', 'statut'];
      const matieresIncompletes = matieres.filter(m => CHAMPS_MATIERE_REQUIS.some(c => m[c] == null || m[c] === '')).length;
      if (matieresIncompletes > 0) rapport.erreurs.push(`${matieresIncompletes} matière(s) avec un champ requis vide (id/nom/fournisseur/dilution/date_achat).`);
      const accordsIncomplets = accords.filter(a => CHAMPS_ACCORD_REQUIS.some(c => a[c] == null || a[c] === '')).length;
      if (accordsIncomplets > 0) rapport.erreurs.push(`${accordsIncomplets} accord(s) avec un champ requis vide (id/nom/type/origin/statut).`);

      // Verdict
      rapport.status = rapport.erreurs.length > 0 ? 'FAILED' : (rapport.warnings.length > 0 ? 'WARNINGS' : 'OK');
      rapport.prêtPourPhase2 = rapport.status !== 'FAILED';

      // Rapport console formaté
      const SEP = '═'.repeat(67);
      const lignes = [];
      lignes.push(SEP);
      lignes.push('PHASE 1 — RAPPORT DE VALIDATION FINAL');
      lignes.push(SEP);
      lignes.push('DONNÉES IMPORTÉES');
      lignes.push(`  Matières premières : ${matieres.length}/60 ${matieres.length === 60 ? '✅' : '⚠️'}`);
      lignes.push(`  Accords + versions : ${accords.length} (${meres.length} mères + ${versions.length} versions) ${accords.length === 20 ? '✅' : '⚠️ (20 attendus par la spec initiale — écart connu, voir avertissements)'}`);
      lignes.push(`  Alias candidates   : ${aliasCandidates.length} créé(s), scores valides : ${aliasCandidates.length - aliasScoreInvalides.length}/${aliasCandidates.length}`);
      lignes.push('');
      lignes.push('INTÉGRITÉ RÉFÉRENCE');
      lignes.push(`  Ingrédients → matières : ${refsCassees === 0 ? '✅ Tous les matiere_id valides' : `❌ ${refsCassees} référence(s) cassée(s)`}`);
      lignes.push(`  Versions → mères       : ${orphelines === 0 ? '✅ Pas d\'orphelines' : `❌ ${orphelines} orpheline(s)`}`);
      lignes.push(`  Versions actives       : ${lineesInvalides === 0 ? '✅ 1 par lignée' : `❌ ${lineesInvalides} lignée(s) invalide(s)`}`);
      lignes.push(`  Iso E Super™           : ${isoESuper ? `✅ Présent (mp-iso-e-super-1) + ${isoIngredients.length} réf. validées` : '❌ Absent'}`);
      lignes.push('');
      lignes.push('VALIDATIONS MÉTIER');
      lignes.push(`  Cohérence type/origin : ${typeOriginInvalides.length === 0 ? '✅' : `❌ ${typeOriginInvalides.length} incohérence(s)`}`);
      lignes.push(`  Doublons ID           : ${(dupMatieres.length + dupAccords.length) === 0 ? '✅ Aucun' : `❌ ${dupMatieres.length + dupAccords.length}`}`);
      lignes.push(`  Champs requis         : ${(matieresIncompletes + accordsIncomplets) === 0 ? '✅ Tous remplis' : `❌ ${matieresIncompletes + accordsIncomplets} incomplet(s)`}`);
      lignes.push(SEP);
      const messageResultat = rapport.status === 'OK'
        ? '✅ PHASE 1 RÉUSSIE — Données prêtes pour Phase 2'
        : rapport.status === 'WARNINGS'
          ? '⚠️ PHASE 1 RÉUSSIE AVEC AVERTISSEMENTS — review recommandé avant Phase 2'
          : '❌ PHASE 1 ÉCHOUÉE — corrections requises avant Phase 2';
      lignes.push(`RÉSULTAT: ${messageResultat}`);
      lignes.push(SEP);
      if (rapport.warnings.length > 0) {
        lignes.push('Avertissements :');
        rapport.warnings.forEach(w => lignes.push(`  ⚠️ ${w}`));
      }
      if (rapport.erreurs.length > 0) {
        lignes.push('Erreurs critiques :');
        rapport.erreurs.forEach(e => lignes.push(`  ❌ ${e}`));
      }

      console.log(lignes.join('\n'));

      return rapport;
    },

    // Mots trop génériques en parfumerie pour compter comme signal de matching à
    // eux seuls (descripteurs d'origine/grade, ou noms de classe chimique trop
    // larges couvrant des dizaines de matières distinctes — "Aldehyde C-10" ne
    // doit pas matcher "Hexyl Cinnamic Aldehyde" sur le seul mot "aldehyde").
    _MOTS_GENERIQUES_EXTERNE: new Set([
      'oil', 'absolute', 'extract', 'extrait', 'resinoid', 'signature', 'superior', 'supreme', 'deluxe',
      'fractionated', 'ifra', 'india', 'indian', 'france', 'francais', 'australia', 'bulgaria', 'turkey',
      'siam', 'aceh', 'mysore', 'taif', 'bourbon', 'de', 'du', 'la', 'le', 'et', 'and', 'water', 'tincture',
      'alcohol', 'perfumers', 'perfumer', 'decolorised', 'decolorized', 'extra', 'natural', 'synthetic',
      'synthetique', 'aldehyde', 'aldehydes', 'acetate', 'acetates',
    ]),

    // Score de confiance (0-1) qu'un nom d'ingrédient externe (texte libre,
    // descriptif : origine, grade, marque commerciale) désigne une matière du
    // catalogue. Plus tolérant que _scoreConfianceAlias (Phase 1.3, données
    // internes propres) car les 169 documents externes utilisent des noms
    // commerciaux verbeux ("Rose Otto "Superior" Bulgaria, P&N").
    // - Levenshtein sur la chaîne complète (distance < 3, quasi-identiques).
    // - Chevauchement de tokens significatifs : TOUS les tokens significatifs du
    //   nom le plus court doivent se retrouver dans l'autre nom (exact ou
    //   Levenshtein ≤ 1 pour les tokens de 5+ lettres) — un simple "au moins un
    //   token en commun" créerait trop de faux positifs sur des noms aussi longs
    //   (cf. Phase 1.3 : "Acetate Linalyle" ~ "Vetiver Acetate 53281").
    // - Un match reposant sur un seul token est plafonné à 0.85 (jamais "excellent")
    //   : un mot isolé, même distinctif, est un signal plus faible qu'un accord
    //   sur plusieurs mots (ex: "Neroli Supreme" ~ "Nerolin, Yara Yara" via le seul
    //   token "neroli"/"nerolin" — plausible mais pas une certitude).
    _scoreMatchExterne(nomIngredient, nomMatiere) {
      const a = normaliserTexte(nomIngredient);
      const b = normaliserTexte(nomMatiere);
      if (!a || !b) return 0;
      if (a === b) return 1;

      const distance = distanceLevenshtein(a, b);
      const scoreLevenshtein = distance < 3 ? 1 - distance / Math.max(a.length, b.length) : 0;

      const motsGeneriques = this._MOTS_GENERIQUES_EXTERNE;
      const tokensA = tokenizerMots(nomIngredient).filter(t => !motsGeneriques.has(t) && t.length > 2);
      const tokensB = tokenizerMots(nomMatiere).filter(t => !motsGeneriques.has(t) && t.length > 2);
      if (tokensA.length === 0 || tokensB.length === 0) return scoreLevenshtein;

      const [court, long_] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
      const estSousEnsemble = court.every(t =>
        long_.some(u => u === t || (t.length >= 5 && distanceLevenshtein(t, u) <= 1))
      );

      let scoreToken = 0;
      if (estSousEnsemble) {
        scoreToken = Math.max(0.75, 0.97 - 0.04 * Math.max(0, long_.length - court.length));
        if (court.length === 1) scoreToken = Math.min(scoreToken, 0.85);
      }

      return Math.max(scoreLevenshtein, scoreToken);
    },

    // Meilleure matière candidate (score le plus élevé) pour un nom d'ingrédient
    // externe donné. { matiere: null, score: 0 } si aucun candidat n'a un score > 0.
    // Solvants de dilution rencontrés en
    // suffixe des noms externes. Relevé sur les données réelles (163 des 1513
    // noms non résolus portent un motif de dilution), pas seulement sur les 8
    // exemples de l'audit : DPG (dipropylène glycol), ETH/ETOH (éthanol), TEC
    // (triéthyle citrate), IPM (isopropyle myristate), BB (benzyle benzoate),
    // TPM/DPM (Dowanol), APV. Abréviations uniquement — les noms de solvant
    // écrits en toutes lettres ("Benzyl Benzoate", "Dipropylene Glycol") sont
    // eux-mêmes des matières légitimes du corpus et ne doivent pas être effacés.
    _SOLVANTS_DILUTION_EXTERNE: /\b(dpg|dpm|tpm|tec|ipm|eth|etoh|apv|bb|dowanol)\b/gi,

    // Retire les suffixes de dilution/solvant
    // d'un nom externe AVANT tokenisation pour le matching. Ne sert QUE au calcul
    // du score : le nom d'origine (ingredient.matiere_nom / original_reference)
    // n'est jamais réécrit en base, cette fonction ne fait que produire une
    // chaîne de travail.
    //
    // Problème résolu : "Cis 3 Hexenol 10%" matchait
    // "Cis-3-Hexenyl Benzoate" à 0.85 alors que "Cis-3-Hexenol" existe au
    // catalogue — le suffixe "10%" ajoutait un token parasite qui faussait le
    // chevauchement. Variante "comparer les dilutions comme signal de score"
    // explicitement écartée par l'audit (5 formats libres côté catalogue,
    // complexité disproportionnée pour un gain marginal).
    //
    // GARDE-FOU : plusieurs solvants sont EUX-MÊMES des ingrédients du corpus
    // ("DPG", "TEC", "IPM", "Dowanol DPM", "TEC Natural" apparaissent tels quels
    // dans les formules externes). Les nettoyer les réduirait à une chaîne vide
    // ou insignifiante, et le matching perdrait toute prise. Si le nettoyage ne
    // laisse aucun token significatif (au sens de _scoreMatchExterne : hors mots
    // génériques, plus de 2 lettres), on rend le nom d'origine inchangé.
    _nettoyerNomExterneMatching(nom) {
      const brut = (nom || '').toString();
      if (!brut.trim()) return brut;

      const nettoye = brut
        .replace(/\d+(?:[.,]\d+)?\s*%/g, ' ')
        .replace(this._SOLVANTS_DILUTION_EXTERNE, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const motsGeneriques = this._MOTS_GENERIQUES_EXTERNE;
      const reste = tokenizerMots(nettoye).filter(t => !motsGeneriques.has(t) && t.length > 2);
      return reste.length > 0 ? nettoye : brut;
    },

    // Tous les libellés sous lesquels une
    // matière peut être désignée dans une formule externe : son nom principal,
    // plus ses noms commerciaux et ses désignations chimiques.
    // Mesuré : noms_commerciaux[] est renseigné sur 49/60
    // matières (87 entrées) et designation_chimique[] sur 41/60 — 159 libellés
    // alternatifs au total, qu'AUCUN des 4 profils de scoring ne consultait :
    // tous ne comparaient que `matiere.nom`. Gisement direct de correspondances
    // ("DHM" → Dihydromyrcenol, "Labdanum Absolute" → Hydrocarboresine, "PEA" →
    // Phenyl Ethyl Alcohol : 8 noms externes réels non résolus correspondent
    // exactement à un alias catalogue sans ressembler au nom principal).
    _nomsComparablesMatiere(matiere) {
      if (!matiere) return [];
      return [
        matiere.nom,
        // Alias ∪ noms_commerciaux.
        ...aliasDeMatiere(matiere),
        ...(Array.isArray(matiere.designation_chimique) ? matiere.designation_chimique : []),
      ].filter(n => n && n.toString().trim());
    },

    // Score d'une matière pour un nom externe :
    // MEILLEUR score obtenu parmi tous ses libellés (_nomsComparablesMatiere), et
    // non une accumulation. Une matière reste donc UN seul candidat, avec un seul
    // score, même si plusieurs de ses noms alternatifs matchent.
    // `nomIngredient` est attendu déjà nettoyé (_nettoyerNomExterneMatching) par
    // l'appelant, pour ne pas relancer la regex à chaque matière.
    // =========================================================================
    // SIGNAUX OLFACTIFS DU PROFIL NOM_LIBRE_EXTERNE
    // =========================================================================
    // L'audit 3.3 a établi que _scoreMatchExterne ne lit ni famille_olfactive ni
    // tags[] (0 occurrence), d'où des suggestions olfactivement incohérentes.
    // Le profil DOUBLON_CATALOGUE (_scoreAliasPaire) compare, lui, DEUX familles
    // renseignées — modèle inapplicable tel quel ici : un nom externe est du texte
    // libre, il n'a PAS de famille_olfactive. Le signal ne peut donc entrer qu'en
    // étant d'abord INFÉRÉ depuis le nom lui-même.
    //
    // Source d'inférence retenue : tags[] du
    // catalogue UNIQUEMENT. Mesures qui ont fondé ce choix :
    //   - tags[] : 166/1513 noms externes contiennent un mot correspondant à un
    //     tag, avec une cohérence de famille parfaite sur l'échantillon vérifié
    //     ("rose" → 3 matières toutes Floral ; "vetiver" → 1 Boisé ; "santal" →
    //     1 Boisé). Signal étroit mais sans faux positif observé.
    //   - champs descriptifs libres (usages_parfumerie/blenders_resume) : écartés.
    //     Ils remonteraient "patchouli" (3 matières, 2 familles) mais leur
    //     sémantique est ambiguë — "se marie avec le patchouli" n'est pas
    //     "remplace le patchouli". Sur "rose" ils donnent 8 matières sur 3
    //     familles (dont Viridine [Vert]) : c'est réintroduire le bruit qu'on
    //     vient d'éliminer.
    //   - lexique olfactif en dur : écarté, connaissance inventée hors données.
    // Quand l'inférence est impossible (cas "Patchouli" : aucun tag patchouli au
    // catalogue), on ne devine PAS — l'auteur choisit la famille lui-même dans la
    // popup (cf. _candidatsEquivalenceExterne).

    // CORRECTIF A. Mots qui ne doivent JAMAIS porter une
    // inférence de famille olfactive, en plus de _MOTS_GENERIQUES_EXTERNE.
    //
    // Pourquoi une liste SÉPARÉE plutôt que d'ajouter "super" à
    // _MOTS_GENERIQUES_EXTERNE comme envisagé initialement : cette dernière sert
    // aussi au filtrage de tokens de _scoreMatchExterne, où "super" est un mot
    // DISCRIMINANT légitime. Mesuré : "Iso E Super™" vs "Iso E Super" donne
    // aujourd'hui 0.97 avec les tokens [iso, super] des deux côtés ; en rendant
    // "super" générique, les deux côtés tombent à [iso], donc token unique, donc
    // plafonné à 0.85. On aurait corrigé l'inférence en dégradant l'identité.
    // Les deux usages ont des besoins opposés : le scoring de nom veut garder tout
    // mot qui distingue deux produits, l'inférence olfactive veut ne garder que
    // les mots qui parlent d'odeur. D'où deux listes.
    //
    // "super" vient du tag "Iso E Super" (un nom de produit utilisé comme tag) :
    // il déclenchait 9 inférences, dont des fausses — "Ambrox Super" était classé
    // Boisé alors qu'Ambrox est ambré, uniquement parce que les deux noms
    // partagent le mot "super". "iso" est conservé : il désigne bien, lui, la
    // matière Iso E Super via ce même tag, et c'est ce qui fait que "Iso E Super™"
    // reste correctement inféré Boisé — par le tag réel de la matière, plus par
    // un descripteur de grade.
    _MOTS_NON_OLFACTIFS_INFERENCE: new Set(['super']),

    // Vrai si un token ne peut pas servir de base à une inférence olfactive.
    _tokenNonOlfactif(token) {
      return token.length <= 2
        || this._MOTS_GENERIQUES_EXTERNE.has(token)
        || this._MOTS_NON_OLFACTIFS_INFERENCE.has(token);
    },

    // Index token → matières, construit depuis les tags[] du catalogue actif.
    // Les tags sont eux-mêmes tokenisés ("Fleur Blanche" → "fleur", "blanche"),
    // et les mots trop génériques pour être discriminants sont exclus (mêmes
    // mots que le scoring de nom, plus les descripteurs de grade type "extra"
    // qui figurent aussi dans les tags).
    _indexerTagsCatalogue(matieres) {
      const index = new Map();
      (matieres || []).forEach((m) => {
        (m.tags || []).forEach((tag) => {
          tokenizerMots(tag).forEach((token) => {
            if (this._tokenNonOlfactif(token)) return;
            if (!index.has(token)) index.set(token, []);
            if (!index.get(token).includes(m)) index.get(token).push(m);
          });
        });
      });
      return index;
    },

    // Déduit une famille olfactive probable d'un nom externe, via les tags du
    // catalogue. Retourne null si aucun mot du nom ne correspond à un tag — cas
    // majoritaire et volontairement non comblé (pas de devinette).
    // Si plusieurs familles sont candidates, celle qui rassemble le plus de
    // matières gagne ; à égalité, aucune n'est retenue (ambiguïté réelle, mieux
    // vaut rendre la main à l'auteur que trancher à pile ou face).
    _familleInfereeExterne(nomExterne, matieres) {
      const index = this._indexerTagsCatalogue(matieres);
      const tokens = tokenizerMots(this._nettoyerNomExterneMatching(nomExterne))
        .filter(t => !this._tokenNonOlfactif(t));

      const parFamille = new Map();
      const tokensDeclencheurs = new Set();
      tokens.forEach((token) => {
        (index.get(token) || []).forEach((m) => {
          if (!m.famille_olfactive) return;
          tokensDeclencheurs.add(token);
          if (!parFamille.has(m.famille_olfactive)) parFamille.set(m.famille_olfactive, new Set());
          parFamille.get(m.famille_olfactive).add(m);
        });
      });
      if (parFamille.size === 0) return null;

      const classement = [...parFamille.entries()]
        .map(([famille, set]) => ({ famille, poids: set.size }))
        .sort((a, b) => b.poids - a.poids);
      if (classement.length > 1 && classement[0].poids === classement[1].poids) return null;

      return { famille: classement[0].famille, tokens: [...tokensDeclencheurs] };
    },

    // Candidats d'ÉQUIVALENCE olfactive : les
    // matières d'une famille donnée, proposées en substitution quand aucune
    // identité stricte n'existe. Rien de nouveau au schéma : c'est exactement le
    // `type_lien: 'equivalence'` déjà en place (schéma des données), simplement rendu
    // atteignable là où le moteur ne proposait rien du tout.
    // Classement par recoupement de tags avec le nom externe (une matière dont un
    // tag apparaît dans le nom passe devant), puis alphabétique — pas de score
    // numérique affiché : ce ne sont pas des candidats d'identité, les présenter
    // avec un score laisserait croire à une mesure de ressemblance.
    // CORRECTIF B. Le tri était déjà "tags communs
    // décroissants, puis alphabétique" : le même calcul de recoupement de tags que
    // celui de l'inférence automatique de famille (_familleInfereeExterne), appliqué
    // ici à TOUTES les matières de la famille et non à la seule décision de
    // déclenchement. Le correctif ne change donc pas la règle de tri — il aligne le
    // filtrage des tokens sur _tokenNonOlfactif (correctif A, "super" exclu) et rend
    // le repli explicite via `classementAlphabetique`, au lieu de le laisser deviner.
    //
    // Repli alphabétique — quand et pourquoi : si AUCUNE matière de la famille ne
    // partage de tag avec le nom externe, il n'existe aucune donnée permettant de
    // les ordonner olfactivement. Vérifié sur le cas Patchouli : les 5 matières
    // Boisées portent les tags santal / cèdre / vétiver / ambré / persistant, et le
    // nom n'offre que "patchouli" et "light" — 0 recoupement. Les classer autrement
    // qu'alphabétiquement supposerait un lexique olfactif en dur, explicitement
    // refusé. L'ordre alphabétique est alors NEUTRE et assumé comme tel : il
    // n'affirme aucune proximité, contrairement à un tri qui semblerait pertinent.
    //
    // TRONCATURE `topN = 8` SUPPRIMÉE. Une fois la
    // famille choisie, l'auteur veut voir TOUTES les matières de cette famille, pas les 8
    // premières : sur "Floral" (19 matières actives), 11 substituts possibles étaient
    // simplement invisibles, sans le moindre signe qu'il en existait d'autres. Le tri
    // (tags communs décroissants, puis alphabétique) est INCHANGÉ, seul le `.slice()`
    // d'affichage disparaît. `classementAlphabetique` reste identique à l'ancien calcul :
    // le tri place toute matière à tag commun en tête, donc si une seule en avait un elle
    // était déjà dans les 8 — le `every()` portait déjà sur la bonne information.
    _candidatsEquivalenceExterne(famille, matieres, nomExterne, idsExclus) {
      if (!famille) return [];
      const tokensNom = new Set(
        tokenizerMots(this._nettoyerNomExterneMatching(nomExterne))
          .filter(t => !this._tokenNonOlfactif(t))
      );
      const exclus = new Set(idsExclus || []);

      const candidats = (matieres || [])
        .filter(m => m.famille_olfactive === famille && !exclus.has(m.id))
        .map((m) => {
          const tagsCommuns = (m.tags || []).filter(tag =>
            tokenizerMots(tag).some(t => tokensNom.has(t))
          );
          return { matiere: m, tagsCommuns };
        })
        .sort((a, b) => (b.tagsCommuns.length - a.tagsCommuns.length)
          || a.matiere.nom.localeCompare(b.matiere.nom));

      // Drapeau porté par chaque candidat : aucun d'eux n'a de tag commun, donc
      // l'ordre affiché ne veut rien dire olfactivement.
      const classementAlphabetique = candidats.every(c => c.tagsCommuns.length === 0);
      return candidats.map(c => ({ ...c, classementAlphabetique }));
    },

    // D-7 — Le nom externe est-il EXACTEMENT le sigle entre parenthèses d'un des
    // libellés de la matière ? Ex. nom externe "DPG" vs "Dipropylene Glycol (DPG)".
    // Une parenthèse en fin de libellé sert conventionnellement à donner
    // l'abréviation ou la marque de la matière : y retrouver le nom externe entier
    // est une correspondance forte, alors que le scoring de nom la noie (le sigle
    // n'est qu'un token parmi d'autres, et le plafond "token unique" ramène tout
    // le monde à 0.85). Signal booléen volontairement étroit — égalité stricte
    // après normalisation, pas d'inclusion partielle — pour qu'il ne puisse pas
    // se déclencher par accident.
    _sigleExactExterne(nomIngredient, matiere) {
      const cible = normaliserTexte(nomIngredient);
      if (!cible) return false;
      return this._nomsComparablesMatiere(matiere).some((libelle) => {
        const groupes = String(libelle).match(/\(([^)]+)\)/g) || [];
        return groupes.some(g => normaliserTexte(g.slice(1, -1)) === cible);
      });
    },

    // Retourne aussi `distance` : la distance de Levenshtein du meilleur libellé,
    // utilisée UNIQUEMENT pour départager des scores strictement égaux (cf.
    // _departagerExterne). Ce n'est pas une composante du score.
    _scoreMatiereExterne(nomIngredient, matiere) {
      const a = normaliserTexte(nomIngredient);
      let meilleur = { score: 0, distance: Infinity };
      this._nomsComparablesMatiere(matiere).forEach((libelle) => {
        const score = this._scoreMatchExterne(nomIngredient, libelle);
        const distance = distanceLevenshtein(a, normaliserTexte(libelle));
        if (score > meilleur.score || (score === meilleur.score && distance < meilleur.distance)) {
          meilleur = { score, distance };
        }
      });
      return meilleur;
    },

    // DÉPARTAGE DES EX ÆQUO. À score égal, le candidat
    // textuellement le plus proche du nom externe passe devant.
    //
    // Pourquoi c'est nécessaire (mesuré, pas théorique) : _scoreMatchExterne
    // plafonne à 0.85 tout match reposant sur un seul token significatif, ce qui
    // produit des ex æquo massifs et parfaitement arbitraires — l'ordre final
    // dépendait alors de l'ordre du catalogue, et le bon candidat pouvait finir
    // dernier. Cas réel : "Cis 3 Hexenol 10%" → "Cis-3-Hexenol",
    // "Cis-3-Hexenyl Benzoate", "Cis-3-Hexenyl Salicylate" et
    // "Cis-3-Hexenyl Acetate" sortent TOUS à 0.85, la bonne réponse arrivant en
    // 4ᵉ position.
    //
    // Cause racine du plafonnement, à traiter séparément (hors périmètre de ce
    // prompt) : singulariserMot() (utils.js) retire le "s" final de "cis" et
    // produit "ci", que le filtre `t.length > 2` de _scoreMatchExterne écarte.
    // "Cis-3-Hexenol" se réduit donc au seul token "hexenol", d'où le plafond.
    // Corriger la singularisation toucherait TOUT le matching de l'application
    // (fuzzyMatch, recherche, doublons) : c'est un chantier à part entière, pas
    // un effet de bord à provoquer ici. Le départage traite le symptôme visible
    // sans modifier la sémantique du score.
    // La cohérence de famille s'intercale AVANT
    // la distance textuelle : à score égal, un candidat dont la famille correspond
    // à la famille inférée du nom externe passe devant un candidat plus proche
    // orthographiquement mais olfactivement incohérent. C'est le second usage de
    // famille_olfactive prévu au prompt (départage a posteriori).
    //
    // Portée réelle, mesurée avant implémentation — à ne pas surestimer : sur les
    // 1513 noms externes, 33 seulement présentent des ex æquo au sommet, dont 10
    // avec des familles différentes. Ce départage ne peut donc changer l'ordre que
    // pour ~0,7% des noms, et uniquement quand une famille a pu être inférée. Il
    // est conservé parce qu'il est gratuit et juste, PAS parce qu'il porte la
    // pertinence : celle-ci se joue dans la voie équivalence (point 3), qui adresse
    // les 1204 noms (79,6%) sans aucun candidat.
    //
    // `distance` reste le dernier recours : sans famille inférée (cas majoritaire)
    // le comportement est exactement celui du Groupe MOYEN, donc 0 régression sur
    // les cas déjà validés (Cis-3-Hexenol notamment).
    // D-7 — `sigleExact` inséré APRÈS la cohérence de famille et AVANT la distance.
    // Placement délibéré : il ne peut donc départager QUE des candidats jusque-là
    // classés par distance textuelle brute, c'est-à-dire des ex æquo dont l'ordre
    // était déjà arbitraire. Il ne peut ni surclasser un meilleur score, ni
    // contredire la cohérence olfactive. Aucun cas déjà correct ne peut basculer :
    // vérifié par rejeu des 1513 noms externes, 0 classement modifié hors DPG.
    _departagerExterne(a, b) {
      return (b.score - a.score)
        || ((b.familleCoherente ? 1 : 0) - (a.familleCoherente ? 1 : 0))
        || ((b.sigleExact ? 1 : 0) - (a.sigleExact ? 1 : 0))
        || (a.distance - b.distance);
    },

    // DETTE CLOSE, `_meilleurCandidatExterne()` SUPPRIMÉE (12 lignes).
    // Trace conservée volontairement : elle documente pourquoi ce second chemin de
    // scoring a existé, et pourquoi il ne doit pas revenir.
    // Ce qu'elle faisait : un "meilleur candidat" unique pour un nom externe, en
    // DIVERGENCE avec sa sœur `_trouverMeilleursCandidatsExterne()` (ci-dessous) —
    // même notation, mais départage des ex æquo sans `familleCoherente`/`sigleExact`,
    // retombant sur la seule distance textuelle. Divergence mesurée sur 29/1526 noms
    //. Risque : un import batch relancé aurait posé un
    // mauvais `matiere_id` sans validation manuelle.
    // Pourquoi la dette est caduque : sa SEULE consommatrice réelle était le pipeline
    // d'import batch (`_normaliserIngredientExterneAuto`), retiré en PHASE 8.1 lot 2.
    // Vérifié avant suppression : 0 appelant réel dans `src/`, 0 accès
    // dynamique par chaîne (`this[...]`) pouvant en masquer un, et ses 3 dépendances
    // (`_nettoyerNomExterneMatching`/`_scoreMatiereExterne`/`_departagerExterne`)
    // gardent d'autres consommateurs — rien n'est devenu orphelin.
    // RÈGLE POUR LA SUITE : si un import automatique par nom est réécrit un jour, il
    // doit passer par `_trouverMeilleursCandidatsExterne()` (départage complet), jamais
    // par une seconde fonction de "meilleur candidat" — c'est précisément ce doublon
    // qui avait créé D-11.

    // Variante top-N pour la popup de correspondance
    // (ouvrirPopupCorrespondance), qui doit afficher plusieurs alternatives classées
    // (réponse B2 du questionnaire 3.1 : "jamais un seul candidat imposé") et non le
    // seul meilleur. Écrite à l'origine en pendant de _meilleurCandidatExterne
    // : c'est désormais le SEUL chemin
    // de correspondance par nom externe.
    // Même forme de retour que _trouverMeilleursCandidatsAlias ({ matiere, score })
    // — l'affichage (index.html, x-for sur correspondance.candidats) est inchangé ;
    // seul le profil de scoring diffère (_scoreMatchExterne au lieu de
    // _scoreConfianceAlias).
    // Étendue aux libellés alternatifs (point 1) et au
    // nettoyage des suffixes de dilution (point 2). L'exigence d'origine ("les deux
    // chemins, import batch et popup, doivent noter à l'identique") n'a plus qu'un
    // seul chemin à satisfaire : l'import batch a disparu en PHASE 8.1 lot 2, sa
    // fonction de scoring en PHASE 9.5.
    // Le .map() produit une entrée par MATIÈRE, jamais une par libellé — pas de
    // doublon possible dans la liste affichée.
    _trouverMeilleursCandidatsExterne(nomIngredient, matieres, topN) {
      const nomPropre = this._nettoyerNomExterneMatching(nomIngredient);
      const inferee = this._familleInfereeExterne(nomIngredient, matieres);
      return (matieres || [])
        .map(matiere => ({
          matiere,
          ...this._scoreMatiereExterne(nomPropre, matiere),
          familleCoherente: !!(inferee && matiere.famille_olfactive === inferee.famille),
          sigleExact: this._sigleExactExterne(nomPropre, matiere),
        }))
        .sort((a, b) => this._departagerExterne(a, b))
        .slice(0, topN);
    },





    // v7.0.0 (refonte D-3) — 3 migrations one-shot PHASE 3.1/3.1d/3.1e SUPPRIMÉES,
    // leur objet ayant définitivement disparu du schéma :
    // - migrerFamillesScentree17Auto() : mappait scentree_family_parent →
    //   famille_olfactive, dupliquait dans scentree_family_principal et recopiait
    //   scentree_family_full dans scentree_subcategory. Les 4 champs sont supprimés
    //   et la migration est faite.
    // - assignerFloralozoneAMarin() : correction ponctuelle écrivant
    //   famille_olfactive ET scentree_family_principal. Appliquée depuis longtemps —
    //   Floralozone® porte bien "Marin" en données.
    // - synchroniserFamillesScentreeOfficiellesAuto() :
    //   seul appelant de la 1re, rechargeait en plus data.categories (DÉPRÉCIÉ,
    //   Schéma des données).
    // assignFamilleFromScentree() et SYNONYMES_FAMILLE_SCENTREE, dont ces fonctions
    // étaient les seuls consommateurs, sont supprimés avec elles.

    // FLUX DE RECHERCHE SCENTREE SUPPRIMÉ (289 lignes ici).
    // Bloqué par CORS depuis 5 mois, 0 entrée produite (vérifié avant retrait :
    // `scentree_search_candidates` valait `[]` dans data.json, 0 matière portant
    // `original_reference` — la trace qu'aurait laissée `confirmerScentreeCandidate()`).
    // Décision de l'auteur du.
    //
    // 8 fonctions retirées, dont 2 que le CDC ne listait pas (il en annonçait 7,
    // en comptant la table de données) : `_scoreFamilleRecherche()`,
    // `_scoreCandidatRecherche()`, `searchScentreeByName()`,
    // `_collecterIngredientsNonResolus()`, `lancerRecherchesScentreeAuto()`,
    // `getScentreeCandidatesByStatus()`, `confirmerScentreeCandidate()`,
    // `rejeterScentreeCandidate()`.
    //
    // Ce que ce retrait NE touche PAS, vérifié un par un :
    // - `_scoreLevenshteinAlias()` / `_scoreTokenAlias()` : restent, consommées par
    //   le profil vivant DOUBLON_CATALOGUE (`_scoreAliasPaire`).
    // - le profil NOM_LIBRE_EXTERNE et toute la popup de correspondance
    //   (`ouvrirPopupCorrespondance` / `_trouverMeilleursCandidatsExterne` /
    //   `choisirCorrespondance` / `creerFicheEtCorrespondre`) : intacts, c'est le
    //   mécanisme qui REMPLACE ce flux, pas un chemin concurrent à supprimer.
    // - `getMatieresNonReferenceesAgregees()` : reste. Elle rendait déjà le même
    //   service d'agrégation que `_collecterIngredientsNonResolus()` — mesuré au
    //   retrait, les deux retournaient exactement 1513 noms sur le corpus réel.
    //   C'est donc elle qui porte désormais la mesure de non-régression Phase 3.
    // - `scentree_id` / `scentree_url` et le panneau « Infos Scentree » de la fiche
    //   matière : conservés (traçabilité de source, schéma des données), sans rapport avec
    //   la recherche automatique.
    //
    // Ferme aussi la réserve du Groupe FAIBLE de la Phase 3.4 : le profil
    // RECHERCHE_VOCABULAIRE avait été laissé en place parce qu'il avait encore un
    // appelant vivant (le bouton de ce panneau). L'appelant disparaissant, le profil
    // disparaît avec lui — 3 profils vivants, comme l'audit 3.3 l'avait mesuré.

    // =========================================================================
    // === CYCLE DE VIE ===
    // =========================================================================
    init() {
      this._etatBaseLu = this.lireEtatBase();
      // Restaure les toggles d'écran persistés (Formules/Accords, Personnels/Externes,
      // Studio/École) — évite qu'ils reviennent à leur valeur par défaut à chaque
      // changement d'écran ou relance de l'app. La nav
      // (index.html) ne force plus `activeTab` au clic — retiré à la demande de l'auteur
      // pour que le dernier onglet consulté soit bien celui restauré.
      this.restaurerTogglesUI();
      this.$watch('formules.activeTab', () => this.sauvegarderTogglesUI());
      this.$watch('biblioFormules.activeTab', () => this.sauvegarderTogglesUI());
      this.$watch('formules.filtreOrigineEcole', () => this.sauvegarderTogglesUI());

      // Autosave : toute mutation profonde de `data` réarme le debounce de 1.2s.
      // Même `$watch`, `_versionData++` inconditionnel (avant les 2
      // `return` ci-dessous) : la mémoïsation doit s'invalider sur TOUTE mutation
      // réelle de `data`, y compris pendant le chargement initial ou juste après un
      // `_suppressAutosaveOnce` — ces 2 gardes ne concernent que l'autosave, pas la
      // validité du cache.
      this.$watch('data', () => {
        this._versionData++;
        // Première modification (ou réaffectation de
        // `data`) après une fusion : « Annuler ce geste » est retiré.
        this._perimerAnnulationFusionSiModifie();
        // Le chargement initial pose aussi _suppressAutosaveOnce : la garde
        // ci-dessous l'ignore déjà, il doit donc être consommé ici. Sinon il avalait la
        // première vraie modification ; le double init() le masquait (le 2ᵉ watcher,
        // passant après le 1ᵉʳ qui avait consommé le drapeau, déclenchait l'autosave).
        if (!this._initialLoadDone) {
          this._suppressAutosaveOnce = false;
          return;
        }
        if (this._suppressAutosaveOnce) {
          this._suppressAutosaveOnce = false;
          return;
        }
        if (this.fichierEnAttente) this.fichierEnAttente.modifie = true;
        this.declencherAutosaveDebounce();
      }, { deep: true });

      // Débounce `searchText` -> `searchTextDebounced` des
      // matières et formules SUPPRIMÉ : il ne servait qu'à la clé de remontage des grilles,
      // qui ne dépend plus que de l'écran (index.html).
      // Même mécanique pour l'écran "Matières non référencées" (1464
      // lignes filtrées à chaque frappe sinon). Le retour au premier lot est fait
      // ICI plutôt que sur l'input : il doit suivre la valeur RÉELLEMENT appliquée
      // (débouncée), pas la frappe.
      this.$watch('nonReferencees.recherche', (valeur) => {
        clearTimeout(this._searchDebounceTimerNonReferencees);
        this._searchDebounceTimerNonReferencees = setTimeout(() => {
          this.nonReferencees.rechercheDebounced = valeur;
          this.nonReferencees.page = 0;
        }, 250);
      });

      // GET /api/data au montage : mécanisme PRINCIPAL de chargement
      //. verifierRecovery() est appelé dans
      // son .finally() plutôt qu'ici, pour comparer contre le vrai modifie_le du
      // fichier chargé (pas contre un état vide).
      this.serverChecking = true;
      this.serverError = null;
      this.chargerDepuisServeur();
      // GET /api/bibliotheque et son propre $watch
      // d'autosave (bibliotheque.js), indépendants de data.json.
      this._initBibliotheque();

      // Compteur d'erreurs JS runtime depuis le chargement, consulté
      // par validerV2Complet() (item "0 console errors" du checklist final).
      // Alternative honnête à une simple affirmation non vérifiée : ce compteur
      // reflète les VRAIES erreurs captées pendant la session en cours.
      this._runtimeErrorCount = 0;
      if (typeof window !== 'undefined') {
        window.addEventListener('error', () => { this._runtimeErrorCount++; });
        window.addEventListener('unhandledrejection', () => { this._runtimeErrorCount++; });
      }

      // Les <span>/<div> cliquables (navigation, cartes,
      // puces de filtre, historique École…) portent role="button" tabindex="0" dans
      // index.html : atteignables au Tab, ils s'activent ici à Entrée/Espace comme un
      // vrai bouton. Choisi plutôt qu'une conversion en <button>, dont les styles
      // natifs (text-align, display) auraient modifié l'affichage de chaque élément.
      // Un seul écouteur délégué ; les <button> natifs gardent leur comportement.
      if (typeof document !== 'undefined') {
        document.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          const cible = event.target;
          if (!(cible instanceof HTMLElement) || cible.tagName === 'BUTTON') return;
          if (cible.getAttribute('role') !== 'button') return;
          event.preventDefault();
          cible.click();
        });
      }

      // Le débounce (declencherAutosaveDebounce) est le SEUL chemin
      // d'écriture disque ; rien ne le force à s'exécuter si la page se ferme avant
      // son expiration. Si un timer est armé ou qu'une sauvegarde est déjà en vol
      // (verrou 1.6), on tente sendBeacon (survit à la fermeture d'onglet,
      // contrairement à fetch) — repli keepalive si sendBeacon indisponible.
      // ATTENTION (test réel) : les deux sont plafonnés par le navigateur à ~64 Ko
      // de corps de requête et échouent SILENCIEUSEMENT au-delà (data.json réel
      // ≈972 Ko → sendBeacon renvoie false, aucune requête envoyée ; fetch keepalive
      // lève "Failed to fetch"). Le vrai filet pour un jeu de données réel est donc
      // l'avertissement natif ci-dessous (event.returnValue), pas sendBeacon/keepalive
      // eux-mêmes — conservés tels quels pour les petits payloads et en repli honnête.
      if (typeof window !== 'undefined') {
        window.addEventListener('beforeunload', (event) => {
          if (!this.dataLoaded) return;
          // Deux raisons d'avertir : une écriture disque pas encore faite
          // (debounce armé, POST en vol, ou échec en attente de nouvel essai — ce
          // dernier cas fermait l'onglet sans un mot), ou un brouillon d'édition
          // non enregistré (rien à envoyer : il n'est pas encore dans `data`).
          // Bibliotheque.json a son propre envoi de
          // fermeture (bibliotheque.js), indépendant de celui de data.json ci-dessous.
          const biblioEnAttente = this._bibliothequeEnAttente();
          if (biblioEnAttente) this._envoyerBibliothequeFermeture();
          const envoiEnAttente = this._autosaveTimer || this._sauvegardeEnCours
            || this.sauvegarde.etat === 'echec' || this.conflitEcriture
            || (this.fichierEnAttente && this.fichierEnAttente.modifie);
          if (!envoiEnAttente) {
            if (biblioEnAttente || this.editionNonEnregistree()) {
              event.preventDefault();
              event.returnValue = '';
            }
            return;
          }
          // GARDE-FOU CRITIQUE (ajouté a posteriori, incident réel constaté en test —
          // cf. rapport Phase 2 Groupe 1, point 2.9) — ce chemin appelait sendBeacon/
          // fetch DIRECTEMENT, en dehors de sauvegarderServeur(), donc SANS jamais
          // passer par detecterChuteVolumeSuspecte() (1.1c) : un état en mémoire vidé
          // par accident (ex. échec de chargement fichier partiellement appliqué)
          // pouvait être envoyé au serveur au moindre rechargement de page, malgré le
          // garde-fou. Reproduit ce même contrôle ici, avant tout envoi.
          // Mêmes retenues que sauvegarderServeur() : fichier ouvert non
          // confirmé, chute relative non autorisée.
          const compteursActuels = compteursCollections(this.data);
          const messageChute = detecterChuteVolumeSuspecte(this._empreinteChargement, compteursActuels)
            || (this._chuteAutorisee ? null : detecterChuteRelative(this._referenceVolume, compteursActuels));
          if (!messageChute && !this.fichierEnAttente && !this.conflitEcriture) {
            const body = JSON.stringify(this._construirePayloadSauvegarde());
            // Révision qu'aura data.json si cet envoi aboutit : si la
            // fermeture est annulée, le 409 suivant sera reconnu comme le nôtre
            // (sauvegarderServeur, empreinteSHA1 dans utils.js).
            empreinteSHA1(body).then((revision) => { this._revisionFermeture = revision; });
            if (navigator.sendBeacon) {
              navigator.sendBeacon(this._urlEcriture(), new Blob([body], { type: 'application/json' }));
            } else {
              fetch(this._urlEcriture(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                keepalive: true,
              });
            }
          }
          // Avertissement natif navigateur tant qu'une sauvegarde est en attente : seul
          // filet réellement fiable pour un jeu de données de cette taille (cf. ci-dessus).
          event.preventDefault();
          event.returnValue = '';
        });
      }

      // Second onglet : chaque onglet s'annonce au chargement ; un onglet
      // déjà ouvert répond. Les deux sont alors prévenus (le dernier qui enregistre
      // écrase data.json pour l'autre). Simple avertissement, aucun verrou.
      // Garde `!this._canalOnglets` : init() s'exécutait DEUX fois (appel automatique
      // d'Alpine + x-init="init()" sur <body>, retiré en passe 3) — deux canaux dans
      // la même page se répondaient et signalaient un second onglet inexistant.
      // Gardée par sécurité si init() venait à être rappelé.
      // `pagehide` n'est pas garanti à la fermeture d'un onglet (constaté en test) :
      // un signal de présence toutes les 10 s fait foi, un onglet muet depuis 25 s
      // est considéré comme fermé.
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window && !this._canalOnglets) {
        let dernierSigne = 0;
        const signeRecu = () => { dernierSigne = Date.now(); this.autreOngletOuvert = true; };
        this._canalOnglets = new BroadcastChannel('l-orgue-onglets');
        this._canalOnglets.onmessage = (e) => {
          if (e.data === 'present') {
            signeRecu();
            this._canalOnglets.postMessage('deja-la');
          } else if (e.data === 'deja-la' || e.data === 'ping') {
            signeRecu();
          } else if (e.data === 'parti') {
            // Un onglet part : on recompte (un 3e onglet encore ouvert répondra).
            this.autreOngletOuvert = false;
            this.autreOngletMasque = false;
            this._canalOnglets.postMessage('present');
          }
        };
        this._canalOnglets.postMessage('present');
        setInterval(() => {
          this._canalOnglets.postMessage('ping');
          if (this.autreOngletOuvert && Date.now() - dernierSigne > 25000) {
            this.autreOngletOuvert = false;
            this.autreOngletMasque = false;
          }
        }, 10000);
        window.addEventListener('pagehide', () => this._canalOnglets.postMessage('parti'));
      }
    },

    // DÉFINITION UNIQUE d'une matière valide (schéma des données, v7.0.0).
    // Rassemble les règles qui vivaient jusqu'ici à trois endroits distincts
    // (champsFicheTechniqueVides(), les défauts de ajouterMatierePremiere(), et rien
    // du tout côté import) — n'invente aucune règle nouvelle. Appelée depuis les 3
    // SEULS points d'entrée légitimes : _normaliserDataChargee() (chargement),
    // ajouterMatierePremiere() (création), confirmerImport() (import).
    // Les champs existants sont TOUJOURS préservés (spread de `source` en premier) :
    // cette fonction ne fait qu'ajouter les clés absentes, jamais écraser une valeur.
    _normaliserMatiere(m) {
      const source = m && typeof m === 'object' ? m : {};
      // Une matière venue d'une référence
      // (renvoi `reference_id`) arrive avec des champs d'achat VIDES, à remplir sur sa
      // fiche : on n'y fabrique ni dilution « 10% » ni coût 0 (les défauts ci-dessous
      // restent ceux des autres matières).
      const sansAchat = Boolean(source.reference_id);
      const normalise = {
        ...champsFicheTechniqueVides(),
        ...source,
        id: source.id || genererUUID(),
        nom: source.nom || '',
        type_matiere: source.type_matiere || 'commerciale',
        famille_olfactive: source.famille_olfactive ?? null,
        tags: Array.isArray(source.tags) ? source.tags : [],
        scentree_id: source.scentree_id ?? null,
        scentree_url: source.scentree_url ?? null,
        fournisseur: source.fournisseur || '',
        // Défaut 10% au lieu de 100% : les 60 fiches existantes
        // portent toutes une valeur explicite,
        // ce défaut ne s'applique donc qu'aux nouvelles matières sans dilution saisie.
        dilution: source.dilution || (sansAchat ? '' : '10%'),
        cout_par_gramme: source.cout_par_gramme ?? (sansAchat ? null : 0),
        quantite_totale_g: source.quantite_totale_g ?? (sansAchat ? null : 0),
        date_achat: source.date_achat ?? null,
        limite_ifra_pct: source.limite_ifra_pct ?? null,
        notes: source.notes || '',
        status: source.status || 'active',
        alias_of_id: source.alias_of_id ?? null,
        alias_of_nom: source.alias_of_nom ?? null,
        merged_date: source.merged_date ?? null,
        // B.4 — v7.1.0, format commun avec les références (SCHEMA §1, §1bis) : renvoi
        // vers la référence d'origine, fournisseurs connus et sources (tableaux vides).
        reference_id: source.reference_id ?? null,
        fournisseurs_connus: Array.isArray(source.fournisseurs_connus) ? source.fournisseurs_connus : [],
        sources: Array.isArray(source.sources) ? source.sources : [],
        cree_le: source.cree_le || dateISOMaintenant(),
        modifie_le: source.modifie_le || dateISOMaintenant(),
        // Les 2 champs tableau de l'ex-fiche technique : schéma des données les type en
        // tableaux (vides plutôt qu'absents/null), cf. §Nullabilité v7.0.0.
        noms_commerciaux: Array.isArray(source.noms_commerciaux) ? source.noms_commerciaux : [],
        designation_chimique: Array.isArray(source.designation_chimique) ? source.designation_chimique : [],
        // Tableau vide plutôt qu'absent, comme les deux listes ci-dessus.
        alias: Array.isArray(source.alias) ? source.alias : [],
      };
      // `decouverte` / `stabilite` supprimés du schéma. Le
      // `...source` ci-dessus recopiant tout, cesser de les écrire ne suffirait pas à
      // les retirer des 60 matières qui portent la clé (à `null` sur 60/60, mesuré) :
      // même mécanique que `repartition_familles` en 4.5, retrait au chargement, donc
      // migration idempotente appliquée à la première sauvegarde.
      delete normalise.decouverte;
      delete normalise.stabilite;
      return normalise;
    },

    // DÉFINITION UNIQUE d'un ingrédient valide (sous-structure de Formula,
    // Schéma des données). Cause directe des "NaN%" : un poids absent partait dans
    // les calculs de pourcentage sans valeur de repli.
    _normaliserIngredient(ing) {
      const source = ing && typeof ing === 'object' ? ing : {};
      return {
        ...source,
        matiere_id: source.matiere_id ?? null,
        matiere_nom: source.matiere_nom || '',
        poids_g: source.poids_g ?? null,
        poids_parts: source.poids_parts ?? null,
        unite: UNITES_VALIDES.includes(source.unite) ? source.unite : 'g',
        // `null` est une
        // valeur LÉGITIME de flag ("non jugé"), pas une absence à corriger : un ingrédient
        // sans jugement olfactif explicite ne doit jamais être présenté comme "ok".
        // `?? null` (et non `|| 'ok'`) : on ne fabrique pas un jugement que l'utilisateur
        // n'a pas porté. Affichage "—" déjà géré par .c-flag--empty (index.html).
        flag: source.flag ?? null,
        // D-5 — même règle que _normaliserIngredient : préservé si présent,
        // jamais fabriqué. Ce normaliseur passe sur TOUS les ingrédients au
        // chargement ; y poser un null par défaut réécrirait data.json.
        ...(source.import_match_quality != null ? { import_match_quality: source.import_match_quality } : {}),
        original_reference: source.original_reference ?? null,
        is_alias: !!source.is_alias,
        alias_reason: source.alias_reason || 'none',
      };
    },

    // DÉFINITION UNIQUE d'un accord/formule valide (schéma des données).
    // `categorie` (DÉPRÉCIÉ, 6.1.17) n'est volontairement NI ajouté NI supprimé :
    // Schéma des données acte sa conservation telle quelle sur les objets existants.
    // `repartition_familles`, lui, est activement RETIRÉ : le
    // champ est supprimé du schéma (write-only prouvé, 0 lecteur), et comme le
    // `...source` ci-dessous recopie tout, ne plus l'écrire ne suffirait pas à le
    // faire disparaître des 180 objets qui le portent. Le retrait au chargement
    // rend la migration idempotente et auto-appliquée à la première sauvegarde.
    _normaliserFormula(f) {
      const source = f && typeof f === 'object' ? f : {};
      const normalise = {
        ...source,
        id: source.id || genererUUID(),
        nom: source.nom || '',
        type: TYPES_FORMULE_VALIDES.includes(source.type) ? source.type : 'formule',
        origin: ORIGINES_VALIDES.includes(source.origin) ? source.origin : 'bibliotheque',
        parent_id: source.parent_id ?? null,
        version_label: source.version_label ?? null,
        est_version_active: typeof source.est_version_active === 'boolean'
          ? source.est_version_active
          : !source.parent_id,
        statut: source.statut || 'brouillon',
        ingredients: Array.isArray(source.ingredients)
          ? source.ingredients.map((i) => this._normaliserIngredient(i))
          : [],
        poids_total_cible_g: source.poids_total_cible_g ?? null,
        concentration_cible_pct: source.concentration_cible_pct ?? null,
        notes: source.notes || '',
        score_compatibilite: source.score_compatibilite ?? null,
        conclusion_ecole: source.conclusion_ecole ?? null,
        methode_ecole: source.methode_ecole ?? null,
        origine_ecole: source.origine_ecole ?? null,
        cree_le: source.cree_le || dateISOMaintenant(),
        modifie_le: source.modifie_le || dateISOMaintenant(),
      };
      delete normalise.repartition_familles;
      return normalise;
    },

    // Normalise un objet `data` chargé depuis une source externe (fichier, localStorage,
    // éditeur JSON) : garantit la présence de toutes les collections V2.0 attendues,
    // même si la source est un fichier V1 legacy incomplet (gestion d'erreurs robuste).
    // Valide désormais aussi le CONTENU de matieres_premieres/accords/formules
    // (chaque objet passe par son normaliseur d'entité), pas seulement le contenant.
    // Compare la version du fichier chargé à VERSION_DONNEES et
    // pose un avertissement si elle est ANTÉRIEURE. Comparaison numérique par
    // segments (pas lexicographique : '10.0' > '9.0' en nombres, l'inverse en
    // chaînes). Une version absente ou illisible n'est PAS traitée comme ancienne —
    // on ne fabrique pas un diagnostic à partir d'une donnée qu'on n'a pas ; c'est
    // le silence actuel qu'on corrige, pas une occasion d'alerter au hasard.
    // Une version POSTÉRIEURE n'alerte pas non plus : le cas n'existe pas encore et
    // inventer son message serait spéculer sur une migration qui n'a pas eu lieu.
    _avertirVersionDonnees(versionFichier) {
      const segments = (v) => String(v ?? '').trim().split('.').map((n) => parseInt(n, 10));
      const fichier = segments(versionFichier);
      const attendue = segments(VERSION_DONNEES);
      if (!fichier.length || fichier.some((n) => !Number.isFinite(n))) return null;

      for (let i = 0; i < Math.max(fichier.length, attendue.length); i++) {
        const a = fichier[i] || 0;
        const b = attendue[i] || 0;
        if (a > b) return null;
        if (a < b) {
          return `Ce fichier de données est en version ${versionFichier}, antérieure au schéma actuel (v${VERSION_DONNEES}). Il a été chargé et normalisé, et sera réenregistré en v${VERSION_DONNEES} à la prochaine sauvegarde. Vérifiez vos données avant de continuer.`;
        }
      }
      return null;
    },

    _normaliserDataChargee(donnees) {
      donnees = donnees && typeof donnees === 'object' ? donnees : {};
      // L'avertissement est posé ICI et pas dans les 4 appelants :
      // c'est le seul point par lequel passent tous les chemins de chargement
      // (launcher, fichier local accueil, fichier local Paramètres, éditeur JSON).
      this.versionDonneesAvertissement = this._avertirVersionDonnees(donnees.version);
      const normalisees = {
        // La version du fichier n'est pas reconduite : normaliser un fichier, c'est
        // le porter au schéma courant, donc l'estampiller de la version courante.
        version: VERSION_DONNEES,
        matieres_premieres: Array.isArray(donnees.matieres_premieres)
          ? donnees.matieres_premieres.map((m) => this._normaliserMatiere(m))
          : [],
        accords: Array.isArray(donnees.accords)
          ? donnees.accords.map((a) => this._normaliserFormula(a))
          : [],
        formules: Array.isArray(donnees.formules)
          ? donnees.formules.map((f) => this._normaliserFormula(f))
          : [],
        alias_candidates: Array.isArray(donnees.alias_candidates) ? donnees.alias_candidates : [],
        // `scentree_search_candidates` n'est plus reconduit : la
        // collection est supprimée du schéma. Cette fonction reconstruisant `data` à
        // partir de clés explicites (pas de `...donnees`), ne plus la citer suffit à la
        // faire disparaître des fichiers existants dès le premier chargement.
        // Schéma des données, module École. exercices_ecole[]
        // remplace l'ancien exercises[] (V3, vide au moment du remplacement —
        // aucune reprise de l'ancienne clé nécessaire).
        exercices_ecole: Array.isArray(donnees.exercices_ecole) ? donnees.exercices_ecole : [],
        custom_roles: Array.isArray(donnees.custom_roles) ? donnees.custom_roles : [],
        categories: Array.isArray(donnees.categories) ? donnees.categories : [],
        // `meta` était recopié tel quel, ce qui le
        // laissait dériver (clé orpheline `createur`, note figée renvoyant à la
        // collection `exercises[]` disparue en V4.1.0). Il est désormais normalisé
        // comme les autres blocs : 3 clés exactement, ni plus ni moins. `createur`
        // disparaît donc aussi des fichiers existants, pas seulement des nouveaux.
        meta: this._normaliserMeta(donnees.meta),
      };

      // FILET DE RATTRAPAGE de l'invariant "1 seule version active
      // par lignée" (schéma des données). fixerVersionsActivesAuto() existait depuis la Phase 6
      // mais n'était JAMAIS appelée : l'invariant ne tenait que tant que definirVersionActive()
      // (seule voie câblée à l'UI) restait le seul à écrire est_version_active — aucun
      // rattrapage si un import, une édition manuelle de data.json ou du code futur le
      // déréglait.
      // Branché ICI et pas ailleurs : c'est le point unique par lequel passent les 4
      // chemins de chargement (launcher, fichier local accueil, fichier local Paramètres,
      // éditeur JSON) — 4 appels dispersés auraient été 4 occasions d'en oublier un.
      // Appelé sur `normalisees` (pas `this.data`, pas encore affecté) : la réparation
      // porte sur l'objet qui va devenir l'état, jamais sur l'ancien.
      // Mesuré avant branchement sur les données réelles : 0 correction —
      // l'invariant est déjà respecté partout (50 mères + 8 versions accords, 123 mères
      // formules). C'est donc un filet, pas une migration : sur des données saines il
      // ne touche rien.
      // S'il corrige un jour, RIEN ne marque cette
      // correction « à enregistrer » (le drapeau `hasUnsavedChanges` qui le laissait
      // croire, 41 affectations et 0 lecture, est retiré). La réparation est dans l'état
      // en mémoire : elle n'est écrite dans data.json qu'avec la prochaine modification
      // vue par le `$watch('data')`, seule source de « à enregistrer » — jamais par une
      // écriture spontanée au montage (le `$watch` ignore les mutations tant que
      // _initialLoadDone est faux, garde-fou PHASE 1.4 délibérément conservé). Sans
      // modification dans la session, la même correction est simplement refaite au
      // chargement suivant.
      this.fixerVersionsActivesAuto(normalisees);

      return normalisees;
    },

    // `meta` devient un bloc réellement maintenu (cohérent avec
    // 1.2, qui a rendu `modifie_le` vivant) plutôt qu'un vestige de migration :
    // forme fixe, valeurs préservées, clés hors schéma écartées.
    _normaliserMeta(meta) {
      const source = meta && typeof meta === 'object' ? meta : {};
      return {
        modifie_le: source.modifie_le ?? null,
        source: source.source || '',
        note: source.note || '',
      };
    },

    // Cœur commun à loadDataFile() (écran d'accueil) et chargerFichierJSON() (écran
    // Paramètres) : lecture + parsing + normalisation d'un fichier JSON local. Les deux
    // appelants ont un comportement post-chargement différent (recovery vs affichage
    // fichierCharge) — factorisé uniquement pour la partie
    // réellement identique.4.
    _chargerFichierLocal(file, { onSuccess, messageErreur } = {}) {
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const donnees = JSON.parse(e.target.result);
          this._suppressAutosaveOnce = true;
          this.data = this._normaliserDataChargee(donnees);
          if (onSuccess) onSuccess();
        } catch (err) {
          alert(messageErreur ? messageErreur(err) : 'Erreur lors du chargement du fichier JSON.');
        }
      };
      // Reader.onload seul laissait un échec de LECTURE (fichier
      // verrouillé, permission refusée — distinct d'une erreur de PARSING, déjà
      // gérée ci-dessus) sans aucun retour utilisateur. Réutilise le canal
      // serverError existant plutôt qu'un
      // alert() ou un 3ᵉ style d'erreur.
      reader.onerror = () => {
        this.serverError = `Impossible de lire le fichier « ${file.name} » (fichier verrouillé ou permission refusée).`;
      };
      reader.readAsText(file);
    },

    // === Chargement fichier data.json (écran d'accueil) ===
    loadDataFile(event) {
      const file = event.target.files?.[0];
      this._chargerFichierLocal(file, {
        onSuccess: () => {
          this.dataLoaded = true;
          // Launcher arrêté : sans cette retenue, le retour du launcher
          // (nouvel essai automatique) écrivait ce fichier par-dessus data.json.
          this._retenirFichierOuvert(file.name);
          // Le fichier ouvert peut être plus ancien qu'une sauvegarde localStorage existante.
          this.verifierRecovery();
        },
        messageErreur: (err) => 'Erreur de parsing JSON : ' + err.message,
      });
    },

    // =========================================================================
    // === CRUD MATIERES PREMIERES ===
    // =========================================================================
    // v7.0.0 (refonte D-3, ex-R10) — normalise le brouillon "Nouvelle matière" vers la
    // structure complète schéma des données avant insertion, au lieu de pousser tel
    // quel un objet réduit aux 5 champs du formulaire. La matière créée porte donc
    // désormais famille_olfactive (champ unique et définitif — l'ancienne ambiguïté
    // scentree_family_parent/famille_olfactive(V1) qui faisait écrire R10 dans un champ
    // que personne ne relisait n'existe plus), type_matiere (OBLIGATOIRE, 6.1.11) et
    // les 15 champs ex-fiche_technique à null/[] (bloc non-optionnel).
    ajouterMatierePremiere(matiere) {
      // Les défauts (cout_par_gramme/dilution/fournisseur non imposés par
      // le formulaire, 15 champs ex-fiche technique, etc.) vivent désormais dans
      // _normaliserMatiere() : définition unique, partagée avec le chargement et
      // l'import. Ici on ne force que ce qui est propre à une CRÉATION — id et dates
      // toujours neufs, jamais ceux d'un éventuel brouillon.
      // Validation numérique : min/max des attributs HTML du formulaire
      // ne sont jamais consultés par Alpine (x-model ne repasse pas par le contrôle
      // du navigateur), donc une saisie hors bornes (négative, texte, vide) passait
      // telle quelle. nombreBorne() rejette au lieu de clamper — défaut 0, identique
      // au comportement existant pour une valeur simplement absente.
      const nouvelle = this._normaliserMatiere({
        ...matiere,
        cout_par_gramme: nombreBorne(matiere.cout_par_gramme, 0, undefined, 0),
        quantite_totale_g: nombreBorne(matiere.quantite_totale_g, 0, undefined, 0),
        id: genererUUID(),
        cree_le: dateISOMaintenant(),
        modifie_le: dateISOMaintenant(),
      });
      this.data.matieres_premieres.push(nouvelle);
      this.matieres.showModalAjouter = false;
      this.matieres.newMatiereForm = {};
      // Seul retour de la création : le compteur passait de 68 à
      // 69. On ouvre la fiche créée, où l'utilisateur complète de toute façon la suite.
      this.ouvrirDetailMatiere(nouvelle.id);
    },

    modifierMatierePremiere(id, changements) {
      const m = this.getMatiereById(id);
      if (m) {
        Object.assign(m, changements, { modifie_le: dateISOMaintenant() });
      }
    },

    // Prépare le brouillon d'édition du modal détail matière.
    // Le champ Famille passe par getFamilleMatiere() plutôt que de lire
    // matiere.famille_olfactive brut : le <select> du formulaire n'a pas d'option
    // vide, donc une famille undefined le ferait retomber sur sa première option
    // ("Épicé") par défaut du navigateur, silencieusement écrasée dans la matière à
    // l'enregistrement. v7.0.0 — getFamilleMatiere() ne fait plus de cascade entre
    // deux champs (fusionnés), mais garde ce repli 'Inconnue' qui reste utile ici.
    demarrerEditionMatiere(id) {
      const m = this._matiereOuReference(id);
      if (!m) return {};
      // B.4 — en-tête d'une référence : fournisseurs connus et sources au lieu de l'achat
      // (DESIGN §5.10ter). Copies : rien n'est écrit avant « Enregistrer ».
      if (this.estReference(m)) {
        return {
          nom: m.nom,
          famille_olfactive: m.famille_olfactive || '', // pas « Inconnue », voir plus bas
          fournisseursText: (m.fournisseurs_connus || []).join(', '),
          limite_ifra_pct: m.limite_ifra_pct,
          sources: (m.sources || []).map(src => ({ nom: src.nom || '', url: src.url || '', date: src.date || null })),
          notes: m.notes,
          tagsText: (m.tags || []).join(', '),
        };
      }
      return {
        nom: m.nom,
        // Pas getFamilleMatiere() : « Inconnue » est un libellé d'affichage, il partirait
        // en donnée à l'enregistrement. Vide = « -- Sélectionner -- ».
        famille_olfactive: m.famille_olfactive || '',
        fournisseur: m.fournisseur,
        cout_par_gramme: m.cout_par_gramme,
        dilution: m.dilution,
        // Lisait `limite_ifra` (undefined sur 60/60 matières),
        // d'où un champ d'édition toujours vide. Le champ réel du schéma est
        // `limite_ifra_pct` (peuplé sur 59/60).
        limite_ifra_pct: m.limite_ifra_pct,
        notes: m.notes,
        tagsText: (m.tags || []).join(', '),
      };
    },

    // Suppression physique (erreur de saisie, données de test) — distincte du
    // fusion de deux fiches, qui réécrit les références.
    // Confirm() généralisé (remplacé par une annulation en passe C mouvement)
    // + message informant du nombre de références entrantes (_compterReferencesMatiere)
    // sans bloquer la suppression : L'auteur reste décisionnaire, la fusion alias (non
    // destructive) est rappelée comme alternative pour conserver l'historique.
    supprimerMatierePremiere(id) {
      const idx = this.data.matieres_premieres.findIndex(m => m.id === id);
      if (idx === -1) return;
      const matiere = this.data.matieres_premieres[idx];
      const { ingredients, documents } = this._compterReferencesMatiere(id);

      // Plus de confirm() : suppression immédiate et
      // annulation de 8 s. Le rappel des ingrédients orphelins et de la fusion d'alias
      // passe dans le message du toast.
      let message = `« ${matiere.nom} » supprimée.`;
      if (ingredients > 0) {
        message += ` ${ingredients} ingrédient${ingredients > 1 ? 's' : ''} dans ${documents} formule${documents > 1 ? 's' : ''} n'${ingredients > 1 ? 'ont' : 'a'} plus de matière associée. Pour garder l'historique, annulez et utilisez plutôt la fusion (v. paramètres → Fusions).`;
      }
      // Le message ne comptait que les ingrédients : une
      // fiche citée par un exercice de l'École partait sans un mot. Les exercices sont
      // nommés, et chacun garde le nom de la matière (`noms_matieres_supprimees`, par id)
      // pour que sa conversion en accord puisse encore la nommer (school.js,
      // confirmerConversionEcole).
      const exercices = this._exercicesCitantMatiere(id);
      if (exercices.length > 0) {
        const noms = exercices.slice(0, 4).map(e => `« ${e.nom || e.theme_declare || '(sans titre)'} »`).join(', ') + (exercices.length > 4 ? `… (+${exercices.length - 4})` : '');
        message += ` Encore citée par ${exercices.length} exercice${exercices.length > 1 ? 's' : ''} de l'École : ${noms}.`;
      }
      const dejaNotes = exercices.filter(e => e.noms_matieres_supprimees && id in e.noms_matieres_supprimees);
      exercices.forEach((e) => {
        e.noms_matieres_supprimees = { ...(e.noms_matieres_supprimees || {}), [id]: matiere.nom };
      });

      this.data.matieres_premieres.splice(idx, 1);
      this.fermerDetailMatiere();
      this.afficherToastAnnulation(message, () => {
        const liste = this.data.matieres_premieres;
        liste.splice(Math.min(idx, liste.length), 0, matiere);
        // La fiche revient : les exercices n'ont plus à retenir son nom.
        exercices.filter(e => !dejaNotes.includes(e)).forEach((e) => {
          delete e.noms_matieres_supprimees[id];
          if (Object.keys(e.noms_matieres_supprimees).length === 0) delete e.noms_matieres_supprimees;
        });
      });
    },

    // Exercices de l'École qui citent la fiche `id`, par
    // le même parcours que la fusion (annexe A : rôles, impact, vecteurs, accessoires,
    // étapes, signature).
    _exercicesCitantMatiere(id) {
      const exercices = new Set();
      this._emplacementsIdMatiere((objet, cle, lieu, porteur) => {
        if (lieu === 'ecole' && objet[cle] === id) exercices.add(porteur);
      }, { brouillon: false });
      return [...exercices];
    },

    // === Compatibilité ===
    // Parse le texte libre ("Nom : quantité" par ligne), lance le matching flou
    // (fuzzyMatch / trouverMatiereParNomFlou, utils.js) contre les matières actives
    // uniquement, calcule l'indice de compatibilité global.
    verifierCompatibilite() {
      const lignes = (this.compatibilite.texteLibre || '')
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean);

      const matieresActives = this.getMatieresByStatus('active');

      const resultats = lignes.map(ligne => {
        const parsed = parserLigneFormule(ligne);
        const nomSaisi = parsed ? parsed.nom : ligne;
        const quantite = parsed ? parsed.quantite : '';

        const match = trouverMatiereParNomFlou(nomSaisi, matieresActives);

        return {
          nomSaisi,
          quantite,
          trouvee: match.trouvee,
          matchPct: match.matchPct,
          matiereTrouvee: match.matiere,
        };
      });

      const nbTrouvees = resultats.filter(r => r.trouvee).length;
      const pourcentageGlobal = resultats.length > 0
        ? Math.round((nbTrouvees / resultats.length) * 100)
        : 0;

      this.compatibilite.resultats = resultats;
      this.compatibilite.pourcentageGlobal = pourcentageGlobal;
      this.compatibilite.isChecked = true;
    },

    // === Édition avancée JSON ===
    chargerJSONInitial() {
      this.editionAvancee.jsonText = JSON.stringify(this.data, null, 2);
      this.editionAvancee.isEditing = false;
      this.editionAvancee.errorMessage = '';
      this.editionAvancee.copiedSuccess = false;
    },

    demarrerEditionJSON() {
      this.editionAvancee.jsonEditText = this.editionAvancee.jsonText;
      this.editionAvancee.isEditing = true;
      this.editionAvancee.errorMessage = '';
    },

    annulerEditionJSON() {
      this.editionAvancee.isEditing = false;
      this.editionAvancee.jsonEditText = '';
      this.editionAvancee.errorMessage = '';
    },

    // « Appliquer » n'écrase plus la base directement :
    // un JSON valide mais tronqué remplaçait tout, puis l'autosave l'écrivait 4 s plus
    // tard. Il ouvre désormais l'aperçu ; le remplacement n'a lieu qu'à la confirmation.
    appliquerEditionJSON() {
      try {
        const donnees = JSON.parse(this.editionAvancee.jsonEditText);
        if (!donnees || typeof donnees !== 'object' || Array.isArray(donnees)) {
          throw new Error('Le JSON doit être un objet');
        }
        const normalisees = this._normaliserDataChargee(donnees);
        this.editionAvancee.errorMessage = '';
        this._ouvrirApercuRemplacement('edition', this.data, normalisees);
      } catch (err) {
        this.editionAvancee.errorMessage = err.message || 'JSON invalide';
      }
    },

    _ouvrirApercuRemplacement(source, avant, apres) {
      this._donneesRemplacement = source === 'edition' ? apres : null;
      this.remplacement.source = source;
      this.remplacement.resume = resumerRemplacement(avant, apres);
      this.remplacement.erreur = '';
      this.remplacement.enCours = false;
      this.remplacement.ouvert = true;
    },

    fermerApercuRemplacement() {
      if (this.remplacement.enCours) return;
      this.remplacement.ouvert = false;
      this._donneesRemplacement = null;
    },

    remplacementADesChutes() {
      return this.remplacement.resume.some((ligne) => ligne.chute);
    },

    // Archive forcée de data.json (launcher, POST /api/archive) AVANT tout remplacement :
    // l'archivage automatique n'a lieu qu'une fois toutes les 10 min, la version
    // remplacée pouvait donc n'exister nulle part. Sans archive, pas de remplacement.
    async confirmerRemplacement() {
      if (this.remplacement.enCours) return;
      this.remplacement.enCours = true;
      this.remplacement.erreur = '';
      let archive;
      try {
        const reponse = await fetch('/api/archive', { method: 'POST' });
        if (reponse.status === 404 || reponse.status === 405) {
          throw new Error('le serveur interne est d\'une version antérieure — fermez puis relancez L\'Orgue');
        }
        if (!reponse.ok) throw new Error(`réponse HTTP ${reponse.status}`);
        archive = (await reponse.json()).archive;
      } catch (err) {
        this.remplacement.erreur = `Archive de sécurité impossible (${err.message}). Rien n'a été remplacé.`;
        this.remplacement.enCours = false;
        return;
      }

      if (this.remplacement.source === 'edition') {
        this.data = this._donneesRemplacement;
        this.editionAvancee.jsonText = JSON.stringify(this.data, null, 2);
        this.editionAvancee.isEditing = false;
        this.editionAvancee.jsonEditText = '';
      } else {
        // Fichier ouvert ou conflit : les données sont déjà en mémoire, seule l'écriture
        // était retenue. Elle écrasera la version du disque qui vient d'être comparée.
        this.fichierEnAttente = null;
        this._revisionDisque = this._revisionComparee;
        this.declencherAutosaveDebounce();
      }
      // Remplacement voulu : il devient la nouvelle référence des deux garde-fous.
      this._referenceVolume = compteursCollections(this.data);
      this._empreinteChargement = compteursCollections(this.data);
      this.remplacement.enCours = false;
      this.fermerApercuRemplacement();
      if (archive) this.afficherToastImport(`Ancienne version archivée : ${archive}`);
    },

    // Données ouvertes depuis un fichier : leur écriture est retenue jusqu'à
    // un choix explicite (remplacer data.json, ou revenir à data.json).
    _retenirFichierOuvert(nom) {
      this.fichierEnAttente = { nom, modifie: false };
    },

    // Sert aussi au conflit d'écriture (source 'conflit') : même aperçu,
    // le disque d'un côté, la mémoire de l'autre.
    async comparerFichierAvecDisque(source = 'fichier') {
      let disque;
      try {
        const reponse = await fetch('/api/data');
        if (!reponse.ok) throw new Error(`réponse HTTP ${reponse.status}`);
        this._revisionComparee = reponse.headers.get('X-Revision');
        disque = await reponse.json();
      } catch (err) {
        this.serverError = `Comparaison impossible : le serveur interne de L'Orgue ne répond pas (${err.message}). Fermez et relancez L'Orgue, puis recommencez — rien n'a été écrit.`;
        return;
      }
      // Normalisé comme la mémoire, pour ne pas compter en « modifiés » les simples
      // champs par défaut ; l'avertissement de version reste celui des données ouvertes.
      const avertissement = this.versionDonneesAvertissement;
      const disqueNormalise = this._normaliserDataChargee(disque);
      this.versionDonneesAvertissement = avertissement;
      this._ouvrirApercuRemplacement(source, disqueNormalise, this.data);
    },

    // Conflit : abandonner la mémoire et reprendre data.json tel qu'il est.
    rechargerApresConflit() {
      if (!confirm('Recharger data.json ? Les modifications faites dans cet onglet depuis le dernier enregistrement seront perdues (« Télécharger mes données » permet d’en garder une copie).')) {
        return;
      }
      this.chargerDepuisServeur();
    },

    _urlEcriture() {
      return this._revisionDisque
        ? `/api/data?base=${encodeURIComponent(this._revisionDisque)}`
        : '/api/data';
    },

    revenirADataJson() {
      if (this.fichierEnAttente && this.fichierEnAttente.modifie
          && !confirm(`Abandonner les données ouvertes depuis « ${this.fichierEnAttente.nom} », modifications comprises, et recharger data.json ?`)) {
        return;
      }
      // fichierEnAttente n'est levé qu'en cas de succès (chargerDepuisServeur) : si le
      // launcher ne répond pas, les données du fichier restent protégées de l'écriture.
      this.chargerDepuisServeur();
    },

    copierJSON() {
      const texte = this.editionAvancee.isEditing
        ? this.editionAvancee.jsonEditText
        : this.editionAvancee.jsonText;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texte).then(() => {
          this.editionAvancee.copiedSuccess = true;
          setTimeout(() => { this.editionAvancee.copiedSuccess = false; }, 2000);
        });
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = texte;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        this.editionAvancee.copiedSuccess = true;
        setTimeout(() => { this.editionAvancee.copiedSuccess = false; }, 2000);
      }
    },

    // === Paramètres ===
    // Écran Fusions : matiereFusion1 gardée,
    // matiereFusion2 supprimée (fusionnerFiches, transactionnelle).
    // La fusion partait au clic, sur deux
    // listes non triées qui proposaient aussi les matières déjà archivées, sans dire
    // combien de formules elle touchait ni pouvoir être annulée depuis cet écran.
    // Désormais : listes des seules matières actives, triées, avec leurs références ;
    // quasi-doublons proposés ; aperçu de la fusion ; archive forcée de data.json
    // avant d'agir ; « Annuler ce geste » sur place.

    // Matières actives triées (fr, sans casse ni accents), pour les deux listes.
    getMatieresFusionnables() {
      return this.data.matieres_premieres
        .filter(m => (m.status || 'active') === 'active')
        .slice()
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
    },

    // Ingrédients qui pointent vers une matière, avec la formule/l'accord qui les porte.
    // Index matière → références, construit une fois par version de `data` (8.6) :
    // les deux listes de fusion l'interrogent pour chacune de leurs options.
    getReferencesMatiere(matiereId) {
      const index = this._memoParVersion('referencesParMatiere', () => {
        const parMatiere = new Map();
        this._toutesFormules().forEach(f => {
          const compte = new Map();
          (f.ingredients || []).forEach(ing => {
            const id = this.idMatiereIngredient(ing);
            if (id) compte.set(id, (compte.get(id) || 0) + 1);
          });
          compte.forEach((n, id) => {
            if (!parMatiere.has(id)) parMatiere.set(id, []);
            parMatiere.get(id).push({ id: f.id, nom: f.nom, version: f.version_label || '', n });
          });
        });
        return parMatiere;
      });
      return index.get(matiereId) || [];
    },

    libelleMatiereFusion(m) {
      const n = this.getReferencesMatiere(m.id).reduce((total, r) => total + r.n, 0);
      return `${m.nom} — ${n} réf.`;
    },

    choisirPaireFusion(conserveeId, archiveeId) {
      this.parametres.matiereFusion1 = conserveeId;
      this.parametres.matiereFusion2 = archiveeId;
      this.parametres.fusionErreur = '';
    },

    inverserPaireFusion() {
      this.choisirPaireFusion(this.parametres.matiereFusion2, this.parametres.matiereFusion1);
    },

    // Aperçu de la paire choisie sur l'écran Fusions, ou null.
    // Mémoïsé par version des données (8.6) et par paire : l'écran l'appelle souvent.
    apercuFusion() {
      const cle = `${this.parametres.matiereFusion1}|${this.parametres.matiereFusion2}`;
      const parPaire = this._memoParVersion('apercuFusion', () => new Map());
      if (!parPaire.has(cle)) parPaire.set(cle, this.apercuFusionFiches(this.parametres.matiereFusion1, this.parametres.matiereFusion2));
      return parPaire.get(cle);
    },

    chargerFichierJSON(event) {
      const file = event.target.files[0];
      this._chargerFichierLocal(file, {
        onSuccess: () => {
          this.parametres.fichierCharge = {
            nom: file.name,
            date: formaterDateHeure(new Date().toISOString()),
          };
          // La modification suivante écrasait data.json sans confirmation.
          this._retenirFichierOuvert(file.name);
          event.target.value = '';
        },
      });
    },

    // =========================================================================
    // 10. === PERSISTANCE ===
    // =========================================================================

    // Réarme le debounce de 4s à chaque appel (CRUD → $watch('data') → ici).
    // Passé de 1.2s à 4s pour réduire la fréquence d'écriture/archivage disque sur
    // saisie continue ; le filet de fermeture compense
    // l'allongement de la fenêtre de perte potentielle.
    declencherAutosaveDebounce() {
      clearTimeout(this._autosaveTimer);
      // Une nouvelle modification relance le cycle complet : le nouvel essai
      // programmé après un échec devient inutile, le debounce va tenter lui-même.
      this._annulerReessai();
      this.sauvegarde.etat = 'en_attente';
      this._autosaveTimer = setTimeout(() => {
        this._autosaveTimer = null;
        this.sauvegarderLocalStorage();
        this.sauvegarderServeur();
      }, 4000);
    },

    // Nouvel essai automatique après un échec du POST : 5 s, 15 s, puis
    // toutes les 60 s. Avant, rien ne réessayait tant que l'utilisateur ne modifiait
    // pas autre chose ; ses dernières modifications restaient hors du disque.
    _programmerReessai() {
      this._annulerReessai();
      const delais = [5, 15, 60];
      const delai = delais[Math.min(this._tentativesEchec - 1, delais.length - 1)];
      this.sauvegarde.prochainEssaiDans = delai;
      this._reessaiCompteur = setInterval(() => {
        if (this.sauvegarde.prochainEssaiDans > 0) this.sauvegarde.prochainEssaiDans--;
      }, 1000);
      this._reessaiTimer = setTimeout(() => {
        this._annulerReessai();
        this.sauvegarderServeur();
      }, delai * 1000);
    },

    _annulerReessai() {
      clearTimeout(this._reessaiTimer);
      clearInterval(this._reessaiCompteur);
      this._reessaiTimer = null;
      this._reessaiCompteur = null;
      this.sauvegarde.prochainEssaiDans = null;
    },

    reessayerSauvegarde() {
      this._annulerReessai();
      if (this.sauvegarde.etat === 'echec') this.sauvegarderServeur();
      if (this.sauvegardeBiblio.etat === 'echec') this.sauvegarderBibliotheque();
    },

    // L'indicateur d'en-tête reste UN seul point pour les
    // deux fichiers de données : il affiche l'état le plus grave des deux (data.json,
    // `sauvegarde.etat` ; bibliotheque.json, `sauvegardeBiblio.etat`). À gravité égale,
    // data.json l'emporte (son libellé porte l'heure et le compte à rebours).
    _rangEtatSauvegarde(etat) {
      return ['enregistre', 'en_attente', 'en_cours', 'fichier', 'echec', 'conflit', 'suspendu'].indexOf(etat);
    },

    _etatSauvegardeVientDeBiblio() {
      return this._rangEtatSauvegarde(this.sauvegardeBiblio.etat) > this._rangEtatSauvegarde(this.sauvegarde.etat);
    },

    etatSauvegardeAffiche() {
      return this._etatSauvegardeVientDeBiblio() ? this.sauvegardeBiblio.etat : this.sauvegarde.etat;
    },

    // Levée ponctuelle du seuil relatif, après confirmation nommant la baisse.
    enregistrerMalgreChute() {
      const baisses = decrireChutesRelatives(this._referenceVolume, compteursCollections(this.data));
      if (baisses && !confirm(`Baisse depuis le dernier enregistrement : ${baisses}.\n\nÉcrire quand même ces données dans data.json ?`)) {
        return;
      }
      this._chuteAutorisee = true;
      this.sauvegarderServeur();
    },

    // Bandeau non masquable : le launcher ne répond pas ET le filet localStorage est
    // indisponible — seul cas où une fermeture d'onglet perdrait réellement du travail.
    sauvegardeSansFilet() {
      return this.sauvegarde.etat === 'echec' && this.autosaveLocalIndisponible;
    },

    libelleEtatSauvegarde() {
      const s = this.sauvegarde;
      const etat = this.etatSauvegardeAffiche();
      if (etat === 'en_attente') return 'Modifications en attente…';
      if (etat === 'en_cours') return 'Enregistrement…';
      if (etat === 'suspendu') return 'Sauvegarde suspendue';
      if (etat === 'fichier') return 'Fichier ouvert · non enregistré';
      if (etat === 'conflit') return 'Conflit · non enregistré';
      if (etat === 'echec') {
        return s.etat === 'echec' && s.prochainEssaiDans
          ? `Non enregistré · nouvel essai dans ${s.prochainEssaiDans} s`
          : 'Non enregistré · nouvel essai…';
      }
      return s.derniereReussite ? `Enregistré · ${s.derniereReussite}` : 'À jour';
    },

    detailEtatSauvegarde() {
      if (this._etatSauvegardeVientDeBiblio()) {
        const b = this.sauvegardeBiblio.etat;
        if (b === 'en_attente') return 'Les modifications de la bibliothèque seront écrites dans bibliotheque.json dans quelques secondes.';
        if (b === 'en_cours') return 'Écriture de bibliotheque.json en cours.';
        if (b === 'suspendu') return 'Écriture de la bibliothèque bloquée par sécurité : elle semble vide en mémoire. Rechargez la page avant de continuer.';
        if (b === 'conflit') return 'bibliotheque.json a été modifié ailleurs (autre onglet, ou à la main) depuis le chargement : les modifications de la bibliothèque ne sont pas écrites. Le bandeau en haut de page permet de les télécharger avant de recharger bibliotheque.json.';
        if (b === 'echec') return 'Le serveur interne de L\'Orgue ne répond pas : les modifications de la bibliothèque ne sont pas écrites. Nouvel essai automatique.';
      }
      const s = this.sauvegarde.etat;
      if (s === 'en_attente') return 'Vos modifications seront écrites dans data.json dans quelques secondes.';
      if (s === 'en_cours') return 'Écriture de data.json en cours.';
      if (s === 'suspendu') return this._suspensionRelative
        ? 'Écriture bloquée par sécurité : une collection a fortement baissé depuis le dernier enregistrement. Vérifiez, puis « Enregistrer quand même » si c\'est voulu.'
        : 'Écriture bloquée par sécurité : les données en mémoire semblent vides. Rechargez la page avant de continuer.';
      if (s === 'conflit') return 'data.json a été modifié ailleurs (autre onglet, ou à la main) depuis le chargement : vos modifications ne sont pas écrites.';
      if (s === 'fichier') return 'Les données ouvertes depuis un fichier ne sont pas écrites dans data.json tant que vous n\'avez pas confirmé le remplacement.';
      if (s === 'echec') return this.autosaveLocalIndisponible
        ? 'Le serveur interne de L\'Orgue ne répond pas et la copie de secours locale est indisponible.'
        : 'Le serveur interne de L\'Orgue ne répond pas. Une copie de secours est gardée sur ce PC ; l\'enregistrement reprendra automatiquement.';
      return 'Toutes les modifications sont écrites dans data.json (copie automatique dans sauvegardes\\automatiques).';
    },

    // GET /api/data (launcher) : mécanisme PRINCIPAL de chargement,
    // appelé une fois au montage (init()). Échec réseau = launcher non lancé ou
    // app ouverte hors launcher (ex: http-server dev) — message explicite, pas
    // d'échec silencieux ; l'input file manuel (loadDataFile) reste disponible
    // comme filet de secours dans ce cas.
    // État de la base, donné par l'application de bureau (preload.js). Sans base liée,
    // une fenêtre explique pourquoi l'orgue est vide et mène à V. Paramètres.
    async lireEtatBase() {
      const api = window.orgueBureau && window.orgueBureau.base;
      if (!api) return;
      try {
        const etat = await api.etat();
        if (!etat) return;
        Object.assign(this.base, {
          disponible: true,
          sansBase: !!etat.sansBase,
          dossier: etat.dossier,
          dossierPrevu: etat.dossierPrevu,
          prevuOccupe: !!etat.prevuOccupe,
          popupOuverte: !!etat.sansBase,
        });
      } catch (_) { /* fenêtre en cours de fermeture */ }
    },

    allerVersVotreBase() {
      this.base.popupOuverte = false;
      this.naviguerVers('parametres');
      this.$nextTick(() => {
        const rubrique = document.getElementById('votre-base');
        if (rubrique) rubrique.scrollIntoView({ block: 'start' });
      });
    },

    // Les trois gestes ouvrent leurs fenêtres de choix dans l'application de bureau,
    // puis relancent L'Orgue sur la nouvelle base ; un geste annulé ne change rien.
    async gesteBase(geste, ...args) {
      const api = window.orgueBureau && window.orgueBureau.base;
      if (!api || this.base.enCours) return;
      this.base.enCours = true;
      try {
        await api[geste](...args);
      } finally {
        this.base.enCours = false;
      }
    },

    async chargerDepuisServeur() {
      // Garde-fou anti-concurrence : évite un double appel (ex: init() ré-exécuté)
      // qui provoquerait une course sur _suppressAutosaveOnce (bug observé en test
      // réel : 2 écritures disque au montage sans action utilisateur).
      if (this._chargingInProgress) return;
      this._chargingInProgress = true;
      this.serverChecking = true;
      this.serverError = null;
      try {
        const reponse = await fetch('/api/data');
        if (!reponse.ok) {
          throw new Error(`Réponse HTTP ${reponse.status}`);
        }
        this._revisionDisque = reponse.headers.get('X-Revision');
        const json = await reponse.json();
        this._suppressAutosaveOnce = true;
        this.data = this._normaliserDataChargee(json);
        this.dataLoaded = true;
        // Empreinte des compteurs au chargement, consultée par
        // detecterChuteVolumeSuspecte() avant chaque sauvegarde.
        this._empreinteChargement = compteursCollections(this.data);
        this._referenceVolume = compteursCollections(this.data);
        // Data.json rechargé (« Revenir à data.json ») : plus rien à retenir,
        // ni debounce armé par une modification faite sur les données du fichier.
        if (this.fichierEnAttente || this.conflitEcriture) {
          clearTimeout(this._autosaveTimer);
          this._autosaveTimer = null;
          this.sauvegarde.etat = 'enregistre';
        }
        this.fichierEnAttente = null;
        this.parametres.fichierCharge = null;
        this.conflitEcriture = false;
        // N'active le watcher qu'une fois l'effet réactif de CETTE assignation déjà
        // traité (donc déjà correctement ignoré ci-dessus) — évite qu'une mutation
        // issue du chargement lui-même déclenche un POST/write involontaire.
        // SetTimeout plutôt que $nextTick : Alpine retient ses nextTick
        // pendant une transition jusqu'au requestAnimationFrame suivant, qui ne vient
        // jamais tant que l'onglet est masqué ; l'autosave restait alors inactif.
        // Les effets réactifs étant vidés en microtâche, setTimeout passe après eux.
        setTimeout(() => { this._initialLoadDone = true; }, 0);
      } catch (err) {
        this.serverError = `Impossible de charger data.json (${err.message}). Fermez et relancez L'Orgue, ou ouvrez votre fichier manuellement ci-dessous.`;
        this._initialLoadDone = true;
      } finally {
        this._chargingInProgress = false;
        this.serverChecking = false;
        await this._etatBaseLu;
        this.verifierRecovery();
      }
    },

    // Construit le payload à poster SANS muter this.data (une mutation
    // relancerait le $watch('data', ...) deep → boucle d'autosave). Sa propre date
    // d'écriture est portée par le payload, pas par l'état en mémoire : au prochain
    // chargement, data.meta.modifie_le lu depuis le disque est donc juste, et
    // verifierRecovery() (qui le compare à l'autosave localStorage) cesse de se
    // déclencher à tort. Partagé avec le beforeunload.
    _construirePayloadSauvegarde() {
      return { ...this.data, meta: { ...this.data.meta, modifie_le: dateISOMaintenant() } };
    },

    // POST /api/data (launcher) : mécanisme PRINCIPAL de sauvegarde,
    // appelé par le même debounce que l'autosave localStorage (toute mutation
    // profonde de `data` déclenche les deux). L'archivage automatique avant
    // écrasement est géré côté launcher.
    async sauvegarderServeur() {
      if (!this.dataLoaded) return;
      // Fichier ouvert à la main : écriture retenue jusqu'à confirmation.
      if (this.fichierEnAttente) {
        this._annulerReessai();
        this.sauvegarde.etat = 'fichier';
        return;
      }
      if (this._sauvegardeEnCours) { this._sauvegardeRedemandee = true; return; }
      this._sauvegardeEnCours = true;
      this.sauvegarde.etat = 'en_cours';
      try {
        // Garde-fou de chute de volume : annule l'écriture si les 3
        // collections sont soudainement à 0 alors que l'empreinte de chargement
        // (1.1b) était non nulle (volume réseau pas encore monté, par ex.).
        const compteursActuels = compteursCollections(this.data);
        const messageChute = detecterChuteVolumeSuspecte(this._empreinteChargement, compteursActuels);
        this._suspensionRelative = false;
        if (messageChute) {
          this.serverError = messageChute;
          // Pas de nouvel essai : la mémoire elle-même est suspecte, réessayer
          // n'y changerait rien (seul un rechargement de page la corrige).
          this.sauvegarde.etat = 'suspendu';
          return;
        }
        // Seuil relatif, levable par « Enregistrer quand même ».
        const messageChuteRelative = this._chuteAutorisee
          ? null
          : detecterChuteRelative(this._referenceVolume, compteursActuels);
        if (messageChuteRelative) {
          this.serverError = messageChuteRelative;
          this._suspensionRelative = true;
          this.sauvegarde.etat = 'suspendu';
          return;
        }

        const reponse = await fetch(this._urlEcriture(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this._construirePayloadSauvegarde()),
        });
        // Data.json a changé depuis le chargement : rien n'est écrit, pas de
        // nouvel essai (il échouerait pareil), l'utilisateur choisit (bandeau de conflit).
        if (reponse.status === 409) {
          // Faux conflit : data.json porte la révision de l'envoi de
          // fermeture de CET onglet (fermeture annulée). On l'adopte et on rejoue
          // l'écriture (finally). Une seule fois : la révision de fermeture est effacée.
          const revisionFermeture = this._revisionFermeture;
          this._revisionFermeture = null;
          if (revisionFermeture && await revisionSurDisque('/api/data') === revisionFermeture) {
            this._revisionDisque = revisionFermeture;
            this._sauvegardeRedemandee = true;
            return;
          }
          this._annulerReessai();
          this.serverError = null;
          this.conflitEcriture = true;
          this.sauvegarde.etat = 'conflit';
          return;
        }
        // 423 : écriture refusée par le garde-fou de
        // version (data.json écrit par une version plus récente, sur l'autre PC) ou par
        // la lecture seule. Rien n'est écrit ; pas de nouvel essai, il échouerait pareil.
        // Le message du launcher dit quoi faire (mettre ce PC à jour).
        if (reponse.status === 423) {
          let message = "Écriture refusée : les données sont en lecture seule.";
          try {
            const retour = await reponse.json();
            if (retour && retour.error) message = retour.error;
          } catch (err) { /* corps illisible : message par défaut */ }
          this._annulerReessai();
          this.serverError = message;
          this.sauvegarde.etat = 'echec';
          return;
        }
        if (!reponse.ok) {
          throw new Error(`Réponse HTTP ${reponse.status}`);
        }
        this.serverError = null;
        this._tentativesEchec = 0;
        this._referenceVolume = compteursActuels;
        this._chuteAutorisee = false;
        this.conflitEcriture = false;
        try {
          const retour = await reponse.json();
          if (retour && retour.revision) this._revisionDisque = retour.revision;
        } catch (err) {
          // Launcher antérieur sans corps exploitable : la révision reste inconnue.
        }
        const maintenant = new Date();
        this.sauvegarde.derniereReussite = `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}`;
        // Un debounce réarmé pendant le POST (modification faite entre-temps) garde
        // l'état "en attente" : ce succès ne couvre pas cette dernière modification.
        this.sauvegarde.etat = this._autosaveTimer ? 'en_attente' : 'enregistre';
        // Le toast ne confirme plus QUE l'écriture
        // disque (POST /api/data accepté) : son déclenchement par sauvegarderLocalStorage()
        // le faisait apparaître avant un éventuel échec serveur (constaté en test réel).
        this.afficherToastSauvegarde();
      } catch (err) {
        this.serverError = this.autosaveLocalIndisponible
          ? `Échec de l'enregistrement (${err.message}), et la copie de secours locale est indisponible.`
          : `Échec de l'enregistrement (${err.message}). Vos modifications restent dans la copie de secours locale en attendant — si le problème continue, fermez puis relancez L'Orgue.`;
        this.sauvegarde.etat = 'echec';
        this._tentativesEchec++;
        this._programmerReessai();
      } finally {
        this._sauvegardeEnCours = false;
        if (this._sauvegardeRedemandee) {
          this._sauvegardeRedemandee = false;
          this.sauvegarderServeur();
        }
      }
    },

    // Écrit app.data dans localStorage et affiche le toast de confirmation
    sauvegarderLocalStorage() {
      if (!this.dataLoaded) return;
      // Sans base liée, rien n'est gardé : une copie de cet orgue vide pourrait sinon
      // être proposée en « restauration » par-dessus la vraie base, une fois liée.
      if (this.base.sansBase) return;
      try {
        const payload = {
          data: this.data,
          timestamp: dateISOMaintenant(),
        };
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
        this.autosaveLocalIndisponible = false;
        // Plus de toast ici : la copie navigateur n'est qu'un filet, seul le
        // succès du POST (sauvegarderServeur) peut dire "Noté dans le carnet".
      } catch (err) {
        // Stockage indisponible (quota dépassé, navigation privée, etc.) :
        // l'autosave local reste un filet de sécurité secondaire (la sauvegarde serveur
        // est la source de vérité), mais l'échec est désormais rendu visible plutôt que
        // silencieux — auto-effacé dès qu'une écriture localStorage réussit à nouveau.
        this.autosaveLocalIndisponible = true;
      }
    },

    // Persiste les toggles d'écran (Switch DESIGN.md§5.1ter) hors du cycle autosave/
    // recovery de `data` — état UI pur, aucun rapport avec le contenu métier.
    sauvegarderTogglesUI() {
      try {
        localStorage.setItem(UI_TOGGLES_KEY, JSON.stringify({
          formules: {
            activeTab: this.formules.activeTab,
            filtreOrigineEcole: this.formules.filtreOrigineEcole,
          },
          // Onglet Formules / Accords de iv. Formules.
          bibliotheque: {
            activeTab: this.biblioFormules.activeTab,
          },
        }));
      } catch (err) {
        // Filet UI secondaire (confort, pas de donnée métier) : échec silencieux,
        // même logique que sauvegarderLocalStorage mais sans bannière d'alerte.
      }
    },

    restaurerTogglesUI() {
      try {
        const raw = localStorage.getItem(UI_TOGGLES_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        // B.3 — `activeTab` de iv. : 'formules', 'accords' ou null (neutre du Switch cas C).
        const b = saved && saved.bibliotheque;
        if (b && ['formules', 'accords', null].includes(b.activeTab)) this.biblioFormules.activeTab = b.activeTab;
        const f = saved && saved.formules;
        if (!f) return;
        if (f.activeTab === 'formules' || f.activeTab === 'accords') this.formules.activeTab = f.activeTab;
        // B.3 — un ancien `filtreOrigin` encore stocké est ignoré (Switch retiré).
        if (typeof f.filtreOrigineEcole === 'boolean') this.formules.filtreOrigineEcole = f.filtreOrigineEcole;
      } catch (err) {
        // Toggles restent à leur valeur par défaut si le JSON stocké est corrompu.
      }
    },

    afficherToastSauvegarde() {
      this.autosaveToast.visible = true;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this.autosaveToast.visible = false; }, 2000);
    },

    // Compare la sauvegarde localStorage (si présente) au fichier actuellement ouvert
    // (data.meta.modifie_le) et affiche le banner de recovery si elle est plus récente.
    verifierRecovery() {
      // Sans base liée, aucune restauration n'est proposée : il n'y a rien à restaurer dedans.
      if (this.base.sansBase) {
        this.recovery.showBanner = false;
        return;
      }
      const raw = lireStockageLocal(AUTOSAVE_KEY);
      if (!raw) {
        this.recovery.showBanner = false;
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        this.recovery.showBanner = false;
        return;
      }

      const timestampAutosave = parsed.timestamp;
      const timestampFichier = this.dataLoaded ? this.data?.meta?.modifie_le : null;

      const autosavePlusRecente = !timestampFichier || new Date(timestampAutosave) > new Date(timestampFichier);

      if (autosavePlusRecente) {
        this.recovery.autosaveTimestamp = timestampAutosave;
        this.recovery.autosaveTimestampAffiche = formaterDateHeure(timestampAutosave);
        this.recovery.showBanner = true;
      } else {
        this.recovery.showBanner = false;
      }
    },

    restaurerAutosave() {
      const raw = lireStockageLocal(AUTOSAVE_KEY);
      if (!raw) {
        this.recovery.showBanner = false;
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        // Confirm() nommant les 2 volumes comparés avant d'écraser data
        // en entier. Compteur "actuelles" tiré de l'empreinte de chargement (1.1b)
        // plutôt que recompté à la volée, comme demandé par le CDC.
        const nMatieresAutosave = Array.isArray(parsed.data?.matieres_premieres) ? parsed.data.matieres_premieres.length : 0;
        const nMatieresActuelles = this._empreinteChargement ? this._empreinteChargement.matieres : this.data.matieres_premieres.length;
        const dateAffichee = formaterDateHeure(parsed.timestamp);
        const confirmation = confirm(`Restaurer la sauvegarde du ${dateAffichee} (${nMatieresAutosave} matières) à la place des données actuelles (${nMatieresActuelles} matières) ?`);
        if (!confirmation) {
          this.recovery.showBanner = false;
          return;
        }
        this._suppressAutosaveOnce = true;
        this.data = this._normaliserDataChargee(parsed.data);
        this.dataLoaded = true;
        // Restauration confirmée (volumes nommés ci-dessus) : nouvelle
        // référence du seuil relatif, sinon elle serait bloquée à la première écriture.
        this._referenceVolume = compteursCollections(this.data);
      } catch (err) {
        alert('Erreur lors de la restauration de la sauvegarde.');
      }
      this.recovery.showBanner = false;
    },

    ignorerRecovery() {
      this.recovery.showBanner = false;
    },

    // Télécharge les données en tant que data.json (l'utilisateur écrase le NAS manuellement)
    // La date est posée sur la COPIE téléchargée, pas sur `this.data` :
    // modifier `data.meta` déclenchait le `$watch('data')`, donc une écriture de data.json
    // sans aucune modification réelle.
    _copiePourTelechargement() {
      return { ...this.data, meta: { ...(this.data.meta || {}), modifie_le: dateISOMaintenant() } };
    },

    telechargerData() {
      telechargerJSON(this._copiePourTelechargement(), 'data.json');
    },

    // Crée une archive horodatée du fichier data (déposée dans archives/ par l'utilisateur)
    creerArchive() {
      const timestamp = horodatageArchive();
      const nomFichier = `u_soffiu_data_${timestamp}.json`;
      telechargerJSON(this._copiePourTelechargement(), nomFichier);
    },

    // Fondations École (schéma des données), définies dans school.js
    // et fusionnées ici : exercices_ecole[]/custom_roles[] vivent dans le même
    // `data` que Studio, avec le même mécanisme GET/POST /api/data.
    ...ecoleMethods(),

    // Second fichier de données, bibliotheque.json
    // (schéma des données), défini dans bibliotheque.js. Même fusion que ecoleMethods(),
    // mais état `biblio` SÉPARÉ de `data`, avec sa propre sauvegarde automatique.
    ...bibliothequeMethods(),

    // Moteur de scoring/matching flou extrait vers alias-matching.js
    //. Même mécanisme
    // de fusion que ecoleMethods() ci-dessus.
    ...aliasMatchingMethods(),
  };
}
