# DESIGN.md — L'Orgue

Version 2.0.0 de L'Orgue.
Code de référence : `src/css/design-tokens.css`, `src/css/components.css`, `src/css/style.css`, `tailwind.config` (dans `src/index.html`).
Cible : desktop, fenêtre redimensionnable de 320 px à plus de 1440 px de large (référence à 1440 px, paliers §4.8), thème sombre uniquement, dans l'application de bureau (Electron).

**Règle d'usage** : toute valeur visuelle (couleur, taille, interligne, espacement, arrondi, durée) figure dans ce document. Une valeur nouvelle s'ajoute ici avant d'entrer dans le code. Un écart entre ce document et le code est corrigé dans le code ou listé au §11.
**Numérotation** : les numéros de section sont cités dans les commentaires du code (`DESIGN.md §x`). Ne pas renuméroter.

---

## 1. Palette

### 1.1 Jetons
| Jeton | Valeur | Usage |
|---|---|---|
| `--color-bg-void` | `#140B1C` | mauve le plus profond |
| `--color-bg-primary` | `#1F1329` | fond plat : panneaux, champs, liste ouverte d'un `<select>` |
| `--gradient-card-mauve` | `linear-gradient(155deg, #2A1826 0%, #1F1329 45%, #170D20 100%)` | cartes, modales |
| `--color-text-primary` | `#F5EAE0` | ivoire : texte, accents, bordures |
| `--color-border-default` | `#6B5B7B` | gris-mauve (Tailwind `gris-mauve`) |
| `--color-error` / Tailwind `error` | `#BA2328` | fonds d'erreur (badges, validations, suppression) |
| Tailwind `error-clair` | `#F08A8A` | **texte** d'erreur (contraste ≈ 6:1) |
| `--color-success` | `#4CAF50` | succès, version de travail |
| `--color-focus` | `#FFD54F` | focus, avertissement |
| fond de `<html>` | `#170D20` | sous la page (rebond de défilement) |

### 1.2 Accent contextuel
| Contexte | Accent |
|---|---|
| Matière | couleur de sa famille (§2) |
| Formule, accord | mélange HSL pondéré des familles (§1.3) |
| Navigation, structure | neutre (mauve, ivoire) |
| Méthode École | couleur de la méthode (§8.1) |

### 1.3 Mélange HSL
`calculerBlendHSL` (app.js) : moyenne circulaire de la teinte (`atan2` des cosinus et sinus pondérés par le poids), moyenne pondérée de S et L. Jamais de moyenne RGB.

---

## 2. Familles olfactives — 17 couleurs
| Famille | Hex | Famille | Hex |
|---|---|---|---|
| Animal | `#61412B` | Hespéridé | `#FFD700` |
| Musqué | `#82766C` | Aldéhydé | `#C0C0C0` |
| Cuiré Pyrogené | `#5A3B30` | Fruité | `#BA2328` |
| Sous Bois | `#556B2F` | Beurré Butyrique | `#F4A460` |
| Boisé | `#6B5238` | Soufré | `#5A6616` |
| Épicé | `#D2691E` | Marin | `#4169E1` |
| Ambré Balsamique | `#DAA520` | Solvants | `#696969` |
| Floral | `#FFB6C1` | Aromatique | `#3482CB` |
| Vert | `#8CAF17` | | |

- Source unique : cette table, appliquée par `getCouleurFamille(famille_olfactive)` (app.js, table `SCENTREE_COULEURS`). Aucune couleur stockée dans les données.
- Contraste du texte ivoire < 4,5:1 sur plusieurs familles : **assumé** (fidélité de couleur prioritaire).
- Usages : fond des chips famille (§5.3), trait d'accent des cartes matière (§5.2), pastille de famille (8 px).
- Un usage d'erreur emploie `--color-error`, jamais Fruité, même à valeur égale.

## 2bis. Règles d'application des couleurs
| Élément | Valeur |
|---|---|
| Fond de page | gradient d'ambiance (§6) |
| Fond de carte, de modale | `--gradient-card-mauve` |
| Fond de panneau, de champ | `#1F1329` plat |
| `<select>` fermé | transparent |
| Texte | ivoire `#F5EAE0`, jamais `#FFFFFF` ; opacités pour la hiérarchie secondaire |
| Bordure de carte | `rgba(245,234,224,0.1)` |
| Bordure de bloc secondaire, de groupe de chips | `rgba(245,234,224,0.18)` |
| Bordure de champ, de piste de Switch | `rgba(245,234,224,0.15)` |
| Placeholder | `rgba(245,234,224,0.35)` |
| Hex en dur | interdit hors §1, §2, §5, §6, §8 ; contrôle : `grep -rE "#[0-9A-Fa-f]{6}" src/ --exclude-dir=vendor` |

---

## 3. Typographie

### 3.1 Polices
Vendorisées : `src/fonts/fonts.css` (latin + latin-ext, graisses 400 et 600).

### 3.2 Piles
```css
--font-display: 'EB Garamond', Georgia, serif;     /* H0–H4 */
--font-body: 'Libre Baskerville', Georgia, serif;  /* t1–t3 */
```

### 3.2bis Variantes
Chaque niveau (H0–H4, t1–t3) existe en 4 variantes. La taille ne change jamais entre variantes.

| Variante | Graisse | Style |
|---|---|---|
| standard | 400 | normal |
| `_bold` | 600 | normal |
| `_italic` | 400 | italic |
| `_bold_italic` | 600 | italic |

- Graisse 700 interdite. `<strong>` et `<b>` rendent 600 (`body strong, body b`).
- Porteurs actuels : tableaux §3.3 et §3.4. Toute autre combinaison est disponible.

### 3.3 Titres — H0 à H4
Police display. Taille et interligne fixes, en `rem` (px à 16 px de base).

| Niveau | Taille | Interligne | Usage (variante) | Sélecteur |
|---|---|---|---|---|
| H0 | `9rem` (144) | `10.375rem` (166) | titre de l'accueil (standard) | `.h1-accueil` |
| H1 | `2.625rem` (42) | `3.125rem` (50) | titre de page (standard) | `body h2` |
| H2 | `1.375rem` (22) | `1.75rem` (28) | nom d'élément : carte, fiche, méthode, exercice (`_bold`) ; logo du bandeau (standard) | `.c-card-nom`, `.c-titre-element`, `.h2` |
| H3 | `1.25rem` (20) | `1.625rem` (26) | titre de bloc (`_bold`) | `body h3`, `.h3` |
| H4 | `1.125rem` (18) | `1.5rem` (24) | titre de section de fiche, nom de matière d'un exercice (`_bold`) ; nom de matière et « Total » du tableau de composition (standard, §5.10) ; accroche de l'accueil (`_italic`) | `body h4`, `.h4` |

