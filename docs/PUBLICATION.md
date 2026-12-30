# Publier Chouette TV

## Publier sur GitHub et mettre à jour Apps2Samsung

La signature Android se fait sur le Mac. Les builds hébergés sont non signés.
La commande `publish` utilise GitHub CLI pour créer un brouillon et le rendre
public seulement après vérification des quatre téléchargements.

### Une fois sur le Mac

- Installer Node.js 22, Git, Bash, zip, unzip, curl et les
  [outils Android](ANDROID.md#compiler-sur-mac). Le SDK et Gradle déjà installés
  dans `dist/android-local/` sont détectés sur le Mac. Ailleurs, définir
  `JAVA_HOME`, `ANDROID_HOME` et placer Gradle 8.13 dans le PATH.
- Conserver la [clé de mise à jour Android](ANDROID.md#publier-une-release-android)
  sur le Mac. Aucun secret de signature à configurer dans GitHub Actions.
- Pour la publication uniquement, installer [GitHub CLI](https://cli.github.com/)
  et se connecter avec le compte autorisé sur le dépôt public (`gh auth login --web`).
  Vérifier la connexion avec `gh auth status --hostname github.com`.
  Ne jamais placer un jeton dans le dépôt, les notes ou les arguments de commande.

### Préparer et vérifier

Sur une copie propre de `main`, après intégration du code et du nouveau numéro
dans `app/config.xml`, utiliser le même tag stable pour les deux plateformes.
Exemple pour la prochaine version, à adapter :

```sh
git switch main
git pull --ff-only
node tools/release.js prepare v1.1.7
node tools/release.js verify v1.1.7
```

La préparation refuse un arbre modifié, un tag local contradictoire ou une version
différente. Elle exécute les tests et l’audit de confidentialité, exporte les
sources publiques, puis lance Gradle et la construction Tizen depuis cet export.
Le résultat apparaît seulement après succès dans `dist/releases/v1.1.7/`.
`commit.txt` identifie la révision. Seuls ces quatre fichiers de `assets/`
sont destinés à GitHub :

| Paquet | Somme SHA-256 |
| --- | --- |
| `chouette-tv.apk` signé pour Android TV | `chouette-tv.apk.sha256` |
| `chouette-tv-v1.1.7-unsigned.wgt` pour Tizen | `SHA256SUMS.txt` |

Tester la mise à jour sur Android TV et Tizen, sans désinstaller l’application.
Conserver le dossier pour reprendre un transfert. Pour reconstruire, déplacer
l’ancien dossier hors du chemin cible. La commande refuse de l’écraser.
`CHOUETTE_OFFLINE=1` utilise les dépendances Gradle déjà en cache.
La préparation locale peut continuer si GitHub Actions attend un serveur.

### Publier après validation

Préparer les notes publiques dans un fichier Markdown hors des sources et des
quatre fichiers de distribution. La commande suivante **publie** la version :

```sh
node tools/release.js publish v1.1.7 dist/notes-v1.1.7.md
```

- Le commit préparé doit toujours être celui de `main` local et distant, avec
  **Check application** réussi sur ce SHA. Une CI en attente bloque la mise en
  ligne. Un tag existant doit désigner ce commit, la version doit augmenter.
- L’outil crée un brouillon ciblant ce SHA, transfère les quatre fichiers et
  compare chaque téléchargement avec la copie locale. Il vérifie de nouveau
  la source avant de rendre la release publique, puis retélécharge les fichiers
  sans authentification et contrôle le tag.
- En cas d’interruption avant publication, relancer la même commande. Seuls les
  fichiers absents du brouillon de ce SHA sont envoyés. Si un fichier est
  incomplet, différent ou en trop, contrôler le brouillon avant de le corriger.
  L’outil refuse de remplacer une version publique.
- En cas de doute après la publication, vérifier les quatre liens depuis un
  checkout propre de la révision publiée avec
  `node tools/release.js public v1.1.7`. Cette vérification est aussi déclenchée
  par GitHub Actions pour les releases stables. En cas d’échec, examiner les
  fichiers publics avant toute intervention sur la release.

Le workflow manuel **Validate Android and Tizen packages** sur `main` lance
`node tools/release.js ci v1.1.7`. Il compile les deux paquets **non signés**,
les contrôle et les regroupe en un artefact de diagnostic. L’APK de ce lot
ne peut pas alimenter la commande de publication.

Apps2Samsung synchronise séparément la version de `main`. Vérifier sa version
dans le [catalogue](https://apps2samsung.com/catalog/resolved.json) après la
synchronisation. Le [manifeste communautaire](https://raw.githubusercontent.com/Apps2Samsung/tizen-community-packages/main/packages/ipaifix__chouette-tv.json)
compile `app/` sur `main` à chaque mise à jour. Le WGT joint à la release
reste disponible pour une installation manuelle pendant ce délai.

## Export public contrôlable

```sh
./tools/check.sh
node tools/privacy-audit.js --history
node tools/prepare-public.js
node tools/privacy-audit.js --tree dist/public-source
```

L’export `dist/public-source/` utilise une liste explicite de fichiers. Il
contient un projet Chouette TV reconstruit, les tests et la documentation.
Il exclut `.git`, les configurations personnelles, notes de comptes,
brouillons de courriels, photos, anciens screenshots, fichiers graphiques
locaux, rapports issus d’une source réelle, playlists, paquets signés et état
de déploiement. Il ne retire rien de la copie de travail d’origine.

Le scanner signale uniquement fichiers/objets, lignes et types d’anomalie,
jamais les valeurs sensibles. Il recherche accès connus, clés/tokens usuels,
URL authentifiées, adresses personnelles, chemins de compte et IP privées.
Pour ajouter des valeurs spécifiques à surveiller, créer localement
`private/audit-patterns.json` contenant un tableau de chaînes d’au moins cinq
caractères. Ne jamais publier ce fichier ni le rapport d’historique brut.

Un résultat sans signalement signifie « aucune correspondance aux règles ».
Ce n’est pas une preuve absolue d’absence de secret. Vérifier manuellement
les images, documents, métadonnées, pièces jointes et futures contributions.
Les PNG du branding généré ne conservent pas les métadonnées auxiliaires.

## Historique Git et identité

L’audit `--history` inspecte tous les objets locaux, y compris ceux accessibles
par reflog ou devenus inaccessibles, et compte les identités auteur/committer
sans afficher leurs adresses. Les noms/emails de commits sont des données
publiques si cet historique est poussé. `.gitignore` ne nettoie ni les fichiers
déjà suivis ni l’historique.

Les signalements distinguent `branch-or-tag` (branche locale/distante ou tag),
`local-reference-only` (autre référence locale, notamment snapshot) et
`local-object-only` (objet conservé sans référence actuelle). Un objet local
sans référence n’est pas envoyé par un push normal ; sa présence ne prouve
pas une exposition distante. Ne pas transmettre le dossier `.git` en archive
ni pousser toutes les références avec `--mirror` depuis la copie privée.

Le dépôt public doit utiliser une identité Git publique choisie. Avant chaque
publication, vérifier les fichiers suivis avec `git status`, puis exécuter les
contrôles. Un accès déjà publié doit être révoqué ; supprimer sa ligne ou
réécrire l’historique ne suffit pas.

## Points à finaliser

- Disponibilité du nom Chouette TV : la recherche Web ne vaut pas une recherche de marques.
- URL et compte public du projet ; adresse/contact publics choisis.
- URI et identifiants Samsung finaux ; certificat de diffusion conservé hors Git.
- Politique de confidentialité avec contact et URL publics.
- Description du store, screenshots avec données fictives et droits de tous les assets.
- Source de test pour reviewers : aucun ancien flux n’est présenté comme garanti disponible ou autorisé.
- Qualification sur les TV cibles et vérification d’un premier lancement sans donnée personnelle.

Les écritures utilisent `wgt-private`, sans import automatique des anciens fichiers
partagés. Réglages → Données et confidentialité permet un effacement confirmé.
L’économiseur suit les états du lecteur ; une perte réseau affiche une notification
persistante. Les essais physiques sur TV restent indispensables.

Pour préparer une copie finale :

```sh
node tools/prepare-public.js dist/release-source --release
```

Ce contrôle vérifie la présence de `LICENSE`. Il ne certifie pas l’acceptation
Samsung ou l’absence de toute donnée personnelle. Examiner la copie finale
avant de la publier.
