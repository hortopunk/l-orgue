// utils.js — Fonctions utilitaires pures (UUID, dates, matching flou, téléchargement fichier)
// Aucune dépendance externe. Chargé avant app.js.

// Extraite de becRenderRadarSVGInner() (school.js, seule utilisatrice
// jusqu'ici, const locale) : primitive PARTAGÉE dès qu'un 2e consommateur apparaît
// (renderInfoMatiere(), même fichier) — même principe que les autres primitives de ce
// fichier (0 dépendance, utilisable par toute injection x-html du projet).
// Guillemets échappés aussi : les deux usages actuels injectent du
// CONTENU de balise, mais la même primitive employée un jour dans une valeur d'attribut
// (title="…") aurait laissé un « " » fermer l'attribut.
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Envoi de fermeture d'onglet et révision. sendBeacon (beforeunload)
// écrit le fichier sans que sa réponse — la nouvelle révision — soit jamais lue. Si
// l'utilisateur choisit « Rester sur la page », l'onglet garde l'ancienne révision et sa
// sauvegarde suivante est refusée en 409, « modifié ailleurs », alors que la modification
// vient de lui. Les deux fonctions ci-dessous permettent de reconnaître ce cas :
//  - empreinteSHA1(corps) : la révision que le launcher attribuera à ce corps s'il
//    l'écrit (SHA-1 des octets UTF-8, comme revisionDe() dans launcher.js) ;
//  - revisionSurDisque(url) : la révision du fichier tel qu'il est sur le disque.
// Sur un 409, si les deux coïncident, le fichier du disque EST l'envoi de fermeture de
// cet onglet : la révision est adoptée et l'écriture rejouée. Sinon, vrai conflit.
// Les deux rendent null en cas d'échec (jamais d'exception) : on retombe alors sur le
// comportement d'avant, le conflit affiché.
async function empreinteSHA1(texte) {
  try {
    const octets = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(texte));
    return Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, '0')).join('');
  } catch (err) {
    return null;
  }
}

async function revisionSurDisque(url) {
  try {
    const reponse = await fetch(url);
    return reponse.ok ? reponse.headers.get('X-Revision') : null;
  } catch (err) {
    return null;
  }
}

// Lecture de localStorage qui ne lève jamais : null si la clé est absente OU si le
// stockage est bloqué (Firefox lève SecurityError à l'accès quand les données de site
// sont refusées). Les écritures étaient déjà protégées, pas ces lectures.
function lireStockageLocal(cle) {
  try {
    return localStorage.getItem(cle);
  } catch (err) {
    return null;
  }
}

// Remplace 6 générateurs quasi-identiques de school.js
// (genererIdExercice/Etape/SerieTest/Note/Role/Accessoire) : mesuré, seule leur
// LONGUEUR de suffixe aléatoire divergeait (6 caractères pour Exercice/Role, 4 pour
// les 4 autres) — écart non intentionnel (pas documenté, aucune raison fonctionnelle
// trouvée), pas une variation à préserver. Uniformisé sur 6 caractères (le plus sûr
// des deux, écart de collision négligeable dans les deux cas pour un usage
// mono-utilisateur). Préfixes conservés tels quels (valeur de débogage réelle :
// distinguer un id d'étape d'un id de rôle à la lecture d'un `data.json`).
function genererId(prefixe) {
  return `${prefixe}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Génère un UUID v4.
 * @returns {string}
 */
function genererUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback (navigateurs sans crypto.randomUUID)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Primitive unique de validation numérique. La validation vivait
 * jusqu'ici dans des attributs HTML (min/max/type="number") jamais consultés
 * par Alpine côté JS (x-model ne repasse pas par le contrôle du navigateur) :
 * une valeur hors bornes, vide ou non numérique passait telle quelle en base.
 * Ne clampe PAS (une valeur hors bornes n'est pas "la borne la plus proche",
 * c'est une saisie invalide) : retourne `defaut` dans ce cas, jamais NaN.
 * @param {*} valeur
 * @param {number} [min]
 * @param {number} [max]
 * @param {number|null} [defaut]
 * @returns {number|null}
 */
function nombreBorne(valeur, min, max, defaut = null) {
  const n = typeof valeur === 'number' ? valeur : parseFloat(valeur);
  if (!Number.isFinite(n)) return defaut;
  if (min !== undefined && min !== null && n < min) return defaut;
  if (max !== undefined && max !== null && n > max) return defaut;
  return n;
}

/**
 * Retourne la date/heure courante au format ISO 8601.
 * @returns {string}
 */
function dateISOMaintenant() {
  return new Date().toISOString();
}

/**
 * Formate une date/heure ISO pour affichage compact (fr-FR).
 * @param {string} isoString
 * @returns {string}
 */
function formaterDateHeure(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  return new Intl.DateTimeFormat('fr-FR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit'
  }).format(d);
}

/**
 * Formate une date/heure ISO pour l'Arborescence de versions (DD/MM/YYYY - HH:MM).
 * Distincte de formaterDateHeure() (fr-FR "DD/MM/YYYY HH:MM", sans tiret,
 * utilisée par l'autosave/l'historique) — séparateur demandé par l'auteur
 * spécifique à ce bloc, ne pas fusionner avec formaterDateHeure().
 * @param {string} isoString
 * @returns {string}
 */
function formaterDateVersion(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const jour = String(d.getDate()).padStart(2, '0');
  const mois = String(d.getMonth() + 1).padStart(2, '0');
  const annee = d.getFullYear();
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${jour}/${mois}/${annee} - ${h}:${min}`;
}