- Paliers (§4.8) : H0 = `6rem`/`7rem` (96/112) à Moitié, `4.5rem`/`5.25rem` (72/84) à Étroit, `3.5rem`/`4rem` (56/64) à Minimal ; H1 = `2rem`/`2.5rem` (32/40) à Minimal. Les autres niveaux ne changent à aucun palier.
- Les sélecteurs d'élément s'écrivent `body hN` (spécificité 0,0,2) : le preflight Tailwind, injecté après style.css, écrase `hN` seul.
- Correspondance balise → niveau : `<h2>` = H1, `<h3>` = H3, `<h4>` = H4 ; H2 passe toujours par une classe.

### 3.4 Texte courant — t1 à t3
Police body.

| Niveau | Taille | Interligne | Usage (variante) | Sélecteur |
|---|---|---|---|---|
| t1 | `0.875rem` (14) | `1.5rem` (24) | données, valeurs, notes, **texte saisi**, `<code>` en monospace (standard) ; intitulé en tête de phrase `<strong>` (`_bold`) | `.t1`, `.c-input`, `body input/textarea/select`, `body code` |
| t2 | `0.75rem` (12) | `1.25rem` (20) | labels, données secondaires, nav (standard) ; chips famille et tag (`_bold`) | `body`, `.t2` |
| t3 | `0.625rem` (10) | `1.0625rem` (17) | `.c-flag`, `.c-badge-conclusion`, `.alias-score-*` (`_bold`) | classes de badge |

