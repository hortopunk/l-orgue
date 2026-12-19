// bibliotheque.js — L'Orgue, chantier « iv. bibliothèque »
//
// Second fichier de données, `data/bibliotheque.json` (schéma des données) : références de
// matières (§1bis) et formules / accords externes (`origin:"bibliotheque"`). Décision
// L'auteur : séparer autant que possible les données personnelles
// (data.json, irremplaçables) des données externes (reconstructibles depuis sources/).
//
// Même modèle que school.js : ces méthodes sont fusionnées dans l'objet Alpine
// orgueApp() (app.js, fin de fonction). Différence de fond avec l'École : l'état
// `this.biblio` est SÉPARÉ de `this.data` — son propre chargement (GET /api/bibliotheque),
// sa propre sauvegarde automatique (son `$watch`, sa révision, son debounce), et son
// état dans l'indicateur de sauvegarde existant (`sauvegardeBiblio`, combiné avec
// `sauvegarde` par etatSauvegardeAffiche(), app.js). Une modification de la
// bibliothèque n'écrit jamais data.json, et l'inverse.
//
// B.1a : la bibliothèque existe techniquement, VIDE, sans rien de visible. Migration,
// résolution des ingrédients et écrans viennent aux blocs suivants (B.1b à B.5).

// Forme vide d'une bibliothèque (schéma des données). Une nouvelle fonction à chaque appel :
// les tableaux ne doivent jamais être partagés par référence entre deux états.
// Clé localStorage de la copie de secours de la
// bibliothèque (celle de data.json : AUTOSAVE_KEY, app.js).
const AUTOSAVE_BIBLIO_KEY = 'formulation_autosave_bibliotheque';

function bibliothequeVide() {
  return {
    version: VERSION_DONNEES,
    matieres: [],
    accords: [],
    formules: [],
    meta: { modifie_le: null, source: '', note: '' },
  };
}

