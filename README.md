# L'Orgue

Un logiciel pour composer des parfums : gérez vos matières premières, écrivez et faites évoluer vos formules, calculez les pesées et progressez avec des exercices guidés.

L'Orgue est une application Windows. Elle fonctionne sans compte et sans connexion Internet : vos données restent dans des fichiers chez vous.

![Écran d'accueil](docs/captures/accueil.png)

## Installation

1. Ouvrez la page [Releases](https://github.com/hortopunk/l-orgue/releases/latest) et téléchargez `l-orgue-setup-<version>.exe`.
2. Lancez le fichier téléchargé. L'installation se fait pour votre seul compte Windows, sans droits d'administrateur. Vous pouvez choisir le dossier d'installation.
3. Au premier lancement, choisissez le dossier de vos données. Pour découvrir le logiciel, choisissez un dossier vide : L'Orgue propose de commencer avec des données d'exemple (des matières et formules fictives, que vous pourrez modifier ou supprimer).

> **Avertissement de Windows (SmartScreen).** L'installeur n'est pas signé par un certificat payant. Windows peut donc afficher « Windows a protégé votre ordinateur ». Cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**. Ne le faites que pour un fichier téléchargé depuis la page Releases de ce dépôt.

## Mises à jour

À l'ouverture, L'Orgue regarde si une nouvelle version est publiée sur la page Releases. Si c'est le cas, il vous la propose : rien n'est téléchargé ni installé sans votre accord. Avant d'installer, il copie vos données dans le dossier `sauvegardes`. Vous pouvez aussi chercher une mise à jour à tout moment depuis le menu.

## Ce que vous pouvez faire

### I. Matières

Tenez le catalogue de vos matières premières : famille olfactive, fournisseur, coût, fiche technique. Retrouvez-les par famille, par tag, par intensité ou par nom.

![Catalogue des matières premières](docs/captures/matieres.png)

### II. Formules

Composez des formules et des accords, en grammes ou en parts, et créez de nouvelles versions pour comparer vos essais. Indiquez une quantité dans **Produire** : L'Orgue calcule le poids à peser pour chaque matière, sans modifier la formule.

![Fiche d'une formule avec le calcul des pesées pour 50 g](docs/captures/formule.png)

### III. École

Exercez-vous avec quatre méthodes guidées : Jean Carles, Karen Gilbert (méthode simplifiée et construction par fonctions) et Calice Becker.

![Écran École et ses quatre méthodes](docs/captures/ecole.png)

### IV. Bibliothèque

Rangez à part les matières que vous ne possédez pas et les formules venues d'ailleurs. Une formule indique ce que vous avez en stock et ce qu'il vous manque. Une référence passe dans votre stock avec **Ajouter à mon stock**, et **Créer ma copie pour modifier** fait d'une formule externe votre propre version.

![Formule de la bibliothèque : trois matières sur six ne sont pas en stock](docs/captures/bibliotheque.png)

### V. Paramètres

Importez des données, téléchargez une copie de votre travail et fusionnez les matières en double.

## Vos données

- **Fichiers :** votre travail est dans `data.json` et la bibliothèque dans `bibliotheque.json`, dans le dossier que vous avez choisi. Le programme ne les touche jamais lors d'une installation ou d'une mise à jour.
- **Enregistrement :** chaque modification est enregistrée automatiquement, par écriture d'un fichier temporaire puis remplacement : un fichier n'est jamais laissé à moitié écrit. Le point à côté du logo indique l'état.
- **Sauvegardes :** dans le dossier `sauvegardes` à côté de vos données, L'Orgue garde une copie datée au plus toutes les 10 minutes (`sauvegardes\automatiques`), et une copie complète avant chaque nouvelle version (`sauvegardes\avant-version-…`). Chaque PC en garde aussi une dans `%APPDATA%\l-orgue\archives`.
- **Revenir en arrière :** fermez L'Orgue, remplacez `data.json` par la copie choisie (renommée `data.json`), puis relancez.
- **Réglages de ce PC :** le dossier de données choisi est noté dans `%APPDATA%\l-orgue\reglages.json`. Il se change depuis le menu.

### Utiliser L'Orgue sur deux ordinateurs

Vous pouvez placer le dossier de données dans un dossier synchronisé (NAS, OneDrive, Dropbox…). N'ouvrez alors L'Orgue que sur un ordinateur à la fois : chaque PC signale sa présence, et L'Orgue vous prévient si l'autre l'a ouvert, en vous proposant la lecture seule. Après un plantage, ce signal disparaît seul au bout de 5 minutes ; vous pouvez aussi choisir « Ouvrir quand même ». L'Orgue signale aussi les copies en conflit créées par la synchronisation, sans jamais les fusionner.

## En cas de problème

| Ce que vous voyez | Que faire |
|---|---|
| « Windows a protégé votre ordinateur » | Voir l'avertissement SmartScreen ci-dessus. |
| « Dossier de données introuvable » | Le dossier choisi est absent ou injoignable (disque débranché, synchronisation arrêtée). Rétablissez-le puis cliquez sur **Réessayer**, ou choisissez un autre dossier. |
| « Aucun data.json dans ce dossier » | Choisissez le dossier qui contient vos données, ou commencez avec les données d'exemple. |
| « Lecture seule » dans la barre de la fenêtre | Vos données ont été écrites par une version plus récente de L'Orgue (sur un autre PC) ou sont ouvertes ailleurs. Mettez L'Orgue à jour, ou fermez-le sur l'autre PC. |
| Copies en conflit signalées | Comparez-les avec `data.json` et gardez la bonne. L'Orgue ne les fusionne jamais. |

## Bon à savoir

- **Sécurité :** L'Orgue ne remplace pas la vérification des fiches de sécurité ni des limites IFRA. Consultez toujours la source officielle avant d'utiliser une matière.
- **Fiches techniques :** [The Good Scents Company](http://www.thegoodscentscompany.com/) et [Scentree](https://www.scentree.co/) sont de bonnes sources pour les remplir.
- **Modèles de fiches :** [docs/FORMATS_VIERGES.md](docs/FORMATS_VIERGES.md) donne des modèles vierges de matière, de référence et de formule. Les règles d'interface sont dans [docs/DESIGN.md](docs/DESIGN.md).

## Développement

Il faut [Node.js](https://nodejs.org/) (version LTS).

```bash
npm ci        # outils de développement (Electron, electron-builder)
npm start     # lance L'Orgue depuis le code source
npm test      # tests
npm run construire   # construit l'installeur dans dist\
```

Lancé depuis le code source, L'Orgue est en **mode développement** : badge « DEV », réglages séparés (`%APPDATA%\l-orgue-dev`), port 3849. Il ne s'ouvre que sur un dossier de test, reconnu au fichier `DONNEES-DE-TEST.txt` qu'il contient, et refuse le dossier de données de l'application installée.

Une version se publie en poussant un tag `vX.Y.Z` égal à la version de `package.json` : GitHub Actions lance les tests, construit l'installeur et le publie dans une Release.

## Licence

L'Orgue est un logiciel libre sous licence [GNU GPL v3 ou ultérieure](LICENSE). Il est fourni sans aucune garantie.
