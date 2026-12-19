// alias-matching.js — L'Orgue V3, Phase 6 (extraction pré-publication)
//
// Moteur de scoring et matching flou pour la future interface Review Alias
//. Ces fonctions ont servi à
// la migration initiale et sont conservées comme fondation pour
// UI de résolution manuelle des alias, préremplie par ce
// moteur de proximité de noms.
//
// Note de dépendance : les primitives de scoring elles-mêmes
// (_scoreAliasPaire, _pairKeyAlias, _choisirCanoniqueAlias, _raisonAliasPaire,
// _scoreConfianceAlias, _trouverMeilleursCandidatsAlias, _scoreMatchExterne,
// _compterDoublonsId) restent dans app.js — `_meilleurCandidatExterne` figurait dans
// cette liste jusqu'en PHASE 9.5, où elle a été supprimée (dette D-11 close) : elles
// n'ont pas le suffixe "Auto" retenu comme critère d'extraction, et certaines
// (_scoreAliasPaire) sont partagées avec les propositions de fusion de l'écran
// Fusions — les déplacer
// aurait dépassé le périmètre de cette passe. Les fonctions ci-dessous les appellent
// via this.xxx(), ce qui fonctionne normalement quel que soit le fichier
// source puisqu'elles sont fusionnées sur le même objet Alpine (mécanisme
// déjà utilisé par school.js / ecoleMethods()).
//
// Cette note expliquait pourquoi lancerRecherchesScentreeAuto()
// était restée dans app.js plutôt que d'être extraite ici (elle avait un @click
// vivant dans index.html). Le flux de recherche Scentree ayant été supprimé
// intégralement, la fonction et son bouton n'existent plus — note caduque, retirée.
//
// console.log de progression retirés (comptes/rapports agrégés, sans valeur
// de diagnostic) ; les console.warn signalant un problème par item (doublon
// détecté, ingrédient non apparié) sont conservés.

