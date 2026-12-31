# Publier Chouette TV

## Publier sur GitHub et mettre à jour Apps2Samsung

Après fusion sur `main`, **Check application** valide la révision. Si la version
de `app/config.xml` dépasse la dernière version publique, **Publish Android TV and
Samsung Tizen** publie automatiquement les deux paquets sur GitHub. Une version
identique est ignorée. Pour préparer une sortie, augmenter la version au format
`X.Y.Z` dans la PR à livrer. Le workflow crée lui-même le tag et les notes.

### Signature et contrôles

Les runners Ubuntu de GitHub compilent et vérifient les deux applications depuis
l’export public du même commit. Le job de signature utilise l’environnement
`tv-release`, limité à la branche `main` dans Settings → Environments.
Y conserver le PKCS#12 Android d’origine encodé en base64 dans
`ANDROID_KEYSTORE_BASE64` et son mot de passe dans `ANDROID_KEYSTORE_PASSWORD`.
Garder une sauvegarde hors ligne pour les futures mises à jour.

Seule l’étape de signature reçoit ces secrets. La clé temporaire est supprimée en
fin d’étape. La publication dispose seule du droit d’écriture et contrôle le
certificat Android, la version, le bundle Tizen, l’alignement et les sommes SHA-256.
Le brouillon doit contenir exactement quatre fichiers vérifiés par téléchargement.

| Paquet | Somme SHA-256 |
| --- | --- |
| `chouette-tv.apk` signé pour Android TV | `chouette-tv.apk.sha256` |
| `chouette-tv-v1.1.7-unsigned.wgt` pour Tizen (exemple) | `SHA256SUMS.txt` |

Apps2Samsung signe le WGT pour chaque téléviseur lors de l’installation.

### Vérification et reprise

Le lancement manuel sur `main` compile et signe la version courante, même si elle est déjà publiée.
Cocher **Publish a pending version after verification** pour publier une nouvelle version.
Après un échec, relancer les jobs en erreur. La reprise complète le brouillon
du même commit et compare les fichiers octet par octet. En cas de conflit,
examiner le brouillon avant toute intervention. Une version publique est définitive.
Après publication, le workflow vérifie les quatre téléchargements anonymes.
Pour répéter le contrôle depuis le commit du tag avec le SDK Android installé,
exécuter `node tools/release.js public v1.1.7` en adaptant la version.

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