function bibliothequeMethods() {
  return {
    // =========================================================================
    // ÉTAT
    // =========================================================================
    biblio: bibliothequeVide(),
    // Vrai seulement après un GET /api/bibliotheque réussi : tant qu'il est faux, aucune
    // écriture n'est tentée (une bibliothèque non chargée écraserait le fichier réel).
    biblioChargee: false,
    // État de sauvegarde PROPRE à bibliotheque.json, mêmes valeurs que `sauvegarde.etat`
    // (app.js) : enregistre | en_attente | en_cours | echec | conflit | suspendu.
    // `copieSecours` : une copie des modifications non
    // écrites est gardée dans le navigateur (cf. _garderCopieSecoursBibliotheque).
    sauvegardeBiblio: { etat: 'enregistre', copieSecours: false },
    // Révision (SHA-1, launcher) de bibliotheque.json sur laquelle repose `biblio` : même
    // contrôle que `_revisionDisque` pour data.json (409 si le fichier a changé). null =
    // fichier pas encore créé : le premier POST part sans `base` et le crée.
    _revisionBiblio: null,
    // Révision qu'aura bibliotheque.json si l'envoi de fermeture d'onglet aboutit.
    _revisionFermetureBiblio: null,
    _biblioInitialLoadDone: false,
    _biblioSuppressAutosaveOnce: false,
    _biblioAutosaveTimer: null,
    _biblioReessaiTimer: null,
    _biblioSauvegardeEnCours: false,
    _biblioSauvegardeRedemandee: false,
    // Volume au chargement (références + accords + formules) : garde-fou de chute, même
    // principe que detecterChuteVolumeSuspecte() pour data.json.
    _biblioVolumeChargement: 0,
    // B.3 — réglages de l'écran iv. Formules (`biblio_formules`), propres à la bibliothèque :
    // même forme que `formules` (app.js) pour les champs que lit _collectionFiltrée(), afin
    // que ii. et iv. gardent chacun leur onglet, leur tri et leur recherche. Seul `activeTab`
    // est mémorisé (sauvegarderTogglesUI, app.js), comme pour ii.
    biblioFormules: {
      activeTab: 'accords',      // 'accords' | 'formules' | null (neutre, Switch cas C)
      filtreStatut: {},
      filtreFamille: {},
      searchText: '',
      sortBy: 'modifie_le',
      sortDesc: true,
    },
    // B.4 — réglages de l'écran iv. Matières (`biblio_matieres`) : même forme que
    // `matieres` (app.js) pour les champs que lit matieresFiltrees(), plus le Switch cas D
    // « En stock / Pas en stock » (DESIGN §5.10ter), les deux actifs par défaut.
    // Fenêtre « Ajouter à mon stock » (DESIGN §5.10ter).
    miseEnStock: { ouverte: false, refId: null, nom: '', manquants: [], famille: '' },

    biblioMatieres: {
      searchText: '',
      filtresFamily: {},
      filtresTags: {},
      filtresOdorStrength: {},
      filtresOdorType: {},
      sortBy: 'nom',
      sortDesc: false,
      filtreStock: { stock: true, bibliotheque: true },
    },

    // =========================================================================
    // DÉMARRAGE — appelé une fois par init() (app.js)
    // =========================================================================
    _initBibliotheque() {
      // Même mécanique que `$watch('data')` (app.js#init) : les mutations du chargement
      // lui-même sont ignorées, puis toute mutation profonde réarme le debounce.
      this.$watch('biblio', () => {
        // B.2 — les lectures mémoïsées (8.6) dépendent aussi de `biblio` : même compteur
        // que `data`, incrémenté avant les gardes d'autosave (comme dans app.js#init).
        this._versionData++;
        if (!this._biblioInitialLoadDone) {
          this._biblioSuppressAutosaveOnce = false;
          return;
        }
        if (this._biblioSuppressAutosaveOnce) {
          this._biblioSuppressAutosaveOnce = false;
          return;
        }
        this._declencherAutosaveBibliotheque();
      }, { deep: true });
      this.chargerBibliotheque();
    },

    // =========================================================================
    // NORMALISATION (schéma des données, §1bis)
    // =========================================================================
    // Point unique par lequel passe tout contenu de bibliotheque.json chargé. Estampille
    // VERSION_DONNEES (même règle que _normaliserDataChargee) ; les formules / accords
    // passent par le même _normaliserFormula() que data.json, avec `origin` forcé à
    // "bibliotheque" (SCHEMA §6bis : ce fichier ne contient que des externes).
    _normaliserBibliotheque(donnees) {
      const source = donnees && typeof donnees === 'object' && !Array.isArray(donnees) ? donnees : {};
      const externe = (f) => ({ ...this._normaliserFormula(f), origin: 'bibliotheque' });
      const normalisee = {
        version: VERSION_DONNEES,
        matieres: Array.isArray(source.matieres)
          ? source.matieres.map((r) => this._normaliserReference(r))
          : [],
        accords: Array.isArray(source.accords) ? source.accords.map(externe) : [],
        formules: Array.isArray(source.formules) ? source.formules.map(externe) : [],
        meta: this._normaliserMeta(source.meta),
      };
      // B.2 — même filet que _normaliserDataChargee() : « 1 seule
      // version active par lignée », appliqué aux lignées externes.
      this.fixerVersionsActivesAuto(normalisee);
      return normalisee;
    },

    // DÉFINITION UNIQUE d'une référence valide (`ReferenceMatiere`, schéma des données).
    // Une référence a le format d'une matière du stock, champ
    // pour champ : elle passe par le même _normaliserMatiere() (app.js), puis les champs
    // d'achat sont remis VIDES s'ils l'étaient (jamais de dilution « 10% » ni de coût 0
    // fabriqués, SCHEMA §1bis) et le renvoi `reference_id`, sans objet ici, vaut null.
    _normaliserReference(r) {
      const source = r && typeof r === 'object' ? r : {};
      return {
        ...this._normaliserMatiere({ ...source, id: source.id || genererId('ref'), reference_id: null }),
        fournisseur: source.fournisseur || '',
        dilution: source.dilution || '',
        cout_par_gramme: source.cout_par_gramme ?? null,
        quantite_totale_g: source.quantite_totale_g ?? null,
        reference_id: null,
      };
    },

    // =========================================================================
    // CHARGEMENT — GET /api/bibliotheque
    // =========================================================================
    // Fichier absent : le launcher répond une bibliothèque vide valide (sans révision).
    // Échec (launcher antérieur, réseau) : la bibliothèque reste vide et NON chargée,
    // aucune écriture ne sera tentée ; l'application démarre normalement (data.json ne
    // dépend pas de ce fichier). Signalé en console seulement : rien n'est encore
    // visible de la bibliothèque à l'écran (B.1a).
    async chargerBibliotheque() {
      try {
        const reponse = await fetch('/api/bibliotheque');
        if (!reponse.ok) throw new Error(`Réponse HTTP ${reponse.status}`);
        this._revisionBiblio = reponse.headers.get('X-Revision');
        const json = await reponse.json();
        this._biblioSuppressAutosaveOnce = true;
        this.biblio = this._normaliserBibliotheque(json);
        this._biblioVolumeChargement = this._volumeBibliotheque(this.biblio);
        this.biblioChargee = true;
        this.sauvegardeBiblio.etat = 'enregistre';
        // Une copie de secours laissée par un conflit
        // (cet onglet ou une session précédente) reste proposée après le chargement.
        this.sauvegardeBiblio.copieSecours = !!this.copieSecoursBibliotheque();
        // Même raison que chargerDepuisServeur() (app.js) : setTimeout plutôt que
        // $nextTick, pour passer après les effets réactifs de cette assignation.
        setTimeout(() => { this._biblioInitialLoadDone = true; }, 0);
      } catch (err) {
        console.warn(`[bibliotheque] Chargement de bibliotheque.json impossible (${err.message}) : bibliothèque vide, aucune écriture.`);
        this.biblioChargee = false;
        this._biblioInitialLoadDone = true;
      }
    },

    _volumeBibliotheque(b) {
      return (b.matieres || []).length + (b.accords || []).length + (b.formules || []).length;
    },

    // =========================================================================
    // SAUVEGARDE — POST /api/bibliotheque
    // =========================================================================
    // Même debounce de 4 s que data.json, timer distinct.
    _declencherAutosaveBibliotheque() {
      if (!this.biblioChargee) return;
      clearTimeout(this._biblioAutosaveTimer);
      clearTimeout(this._biblioReessaiTimer);
      this._biblioReessaiTimer = null;
      this.sauvegardeBiblio.etat = 'en_attente';
      this._biblioAutosaveTimer = setTimeout(() => {
        this._biblioAutosaveTimer = null;
        this.sauvegarderBibliotheque();
      }, 4000);
    },

    _urlEcritureBibliotheque() {
      return this._revisionBiblio
        ? `/api/bibliotheque?base=${encodeURIComponent(this._revisionBiblio)}`
        : '/api/bibliotheque';
    },

    // Même règle que _construirePayloadSauvegarde() : la date d'écriture est
    // portée par le payload, jamais par l'état (une mutation relancerait le $watch).
    _construirePayloadBibliotheque() {
      return { ...this.biblio, meta: { ...this.biblio.meta, modifie_le: dateISOMaintenant() } };
    },

    async sauvegarderBibliotheque() {
      if (!this.biblioChargee) return;
      if (this._biblioSauvegardeEnCours) { this._biblioSauvegardeRedemandee = true; return; }
      // Garde-fou de chute : une bibliothèque chargée non
      // vide qui se retrouve entièrement vide en mémoire n'est jamais écrite.
      if (this._biblioVolumeChargement > 0 && this._volumeBibliotheque(this.biblio) === 0) {
        this.sauvegardeBiblio.etat = 'suspendu';
        return;
      }
      this._biblioSauvegardeEnCours = true;
      this.sauvegardeBiblio.etat = 'en_cours';
      try {
        const reponse = await fetch(this._urlEcritureBibliotheque(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this._construirePayloadBibliotheque()),
        });
        // bibliotheque.json modifié ailleurs depuis le chargement : rien n'est écrit, pas
        // de nouvel essai (il échouerait pareil).
        // La seule issue était « Rechargez la page »,
        // donc la perte de tout ce qui avait été fait dans cet onglet (un import de 20
        // références, par exemple). Même filet que pour data.json : une copie de secours
        // part aussitôt dans le navigateur, et le bandeau de conflit (index.html) propose
        // de télécharger la version en mémoire avant de recharger celle du disque.
        if (reponse.status === 409) {
          // Faux conflit après une fermeture d'onglet annulée : même
          // reconnaissance que pour data.json (sauvegarderServeur, utils.js).
          const revisionFermeture = this._revisionFermetureBiblio;
          this._revisionFermetureBiblio = null;
          if (revisionFermeture && await revisionSurDisque('/api/bibliotheque') === revisionFermeture) {
            this._revisionBiblio = revisionFermeture;
            this._biblioSauvegardeRedemandee = true;
            return;
          }
          this.sauvegardeBiblio.etat = 'conflit';
          this._garderCopieSecoursBibliotheque();
          return;
        }
        // 423 (version plus récente sur le disque, ou lecture seule) :
        // rien n'est écrit, pas de nouvel essai ; la copie de secours garde le travail.
        if (reponse.status === 423) {
          console.warn('[bibliotheque] Écriture de bibliotheque.json refusée (version plus récente sur le disque, ou lecture seule).');
          this.sauvegardeBiblio.etat = 'echec';
          this._garderCopieSecoursBibliotheque();
          return;
        }
        if (!reponse.ok) throw new Error(`Réponse HTTP ${reponse.status}`);
        try {
          const retour = await reponse.json();
          if (retour && retour.revision) this._revisionBiblio = retour.revision;
        } catch (err) {
          // Corps illisible : la révision reste inconnue.
        }
        this._biblioVolumeChargement = this._volumeBibliotheque(this.biblio);
        this.sauvegardeBiblio.etat = this._biblioAutosaveTimer ? 'en_attente' : 'enregistre';
      } catch (err) {
        console.warn(`[bibliotheque] Échec de la sauvegarde de bibliotheque.json (${err.message}).`);
        this.sauvegardeBiblio.etat = 'echec';
        // Nouvel essai unique à 15 s ; toute nouvelle
        // modification relance de toute façon le debounce.
        this._biblioReessaiTimer = setTimeout(() => {
          this._biblioReessaiTimer = null;
          this.sauvegarderBibliotheque();
        }, 15000);
      } finally {
        this._biblioSauvegardeEnCours = false;
        if (this._biblioSauvegardeRedemandee) {
          this._biblioSauvegardeRedemandee = false;
          this.sauvegarderBibliotheque();
        }
      }
    },

    // -------------------------------------------------------------------------
    // Issues de secours d'un conflit d'écriture
    // -------------------------------------------------------------------------

    // Bouton « Télécharger ma bibliothèque » : la version EN MÉMOIRE, modifications non
    // écrites comprises, sans toucher à l'état (même payload que l'écriture).
    telechargerBibliotheque() {
      telechargerJSON(this._construirePayloadBibliotheque(), 'bibliotheque.json');
    },

    // Copie de secours dans le navigateur (clé propre, distincte de celle de data.json).
    // @returns {boolean} vrai si la copie est écrite
    _garderCopieSecoursBibliotheque() {
      if (this.base && this.base.sansBase) return false;
      try {
        localStorage.setItem(AUTOSAVE_BIBLIO_KEY, JSON.stringify({ biblio: this._construirePayloadBibliotheque(), timestamp: dateISOMaintenant() }));
        this.sauvegardeBiblio.copieSecours = true;
      } catch (err) {
        // Stockage plein ou bloqué : le téléchargement reste la seule issue, et
        // rechargerBibliothequeApresConflit() le dit avant de recharger.
        this.sauvegardeBiblio.copieSecours = false;
      }
      return this.sauvegardeBiblio.copieSecours;
    },

    // @returns {{ biblio: Object, timestamp: string }|null}
    copieSecoursBibliotheque() {
      try {
        const copie = JSON.parse(localStorage.getItem(AUTOSAVE_BIBLIO_KEY));
        return copie && copie.biblio && Array.isArray(copie.biblio.matieres) ? copie : null;
      } catch (err) {
        return null;
      }
    },

    telechargerCopieSecoursBibliotheque() {
      const copie = this.copieSecoursBibliotheque();
      if (copie) telechargerJSON(copie.biblio, 'bibliotheque_copie_de_secours.json');
    },

    effacerCopieSecoursBibliotheque() {
      try { localStorage.removeItem(AUTOSAVE_BIBLIO_KEY); } catch (err) { /* stockage bloqué : rien à effacer */ }
      this.sauvegardeBiblio.copieSecours = false;
    },

    // Bouton « Recharger bibliotheque.json » du bandeau de conflit : la version du disque
    // remplace celle de cet onglet. La copie de secours est refaite juste avant (elle
    // reste téléchargeable après le rechargement) ; si elle est impossible, la
    // confirmation dit que les modifications seront perdues.
    async rechargerBibliothequeApresConflit() {
      if (this.sauvegardeBiblio.etat !== 'conflit') return;
      const gardee = this._garderCopieSecoursBibliotheque();
      const question = gardee
        ? 'Recharger bibliotheque.json ? Les modifications de la bibliothèque faites dans cet onglet ne seront pas écrites ; une copie de secours en est gardée dans ce navigateur, téléchargeable ensuite.'
        : 'Recharger bibliotheque.json ? La copie de secours du navigateur est indisponible : les modifications de la bibliothèque faites dans cet onglet seront perdues. « Télécharger ma bibliothèque » permet d\'en garder une copie avant.';
      if (!confirm(question)) return;
      clearTimeout(this._biblioAutosaveTimer);
      this._biblioAutosaveTimer = null;
      await this.chargerBibliotheque();
    },

    // Fermeture d'onglet (beforeunload, app.js) : des modifications de la bibliothèque
    // sont-elles encore hors du disque ? (conflit compris : rien n'est envoyé, mais
    // l'avertissement natif doit prévenir, comme pour data.json.)
    _bibliothequeEnAttente() {
      return this.biblioChargee && (!!this._biblioAutosaveTimer || this._biblioSauvegardeEnCours
        || this.sauvegardeBiblio.etat === 'echec' || this.sauvegardeBiblio.etat === 'conflit');
    },

    // Même filet que PHASE 1.8 pour data.json : sendBeacon (plafonné à ~64 Ko par le
    // navigateur, échec silencieux au-delà), repli fetch keepalive. Jamais en conflit ni
    // en suspension : ces deux états refusent précisément d'écrire.
    _envoyerBibliothequeFermeture() {
      const etat = this.sauvegardeBiblio.etat;
      if (etat === 'conflit' || etat === 'suspendu') return;
      const body = JSON.stringify(this._construirePayloadBibliotheque());
      empreinteSHA1(body).then((revision) => { this._revisionFermetureBiblio = revision; });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(this._urlEcritureBibliotheque(), new Blob([body], { type: 'application/json' }));
      } else {
        fetch(this._urlEcritureBibliotheque(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true,
        });
      }
    },

    // =========================================================================
    // ACCÈS — les deux fichiers ensemble (B.2)
    // =========================================================================
    // Toutes les formules et tous les accords, personnels (data) puis externes (biblio).
    // Les appels qui ÉCRIVENT dans des ingrédients (correspondance, fusion) restent sur
    // `data` : un externe n'est jamais modifié (SCHEMA §6bis règle 3).
    _toutesFormules() {
      return [...this.data.accords, ...this.data.formules, ...this.biblio.accords, ...this.biblio.formules];
    },

    // B.3 — formules et accords « mères » externes : source de iv. Formules, pendant de
    // getFormulesPrincipales() / getAccordsPrincipaux() (app.js), qui ne lisent plus que `data`.
    getFormulesExternesPrincipales() {
      return this.biblio.formules.filter((f) => !f.parent_id);
    },

    getAccordsExternesPrincipaux() {
      return this.biblio.accords.filter((a) => !a.parent_id);
    },

    // Copies personnelles d'un externe : recalculées depuis `duplique_de_id` (data.json),
    // `duplique_vers_ids` n'étant plus stocké sur l'externe (SCHEMA §6bis règle 1).
    getCopiesPersonnelles(externeId) {
      return [...this.data.accords, ...this.data.formules].filter((f) => f.duplique_de_id === externeId);
    },

    // =========================================================================
    // RÉFÉRENCES — iv. Matières et fiche en mode référence (B.4, DESIGN §5.10ter)
    // =========================================================================
    getReferenceById(id) {
      return this.biblio.matieres.find((r) => r.id === id) || null;
    },

    // Une référence se reconnaît à son préfixe d'id (`ref-`, genererId('ref'), SCHEMA §1bis),
    // comme les rôles (`role-`) : aucune matière du stock ne le porte.
    estReference(m) {
      return Boolean(m && typeof m.id === 'string' && m.id.startsWith('ref-'));
    },

    _matiereOuReference(id) {
      if (typeof id === 'string' && id.startsWith('ref-')) return this.getReferenceById(id);
      return this.getMatiereById(id);
    },

    // Ce que montre la fiche matière, dans ses deux modes (un seul gabarit, décision 6).
    matiereFiche() {
      return this._matiereOuReference(this.matieres.detailId);
    },

    estFicheReference() {
      return this.currentScreen === 'biblio_matiere_detail';
    },

    // i. et iv. Matières partagent l'écran liste (comme ii. / iv. Formules en B.3).
    estListeBibliothequeMatieres() {
      return this.currentScreen === 'biblio_matieres';
    },

    etatListeMatieres() {
      return this.estListeBibliothequeMatieres() ? this.biblioMatieres : this.matieres;
    },

    // Source de la liste : i. = le stock (hors fiches archivées par fusion) ; iv. = le
    // stock ET les références (décision 4ter). Une matière déménagée a quitté la
    // bibliothèque : elle n'apparaît qu'une fois (SCHEMA §6bis, vue iv. Matières).
    sourceListeMatieres() {
      const stock = this.getMatieresByStatus('active');
      return this.estListeBibliothequeMatieres() ? [...stock, ...this.biblio.matieres] : stock;
    },

    // Switch cas D (DESIGN §5.1ter) : un clic isole l'option cliquée.
    basculerFiltreStock(cle) {
      this.biblioMatieres.filtreStock = { stock: cle === 'stock', bibliotheque: cle === 'bibliotheque' };
    },

    // Utilisations des références par les ingrédients de TOUTES les formules (personnelles
    // et externes), lues par resoudreIngredient() : lien posé ou correspondance nom →
    // référence. Mémoïsé (8.6). Par référence : formules distinctes, occurrences, et noms
    // externes rencontrés (avec le type de lien de leur correspondance).
    _indexUtilisationsReferences() {
      return this._memoParVersion('utilisationsReferences', () => {
        const index = new Map();
        this._toutesFormules().forEach((f) => (f.ingredients || []).forEach((ing) => {
          const r = this.resoudreIngredient(ing);
          if (r.etat !== 'bibliotheque') return;
          let u = index.get(r.reference.id);
          if (!u) {
            u = { formules: new Set(), occurrences: 0, noms: new Map() };
            index.set(r.reference.id, u);
          }
          u.formules.add(f.id);
          u.occurrences++;
          // Noms regroupés sans casse ni accents (même clé que les correspondances,
          // _indexCorrespondances) ; la première graphie rencontrée est affichée.
          const nom = ing.original_reference || ing.matiere_nom || '';
          const cle = normaliserTexte(nom);
          const n = u.noms.get(cle) || { nom, occurrences: 0, equivalence: false };
          n.occurrences++;
          if (r.correspondance && r.correspondance.type_lien === 'equivalence') n.equivalence = true;
          u.noms.set(cle, n);
        }));
        // B.6 (DESIGN §5.10ter) — une correspondance dont le nom n'est cité par aucun
        // ingrédient reste une décision de l'auteur : son nom s'affiche, à 0 occurrence.
        const correspondances = this._indexCorrespondances();
        correspondances.forEach((c, cle) => {
          if (!c.reference_b_id || !this.getReferenceById(c.reference_b_id)) return;
          let u = index.get(c.reference_b_id);
          if (!u) {
            u = { formules: new Set(), occurrences: 0, noms: new Map() };
            index.set(c.reference_b_id, u);
          }
          if (!u.noms.has(cle)) {
            u.noms.set(cle, { nom: c.matiere_a_nom, occurrences: 0, equivalence: c.type_lien === 'equivalence' });
          }
        });
        return index;
      });
    },

    // { nbFormules, occurrences, noms: [{ nom, occurrences, equivalence }] } (plus cités d'abord).
    utilisationsReference(id) {
      const u = this._indexUtilisationsReferences().get(id);
      if (!u) return { nbFormules: 0, occurrences: 0, noms: [] };
      return {
        nbFormules: u.formules.size,
        occurrences: u.occurrences,
        noms: [...u.noms.values()].sort((a, b) => b.occurrences - a.occurrences || a.nom.localeCompare(b.nom, 'fr')),
      };
    },

    // B.5 — ouverte par « Voir la fiche » d'une ligne de fiche formule, la fiche de la
    // référence y ramène (DESIGN §5.10ter) ; sinon retour à iv. Matières.
    ouvrirDetailReference(id) {
      this.matieres.listeOrigine = this.currentScreen === 'formule_detail' ? 'formule_detail' : 'biblio_matieres';
      this._reinitialiserFicheMatiere(id);
      this.currentScreen = 'biblio_matiere_detail';
    },

    // =========================================================================
    // ÉDITEUR — choix d'une matière en deux groupes (B.5, DESIGN §5.10ter)
    // =========================================================================
    // Second groupe du sélecteur : les références dont le nom (ou un nom commercial)
    // contient la saisie, hors celles déjà dans la formule. Le stock passe toujours
    // en premier (builderIngredientsAutocomplete, app.js).
    builderReferencesAutocomplete() {
      const q = normaliserTexte(this.builder.ingredientSearchText || '');
      if (!q) return [];
      const dejaAjoutees = new Set(this.builder.ingredients.map((i) => i.reference_id).filter(Boolean));
      return this.biblio.matieres
        .filter((r) => !dejaAjoutees.has(r.id)
          && [r.nom, ...aliasDeMatiere(r)].some((n) => normaliserTexte(n || '').includes(q)))
        .slice(0, 8);
    },

    // Une référence ajoutée à une formule personnelle reçoit `reference_id` (décision 5,
    // SCHEMA §6bis) : elle se résout « bibliothèque », puis « en stock » le jour où elle
    // déménage (renvoi), sans toucher à l'ingrédient.
    builderAjouterReference(refId) {
      const reference = this.getReferenceById(refId);
      if (!reference) return;
      this.builderAjouterIngredient(null, null);
      const ing = this.builder.ingredients[this.builder.ingredients.length - 1];
      ing.matiere_nom = reference.nom;
      ing.reference_id = reference.id;
    },

    // Carte de iv. : une matière du stock ouvre sa fiche de i., une référence la sienne.
    ouvrirCarteMatiere(m) {
      if (this.estReference(m)) this.ouvrirDetailReference(m.id);
      else this.ouvrirDetailMatiere(m.id);
    },

    // « + Ajouter » de iv. (même modale que i., DESIGN §5.10ter) : la référence naît vide de
    // tout achat, puis sa fiche s'ouvre pour la suite (fiche technique, pré-remplissage).
    // Rien n'est créé tant que bibliotheque.json n'est pas chargé (aucune écriture possible).
    ajouterReference(form) {
      if (!this.biblioChargee) return;
      const maintenant = dateISOMaintenant();
      const reference = this._normaliserReference({
        nom: (form.nom || '').trim(),
        famille_olfactive: form.famille_olfactive || null,
        fournisseurs_connus: (form.fournisseursText || '').split(',').map((t) => t.trim()).filter(Boolean),
        id: genererId('ref'),
        cree_le: maintenant,
        modifie_le: maintenant,
      });
      this.biblio.matieres.push(reference);
      this.matieres.showModalAjouter = false;
      this.matieres.newMatiereForm = {};
      this.ouvrirDetailReference(reference.id);
    },

    modifierReference(id, changements) {
      const r = this.getReferenceById(id);
      if (r) Object.assign(r, changements, { modifie_le: dateISOMaintenant() });
    },

    // Pendant de _construireChangementsBaseDepuisForm() (app.js) pour l'en-tête d'une
    // référence : jamais de champ d'achat (SCHEMA §1bis). Une source sans nom ni adresse
    // est ignorée ; une source nouvelle est datée du jour.
    _construireChangementsReferenceDepuisForm(form) {
      const aujourdhui = new Date().toISOString().split('T')[0];
      return {
        nom: form.nom,
        famille_olfactive: form.famille_olfactive || null,
        notes: form.notes,
        limite_ifra_pct: nombreBorne(form.limite_ifra_pct, 0, 100, null),
        tags: (form.tagsText || '').split(',').map((t) => t.trim()).filter(Boolean),
        fournisseurs_connus: (form.fournisseursText || '').split(',').map((t) => t.trim()).filter(Boolean),
        sources: (form.sources || [])
          .map((src) => ({ nom: (src.nom || '').trim(), url: (src.url || '').trim() || null, date: src.date || aujourdhui }))
          .filter((src) => src.nom || src.url),
      };
    },

    ajouterSourceReference() {
      this.matieres.baseForm.sources.push({ nom: '', url: '', date: null });
    },

    retirerSourceReference(idx) {
      this.matieres.baseForm.sources.splice(idx, 1);
    },

    // Suppression d'une référence (B.4, tâche 5) : refusée tant qu'un ingrédient la cite
    // (la phrase s'affiche à côté du bouton) ; sinon immédiate, avec « Annuler » 8 s
    // (mécanique des suppressions annulables, PASSE C mouvement).
    supprimerReference(id) {
      const idx = this.biblio.matieres.findIndex((r) => r.id === id);
      if (idx === -1) return;
      const reference = this.biblio.matieres[idx];
      const { occurrences } = this.utilisationsReference(id);
      if (occurrences > 0) {
        this.matieres.suppressionRefusee = `Utilisée par ${occurrences} ingrédient${occurrences > 1 ? 's' : ''} : suppression impossible.`;
        return;
      }
      this.biblio.matieres.splice(idx, 1);
      this.fermerDetailMatiere();
      this.afficherToastAnnulation(`« ${reference.nom} » supprimée de la bibliothèque.`, () => {
        const liste = this.biblio.matieres;
        liste.splice(Math.min(idx, liste.length), 0, reference);
      });
    },

    // « Ajouter à mon stock » = DÉMÉNAGEMENT (SCHEMA §1bis, décision 4bis) :
    //   1. copie telle quelle dans data.matieres_premieres : nouvel uuid, renvoi
    //      `reference_id` = l'id `ref-` d'origine, champs d'achat vides ;
    //   2. retrait de bibliotheque.json ;
    //   3. ouverture de sa fiche dans i. (l'achat s'y remplit), « Annuler » 8 s.
    // Refusé si bibliotheque.json n'est pas chargé : le retrait ne serait jamais écrit et
    // la matière existerait aux deux endroits.
    // `famille` : choisie dans la fenêtre de mise en stock ; ne touche que la matière créée,
    // « Annuler » rend donc la référence telle qu'elle était.
    ajouterAMonStock(refId, famille = null) {
      if (!this.biblioChargee) return;
      const idx = this.biblio.matieres.findIndex((r) => r.id === refId);
      if (idx === -1) return;
      const reference = this.biblio.matieres[idx];
      const origine = this.matieres.listeOrigine;
      const matiere = this._normaliserMatiere({
        ...JSON.parse(JSON.stringify(reference)),
        ...(famille ? { famille_olfactive: famille } : {}),
        id: genererUUID(),
        reference_id: reference.id,
        modifie_le: dateISOMaintenant(),
      });
      // Les correspondances EXACTES vers cette
      // référence deviennent des alias de la nouvelle fiche, puis sont retirées ; les
      // équivalences restent (cible suivie par le renvoi). Un nom porté par une autre
      // matière n'est pas écrit et sa correspondance reste (résolue par le renvoi).
      // Calculé avant le déménagement : la référence porte encore ses noms.
      const nomsFiche = new Set([matiere.nom, ...aliasDeMatiere(matiere)].map((n) => normaliserTexte(n)));
      const versees = [];
      this.nomsCorrespondancesExactesReference(reference.id).forEach((c) => {
        const cle = normaliserTexte(c.matiere_a_nom);
        if (!cle || !this.nomLibrePour(c.matiere_a_nom, reference)) return;
        if (!nomsFiche.has(cle)) {
          matiere.alias = [...(Array.isArray(matiere.alias) ? matiere.alias : []), String(c.matiere_a_nom).trim()];
          nomsFiche.add(cle);
        }
        versees.push({ correspondance: c, index: this.data.alias_candidates.indexOf(c) });
      });
      this.data.alias_candidates = this.data.alias_candidates.filter((c) => !versees.some((v) => v.correspondance === c));
      this.data.matieres_premieres.push(matiere);
      this.biblio.matieres.splice(idx, 1);
      this.ouvrirDetailMatiere(matiere.id);
      // B.5 — venue d'une fiche formule (« Voir la fiche »), la fiche de i. y ramène : la
      // ligne s'y affiche alors pleine (DESIGN §5.10ter).
      if (origine === 'formule_detail') this.matieres.listeOrigine = 'formule_detail';
      this.afficherToastAnnulation(`« ${matiere.nom} » est dans votre stock. Complétez l'achat sur sa fiche.`, () => {
        const i = this.data.matieres_premieres.findIndex((m) => m.id === matiere.id);
        if (i !== -1) this.data.matieres_premieres.splice(i, 1);
        // Correspondances retirées : remises à leur place d'origine (ordre croissant).
        const liste = [...this.data.alias_candidates];
        versees.forEach(({ correspondance, index }) => {
          if (!liste.includes(correspondance)) liste.splice(Math.min(index, liste.length), 0, correspondance);
        });
        this.data.alias_candidates = liste;
        if (!this.getReferenceById(reference.id)) {
          this.biblio.matieres.splice(Math.min(idx, this.biblio.matieres.length), 0, reference);
        }
        if (this.matieres.detailId === matiere.id) {
          this.ouvrirDetailReference(reference.id);
          this.matieres.listeOrigine = origine;
        }
      });
    },

    // Fenêtre de mise en stock : signale les
    // champs importants vides d'une référence avant le déménagement. Rien n'y est obligatoire.
    _champsImportantsManquants(reference) {
      return [
        ['famille_olfactive', 'Famille'],
        ['numero_cas', 'Numéro CAS'],
        ['limite_ifra_pct', 'Limite IFRA'],
      ].filter(([cle]) => reference[cle] == null || reference[cle] === '').map(([cle, libelle]) => ({ cle, libelle }));
    },

    demanderMiseEnStock(refId) {
      const reference = this.getReferenceById(refId);
      if (!reference || !this.biblioChargee) return;
      const manquants = this._champsImportantsManquants(reference);
      if (manquants.length === 0) {
        this.ajouterAMonStock(refId);
        return;
      }
      this.miseEnStock = { ouverte: true, refId, nom: reference.nom, manquants, famille: '' };
    },

    confirmerMiseEnStock() {
      const { refId, famille } = this.miseEnStock;
      this.fermerMiseEnStock();
      this.ajouterAMonStock(refId, famille || null);
    },

    fermerMiseEnStock() {
      this.miseEnStock.ouverte = false;
    },

    // =========================================================================
    // IMPORT VERS LA BIBLIOTHÈQUE (B.7, SCHEMA §1bis, DESIGN §5.10ter)
    // =========================================================================
    // L'import crée des références et note des alias : aucun
    // autre champ d'une matière existante n'est touché, et un réimport ne change rien.
    // Séparé de previewImport()/confirmerImport() (app.js), qui fusionnent les doublons
    // dans le stock : ici un doublon est ignoré ou devient un alias.

    // Nom normalisé de comparaison : normaliserTexte() ne retire pas ™ ® ©, or les sources
    // écrivent « Ambroxan Crystals » ce que le stock écrit « Ambroxan® Crystals ».
    _cleNomImport(nom) {
      return normaliserTexte(nom).replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
    },

    _casDeFiche(fiche) {
      return String((fiche && fiche.numero_cas) || '').match(/\b\d{2,7}-\d{2}-\d\b/g) || [];
    },

    // Classe chaque fiche du lot, SANS rien écrire. Rappelée à la confirmation : entre
    // l'aperçu et le clic, une référence a pu être créée ou déménager.
    _analyserImportReferences(fiches) {
      const indexer = (index, fiche) => {
        this._casDeFiche(fiche).forEach((cas) => { if (!index.cas.has(cas)) index.cas.set(cas, fiche); });
        const nom = this._cleNomImport(fiche.nom);
        if (nom && !index.noms.has(nom)) index.noms.set(nom, fiche);
      };
      const nouvelIndex = () => ({ cas: new Map(), noms: new Map() });
      const references = nouvelIndex();
      const demenagees = nouvelIndex();
      const stockSansRenvoi = nouvelIndex();
      const idsReferences = new Map();
      const idsDemenagees = new Map();
      const dansStock = new Set();
      this.biblio.matieres.forEach((r) => { idsReferences.set(r.id, r); indexer(references, r); });
      this.data.matieres_premieres.forEach((m) => {
        if (m.status === 'archived_alias') return;
        dansStock.add(m);
        if (m.reference_id) { idsDemenagees.set(m.reference_id, m); indexer(demenagees, m); }
        else indexer(stockSansRenvoi, m);
      });
      const parCas = (index, fiche) => {
        const cas = this._casDeFiche(fiche).find((c) => index.cas.has(c));
        return cas ? index.cas.get(cas) : null;
      };
      const parNom = (index, fiche) => index.noms.get(this._cleNomImport(fiche.nom)) || null;
      // La même matière par son identité : id, puis CAS. Le stock passe avant la bibliothèque
      // pour que le rapport dise où elle se trouve vraiment.
      const memeMatiere = (fiche) => idsDemenagees.get(fiche.id) || idsReferences.get(fiche.id)
        || parCas(demenagees, fiche) || parCas(stockSansRenvoi, fiche) || parCas(references, fiche) || null;
      const lieu = (m) => (dansStock.has(m) ? 'votre stock' : 'la bibliothèque');
      // Noms déjà connus d'une matière, y compris les alias notés plus haut dans ce lot.
      const aliasDuLot = new Map();
      const nomDejaConnu = (m, nom) => {
        const cle = this._cleNomImport(nom);
        return [m.nom, ...aliasDeMatiere(m), ...(aliasDuLot.get(m) || [])]
          .some((n) => this._cleNomImport(n) === cle);
      };

      const resultat = { creees: [], aLier: [], alias: [], ignorees: [], erreurs: [] };
      fiches.forEach((fiche, idx) => {
        const erreur = this._validerItemImport(fiche, 'matieres');
        if (erreur) {
          resultat.erreurs.push(`Fiche ${idx + 1} : ${erreur}`);
          return;
        }
        const cible = memeMatiere(fiche);
        if (cible) {
          if (nomDejaConnu(cible, fiche.nom)) {
            resultat.ignorees.push({ nom: fiche.nom, precision: `déjà connue dans ${lieu(cible)} : ${cible.nom}` });
          } else {
            aliasDuLot.set(cible, [...(aliasDuLot.get(cible) || []), fiche.nom]);
            resultat.alias.push({ nom: fiche.nom, cible, precision: `même CAS, alias de ${cible.nom} (${lieu(cible)})` });
          }
          return;
        }
        const homonyme = parNom(demenagees, fiche) || parNom(references, fiche);
        if (homonyme) {
          const casDiffere = this._casDeFiche(fiche).length > 0 && this._casDeFiche(homonyme).length > 0;
          resultat.ignorees.push({ nom: fiche.nom, precision: `même nom${casDiffere ? ', CAS différent' : ''}, déjà dans ${lieu(homonyme)} : ${homonyme.nom}` });
          return;
        }
        // D9.3 (PLAN_ALIAS_FUSION §4) — l'id d'une référence vient de la source, l'appli ne
        // le fabrique jamais : un id aléatoire changerait à chaque réimport et casserait les
        // renvois et les correspondances. Une fiche sans id `ref-` est signalée, pas créée.
        if (!this._idReferenceSource(fiche)) {
          resultat.ignorees.push({ nom: fiche.nom, precision: 'sans id « ref-… » dans la source : non créée (à compléter dans la source)' });
          return;
        }
        resultat.creees.push(fiche);
        // Indexée tout de suite : un doublon à l'intérieur du lot est traité à son tour.
        if (fiche.id) idsReferences.set(fiche.id, fiche);
        indexer(references, fiche);
        const enStock = parNom(stockSansRenvoi, fiche);
        if (enStock) resultat.aLier.push({ nom: fiche.nom, precision: `même nom sans CAS commun, à vérifier dans votre stock : ${enStock.nom}` });
      });
      return resultat;
    },

    // D9.3 — id d'une fiche de lot utilisable tel quel pour une référence (format en usage :
    // `ref-pn-<CAS>[-dil-<pct>]`, SCHEMA §1bis ; seul le préfixe `ref-` est exigé).
    _idReferenceSource(fiche) {
      return fiche && typeof fiche.id === 'string' && /^ref-\S+$/.test(fiche.id) ? fiche.id : null;
    },

    // Fiche d'un lot → référence (SCHEMA §1bis) : jamais de champ d'achat ni de statut de
    // fusion venus de la source ; un fournisseur devient un fournisseur connu. La limite
    // IFRA décrit la matière : elle est gardée, et suivra la matière à sa mise en stock.
    _referenceDepuisFiche(ficheDuLot) {
      const fiche = JSON.parse(JSON.stringify(ficheDuLot)); // rien de partagé avec le rapport
      const {
        fournisseur, dilution, cout_par_gramme, quantite_totale_g, date_achat,
        status, alias_of_id, alias_of_nom, merged_date, reference_id, ...reste
      } = fiche;
      reste.limite_ifra_pct = Number.isFinite(fiche.limite_ifra_pct) ? fiche.limite_ifra_pct : null;
      const connus = Array.isArray(fiche.fournisseurs_connus) ? fiche.fournisseurs_connus : [];
      const sources = Array.isArray(fiche.sources) && fiche.sources.length > 0
        ? fiche.sources
        : (fiche.source ? [{ nom: String(fiche.source), url: null, date: fiche.date_maj_fiche || null }] : []);
      const maintenant = dateISOMaintenant();
      return this._normaliserReference({
        ...reste,
        // D9.3 — toujours l'id de la source (_analyserImportReferences écarte les fiches sans).
        id: this._idReferenceSource(fiche),
        fournisseurs_connus: fournisseur && !connus.includes(fournisseur) ? [...connus, fournisseur] : connus,
        sources,
        cree_le: fiche.cree_le || maintenant,
        modifie_le: maintenant,
      });
    },

    // Aiguillage de l'écran Importer : seul l'onglet Matières Premières a une destination.
    importVersBibliotheque() {
      return this.importBatch.activeTab === 'matieres' && this.importBatch.destinationMatieres === 'bibliotheque';
    },

    lancerApercuImport() {
      if (this.importVersBibliotheque()) this.previewImportReferences(this.importBatch.jsonInput);
      else this.previewImport(this.importBatch.jsonInput, this.importBatch.activeTab);
    },

    lancerConfirmationImport() {
      if (this.importVersBibliotheque()) this.confirmerImportReferences();
      else this.confirmerImport();
    },

    changerDestinationImport(destination) {
      if (this.importBatch.destinationMatieres === destination) return;
      this.importBatch.destinationMatieres = destination;
      this.importBatch.previewResults = null;
      this.importBatch.importReferences = null;
      this.importBatch.confirmationPending = false;
    },

    previewImportReferences(jsonData) {
      const refuser = (message) => {
        this.importBatch.importReferences = { fiches: [], creees: [], aLier: [], alias: [], ignorees: [], erreurs: [message], applique: false };
        this.importBatch.confirmationPending = false;
      };
      if (!this.biblioChargee) return refuser("La bibliothèque n'est pas chargée : import impossible.");
      let lu;
      try {
        lu = JSON.parse(jsonData);
      } catch (err) {
        return refuser('JSON invalide : ' + err.message);
      }
      // Une fiche matière seule est un objet (même format que le pré-remplissage) ; un lot, un tableau.
      if (!lu || typeof lu !== 'object') return refuser('Le JSON importé doit être une fiche ou un tableau de fiches.');
      const fiches = Array.isArray(lu) ? lu : [lu];
      const analyse = this._analyserImportReferences(fiches);
      this.importBatch.importReferences = { fiches, ...analyse, applique: false };
      this.importBatch.confirmationPending = analyse.erreurs.length === 0 && (analyse.creees.length > 0 || analyse.alias.length > 0);
    },

    confirmerImportReferences() {
      const apercu = this.importBatch.importReferences;
      if (!apercu || apercu.applique || !this.importBatch.confirmationPending || !this.biblioChargee) return;
      const analyse = this._analyserImportReferences(apercu.fiches);
      if (analyse.erreurs.length > 0) {
        this.importBatch.importReferences = { ...apercu, ...analyse };
        this.importBatch.confirmationPending = false;
        return;
      }
      const creeesParFiche = new Map(analyse.creees.map((fiche) => [fiche, this._referenceDepuisFiche(fiche)]));
      const nouvelles = [...creeesParFiche.values()];
      // Un alias peut viser une référence créée par ce même lot (Cetalox → Ambroxan) : il
      // est posé avant son entrée dans la bibliothèque. Sinon il modifie une matière
      // existante, sur ce seul champ (lu par _nomsComparablesMatiere, app.js).
      // Le nom est écrit dans `alias` (noms_commerciaux n'est plus
      // écrit par l'import ; il reste lu jusqu'au lot 8, aliasDeMatiere).
      analyse.alias.forEach(({ nom, cible }) => {
        const nouvelle = creeesParFiche.get(cible);
        const matiere = nouvelle || cible;
        matiere.alias = [...(Array.isArray(matiere.alias) ? matiere.alias : []), nom];
        if (!nouvelle) matiere.modifie_le = dateISOMaintenant();
      });
      this.biblio.matieres.push(...nouvelles);
      const lignesAlias = analyse.alias.map(({ nom, precision }) => ({ nom, precision }));
      this.importBatch.importReferences = { fiches: [], ...analyse, alias: lignesAlias, applique: true };
      this.importBatch.confirmationPending = false;
      this.importBatch.jsonInput = '';
      const nC = nouvelles.length;
      const nA = lignesAlias.length;
      this.afficherToastImport(`Bibliothèque : ${nC} référence${nC > 1 ? 's' : ''} créée${nC > 1 ? 's' : ''}, ${nA} alias noté${nA > 1 ? 's' : ''}`);
    },

    // =========================================================================
    // RÉSOLUTION D'UN INGRÉDIENT (SCHEMA §6bis) — lecture seule
    // =========================================================================
    // Règle « suivre la fusion » : une fiche archivée par
    // fusion mène à celle qui l'a remplacée (`alias_of_id`, chaîne suivie). Même logique
    // que suivreFusion() du script de migration (outils/migration/migrer_bibliotheque.js).
    _suivreFusion(id) {
      const vus = new Set();
      let courant = id;
      while (courant && !vus.has(courant)) {
        vus.add(courant);
        const m = this.getMatiereById(courant);
        if (!m || m.status !== 'archived_alias' || !m.alias_of_id) return courant;
        courant = m.alias_of_id;
      }
      return courant;
    },

    // Correspondances confirmées nom externe → cible, indexées par nom normalisé (même
    // clé que _trouverAliasCandidatPourIngredient()). Mémoïsée (8.6) : `_versionData`
    // compte aussi les mutations de `biblio` (_initBibliotheque).
    // B.6 (SCHEMA §3) — pour un même nom, la première correspondance dont la cible existe
    // fait foi : un lien cassé (règle 4) ne bloque pas le rattachement qui le remplace.
    // Un nom peut porter plusieurs correspondances : la règle n'est
    // plus « la première trouvée » mais un ordre fixe (_correspondancesDuNom) ; ici, la
    // première d'entre elles dont la cible existe.
    _indexCorrespondances() {
      return this._memoParVersion('indexCorrespondances', () => {
        const index = new Map();
        this._indexCorrespondancesParNom().forEach((liste, cle) => {
          index.set(cle, liste.find((c) => this._cibleCorrespondanceExiste(c)) || liste[0]);
        });
        return index;
      });
    },

    // Toutes les correspondances confirmées
    // d'un nom externe, dans un ordre DÉTERMINISTE (indépendant de l'ordre du tableau) :
    //   1. exactes avant équivalences ;
    //   2. la plus ancienne décision d'abord (`confirmed_at`, sinon `created_at`) : la
    //      première décision de l'auteur fait foi, comme la règle B.6 ;
    //   3. à égalité, l'id.
    // La résolution prend dans cette liste la première dont la cible existe (un lien cassé,
    // §6bis règle 4, ne bloque pas celui qui le remplace).
    _indexCorrespondancesParNom() {
      return this._memoParVersion('indexCorrespondancesParNom', () => {
        const index = new Map();
        this.data.alias_candidates.forEach((c) => {
          if (c.status !== 'confirmed' || c.matiere_a_id !== null) return;
          const cle = normaliserTexte(c.matiere_a_nom);
          if (!index.has(cle)) index.set(cle, []);
          index.get(cle).push(c);
        });
        const rang = (c) => (c.type_lien === 'equivalence' ? 1 : 0);
        const date = (c) => String(c.confirmed_at || c.created_at || '');
        index.forEach((liste) => liste.sort((a, b) => rang(a) - rang(b)
          || (date(a) < date(b) ? -1 : date(a) > date(b) ? 1 : 0)
          || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0)));
        return index;
      });
    },

    _correspondancesDuNom(nom) {
      return this._indexCorrespondancesParNom().get(normaliserTexte(nom)) || [];
    },

    // FONCTION D'UNICITÉ UNIQUE (PLAN §6, D1 option A) : qui porte
    // un nom ? Index nom normalisé → Map(groupe → { lieu, matiere }). Un « groupe » est une
    // matière : une fiche et la référence dont elle est issue (renvoi `reference_id`) n'en
    // font qu'une. Sont lus, aux deux endroits :
    //   - le nom et les alias (alias ∪ noms_commerciaux) des fiches actives du stock ;
    //   - le nom et les alias des références (noms venus de la source) ;
    //   - les correspondances EXACTES confirmées vers une référence (D1 : présentées comme
    //     ses alias, elles restent dans data.json) ;
    //   - les correspondances EXACTES confirmées vers une fiche (gardées jusqu'au lot 8 ;
    //     après la migration du lot 3, ce sont les mêmes noms que ses alias).
    // Les fiches archivées par fusion ne portent rien (suivre la fusion). Lu par la
    // résolution (un nom porté par deux matières ne se résout pas par le nom), par
    // « Ajouter à mon stock » et par la migration du lot 3.
    _groupeMatiere(m) {
      if (!m) return null;
      if (this.estReference(m)) return `ref:${m.id}`;
      return m.reference_id ? `ref:${m.reference_id}` : `mp:${m.id}`;
    },

    _indexPorteursNoms() {
      return this._memoParVersion('indexPorteursNoms', () => {
        const index = new Map();
        const porter = (nom, matiere, lieu) => {
          const cle = normaliserTexte(nom == null ? '' : String(nom).trim());
          if (!cle || !matiere) return;
          if (!index.has(cle)) index.set(cle, new Map());
          const groupe = this._groupeMatiere(matiere);
          const deja = index.get(cle).get(groupe);
          // Une fiche du stock passe avant la référence de son groupe (c'est elle qu'on résout).
          if (!deja || (deja.lieu !== 'stock' && lieu === 'stock')) index.get(cle).set(groupe, { lieu, matiere });
        };
        this.data.matieres_premieres.forEach((m) => {
          if (m.status === 'archived_alias') return;
          [m.nom, ...aliasDeMatiere(m)].forEach((n) => porter(n, m, 'stock'));
        });
        this.biblio.matieres.forEach((r) => [r.nom, ...aliasDeMatiere(r)].forEach((n) => porter(n, r, 'bibliotheque')));
        this.data.alias_candidates.forEach((c) => {
          if (c.status !== 'confirmed' || c.matiere_a_id !== null || c.type_lien === 'equivalence') return;
          if (c.reference_b_id) {
            const renvoi = this._indexRenvois().get(c.reference_b_id);
            const ref = this.getReferenceById(c.reference_b_id);
            if (renvoi) porter(c.matiere_a_nom, renvoi, 'stock');
            else if (ref) porter(c.matiere_a_nom, ref, 'bibliotheque');
          } else if (c.matiere_b_id) {
            const m = this.getMatiereById(this._suivreFusion(c.matiere_b_id));
            if (m && m.status !== 'archived_alias') porter(c.matiere_a_nom, m, 'stock');
          }
        });
        return index;
      });
    },

    // [{ lieu: 'stock' | 'bibliotheque', matiere }] : les matières qui portent ce nom.
    porteursDuNom(nom) {
      const p = this._indexPorteursNoms().get(normaliserTexte(nom == null ? '' : String(nom).trim()));
      return p ? [...p.values()] : [];
    },

    // Le nom est-il libre pour cette matière (porté par aucune autre) ?
    nomLibrePour(nom, matiere) {
      const groupe = this._groupeMatiere(matiere);
      return this.porteursDuNom(nom).every((p) => this._groupeMatiere(p.matiere) === groupe);
    },

    // D1 option A — noms des correspondances exactes confirmées vers cette référence
    // (affichés dans sa zone « Alias », copiés dans `alias` au déménagement).
    nomsCorrespondancesExactesReference(refId) {
      return this.data.alias_candidates.filter((c) => c.status === 'confirmed' && c.matiere_a_id === null
        && c.reference_b_id === refId && c.type_lien !== 'equivalence');
    },

    _cibleCorrespondanceExiste(c) {
      if (c.matiere_b_id) return Boolean(this.getMatiereById(this._suivreFusion(c.matiere_b_id)));
      if (c.reference_b_id) return this._indexRenvois().has(c.reference_b_id) || Boolean(this.getReferenceById(c.reference_b_id));
      return false;
    },

    // Matières du stock rattachées à une référence (renvoi `reference_id`, SCHEMA §1bis).
    _indexRenvois() {
      return this._memoParVersion('indexRenvois', () => {
        const index = new Map();
        this.data.matieres_premieres.forEach((m) => { if (m.reference_id) index.set(m.reference_id, m); });
        return index;
      });
    },

    // Fonction UNIQUE de résolution (SCHEMA §6bis) :
    //   { etat: 'stock' | 'bibliotheque' | 'libre', matiere, reference, correspondance }
    // `matiere` : la fiche du stock quand etat = 'stock', sinon null.
    // Ordre en 6 étapes ; un lien posé cassé (étapes 1-2)
    // ne bloque pas les suivantes, une cible absente se lit « non référencée » (règle 4) :
    //   1. `matiere_id` (suivre la fusion) ;
    //   2. `reference_id` (par le renvoi vers le stock, sinon la référence) ;
    //   3. nom ou alias d'une fiche : correspondance exacte vers une fiche (gardée jusqu'au
    //      lot 8), sinon le nom porté par UNE seule matière, une fiche du stock
    //      (porteursDuNom ; un nom porté par deux matières ne se résout pas par le nom) ;
    //   4. correspondance exacte vers une référence (par le renvoi, sinon la référence) ;
    //   5. équivalence (vers une fiche ou une référence) ;
    //   6. non référencée.
    // Pour un nom à plusieurs correspondances, ordre fixe de _indexCorrespondancesParNom().
    _cibleCorrespondance(c) {
      if (c.matiere_b_id) {
        const matiere = this.getMatiereById(this._suivreFusion(c.matiere_b_id));
        return matiere ? { etat: 'stock', matiere, reference: null } : null;
      }
      if (c.reference_b_id) {
        const renvoi = this._indexRenvois().get(c.reference_b_id);
        if (renvoi) return { etat: 'stock', matiere: renvoi, reference: null };
        const reference = this.getReferenceById(c.reference_b_id);
        if (reference) return { etat: 'bibliotheque', matiere: null, reference };
      }
      return null;
    },

    resoudreIngredient(ing) {
      const libre = { etat: 'libre', matiere: null, reference: null, correspondance: null };
      if (!ing) return libre;
      const nom = ing.original_reference || ing.matiere_nom;
      const correspondances = this._correspondancesDuNom(nom);
      const exacte = (c) => c.type_lien !== 'equivalence';
      // 1. lien direct (formule personnelle)
      if (ing.matiere_id) {
        const matiere = this.getMatiereById(this._suivreFusion(ing.matiere_id));
        if (matiere) return { etat: 'stock', matiere, reference: null, correspondance: null };
      }
      // 2. référence posée. B.6 — `correspondance` n'est rendue que si c'est elle qui mène
      // à cette référence : son type de lien ne vaut pas pour une autre référence.
      if (ing.reference_id) {
        const lien = correspondances.find((c) => c.reference_b_id === ing.reference_id) || null;
        const renvoi = this._indexRenvois().get(ing.reference_id);
        if (renvoi) return { etat: 'stock', matiere: renvoi, reference: null, correspondance: lien };
        const reference = this.getReferenceById(ing.reference_id);
        if (reference) return { etat: 'bibliotheque', matiere: null, reference, correspondance: lien };
      }
      // 3. nom ou alias d'une fiche
      for (const c of correspondances) {
        if (!exacte(c) || !c.matiere_b_id) continue;
        const cible = this._cibleCorrespondance(c);
        if (cible) return { ...cible, correspondance: c };
      }
      const porteurs = this.porteursDuNom(nom);
      if (porteurs.length === 1 && porteurs[0].lieu === 'stock') {
        const matiere = porteurs[0].matiere;
        const lien = correspondances.find((c) => {
          const cible = this._cibleCorrespondance(c);
          return cible && cible.matiere === matiere;
        }) || null;
        return { etat: 'stock', matiere, reference: null, correspondance: lien };
      }
      // 4. correspondance exacte vers une référence, puis 5. équivalence
      for (const passe of [exacte, (c) => !exacte(c)]) {
        for (const c of correspondances) {
          if (!passe(c) || (passe === exacte && !c.reference_b_id)) continue;
          const cible = this._cibleCorrespondance(c);
          if (cible) return { ...cible, correspondance: c };
        }
      }
      // 6. non référencée (lien cassé compris, règle 4)
      return libre;
    },

    // B.6 — « non référencée » au sens de la résolution (SCHEMA §6bis, cas 4). Une matière de
    // la bibliothèque n'a pas de `matiere` mais est bien référencée : c'est ce test, et non
    // l'absence de matière, qui décide de la liste et des compteurs « à faire correspondre ».
    estNonReferencee(ing) {
      return this.resoudreIngredient(ing).etat === 'libre';
    },

    // B.5 — famille olfactive d'un ingrédient résolu : celle de la matière du stock, sinon
    // celle de la référence (l'odeur est connue, PLAN §3.2), sinon 'Inconnue' (hachures).
    familleIngredient(ing) {
      const r = this.resoudreIngredient(ing);
      return this.getFamilleMatiere(r.matiere || r.reference);
    },

    // B.5 — ce qu'affiche une ligne d'ingrédient, dans ses trois états (DESIGN §5.10ter) :
    // { etat, nom, couleur, titre, reference }. `couleur` null = pastille vide (non référencée).
    // Et le type de lien :
    //   - `lien` : 'correspondance' | 'substitution' | null (non référencée) ;
    //   - `origine` : nom d'origine de l'ingrédient ; `remplacant` : la cible d'une substitution ;
    //   - `laisse` : nom non référencé « laissé tel quel ».
    // Une correspondance affiche le nom de la fiche (origine en infobulle) ; une substitution
    // affiche le NOM D'ORIGINE, la cible est rendue à côté (« remplacé par … »). Le type est lu
    // comme partout (typeLienIngredient), donc comme le golden master.
    ligneIngredient(ing) {
      const r = this.resoudreIngredient(ing);
      const cible = r.matiere || r.reference;
      const origine = (ing && (ing.original_reference || ing.matiere_nom)) || '';
      if (!cible) {
        return {
          etat: 'libre', nom: ing.matiere_nom, couleur: null, titre: 'Non référencée', reference: null,
          lien: null, origine, remplacant: null, laisse: this.estLaisseTelQuel(ing),
        };
      }
      const famille = this.getFamilleMatiere(cible);
      const substitution = this.typeLienIngredient(ing) === 'equivalence';
      return {
        etat: r.etat,
        nom: substitution && origine ? origine : cible.nom,
        couleur: this.getCouleurFamille(famille),
        titre: r.etat === 'bibliotheque' ? 'Bibliothèque · pas en stock' : famille,
        reference: r.reference,
        lien: substitution ? 'substitution' : 'correspondance',
        origine,
        remplacant: substitution ? cible : null,
        laisse: false,
      };
    },

    // Type de lien effectif d'un ingrédient résolu : celui de la correspondance qui le relie à
    // une fiche du stock (getTypeLienIngredient), sinon celui de la correspondance qui l'a
    // résolu vers une référence ; null s'il n'est pas résolu.
    typeLienIngredient(ing) {
      const r = this.resoudreIngredient(ing);
      if (r.matiere) return this.getTypeLienIngredient(ing);
      if (r.reference) return (r.correspondance && r.correspondance.type_lien) || 'exacte';
      return null;
    },

    // Infobulle du nom : le nom d'origine d'une correspondance quand il diffère (D2).
    titreNomIngredient(ing) {
      const l = this.ligneIngredient(ing);
      return l.lien === 'correspondance' && l.origine && normaliserTexte(l.origine) !== normaliserTexte(l.nom)
        ? `Nom d’origine : ${l.origine}` : null;
    },

    // « remplacé par [lien] » : ouvre la fiche de la cible (du stock ou de la bibliothèque).
    ouvrirRemplacant(ing) {
      const cible = this.ligneIngredient(ing).remplacant;
      if (!cible) return;
      if (this.estReference(cible)) this.ouvrirDetailReference(cible.id);
      else this.ouvrirDetailMatiere(cible.id);
    },

    // B.5 — bandeau de la fiche : { total, bibliotheque, libre } pour la formule ouverte.
    etatsIngredientsFiche() {
      const f = this.getFormuleById(this.formules.detailId);
      const ings = f ? (f.ingredients || []) : [];
      // Un nom « laissé tel quel » est compté à part (`laisses`) :
      // il n'est plus parmi les non référencées à faire correspondre (`libre`).
      const etats = { total: ings.length, bibliotheque: 0, libre: 0, laisses: 0 };
      ings.forEach((ing) => {
        const e = this.resoudreIngredient(ing).etat;
        if (e === 'libre' && this.estLaisseTelQuel(ing)) etats.laisses++;
        else if (e !== 'stock') etats[e]++;
      });
      return etats;
    },

    // « N matières sur T ne sont pas en stock : X dans la bibliothèque, Y non référencées,
    // Z laissées telles quelles. » (DESIGN §5.10ter) ; seules les parts non nulles sont écrites.
    // '' si tout est en stock.
    phraseBandeauFiche() {
      const { total, bibliotheque, libre, laisses } = this.etatsIngredientsFiche();
      const n = bibliotheque + libre + laisses;
      if (n === 0) return { tete: '', suite: '' };
      const parts = [];
      if (bibliotheque) parts.push(`${bibliotheque} dans la bibliothèque`);
      if (libre) parts.push(`${libre} non référencée${libre > 1 ? 's' : ''}`);
      if (laisses) parts.push(laisses > 1 ? `${laisses} laissées telles quelles` : '1 laissée telle quelle');
      return {
        tete: `${n} matière${n > 1 ? 's' : ''} sur ${total}`,
        suite: ` ${n > 1 ? 'ne sont' : 'n’est'} pas en stock : ${parts.join(', ')}.`,
      };
    },

    // Raccourcis de lecture, pour les gabarits et les calculs qui ne veulent que la matière.
    matiereIngredient(ing) {
      return this.resoudreIngredient(ing).matiere;
    },

    idMatiereIngredient(ing) {
      const matiere = this.resoudreIngredient(ing).matiere;
      return matiere ? matiere.id : null;
    },

    // =========================================================================
    // INTÉGRITÉ — appelé par validerV2Complet() (app.js)
    // =========================================================================
    // B.1a : contrôles PROPRES au fichier (forme, ids `ref-` uniques, origine des
    // externes). Les contrôles croisés data.json ↔ bibliotheque.json (`reference_id` et
    // `duplique_de_id` orphelins, correspondances vers une référence disparue) viendront
    // avec la résolution (B.2).
    validerBibliotheque() {
      const erreurs = [];
      const warnings = [];
      const b = this.biblio;
      const formeOk = b && typeof b === 'object'
        && ['matieres', 'accords', 'formules'].every((cle) => Array.isArray(b[cle]));
      if (!formeOk) {
        erreurs.push('Bibliothèque : forme invalide (matieres/accords/formules attendus en tableaux, SCHEMA §6bis).');
        return { status: 'FAILED', erreurs, warnings };
      }
      if (b.version !== VERSION_DONNEES) {
        warnings.push(`Bibliothèque : version ${b.version} (attendue ${VERSION_DONNEES}).`);
      }

      const idsRef = new Set();
      b.matieres.forEach((r) => {
        if (typeof r.id !== 'string' || !r.id.startsWith('ref-')) {
          erreurs.push(`Bibliothèque : référence « ${r.nom || '?'} » sans id \`ref-\` (${r.id}).`);
        } else if (idsRef.has(r.id)) {
          erreurs.push(`Bibliothèque : id de référence en double (${r.id}).`);
        }
        idsRef.add(r.id);
      });

      const idsFormules = new Set();
      [...b.accords, ...b.formules].forEach((f) => {
        if (f.origin !== 'bibliotheque') {
          erreurs.push(`Bibliothèque : « ${f.nom} » porte origin "${f.origin}" (seul "bibliotheque" est admis, SCHEMA §6bis).`);
        }
        if (idsFormules.has(f.id)) erreurs.push(`Bibliothèque : id d'accord/formule en double (${f.id}).`);
        idsFormules.add(f.id);
      });

      // B.2 — contrôles croisés data.json ↔ bibliotheque.json (SCHEMA §6bis).
      let matiereIdExternes = 0;
      [...b.accords, ...b.formules].forEach((f) => (f.ingredients || []).forEach((i) => { if (i.matiere_id) matiereIdExternes++; }));
      if (matiereIdExternes) erreurs.push(`Bibliothèque : ${matiereIdExternes} ingrédient(s) externe(s) portent un matiere_id (lien vers data.json interdit, SCHEMA §6bis règle 1).`);
      const parentsCroises = [...b.accords, ...b.formules].filter((f) => f.parent_id && !idsFormules.has(f.parent_id)).length;
      if (parentsCroises) erreurs.push(`Bibliothèque : ${parentsCroises} version(s) externe(s) dont la mère n'est pas dans la bibliothèque.`);
      const tousIds = new Set([...this.data.accords, ...this.data.formules].map((f) => f.id));
      const doublonsEntreFichiers = [...idsFormules].filter((id) => tousIds.has(id)).length;
      if (doublonsEntreFichiers) erreurs.push(`${doublonsEntreFichiers} accord(s)/formule(s) présent(s) dans les deux fichiers.`);
      // Liens de data.json vers la bibliothèque : orphelins signalés (règle 4, lien cassé
      // visible, jamais perdu), pas bloquants.
      const orphelinsCopie = [...this.data.accords, ...this.data.formules]
        .filter((f) => f.duplique_de_id && !idsFormules.has(f.duplique_de_id) && !tousIds.has(f.duplique_de_id)).length;
      if (orphelinsCopie) warnings.push(`${orphelinsCopie} copie(s) personnelle(s) dont l'original externe a disparu (duplique_de_id orphelin).`);
      // `reference_id` d'une matière du stock sans référence correspondante : c'est le cas
      // normal d'une matière déménagée (SCHEMA §1bis), donc pas contrôlé.
      // B.6 — correspondances vers une référence (SCHEMA §3) : cible unique, lien cassé visible.
      const versReference = this.data.alias_candidates.filter((c) => c.reference_b_id);
      const ciblesDoubles = versReference.filter((c) => c.matiere_b_id).length;
      if (ciblesDoubles) erreurs.push(`${ciblesDoubles} correspondance(s) visent à la fois une matière et une référence (exclusif, SCHEMA §3).`);
      const cassees = versReference.filter((c) => !c.matiere_b_id && !this._cibleCorrespondanceExiste(c)).length;
      if (cassees) warnings.push(`${cassees} correspondance(s) vers une référence disparue : le nom redevient « non référencé » (SCHEMA §6bis règle 4).`);

      if (!this.biblioChargee) warnings.push('Bibliothèque non chargée (aucune écriture possible).');

      return {
        status: erreurs.length ? 'FAILED' : (warnings.length ? 'WARNINGS' : 'OK'),
        erreurs,
        warnings,
        references: b.matieres.length,
        accords: b.accords.length,
        formules: b.formules.length,
      };
    },
  };
}
