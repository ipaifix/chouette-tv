# Android TV et Google TV

La version Android de Chouette TV reprend l’interface de l’application et utilise
le lecteur natif LibVLC. L’interface est conçue pour les téléviseurs et les boîtiers sous
Android TV ou Google TV. Le manifeste accepte Android 7 (API 24) ou plus récent.
Les Fire TV sous Fire OS 6 ou plus récent peuvent installer l’APK si leur logiciel
autorise l’installation manuelle. Les appareils Amazon sous Vega OS utilisent un autre
format d’application.

## Installer l’APK

Télécharger `chouette-tv.apk` depuis les [releases GitHub](https://github.com/ipaifix/chouette-tv/releases)
dès qu’une release Android signée est publiée. Pour tester une branche,
l’artefact `chouette-tv-android-debug` d’un run GitHub Actions contient
`app-debug.apk`. La version de test a sa propre identité et ses propres données.

Ouvrir l’APK depuis un gestionnaire de fichiers autorisé à installer des
applications, ou utiliser ADB avec les [Android Platform-Tools](https://developer.android.com/tools/releases/platform-tools).
Pour ADB, activer le débogage dans les options développeur de l’appareil.
Le mode de connexion et les menus varient selon le fabricant. Pour le
débogage sans fil avec un code d’association, utiliser `adb pair ADRESSE:PORT`
avec le port d’association affiché, puis `adb connect ADRESSE:PORT` avec le
port de connexion.

```sh
adb devices
adb install -r chouette-tv.apk
```

Accepter l’autorisation de débogage sur l’appareil si elle s’affiche.
Chouette TV devrait apparaître dans les applications du lanceur.

Pour mettre à jour depuis la TV, [Open Shelf](https://github.com/wingedpanther/openshelf)
peut installer l’APK d’une release publique en recherchant exactement
`ipaifix/chouette-tv`. Si Chouette TV est masquée, activer l’affichage des
lecteurs IPTV dans les réglages d’Open Shelf.

## Compiler sur Mac

Installer Android Studio ou les outils SDK en ligne de commande. Le build
utilise Node.js 22, un JDK 17 ou 21, [Gradle 8.13](https://gradle.org/releases/),
la plateforme Android 36 et les Build Tools 35.0.0. Installer aussi
`platform-tools` pour ADB.

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
sdkmanager 'platforms;android-36' 'build-tools;35.0.0' 'platform-tools'
gradle -p android :app:assembleDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Ouvrir `android/` dans Android Studio si tu préfères l’IDE. Si l’IDE ne trouve
pas Node.js, lancer le build depuis le terminal où `fnm` est actif. La
variable `NODE` permet aussi d’indiquer un chemin absolu. Android 36 est la
plateforme de compilation. Pour les essais, utiliser un appareil physique
ou une image d’émulateur Android TV correspondant à la version visée.
Les APK de débogage sont signés avec la clé de l’environnement qui
les fabrique. Pour mettre à jour une installation de test, réutiliser cette
clé ou installer la version signée publique à côté.

Pour une variante locale, passer `-Pbranding=private/personal.json` à Gradle.
Elle utilise un identifiant Android dérivé du `packageId` Tizen de sa
configuration et des ressources générées hors des fichiers suivis.

## Publier une release Android

La signature de distribution reste sur le Mac. Android exige la même clé
pour mettre à jour une installation existante. Conserver une sauvegarde
chiffrée hors du dépôt. Ne jamais régénérer une clé pour contourner un échec.

Le dossier local ignoré `private/android-signing/` contient `chouette-tv.p12`
(une identité PKCS#12) et `password` (une ligne, mot de passe commun au magasin
et à la clé). Les deux fichiers doivent appartenir à l’utilisateur, en mode
`600`, sans lien symbolique. `CHOUETTE_SIGNING_DIR` permet d’indiquer le chemin
absolu de ce dossier sur le Mac depuis une autre copie de travail. Le mot de
passe est lu par `apksigner` depuis le fichier. Les outils de compilation ne
reçoivent que les sources publiques.

Lancer le [processus commun Android et Tizen](PUBLICATION.md#publier-sur-github-et-mettre-à-jour-apps2samsung).
Le Mac vérifie l’alignement des bibliothèques natives sur 16 Kio, la signature,
l’empreinte publique du certificat des versions 1.1.1 et 1.1.6, l’identifiant
Android public, l’activité Android TV et les deux numéros de version.
Les commandes hébergées de GitHub ne signent aucun paquet.

Le `versionCode` vaut `MAJOR × 1 000 000 + MINOR × 1 000 + PATCH`,
avec au plus trois chiffres pour les deux derniers champs. Publier les tags dans
l’ordre croissant.

## Qualification sur téléviseur

Tester l’assistant de démarrage et le clavier, la navigation et
les appuis longs, un catalogue M3U et un catalogue Xtream, le guide, un direct
HLS et un film avec reprise. Vérifier la réouverture et la conservation des
profils et favoris après mise à jour. Le catalogue est conservé dans IndexedDB,
les réglages dans le stockage local de la WebView. Android désactive la
sauvegarde automatique de l’application.

Le lecteur natif lit le HLS et les flux MPEG-TS. Pour le direct Xtream, il tente
le MPEG-TS sur le même serveur si le HLS échoue au démarrage. Ce repli couvre
aussi les liens au format Xtream importés depuis une playlist M3U. Il décode les pistes
audio et les transmet en PCM, y compris les pistes Dolby Digital et Dolby Digital
Plus prises en charge par LibVLC. La WebView continue de gérer l’interface et le
catalogue.

L’APK Android utilise [LibVLC Android 3.6.5](https://central.sonatype.com/artifact/org.videolan.android/libvlc-all/3.6.5),
distribué par VideoLAN sous [LGPL 2.1](https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html).
Le [code de LibVLC Android](https://code.videolan.org/videolan/libvlcjni) est disponible auprès de VideoLAN.
