# Adom CLI

Adom lit les plannings PlanInfo et iCalendar depuis un terminal. Il permet de les afficher ensemble, de repérer leurs chevauchements et d’exporter des interventions au format `.ics`.

## Installation

Installez Node.js 22 ou une version plus récente. Ouvrez ensuite un terminal à la racine du projet, là où se trouve `package.json`, puis installez les dépendances.

```powershell
npm.cmd ci
```

Sur macOS ou Linux, utilisez `npm ci`.

## Premier essai

Les deux plannings fictifs dans `exemples/` permettent de tester l’installation.

```powershell
node bin/adom.js conflits exemples/S20_Dom_Martin.pla exemples/externe.ics --annee 2026
```

La commande affiche un chevauchement le **11 mai 2026 de 08:20 à 08:50**, heure de Paris.

## Commandes principales

Remplacez les chemins `chemin/vers/...` par les chemins de vos fichiers. Adom accepte les chemins relatifs et absolus, y compris vers des fichiers situés en dehors du dossier du projet. Gardez les guillemets si un chemin contient des espaces.

### Vérifier un ou plusieurs plannings

```powershell
node bin/adom.js verifier "chemin/vers/planning.pla" "chemin/vers/calendrier.ics"
```

Cette commande contrôle la structure des fichiers et indique le nombre d’interventions ou d’événements lus.

### Afficher un ou plusieurs plannings

```powershell
node bin/adom.js afficher "chemin/vers/planning.pla" "chemin/vers/calendrier.ics" --annee 2026
```

| Option | Effet |
| --- | --- |
| `--jour 2026-05-11` | Affiche une journée au format AAAA-MM-JJ. |
| `--semaine 20` | Affiche une semaine ISO. Ajoutez `--annee` et choisissez entre `--jour` et `--semaine`. |
| `--domicile "Martin"` | Filtre les interventions par nom du bénéficiaire ou par adresse. |
| `--par-domicile` | Regroupe les interventions par domicile. |
| `--format liste` | Affiche les interventions en liste. La grille est le format par défaut. |
| `--couleurs` | Colore les colonnes sur un terminal compatible. |

Sur un terminal étroit, l’affichage passe automatiquement en liste si la grille ne tient pas.

### Chercher les chevauchements

Fournissez au moins deux fichiers distincts.

```powershell
node bin/adom.js conflits "chemin/vers/planning-a.pla" "chemin/vers/planning-b.ics" --annee 2026
```

Chaque résultat indique la plage horaire commune et les deux créneaux concernés. Adom indique quand il reconnaît la même intervention dans un planning de domicile et un planning d’intervenant.

### Exporter un planning au format iCalendar

```powershell
node bin/adom.js exporter "chemin/vers/planning.pla" --annee 2026 --sortie "planning-exporte.ics"
```

Ici, `planning-exporte.ics` est créé dans le dossier courant. Si ce nom existe déjà, choisissez un autre nom de sortie. Vous pouvez aussi indiquer un chemin vers un dossier existant.

## Année et fuseau horaire

Remplacez `2026` par l’année de votre planning. L’option `--annee` est nécessaire pour dater les fichiers `.pla` et pour utiliser le filtre `--semaine`. La commande `verifier` peut contrôler la structure d’un `.pla` sans année.

Le fuseau par défaut est `Europe/Paris`. Pour en choisir un autre, ajoutez par exemple `--fuseau UTC`.

## Aide et tests

```powershell
node bin/adom.js --help
node bin/adom.js help exporter
node bin/adom.js --version
npm.cmd test
```

Remplacez `exporter` par le nom de la commande dont vous voulez consulter l’aide. Sur macOS ou Linux, utilisez `npm test` pour lancer les tests Jasmine.

## Structure du projet

| Emplacement | Rôle |
| --- | --- |
| `bin/adom.js` | Commandes de la CLI définies avec Caporal. |
| `src/planinfo.js` et `src/icalendar.js` | Lecture des fichiers `.pla` et `.ics` et export iCalendar. |
| `src/calendriers.js` et `src/dates.js` | Chargement des fichiers, conversion des dates et validation du fuseau. |
| `src/conflits.js` et `src/affichage.js` | Calcul des chevauchements et affichage dans le terminal. |
| `spec/` | Tests Jasmine et leur configuration. |
| `exemples/` | Deux plannings fictifs pour essayer les commandes. |
| `.github/workflows/tests.yml` | Exécution automatique des tests sur GitHub. |

## Formats pris en charge

- **PlanInfo (`.pla`)** — Une plage comme `S1_19` répète la semaine type de la semaine ISO 1 à la semaine ISO 19, bornes incluses. Les demi-heures consécutives identiques d’une même journée sont regroupées.
- **iCalendar (`.ics`)** — Adom lit les événements datés et les journées entières. Fournissez les occurrences individuellement pour les événements récurrents. Un import suivi d’un export conserve les horaires, le titre et le lieu des événements, avec des identifiants générés à l’export.

À titre de transparence, le readme et la documentation ont été générés en partie par assistant IA (claude).
