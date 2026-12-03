---
name: Chouette TV
description: Télévision et médiathèque à parcourir à la télécommande depuis le salon.
colors:
  canvas: "#050507"
  page: "#0c0e14"
  overlay: "#12151c"
  control: "#171b24"
  stroke: "#343946"
  text: "#f5f5f7"
  secondary: "#a7adbb"
  focus: "#ffffff"
rounded:
  control: "8px"
  panel: "14px"
  poster: "16px"
spacing:
  edge: "64px"
  edge-compact: "24px"
  navigation-height: "88px"
---

## Overview

Les affiches, les noms de chaînes et le programme guident le regard. Les onglets restent en haut dans la médiathèque, la recherche et les réglages. Le logo ouvre les profils. En direct, Films et Séries présentent des rangées d’affiches par catégorie, avec les favoris et les contenus à reprendre en tête. Le guide s’ouvre depuis En direct sous les onglets, les fiches utilisent le plein écran. Les commandes de lecture laissent l’image occuper l’essentiel du cadre.

## Colors

Le catalogue utilise un fond presque noir avec une teinte froide discrète. Les formulaires et commandes utilisent des surfaces opaques. Le texte secondaire sert aux horaires, aux métadonnées et aux aides réellement nécessaires. Les erreurs et les actions destructives gardent leur propre contraste.

## Typography

Police système sans empattement, avec Helvetica Neue et Arial selon le système. En 1080p, les titres catalogue sont à 36 px et les titres plein écran à 44 px. Les libellés de navigation et de réglages sont à 20 px. Les horaires du guide utilisent des chiffres tabulaires.

## Layout

La barre mesure 88 px de haut. La marge de 64 px descend à 24 px dans les vues compactes. Chaque rubrique de catalogue affiche une rangée horizontale par catégorie. En direct garde le Guide TV au-dessus des rangées. Seules la rangée active et ses voisines montent leurs affiches, et chaque rangée ne monte que les affiches proches de la position courante. Le guide aligne les chaînes à gauche et le programme sur l’axe horaire.

## Components

Le focus est un contour blanc sur les affiches et les avatars, et un fond blanc sur les boutons d’action. Les boutons de commande et les champs de saisie reprennent la forme en capsule de la navigation principale. Les champs ont un fond sombre et un contour blanc au focus. Le fond devient clair pendant la saisie. Les pictogrammes utilisent les mêmes contours monochromes, avec des extrémités arrondies et la couleur du libellé. Le profil actif reste indiqué dans le sélecteur. Les cartes sans illustration utilisent un nom lisible. Les réglages s’ouvrent sous les onglets, avec une colonne de commandes et des champs alignés sur le même bord.

## Do's and Don'ts

- Préserver les flèches gauche et droite pour les onglets, et l’axe vertical entre la barre et le panneau.
- Garder le focus visible après un changement de rangée et au retour d’une fiche ou d’un panneau.
- Utiliser les visuels des sources et les logos de la variante en cours. Les avatars restent locaux.
- Privilégier les changements de focus immédiats. Limiter l’animation continue à l’indication d’un chargement en cours et respecter la préférence de mouvement réduit.
- Vérifier les libellés FR, EN et NL, le retour à la télécommande, et les vues 1080p et 720p avant de clore une modification.
