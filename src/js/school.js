// school.js — L'Orgue V4, PHASE 2 (Module École : Fondations Techniques)
//
// V4.1.0 — réarchitecture complète (remplace l'ancien school.js V3, structure
// exercises[]/donnees_methode à 4 formes incompatibles). Nouvelle collection
// exercices_ecole[] (schéma des données), générique aux 4 méthodes :
// etapes[]/series_tests[]/matieres_roles[] sont la MÊME forme de données quelle
// que soit la méthode — c'est l'application qui pilotera le contenu
// spécifique de chaque méthode par-dessus ces fondations communes, pas le schéma
// qui bifurque. Décision actée avec l'auteur (0 exercice réel existant au moment
// du remplacement — aucune migration nécessaire).
//
// Ces méthodes sont fusionnées dans l'objet Alpine orgueApp() (app.js, fin de
// fonction) plutôt que déclarées comme composant Alpine séparé : exercices_ecole[]/
// custom_roles[] vivent dans le même `data` (schéma des données, un seul data.json) que
// matières/formules/accords, avec le même mécanisme GET/POST /api/data
// et la même autosave (déclenchée par toute mutation de `data`, cf. app.js#init —
// c'est ce mécanisme déjà existant qui fournit l'autosave discrète demandée en 2.7,
// aucun code dédié nécessaire ici).

// 6 générateurs d'id (Exercice/Etape/SerieTest/Note/Role/Accessoire)
// remplacés par la primitive unique genererId(prefixe) (utils.js) : genererId('ex'),
// genererId('etape'), genererId('test'), genererId('note'), genererId('role'),
// genererId('acc') aux 6 points d'appel ci-dessous. Préfixes inchangés.

// Référentiel unique nom affiché + méta par méthode École (dashboard, sélecteur de
// méthode du cadrage, fil d'ariane exercice, badge Studio après conversion) — évite
// que chaque écran maintienne sa propre copie et dérive en cas d'évolution future.
// Enum renommé en V4.1.0 (cf. schéma des données HISTORIQUE) : aligné sur le vocabulaire du
// sélecteur de méthode (2.2) plutôt que sur les noms de parfumeurs.
//
// `nom` portait jusqu'ici le nom du CRÉATEUR, pas
// celui de la méthode : la carte du dashboard affichait donc deux fois la même
// chaîne (titre = `nom`, sous-titre = `parfumeur`). C'est ce doublon-là qui est
// résorbé ici — `nom` reçoit le nom PROPRE de la méthode, `parfumeur` (le
// créateur) est CONSERVÉ tel quel en sous-titre. Ces 4 noms propres sont ceux
// actés au CDC 5.2.1, aucun n'est inventé. Champ d'affichage uniquement
// (NOMS_METHODES_ECOLE plus bas) : `methode` reste la clé de données, aucune
// valeur persistée dans data.json ne change.
const METHODES_ECOLE_INFO = [
  // Couleurs de méthode réattribuées + ordre de la grille 2×2 fixé.
  // Décision de l'auteur, collision assumée avec les familles olfactives
  // Marin (#4169E1) et Fruité (#BA2328) : ces 4 accents ne sont PAS des couleurs de
  // famille, ils n'ont aucun rapport sémantique avec elles — la collision de valeur
  // hexadécimale est acceptée, pas un oubli.
  // Attribution : les 2 méthodes du MÊME créateur (Karen Gilbert) reçoivent la paire
  // chaude (jaune + rouge), les 2 créateurs uniques reçoivent bleu et vert.
  // Ordre du tableau = ordre de remplissage de `grid-cols-2` (gauche→droite, ligne par
  // ligne, cf. index.html dashboard École) — donne colonne GAUCHE = Jean Carles +
  // Calice Becker, colonne DROITE = les 2 Karen Gilbert.
  {
    methode: 'methode_classique',
    nom: 'Méthode Classique',
    parfumeur: 'Jean Carles',
    description: 'Travail de la pondération dans un accord.',
    accent: '#4169E1', // bleu — 5.9 (était #4CAF50 vert)
  },
  {
    methode: 'methode_simplifiee',
    nom: 'Méthode Simplifiée',
    parfumeur: 'Karen Gilbert',
    description: 'Composition rapide guidée par le ressenti.',
    accent: '#FFD54F', // jaune — 5.9, inchangé (paire chaude Karen Gilbert 1/2)
  },
  {
    methode: 'articulation_horizontale',
    nom: 'Articulation Horizontale',
    parfumeur: 'Calice Becker',
    description: 'Construction hors pyramide.',
    accent: '#4CAF50', // vert — 5.9 (était #BA2328 rouge)
  },
  {
    methode: 'construction_par_fonctions',
    nom: 'Construction par Fonctions',
    parfumeur: 'Karen Gilbert',
    description: 'Construction par blocs thématiques — accords ayant une fonction.',
    accent: '#BA2328', // rouge — 5.9 (était #4169E1 bleu) — paire chaude Karen Gilbert 2/2
  },
];

const NOMS_METHODES_ECOLE = Object.fromEntries(METHODES_ECOLE_INFO.map((m) => [m.methode, m.nom]));

// Vocabulaire de rôle contrôlé par méthode. `null` pour
// articulation_horizontale signale "pas de liste fixe, piocher dans custom_roles[]" ;
// tableau vide pour methode_simplifiee signale "pas de rôle formel pour cette méthode".
const ROLES_AUTORISES_PAR_METHODE = {
  methode_classique: ['top', 'modificateur', 'base'],
  construction_par_fonctions: ['coeur', 'accessoire', 'base', 'pont'],
  articulation_horizontale: null,
  methode_simplifiee: [],
};

const LABELS_ROLE_GENERIQUE = {
  top: 'Top',
  modificateur: 'Modificateur',
  base: 'Base',
  coeur: 'Cœur',
  accessoire: 'Accessoire',
  pont: 'Pont',
};

// Jean Carles (methode_classique), formulaire dédié.
// Convention étape_num FIXE pour cette méthode uniquement (usage applicatif, pas un
// changement de schéma — etapes[].etape_num existe déjà, schéma des données). Seules les 4
// étapes réellement pilotées par une série de tests (ratio + verdict + meilleur
// choix) sont des `etapes[]` ; "Classification" (3.1) vit dans `matieres_roles[]`
// (déjà exercice-level, indépendant des étapes) et "Proportions finales" (3.6) est
// un calcul affiché, pas une étape stockée — cf. schéma des données
const JC_ETAPE_BASE = 1;
const JC_ETAPE_FIXATEUR = 2;
const JC_ETAPE_MODIFICATEURS = 3;
const JC_ETAPE_TOP = 4;

const JC_NOMS_ETAPES = {
  [JC_ETAPE_BASE]: 'Accord de Base',
  [JC_ETAPE_FIXATEUR]: 'Fixateur / Musc',
  [JC_ETAPE_MODIFICATEURS]: 'Modificateurs',
  [JC_ETAPE_TOP]: 'Notes de Tête',
};

// Ratios par défaut d'une série de tests à 2 matières, 9:1 à 5:5 (3.2 — "pas
// d'exploration au-delà, l'accord bascule vers B comme dominante").
const JC_RATIOS_9_A_5 = [
  [90, 10], [80, 20], [70, 30], [60, 40], [50, 50],
];

// Karen Gilbert Simplifiée (methode_simplifiee), formulaire dédié.
// Une seule étape stockée (KGS_ETAPE_ACCORD) — contrairement à Jean Carles (4
// étapes fixes), la méthode Gilbert 2A construit un seul accord progressif (paire
// de départ → +3e → +4e matière), pas des blocs fonctionnels séparés. "Étude
// d'impact" (4.1.1) vit dans `matieres_impact[]` (exercice-level, comme
// `matieres_roles[]` pour Jean Carles) — pas une étape stockée.
const KGS_ETAPE_ACCORD = 1;
const KGS_MAX_MATIERES = 4;
const KGS_FORCE_VALEURS = ['faible', 'moyen', 'fort'];
const KGS_TENUE_VALEURS = ['courte', 'moyenne', 'longue'];
const KGS_FORCE_RANG = { faible: 1, moyen: 2, fort: 3 };
const KGS_LABELS_FORCE = { faible: 'Faible', moyen: 'Moyen', fort: 'Fort' };
const KGS_LABELS_TENUE = { courte: 'Courte', moyenne: 'Moyenne', longue: 'Longue' };
const KGS_LABELS_COMPATIBILITE = { bonne: 'Bonne', a_ajuster: 'À ajuster', incompatible: 'Incompatible' };

// Karen Gilbert Construction par Fonctions (construction_par_fonctions),
// formulaire dédié. Réutilise le même mécanisme de classification par rôle
// Le vocabulaire
// coeur|accessoire|base|pont existe déjà dans ROLES_AUTORISES_PAR_METHODE (schéma des données
// 5ter, posé en PHASE 2.4), donc la suggestion active cross-méthode (2.6) sur "base"
// fonctionne nativement entre methode_classique et cette méthode sans code
// supplémentaire. 3 étapes fixes (Cœur/Base/Pont, comme Jean Carles 5.1bis, mais 3
// blocs au lieu de 4) pour les blocs dont chaque matière n'a besoin que d'être
// ajoutée une fois. Les Accords Accessoires (4.2.3, 0 à 3) ne rentrent PAS dans ce
// modèle à étape_num fixe car leur NOMBRE est variable — stockés dans un champ
// additif dédié `accords_accessoires[]` (schéma des données), même principe que
// `matieres_impact[]` pour Gilbert 2A, chacun traçable individuellement.
const CPF_ETAPE_COEUR = 1;
const CPF_ETAPE_BASE = 2;
const CPF_ETAPE_PONT = 3;
const CPF_NOMS_ETAPES = {
  [CPF_ETAPE_COEUR]: 'Accord Cœur',
  [CPF_ETAPE_BASE]: 'Accord de Base fixatif',
  [CPF_ETAPE_PONT]: 'Matières Pont / Harmonisantes',
};
const CPF_MAX_ACCESSOIRES = 3;
// Exemples du CDC utilisés comme filtre
// de suggestion (substring, insensible à la casse) sur le nom des matières du
// catalogue ; si aucune matière du catalogue ne correspond (catalogue personnel de
// L'auteur, pas garanti de contenir ces références précises), le picker retombe sur la
// recherche libre complète plutôt que de bloquer l'étape sur un catalogue incomplet.
const CPF_MATIERES_PONT_SUGGEREES = ['hedione', 'iso e super', 'isoe super', 'ambroxan', 'ambrox'];

// Calice Becker (articulation_horizontale), formulaire dédié. Méthode la
// plus complexe : pas de pyramide top/mid/base, pas de blocs fonctionnels fixes —
// un seul accord exploratoire (Signature + 1-3 Vecteurs), une seule étape stockée
// (comme Gilbert Simplifié, KGS_ETAPE_ACCORD), mais deux couches de rôle distinctes
// et non substituables :
//  1. Structurelle — QUELLE matière est LA Signature vs les Vecteurs (5.1/5.2) : la
//     terminologie "Signature/Vecteur" du CDC est une construction PÉDAGOGIQUE pour
//     décrire le FLUX de construction de l'exercice (audit 1.1.3 : "pas une
//     terminologie que Becker emploie littéralement") — stockée dans des champs
//     additifs dédiés (matiere_signature_id/matieres_vecteurs), PAS dans
//     matieres_roles[] (qui reste le rôle FONCTIONNEL ci-dessous).
//  2. Fonctionnelle — le "rôle plastique" par matière (DESIGN.md 8.8 : Projection/
//     Sillage, Volume/Texture, Sourdine/Arrondi, Lien Synthétique, Impact d'Attaque
//     + "Autre..."), c'est le vocabulaire RÉEL déjà pré-rempli dans custom_roles[]
//     Réutilise matieres_roles[]/getRoleMatiere/definirRoleMatiere/
//     getCustomRoles tels quels (déjà génériques), c'est CE rôle qui alimente le
//     radar dynamique (5.8).
const BEC_ETAPE_DOSAGE = 1;
const BEC_MAX_VECTEURS = 3;
const BEC_MAX_MATIERES = 4; // Signature(1) + Vecteurs(0-3) — plafond dur 5.2
// 5.1 — aucun tag "signature" trouvé dans data.json réel (vérifié) : repli sur les
// exemples du CDC comme filtre de suggestion, même pattern que CPF_MATIERES_PONT_SUGGEREES
// Retombe sur le catalogue complet si aucune correspondance.
const BEC_MATIERES_SIGNATURE_SUGGEREES = ['cashmeran', 'ambroxan', 'ambrox', 'iso e super', 'isoe super', 'boisambrene', 'boisambrène'];
const BEC_LINEARITE_VALEURS = ['oui', 'non', 'partiel'];
const BEC_LABELS_LINEARITE = { oui: 'Oui', non: 'Non', partiel: 'Partiellement' };