/**
 * Génère un horodatage pour nom de fichier d'archive (YYYY-MM-DD_HHhMM).
 * @returns {string}
 */
function horodatageArchive() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}_${h}h${min}`;
}

/**
 * Normalise une chaîne pour comparaison floue (minuscules, sans accents, trim).
 * @param {string} texte
 * @returns {string}
 */
/**
 * Nombre affiché au format français (virgule décimale, espace
 * fine pour les milliers, zéros inutiles retirés : 184 et non « 184.000 »).
 * AFFICHAGE SEUL : ne jamais réinjecter le résultat dans un champ de saisie ou un
 * calcul (parseFloat("1,8") rend 1).
 * @param {number} valeur
 * @param {number} [maxDecimales=3]
 * @returns {string}
 */
function formaterNombre(valeur, maxDecimales = 3) {
  if (valeur === null || valeur === undefined || valeur === '' || !isFinite(Number(valeur))) return '—';
  return Number(valeur).toLocaleString('fr-FR', { maximumFractionDigits: maxDecimales });
}

function normaliserTexte(texte) {
  if (!texte) return '';
  return texte
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

// UNE définition de « même nom ». Avant : la création
// comparait par normaliserTexte() (qui garde ™), les propositions de fusion par une clé à
// elles (`_cleNomFusion`, app.js), les recherches de l'École par toLowerCase() (accents
// gardés). « Iso E Super » se créait sans avertissement à côté de « Iso E Super™ », puis
// la paire sortait dans les propositions de fusion.
// Clé d'un nom : sans casse ni accents, sans ®™©, sans parenthèses, ponctuation et espaces
// ramenés à un espace. '' si le nom est vide.
function cleNom(nom) {
  return normaliserTexte(String(nom || '').replace(/[®™©]/g, '').replace(/\([^)]*\)/g, ''))
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// Deux noms désignent-ils la même chose « aux symboles près » ? Deux noms vides : non.
// Utilisée par l'avertissement de doublon à la création et par les propositions de fusion.
function memeNom(a, b) {
  const cle = cleNom(a);
  return cle !== '' && cle === cleNom(b);
}

// Recherche d'une matière par un fragment de son nom, sans casse ni accents (champs de
// recherche de l'École). Un fragment vide trouve tout.
function nomContient(nom, fragment) {
  return normaliserTexte(nom).includes(normaliserTexte(fragment));
}

// Autres noms connus d'une matière (fiche du
// stock ou référence) : `alias` ∪ `noms_commerciaux`, sans doublon (clé normaliserTexte,
// première graphie gardée, `alias` d'abord). Les deux champs sont lus jusqu'au lot 8, qui
// retire `noms_commerciaux`. Point de lecture unique : tout lecteur des autres noms passe ici.
function aliasDeMatiere(matiere) {
  if (!matiere) return [];
  const vus = new Set();
  const noms = [];
  [
    ...(Array.isArray(matiere.alias) ? matiere.alias : []),
    ...(Array.isArray(matiere.noms_commerciaux) ? matiere.noms_commerciaux : []),
  ].forEach((n) => {
    const cle = normaliserTexte(n);
    if (!cle || vus.has(cle)) return;
    vus.add(cle);
    noms.push(n);
  });
  return noms;
}

/**
 * Calcule la distance de Levenshtein (nombre minimal d'insertions/suppressions/
 * substitutions pour passer de a à b).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function distanceLevenshtein(a, b) {
  a = a || '';
  b = b || '';
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let ligneProc = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const ligneAct = [i];
    for (let j = 1; j <= n; j++) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      ligneAct[j] = Math.min(
        ligneProc[j] + 1,        // suppression
        ligneAct[j - 1] + 1,     // insertion
        ligneProc[j - 1] + cout  // substitution
      );
    }
    ligneProc = ligneAct;
  }
  return ligneProc[n];
}

/**
 * Retire un 's' ou 'es' final (singularisation simple, sans dictionnaire).
 * @param {string} mot
 * @returns {string}
 */
// DETTE D-6 OUVERTE, REPORTÉE V7 —
// `length > 2` casse les mots de 3 lettres finissant par "s" (ex. "cis"→"ci"),
// cause racine transverse des ex æquo à 0.85 du moteur de matching. Fonction
// partagée par les 4 profils de scoring (DOUBLON_CATALOGUE/NOM_LIBRE_INTERNE/
// NOM_LIBRE_EXTERNE/RECHERCHE_VOCABULAIRE) — la corriger ici exige la même
// validation exhaustive qu'une refonte complète du moteur, pour un gain
// aujourd'hui marginal. Contournement en place : `_departagerExterne()`
// (app.js, Levenshtein à score égal). Ne pas corriger isolément — la vraie
// solution est l'extraction du moteur en module pur (architecture B.0/B.1,
// `docs/rapports/CONCEPTION_SOLUTIONS_V6.md`), prévue pour V7.
function singulariserMot(mot) {
  if (!mot) return mot;
  if (mot.length > 3 && mot.endsWith('es')) return mot.slice(0, -2);
  if (mot.length > 2 && mot.endsWith('s')) return mot.slice(0, -1);
  return mot;
}

/**
 * Découpe un texte en tokens (racines de mots) : normalise les accents,
 * sépare sur tout caractère non alphanumérique, puis singularise chaque token.
 * @param {string} texte
 * @returns {string[]}
 */
function tokenizerMots(texte) {
  const normalise = normaliserTexte(texte);
  return normalise
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singulariserMot);
}

// Tolérance de matching flou : un token trouvé est considéré "match" si sa
// distance de Levenshtein au meilleur token candidat est ≤ 2.
const TOLERANCE_FUZZY_MATCH = 2;

// La distance absolue seule déclarait « trouvé »
// n'importe quel mot court : « foo » contre un token de 3 lettres (distance 1-2)
// donnait « Trouvée » à 50 %. Il faut AUSSI une similarité relative à la longueur
// du mot : 75 % laisse passer une faute sur 4+ lettres (linalol / linalool = 88 %),
// pas un mot de 3 lettres à moitié différent. Seul consommateur : l'outil
// Compatibilité (trouverMatiereParNomFlou) ; le moteur d'alias ne l'utilise pas.
const SIMILARITE_MIN_FUZZY_MATCH = 75;

/**
 * Compare deux chaînes libres token par token (accents normalisés, pluriels
 * simplifiés) et retourne la meilleure similarité trouvée entre un token de
 * chacune.
 * @param {string} nomSaisi
 * @param {string} nomCible
 * @returns {{ distance: number, matchPct: number }}
 */
function fuzzyMatch(nomSaisi, nomCible) {
  const tokensSaisi = tokenizerMots(nomSaisi);
  const tokensCible = tokenizerMots(nomCible);

  if (tokensSaisi.length === 0 || tokensCible.length === 0) {
    return { distance: Infinity, matchPct: 0 };
  }

  let meilleureDistance = Infinity;
  let meilleureLongueur = 1;

  tokensSaisi.forEach((ts) => {
    tokensCible.forEach((tc) => {
      const d = distanceLevenshtein(ts, tc);
      if (d < meilleureDistance) {
        meilleureDistance = d;
        meilleureLongueur = Math.max(ts.length, tc.length);
      }
    });
  });

  const matchPct = meilleureDistance === Infinity
    ? 0
    : Math.max(0, Math.round((1 - meilleureDistance / meilleureLongueur) * 100));

  return { distance: meilleureDistance, matchPct };
}

/**
 * Recherche la matière première correspondant le mieux à un nom saisi (accents,
 * pluriels, variantes), via matching flou token par token (fuzzyMatch).
 * @param {string} nomSaisi
 * @param {Array<object>} matieresPremieres
 * @returns {{ matiere: object|null, distance: number, matchPct: number, trouvee: boolean }}
 */
function trouverMatiereParNomFlou(nomSaisi, matieresPremieres) {
  let meilleur = { matiere: null, distance: Infinity, matchPct: 0 };

  (matieresPremieres || []).forEach((matiere) => {
    const { distance, matchPct } = fuzzyMatch(nomSaisi, matiere.nom);
    if (distance < meilleur.distance || (distance === meilleur.distance && matchPct > meilleur.matchPct)) {
      meilleur = { matiere, distance, matchPct };
    }
  });

  return {
    matiere: meilleur.matiere,
    distance: meilleur.distance,
    matchPct: meilleur.matchPct,
    trouvee: meilleur.distance <= TOLERANCE_FUZZY_MATCH
      && meilleur.matchPct >= SIMILARITE_MIN_FUZZY_MATCH,
  };
}

/**
 * Parse une ligne au format "Nom : quantité".
 * @param {string} ligne
 * @returns {{ nom: string, quantite: string }|null}
 */
function parserLigneFormule(ligne) {
  if (!ligne) return null;
  const idx = ligne.indexOf(':');
  if (idx === -1) return null;
  const nom = ligne.slice(0, idx).trim();
  const quantite = ligne.slice(idx + 1).trim();
  if (!nom) return null;
  return { nom, quantite };
}

/**
 * Déclenche le téléchargement d'un objet JSON sous forme de fichier.
 * @param {object} donnees
 * @param {string} nomFichier
 */
function telechargerJSON(donnees, nomFichier) {
  const jsonString = JSON.stringify(donnees, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomFichier || 'data.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
