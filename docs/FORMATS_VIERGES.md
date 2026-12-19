# Formats vierges — fiche matière première et fiche formule

Modèles à remplir pour créer des fiches à la main ou depuis un autre outil : une matière, une référence de bibliothèque, une formule. Collez le résultat dans L'Orgue (Paramètres, édition du JSON) ; un aperçu s'affiche avant tout remplacement.
Convention : `null` / `""` / `[]` = champ laissé vide. Les valeurs séparées par `|` sont les seules permises.

## 1. Fiche matière première (`data.json` → `matieres_premieres`)

```json
{
  "id": "mp-xxx",
  "nom": "",
  "type_matiere": "commerciale | generique",

  "famille_olfactive": null,
  "tags": [],
  "scentree_id": null,
  "scentree_url": null,

  "fournisseur": "",
  "dilution": "100%",
  "cout_par_gramme": 0,
  "quantite_totale_g": 0,
  "date_achat": "AAAA-MM-JJ",
  "limite_ifra_pct": null,
  "notes": "",
  "status": "active | archived_alias",
  "alias_of_id": null,
  "alias_of_nom": null,
  "merged_date": null,
  "reference_id": null,
  "fournisseurs_connus": [],
  "sources": [{ "nom": "", "url": "", "date": "" }],
  "cree_le": "AAAA-MM-JJ",
  "modifie_le": "AAAA-MM-JJ",

  "numero_cas": null,
  "tenue": null,
  "usages_parfumerie": null,
  "presence_naturelle": null,
  "commentaires": null,
  "odor_type": null,
  "odor_strength": "faible | moyenne | élevée | extrême | null",
  "noms_commerciaux": [],
  "designation_chimique": [],
  "blenders_resume": null,
  "lien_securite_externe": null,
  "source": null,
  "date_maj_fiche": null
}
```

Notes :
- `type_matiere` est obligatoire. `famille_olfactive` doit être l'une des 17 familles officielles (DESIGN.md §2).
- Pas de champ `couleur` : il est calculé à l'affichage.
- Une **référence de bibliothèque** (`bibliotheque.json`) a le même format, avec `id` en `ref-xxx`, `reference_id: null` et les champs d'achat vides (`fournisseur`, `dilution`, `cout_par_gramme`, `quantite_totale_g`, `date_achat`). Seule exception : `dilution` sur une référence de dilution.

## 2. Fiche formule / accord (`data.json` → formules)

```json
{
  "id": "fm-xxx",
  "nom": "",
  "type": "accord | formule",
  "origin": "personnelle | bibliotheque",
  "parent_id": null,
  "version_label": null,
  "est_version_active": true,
  "statut": "brouillon | validée | archivée | exercice",
  "ingredients": [
    {
      "matiere_id": null,
      "reference_id": null,
      "matiere_nom": "",
      "poids_g": null,
      "poids_parts": null,
      "unite": "g | parts",
      "flag": null,
      "original_reference": null,
      "is_alias": false,
      "alias_reason": "none"
    }
  ],
  "poids_total_cible_g": null,
  "concentration_cible_pct": null,
  "notes": "",
  "score_compatibilite": null,
  "conclusion_ecole": null,
  "methode_ecole": null,
  "origine_ecole": null,
  "createur": "",
  "cree_le": "AAAA-MM-JJ",
  "modifie_le": "AAAA-MM-JJ"
}
```

Notes :
- `parent_id: null` = formule mère. `version_label` : "1", "1A", "1A.3"…
- `flag` : `ok | trop_fort | trop_faible | null` (jugement olfactif uniquement ; `null` = non jugé).
- `matiere_id` : formules personnelles uniquement, jamais dans `bibliotheque.json`. `reference_id` rattache l'ingrédient à une référence.
- `import_match_quality` : optionnel, uniquement pour les imports externes (`excellent | medium | poor | reapplied_confirmed`).
- `conclusion_ecole`, `methode_ecole`, `origine_ecole` : remplis une seule fois, à la conversion École → Studio. Laisser `null` sinon.
- `createur` : optionnel, seulement sur les accords `origin: "bibliotheque"`.
- Le champ `categorie` est déprécié : ne pas l'utiliser.