function ecoleMethods() {
  return {
    // === État UI École ===
    ecoleModeActif: false,
    ecole: {
      currentExerciseId: null,
      // Modale "Sélecteur de méthode + formulaire de cadrage" commune
      // aux 4 méthodes (identique quelle que soit la méthode choisie).
      cadrage: {
        open: false,
        nom: '',
        methode: '',
        theme_declare: '',
      },
      // Modale "Convertir en accord/formule Studio".
      conversion: {
        open: false,
        type: 'accord',   // toggle utilisateur : "accord" | "formule"
        etapeId: null,    // étape source explicite si l'exercice en a plusieurs
      },
      // Encadrés "usages_parfumerie" repliables (aide contextuelle
      // passive, distincte de getSuggestionRole/getSuggestionImpact ci-dessous qui
      // proposent une VALEUR à appliquer). Clé arbitraire par occurrence (pas par
      // matiereId seul : la même matière peut apparaître à plusieurs endroits de
      // l'écran en même temps — chaque occurrence garde son état d'ouverture
      // indépendant, cf. toggleInfoUsages ci-dessous).
      infoUsagesOuvert: {},
    },
    conversionToast: {
      visible: false,
      message: '',
      targetId: null,       // id de l'accord/formule créé — pour "Voir dans le Studio"
      targetType: null,     // 'accord' | 'formule' — pilote formules.activeTab à la navigation
    },
    _conversionToastTimer: null,

    // === Référentiel méthodes (dashboard 2.1, cadrage 2.2) ===
    getMethodesEcoleInfo() {
      return METHODES_ECOLE_INFO;
    },

    getNomMethode(methode) {
      return NOMS_METHODES_ECOLE[methode] || methode || '';
    },

    getLabelConclusion(conclusion) {
      return { valide: 'Valide', a_retravailler: 'À retravailler', abandonne: 'Abandonné' }[conclusion] || '';
    },

    getLabelStatutExercice(statut) {
      return { en_cours: 'En cours', termine: 'Terminé', abandonne: 'Abandonné' }[statut] || statut || '';
    },

    // =========================================================================
    // Sélecteur de méthode + formulaire de cadrage commun ===
    // =========================================================================

    // Ouvre la modale de cadrage, méthode pré-remplie si on vient d'une carte
    // méthode du dashboard, sinon vide.
    // La modale est désormais une BARRE DE COMMANDE réduite au nom seul
    // (index.html) : le sélecteur de méthode n'y réapparaît que si `methodePreset`
    // est vide, seul cas où le demander n'est pas une redondance.
    // `theme_declare` est conservé dans l'état mais N'EST PLUS SAISI ICI (champ
    // déplacé en carte d'entête de l'exercice, 7.3) : il vaut donc toujours '' à la
    // création, que `confirmerCadrageExercice()` convertit en `null` (schéma des données).
    // Gardé plutôt que retiré pour ne pas casser la déstructuration de
    // `confirmerCadrageExercice()` dans le même bloc — retrait à traiter en Phase 8
    // (nettoyage), pas au fil de l'eau.
    ouvrirCadrageExercice(methodePreset = '') {
      this.ecole.cadrage = { open: true, nom: '', methode: methodePreset, theme_declare: '' };
    },

    fermerCadrageExercice() {
      this.ecole.cadrage.open = false;
    },

    // Crée l'exercice à partir du formulaire de cadrage, ajoute une première étape
    // vide (l'espace de travail générique — 2.10 — a besoin d'au moins une étape
    // pour ne pas s'ouvrir sur un écran vide), navigue vers l'exercice.
    confirmerCadrageExercice() {
      const { nom, methode, theme_declare } = this.ecole.cadrage;
      if (!methode) return false;
      // Nom obligatoire : un exercice créé sans nom
      // apparaissait "(sans titre)" dans l'historique, impossible à distinguer.
      if (!(nom || '').trim()) return false;
      const now = dateISOMaintenant();
      const exercice = {
        id: genererId('ex'),
        nom: (nom || '').trim(),
        methode,
        theme_declare: (theme_declare || '').trim() || null,
        statut: 'en_cours',
        date_creation: now,
        date_derniere_modif: now,
        matieres_roles: [],
        // [] / null pour les 3 autres
        // méthodes, cf. schéma des données
        matieres_impact: [],
        dilution_test: null,
        compatibilite_anticipee: null,
        // []/null pour les 3
        // autres méthodes, cf. schéma des données Écart additif au schéma (même
        // principe que matieres_impact[] en 4.1) : les Accords Accessoires (0-3,
        // plafond dur) ne rentrent pas dans etapes[] car leur nombre est variable,
        // contrairement aux 3 blocs fixes (Cœur/Base/Pont) qui réutilisent etapes[]
        // tel quel. ponderation_globale (4.2.6) est une décision manuelle distincte
        // des ratios internes à chaque bloc — pas dérivable des series_tests[].
        accords_accessoires: [],
        ponderation_globale: { coeur: null, accessoires: null, base: null, pont: null },
        // []/null pour les 3 autres
        // méthodes, cf. schéma des données Distinct de matieres_roles[] (rôle
        // FONCTIONNEL, déjà générique) — ceci est la position STRUCTURELLE
        // Signature/Vecteur dans le flux de construction (5.1/5.2).
        matiere_signature_id: null,
        matieres_vecteurs: [],
        linearite_30min: null,
        linearite_2h: null,
        etapes: [],
        notes: [],
        conclusion: null,
        accord_final_id: null,
      };
      this.data.exercices_ecole.push(exercice);
      // Jean Carles et Karen Gilbert Simplifiée ont chacun leur
      // formulaire dédié (étapes fixes) au lieu de la seule "Étape 1" générique
      // des 2 méthodes restantes (Construction par Fonctions, Becker — espace de
      // travail générique en attendant PHASE 4.2/5).
      if (methode === 'methode_classique') {
        this.jcInitialiserEtapes(exercice.id);
      } else if (methode === 'methode_simplifiee') {
        this.kgsInitialiserEtape(exercice.id);
      } else if (methode === 'construction_par_fonctions') {
        this.cpfInitialiserEtapes(exercice.id);
      } else if (methode === 'articulation_horizontale') {
        this.becInitialiserEtape(exercice.id);
      } else {
        this.ajouterEtape(exercice.id, 'Étape 1');
      }
      this.ecole.cadrage.open = false;
      this.ecole.currentExerciseId = exercice.id;
      this.currentScreen = 'ecole_exercice';
      return exercice.id;
    },

    // =========================================================================
    // === CRUD exercices_ecole[] (schéma des données) ===
    // =========================================================================

    getExercicesEcole() {
      return this.data.exercices_ecole || [];
    },

    getExerciceEcoleById(id) {
      return this.getExercicesEcole().find((ex) => ex.id === id) || null;
    },

    mettreAJourExercice(id, patch) {
      const exercice = this.getExerciceEcoleById(id);
      if (!exercice) return false;
      Object.assign(exercice, patch, { date_derniere_modif: dateISOMaintenant() });
      return true;
    },

    // PHASE 2.3 avait ajouté une confirmation, homogène à supprimerFormule()/
    // supprimerMatierePremiere() (app.js). PASSE C mouvement : comme
    // elles, suppression immédiate et annulation de 8 s (afficherToastAnnulation, app.js).
    supprimerExerciceEcole(id) {
      const idx = this.getExercicesEcole().findIndex((ex) => ex.id === id);
      if (idx === -1) return false;
      const exercice = this.data.exercices_ecole[idx];
      this.data.exercices_ecole.splice(idx, 1);
      if (this.ecole.currentExerciseId === id) this.ecole.currentExerciseId = null;
      this.afficherToastAnnulation(`Exercice « ${exercice.theme_declare || exercice.nom || '(sans titre)'} » supprimé.`, () => {
        const liste = this.data.exercices_ecole;
        liste.splice(Math.min(idx, liste.length), 0, exercice);
      });
      return true;
    },

    // Historique du dashboard (2.1/2.10) — en cours ET terminés, données réelles,
    // triées par date de dernière modification décroissante (le plus récent en
    // premier). Pas de démo, pas de liste séparée en_cours/terminé : le statut est
    // affiché comme badge par ligne (table/liste de cards, 2.10).
    getHistoriqueExercices() {
      return [...this.getExercicesEcole()].sort(
        (a, b) => new Date(b.date_derniere_modif) - new Date(a.date_derniere_modif)
      );
    },

    getExercicesEnCours() {
      return this.getHistoriqueExercices().filter((ex) => ex.statut === 'en_cours');
    },

    // =========================================================================
    // Étapes (composant transverse aux 4 méthodes) ===
    // =========================================================================

    ajouterEtape(exerciceId, nomEtape = '') {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return null;
      const etapeNum = exercice.etapes.length + 1;
      const etape = {
        id: genererId('etape'),
        etape_num: etapeNum,
        nom_etape: nomEtape || `Étape ${etapeNum}`,
        matieres_impliquees: [],
        series_tests: [],
        resultat_valide: false,
      };
      exercice.etapes.push(etape);
      exercice.date_derniere_modif = dateISOMaintenant();
      return etape.id;
    },

    getEtapeById(exercice, etapeId) {
      return (exercice.etapes || []).find((e) => e.id === etapeId) || null;
    },

    supprimerEtape(exerciceId, etapeId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      const idx = exercice.etapes.findIndex((e) => e.id === etapeId);
      if (idx === -1) return false;
      exercice.etapes.splice(idx, 1);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    renommerEtape(exerciceId, etapeId, nomEtape) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape || etape.resultat_valide) return false;
      etape.nom_etape = (nomEtape || '').trim() || etape.nom_etape;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Verrouille la saisie de l'étape (état visuel,
    // pas une perte d'accès). Navigation libre vers les étapes antérieures sans
    // perte de données : les données restent intactes, seule la ré-édition est
    // bloquée tant que non déverrouillée explicitement.
    validerEtape(exerciceId, etapeId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape) return false;
      etape.resultat_valide = true;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    deverrouillerEtape(exerciceId, etapeId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape) return false;
      etape.resultat_valide = false;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    etapeAjouterMatiere(exerciceId, etapeId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape || etape.resultat_valide) return false;
      if (etape.matieres_impliquees.includes(matiereId)) return false;
      etape.matieres_impliquees.push(matiereId);
      if (!exercice.matieres_roles.some((m) => m.matiere_id === matiereId)) {
        exercice.matieres_roles.push({ matiere_id: matiereId, role: null });
      }
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    etapeRetirerMatiere(exerciceId, etapeId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape || etape.resultat_valide) return false;
      etape.matieres_impliquees = etape.matieres_impliquees.filter((id) => id !== matiereId);
      // Nettoyage matieres_roles uniquement si la matière n'est plus utilisée par
      // AUCUNE étape de l'exercice (le rôle est un concept par exercice, pas par
      // étape — schéma des données).
      const encoreUtilisee = exercice.etapes.some((e) => e.matieres_impliquees.includes(matiereId));
      if (!encoreUtilisee) {
        exercice.matieres_roles = exercice.matieres_roles.filter((m) => m.matiere_id !== matiereId);
      }
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Affiché en continu, somme des series_tests[]
    // de toutes les étapes de l'exercice.
    getNbIterationsTotales(exercice) {
      return (exercice.etapes || []).reduce((s, e) => s + (e.series_tests || []).length, 0);
    },

    // =========================================================================
    // Série de tests (zone de saisie répétable, transverse) ===
    // =========================================================================

    ajouterSerieTest(exerciceId, etapeId, ratioTeste = '', verdict = '') {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape || etape.resultat_valide) return null;
      const serie = {
        id: genererId('test'),
        ratio_teste: ratioTeste,
        verdict,
        est_meilleur_choix: false,
        date_test: dateISOMaintenant(),
      };
      etape.series_tests.push(serie);
      exercice.date_derniere_modif = dateISOMaintenant();
      return serie.id;
    },

    supprimerSerieTest(exerciceId, etapeId, serieId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape) return false;
      const idx = etape.series_tests.findIndex((s) => s.id === serieId);
      if (idx === -1) return false;
      etape.series_tests.splice(idx, 1);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Appelé au @change des champs ratio/verdict (autosave discrète 2.7 — la
    // mutation déclenche le $watch('data') global d'app.js, aucun code dédié ici).
    toucherExercice(exerciceId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Invariant : un seul est_meilleur_choix=true par étape (même principe que
    // meilleur_ratio en V3).
    definirMeilleurChoix(exerciceId, etapeId, serieId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeById(exercice, etapeId);
      if (!etape) return false;
      etape.series_tests.forEach((s) => { s.est_meilleur_choix = s.id === serieId; });
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // =========================================================================
    // Rôles par matière + suggestion active inter-exercices ===
    // =========================================================================

    // null = pas de liste fixe (articulation_horizontale, piocher dans
    // getCustomRoles()) ; [] = pas de rôle formel pour cette méthode.
    getRolesAutorisesPourMethode(methode) {
      return ROLES_AUTORISES_PAR_METHODE[methode] !== undefined
        ? ROLES_AUTORISES_PAR_METHODE[methode]
        : [];
    },

    getRoleMatiere(exercice, matiereId) {
      const entry = (exercice.matieres_roles || []).find((m) => m.matiere_id === matiereId);
      return entry ? entry.role : null;
    },

    // Assigne/efface le rôle d'une matière pour CET exercice — confirmation
    // explicite de l'utilisateur (via le select, ou via "Appliquer" sur une
    // suggestion, jamais silencieux).
    definirRoleMatiere(exerciceId, matiereId, role) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      const entry = exercice.matieres_roles.find((m) => m.matiere_id === matiereId);
      if (!entry) return false;
      entry.role = role || null;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Libellé affiché d'un rôle selon la méthode : vocabulaire fixe (5ter) pour
    // methode_classique/construction_par_fonctions, nom du CustomRole pour
    // articulation_horizontale.
    getLabelRole(methode, role) {
      if (!role) return '';
      if (methode === 'articulation_horizontale') {
        const r = this.getCustomRoles().find((cr) => cr.id === role);
        return r ? r.nom : role;
      }
      return LABELS_ROLE_GENERIQUE[role] || role;
    },

    // Suggestion active : si une matière a déjà été classifiée
    // dans un exercice antérieur (même méthode en priorité, sinon cross-méthode
    // si le rôle existe littéralement dans le vocabulaire courant, cf. schéma des données
    // 5ter), retourne { role, methode, exerciceNom } — jamais appliqué
    // automatiquement, seulement proposé (appliquerSuggestionRole confirme).
    getSuggestionRole(exerciceId, matiereId) {
      const exerciceCourant = this.getExerciceEcoleById(exerciceId);
      if (!exerciceCourant) return null;
      const methodeCourante = exerciceCourant.methode;
      const rolesAutorises = this.getRolesAutorisesPourMethode(methodeCourante);
      if (Array.isArray(rolesAutorises) && rolesAutorises.length === 0) return null; // methode_simplifiee

      const candidats = [];
      this.getExercicesEcole().forEach((ex) => {
        if (ex.id === exerciceId) return;
        (ex.matieres_roles || []).forEach((mr) => {
          if (mr.matiere_id !== matiereId || !mr.role) return;
          candidats.push({ role: mr.role, methode: ex.methode, exerciceNom: ex.nom || '(sans titre)', date: ex.date_derniere_modif });
        });
      });
      if (candidats.length === 0) return null;
      candidats.sort((a, b) => new Date(b.date) - new Date(a.date));

      const memeMethode = candidats.find((c) => c.methode === methodeCourante);
      if (memeMethode) return memeMethode;

      // Cross-méthode : jamais pour articulation_horizontale (id de CustomRole non
      // signifiant hors de son propre vocabulaire), et seulement si la valeur du
      // rôle source existe littéralement dans le vocabulaire de la méthode courante.
      if (methodeCourante === 'articulation_horizontale' || !Array.isArray(rolesAutorises)) return null;
      const crossValide = candidats.find((c) => rolesAutorises.includes(c.role));
      return crossValide || null;
    },

    appliquerSuggestionRole(exerciceId, matiereId) {
      const suggestion = this.getSuggestionRole(exerciceId, matiereId);
      if (!suggestion) return false;
      return this.definirRoleMatiere(exerciceId, matiereId, suggestion.role);
    },

    // Toggle de l'encadré "usages_parfumerie" pour une occurrence
    // donnée (clé libre construite par l'appelant, ex. 'jc-classif-' + matiereId) :
    // ferme si déjà ouvert, ouvre sinon. Une clé par occurrence (pas par matiereId
    // seul) garantit qu'ouvrir l'encadré d'une matière à un endroit de l'écran ne
    // touche pas l'état d'une occurrence de la même matière ailleurs.
    toggleInfoUsages(cle) {
      this.ecole.infoUsagesOuvert[cle] = !this.ecole.infoUsagesOuvert[cle];
    },

    // Lecture seule (aucune capacité d'édition ici, cf. formulaire FicheTechnique
    // PHASE 3) : 'Non renseigné' si le champ est vide, jamais une icône désactivée
    // côté template.
    // v7.0.0 (refonte D-3) — usages_parfumerie est à la RACINE de la matière (fusion
    // du sous-bloc fiche_technique dans matiere_premiere).
    getUsagesParfumerieMatiere(matiereId) {
      const m = this.getMatiereById(matiereId);
      return (m && m.usages_parfumerie) || 'Non renseigné';
    },

    // Même principe que getUsagesParfumerieMatiere ci-dessus, pour blenders_resume
    // (section "Accords compatibles" de l'encadré, PHASE 4.2.3 complément) —
    // 'Non renseigné' géré indépendamment par champ, jamais un fallback partagé.
    getBlendersResumeMatiere(matiereId) {
      const m = this.getMatiereById(matiereId);
      return (m && m.blenders_resume) || 'Non renseigné'; // v7.0.0 : à la racine
    },

    // Bloc "Usages en parfumerie / Accords compatibles" (encadré
    // mauve x-show sur `ecole.infoUsagesOuvert[cle]`) était dupliqué à L'IDENTIQUE
    // 15 fois dans index.html (~210L), seuls variaient : la classe du conteneur
    // (`mb-2`/`w-full mt-1`/`mt-1`, 3 variantes), la clé `x-show`, et l'expression
    // résolvant `matiereId`. Idiome réutilisé : injection `x-html` sur un conteneur
    // déjà stylé côté template (même mécanique que becRenderRadarSVGInner() ci-dessus
    // — un `<g>`/`<div>` porte la classe, son CONTENU vient d'ici). `esc()` (utils.js,
    // partagée) échappe `usages_parfumerie`/`blenders_resume` : ce sont des champs
    // texte libre saisis par l'auteur, jamais garantis sans `<`/`&` — x-html sans
    // échappement serait une injection HTML sur donnée locale.
    // `titreUsages` : optionnel, seul écart de CONTENU (pas de style) entre les 15
    // sites — 2 d'entre eux (paire Force/Tenue, 4.1.3) affichent le nom de la
    // matière dans le label ("Usages en parfumerie — {nom}") pour lever l'ambiguïté
    // entre les 2 encadrés A/B ouverts côte à côte.
    renderInfoMatiere(matiereId, titreUsages = 'Usages en parfumerie') {
      const usages = this.getUsagesParfumerieMatiere(matiereId);
      const blenders = this.getBlendersResumeMatiere(matiereId);
      return `<label class="t2 uppercase text-ivoire/60 block mb-1">${esc(titreUsages)}</label>
        <p class="t1 text-ivoire/80">${esc(usages)}</p>
        <label class="t2 uppercase text-ivoire/60 block mb-1 mt-3">Accords compatibles</label>
        <p class="t1 text-ivoire/80">${esc(blenders)}</p>`;
    },

    // =========================================================================
    // === CUSTOM_ROLES (schéma des données) — partagés entre exercices Becker ===
    // =========================================================================

    getCustomRoles() {
      return this.data.custom_roles || [];
    },

    ajouterCustomRole(nom) {
      const nomPropre = (nom || '').trim();
      if (!nomPropre) return null;
      const existant = this.getCustomRoles().find(
        (r) => r.nom.toLowerCase() === nomPropre.toLowerCase()
      );
      if (existant) return existant.id;
      const role = {
        id: genererId('role'),
        nom: nomPropre,
        est_officiel: false,
        cree_le: dateISOMaintenant(),
      };
      this.data.custom_roles.push(role);
      return role.id;
    },

    // Crée un rôle personnalisé et l'assigne immédiatement à cette matière pour cet
    // exercice ("Autre..." — DESIGN.md 8.8). Le rôle est ensuite disponible pour
    // TOUS les exercices articulation_horizontale, présents et futurs.
    creerEtAssignerRole(exerciceId, matiereId, nomRole) {
      const roleId = this.ajouterCustomRole(nomRole);
      if (!roleId) return null;
      this.definirRoleMatiere(exerciceId, matiereId, roleId);
      return roleId;
    },

    renommerCustomRole(roleId, nouveauNom) {
      const nomPropre = (nouveauNom || '').trim();
      if (!nomPropre) return false;
      const role = this.getCustomRoles().find((r) => r.id === roleId && !r.est_officiel);
      if (!role) return false;
      role.nom = nomPropre;
      return true;
    },

    // Supprime un rôle personnalisé et nettoie toutes les références pendantes
    // (matieres_roles[] de tous les exercices articulation_horizontale — le rôle
    // est partagé globalement, schéma des données).
    supprimerCustomRole(roleId) {
      const idx = this.data.custom_roles.findIndex((r) => r.id === roleId && !r.est_officiel);
      if (idx === -1) return false;
      this.data.custom_roles.splice(idx, 1);
      this.getExercicesEcole().forEach((ex) => {
        if (ex.methode !== 'articulation_horizontale') return;
        (ex.matieres_roles || []).forEach((mr) => {
          if (mr.role === roleId) mr.role = null;
        });
      });
      return true;
    },

    // =========================================================================
    // === Notes multiples (DESIGN.md 8.5 — tableau, jamais un champ unique) ===
    // =========================================================================

    ajouterNoteExercice(exerciceId, contenu = '') {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return null;
      const note = { id: genererId('note'), contenu, cree_le: dateISOMaintenant() };
      exercice.notes.push(note);
      exercice.date_derniere_modif = dateISOMaintenant();
      return note.id;
    },

    mettreAJourNoteExercice(exerciceId, noteId, contenu) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      const note = exercice.notes.find((n) => n.id === noteId);
      if (!note) return false;
      note.contenu = contenu;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // =========================================================================
    // Conversion École → Studio (schéma des données, statut "exercice") ===
    // =========================================================================
    // Disponible à tout moment (conclu ou non). Règle uniforme actée : le total
    // pèse toujours 5g, les proportions relatives de l'étape source sont préservées.

    // Étapes utilisables comme source de conversion (au moins une matière) —
    // permet à l'utilisateur de choisir explicitement si l'exercice en a plusieurs.
    getEtapesConvertibles(exercice) {
      return (exercice.etapes || []).filter((e) => e.matieres_impliquees.length > 0);
    },

    ouvrirConversionEcole(exerciceId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return;
      const convertibles = this.getEtapesConvertibles(exercice);
      const derniere = convertibles[convertibles.length - 1];
      this.ecole.conversion = { open: true, type: 'accord', etapeId: derniere ? derniere.id : null };
    },

    fermerConversionEcole() {
      this.ecole.conversion.open = false;
    },

    _pctVersGrammesConversion(pct) {
      return ((parseFloat(pct) || 0) * 5) / 100;
    },

    // Algorithme générique PHASE 2 (schéma des données) : ratio du
    // series_test marqué "meilleur choix" s'il se parse en autant de valeurs que
    // de matières impliquées (séparateur ":" ou "/"), sinon répartition égale.
    // Sera affiné par méthode en PHASE 3-5 sans changer la forme du schéma.
    getIngredientsConversionEcole(exercice, etapeId) {
      // Jean Carles convertit toujours l'exercice ENTIER (4 étapes fixes combinées
      // par leurs parts respectives), jamais une seule étape sélectionnée — cf.
      // jcGetIngredientsConversion. `etapeId` est ignoré pour cette méthode (le
      // sélecteur d'étape de la modale de conversion est masqué en conséquence,
      // index.html).
      if (exercice.methode === 'methode_classique') {
        return this.jcGetIngredientsConversion(exercice);
      }
      // Construction par Fonctions convertit toujours l'exercice ENTIER (3 blocs
      // fixes + accessoires, combinés par pondération globale 4.2.6), jamais une
      // seule étape sélectionnée — même raisonnement que Jean Carles ci-dessus.
      if (exercice.methode === 'construction_par_fonctions') {
        return this.cpfGetIngredientsConversion(exercice);
      }
      const etape = this.getEtapeById(exercice, etapeId);
      if (!etape || etape.matieres_impliquees.length === 0) return [];

      const meilleur = (etape.series_tests || []).find((t) => t.est_meilleur_choix);
      if (meilleur) {
        const valeurs = (meilleur.ratio_teste || '').split(/[:/]/).map((v) => parseFloat(v.trim()));
        const total = valeurs.reduce((s, v) => s + (isNaN(v) ? 0 : v), 0);
        if (valeurs.length === etape.matieres_impliquees.length && valeurs.every((v) => !isNaN(v) && v >= 0) && total > 0) {
          return etape.matieres_impliquees.map((matiereId, idx) => ({
            matiere_id: matiereId,
            poids_g: (valeurs[idx] / total) * 5,
          }));
        }
      }
      return etape.matieres_impliquees.map((matiereId) => ({
        matiere_id: matiereId,
        poids_g: 5 / etape.matieres_impliquees.length,
      }));
    },

    confirmerConversionEcole() {
      const exercice = this.getExerciceEcoleById(this.ecole.currentExerciseId);
      if (!exercice) return false;

      // 3.4 — garde-fou dur : bloque la conversion (pas seulement un avertissement)
      // si les Modificateurs dépassent 25% du poids total FINAL. Évalué ici plutôt
      // qu'au moment de valider l'étape Modificateurs elle-même : à ce stade de la
      // méthode, les Notes de Tête ne sont pas encore décidées, donc le vrai total
      // final n'est pas encore connu (.md — bloquer prématurément
      // y produirait des faux positifs, démontré par l'exemple Chypre officiel).
      if (exercice.methode === 'methode_classique' && this.jcModificateursDepassent25(exercice)) {
        return false;
      }

      const ingredientsBruts = this.getIngredientsConversionEcole(exercice, this.ecole.conversion.etapeId)
        .filter((i) => i.matiere_id);
      if (ingredientsBruts.length === 0) return false;

      // Une matière de l'exercice dont la fiche a été
      // supprimée donnait une ligne `matiere_nom: ''` avec un `matiere_id` qui ne menait
      // nulle part. La ligne est gardée (sa proportion compte dans l'accord), SANS id, sous
      // le nom retenu à la suppression (`noms_matieres_supprimees`, app.js) ; pour une
      // fiche supprimée avant ce correctif, le nom est inconnu : l'id est cité en clair.
      const nomsSupprimes = exercice.noms_matieres_supprimees || {};
      const ingredients = ingredientsBruts.map((i) => {
        const matiere = this.getMatiereById(i.matiere_id);
        return {
          matiere_id: matiere ? i.matiere_id : null,
          matiere_nom: matiere ? matiere.nom : (nomsSupprimes[i.matiere_id] || `Matière supprimée (${i.matiere_id})`),
          // La conversion produit des PARTS, comme
          // toute écriture de formule depuis cette phase. Les valeurs transposées
          // ici (getIngredientsConversionEcole) sont déjà des proportions relatives
          // normalisées sur un total de 5, jamais des masses pesées : les étiqueter
          // 'g' était le vrai abus de langage. Valeur inchangée, seule l'unité l'est.
          poids_g: null,
          poids_parts: Math.round(i.poids_g * 1000) / 1000,
          unite: 'parts',
          // Était `'ok'` en dur. La conversion École→Studio
          // transpose des poids issus des ratios d'exercice ; elle ne dit RIEN du
          // dosage perçu. Poser `'ok'` fabriquait un jugement olfactif que l'auteur
          // n'a jamais porté (schéma des données : `null` = "non jugé").
          // Vérifié sur les 3 exercices réels : le modèle École ne porte aucun
          // jugement par ingrédient (une étape n'a que matieres_impliquees /
          // series_tests / resultat_valide, et getIngredientsConversionEcole ne
          // renvoie que { matiere_id, poids_g }). Il n'y a donc rien à préserver
          // aujourd'hui — l'helper est utilisé quand même pour que la conversion
          // suive automatiquement si le modèle École gagne un jour ce champ.
          flag: this._flagOlfactifEntrant(i),
          original_reference: null,
          is_alias: false,
          alias_reason: 'none',
        };
      });

      // Le calcul du snapshot `repartition_familles` a été retiré
      // ici : champ write-only supprimé du schéma (0 lecteur, l'affichage recalcule
      // systématiquement via _calculerRepartitionFamillesParId()). `totalG`, qui ne
      // servait qu'à ce calcul, disparaît avec lui (le poids total de la conversion
      // reste fixé à 5 g plus bas, règle actée schéma des données).

      // Formula.notes est encore un champ simple (schéma des données, note critique) —
      // concaténation claire des notes[] de l'exercice, séparées par un séparateur visuel.
      const notes = (exercice.notes || [])
        .map((n) => n.contenu)
        .filter((c) => c && c.trim())
        .join('\n\n---\n\n');

      const now = dateISOMaintenant();
      const type = this.ecole.conversion.type === 'formule' ? 'formule' : 'accord';
      // `payload` (et non plus un objet Formula fini) : l'`id`,
      // la normalisation et le choix de la collection reviennent à ajouterFormula()
      // (app.js), point d'entrée unique de création. École ne pousse plus
      // directement dans data.accords/data.formules.
      // `categorie: ''` RETIRÉ ici : champ déprécié,
      // c'était la divergence
      // concrète entre les deux fabriques. Conséquence assumée : une conversion
      // École ne crée plus cette clé. Les objets existants qui la portent (180
      // mesurés dans data.json) ne sont pas touchés — schéma des données acte leur
      // conservation telle quelle.
      const payload = {
        nom: exercice.nom || '(Exercice sans titre)',
        type,
        origin: 'personnelle',
        parent_id: null,
        version_label: null,
        est_version_active: true,
        statut: 'exercice',
        ingredients,
        poids_total_cible_g: 5,
        concentration_cible_pct: null,
        notes,
        score_compatibilite: null,
        conclusion_ecole: exercice.conclusion || null,
        methode_ecole: exercice.methode || null,
        // Tags pédagogiques obligatoires, non éditables a posteriori
        // (aucune UI d'édition fournie ensuite).
        origine_ecole: {
          origine_pedagogique: true,
          methode_utilisee: exercice.methode,
          date_creation_exercice: exercice.date_creation,
          nb_iterations_totales: this.getNbIterationsTotales(exercice),
          theme_declare: exercice.theme_declare || null,
          // Rôles et signature : seulement des fiches
          // qui existent encore (pas d'id cassé recopié dans l'accord créé).
          roles_matieres: (exercice.matieres_roles || [])
            .filter((m) => m.role && this.getMatiereById(m.matiere_id))
            .map((m) => ({ matiere_id: m.matiere_id, role: m.role })),
          // "matière Signature identifiée explicitement dans les
          // métadonnées") — null pour les 3 autres méthodes, cf. schéma des données
          matiere_signature_id: exercice.methode === 'articulation_horizontale' && this.getMatiereById(exercice.matiere_signature_id)
            ? exercice.matiere_signature_id : null,
        },
        cree_le: now,
        modifie_le: now,
      };

      const formule = this.ajouterFormula(payload);
      exercice.accord_final_id = formule.id;
      exercice.date_derniere_modif = now;

      this.ecole.conversion.open = false;
      this.afficherToastConversion(
        `✓ Converti en ${type === 'accord' ? 'accord' : 'formule'} Studio : "${formule.nom}"`,
        formule.id,
        type
      );
      return true;
    },

    // Même mécanique de fade que afficherToastSauvegarde/afficherToastImport (app.js).
    afficherToastConversion(message, targetId = null, targetType = null) {
      this.conversionToast.message = message;
      this.conversionToast.targetId = targetId;
      this.conversionToast.targetType = targetType;
      this.conversionToast.visible = true;
      clearTimeout(this._conversionToastTimer);
      this._conversionToastTimer = setTimeout(() => {
        this.conversionToast.visible = false;
      }, 3000);
    },

    // Bouton "Voir dans le Studio" du toast — bascule hors du mode École, ouvre
    // l'onglet Accords/Formules correspondant et la fiche détaillée de l'élément créé.
    voirConversionDansLeStudio() {
      const { targetId, targetType } = this.conversionToast;
      if (!targetId) return;
      clearTimeout(this._conversionToastTimer);
      this.conversionToast.visible = false;
      this.ecoleModeActif = false;
      this.formules.activeTab = targetType === 'formule' ? 'formules' : 'accords';
      // L'élément qu'on va afficher vient justement d'être converti
      // depuis l'École (origine_ecole tout juste renseigné) : le filtre réel
      // Studio/École doit refléter ça, sinon l'élément resterait invisible dans la
      // liste (filtre par défaut = Studio) au retour depuis la fiche détail.
      this.formules.filtreOrigineEcole = true;
      // L'élément converti est personnel : retour vers ii.
      this.formules.listeOrigine = 'formules';
      // Fiche détail pleine page : ouvre directement l'écran dédié
      // plutôt que la liste + une modale par-dessus.
      this.ouvrirDetailFormule(targetId);
    },

    // =========================================================================
    // Jean Carles (methode_classique), formulaire dédié ===
    // =========================================================================
    //
    // CONVENTION DE PRÉFIXE, contrat explicite.
    // Le préfixe `jc` signifie "spécifique à la méthode Jean Carles", et rien
    // d'autre. Il ne fait PAS office de couche générique : historiquement, 5
    // fonctions écrites ici puis réutilisées telles quelles par les 3 autres
    // méthodes avaient gardé leur préfixe, ce qui laissait croire à une
    // dépendance à Jean Carles qui n'existait pas. Elles ont été renommées SANS
    // préfixe et vivent toujours dans cette section, faute d'une section
    // "primitives communes" — leur nom est désormais le contrat, pas leur
    // emplacement :
    //   getEtapeParNum         (kgsGetEtape / cpfGetEtape / becGetEtapeDosage)
    //   getPartsEtape          (cpfGetPoidsRelatifsEtape / becGetPoidsRelatifs)
    //   genererSeriesInitiales (cpfEtapeAjouterMatiere)
    //   ajouterMatiereClassification / retirerMatiereClassification
    //                          (pool matieres_roles[], partagé avec CPF — 4.2.2)
    // `getEtapeParNum` et non `getEtape` : `getEtapeById` existe déjà (l. 416),
    // les deux se distinguent par leur clé de recherche.
    // Règle pour la suite : une fonction jc* qu'une autre méthode se met à
    // appeler doit être renommée au même moment, pas laissée avec son préfixe.

    // Crée les 4 étapes fixes (Base/Fixateur/Modificateurs/Top) dans l'ordre —
    // ajouterEtape() assigne etape_num = etapes.length + 1, donc l'ordre d'appel
    // ici détermine directement JC_ETAPE_BASE=1..JC_ETAPE_TOP=4.
    jcInitialiserEtapes(exerciceId) {
      [JC_ETAPE_BASE, JC_ETAPE_FIXATEUR, JC_ETAPE_MODIFICATEURS, JC_ETAPE_TOP].forEach((num) => {
        this.ajouterEtape(exerciceId, JC_NOMS_ETAPES[num]);
      });
    },

    getEtapeParNum(exercice, etapeNum) {
      return (exercice.etapes || []).find((e) => e.etape_num === etapeNum) || null;
    },

    jcGetNomEtape(etapeNum) {
      return JC_NOMS_ETAPES[etapeNum] || '';
    },

    // === 3.1 — Classification préalable (pool matieres_roles[], PAS une étape) ===

    ajouterMatiereClassification(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      if (exercice.matieres_roles.some((m) => m.matiere_id === matiereId)) return false;
      exercice.matieres_roles.push({ matiere_id: matiereId, role: null });
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Ne retire que si la matière n'est déjà engagée dans aucune des 4 étapes —
    // cohérent avec etapeRetirerMatiere (ne jamais casser un travail déjà construit).
    retirerMatiereClassification(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      const engagee = exercice.etapes.some((e) => e.matieres_impliquees.includes(matiereId));
      if (engagee) return false;
      exercice.matieres_roles = exercice.matieres_roles.filter((m) => m.matiere_id !== matiereId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Matières du pool de classification portant un rôle donné — alimente les
    // pickers des étapes Base/Modificateurs/Top (filtrées par rôle attendu).
    getMatieresParRole(exercice, role) {
      return (exercice.matieres_roles || []).filter((m) => m.role === role).map((m) => m.matiere_id);
    },

    // === 3.2/3.5 — Génération des ratios par défaut (Base et Top uniquement) ===

    genererSeriesInitiales(exerciceId, etapeNum) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeParNum(exercice, etapeNum);
      if (!etape || etape.matieres_impliquees.length !== 2 || etape.series_tests.length > 0) return false;
      JC_RATIOS_9_A_5.forEach(([a, b]) => {
        this.ajouterSerieTest(exerciceId, etape.id, `${a}:${b}`, '');
      });
      return true;
    },

    // Ajoute une matière à une étape fixe Jean Carles (via les primitives génériques
    // 2.10 — etapeAjouterMatiere gère déjà la synchro matieres_roles). Génère les 5
    // ratios par défaut dès la 2e matière pour Base/Top (3.2/3.5) ; pour une 3e/4e
    // matière Base ajoutée après coup, pas de génération automatique — "l'accord
    // déjà validé reste fixé, la nouvelle matière est variable" (3.2) : l'utilisateur
    // ajoute ses propres essais via "+ Ajouter un test" (composant 2.10 existant,
    // ratio_teste est déjà une chaîne libre supportant N valeurs).
    jcEtapeAjouterMatiere(exerciceId, etapeNum, matiereId, maxMatieres = Infinity) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeParNum(exercice, etapeNum);
      if (!etape || etape.resultat_valide) return false;
      if (etape.matieres_impliquees.length >= maxMatieres) return false;
      const ok = this.etapeAjouterMatiere(exerciceId, etape.id, matiereId);
      if (ok && (etapeNum === JC_ETAPE_BASE || etapeNum === JC_ETAPE_TOP)) {
        this.genererSeriesInitiales(exerciceId, etapeNum);
      }
      return ok;
    },

    jcEtapeRetirerMatiere(exerciceId, etapeNum, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.getEtapeParNum(exercice, etapeNum);
      if (!etape) return false;
      return this.etapeRetirerMatiere(exerciceId, etape.id, matiereId);
    },

    // === 3.6/3.9 — Calcul des proportions (parts du "meilleur choix" par étape) ===

    // Parts d'une étape : celles du series_test marqué "meilleur choix", ou celles
    // de l'unique series_test s'il n'y en a qu'un (évite d'obliger un clic
    // "meilleur choix" superflu quand une seule option a été testée — cas limite
    // 3.10, ex. 2 matières Base sans autre essai). [] si rien d'exploitable.
    getPartsEtape(etape) {
      if (!etape || etape.matieres_impliquees.length === 0) return [];
      const test = etape.series_tests.find((t) => t.est_meilleur_choix)
        || (etape.series_tests.length === 1 ? etape.series_tests[0] : null);
      if (!test) return [];
      const valeurs = (test.ratio_teste || '').split(/[:/]/).map((v) => parseFloat(v.trim()));
      if (valeurs.length !== etape.matieres_impliquees.length || valeurs.some((v) => isNaN(v) || v < 0)) return [];
      return valeurs;
    },

    jcGetTotalPartsEtape(etape) {
      return this.getPartsEtape(etape).reduce((s, v) => s + v, 0);
    },

    // Répartition finale Base/Modificateurs/Top (3.6, 3.9) — le Fixateur est plié
    // dans le total Base (accord de base + son fixatif forment un seul bloc
    // fonctionnel.md) ; 3.9 ne demande que 3 pourcentages.
    jcGetRepartitionFinale(exercice) {
      const base = this.jcGetTotalPartsEtape(this.getEtapeParNum(exercice, JC_ETAPE_BASE));
      const fixateur = this.jcGetTotalPartsEtape(this.getEtapeParNum(exercice, JC_ETAPE_FIXATEUR));
      const modificateurs = this.jcGetTotalPartsEtape(this.getEtapeParNum(exercice, JC_ETAPE_MODIFICATEURS));
      const top = this.jcGetTotalPartsEtape(this.getEtapeParNum(exercice, JC_ETAPE_TOP));
      const baseTotal = base + fixateur;
      const total = baseTotal + modificateurs + top;
      if (total <= 0) return { basePct: 0, modifPct: 0, topPct: 0, total: 0 };
      return {
        basePct: (baseTotal / total) * 100,
        modifPct: (modificateurs / total) * 100,
        topPct: (top / total) * 100,
        total,
      };
    },

    // 3.4 — garde-fou dur, évalué contre le total CONNU au moment de l'appel (voir
    // confirmerConversionEcole pour le raisonnement sur le moment où ce blocage est
    // réellement appliqué).
    jcModificateursDepassent25(exercice) {
      return this.jcGetRepartitionFinale(exercice).modifPct > 25;
    },

    // 3.6 — avertissement (pas un blocage) : base sous ~45% du total connu, en
    //-dessous de la fourchette classique (~50-55%), risque de tenue faible.
    jcBaseInsuffisante(exercice) {
      const r = this.jcGetRepartitionFinale(exercice);
      return r.total > 0 && r.basePct < 45;
    },

    // Contraintes de cardinalité par étape (3.2 Base ≥2, 3.4 Modificateurs 1-2,
    // 3.5 Top 2-4 ; Fixateur 3.3 est optionnel, 0 ou 1) — pilotent le bouton
    // "Valider cette étape" (garde-fou distinct du 20-25%, qui lui reste un
    // avertissement/blocage de conversion, pas une condition de validation d'étape).
    jcEtapeRespecteCardinalite(etapeNum, nbMatieres) {
      switch (etapeNum) {
        case JC_ETAPE_BASE: return nbMatieres >= 2;
        case JC_ETAPE_FIXATEUR: return nbMatieres <= 1;
        case JC_ETAPE_MODIFICATEURS: return nbMatieres >= 1 && nbMatieres <= 2;
        case JC_ETAPE_TOP: return nbMatieres >= 2 && nbMatieres <= 4;
        default: return true;
      }
    },

    // Raison affichée à côté de "Valider cette étape" quand
    // jcEtapeRespecteCardinalite() le désactive (mêmes bornes, en clair).
    jcLibelleCardinalite(etapeNum) {
      switch (etapeNum) {
        case JC_ETAPE_BASE: return 'Il faut au moins 2 matières pour valider.';
        case JC_ETAPE_FIXATEUR: return 'Une seule matière au plus pour valider.';
        case JC_ETAPE_MODIFICATEURS: return 'Il faut 1 ou 2 matières pour valider.';
        case JC_ETAPE_TOP: return 'Il faut 2 à 4 matières pour valider.';
        default: return '';
      }
    },

    // Plafond de matières par étape fixe (3.2 Base, 3.3 Fixateur, 3.4 Modificateurs,
    // 3.5 Top) — pilote la fois le picker (masqué au plafond) et jcEtapeAjouterMatiere.
    jcMaxMatieresEtape(etapeNum) {
      switch (etapeNum) {
        case JC_ETAPE_BASE: return 6;
        case JC_ETAPE_FIXATEUR: return 1;
        case JC_ETAPE_MODIFICATEURS: return 2;
        case JC_ETAPE_TOP: return 4;
        default: return Infinity;
      }
    },

    // === Conversion École → Studio dédiée (2.9, branchée depuis getIngredientsConversionEcole) ===
    // Combine les 4 étapes fixes par leurs parts respectives (grand total = somme
    // des parts de toutes les étapes) — équivalent à sommer les parts brutes de
    // l'exemple Chypre (11 Base + 4 Modificateurs + 5 Top = 20 parts), qui reproduit
    // exactement la répartition finale publiée (55/20/25) sans calcul intermédiaire
    // arbitraire.
    jcGetIngredientsConversion(exercice) {
      const etapes = [JC_ETAPE_BASE, JC_ETAPE_FIXATEUR, JC_ETAPE_MODIFICATEURS, JC_ETAPE_TOP]
        .map((num) => this.getEtapeParNum(exercice, num))
        .filter(Boolean);
      const brut = [];
      let total = 0;
      etapes.forEach((etape) => {
        const parts = this.getPartsEtape(etape);
        etape.matieres_impliquees.forEach((matiereId, idx) => {
          const p = parts[idx] || 0;
          if (p <= 0) return;
          brut.push({ matiere_id: matiereId, parts: p });
          total += p;
        });
      });
      if (total <= 0) return [];
      return brut.map((i) => ({ matiere_id: i.matiere_id, poids_g: (i.parts / total) * 5 }));
    },

    // =========================================================================
    // Karen Gilbert Simplifiée (methode_simplifiee), formulaire dédié ===
    // =========================================================================

    // Crée l'unique étape stockée (KGS_ETAPE_ACCORD=1) — matieres_impact[]/
    // dilution_test/compatibilite_anticipee sont déjà initialisés par
    // confirmerCadrageExercice, pas ici.
    kgsInitialiserEtape(exerciceId) {
      this.ajouterEtape(exerciceId, 'Accord Simplifié');
    },

    kgsGetEtape(exercice) {
      return this.getEtapeParNum(exercice, KGS_ETAPE_ACCORD);
    },

    // === 4.1.1 — Étude d'impact préalable (pool matieres_impact[], PAS une étape) ===

    kgsAjouterCandidate(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      if (exercice.matieres_impact.length >= KGS_MAX_MATIERES) return false;
      if (exercice.matieres_impact.some((m) => m.matiere_id === matiereId)) return false;
      exercice.matieres_impact.push({ matiere_id: matiereId, force: null, tenue: null });
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Ne retire que si la matière n'est pas déjà engagée dans l'accord (cohérent
    // avec retirerMatiereClassification — ne jamais casser un travail construit).
    kgsRetirerCandidate(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      const etape = this.kgsGetEtape(exercice);
      if (etape && etape.matieres_impliquees.includes(matiereId)) return false;
      exercice.matieres_impact = exercice.matieres_impact.filter((m) => m.matiere_id !== matiereId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    kgsGetImpact(exercice, matiereId) {
      return (exercice.matieres_impact || []).find((m) => m.matiere_id === matiereId) || null;
    },

    kgsDefinirForce(exerciceId, matiereId, force) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const impact = exercice && this.kgsGetImpact(exercice, matiereId);
      if (!impact) return false;
      impact.force = force || null;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    kgsDefinirTenue(exerciceId, matiereId, tenue) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const impact = exercice && this.kgsGetImpact(exercice, matiereId);
      if (!impact) return false;
      impact.tenue = tenue || null;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    getLabelForce(force) { return force ? (KGS_LABELS_FORCE[force] || force) : ''; },
    getLabelTenue(tenue) { return tenue ? (KGS_LABELS_TENUE[tenue] || tenue) : ''; },
    getLabelCompatibilite(c) { return c ? (KGS_LABELS_COMPATIBILITE[c] || c) : ''; },

    // 4.1.8 — "réutilisable dans le profil matière première pour de futurs
    // exercices" : même mécanique que getSuggestionRole (2.6), mais sur Force/Tenue
    // plutôt qu'un rôle — parcourt les exercices methode_simplifiee antérieurs,
    // propose le dernier Force/Tenue connu pour cette matière, jamais appliqué
    // automatiquement.
    getSuggestionImpact(exerciceId, matiereId) {
      const candidats = [];
      this.getExercicesEcole().forEach((ex) => {
        if (ex.id === exerciceId || ex.methode !== 'methode_simplifiee') return;
        (ex.matieres_impact || []).forEach((mi) => {
          if (mi.matiere_id !== matiereId || (!mi.force && !mi.tenue)) return;
          candidats.push({ force: mi.force, tenue: mi.tenue, exerciceNom: ex.nom || '(sans titre)', date: ex.date_derniere_modif });
        });
      });
      if (candidats.length === 0) return null;
      candidats.sort((a, b) => new Date(b.date) - new Date(a.date));
      return candidats[0];
    },

    kgsAppliquerSuggestionImpact(exerciceId, matiereId) {
      const suggestion = this.getSuggestionImpact(exerciceId, matiereId);
      if (!suggestion) return false;
      if (suggestion.force) this.kgsDefinirForce(exerciceId, matiereId, suggestion.force);
      if (suggestion.tenue) this.kgsDefinirTenue(exerciceId, matiereId, suggestion.tenue);
      return true;
    },

    // === 4.1.2 — Pré-dilution ===

    kgsDefinirDilution(exerciceId, dilution) {
      return this.mettreAJourExercice(exerciceId, { dilution_test: (dilution || '').trim() || null });
    },

    // === 4.1.3 — Sélection de la paire de départ (RÈGLE DURE) ===

    kgsToutesForcesRenseignees(exercice) {
      return exercice.matieres_impact.length >= 2 && exercice.matieres_impact.every((m) => !!m.force);
    },

    // Distance de Force entre deux matières du pool (candidats déjà classifiés
    // uniquement — appelant responsable de vérifier kgsToutesForcesRenseignees avant).
    kgsDistanceForce(exercice, idA, idB) {
      const a = this.kgsGetImpact(exercice, idA);
      const b = this.kgsGetImpact(exercice, idB);
      if (!a || !b || !a.force || !b.force) return Infinity;
      return Math.abs(KGS_FORCE_RANG[a.force] - KGS_FORCE_RANG[b.force]);
    },

    // Toutes les paires possibles du pool avec leur distance de Force, triées —
    // alimente à la fois la suggestion automatique (4.1.3) et le garde-fou dur
    // (seules les paires à distance minimale sont sélectionnables dans l'UI).
    kgsGetPairesPossibles(exercice) {
      const ids = exercice.matieres_impact.map((m) => m.matiere_id);
      const paires = [];
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          paires.push({ idA: ids[i], idB: ids[j], distance: this.kgsDistanceForce(exercice, ids[i], ids[j]) });
        }
      }
      return paires.sort((a, b) => a.distance - b.distance);
    },

    // 4.1.3 — suggestion automatique de la paire optimale.
    kgsGetPaireOptimaleSuggeree(exercice) {
      if (!this.kgsToutesForcesRenseignees(exercice)) return null;
      const paires = this.kgsGetPairesPossibles(exercice);
      return paires.length > 0 ? paires[0] : null;
    },

    // RÈGLE DURE (4.1.3) : une paire n'est sélectionnable que si sa distance de
    // Force est la distance MINIMALE parmi toutes les paires du pool — jamais la
    // plus forte avec la plus faible s'il existe une paire plus proche. Tant que
    // les Force ne sont pas toutes renseignées, aucune paire n'est évaluable (le
    // garde-fou ne peut pas s'appliquer sans donnée — l'UI bloque alors la section
    // entière plutôt qu'une paire précise, cf. index.html).
    kgsPaireEstOptimale(exercice, idA, idB) {
      if (!this.kgsToutesForcesRenseignees(exercice)) return false;
      const distanceChoisie = this.kgsDistanceForce(exercice, idA, idB);
      const distanceMin = this.kgsGetPairesPossibles(exercice)[0]?.distance;
      return distanceChoisie === distanceMin;
    },

    // Confirme la paire de départ : ajoute les 2 matières à l'étape unique (via les
    // primitives génériques 2.10) et amorce un premier essai 1:1 (4.1.5 — pas les 5
    // ratios 9:1→5:5 de Jean Carles : la méthode Gilbert 2A part directement de 1:1
    // et ajuste itérativement, contrairement à Carles qui explore une grille).
    // Bloque (retourne false) si la paire n'est pas optimale — garde-fou dur, pas
    // seulement un avertissement.
    kgsDefinirPaireDepart(exerciceId, idA, idB) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      if (!this.kgsPaireEstOptimale(exercice, idA, idB)) return false;
      const etape = this.kgsGetEtape(exercice);
      if (!etape || etape.matieres_impliquees.length > 0) return false;
      this.etapeAjouterMatiere(exerciceId, etape.id, idA);
      this.etapeAjouterMatiere(exerciceId, etape.id, idB);
      this.ajouterSerieTest(exerciceId, etape.id, '50:50', '');
      return true;
    },

    // === 4.1.4 — Test à la mouillette croisée ===

    kgsDefinirCompatibilite(exerciceId, compatibilite) {
      return this.mettreAJourExercice(exerciceId, { compatibilite_anticipee: compatibilite || null });
    },

    // === 4.1.6 — Introduction de la 3e/4e matière (plafond STRICT 3-4, 4.1.9) ===

    // Matières du pool déjà étudiées (Force/Tenue) mais pas encore dans l'accord —
    // candidates à l'extension (3e/4e matière). Pas de restriction de Force ici
    // (contrairement à la paire de départ) : 4.1.6 demande explicitement "la plus
    // forte des trois", pas une contrainte de proximité.
    kgsGetCandidatsRestants(exercice) {
      const etape = this.kgsGetEtape(exercice);
      const dejaDansAccord = etape ? etape.matieres_impliquees : [];
      return exercice.matieres_impact.map((m) => m.matiere_id).filter((id) => !dejaDansAccord.includes(id));
    },

    // Ajoute une matière du pool à l'accord (3e/4e). Plafond STRICT 3-4 (4.1.6/4.1.9)
    // — retourne false sans effet au-delà de KGS_MAX_MATIERES, pas juste un
    // commentaire : etapeAjouterMatiere lui-même n'a pas de plafond générique, le
    // plafond est donc vérifié ici explicitement.
    kgsEtendreAccord(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.kgsGetEtape(exercice);
      if (!etape || etape.resultat_valide) return false;
      if (etape.matieres_impliquees.length >= KGS_MAX_MATIERES) return false;
      return this.etapeAjouterMatiere(exerciceId, etape.id, matiereId);
    },

    kgsRetirerDeAccord(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.kgsGetEtape(exercice);
      if (!etape) return false;
      return this.etapeRetirerMatiere(exerciceId, etape.id, matiereId);
    },

    // === 4.1.7 — Validation finale ===
    // Réutilise le bloc "Conclusion" partagé (Valide/À retravailler/Abandonné,
    // transverse depuis PHASE 2, même choix qu'en 3.7 pour Jean Carles) et
    // getNbIterationsTotales() (2.10, déjà générique) comme "indicateur
    // d'efficacité comparatif vs Carles" — aucun nouveau champ nécessaire.

    // =========================================================================
    // Karen Gilbert Construction par Fonctions, formulaire dédié ===
    // =========================================================================

    // Crée les 3 étapes fixes (Cœur/Base/Pont) dans l'ordre — ajouterEtape()
    // assigne etape_num = etapes.length + 1, donc l'ordre d'appel ici détermine
    // directement CPF_ETAPE_COEUR=1..CPF_ETAPE_PONT=3 (même mécanique que
    // jcInitialiserEtapes, 3.1bis).
    cpfInitialiserEtapes(exerciceId) {
      [CPF_ETAPE_COEUR, CPF_ETAPE_BASE, CPF_ETAPE_PONT].forEach((num) => {
        this.ajouterEtape(exerciceId, CPF_NOMS_ETAPES[num]);
      });
    },

    cpfGetEtape(exercice, etapeNum) {
      return this.getEtapeParNum(exercice, etapeNum);
    },

    // === 4.2.1 — Thème obligatoire, bloquant pour la suite si vide ===

    cpfThemeDefini(exercice) {
      return !!(exercice && exercice.theme_declare && exercice.theme_declare.trim());
    },

    cpfDefinirTheme(exerciceId, theme) {
      return this.mettreAJourExercice(exerciceId, { theme_declare: (theme || '').trim() || null });
    },

    // === 4.2.2 — Accord Cœur (etape_num=1, role 'coeur') ===
    // Réutilise intégralement le pool de classification (matieres_roles[]) et les
    // primitives génériques (ajouterMatiereClassification/
    // retirerMatiereClassification/getMatieresParRole ne sont pas spécifiques à
    // Jean Carles — elles opèrent sur n'importe quel exercice/rôle passé en
    // paramètre ; PHASE 7.4 leur a retiré le préfixe `jc` qui le laissait croire).
    // Aucune contrainte de volatilité sur le picker
    // (point de vigilance 4.2.2 — "la fonction prime sur la volatilité" : le Cœur
    // peut être fait de bases lourdes, cf. exemple Ambroxan+Cedarwood 4.2.8bis).

    // Ajoute une matière à une étape fixe CPF (même mécanique que jcEtapeAjouterMatiere) —
    // génère la grille de ratios 9:1→5:5 dès la 2e matière UNIQUEMENT pour le Cœur
    // (4.2.2 — "tests itératifs documentés" ; Base/Pont n'ont pas cette exigence,
    // l'utilisateur y ajoute ses propres essais via "+ Ajouter un test").
    cpfEtapeAjouterMatiere(exerciceId, etapeNum, matiereId, maxMatieres = Infinity) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.cpfGetEtape(exercice, etapeNum);
      if (!etape || etape.resultat_valide) return false;
      if (etape.matieres_impliquees.length >= maxMatieres) return false;
      const ok = this.etapeAjouterMatiere(exerciceId, etape.id, matiereId);
      if (ok && etapeNum === CPF_ETAPE_COEUR) {
        this.genererSeriesInitiales(exerciceId, etapeNum);
      }
      return ok;
    },

    cpfEtapeRetirerMatiere(exerciceId, etapeNum, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.cpfGetEtape(exercice, etapeNum);
      if (!etape) return false;
      return this.etapeRetirerMatiere(exerciceId, etape.id, matiereId);
    },

    // Plafonds par étape fixe — pas de "règle dure" documentée par le CDC au-delà
    // des Accessoires (4.2.3) : bornes raisonnables retenues par convention (même
    // esprit que jcMaxMatieresEtape, pilote picker + cpfEtapeAjouterMatiere).
    cpfMaxMatieresEtape(etapeNum) {
      switch (etapeNum) {
        case CPF_ETAPE_COEUR: return 6;
        case CPF_ETAPE_BASE: return 4;
        case CPF_ETAPE_PONT: return 3;
        default: return Infinity;
      }
    },

    // Réutilise resultat_valide/validerEtape déjà
    // générique (2.10), même mécanique que "Valider cette étape" ailleurs.

    // === 4.2.3 — Accords Accessoires (0 à 3, PLAFOND STRICT) ===

    cpfGetAccessoireById(exercice, accessoireId) {
      return (exercice.accords_accessoires || []).find((a) => a.id === accessoireId) || null;
    },

    // Plafond STRICT 0-3 (4.2.3/4.2.9) — retourne null sans effet au-delà de
    // CPF_MAX_ACCESSOIRES, pas juste un commentaire (même garde-fou que
    // kgsEtendreAccord/KGS_MAX_MATIERES en 4.1.6).
    cpfAjouterAccessoire(exerciceId, nom = '') {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return null;
      if (exercice.accords_accessoires.length >= CPF_MAX_ACCESSOIRES) return null;
      const accessoire = {
        id: genererId('acc'),
        nom: (nom || '').trim() || `Accessoire ${exercice.accords_accessoires.length + 1}`,
        matieres: [],
        ratio_interne: '',
        notes: '',
      };
      exercice.accords_accessoires.push(accessoire);
      exercice.date_derniere_modif = dateISOMaintenant();
      return accessoire.id;
    },

    cpfSupprimerAccessoire(exerciceId, accessoireId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      const idx = exercice.accords_accessoires.findIndex((a) => a.id === accessoireId);
      if (idx === -1) return false;
      exercice.accords_accessoires.splice(idx, 1);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    cpfRenommerAccessoire(exerciceId, accessoireId, nom) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const accessoire = exercice && this.cpfGetAccessoireById(exercice, accessoireId);
      if (!accessoire) return false;
      accessoire.nom = (nom || '').trim() || accessoire.nom;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    cpfAjouterMatiereAccessoire(exerciceId, accessoireId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const accessoire = exercice && this.cpfGetAccessoireById(exercice, accessoireId);
      if (!accessoire) return false;
      if (accessoire.matieres.includes(matiereId)) return false;
      accessoire.matieres.push(matiereId);
      // Trace aussi la matière dans le pool de classification (role 'accessoire')
      // pour cohérence d'affichage/suggestion — même principe qu'etapeAjouterMatiere.
      if (!exercice.matieres_roles.some((m) => m.matiere_id === matiereId)) {
        exercice.matieres_roles.push({ matiere_id: matiereId, role: 'accessoire' });
      }
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    cpfRetirerMatiereAccessoire(exerciceId, accessoireId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const accessoire = exercice && this.cpfGetAccessoireById(exercice, accessoireId);
      if (!accessoire) return false;
      accessoire.matieres = accessoire.matieres.filter((id) => id !== matiereId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    cpfDefinirRatioInterneAccessoire(exerciceId, accessoireId, ratio) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const accessoire = exercice && this.cpfGetAccessoireById(exercice, accessoireId);
      if (!accessoire) return false;
      accessoire.ratio_interne = ratio || '';
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    cpfDefinirNotesAccessoire(exerciceId, accessoireId, notes) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const accessoire = exercice && this.cpfGetAccessoireById(exercice, accessoireId);
      if (!accessoire) return false;
      accessoire.notes = notes || '';
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // === 4.2.4 — Accord de Base fixatif (etape_num=2, role 'base') ===
    // Suggestion cross-méthode déjà fonctionnelle nativement (2.6) : "base" existe
    // littéralement dans le vocabulaire de methode_classique ET construction_par_
    // fonctions (schéma des données) — une matière classifiée "Base" dans un exercice
    // Jean Carles est donc proposée ici sans aucun code supplémentaire (getSuggestionRole).

    // === 4.2.5 — Matières Pont/Harmonisantes (etape_num=3, role 'pont') ===
    // "Liste dédiée" : matières du catalogue dont le nom correspond à un des
    // repli sur la recherche libre
    // complète si le catalogue personnel ne contient aucune correspondance.
    cpfGetSuggestionsPont() {
      const suggestions = (this.data.matieres_premieres || []).filter((m) =>
        CPF_MATIERES_PONT_SUGGEREES.some((s) => nomContient(m.nom, s))
      );
      return suggestions.length > 0 ? suggestions : this.data.matieres_premieres || [];
    },

    // === 4.2.6 — Assemblage final et pondération globale (Cœur/Accessoires/Base/Pont) ===
    // Décision manuelle distincte des ratios internes à chaque bloc (series_tests[]/
    // ratio_interne ne renseignent que la composition INTERNE d'un bloc, pas son
    // poids relatif dans la formule finale) — champ additif ponderation_globale
    // (schéma des données), saisi librement par l'utilisateur en %.

    // NombreBorne(0-100) remplace le parseFloat/isNaN manuel : une
    // pondération hors bornes (ex. saisie "150" ou "-10") retombe désormais sur
    // null (non renseigné) plutôt que d'entrer telle quelle en base.
    cpfDefinirPonderation(exerciceId, bloc, valeur) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice || !['coeur', 'accessoires', 'base', 'pont'].includes(bloc)) return false;
      exercice.ponderation_globale[bloc] = nombreBorne(valeur, 0, 100, null);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    cpfGetPonderationTotal(exercice) {
      const p = exercice.ponderation_globale || {};
      return ['coeur', 'accessoires', 'base', 'pont'].reduce((s, k) => s + (parseFloat(p[k]) || 0), 0);
    },

    // Répartition effective normalisée à 100% — si l'utilisateur a saisi des valeurs
    // (même si leur somme n'est pas exactement 100), normalise proportionnellement ;
    // sinon (rien saisi) retombe sur une répartition égale entre les blocs
    // effectivement non vides (même philosophie de repli que l'algorithme générique
    // de conversion, schéma des données).
    cpfGetPonderationEffective(exercice) {
      const p = exercice.ponderation_globale || {};
      const vals = {
        coeur: parseFloat(p.coeur) || 0,
        accessoires: parseFloat(p.accessoires) || 0,
        base: parseFloat(p.base) || 0,
        pont: parseFloat(p.pont) || 0,
      };
      const sum = vals.coeur + vals.accessoires + vals.base + vals.pont;
      if (sum > 0) {
        return {
          coeur: (vals.coeur / sum) * 100,
          accessoires: (vals.accessoires / sum) * 100,
          base: (vals.base / sum) * 100,
          pont: (vals.pont / sum) * 100,
        };
      }
      const coeurEtape = this.cpfGetEtape(exercice, CPF_ETAPE_COEUR);
      const baseEtape = this.cpfGetEtape(exercice, CPF_ETAPE_BASE);
      const pontEtape = this.cpfGetEtape(exercice, CPF_ETAPE_PONT);
      const hasCoeur = !!coeurEtape && coeurEtape.matieres_impliquees.length > 0;
      const hasBase = !!baseEtape && baseEtape.matieres_impliquees.length > 0;
      const hasPont = !!pontEtape && pontEtape.matieres_impliquees.length > 0;
      const hasAccessoires = (exercice.accords_accessoires || []).some((a) => a.matieres.length > 0);
      const actifs = [hasCoeur, hasAccessoires, hasBase, hasPont].filter(Boolean).length;
      if (actifs === 0) return { coeur: 0, accessoires: 0, base: 0, pont: 0 };
      const part = 100 / actifs;
      return {
        coeur: hasCoeur ? part : 0,
        accessoires: hasAccessoires ? part : 0,
        base: hasBase ? part : 0,
        pont: hasPont ? part : 0,
      };
    },

    // GARDE-FOU SOUPLE, jamais un blocage (à la
    // différence des garde-fous durs de Carles 3.4/Gilbert Simplifié 4.1.3) : le
    // Cœur est censé définir la plus grande proportion, mais rien n'empêche de
    // convertir/valider si ce n'est pas le cas.
    cpfCoeurEstDominant(exercice) {
      const p = this.cpfGetPonderationEffective(exercice);
      const total = p.coeur + p.accessoires + p.base + p.pont;
      if (total <= 0) return true; // rien à comparer, pas d'avertissement prématuré
      return p.coeur >= p.accessoires && p.coeur >= p.base && p.coeur >= p.pont;
    },

    // === Conversion École → Studio dédiée (2.9, branchée depuis getIngredientsConversionEcole) ===
    // Combine les 3 blocs fixes (Cœur/Base/Pont) + les accessoires par la pondération
    // globale (4.2.6, normalisée) ; à l'intérieur de chaque bloc, poids relatif =
    // parts du "meilleur choix" si exploitable (même logique que getPartsEtape),
    // sinon répartition égale — même philosophie de repli que le reste de PHASE 2-4.

    cpfGetPoidsRelatifsEtape(etape) {
      const n = etape ? etape.matieres_impliquees.length : 0;
      if (n === 0) return [];
      const parts = this.getPartsEtape(etape);
      if (parts.length === n) {
        const total = parts.reduce((s, v) => s + v, 0);
        if (total > 0) {
          return etape.matieres_impliquees.map((id, idx) => ({ matiere_id: id, poidsRelatif: parts[idx] / total }));
        }
      }
      return etape.matieres_impliquees.map((id) => ({ matiere_id: id, poidsRelatif: 1 / n }));
    },

    cpfGetPoidsRelatifsAccessoire(accessoire) {
      const n = accessoire.matieres.length;
      if (n === 0) return [];
      const valeurs = (accessoire.ratio_interne || '').split(/[:/]/).map((v) => parseFloat(v.trim()));
      if (valeurs.length === n && valeurs.every((v) => !isNaN(v) && v >= 0) && valeurs.reduce((s, v) => s + v, 0) > 0) {
        const total = valeurs.reduce((s, v) => s + v, 0);
        return accessoire.matieres.map((id, idx) => ({ matiere_id: id, poidsRelatif: valeurs[idx] / total }));
      }
      return accessoire.matieres.map((id) => ({ matiere_id: id, poidsRelatif: 1 / n }));
    },

    cpfGetIngredientsConversion(exercice) {
      const ponderation = this.cpfGetPonderationEffective(exercice);
      const blocs = [];

      const coeurEtape = this.cpfGetEtape(exercice, CPF_ETAPE_COEUR);
      if (coeurEtape && coeurEtape.matieres_impliquees.length > 0) {
        blocs.push({ pct: ponderation.coeur, items: this.cpfGetPoidsRelatifsEtape(coeurEtape) });
      }
      const baseEtape = this.cpfGetEtape(exercice, CPF_ETAPE_BASE);
      if (baseEtape && baseEtape.matieres_impliquees.length > 0) {
        blocs.push({ pct: ponderation.base, items: this.cpfGetPoidsRelatifsEtape(baseEtape) });
      }
      const pontEtape = this.cpfGetEtape(exercice, CPF_ETAPE_PONT);
      if (pontEtape && pontEtape.matieres_impliquees.length > 0) {
        blocs.push({ pct: ponderation.pont, items: this.cpfGetPoidsRelatifsEtape(pontEtape) });
      }
      const accessoiresAvecMatieres = (exercice.accords_accessoires || []).filter((a) => a.matieres.length > 0);
      if (accessoiresAvecMatieres.length > 0) {
        const items = [];
        accessoiresAvecMatieres.forEach((acc) => {
          this.cpfGetPoidsRelatifsAccessoire(acc).forEach((p) => {
            items.push({ matiere_id: p.matiere_id, poidsRelatif: p.poidsRelatif / accessoiresAvecMatieres.length });
          });
        });
        blocs.push({ pct: ponderation.accessoires, items });
      }

      const result = [];
      blocs.forEach((bloc) => {
        bloc.items.forEach((it) => {
          result.push({ matiere_id: it.matiere_id, poids_g: (bloc.pct / 100) * 5 * it.poidsRelatif });
        });
      });
      return result;
    },

    // =========================================================================
    // Calice Becker (articulation_horizontale), formulaire dédié ===
    // =========================================================================

    // Une seule étape stockée (BEC_ETAPE_DOSAGE=1, "Dosage exploratoire") — même
    // principe que Gilbert Simplifié (5.1ter) : un seul accord progressif, pas de
    // blocs séparés. Sa composition (matieres_impliquees) n'est JAMAIS éditée
    // directement par l'utilisateur : elle est synchronisée depuis
    // matiere_signature_id/matieres_vecteurs (5.1/5.2) par becSyncEtapeDosage.
    becInitialiserEtape(exerciceId) {
      this.ajouterEtape(exerciceId, 'Dosage exploratoire');
    },

    becGetEtape(exercice) {
      return this.getEtapeParNum(exercice, BEC_ETAPE_DOSAGE);
    },

    // === 5.1 — Choix de la matière Signature ===

    // "Suggestion d'une liste filtrée de matières signature si ce tag existe" —
    // vérifié réellement dans data.json : aucun tag "signature" présent (0 matière).
    // Repli sur les exemples du CDC (substring insensible à la casse), même pattern
    // catalogue complet si aucune correspondance.
    becGetSuggestionsSignature() {
      const suggestions = (this.data.matieres_premieres || []).filter((m) =>
        BEC_MATIERES_SIGNATURE_SUGGEREES.some((s) => nomContient(m.nom, s))
      );
      return suggestions.length > 0 ? suggestions : this.data.matieres_premieres || [];
    },

    becDefinirSignature(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      if (exercice.matieres_vecteurs.includes(matiereId)) return false; // déjà Vecteur
      exercice.matiere_signature_id = matiereId;
      if (!exercice.matieres_roles.some((m) => m.matiere_id === matiereId)) {
        exercice.matieres_roles.push({ matiere_id: matiereId, role: null });
      }
      this.becSyncEtapeDosage(exerciceId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    becRetirerSignature(exerciceId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice || !exercice.matiere_signature_id) return false;
      exercice.matiere_signature_id = null;
      this.becSyncEtapeDosage(exerciceId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // === 5.2 — Choix des matières Vecteurs (PLAFOND STRICT Signature+Vecteurs 2-4) ===

    becGetTotalMatieres(exercice) {
      return (exercice.matiere_signature_id ? 1 : 0) + exercice.matieres_vecteurs.length;
    },

    // Garde-fou dur (5.2/5.10) — retourne false sans effet au-delà de
    // BEC_MAX_VECTEURS (3) ou si le total Signature+Vecteurs atteindrait plus de
    // BEC_MAX_MATIERES (4), pas seulement documenté (même principe que
    // KGS_MAX_MATIERES en 4.1.6 / CPF_MAX_ACCESSOIRES en 4.2.3). Nécessite la
    // Signature d'abord (5.1 précède 5.2 dans le flux).
    becAjouterVecteur(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice || !exercice.matiere_signature_id) return false;
      if (matiereId === exercice.matiere_signature_id) return false;
      if (exercice.matieres_vecteurs.includes(matiereId)) return false;
      if (exercice.matieres_vecteurs.length >= BEC_MAX_VECTEURS) return false;
      if (this.becGetTotalMatieres(exercice) + 1 > BEC_MAX_MATIERES) return false;
      exercice.matieres_vecteurs.push(matiereId);
      if (!exercice.matieres_roles.some((m) => m.matiere_id === matiereId)) {
        exercice.matieres_roles.push({ matiere_id: matiereId, role: null });
      }
      this.becSyncEtapeDosage(exerciceId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    becRetirerVecteur(exerciceId, matiereId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      exercice.matieres_vecteurs = exercice.matieres_vecteurs.filter((id) => id !== matiereId);
      this.becSyncEtapeDosage(exerciceId);
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    // Synchronise la composition de l'étape unique de dosage sur [Signature,
    // ...Vecteurs] — "nombre de matières fixé aux étapes 1-2" (5.4) : la
    // composition n'est jamais modifiée par un picker propre à l'étape 4, elle
    // suit exclusivement 5.1/5.2. Amorce un premier test à PARTS ÉGALES (5.4 —
    // "ratio de départ libre, parts égales suggérées") dès que la composition
    // atteint 2 matières et qu'aucun test n'existe encore (même principe
    // d'amorçage que kgsDefinirPaireDepart en 4.1.5, mais Becker ne contraint pas
    // la Force comme Gilbert Simplifié — dosage réellement "libre").
    becSyncEtapeDosage(exerciceId) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      const etape = exercice && this.becGetEtape(exercice);
      if (!etape) return false;
      const composition = [exercice.matiere_signature_id, ...exercice.matieres_vecteurs].filter(Boolean);
      etape.matieres_impliquees = composition;
      if (composition.length < 2) return true;
      // Dernier segment par différence (100 − somme des précédents) au
      // lieu de répéter Math.round(100/n) pour tous les segments : Math.round(100/3)
      // répété 3x donnait "33:33:33", qui somme à 99 (pas 100). Le dernier segment
      // absorbe désormais l'arrondi : "33:33:34", qui somme exactement à 100.
      const part = Math.round(100 / composition.length);
      const parts = composition.map(() => part);
      parts[parts.length - 1] = 100 - part * (composition.length - 1);
      const ratioEgal = parts.join(':');
      if (etape.series_tests.length === 0) {
        this.ajouterSerieTest(exerciceId, etape.id, ratioEgal, '');
      } else if (etape.series_tests.length === 1) {
        // La composition peut encore changer entre 2 et 4 matières APRÈS le
        // premier amorçage (Vecteur ajouté/retiré après la Signature) — tant que
        // l'unique test est encore la suggestion vierge (jamais touchée par
        // l'utilisateur : pas de verdict, pas marqué meilleur choix), on la
        // recale sur le nombre de valeurs attendu plutôt que de laisser un ratio
        // au mauvais nombre de parts (ex: "50:50" pour 3 matières après ajout
        // d'un 3e Vecteur). Dès que l'utilisateur a touché ce test, on ne le
        // modifie plus jamais silencieusement.
        const seul = etape.series_tests[0];
        const estEncoreVierge = !seul.verdict && !seul.est_meilleur_choix;
        const nbValeursActuelles = (seul.ratio_teste || '').split(/[:/]/).length;
        if (estEncoreVierge && nbValeursActuelles !== composition.length) {
          seul.ratio_teste = ratioEgal;
        }
      }
      return true;
    },

    // === 5.3 — Test d'impact relatif (Force uniquement, FACULTATIF) ===
    // Réutilise le champ générique matieres_impact[] (posé PHASE 4.1, additif à
    // toutes les méthodes) et getSuggestionImpact TEL QUEL — cette fonction scanne
    // déjà tous les exercices methode_simplifiee quelle que soit la méthode de
    // l'exercice appelant (elle ne filtre jamais sur exercice.methode courant),
    // donc la réutilisation cross-méthode Gilbert 2A → Becker fonctionne nativement
    // sans aucune modification de school.js (Tenue de kgs ignorée ici, seule la
    // Force est pertinente pour ce test Becker — 5.3 ne mentionne pas la Tenue).

    becGetImpact(exercice, matiereId) {
      return (exercice.matieres_impact || []).find((m) => m.matiere_id === matiereId) || null;
    },

    becDefinirForce(exerciceId, matiereId, force) {
      const exercice = this.getExerciceEcoleById(exerciceId);
      if (!exercice) return false;
      let impact = this.becGetImpact(exercice, matiereId);
      if (!impact) {
        impact = { matiere_id: matiereId, force: null, tenue: null };
        exercice.matieres_impact.push(impact);
      }
      impact.force = force || null;
      exercice.date_derniere_modif = dateISOMaintenant();
      return true;
    },

    becAppliquerSuggestionImpact(exerciceId, matiereId) {
      const suggestion = this.getSuggestionImpact(exerciceId, matiereId);
      if (!suggestion || !suggestion.force) return false;
      return this.becDefinirForce(exerciceId, matiereId, suggestion.force);
    },

    // === 5.5 — Vérification de la tenue de linéarité ===
    // Remplace la pyramide top/mid/base (absente de cette méthode) — deux champs
    // qualitatifs distincts (+30min / +2h), additifs à Exercise (schéma des données).

    becDefinirLinearite30min(exerciceId, valeur) {
      return this.mettreAJourExercice(exerciceId, { linearite_30min: valeur || null });
    },

    becDefinirLinearite2h(exerciceId, valeur) {
      return this.mettreAJourExercice(exerciceId, { linearite_2h: valeur || null });
    },

    getLabelLinearite(v) {
      return v ? (BEC_LABELS_LINEARITE[v] || v) : '';
    },

    // === 5.6 — Validation finale ===
    // Réutilise le bloc "Conclusion" partagé (même choix qu'en 3.7/4.1.7/4.2.7).
    // Ratio final = series_test marqué "meilleur choix" de l'étape unique (déjà
    // générique). "Matière Signature identifiée dans les métadonnées" (5.6) :
    // propagée à origine_ecole.matiere_signature_id à la conversion
    // (confirmerConversionEcole, schéma des données).

    // === 5.7 — CRUD rôles personnalisés ===
    // ajouterCustomRole/renommerCustomRole/supprimerCustomRole/creerEtAssignerRole/
    // branchés sur ce
    // formulaire dédié (index.html, sélection de rôle + "Autre..." pour chaque
    // matière Signature/Vecteur, reprenant le pattern déjà posé dans l'ancien
    // espace de travail générique). Écart comblé ici : le rename/delete de rôle
    // personnalisé (renommerCustomRole/supprimerCustomRole) n'avait ENCORE AUCUNE
    // UI dans l'application (vérifié : aucune référence dans index.html avant cette
    // phase) — un panneau de gestion compact est ajouté dans ce formulaire dédié.

    // Rôles personnalisés non-officiels — alimente le panneau de gestion CRUD
    // (rename/delete) du formulaire dédié.
    getCustomRolesPersonnalises() {
      return this.getCustomRoles().filter((r) => !r.est_officiel);
    },

    // === 5.8 — Radar dynamique (PÉRIMÈTRE STRICT BECKER, D5) ===
    // N axes = rôles CustomRole DISTINCTS réellement présents parmi les matières
    // Signature+Vecteurs de CET exercice (pas une liste fixe de 5) — valeur par axe
    // = poids relatif cumulé des matières portant ce rôle, dérivé du "meilleur
    // choix" de l'étape de dosage (ou équirépartition si non exploitable — même
    // logique que getPartsEtape/cpfGetPoidsRelatifsEtape, réutilisée ici sous un
    // nom dédié becGetPoidsRelatifsAccord pour rester dans le vocabulaire Becker).
    // AUCUNE de ces fonctions n'est appelée depuis les 3 autres méthodes (vérifié :
    // préfixe bec* exclusif à ce bloc, jamais référencé dans les sections jc*/kgs*/cpf*
    // ni dans le template générique 2.10 de index.html).

    becGetPoidsRelatifsAccord(exercice) {
      const etape = this.becGetEtape(exercice);
      const n = etape ? etape.matieres_impliquees.length : 0;
      if (n === 0) return [];
      const parts = this.getPartsEtape(etape);
      if (parts.length === n) {
        const total = parts.reduce((s, v) => s + v, 0);
        if (total > 0) {
          return etape.matieres_impliquees.map((id, idx) => ({ matiere_id: id, poidsRelatif: parts[idx] / total }));
        }
      }
      return etape.matieres_impliquees.map((id) => ({ matiere_id: id, poidsRelatif: 1 / n }));
    },

    // Regroupe le poids relatif de
    // toutes les matières partageant le même CustomRole. [] si aucune matière n'est
    // encore taguée (radar affiché en état vide dans l'UI dans ce cas).
    becGetRolesPresents(exercice) {
      const poids = this.becGetPoidsRelatifsAccord(exercice);
      const parRole = {};
      poids.forEach(({ matiere_id, poidsRelatif }) => {
        const role = this.getRoleMatiere(exercice, matiere_id);
        if (!role) return;
        parRole[role] = (parRole[role] || 0) + poidsRelatif;
      });
      return Object.entries(parRole).map(([roleId, poidsRelatif]) => ({
        roleId,
        label: this.getLabelRole('articulation_horizontale', roleId),
        poidsRelatif,
      }));
    },

    // Géométrie du polygone radar (SVG simple, aucune librairie — DESIGN.md 8.8) :
    // N axes espacés régulièrement (360°/N, départ en haut à -90°), longueur
    // d'axe = rayonMax, position du sommet du polygone sur chaque axe proportionnelle
    // au poids relatif du rôle NORMALISÉ PAR LE MAX des rôles présents (pas par leur
    // somme) — le rôle dominant de l'exercice atteint toujours le bord du radar,
    // lisibilité visuelle plutôt qu'un pourcentage strict cumulé à 100%.
    becGetRadarPoints(exercice, cx, cy, rayonMax) {
      const roles = this.becGetRolesPresents(exercice);
      const n = roles.length;
      if (n === 0) return { axes: [], polygone: '' };
      const maxPoids = Math.max(...roles.map((r) => r.poidsRelatif), 0.0001);
      const axes = roles.map((r, i) => {
        const angle = -Math.PI / 2 + i * ((2 * Math.PI) / n);
        const rayonValeur = rayonMax * (r.poidsRelatif / maxPoids);
        return {
          label: r.label,
          pct: Math.round(r.poidsRelatif * 100),
          axeX: cx + rayonMax * Math.cos(angle),
          axeY: cy + rayonMax * Math.sin(angle),
          labelX: cx + (rayonMax + 22) * Math.cos(angle),
          labelY: cy + (rayonMax + 22) * Math.sin(angle),
          pointX: cx + rayonValeur * Math.cos(angle),
          pointY: cy + rayonValeur * Math.sin(angle),
        };
      });
      const polygone = axes.map((a) => `${a.pointX.toFixed(1)},${a.pointY.toFixed(1)}`).join(' ');
      return { axes, polygone };
    },

    // Rendu SVG du radar sous forme de MARKUP STRING (injecté via x-html sur un
    // <g> parent) plutôt qu'un <template x-for> imbriqué dans <svg> via Alpine :
    // constaté en test réel que <template x-for> généré à l'intérieur d'un <svg>
    // (avec un <template x-if> englobant en plus) produit des éléments <line>/
    // <text> avec bindings :x/:y non résolus (namespace SVG mal détecté par
    // Alpine lors du clonage imbriqué) alors que le même becGetRadarPoints()
    // fonctionne correctement pour un <polygon> non imbriqué dans x-for. x-html
    // sur un <g> (déjà en NS SVG) parse son contenu via innerHTML, qui hérite
    // correctement du namespace du parent — contournement fiable, sans librairie.
    becRenderRadarSVGInner(exercice) {
      const { axes, polygone } = this.becGetRadarPoints(exercice, 130, 130, 85);
      if (axes.length === 0) return '';
      // `esc()` déplacée vers utils.js (partagée avec renderInfoMatiere()
      // ci-dessous), plus une const locale.
      const axesMarkup = axes.map((a) => `
        <line x1="130" y1="130" x2="${a.axeX.toFixed(1)}" y2="${a.axeY.toFixed(1)}" stroke="rgba(245,234,224,0.2)" stroke-width="1"></line>
        <text x="${a.labelX.toFixed(1)}" y="${a.labelY.toFixed(1)}" text-anchor="middle" font-size="10" fill="#F5EAE0">${esc(a.label)}</text>
        <text x="${a.labelX.toFixed(1)}" y="${(a.labelY + 12).toFixed(1)}" text-anchor="middle" font-size="9" fill="rgba(245,234,224,0.5)">${a.pct}%</text>
      `).join('');
      return `${axesMarkup}<polygon points="${polygone}" fill="rgba(186,35,40,0.35)" stroke="#BA2328" stroke-width="2"></polygon>`;
    },
  };
}