function aliasMatchingMethods() {
  return {
    // Détecte les doublons parmi les matières premières déjà en base
    // (comparaison exhaustive de toutes les paires actives) et alimente
    // data.alias_candidates pour review humain. Ne fusionne JAMAIS automatiquement
    // — même un score > 0.85 ("très probable") reste status='pending_review' ;
    // seule la fusion de l'écran Fusions fusionne.
    // Alias / fusion, lot 5 : plus d'appelant (propositionsFusion, app.js, calcule la liste
    // sans l'écrire) ; retrait prévu au lot 8 avec les anciens champs.
    detecterAliasMatieresAuto() {
      const SEUIL_MIN = 0.60;
      const SEUIL_PROBABLE = 0.70;
      const SEUIL_TRES_PROBABLE = 0.85;

      const matieres = this.data.matieres_premieres.filter(m => m.status !== 'archived_alias');

      // PRÉ-FILTRE avant le score complet
      // (double boucle O(n²), profil DOUBLON_CATALOGUE = 0.3·lev + 0.4·token +
      // 0.3·famille, cf. _scoreAliasPaire). EXACT (pas heuristique) tant que ces
      // poids ne changent pas — 3 conditions, PAS 2 : token commun OU même famille
      // OU même numéro CAS. La 3ᵉ est ajoutée ici, absente de la solution retenue
      // dans CONCEPTION_SOLUTIONS_V6.md (§G.7) — mesuré : `_scoreCasAlias` court-
      // circuite le calcul pondéré et force score=1 (l.2277 `_scoreAliasPaire`),
      // indépendamment de lev/token/famille. Sans cette 3ᵉ condition, une future
      // paire partageant un numéro CAS mais sans token commun ni famille connue
      // serait écartée à tort par le pré-filtre — silencieusement, l'exact
      // contraire du "0 écart" exigé. Sans CAS ni famille : `0.3×lev ≤ 0.3 < 0.60`
      // (SEUIL_MIN), score plafonné, jamais candidat — le pré-filtre est donc bien
      // exact UNE FOIS les 3 conditions réunies. Point de vigilance CDC 8.12
      // conservé : si D-6 (poids `singulariserMot`) ou tout rééquilibrage du
      // profil DOUBLON_CATALOGUE change ces coefficients, ce pré-filtre doit être
      // recalculé — il est lié au profil, pas une heuristique générale.
      const motsGeneriques = this._MOTS_GENERIQUES_EXTERNE;
      const tokensSignificatifs = (nom) => new Set(
        tokenizerMots(nom).filter((t) => !motsGeneriques.has(t) && t.length > 2)
      );
      const tokensParId = new Map(matieres.map((m) => [m.id, tokensSignificatifs(m.nom)]));
      const partagePreFiltre = (m1, m2) => {
        const t1 = tokensParId.get(m1.id);
        const t2 = tokensParId.get(m2.id);
        for (const t of t1) if (t2.has(t)) return true;
        if (m1.famille_olfactive && m1.famille_olfactive === m2.famille_olfactive) return true;
        if (m1.numero_cas && m2.numero_cas && normaliserTexte(m1.numero_cas) === normaliserTexte(m2.numero_cas)) return true;
        return false;
      };

      const pairesTraitees = new Set(
        this.data.alias_candidates
          .filter(c => c.matiere_a_id && c.matiere_b_id)
          .map(c => this._pairKeyAlias(c.matiere_a_id, c.matiere_b_id))
      );

      const rapport = { candidatsCrees: [], ignoresDejaTraites: 0, ignoresScentreeIdIdentique: 0, ignoresBruit: 0 };

      for (let i = 0; i < matieres.length; i++) {
        for (let j = i + 1; j < matieres.length; j++) {
          const m1 = matieres[i];
          const m2 = matieres[j];

          // Déjà liées par une fusion antérieure (hors de ce flux, ou fusion dont
          // l'alias_candidate d'origine a été supprimé) — rien à reproposer.
          if (m1.alias_of_id === m2.id || m2.alias_of_id === m1.id) {
            rapport.ignoresDejaTraites++;
            continue;
          }
          // Même scentree_id : déjà la même fiche référentielle Scentree, pas un
          // "doublon" à fusionner mais littéralement la même matière — hors scope.
          if (m1.scentree_id && m2.scentree_id && m1.scentree_id === m2.scentree_id) {
            rapport.ignoresScentreeIdIdentique++;
            continue;
          }
          const pairKey = this._pairKeyAlias(m1.id, m2.id);
          if (pairesTraitees.has(pairKey)) {
            rapport.ignoresDejaTraites++;
            continue;
          }

          // Pré-filtre G.7 : évite le calcul complet _scoreAliasPaire (lev+token+
          // famille) pour une paire mathématiquement garantie sous SEUIL_MIN.
          if (!partagePreFiltre(m1, m2)) {
            rapport.ignoresBruit++;
            continue;
          }

          const { score, lev, token, famille, cas } = this._scoreAliasPaire(m1, m2);
          if (score < SEUIL_MIN) {
            rapport.ignoresBruit++;
            continue;
          }

          const [canonique, doublon] = this._choisirCanoniqueAlias(m1, m2);
          const confiance = score >= SEUIL_TRES_PROBABLE ? 'tres_probable' : score >= SEUIL_PROBABLE ? 'probable' : 'incertain';

          const candidat = {
            id: genererUUID(),
            matiere_a_id: canonique.id,
            matiere_a_nom: canonique.nom,
            matiere_b_id: doublon.id,
            matiere_b_nom: doublon.nom,
            score_similitude: Math.round(score * 100) / 100,
            raison: this._raisonAliasPaire(m1, m2, lev, token, famille, cas),
            confiance,
            status: 'pending_review',
            created_at: dateISOMaintenant(),
            confirmed_at: null,
            confirmed_by: null,
          };
          this.data.alias_candidates.push(candidat);
          pairesTraitees.add(pairKey);
          rapport.candidatsCrees.push(candidat);
        }
      }

      // `confirmables` (compte des candidats hors confiance
      // "incertain") supprimé : calculé, jamais lu ni retourné dans `rapport`.

      return rapport;
    },

    // ImporterMatieresPremieresAuto()/importerAccordsAuto()
    // et leurs helpers privés supprimés : fetch() de 2 fichiers absents de src/
    // ("liste_matières_premières.txt", "formules_personnelles.txt"), vérifié — 0
    // fichier présent, imports jamais exécutables.

    // Résout automatiquement les ingrédients NON RÉSOLUS de data.accords contre
    // data.matieres_premieres (fuzzy match, cf. _scoreConfianceAlias) :
    //
    // CRITÈRE DE RÉSOLUTION UNIFIÉ sur
    // `!ingredient.matiere_id`. Le filtre était `if (!ingredient.is_alias) return`.
    // Comptage réel : `is_alias` est true sur 35 ingrédients d'accords seulement,
    // dont 8 ont DÉJÀ un matiere_id — la fonction travaillait donc sur 27 items et
    // ignorait les 646 ingrédients bibliothèque non résolus des accords. Le
    // couple flag/is_alias ne reflète pas l'état réel des données (cf. le
    // commentaire de getMatieresNonReferenceesAgregees() dans app.js — le renvoi
    // pointait vers _collecterIngredientsNonResolus(), retirée en 4.6 ; l'argument
    // et la mesure sont identiques, les 2 fonctions retournaient 1513 noms) ; seul
    // `matiere_id` fait foi (schéma des données). Effet du changement : 673 ingrédients
    // entrent dans le périmètre (646 bibliothèque + 27 personnelle) au lieu de 27.
    // `is_alias` continue d'être ÉCRIT (l.397) — le champ n'est pas supprimé du
    // schéma ici, on cesse seulement de s'y fier pour décider ce qui est résolu.
    //
    // NON TRAITÉ ICI (point B.5, hors périmètre de ce prompt) : cette fonction ne
    // parcourt que this.data.accords, jamais this.data.formules — les 3345
    // ingrédients non résolus des formules restent hors de portée, verrou de
    // collection codée en dur (l.381) et non de filtre.
    // - score > 0.95 (excellent) : auto-résout — fixe matiere_id, is_alias=false ;
    // - score entre 0.8 et 0.95 (bon) : crée un alias_candidate pending_review
    //   SANS toucher l'ingrédient (attente confirmation humaine dans le Review
    //   Panel) — matiere_a_id reste null (l'ingrédient n'est pas une matière du
    //   catalogue mais un nom libre saisi dans un accord), et accord_id +
    //   ingredient_index sont ajoutés en plus des champs schéma des données standards pour
    //   que le Review Panel sache quel ingrédient mettre à jour une fois confirmé ;
    // - score < 0.8 : non résolu, journalisé pour review manuel.
    resoudreAliasAccordsAuto() {
      const SEUIL_EXCELLENT = 0.95;
      const SEUIL_BON = 0.8;
      const rapport = { autoResolus: [], aliasCandidatsCrees: [], nonResolus: [] };

      this.data.accords.forEach((accord) => {
        (accord.ingredients || []).forEach((ingredient, idx) => {
          if (ingredient.matiere_id) return;

          const candidats = this._trouverMeilleursCandidatsAlias(ingredient.matiere_nom, this.data.matieres_premieres, 3);
          const meilleur = candidats[0];

          if (!meilleur || meilleur.score < SEUIL_BON) {
            const score = meilleur ? meilleur.score : 0;
            console.warn(`⚠️ Pas de match: ${ingredient.matiere_nom} (accord "${accord.nom}")`);
            rapport.nonResolus.push({ accord: accord.nom, ingredient: ingredient.matiere_nom, score });
            return;
          }

          if (meilleur.score > SEUIL_EXCELLENT) {
            ingredient.matiere_id = meilleur.matiere.id;
            ingredient.is_alias = false;
            ingredient.alias_reason = 'fuzzy_match_confirmed';
            rapport.autoResolus.push({ accord: accord.nom, ingredient: ingredient.matiere_nom, matiere: meilleur.matiere.nom, score: meilleur.score });
            return;
          }

          const candidat = {
            id: genererUUID(),
            matiere_a_id: null,
            matiere_a_nom: ingredient.matiere_nom,
            matiere_b_id: meilleur.matiere.id,
            matiere_b_nom: meilleur.matiere.nom,
            score_similitude: meilleur.score,
            raison: 'levenshtein',
            status: 'pending_review',
            created_at: dateISOMaintenant(),
            confirmed_at: null,
            confirmed_by: null,
            accord_id: accord.id,
            ingredient_index: idx,
            alternatives: candidats.slice(1).map(c => ({ matiere_id: c.matiere.id, nom: c.matiere.nom, score: c.score })),
          };
          this.data.alias_candidates.push(candidat);
          rapport.aliasCandidatsCrees.push(candidat);
        });
      });

      return rapport;
    },

    // Valide un item Formula (accord ou formule) contre schéma des données et data au
    // complet : type/origin valides, cohérence parent_id ↔ version_label, version
    // non orpheline (parent_id résolu dans la même collection), ingredient.matiere_id
    // résolu dans matieres_premieres, pas de poids_g + poids_parts simultanés. Les
    // erreurs référentielles/structurelles vont dans rapport.erreurs (bloquant),
    // les problèmes de qualité de données dans rapport.avertissements (non bloquant).
    _validerCollectionFormulaAuto(cle, rapport) {
      const collection = this.data[cle] || [];
      const idsVus = new Map();

      collection.forEach((item, idx) => {
        if (item.type && !TYPES_FORMULE_VALIDES.includes(item.type)) {
          rapport.erreurs.push(`${cle} "${item.nom}" (index ${idx}) : type invalide "${item.type}".`);
        }
        if (item.origin && !ORIGINES_VALIDES.includes(item.origin)) {
          rapport.erreurs.push(`${cle} "${item.nom}" (index ${idx}) : origin invalide "${item.origin}".`);
        }

        const aParent = item.parent_id != null;
        const aVersionLabel = item.version_label != null;
        if (aParent !== aVersionLabel) {
          rapport.erreurs.push(`${cle} "${item.nom}" : parent_id/version_label incohérents (l'un est renseigné, pas l'autre).`);
        }
        if (aParent && !collection.some(c => c.id === item.parent_id)) {
          rapport.erreurs.push(`${cle} "${item.nom}" : version orpheline, parent_id "${item.parent_id}" introuvable dans ${cle}.`);
        }

        if (item.id) idsVus.set(item.id, (idsVus.get(item.id) || 0) + 1);

        (item.ingredients || []).forEach((ing, ingIdx) => {
          if (ing.matiere_id != null && !this.data.matieres_premieres.some(m => m.id === ing.matiere_id)) {
            rapport.erreurs.push(`${cle} "${item.nom}", ingrédient #${ingIdx} ("${ing.matiere_nom}") : matiere_id "${ing.matiere_id}" introuvable dans matieres_premieres.`);
          }
          if (ing.poids_g != null && ing.poids_parts != null) {
            rapport.avertissements.push(`${cle} "${item.nom}", ingrédient #${ingIdx} ("${ing.matiere_nom}") : poids_g ET poids_parts renseignés simultanément (devrait être l'un ou l'autre).`);
          }
        });
      });

      idsVus.forEach((count, id) => {
        if (count > 1) rapport.erreurs.push(`${cle} dupliqué : id "${id}" apparaît ${count} fois.`);
      });

      // Exactement une version active par lignée (mère + ses versions).
      const groupes = new Map();
      collection.forEach((item) => {
        const racine = item.parent_id || item.id;
        if (!groupes.has(racine)) groupes.set(racine, []);
        groupes.get(racine).push(item);
      });
      groupes.forEach((groupe, racine) => {
        const actives = groupe.filter(i => i.est_version_active === true).length;
        if (actives !== 1) {
          rapport.avertissements.push(`${cle} "${groupe[0].nom}" (lignée ${racine}) : ${actives} version(s) active(s), attendu exactement 1.`);
        }
      });
    },

    // Vérifie l'intégrité de l'ensemble de app.data après les imports des phases
    // 1.1-1.3 : conformité au schéma V2.0 (21 champs matière), cohérence
    // structurelle des accords/formules (type/origin/parent_id↔version_label,
    // versions non orphelines, une seule version active par lignée), références
    // croisées (ingredient.matiere_id → matieres_premieres, parent_id → accords),
    // absence de doublons d'id, et règles métier (archived_alias ↔ alias_of_id,
    // score_similitude ∈ [0,1], pas de poids_g + poids_parts simultanés).
    //
    // Classification : les problèmes référentiels/structurels (id dupliqué,
    // référence cassée, type/origin invalide, cohérence parent_id↔version_label)
    // vont dans rapport.erreurs et bloquent (import FAIL) ; les problèmes de
    // qualité de données récupérables sans casser l'app (aucune version active,
    // score hors intervalle, archived_alias sans alias_of_id, unité ambiguë) vont
    // dans rapport.avertissements et n'empêchent pas de continuer.
    validerIntegriteDataAuto() {
      const rapport = { erreurs: [], avertissements: [], resume: {}, statut: 'ok' };

      // 1 + 3 (matières) : conformité schéma V2.0 (21 champs) + doublons d'id.
      const idsMatieresVus = new Map();
      this.data.matieres_premieres.forEach((m, idx) => {
        const manquants = CHAMPS_MATIERE_V2.filter(champ => !(champ in m));
        if (manquants.length > 0) {
          rapport.erreurs.push(`Matière "${m.nom || '?'}" (index ${idx}) : champs V2.0 manquants [${manquants.join(', ')}].`);
        }
        if (m.id) idsMatieresVus.set(m.id, (idsMatieresVus.get(m.id) || 0) + 1);

        // 4 (logique métier) : archived_alias doit référencer sa matière cible.
        if (m.status === 'archived_alias' && !m.alias_of_id) {
          rapport.avertissements.push(`Matière "${m.nom}" : status="archived_alias" sans alias_of_id renseigné.`);
        }
      });
      idsMatieresVus.forEach((count, id) => {
        if (count > 1) rapport.erreurs.push(`Matière dupliquée : id "${id}" apparaît ${count} fois.`);
      });

      // Les autres champs de l'annexe A (correspondances, alias_of_id,
      // École, origine_ecole) doivent mener à une fiche : une fusion ou un renommage qui en
      // oublierait un est arrêté par ce contrôle (les ingrédients sont contrôlés plus bas).
      if (typeof this._emplacementsIdMatiere === 'function') {
        const idsFiches = new Set(this.data.matieres_premieres.map((m) => m.id));
        this._emplacementsIdMatiere((objet, cle, lieu, porteur) => {
          if (lieu === 'ingredient' || lieu === 'ingredient_biblio') return;
          const id = objet[cle];
          if (id == null || id === '' || idsFiches.has(id)) return;
          const quoi = lieu === 'correspondance' ? `correspondance "${porteur.matiere_a_nom || porteur.id}"`
            : lieu === 'fiche' ? `fiche "${porteur.nom}" (alias_of_id)`
              : `${lieu === 'ecole' ? 'exercice' : 'formule'} "${porteur.titre || porteur.nom || porteur.id}"`;
          rapport.erreurs.push(`Id de matière introuvable : "${id}", cité par ${quoi}.`);
        }, { brouillon: false });
      }

      // 1 + 2 + 3 (accords/formules) : mêmes règles Formula pour les deux collections.
      this._validerCollectionFormulaAuto('accords', rapport);
      this._validerCollectionFormulaAuto('formules', rapport);

      // Unicité des id ENTRE data.json et bibliotheque.json, et
      // dans bibliotheque.json (les doublons propres à data.json sont signalés ci-dessus) :
      // une collision fait résoudre un id vers le mauvais élément (cas Tabac / Tulipe, D6).
      if (this.biblio) {
        const lieux = new Map();
        const noter = (liste, lieu) => (liste || []).forEach((o) => {
          if (!o || !o.id) return;
          if (!lieux.has(o.id)) lieux.set(o.id, []);
          lieux.get(o.id).push(lieu);
        });
        noter(this.data.matieres_premieres, 'data.json/matieres_premieres');
        noter(this.data.accords, 'data.json/accords');
        noter(this.data.formules, 'data.json/formules');
        noter(this.biblio.matieres, 'bibliotheque.json/matieres');
        noter(this.biblio.accords, 'bibliotheque.json/accords');
        noter(this.biblio.formules, 'bibliotheque.json/formules');
        lieux.forEach((l, id) => {
          if (l.length > 1 && l.some((x) => x.startsWith('bibliotheque.json'))) {
            rapport.erreurs.push(`Id "${id}" porté par plusieurs éléments : ${l.join(', ')}.`);
          }
        });
      }

      // 4 (logique métier) : score_similitude des alias_candidates.
      // Un nom « laissé tel quel » (`ignored`) n'a pas de score.
      this.data.alias_candidates.forEach((c, idx) => {
        if (c.status === 'ignored') return;
        if (typeof c.score_similitude !== 'number' || c.score_similitude < 0 || c.score_similitude > 1) {
          rapport.avertissements.push(`alias_candidate index ${idx} : score_similitude (${c.score_similitude}) hors de l'intervalle [0,1].`);
        }
      });

      rapport.resume = {
        matieres: this.data.matieres_premieres.length,
        accords: this.data.accords.length,
        formules: this.data.formules.length,
        alias_candidates: this.data.alias_candidates.length,
      };


      if (rapport.erreurs.length > 0) {
        rapport.statut = 'fail';
      } else if (rapport.avertissements.length > 0) {
        rapport.statut = 'warning';
      } else {
        rapport.statut = 'ok';
      }

      return rapport;
    },

    // Pour chaque mère d'accord (parent_id null) dont aucune version n'a
    // est_version_active=true, active automatiquement une version : celle dont
    // version_label est la plus basse alphabétiquement s'il existe des versions
    // (children avec parent_id = mère.id), sinon la mère elle-même (elle est alors
    // sa propre seule "version"). Corrige aussi les cas invalides (plusieurs
    // versions actives à la fois) en ne gardant que la première la plus basse.
    // Ne touche jamais une lignée (mère + versions) qui a déjà exactement une active,
    // que ce soit une version ou la mère elle-même.
    //
    // Bug corrigé : ne traitait que this.data.accords, laissant les
    // 123 formules de this.data.formules sans version active (
    // 6/7). Même logique appliquée aux deux collections séparément (schéma des données :
    // accords/formules restent deux collections distinctes, jamais mélangées) —
    // le critère de sélection de la version gagnante est inchangé.
    // `cible` optionnelle : par défaut `this.data` (appel manuel
    // depuis la console, comportement historique inchangé), mais peut recevoir un objet
    // data FRAÎCHEMENT NORMALISÉ, pas encore affecté à `this.data`. C'est ce qui permet
    // de brancher la réparation dans _normaliserDataChargee() (app.js), seul point par
    // lequel passent les 4 chemins de chargement — sinon il aurait fallu 4 appels
    // dispersés, donc 4 occasions d'en oublier un.
    fixerVersionsActivesAuto(cible = this.data) {
      const rapport = { corrections: [], erreurs: [] };

      const corrigerCollection = (collection, typeAttendu) => {
        const meres = collection.filter(a => a.type === typeAttendu && !a.parent_id);

        meres.forEach((mere) => {
          const versions = collection.filter(a => a.parent_id === mere.id);
          const groupe = versions.length > 0 ? versions : [mere];

          // ANGLE MORT CORRIGÉ, trouvé en testant la fonction sur
          // des lignées dégradées fabriquées (elle n'avait jamais été exécutée : 0
          // appelant depuis la Phase 6, c'est tout l'objet de D-14).
          // `groupe` vaut `versions` dès qu'une version existe : la MÈRE en est
          // exclue. Une mère restée active en plus d'une version active donnait donc
          // `dejaActives.length === 1` -> sortie anticipée, et la ligne de
          // désactivation de la mère plus bas n'était jamais atteinte. Résultat :
          // 2 actifs dans la lignée, soit exactement l'invariant que cette fonction
          // est censée réparer. Même angle mort que celui corrigé en 6.6 sur
          // definirVersionActive() (getVersions() excluait déjà la mère).
          // Traité AVANT le test de conformité, et séparément : si une version
          // légitimement active existe déjà, on ne doit pas re-désigner un gagnant
          // (le tri par label changerait la version active sans raison) — on se
          // contente de désactiver la mère.
          //
          // La correction ci-dessus désactivait la mère
          // dès qu'une version existait, MÊME quand elle était la seule active de la
          // lignée. Or c'est un état légitime et courant : une version créée par le
          // builder naît inactive (app.js, `est_version_active = !parentId`) et
          // _retablirVersionActive() peut rendre la main à la mère. Au rechargement,
          // la mère était donc désactivée puis la version au plus petit libellé
          // activée à sa place, sans action de l'utilisateur.
          // L'invariant se juge sur la lignée COMPLÈTE (mère + versions), comme dans
          // getLigneeComplete() : exactement une active -> on ne touche à rien.
          const versionsActives = versions.filter(i => i.est_version_active === true);
          const mereActive = mere.est_version_active === true;
          if (versionsActives.length + (mereActive ? 1 : 0) === 1) return;

          // Mère active EN PLUS d'une seule version active (cas 9.4) : on désactive
          // la mère, sans re-désigner de gagnante.
          if (mereActive && versionsActives.length === 1) {
            mere.est_version_active = false;
            rapport.corrections.push({ accord: mere.nom, id: mere.id, version_activee: null, motif: 'mere desactivee (une version est deja active)' });
            return;
          }

          const gagnante = [...groupe].sort((a, b) => {
            const labelA = a.version_label || '';
            const labelB = b.version_label || '';
            return labelA.localeCompare(labelB);
          })[0];

          groupe.forEach(item => { item.est_version_active = (item.id === gagnante.id); });
          // La mère elle-même doit rester inactive dès qu'une version existe.
          if (versions.length > 0) mere.est_version_active = false;

          const description = gagnante.version_label
            ? `version ${gagnante.version_label} définie comme active`
            : `mère définie comme active (aucune version enregistrée)`;
          rapport.corrections.push({ accord: mere.nom, id: mere.id, version_activee: gagnante.version_label || null });
        });
      };

      corrigerCollection(cible.accords || [], 'accord');
      corrigerCollection(cible.formules || [], 'formule');

      // Vérification Iso E Super™ : la matière doit exister dans le catalogue, et
      // les ingrédients qui la référencent (matiere_id="mp-iso-e-super-1") doivent
      // être recensés — que la matière existe ou non, ce sont des références déjà
      // présentes dans les données importées, pas créées ici.
      const ID_ISO_E_SUPER = 'mp-iso-e-super-1';
      const isoESuper = (cible.matieres_premieres || []).find(m => m.id === ID_ISO_E_SUPER);
      const ingredientsReferencants = [];
      [...(cible.accords || []), ...(cible.formules || [])].forEach((item) => {
        (item.ingredients || []).forEach((ing) => {
          if (ing.matiere_id === ID_ISO_E_SUPER) {
            ingredientsReferencants.push({ accord: item.nom, version_label: item.version_label || null });
          }
        });
      });

      // 2 `if(){} else{}` à branche vide fusionnés en 1 seul garde.
      // Comportement identique (vérifié par table de vérité sur les 3 combinaisons
      // isoESuper×longueur) : les 2 conditions originales se réduisaient TOUTES
      // DEUX à `!isoESuper` — le 2e message était déjà gardé par le même
      // `if (!isoESuper)` imbriqué dans son `else`, la longueur n'intervenait dans
      // aucune branche réellement empruntée.
      if (!isoESuper) {
        rapport.erreurs.push(`Iso E Super™ (${ID_ISO_E_SUPER}) absent de matieres_premieres.`);
        rapport.erreurs.push(`${ingredientsReferencants.length} ingrédient(s) référencent ${ID_ISO_E_SUPER} mais la matière est absente du catalogue.`);
      }

      rapport.iso_e_super = { present: !!isoESuper, ingredients_referencants: ingredientsReferencants };

      return rapport;
    },

    // Filtre le jugement olfactif ENTRANT d'un ingrédient
    // (D-5) : seules les valeurs de l'énumération olfactive (schéma des données) sont
    // conservées, une valeur technique héritée (ex. `fuzzy_match_poor`) est
    // abandonnée. `'ok'` reste ambigu par nature (vrai jugement ou reliquat d'un
    // ancien marqueur technique) mais conservé : il appartient à l'énumération —
    // sans effet en pratique, 0 `flag` non nul trouvé sur les 4145 ingrédients
    // réels au dry-run D-3. CONSOMMATRICE RÉELLE : confirmerConversionEcole()
    // (school.js) — conversion École→Studio, chemin vivant. Les 2 autres
    // consommateurs (import batch accords/externes) ont été retirés avec le reste
    // imports jamais
    // exécutables) ; celle-ci ne l'était pas, gardée intacte.
    _flagOlfactifEntrant(ing) {
      return ['ok', 'trop_fort', 'trop_faible'].includes(ing && ing.flag) ? ing.flag : null;
    },

    // ImporterExternesAuto() et ses helpers privés
    // (_normaliserIngredientExterneAuto/_validerItemExterneImportAuto/
    // _normaliserDocumentExterneAuto/_journaliserRapportExternesAuto/
    // _indexerCorrespondancesConfirmeesAuto) supprimés : fetch("formules_accords_externes.json"),
    // fichier absent de src/ (vérifié), jamais exécutable. _flagOlfactifEntrant()
    // ci-dessus, seule fonction partagée avec du code vivant, conservée.


    // v7.0.0 (refonte D-3) — synchroniserFamillesScentreeOfficiellesAuto() SUPPRIMEE :
    // migration one-shot PHASE 3.1d, seul appelant de migrerFamillesScentree17Auto()
    // (app.js, supprimee avec les champs scentree_family_principal/scentree_subcategory
    // quelle ecrivait). Elle rechargeait aussi data.categories, DEPRECIE (schéma des données).
  };
}