Exceptions déclarées :
| Cas | Valeur |
|---|---|
| `.c-input.c-titre-element` (titre en cours d'édition) | H2 `_bold` |
| `<option>` | t2, rendu natif |
| Glyphes de tri `↑` `↓` | hérités |
| `btn-action-mineure` | 11 px / 600, interligne `1.125rem` (§5.1) |

Règles :
- Texte toujours ivoire.
- Dans un même bloc, des éléments liés ont la même taille.
- Pour corriger un rapport titre / détail, on grossit le titre, on ne réduit jamais le détail.

### 3.5 Interlignages
- Valeurs : tableaux §3.3 et §3.4. Un niveau = un interligne, quels que soient la variante et le contexte.
- Unité `rem`, jamais `px`.
- `line-height` est posé à côté de **chaque** `font-size`, jamais sur un conteneur : un `rem` est hérité tel quel par les enfants.

---

## 4. Espacement et alignement

### 4.1 Échelle unique
| px | 0 | 1 | 4 | 8 | 12 | 16 | 24 | 32 | 48 | 64 |
|---|---|---|---|---|---|---|---|---|---|---|
| Tailwind | `0` | `px` | `1` | `2` | `3` | `4` | `6` | `8` | `12` | `16` |

- `theme.spacing` du `tailwind.config` est restreint à cette échelle : une classe d'espacement hors échelle (`p-5`, `gap-9`…) ne produit aucun CSS. Les dimensions (`w-*`, `h-*`, `inset`, `translate`…) gardent l'échelle Tailwind complète.
- Dans les fichiers CSS, les espacements s'écrivent en clair avec ces valeurs. Aucune variable d'espacement.
- Valeurs arbitraires (`py-[9px]`) interdites pour l'espacement.

### 4.2 Marge d'écran
`--marge-ecran: 152px`, en `padding-left` et `padding-right` de `<main>` (classe `px-marge-ecran`). Tous écrans, fiches, modales et overlays plein écran. Aucun effet vertical. Seule valeur hors échelle autorisée. Une valeur par palier (§4.8) : 152 · 96 · 48 · 24 · 16 px.

### 4.3 Retraits intérieurs (insets)
| Norme | Valeur | Porteurs |
|---|---|---|
| `inset-large` | 24 px | `.c-card`, `.c-card--accent`, `.c-block-mauve` : conteneurs de lecture (texte nu) |
| `inset-etroit` | 12 px | `.c-fam-chip-group` et groupes ne contenant que des pilules |
| modale | 32 px (24 px à Étroit et Minimal, §4.8) | `.c-modal-card` (conteneur isolé) |

- Inset étroit (12) + padding horizontal de pilule (12) = 24 : le **libellé** d'un chip tombe sur la colonne du texte des cartes.
- Un conteneur qui contient du texte nu est toujours `inset-large`.
- Aucune bordure ne décale le contenu : trait d'accent en `box-shadow: inset`, bordure d'état actif réservée (transparente) au repos.

### 4.4 Espace titre → contenu
| Titre | Espace en dessous | Porté par |
|---|---|---|
| H1 | 24 px | `body h2` |
| H2 | 8 px | `.c-card-nom`, `.c-titre-element` |
| H3 | 12 px | `body h3` |
| H4 | 8 px | `body h4` |

- L'espace au-dessus d'un titre vaut au moins le double de l'espace en dessous.
- Aucun `mb-*` sur un titre, sauf `mb-0` quand le titre est dans une rangée flex (l'espace est alors porté par la rangée).

### 4.5 Alignement vertical
- Textes de tailles différentes sur une même ligne, ou texte + bouton : `align-items: baseline`. La ligne de base d'un bouton est celle de son libellé.
- Contrôles entre eux (pilules, boutons, champs) : centrés sur leur boîte.
- Élément non textuel dans une rangée alignée sur la ligne de base (pastille, point, compteur) : `self-center`.

### 4.6 Bandeau
`.c-entete` : hauteur `--hauteur-bandeau` = 64 px (bordure comprise), `padding-top: 16px` ; en hauteur basse (fenêtre < 600 px de haut) 48 px et `padding-top: 8px`. Une seule rangée `items-baseline` (logo, indicateur de sauvegarde, bouton Retour, nav), ancrée en haut. Contenu compensé par `.c-entete-espace` (hauteur du bandeau + `--decalage-fenetre`, la bande de la barre de fenêtre Electron quand elle ne se superpose plus).

Par palier (§4.8) : bouton Retour réduit à « ← Retour » dès Bureau (libellé complet en `aria-label` et infobulle) puis à « ← » à Minimal (cible 24 × 24) ; `padding` horizontal 32 px, 24 px à Étroit, 16 px à Minimal. Electron : la barre de fenêtre se superpose au bandeau d'Atelier à Moitié, avec 32 px entre la dernière entrée de nav et le premier bouton de fenêtre (réserve 197 + 32 px) ; à Étroit et Minimal, elle devient une bande de 32 px au-dessus du bandeau.

### 4.7 Tolérance
Un écart ≤ 0,5 px n'est pas un écart.

### 4.8 Paliers de largeur
La fenêtre se redimensionne (vue scindée Windows, zoom). Le design de référence est celui d'Atelier ; chaque palier en dessous est une adaptation, en valeurs fixes (jamais en fourchette, §10). Seuils en px CSS de la fenêtre, identiques dans le `tailwind.config` (`screens`, variantes `max-*` pour écrire vers le bas) et dans les CSS (`@media (max-width: ….98px)`).

| Palier | Largeur | `screens` | Marge d'écran | Colonnes de cartes |
|---|---|---|---|---|
| Atelier | ≥ 1440 | `atelier` | 152 | 3 |
| Bureau | 1200–1439 | `bureau` | 96 | 3 |
| Moitié | 840–1199 | `moitie` | 48 | 2 |
| Étroit | 600–839 | `etroit` | 24 | 1 |
| Minimal | 320–599 | `minimal` | 16 | 1 |

- Texte courant (t1–t3) et titres H2–H4 : inchangés à tous les paliers. H0 et H1 : §3.3.
- On passe d'abord à la ligne, puis on raccourcit un libellé, puis on range dans un tiroir ; aucune fonction ne disparaît.
- Défilement horizontal : seulement à l'intérieur d'un tableau à deux dimensions ou de l'éditeur JSON.
- `scroll-padding-top` = `--hauteur-bandeau` (64 px) : rien d'atteint au clavier ne passe sous le bandeau.
- Listes : rangée titre + actions en `flex-wrap` (les actions passent sous le titre quand la place manque) ; grilles de cartes `max-bureau:grid-cols-2 max-moitie:grid-cols-1`, écart 16 px à Minimal ; lignes de filtres en `flex-wrap`, recherche `min-w-[260px]` ; à Minimal, familles, tags, tri et filtres en pilule (`.c-filtre-repliable`) se rangent derrière un bouton « Filtres · n actifs » (`btn-action-standard`), recherche et Switch restent visibles, pilules de filtre à la ligne avec arrondi 12 px. Accueil : nav centrée, à la ligne, en colonne à Minimal.

---

## 5. Composants

### 5.1 Boutons — 3 familles
Tout bouton d'action appartient à une famille. Son texte est défini par la famille, pas par t1–t3.

```css
.btn-action-standard {   /* action de premier niveau */
  padding: 4px 0; background: transparent; border: none;
  border-bottom: 1.5px solid rgba(245,234,224,0.45);
  font: 600 0.75rem/1.25rem var(--font-body); letter-spacing: 0.6px; text-transform: uppercase;
  color: #F5EAE0;
}
.btn-action-standard:hover { border-bottom-color: #F5EAE0; }   /* seule la bordure change */

.btn-action-mineure {    /* action discrète */
  padding: 3px 0; background: transparent; border: none;
  border-bottom: 1px solid rgba(245,234,224,0.3);
  font: 600 0.6875rem/1.125rem var(--font-body); letter-spacing: 0.5px; text-transform: uppercase;
  color: rgba(245,234,224,0.65);
}
.btn-action-mineure:hover { border-bottom-color: rgba(245,234,224,0.65); color: #F5EAE0; }

.btn-action-majeure {    /* action majeure : piste pilule + pavé intérieur */
  display: inline-flex; align-items: center; height: 45.5px; padding: 4px;
  border-radius: 22.75px; border: 1.75px solid rgba(245,234,224,0.25); background: transparent;
}
.btn-action-majeure .track-label {
  height: 100%; padding: 0 24px; border-radius: 18px;
  font: 600 0.75rem/1.25rem var(--font-body); letter-spacing: 0.6px; text-transform: uppercase;
  color: #F5EAE0; background: transparent;
}
.btn-action-majeure:hover .track-label { background: rgba(245,234,224,0.15); }
```
- `btn-action-majeure` : aucun accent de couleur, ivoire 0.15 partout.
- Les 3 familles ne se soulèvent pas au survol (§9).
- Famille « fond coloré au repos » (`bg-error/20`, `bg-ivoire/10`, texte t2) : conservée, usage non normalisé.

### 5.1bis Arrondis — 4 valeurs
| Valeur | Usage |
|---|---|
| 4 px (`rounded`) | badges ponctuels, flags, case à cocher |
| 6 px (`rounded-md`) | cartes, modales, blocs, champs, cadres de groupe |
| 12 px | chips, badges de statut |
| pill (`9999px`, `rounded-full`) | filtres, Switch, points d'état, barres de répartition, `btn-action-majeure` |

- Le contenant a la moitié de l'arrondi de son contenu (carte 6 ⊃ chip 12).
- Valeurs internes de `btn-action-majeure` : piste `22.75px` (demi-hauteur, donc pill), pavé `18px`.

### 5.1ter Switch — pilule segmentée
Sélecteur d'état persistant, distinct des familles de boutons. Une seule taille.

| Partie | Valeur |
|---|---|
| Piste | `rounded-full border border-ivoire/15 p-1 gap-1`, fond transparent, hauteur 40 px |
| Segment | `rounded-full px-4 h-[30px]`, t2 `_bold`, `uppercase`, `tracking-[1px]` |
| Inactif | fond transparent, texte ivoire 0.5 |
| Actif | `bg-ivoire/15`, texte ivoire |

L'état ne change que le fond et l'opacité du texte, jamais la forme ni la taille.

| Cas | Clic sur une option inactive | Clic sur l'option active | État initial | Exemple |
|---|---|---|---|---|
| A — options indépendantes | l'active en plus | la désactive | aucune active = tout afficher | Statut (brouillon / validée / archivée) |
| B — bascule sans neutre | l'active, désactive les autres | rien | une active, ou aucune tant que rien n'est choisi | Studio / École, type à créer (Accord / Formule), conclusion d'exercice |
| C — bascule avec neutre | l'active, désactive l'autre | retour au neutre (tout afficher) | neutre | Formules / Accords |
| D — double actif par défaut | l'active seule | rien | les deux actives, sans retour possible | Personnels / Externes |

Que le neutre soit atteignable ou non ne se voit jamais : B et C sont visuellement identiques.

### 5.2 Cartes, blocs, modales
```css
.c-card {
  background: var(--gradient-card-mauve); color: #F5EAE0;
  border: 1px solid rgba(245,234,224,0.1); border-radius: 6px; padding: 24px;
  --ombre-carte: 0 14px 36px rgba(0,0,0,0.38);
  box-shadow: var(--trait-accent, 0 0 0 0 transparent), var(--ombre-carte);
}
.c-card--accent { --trait-accent: inset 3px 0 0 var(--c-card-accent, #6B5B7B); }
.c-card.cursor-pointer:hover { transform: translateY(-2px); --ombre-carte: 0 18px 40px rgba(0,0,0,0.45); }
.c-block-mauve { border: 1px solid rgba(245,234,224,0.18); border-radius: 6px; padding: 24px; }  /* ni fond ni ombre */
.c-modal-card { background: var(--gradient-card-mauve); border: 1px solid rgba(245,234,224,0.1);
  border-radius: 6px; max-width: 640px; padding: 32px; box-shadow: 0 20px 50px rgba(0,0,0,0.4); }
```
- Carte : matière, formule, accord, méthode, en-tête de fiche ou d'exercice.
- Bloc secondaire (répartition, notes, échantillons, étapes, arborescence) : `.c-block-mauve`, jamais `.c-card`.

### 5.3 Chips
Socle commun : `padding: 6px 12px` · arrondi 12 px · t2 `_bold` · `letter-spacing: 0.3px` · `uppercase` · multi-sélection · regroupés dans `.c-fam-chip-group` (bordure 0.18, arrondi 6, `padding: 12px`, `gap: 8px`).

| | Chip famille `.c-fam-chip` | Chip tag `.c-tag-chip` |
|---|---|---|
| Repos | fond couleur de la famille, opacité 0.35 | fond transparent, texte ivoire 0.65, bordure ivoire 0.25 |
| Sélectionné | même fond, opacité 1 | fond ivoire 0.18, texte ivoire, bordure ivoire 0.6 |

Nouveau type de chip : la valeur a une couleur officielle dans un ensemble fermé → mécanique famille ; sinon → mécanique tag.

### 5.4 Bouton de tri
Un cadre, deux zones : icône (clic = sens croissant / décroissant), libellé (clic = menu en `position: absolute`, sans décaler la mise en page). Hauteur alignée sur la ligne de filtres (40 px).

### 5.5 Grain
Fond de page uniquement, jamais sur une carte : `feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="3"`, alpha 0.14.

### 5.6 Champs de saisie
```css
.c-input { background: #1F1329; border: 1px solid rgba(245,234,224,0.15); border-radius: 6px;
  color: #F5EAE0; font: 400 0.875rem/1.5rem var(--font-body); padding: 10px 12px 10px 16px; }
.c-input::placeholder { color: rgba(245,234,224,0.35); }
.c-input:focus { border-color: #F5EAE0; box-shadow: 0 0 0 1px #F5EAE0; }   /* sans transition */
```
- Champs sans `.c-input` : même taille par `body input, body textarea, body select`.
- `<select>` : `appearance: none`, fond transparent, chevron ivoire en CSS ; `<option>` sur `#1F1329`.
- Recherche : `.c-input--search.c-input--pill`, arrondi pill.
- Case à cocher `.c-checkbox` : 20 × 20 px, `appearance: none`, bordure `1.5px solid rgba(245,234,224,0.4)`, arrondi 4, fond transparent.

### 5.7 Arborescence des versions
Retirée en v8.2.1, sans porteur dans le code : sur la fiche formule / accord, la bulle de version et la comparaison par colonnes la remplacent (§5.10). Règles d'origine : `docs/historique/DESIGN_v7.1.0_complet.md`.

### 5.8 Badges et flags
| Composant | Valeurs |
|---|---|
| `.c-flag` | t3 `_bold`, `min-width: 64px`, `padding: 4px 6px`, arrondi 4, `white-space: nowrap` |
| `.c-flag--ok` | fond `#4CAF50`, texte `#0D2B0F` |
| `.c-flag--fort` | fond `#E53935`, texte `#3D0A08` |
| `.c-flag--faible` | fond `#FFD54F`, texte `#3D2F00` |
| `.c-flag--empty` | fond transparent, texte ivoire 0.45, tiret explicite |

### 5.9 Liens
`.scentree-link` : ivoire, sans soulignement au repos, souligné au survol, aucun changement de couleur.

### 5.10 Fiche formule / accord (`components.css` §9)
Lecture pure : aucune saisie sur la fiche, sauf la quantité à produire (calcul jamais enregistré) et le cercle de version active. Toute autre modification passe par l'éditeur.

| Élément | Valeurs |
|---|---|
| En-tête | `.c-card--accent` ; titre H2 `_bold` = nom de la mère ; actions à droite en `btn-action-standard` : « Éditer », « Nouvelle version » (personnel) ou « Créer ma copie pour modifier » (externe) |
| Ligne sous le titre | réservée aux versions (absente sans version) : bulle de version, cercle de version active, message ; mentions École et « grand-mère » si présentes |
| Bulle de version | pill, bordure ivoire 0.15 (0.5 au survol), `padding: 4px 12px`, t1 ; ouvre le menu de la lignée sous la bulle (fond `#1F1329`, bordure 0.15, arrondi 6, ombre de modale, item `padding: 8px 16px` t1, version ouverte sur fond ivoire 0.1, date t2 ivoire 0.6, point actif 8 px `#4CAF50`) |
| Cercle de version active | 12 px, trait `3px solid #4CAF50` vers l'intérieur, cible 24 × 24 ; vide = rendre la version ouverte active ; plein = rétablir la version active précédente de la session (inerte s'il n'y en a pas) ; absent sur la mère |
| Message de version active | t2, ivoire 0.8, à droite du cercle, 8 s ; entrée `--dur-ui`, sortie `--dur-exit` |
| Répartition | barre empilée 6 px pill, segments séparés de 1 px, non référencées en hachures ivoire 0.28 / 0.1 ; légende t2 (point 8 px, nom, % ivoire 0.6) : seul endroit où les noms de famille sont écrits |
| Barre du tableau | H4 « Composition » ; « Comparer les versions » / « Fermer la comparaison » à droite (`btn-action-standard`, seulement si la lignée a des versions) ; hauteur 40 |
| Bandeau non référencées | t1, filets ivoire 0.1, « Faire correspondre » en `btn-action-mineure` ; « Rattacher » au survol de chaque ligne, hors du flux. Les noms laissés tels quels sont comptés à part (« … 1 non référencée, 1 laissée telle quelle. ») ; « Faire correspondre » n'apparaît que s'il reste des non référencées hors laissées |
| Tableau | `table-layout: fixed` ; Matière (largeur restante), Parts, %, g : 104 px chacune ; Évaluation 96 px, seulement si une matière est évaluée |
| Ligne de tête | fond transparent, texte ivoire, t3 `_bold` capitales ; « g » en t2 minuscule ; filet ivoire 0.18 |
| Ligne | 41 px (filet ivoire 0.1 compris), survol fond ivoire 0.06 ; pastille de famille 8 px ; nom de matière en H4 standard ; % ivoire 0.8 ; g en italique |
| Nom et type de lien | correspondance : nom de la fiche, nom d'origine en infobulle (« Nom d'origine : … ») ; substitution : **nom d'origine** en italique ivoire 0.8 (`.is-libre`), puis `.c-fiche-mat__equiv` « remplacé par [lien] » (t2, ivoire 0.6, lien ivoire 0.85 souligné 0.3, plein au survol) qui ouvre la fiche de la cible (stock ou référence) ; laissé tel quel : rendu d'une non référencée, puis `.c-fiche-mat__laisse` « laissé tel quel » (t2, ivoire 0.45), sans « Rattacher » au survol |
| Note d'ingrédient | t2 italique ivoire 0.6, tronquée sur une ligne après le nom ; un clic la déplie sous le nom (seule cette ligne grandit). Seulement la note de l'ingrédient (« Initialement : … » retiré : le nom d'origine est le nom de la ligne) |
| Total | « Total » en H4 standard, valeurs en t1 ivoire, sans gras ; filet ivoire 0.18 |
| Ordre des matières | parts décroissantes ; DPG (reconnu par sa matière) toujours en dernier ; ordre de saisie à parts égales |
| Comparaison | une colonne de 44 px par version de la lignée (mère comprise) ; en-tête cliquable (ouvre la version), point actif 6 px ; case : barre 6 px ivoire 0.5 proportionnelle au %, pleine à 40 % ; colonne ouverte : fond ivoire 0.06, barre ivoire pleine, en-tête souligné ; matières absentes sous un intertitre « Absentes de … » (t3 `_bold` capitales, ivoire 0.6, hauteur 32) ; le bloc chiffré glisse (§9) |
| Produire | hors du tableau, sur une grille calquée sur ses colonnes : libellé t1 à gauche du champ, champ 76 px (fond `#140B1C`) sous la colonne g ; Échap vide le champ |
| Pied | notes de la formule (H4 + t1 ivoire 0.8), puis « Supprimer » seul en bas à droite (`btn-action-standard--danger`, texte `#F08A8A`) |

### 5.10bis Type de lien dans l'éditeur
Sous le nom d'un ingrédient rattaché par `matiere_id`, quand son nom d'origine diffère du nom de la matière (remplace le Switch « Exact / Substitution ») :
- ligne : correspondance = nom de la fiche, dessous en t2 ivoire 0.6 « alias de cette fiche · nom d'origine : X » (« alias de cette fiche » seulement si X est un alias) ; substitution = X en italique ivoire 0.7, dessous « remplacé par [fiche] » ; défait = X en italique, dessous « non référencée à l'enregistrement » ;
- bouton-menu `btn-action-standard` « Correspondance ▾ » ou « Substitution ▾ », `mt-2` ; menu `.c-menu-lien` sous le bouton (380 px, fond `#1F1329`, bordure ivoire 0.15, arrondi 6, ombre de modale, padding 8, apparition `c-fiche-apparait`), refermé par un clic dehors ou Échap ; deux entrées `.c-geste` de la popup (titre en capitales avec pastille verte ou jaune, effet en t2 ivoire 0.7) : « Changer en substitution / correspondance » et « Défaire », chacune avec son effet et « Touche N formules, celle-ci comprise », calculés à l'ouverture du menu ; en brouillon « Défaire », le bouton devient « Rétablir » ;
- le choix est un brouillon de l'éditeur, écrit à l'enregistrement, oublié par « Annuler » ; dès qu'il change, une ligne t2 ivoire 0.6 sous le bouton dit « S'appliquera aussi à N autres accords ou formules à l'enregistrement. » (ou « S'appliquera à l'enregistrement. »).

### 5.10quater Fiche matière : alias et substitutions
| Élément | Valeurs |
|---|---|
| Zone « Alias » (ex-« Noms commerciaux ») | bloc « Nomenclature & sécurité » ; puces `.c-alias` (t2, fond ivoire 0.1), 6 visibles puis « Autres (N) » ; croix `.c-alias__retirer` qui n'apparaît qu'au survol ou au focus (largeur 0 → 12 px, opacité, `--dur-ui`) ; dessous `.c-ajout-alias` (champ + « + Ajouter », 420 px max, Entrée valide) et une ligne t2 ivoire 0.5 « Un alias n'appartient qu'à une fiche… ». Fiche de référence : puces en lecture seule, ni croix ni saisie |
| Message de geste `.c-alias-message` | 640 px max, padding 12, arrondi 6 ; `.is-ok` vert (fond 0.10, bordure 0.30, comme le compte rendu de iv. Correspondances) avec « Annuler ce geste » à droite ; `.is-attention` ambre (fond `rgba(255,213,79,.08)`, bordure 0.30) pour l'avertissement de retrait (« Retirer quand même » / « Garder ») et le refus d'ajout (phrase t2 ivoire 0.6, puis « Proposer la fusion » si l'autre porteur est une fiche du stock) |
| « Utilisée par substitution dans… » | bloc mauve après « Nomenclature & sécurité », absent s'il est vide ; phrase t1 ivoire 0.6 ; un `<details>` par nom d'origine (nom à gauche, « N formules ▾ » t2 ivoire 0.6 à droite), qui déplie la liste des formules en liens `.c-lien-formule` séparés par « · » |

### 5.10ter Matières de la bibliothèque
Une matière de la bibliothèque (voir FORMATS_VIERGES.md) n'est pas forcément en stock. Le nom dit « en stock ou pas », la pastille dit « odeur connue ou pas ». Aucune couleur nouvelle.

| État | Pastille de famille (8 px) | Nom | `title` de la pastille |
|---|---|---|---|
| En stock | pleine, couleur de la famille | H4 ivoire | famille |
| Bibliothèque, pas en stock | **anneau** : fond transparent, `box-shadow: inset 0 0 0 1.5px` couleur de la famille (`.is-bibliotheque`) | italique ivoire 0.8 (`.is-libre`, comme une non référencée) | « Bibliothèque · pas en stock » |
| Non référencée | anneau ivoire 0.5 (`.is-vide`) | italique ivoire 0.8 (`.is-libre`) | « Non référencée » |

```css
.c-point-famille { transition: background-color var(--dur-ui) ease, box-shadow var(--dur-ui) ease; }
.c-point-famille.is-bibliotheque { background: transparent; box-shadow: inset 0 0 0 1.5px var(--c-point); }  /* sans emprise : reste 8 × 8 */
.c-fiche-mat__nom { transition: color var(--dur-ui) ease; }
```

| Élément | Valeurs |
|---|---|
| Répartition (§5.10) | une matière de bibliothèque compte dans la couleur de sa famille ; seules les non référencées sont hachurées |
| Bandeau de la fiche | une phrase : « **N matières sur T** ne sont pas en stock : X dans la bibliothèque, Y non référencées. » ; « Faire correspondre » à droite (`btn-action-mineure`) s'il reste des non référencées ; absent si tout est en stock |
| Survol d'une ligne | bibliothèque : « Voir la fiche » (ouvre la fiche de la référence) ; non référencée : « Rattacher » ; même place hors du flux (§5.10) |
| « Ajouter à mon stock » | **uniquement** sur la fiche individuelle d'une référence (en-tête, `btn-action-standard`) ; jamais sur une fiche formule, dans un bandeau ni dans l'éditeur |
| Coût de revient | les matières sans prix sont exclues ; « coût partiel » est signalé |
| Éditeur, choix d'une matière | deux groupes, « Mon stock » puis « Bibliothèque » : intertitre t3 `_bold` capitales ivoire 0.6, hauteur 32 (comme « Absentes de … ») ; item `padding: 8px 16px` t1, détail t2 ivoire 0.6 à droite ; le stock passe toujours en premier ; une matière de bibliothèque garde anneau et italique |

**Écran iv. Matières** : **réunit** les matières du stock et les références de la bibliothèque ; mêmes cartes, même grille et même ligne de filtres que i. matières (§5.2, §5.3). Une matière du stock porte « En stock » (ivoire) et ouvre sa fiche de i. ; une référence porte « Pas en stock » et « Dans N formules · M noms externes » (t2 ivoire 0.6). Une matière mise en stock a quitté la bibliothèque : elle n'apparaît qu'une fois. Filtre Switch cas D « En stock / Pas en stock » (§5.1ter).
**Fiche référence = fiche matière, en mode référence** (un seul gabarit, celui de i.) : la carte d'en-tête remplace les champs d'achat (fournisseur, dilution, coût/g) par fournisseurs connus et sources, garde la limite IFRA (elle décrit la matière), action « Ajouter à mon stock » ou « Voir dans mon stock » (`btn-action-standard`) ; les 4 blocs de la fiche technique (Général · Chimie & usages · Olfaction & accords · Nomenclature & sécurité), leur édition et le pré-remplissage JSON sont **identiques** ; un bloc `.c-block-mauve` en plus, sous la fiche technique : « Noms rencontrés et utilisations ».
**« Ajouter à mon stock »** : déménage la référence vers le stock, puis ouvre sa fiche de i. ; message avec « Annuler » (même toast que les suppressions annulables, §9). Plus de valeur héritée ni de ligne « Référence : [nom] » : la fiche de i. est celle d'une matière ordinaire.

Précisions — aucune valeur visuelle nouvelle, seulement des composants existants :

| Élément | Valeurs |
|---|---|
| Écran iv. Matières | un seul gabarit avec i. matières : titre H2 « Matières de la bibliothèque (N) », « + Ajouter » (`btn-action-standard`) ; mêmes groupes de chips (familles, tags), même ligne tri · Intensité · recherche, effectifs comptés sur la vue réunie. Le Switch cas D « En stock / Pas en stock » se place dans cette ligne, juste avant Intensité, avec son libellé en position absolue comme Intensité ; un clic isole l'option cliquée (même conduite que l'ancien Personnels / Externes). Recherche : nom, fournisseurs, numéro CAS, noms commerciaux |
| Carte iv. | carte de i. inchangée ; dernière ligne t2 : « En stock » ivoire, ou « Pas en stock · Dans N formules · M noms externes » ivoire 0.6 |
| Fiche référence, en-tête (lecture) | même grille 2 colonnes que i. : Famille · Fournisseurs connus (séparés par « · ») · Sources (pleine largeur, nom en lien `scentree-link` si une adresse existe) · Notes ; actions « Éditer » puis « Ajouter à mon stock », `btn-action-standard`, `gap: 24px` |
| Fiche référence, en-tête (édition) | Famille · Fournisseurs connus (texte, séparés par des virgules) · Sources (une ligne nom + adresse par source, `×` pour retirer, « + Ajouter » comme les noms commerciaux) · Tags · Notes ; jamais de champ d'achat |
| Fil d'Ariane et retour | fiche référence : « Bibliothèque · [nom] », « ← Retour à la bibliothèque », entrée iv. allumée ; fiche de i. ouverte depuis iv. : retour à iv. et entrée iv. allumée (même règle que la fiche formule, §7) |
| Suppression d'une référence | même bouton « Supprimer » que i. ; si des ingrédients la citent, rien n'est supprimé et une phrase t1 `message-avertissement` s'affiche à gauche du bouton : « Utilisée par N ingrédient(s) : suppression impossible. » ; sinon toast avec « Annuler » (§9) |
| « + Ajouter » dans iv. | même modale que i. (« Nouvelle référence ») : Nom *, Famille, Fournisseurs connus ; pas de champ d'achat |
| Matière déménagée, fiche de i. | champs d'achat vides : « Non renseigné », comme tout champ vide (champ vide autorisé) |

Précisions — fiche formule et éditeur, aucune valeur visuelle nouvelle :

| Élément | Valeurs |
|---|---|
| Ligne de la fiche, bibliothèque | nom = celui de la référence ; pour une substitution, nom d'origine et « remplacé par [référence] », comme en stock (§5.10) ; les lignes « Absentes de … » de la comparaison suivent les mêmes trois états |
| Bandeau | « N matières sur T ne sont pas en stock : » suivi des seules parts non nulles, « X dans la bibliothèque », « Y non référencée(s) » ; « Faire correspondre » vise la première non référencée |
| « Voir la fiche » | ouvre la fiche de la référence ; son « ← Retour à la fiche » ramène à la fiche formule, y compris depuis la fiche de i. qui suit « Ajouter à mon stock » ; l'entrée allumée reste celle de la fiche formule |
| Éditeur, choix d'une matière | menu existant (fond `--color-bg-primary`, bordure ivoire 0.2) ; item : pastille 8 px, nom t1, détail t2 ivoire 0.6 à droite — stock : « fournisseur · dilution », bibliothèque : « pas en stock · N formules » ; la référence en anneau et italique ivoire 0.8 ; Entrée prend le premier item, donc le stock |
| Éditeur, ligne d'ingrédient | pastille 12 px existante ; une référence y prend l'anneau (`box-shadow: inset 0 0 0 1.5px` couleur de la famille, fond transparent) et le nom reste en italique ivoire 0.7 comme une non résolue |
| Coût de revient | sans porteur : aucun écran n'affiche de coût  ; « coût partiel » s'appliquera le jour où un coût sera affiché |

Précisions — correspondances vers les références, aucune valeur visuelle nouvelle :

| Élément | Valeurs |
|---|---|
| Fenêtre « Faire correspondre », groupes | deux groupes, « Mon stock » puis « Bibliothèque », mêmes intertitres que l'éditeur (t3 `_bold` capitales ivoire 0.6, hauteur 32) ; un groupe vide n'affiche pas son intertitre ; ils remplacent le titre « Matières proches du catalogue » et se répètent dans la voie « Équivalence olfactive possible » |
| Fenêtre, ligne | ligne, score et boutons « Correspondance » / « Équivalence » inchangés ; s'y ajoute la pastille 8 px à gauche du nom : pleine pour le stock, anneau `.is-bibliotheque` pour une référence, dont le nom passe en italique ivoire 0.8 (§5.10ter) |
| Fenêtre, voie équivalence | proposée seulement si aucun des deux groupes n'a de candidat d'identité |
| Écran Correspondances | gabarit inchangé ; un nom rattaché à une référence quitte la liste et les compteurs « à faire correspondre » (cartes, sous-navigation) : seules les non référencées y comptent |
| Éditeur, ingrédient rattaché par correspondance à une référence | nom de la référence, anneau et italique (§5.10ter) ; pour une substitution, nom d'origine en italique et « remplacé par [référence] » dessous. Pas de menu « Correspondance / Substitution » sur une référence : le type se choisit dans la fenêtre |
| « Noms rencontrés et utilisations » | noms des ingrédients qui se résolvent vers la référence, plus les correspondances dont le nom n'est cité par aucun ingrédient (« 0 occurrence ») |

Précisions — import des références, aucune valeur visuelle nouvelle :

| Élément | Valeurs |
|---|---|
| Destination (Paramètres › Importer, onglet Matières Premières seulement) | Switch cas B (§5.1ter) « Mon stock / Bibliothèque », `mb-6`, sous les onglets ; « Mon stock » à l'ouverture ; changer de destination efface l'aperçu en cours |
| Saisie | même zone de texte et mêmes boutons Aperçu / Confirmer Import ; un tableau de fiches, ou une fiche seule |
| Rapport (aperçu, puis après import) | panneau de l'aperçu existant (`border border-gris-mauve rounded-md p-6`) ; titre t2 capitales ivoire 0.6 « Aperçu, rien n'est encore écrit », puis « Import terminé » ; une phrase t1 ivoire « N créées, dont M à lier · A alias notés · P ignorées » ; puis jusqu'à quatre listes t2 capitales « Créées », « À lier », « Alias notés », « Ignorées », vides masquées, `max-h-96` défilantes, chaque ligne nom t1 ivoire, précision t2 ivoire 0.6 |
| Erreur de validation | bloc d'erreur existant de l'aperçu ; une seule erreur bloque tout le lot, rien n'est créé |
| Fenêtre « Ajouter à mon stock » | s'ouvre au clic si Famille, Numéro CAS ou Limite IFRA manque, sinon le déménagement se fait directement ; `.c-modal-card` `max-width: 32rem` ; titre `h3 font-display` « Ajouter à mon stock » ; phrase t1 ivoire 0.8 listant les champs vides ; sélecteur Famille (même `select.c-input` que la modale d'ajout) seulement si elle manque, « -- Sélectionner -- » = rien choisi ; `btn-action-majeure` « Ajouter à mon stock » puis `btn-action-standard` « Annuler », gap 16 px ; Annuler, Échap ou clic hors de la carte ne déménagent rien |

---

## 6. Fond de page

### 6.1 Défaut (`body`, `.bg-ambiance`)
```css
background:
  radial-gradient(ellipse 900px 500px at 12% -5%, rgba(163,79,54,0.4) 0%, transparent 60%),
  radial-gradient(ellipse 700px 500px at 88% 30%, rgba(97,44,38,0.3) 0%, transparent 55%),
  radial-gradient(ellipse 800px 600px at 20% 75%, rgba(139,66,74,0.28) 0%, transparent 55%),
  radial-gradient(ellipse 700px 500px at 90% 100%, rgba(97,44,38,0.35) 0%, transparent 55%),
  linear-gradient(155deg, #2A1826 0%, #1F1329 45%, #170D20 100%);
```

### 6.2 Accueil (`.bg-accueil`)
```css
background:
  radial-gradient(ellipse 1000px 600px at 50% 30%, rgba(163,79,54,0.3) 0%, transparent 65%),
  linear-gradient(180deg, #221730 0%, #1A0F24 100%);
```

---

## 7. Navigation
```css
/* `> span` : un élément de nav peut contenir un compteur, qui ne doit pas hériter du soulignement */
.nav-items > span { font: 400 0.75rem/1.25rem var(--font-body); text-transform: uppercase; letter-spacing: 1px;
  color: rgba(245,234,224,0.5); border-bottom: 0.75px solid transparent; padding-bottom: 3px; }
.nav-items > span:hover { color: #F5EAE0; }
.nav-items > span.active { color: #F5EAE0; border-bottom-color: #F5EAE0; }
```
- Libellés : chiffres romains minuscules (`i. matières`, `ii. formules`, `iii. école`, `iv. bibliothèque`, `v. paramètres`), `gap: 32px`, dans le bandeau et sur l'accueil. i. et ii. ne montrent que le travail de l'auteur (stock, formules et accords personnels) ; iv. ce qui vient de l'extérieur. Accent neutre (§1.2), la bibliothèque n'a pas de couleur à elle.
- Par palier (§4.8) : nav complète à Atelier et Bureau ; dès Moitié, entrées inactives réduites à leur chiffre romain (`.nav-num`, le reste `.nav-mot` masqué, nom complet en `aria-label`), entrée active entière, `gap: 16px` ; à Minimal, un bouton (`btn-action-standard`, libellé de l'entrée active + chevron) ouvre le tiroir `.c-tiroir-nav` : sous le bandeau, pleine largeur, fond de page §6.1 (bleu dans l'École), entrées en t1 capitales, `letter-spacing: 1px`, hauteur 48 px, filet ivoire 0.08 entre elles, active en ivoire souligné. Échap, clic dehors ou choix d'une entrée le ferment ; focus sur la première entrée à l'ouverture, rendu au bouton à Échap.
- Fil d'Ariane : un `nav.nav-items` à un seul élément `Écran · Élément`, au-dessus du contenu. Exception : la fiche formule / accord n'en a pas (le bandeau porte « ← Retour aux formules / accords », le titre et la bulle de version situent la fiche, §5.10).
- Sous-navigation (Paramètres, Bibliothèque) : `nav.nav-items`, éléments `span role="button"`, `gap: 32px`. Bibliothèque : `Matières · Formules · Correspondances`. La distinction formules / accords est conservée : l'écran Formules de la bibliothèque reprend celui de ii. à l'identique (Switch Formules / Accords cas C, titre, compteur, filtres), sans le Switch Personnels / Externes devenu sans objet, ni le Switch Studio / École (un externe ne vient jamais de l'École), ni « + Nouvelle formule / + Nouvel accord » (un externe vient d'une source, pas d'une saisie). « ← Retour » de la fiche ramène à la liste d'origine : « ← Retour à la bibliothèque » depuis iv. ; la fiche allume l'entrée de sa liste d'origine. Correspondances = l'écran « Non référencées » déplacé de Paramètres ; la cible d'une correspondance est une matière du stock ou une référence (§5.10ter).

---

## 8. Module École

### 8.1 Méthodes
Grille 2 × 2, ordre fixé par `METHODES_ECOLE_INFO` (school.js). Carte méthode : `.c-card--accent`, accent = couleur de la méthode, nom en H2 `_bold`, parfumeur en italique dessous.

| Position | Méthode | Parfumeur | Accent |
|---|---|---|---|
| haut gauche | Méthode Classique | Jean Carles | `#4169E1` |
| haut droite | Méthode Simplifiée | Karen Gilbert | `#FFD54F` |
| bas gauche | Articulation Horizontale | Calice Becker | `#4CAF50` |
| bas droite | Construction par Fonctions | Karen Gilbert | `#BA2328` |

Les collisions de valeur avec Marin, Fruité et `--color-success` sont assumées. Structure fonctionnelle des exercices : CDC.

### 8.4 Titre d'exercice
H2 `_bold` (`.c-titre-element`) + bouton « Renommer » en `btn-action-mineure`. Blocs d'étape : `.c-block-mauve`, en-tête titre H4 + actions sur une rangée `items-baseline`.

### 8.5 Notes multiples
Notes d'exercice = plusieurs blocs successifs (données : tableau `notes: []`), suivis du bouton « + Ajouter une note » en `btn-action-standard`.

### 8.8 Rôles fonctionnels (Calice Becker)
Rôle par matière : 5 rôles officiels (Projection/Sillage, Volume/Texture, Sourdine/Arrondi, Lien Synthétique, Impact d'Attaque) + « Autre… » (rôle personnalisé, réutilisable dans l'exercice). Réseau fonctionnel : radar SVG, un axe par rôle distinct assigné.

### 8.9 Champs
`.c-input`, fond `#1F1329`. Jamais de fond clair dans un bloc mauve.

### 8.10 Modale « barre de commande »
Création d'exercice : `.c-modal-overlay` ancrée en haut (`align-items: flex-start; padding-top: 15vh`), `.c-modal-card` (`max-width: 34rem; padding: 24px`), champ unique `c-input c-titre-element` avec autofocus, sans label. Entrée = créer, Échap = annuler.

---

## 9. Mouvement
| Jeton (`design-tokens.css`) | Valeur | Usage |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | entrées, appuis, soulèvements |
| `--dur-press` | 120ms | retour à l'appui (`:active`) |
| `--dur-ui` | 180ms | survols, petits changements d'état |
| `--dur-overlay` | 220ms | entrée des modales et toasts |
| `--dur-exit` | 150ms | sorties |
| `--dur-entree` | 350ms | cascade d'arrivée d'une liste |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | déplacement à l'écran (glissement du bloc chiffré, §5.10) |
| `--dur-glisse` | 300ms | glissement à l'ouverture de la comparaison (280 ms au retour) |
| `--dur-entree-colonne` | 260ms | arrivée d'une colonne de version : départ à 120 ms, 40 ms d'écart par colonne ; sortie en fondu 160 ms |

- Propriétés de transition toujours nommées, jamais `all`. On anime `transform`, `opacity`, couleurs, bordures, ombres. Jamais `padding`, `width`, `height` (exception : largeur de `.c-barre-remplissage`).
- Survol : `translateY(-2px)` + ombre pour les boutons génériques et `.c-card.cursor-pointer`. Familles §5.1, boutons soulignés et chips : pas de soulèvement.
- Appui : `scale(0.97)` boutons et pavé de `btn-action-majeure`, `0.96` chips, `0.99` cartes, `0.92` case à cocher ; boutons soulignés et nav : `opacity: 0.6`. `scale` réservé à l'appui.
- Rien ne s'anime sur une action répétée (frappe, filtre, tri, clavier). Fondu d'écran `.screen` : 120ms.
- Focus : immédiat.
- `prefers-reduced-motion` : aucun déplacement ni changement d'échelle, les fondus restent.

---

## 10. Interdits
- Fond ivoire, fond de carte plat, mode clair, mise en page pour téléphone (le redimensionnement de fenêtre, lui, suit §4.8).
- Couleur d'accent fixe ; accent sur `btn-action-majeure`.
- Flou ou effet verre sur un bouton.
- Bouton d'action hors des 3 familles (§5.1).
- Texte `#FFFFFF`, graisse 700, taille hors des 8 niveaux (§3.3, §3.4) sans exception déclarée.
- Taille, interligne ou espacement en fourchette ; interligne en `px` ; espacement hors échelle (§4.1).
- Bordure ou état qui change la forme ou décale le contenu.
- Arrondi hors des 4 valeurs (§5.1bis).
- Trait de filiation dans l'arborescence.

---

## 11. Écarts ouverts
Aucun. Contrôle : comparaison des règles CSS à ce document.
