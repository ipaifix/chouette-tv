# Données et confidentialité — Chouette TV

Ce document couvre Chouette TV 1.1.0 sur Samsung Tizen et Android TV / Google TV.

L’application ne fournit pas de compte Chouette TV ni de serveur de contenus.
Elle ne contient pas de fournisseur, playlist ou identifiants préconfigurés.
Les profils de personnes sont locaux à l’appareil.

## Données enregistrées sur l’appareil

- Adresse du serveur IPTV, identifiant et mot de passe ; URL de playlist et EPG.
- Cache du catalogue et du guide, métadonnées et URL nécessaires à la lecture.
- Noms de profils, langues, favoris, recherches, suivis et positions de reprise.

Sur Samsung, la persistance utilise localStorage, les préférences Tizen et des
fichiers dans l’espace privé `wgt-private/`. Sur Android, les réglages utilisent
localStorage et le catalogue utilise IndexedDB dans la WebView. La sauvegarde
automatique Android est désactivée pour l’application. Les identifiants de
connexion sont nécessaires au fonctionnement
et **ne sont pas chiffrés par l’application**. Les identifiants opaques des
sources/profils évitent certaines répétitions ; ils ne rendent pas anonymes
les données privées d’un utilisateur.

Les URL Xtream sont reconstruites depuis les réglages quand possible. Une
playlist M3U peut contenir des accès dans ses URL ; ces URL peuvent rester dans
les caches et favoris. Les anciennes versions de développement écrivaient dans
`documents/`. Cette version ne relit plus ces fichiers partagés, afin qu’une
nouvelle installation ne récupère pas d’anciens accès. Les réglages encore
présents dans localStorage ou les préférences restent utilisables après une mise
à jour. Les anciennes copies ne sont pas supprimées automatiquement.

## Destinataires et connexions

Le fournisseur configuré reçoit les requêtes de compte, catalogue, guide et
lecture, ainsi que l’adresse IP et les informations techniques du client.
Les hôtes des affiches/logos référencés dans le catalogue reçoivent aussi les
requêtes d’images. Les règles de confidentialité de ces tiers s’appliquent.
Préférer HTTPS ; l’application accepte également HTTP selon la source.

Le lecteur de développement dans un navigateur peut télécharger hls.js depuis
jsDelivr. Cela ajoute une requête à ce service. Le lecteur Samsung utilise
AVPlay. Sur Android, LibVLC lit les flux fournis par la source. Aucun service de télémétrie du projet n’est intégré dans cette version.

## Effacement et support

Dans Réglages → Données et confidentialité → Effacer toutes les données,
une confirmation supprime les accès, profils, favoris, historiques et caches
de cette application. Sur Android, elle couvre localStorage et les caches
IndexedDB de la WebView. Sur Samsung, elle couvre localStorage, les préférences,
les fichiers privés connus et les anciens fichiers connus dans `documents/`.
Les données des autres applications ne sont pas concernées. L’application
redémarre au premier lancement après succès. Un échec d’accès au stockage est
signalé et ne donne pas lieu à une confirmation d’effacement complet.

Les fichiers privés sont destinés à suivre le cycle de vie de l’application.
L’effacement par désinstallation et le parcours manuel restent à qualifier
sur les modèles Samsung ciblés, notamment après une ancienne installation de
développement. Révoquer auprès du fournisseur tout accès compromis.

Ne jamais joindre de compte, playlist privée, journal brut ou capture montrant
des identifiants à une issue publique. Fournir des exemples fictifs sur
`example.invalid`, une description et la version utilisée.

Contact public du projet : **chouette-tv@ouifix.fr**. Ne pas envoyer de mot de
passe ni de playlist privée au support. Les données restent sur votre appareil
et les éventuels serveurs de vos fournisseurs ; le support ne peut pas les
effacer à distance.

Avant publication, compléter l’identité légale du responsable, publier cette
politique et sa [version anglaise](privacy.en.md) à une URL HTTPS stable,
et préciser les obligations applicables aux pays de diffusion. Le choix du
contact ne vaut pas définition de l’identité légale de l’éditeur.
