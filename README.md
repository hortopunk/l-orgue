# L'Orgue

L'Orgue est un logiciel Windows de composition de parfums. Il fonctionne sans compte ni connexion Internet : les données restent dans des fichiers locaux.

![Écran d'accueil](docs/captures/accueil.png)

## Fonctionnalités

- **Matières.** Le logiciel tient le catalogue des matières premières : famille olfactive, intensité, fournisseur, fiche technique, notes. Les matières se filtrent par famille, par tag, par intensité ou par nom.
- **Formules.** Il permet d'écrire des formules et des accords, en grammes ou en parts, et de conserver chaque version d'un essai.
- **Composition.** À partir d'une quantité à produire, il calcule la pesée de chaque matière, sans modifier la formule.
- **Bibliothèque.** Elle regroupe les matières non possédées et les formules externes. Pour chaque formule, le logiciel indique les matières en stock et celles qui manquent.
- **École.** Elle propose des exercices guidés selon quatre méthodes de construction : Jean Carles, Karen Gilbert (deux méthodes) et Calice Becker.

![Catalogue des matières](docs/captures/matieres.png)

![Formule et pesées pour 50 g](docs/captures/formule.png)

![École et ses quatre méthodes](docs/captures/ecole.png)

## Installation

1. Télécharger `l-orgue-setup-<version>.exe` sur la [page de la dernière version](https://github.com/hortopunk/l-orgue/releases/latest).
2. Lancer l'installeur et choisir le dossier d'installation. L'installation se fait pour le compte Windows courant, sans droits d'administrateur.
3. Au premier lancement, le logiciel s'ouvre sans base. **Commencer ici** crée une base neuve dans `Documents\L'Orgue\data`. Une base existante se lie ou s'importe dans **V. Paramètres → Votre base** : l'import copie les fichiers et conserve les originaux.

L'installeur n'est pas signé. Windows peut afficher « Windows a protégé votre ordinateur » : cliquer sur *Informations complémentaires*, puis sur *Exécuter quand même*.

## Mises à jour

À l'ouverture, le logiciel vérifie si une nouvelle version est publiée. La mise à jour est proposée, jamais installée sans accord. Elle ne modifie pas les données.

## Sauvegardes

- Les données tiennent dans deux fichiers, `data.json` et `bibliotheque.json`, dans le dossier choisi.
- L'enregistrement est automatique, à chaque modification. L'écriture passe par un fichier temporaire : un fichier n'est jamais laissé à moitié écrit.
- La sauvegarde est automatique, dans le dossier `sauvegardes` placé à côté des données :
  - `sauvegardes\automatiques` : une copie datée toutes les 10 minutes au plus ;
  - `sauvegardes\avant-version-…` : une copie complète avant chaque nouvelle version.
- Restaurer une copie : fermer L'Orgue, remplacer `data.json` par la copie choisie (renommée `data.json`), relancer.
- Usage sur deux ordinateurs : le dossier de données peut se trouver dans un dossier synchronisé (OneDrive, Dropbox, NAS). Le logiciel ne doit être ouvert que sur un ordinateur à la fois ; il signale si l'autre est déjà ouvert.

## Dépannage

| Message ou symptôme | Cause et solution |
|---|---|
| « Votre orgue est encore vide », bandeau jaune | Aucune base n'est liée : rien n'est enregistré. Cliquer sur **Commencer ici**, ou lier la base dans **V. Paramètres → Votre base**. |
| « Dossier de données introuvable » | Le disque ou la synchronisation est indisponible. Le rétablir puis cliquer sur **Réessayer**, ou choisir un autre dossier. |
| « Lecture seule » en haut de la fenêtre | Le logiciel est ouvert sur un autre ordinateur, ou les données ont été écrites par une version plus récente. Le fermer sur l'autre ordinateur, ou mettre à jour celui-ci. |
| Autre ordinateur signalé après un plantage | Le signal s'efface seul au bout de 5 minutes. **Ouvrir quand même** permet de passer outre. |
| Copies « en conflit » signalées | La synchronisation a créé deux versions du fichier. Les comparer et garder la bonne : le logiciel ne les fusionne pas. |
| Modification perdue | Restaurer la dernière copie du dossier `sauvegardes` (voir ci-dessus). |

L'Orgue ne remplace pas les fiches de sécurité ni les limites IFRA : chaque matière doit être vérifiée à la source avant usage.

## Développement

Prérequis : [Node.js](https://nodejs.org/) LTS. `npm ci` installe les outils, `npm start` lance le mode développement (données de test uniquement), `npm test` lance les tests. Un tag `vX.Y.Z` poussé sur GitHub construit l'installeur et publie la Release.

## Licence

Logiciel libre sous licence [GNU GPL v3 ou ultérieure](LICENSE), fourni sans garantie.
