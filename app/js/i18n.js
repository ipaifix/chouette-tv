/* Interface languages. French strings in the code are the lookup keys; English and Dutch come from
 * the tables below, and anything missing falls back to the French source. The language is the saved
 * choice, else the TV language, except in setup where the default is English. */
var I18n = (function () {
    'use strict';

    var SUPPORTED = ['fr', 'en', 'nl'];
    var NAMES = { fr: 'Français', en: 'English', nl: 'Nederlands' };
    var TABLES = {
        en: {
            "Impossible de charger l’épisode à reprendre": "Could not load the episode to watch",
            "À regarder plus tard": "Watch later",
            "Ma liste": "My list",
            "Ajouté à la liste à regarder": "Added to Watch later",
            "Retiré de la liste à regarder": "Removed from Watch later",
            "Accueil": "Home",
            "En direct": "Live TV",
            "Guide TV": "TV guide",
            "Films": "Movies",
            "Séries": "Series",
            "Recherche": "Search",
            "Rechercher": "Search",
            "Réglages": "Settings",
            "Chaîne": "Channel",
            "chaîne": "channel",
            "chaînes": "channels",
            "Série": "Series",
            "série": "series",
            "séries": "series",
            "Film": "Movie",
            "film": "movie",
            "films": "movies",
            "titre": "title",
            "titres": "titles",
            "Épisode": "Episode",
            "Épisodes": "Episodes",
            "Saison": "Season",
            "Saisons": "Seasons",
            "Catégorie": "Category",
            "Catégories": "Categories",
            "Catalogue": "Catalog",
            "Contenus": "Content",
            "Contenu": "Content",
            "Fiche": "Details",
            "Favoris": "Favorites",
            "Favori": "Favorite",
            "Continuer à regarder": "Continue watching",
            "Derniers ajouts": "Recently added",
            "Tous les films": "All movies",
            "Toutes les séries": "All series",
            "Toutes les chaînes": "All channels",
            "Sans catégorie": "Uncategorized",
            "Quitter": "Exit",
            "Quitter {app} ?": "Exit {app}?",
            "Oui": "Yes",
            "Non": "No",
            "Menu principal": "Main menu",
            "Rubriques": "Sections",
            "Inconnu": "Unknown",
            "Athéna": "Athena",
            "Bienvenue": "Welcome",
            "Votre source": "Your source",
            "Votre profil": "Your profile",
            "Choisissez la langue de l’interface.": "Choose the interface language.",
            "Comment souhaitez-vous connecter vos chaînes ?": "How do you want to connect your channels?",
            "Playlist M3U": "M3U playlist",
            "Continuer": "Continue",
            "Choisissez le nom affiché pour ce profil sur l’appareil.": "Choose the name shown for this profile on the device.",
            "Nom du profil": "Profile name",
            "Guide TV (facultatif)": "TV guide (optional)",
            "Source active : {source}": "Active source: {source}",
            "Aucune source enregistrée": "No saved source",
            "Source IPTV": "IPTV source",
            "Langue": "Language",
            "Profils": "Profiles",
            "Stéréo": "Stereo",
            "Aspect": "Aspect",
            "Aspect · {mode}": "Aspect · {mode}",
            "Aspect : {mode}": "Aspect: {mode}",
            "Original": "Original",
            "Étiré": "Stretch",
            "Boîtes aux lettres": "Letterbox",
            "Large 4:3": "Wide 4:3",
            "Audio": "Audio",
            "Sous-titres": "Subtitles",
            "Désactivé": "Off",
            "Audio {n}": "Audio {n}",
            "Sous-titres {n}": "Subtitle {n}",
            "Programme — {name}": "Schedule — {name}",
            "Actualisation…": "Refreshing…",
            "Choisis TV, Films ou Séries": "Choose TV, Movies or Series",
            "Choisissez TV, Films ou Séries": "Choose TV, Movies or Series",
            "Actualiser le catalogue {app}": "Refresh the {app} catalog",
            "Récemment ajouté dans Séries": "Recently added in Series",
            "Récemment ajouté dans Films": "Recently added in Movies",
            "Mes séries suivies": "Series I follow",
            "Ajouts dans vos catégories": "New in your categories",
            "Selon vos contenus regardés et suivis": "Based on what you watch and follow",
            "Rien à afficher pour l’instant — ouvre En direct, Films ou Séries.": "Nothing to show yet — open Live TV, Movies or Series.",
            "Programme indisponible": "Program unavailable",
            "Sans image": "No image",
            "Aucune chaîne": "No channels",
            "Aucun titre": "No titles",
            "Aucun favori": "No favorites",
            "Aucun contenu pour {type}": "No content for {type}",
            "Rien à reprendre": "Nothing to resume",
            "Chargement de {name}…": "Loading {name}…",
            "Chargement…": "Loading…",
            "Chargement": "Loading",
            "Erreur sur l’accueil : {error}": "Home screen error: {error}",
            "Erreur du menu : {error}": "Menu error: {error}",
            "Films en cours": "Movies in progress",
            "Séries en cours": "Series in progress",
            "Reprendre ou retirer un contenu avec le menu Options": "Resume or remove an item with the Options menu",
            "Séries favorites": "Favorite series",
            "Chaînes favorites": "Favorite channels",
            "Choisir une saison": "Choose a season",
            "Guide TV chargé ({n} chaînes)": "TV guide loaded ({n} channels)",
            "Catalogue partiel — rubriques indisponibles conservées": "Partial catalog — unavailable sections kept",
            "Catalogue à jour": "Catalog up to date",
            "Maj catalogue échouée — dernier catalogue conservé": "Catalog update failed — keeping the last catalog",
            "Mise à jour du catalogue…": "Updating the catalog…",
            "Catalogue chargé · copie hors ligne non enregistrée (stockage indisponible ou plein)": "Catalog loaded · offline copy not saved (storage unavailable or full)",
            "{error} — vérifiez les réglages": "{error} — check the settings",
            "Erreur réseau": "Network error",
            "{label} : erreur réseau": "{label}: network error",
            "Bienvenue — configurez Xtream ou une URL M3U": "Welcome — set up Xtream or an M3U address",
            "Erreur de chargement : {error}": "Loading error: {error}",
            "Démarrage impossible : {error}": "Can’t start: {error}",
            "La playlist est vide ou invalide": "The playlist is empty or invalid",
            "Réponse API inattendue": "Unexpected API response",
            "Réponse API invalide": "Invalid API response",
            "{label} : réponse API invalide": "{label}: invalid API response",
            "{label} : authentification refusée": "{label}: authentication refused",
            "{label} : réponse API inattendue": "{label}: unexpected API response",
            "Série {id}": "Series {id}",
            "Xtream film": "Xtream movie",
            "Xtream : serveur, identifiant et mot de passe requis": "Xtream: server, username and password required",
            "Xtream : aucun contenu disponible": "Xtream: no content available",
            "Xtream : identifiants et série requis": "Xtream: credentials and series required",
            "Xtream : aucun épisode disponible pour cette série": "Xtream: no episodes available for this series",
            "Contenu indisponible": "Content unavailable",
            "Contenu introuvable": "Content not found",
            "Flux indisponible": "Stream unavailable",
            "Série introuvable": "Series not found",
            "Application fermée — fermez l’onglet du navigateur": "App closed — close the browser tab",
            "Le guide TV concerne les chaînes en direct": "The TV guide covers live channels",
            "Aucun programme disponible pour cette chaîne": "No programs available for this channel",
            "Ajoutez un guide TV dans les réglages pour afficher les programmes": "Add a TV guide in Settings to show programs",
            "Aucun guide TV — ajoutez une adresse EPG dans Réglages": "No TV guide — add an EPG address in Settings",
            "Guide TV invalide : données illisibles": "Invalid TV guide: unreadable data",
            "Pas de programme EPG": "No EPG program",
            "EPG non chargé": "EPG not loaded",
            "Programme non renseigné": "No program information",
            "Programmes en cours": "On now",
            "Progression de lecture": "Playback progress",
            "En pause": "Paused",
            "Chaîne précédente": "Previous channel",
            "Aucune chaîne précédente": "No previous channel",
            "2 h": "2 h",
            "Maintenant": "Now",
            "+ 2 h": "+ 2 h",
            "Aucune chaîne pour ce filtre. Désactivez-le pour afficher toutes les chaînes.": "No channels for this filter. Turn it off to show all channels.",
            "Chaînes précédentes": "Previous channels",
            "Chaînes suivantes": "Next channels",
            "À suivre  {time}   {title}": "Next  {time}   {title}",
            "Aperçu…": "Preview…",
            "Aperçu": "Preview",
            "Aperçu indisponible": "Preview unavailable",
            "Sélectionnez une chaîne": "Select a channel",
            "Erreur de démarrage : {error}": "Start-up error: {error}",
            "Lecture en cours": "Playing",
            "Cette position est indisponible": "This playback position is unavailable",
            "Lecture automatique bloquée": "Autoplay blocked",
            "Lecture terminée": "Playback finished",
            "Lecture impossible : {reason}": "Can’t play: {reason}",
            "cause inconnue": "unknown cause",
            "Lecteur vidéo HTML5 introuvable": "HTML5 video player not found",
            "Ce navigateur ne peut pas lire cette vidéo": "This browser can’t play this video",
            "Codecs incompatibles avec ce navigateur": "Codecs incompatible with this browser",
            "Lecture HLS indisponible dans ce navigateur": "HLS playback not available in this browser",
            "Lecture HLS interrompue : {type}": "HLS playback interrupted: {type}",
            "Lecture vidéo indisponible": "Video playback unavailable",
            "Commandes du direct": "Live controls",
            "Commandes de lecture": "Playback controls",
            "Audio & sous-titres": "Audio & subtitles",
            "Audio et sous-titres": "Audio and subtitles",
            "Aucune piste audio": "No audio tracks",
            "Aucune piste de sous-titres": "No subtitle tracks",
            "Impossible de changer de piste audio": "Couldn’t change the audio track",
            "Sous-titres : désactivés": "Subtitles: off",
            "Sous-titres : {track}": "Subtitles: {track}",
            "Impossible de changer de piste de sous-titres": "Couldn’t change the subtitle track",
            "Aucune lecture en cours": "Nothing is playing",
            "Aucune piste audio ou de sous-titres": "No audio or subtitle tracks",
            "VO non identifiée : piste actuelle conservée. Vérifiez dans Audio / sous-titres.": "Original audio not identified: keeping the current track. Check Audio / subtitles.",
            "Langue préférée indisponible sur ce contenu": "Preferred language not available for this content",
            "Impossible d’ajouter aux favoris": "Couldn’t add to favorites",
            "Retiré des favoris": "Removed from favorites",
            "Ajouté aux favoris": "Added to favorites",
            "Retirer des favoris": "Remove from favorites",
            "Ajouter aux favoris": "Add to favorites",
            "Impossible de suivre cette série": "Couldn’t follow this series",
            "Série retirée du suivi": "Series unfollowed",
            "Série suivie — les nouveaux épisodes iront dans Continuer à regarder": "Following — new episodes will appear in Continue watching",
            "Série suivie": "Following",
            "Série suivie — retirer": "Following — unfollow",
            "Suivre cette série": "Follow this series",
            "Suivre": "Follow",
            "Suivie": "Following",
            "Nouvel épisode · {name}": "New episode · {name}",
            "{n} nouveaux épisodes à suivre": "{n} new episodes to watch",
            "Impossible de supprimer": "Couldn’t remove",
            "Retiré de Continuer à regarder": "Removed from Continue watching",
            "Retirer de Continuer à regarder": "Remove from Continue watching",
            "{h} h {m} min": "{h} h {m} min",
            "{h} h": "{h} h",
            "{m} min": "{m} min",
            "{episode} · Vu": "{episode} · Watched",
            "Vu": "Watched",
            "{episode} · À suivre": "{episode} · Up next",
            "À suivre": "Up next",
            "En cours": "In progress",
            "Reprendre la lecture ?": "Resume playback?",
            "Reprendre la lecture": "Resume playback",
            "Reprendre": "Resume",
            "Depuis le début": "From the beginning",
            "Recommencer depuis le début": "Start over from the beginning",
            "Lire": "Play",
            "Épisode suivant": "Next episode",
            "{name} · Lecture dans {n} s": "{name} · Playing in {n} s",
            "Fin de la série": "End of series",
            "Qui regarde ?": "Who’s watching?",
            "Nom du profil": "Profile name",
            "Connexion impossible. Vérifiez la source puis réessayez.": "Connection failed. Check the source and try again.",
            "Ajouter un profil": "Add a profile",
            "Avatar": "Avatar",
            "Sans genre": "Neutral",
            "Homme": "Male",
            "Femme": "Female",
            "Enfant": "Child",
            "Choisissez un nom pour ce profil": "Choose a name for this profile",
            "Choisissez un avatar pour ce profil.": "Choose an avatar for this profile.",
            "8 profils maximum": "8 profiles maximum",
            "Ce contenu n’est plus disponible, mais il peut être retiré de la liste.": "This item is no longer available, but it can be removed from the list.",
            "Chargement des informations…": "Loading information…",
            "Chargement des épisodes…": "Loading episodes…",
            "Synopsis non fourni par la source.": "No synopsis provided by the source.",
            "Langue originale : {language}": "Original language: {language}",
            "{viewer} · {preset} · selon les pistes disponibles": "{viewer} · {preset} · depending on available tracks",
            "Épisodes {from} — {to} / {total}": "Episodes {from} — {to} / {total}",
            "Épisodes précédents": "Previous episodes",
            "Vu · {name}": "Watched · {name}",
            "Reprendre · {name}": "Resume · {name}",
            "Épisodes suivants": "Next episodes",
            "Saisons précédentes": "Previous seasons",
            "Saisons suivantes": "Next seasons",
            "Informations indisponibles. Vous pouvez réessayer.": "Information unavailable. You can try again.",
            "Réessayer": "Try again",
            "Audio interface · sans sous-titres": "Interface audio · no subtitles",
            "VO · sous-titres interface": "Original audio · interface subtitles",
            "Audio interface · sous-titres interface": "Interface audio · interface subtitles",
            "VO · sans sous-titres": "Original audio · no subtitles",
            "Personnalisé · {audio} / {subtitles}": "Custom · {audio} / {subtitles}",
            "Récent": "Recent",
            "Recherches récentes": "Recent searches",
            "Recherche…": "Searching…",
            "Aucun résultat pour « {query} ».": "No results for “{query}”.",
            "Précédents": "Previous",
            "Suivants": "Next",
            "Chaîne, film, série…": "Channel, movie, series…",
            "Compte IPTV (Xtream)": "IPTV account (Xtream)",
            "Adresse du serveur": "Server address",
            "Identifiant": "Username",
            "Votre identifiant": "Your username",
            "Mot de passe": "Password",
            "Votre mot de passe": "Your password",
            "•••• (enregistré)": "•••• (saved)",
            "Adresse de la playlist M3U": "M3U playlist address",
            "Enregistrer et recharger": "Save and reload",
            "Actualiser la source enregistrée": "Refresh the saved source",
            "Annuler": "Cancel",
            "Enregistrez d’abord un compte IPTV ou une playlist M3U": "Save an IPTV account or an M3U playlist first",
            "Renseignez le serveur, le compte et son mot de passe": "Enter the server, the account and its password",
            "Renseignez un compte Xtream ou une URL M3U": "Enter an Xtream account or an M3U address",
            "Utilisez une URL complète commençant par http:// ou https://": "Use a full address starting with http:// or https://",
            "Le serveur Xtream doit être une URL sans paramètres ni fragment": "The Xtream server must be an address without parameters or fragment",
            "Note : {rating}": "Rating: {rating}",
            "Avec : {cast}": "Cast: {cast}",
            "Réalisation : {director}": "Director: {director}",
            "Audio : {track}": "Audio: {track}",
            "Langue : {name}": "Language: {name}",
            "Données et confidentialité": "Data and privacy",
            "Connexion réseau interrompue. Vérifiez la connexion du téléviseur.": "Network connection lost. Check the TV’s network connection.",
            "Connexion réseau rétablie": "Network connection restored",
            "Ce lecteur ne fournit aucune chaîne, playlist ou abonnement. Utilisez uniquement des sources que vous êtes autorisé à consulter.": "This player supplies no channels, playlist or subscription. Only use sources you are allowed to access.",
            "Les accès IPTV, profils, favoris, recherches et positions de lecture sont enregistrés sur cet appareil. Les accès ne sont pas chiffrés par l’application. Votre fournisseur et les hébergeurs des images reçoivent vos requêtes et votre adresse IP.": "IPTV access details, profiles, favorites, searches and playback positions are stored on this device. Access details are not encrypted by the application. Your provider and image hosts receive your requests and IP address.",
            "Aucune télémétrie du projet.": "No project telemetry.",
            "Profil enregistré": "Profile saved",
            "Langue enregistrée": "Language saved",
            "Effacer toutes les données…": "Erase all data…",
            "Effacer toutes les données ?": "Erase all data?",
            "Les accès IPTV, tous les profils, favoris, historiques et caches de cette application seront supprimés. Vous devrez configurer votre source à nouveau.": "IPTV access details, every profile, favorite, history and cache for this app will be removed. You will need to set up your source again.",
            "Confirmer l’effacement": "Confirm erasure",
            "Effacement…": "Erasing…",
            "Réessayer l’effacement": "Retry erasure",
            "L’effacement complet n’a pas pu être confirmé. Certaines données peuvent subsister. Réessayez.": "Full erasure could not be confirmed. Some data may remain. Try again.",
        },
        nl: {
            "Impossible de charger l’épisode à reprendre": "De aflevering kon niet worden geladen",
            "À regarder plus tard": "Later kijken",
            "Ma liste": "Mijn lijst",
            "Ajouté à la liste à regarder": "Toegevoegd aan Later kijken",
            "Retiré de la liste à regarder": "Verwijderd uit Later kijken",
            "Accueil": "Start",
            "En direct": "Live tv",
            "Guide TV": "Tv-gids",
            "Films": "Films",
            "Séries": "Series",
            "Recherche": "Zoeken",
            "Rechercher": "Zoeken",
            "Réglages": "Instellingen",
            "Chaîne": "Zender",
            "chaîne": "zender",
            "chaînes": "zenders",
            "Série": "Serie",
            "série": "serie",
            "séries": "series",
            "Film": "Film",
            "film": "film",
            "films": "films",
            "titre": "titel",
            "titres": "titels",
            "Épisode": "Aflevering",
            "Épisodes": "Afleveringen",
            "Saison": "Seizoen",
            "Saisons": "Seizoenen",
            "Catégorie": "Categorie",
            "Catégories": "Categorieën",
            "Catalogue": "Catalogus",
            "Contenus": "Inhoud",
            "Contenu": "Inhoud",
            "Fiche": "Details",
            "Favoris": "Favorieten",
            "Favori": "Favoriet",
            "Continuer à regarder": "Verder kijken",
            "Derniers ajouts": "Recent toegevoegd",
            "Tous les films": "Alle films",
            "Toutes les séries": "Alle series",
            "Toutes les chaînes": "Alle zenders",
            "Sans catégorie": "Zonder categorie",
            "Quitter": "Afsluiten",
            "Quitter {app} ?": "{app} afsluiten?",
            "Oui": "Ja",
            "Non": "Nee",
            "Menu principal": "Hoofdmenu",
            "Rubriques": "Rubrieken",
            "Inconnu": "Onbekend",
            "Athéna": "Athena",
            "Bienvenue": "Welkom",
            "Votre source": "Jouw bron",
            "Votre profil": "Jouw profiel",
            "Choisissez la langue de l’interface.": "Kies de taal van de interface.",
            "Comment souhaitez-vous connecter vos chaînes ?": "Hoe wil je je zenders verbinden?",
            "Playlist M3U": "M3U-afspeellijst",
            "Continuer": "Doorgaan",
            "Choisissez le nom affiché pour ce profil sur l’appareil.": "Kies de naam die voor dit profiel op het apparaat wordt getoond.",
            "Nom du profil": "Profielnaam",
            "Guide TV (facultatif)": "Tv-gids (optioneel)",
            "Source active : {source}": "Actieve bron: {source}",
            "Aucune source enregistrée": "Geen bron opgeslagen",
            "Source IPTV": "IPTV-bron",
            "Langue": "Taal",
            "Profils": "Profielen",
            "Stéréo": "Stereo",
            "Aspect": "Beeldverhouding",
            "Aspect · {mode}": "Beeldverhouding · {mode}",
            "Aspect : {mode}": "Beeldverhouding: {mode}",
            "Original": "Origineel",
            "Étiré": "Uitrekken",
            "Boîtes aux lettres": "Letterbox",
            "Large 4:3": "Breed 4:3",
            "Audio": "Audio",
            "Sous-titres": "Ondertitels",
            "Désactivé": "Uit",
            "Audio {n}": "Audio {n}",
            "Sous-titres {n}": "Ondertitel {n}",
            "Programme — {name}": "Programma — {name}",
            "Actualisation…": "Vernieuwen…",
            "Choisis TV, Films ou Séries": "Kies tv, Films of Series",
            "Choisissez TV, Films ou Séries": "Kies tv, Films of Series",
            "Actualiser le catalogue {app}": "{app}-catalogus vernieuwen",
            "Récemment ajouté dans Séries": "Recent toegevoegd in Series",
            "Récemment ajouté dans Films": "Recent toegevoegd in Films",
            "Mes séries suivies": "Mijn gevolgde series",
            "Ajouts dans vos catégories": "Nieuw in je categorieën",
            "Selon vos contenus regardés et suivis": "Op basis van wat je kijkt en volgt",
            "Rien à afficher pour l’instant — ouvre En direct, Films ou Séries.": "Nog niets te tonen — open Live tv, Films of Series.",
            "Programme indisponible": "Programma niet beschikbaar",
            "Sans image": "Geen afbeelding",
            "Aucune chaîne": "Geen zenders",
            "Aucun titre": "Geen titels",
            "Aucun favori": "Geen favorieten",
            "Aucun contenu pour {type}": "Geen inhoud voor {type}",
            "Rien à reprendre": "Niets om te hervatten",
            "Chargement de {name}…": "{name} laden…",
            "Chargement…": "Laden…",
            "Chargement": "Laden",
            "Erreur sur l’accueil : {error}": "Fout op het startscherm: {error}",
            "Erreur du menu : {error}": "Menufout: {error}",
            "Films en cours": "Films bezig",
            "Séries en cours": "Series bezig",
            "Reprendre ou retirer un contenu avec le menu Options": "Hervat of verwijder een item via het menu Opties",
            "Séries favorites": "Favoriete series",
            "Chaînes favorites": "Favoriete zenders",
            "Choisir une saison": "Kies een seizoen",
            "Guide TV chargé ({n} chaînes)": "Tv-gids geladen ({n} zenders)",
            "Catalogue partiel — rubriques indisponibles conservées": "Gedeeltelijke catalogus — niet-beschikbare rubrieken behouden",
            "Catalogue à jour": "Catalogus is bijgewerkt",
            "Maj catalogue échouée — dernier catalogue conservé": "Bijwerken van catalogus mislukt — laatste catalogus behouden",
            "Mise à jour du catalogue…": "Catalogus bijwerken…",
            "Catalogue chargé · copie hors ligne non enregistrée (stockage indisponible ou plein)": "Catalogus geladen · offline kopie niet opgeslagen (opslag niet beschikbaar of vol)",
            "{error} — vérifiez les réglages": "{error} — controleer de instellingen",
            "Erreur réseau": "Netwerkfout",
            "{label} : erreur réseau": "{label}: netwerkfout",
            "Bienvenue — configurez Xtream ou une URL M3U": "Welkom — stel Xtream of een M3U-adres in",
            "Erreur de chargement : {error}": "Fout bij laden: {error}",
            "Démarrage impossible : {error}": "Starten mislukt: {error}",
            "La playlist est vide ou invalide": "De afspeellijst is leeg of ongeldig",
            "Réponse API inattendue": "Onverwacht API-antwoord",
            "Réponse API invalide": "Ongeldig API-antwoord",
            "{label} : réponse API invalide": "{label}: ongeldig API-antwoord",
            "{label} : authentification refusée": "{label}: aanmelding geweigerd",
            "{label} : réponse API inattendue": "{label}: onverwacht API-antwoord",
            "Série {id}": "Serie {id}",
            "Xtream film": "Xtream-film",
            "Xtream : serveur, identifiant et mot de passe requis": "Xtream: server, gebruikersnaam en wachtwoord vereist",
            "Xtream : aucun contenu disponible": "Xtream: geen inhoud beschikbaar",
            "Xtream : identifiants et série requis": "Xtream: inloggegevens en serie vereist",
            "Xtream : aucun épisode disponible pour cette série": "Xtream: geen afleveringen beschikbaar voor deze serie",
            "Contenu indisponible": "Inhoud niet beschikbaar",
            "Contenu introuvable": "Inhoud niet gevonden",
            "Flux indisponible": "Stream niet beschikbaar",
            "Série introuvable": "Serie niet gevonden",
            "Application fermée — fermez l’onglet du navigateur": "App gesloten — sluit het browsertabblad",
            "Le guide TV concerne les chaînes en direct": "De tv-gids geldt voor live zenders",
            "Aucun programme disponible pour cette chaîne": "Geen programma’s beschikbaar voor deze zender",
            "Ajoutez un guide TV dans les réglages pour afficher les programmes": "Voeg een tv-gids toe in Instellingen om programma’s te tonen",
            "Aucun guide TV — ajoutez une adresse EPG dans Réglages": "Geen tv-gids — voeg een EPG-adres toe in Instellingen",
            "Guide TV invalide : données illisibles": "Ongeldige tv-gids: onleesbare gegevens",
            "Pas de programme EPG": "Geen EPG-programma",
            "EPG non chargé": "EPG niet geladen",
            "Programme non renseigné": "Geen programma-informatie",
            "Programmes en cours": "Nu op tv",
            "Progression de lecture": "Afspeelvoortgang",
            "En pause": "Gepauzeerd",
            "Chaîne précédente": "Vorige zender",
            "Aucune chaîne précédente": "Geen vorige zender",
            "2 h": "2 u",
            "Maintenant": "Nu",
            "+ 2 h": "+ 2 u",
            "Aucune chaîne pour ce filtre. Désactivez-le pour afficher toutes les chaînes.": "Geen zenders voor dit filter. Zet het uit om alle zenders te tonen.",
            "Chaînes précédentes": "Vorige zenders",
            "Chaînes suivantes": "Volgende zenders",
            "À suivre  {time}   {title}": "Hierna  {time}   {title}",
            "Aperçu…": "Voorbeeld…",
            "Aperçu": "Voorbeeld",
            "Aperçu indisponible": "Voorbeeld niet beschikbaar",
            "Sélectionnez une chaîne": "Selecteer een zender",
            "Erreur de démarrage : {error}": "Fout bij starten: {error}",
            "Lecture en cours": "Wordt afgespeeld",
            "Cette position est indisponible": "Deze afspeelpositie is niet beschikbaar",
            "Lecture automatique bloquée": "Automatisch afspelen geblokkeerd",
            "Lecture terminée": "Afspelen voltooid",
            "Lecture impossible : {reason}": "Afspelen mislukt: {reason}",
            "cause inconnue": "onbekende oorzaak",
            "Lecteur vidéo HTML5 introuvable": "HTML5-videospeler niet gevonden",
            "Ce navigateur ne peut pas lire cette vidéo": "Deze browser kan deze video niet afspelen",
            "Codecs incompatibles avec ce navigateur": "Codecs zijn niet compatibel met deze browser",
            "Lecture HLS indisponible dans ce navigateur": "HLS-afspelen niet beschikbaar in deze browser",
            "Lecture HLS interrompue : {type}": "HLS-afspelen onderbroken: {type}",
            "Lecture vidéo indisponible": "Video afspelen niet beschikbaar",
            "Commandes du direct": "Live-bediening",
            "Commandes de lecture": "Afspeelbediening",
            "Audio & sous-titres": "Audio & ondertitels",
            "Audio et sous-titres": "Audio en ondertitels",
            "Aucune piste audio": "Geen audiosporen",
            "Aucune piste de sous-titres": "Geen ondertitelsporen",
            "Impossible de changer de piste audio": "Kan audiospoor niet wijzigen",
            "Sous-titres : désactivés": "Ondertitels: uit",
            "Sous-titres : {track}": "Ondertitels: {track}",
            "Impossible de changer de piste de sous-titres": "Kan ondertitelspoor niet wijzigen",
            "Aucune lecture en cours": "Er wordt niets afgespeeld",
            "Aucune piste audio ou de sous-titres": "Geen audio- of ondertitelsporen",
            "VO non identifiée : piste actuelle conservée. Vérifiez dans Audio / sous-titres.": "Originele audio niet herkend: huidige spoor behouden. Controleer Audio / ondertitels.",
            "Langue préférée indisponible sur ce contenu": "Voorkeurstaal niet beschikbaar voor deze inhoud",
            "Impossible d’ajouter aux favoris": "Kan niet toevoegen aan favorieten",
            "Retiré des favoris": "Verwijderd uit favorieten",
            "Ajouté aux favoris": "Toegevoegd aan favorieten",
            "Retirer des favoris": "Verwijderen uit favorieten",
            "Ajouter aux favoris": "Toevoegen aan favorieten",
            "Impossible de suivre cette série": "Kan deze serie niet volgen",
            "Série retirée du suivi": "Serie niet meer gevolgd",
            "Série suivie — les nouveaux épisodes iront dans Continuer à regarder": "Gevolgd — nieuwe afleveringen komen in Verder kijken",
            "Série suivie": "Gevolgd",
            "Série suivie — retirer": "Gevolgd — ontvolgen",
            "Suivre cette série": "Deze serie volgen",
            "Suivre": "Volgen",
            "Suivie": "Gevolgd",
            "Nouvel épisode · {name}": "Nieuwe aflevering · {name}",
            "{n} nouveaux épisodes à suivre": "{n} nieuwe afleveringen om te kijken",
            "Impossible de supprimer": "Kan niet verwijderen",
            "Retiré de Continuer à regarder": "Verwijderd uit Verder kijken",
            "Retirer de Continuer à regarder": "Verwijderen uit Verder kijken",
            "{h} h {m} min": "{h} u {m} min",
            "{h} h": "{h} u",
            "{m} min": "{m} min",
            "{episode} · Vu": "{episode} · Bekeken",
            "Vu": "Bekeken",
            "{episode} · À suivre": "{episode} · Volgende",
            "À suivre": "Volgende",
            "En cours": "Bezig",
            "Reprendre la lecture ?": "Afspelen hervatten?",
            "Reprendre la lecture": "Afspelen hervatten",
            "Reprendre": "Hervatten",
            "Depuis le début": "Vanaf het begin",
            "Recommencer depuis le début": "Opnieuw vanaf het begin",
            "Lire": "Afspelen",
            "Épisode suivant": "Volgende aflevering",
            "{name} · Lecture dans {n} s": "{name} · Speelt over {n} s",
            "Fin de la série": "Einde van de serie",
            "Qui regarde ?": "Wie kijkt er?",
            "Nom du profil": "Profielnaam",
            "Connexion impossible. Vérifiez la source puis réessayez.": "Verbinding mislukt. Controleer de bron en probeer opnieuw.",
            "Ajouter un profil": "Profiel toevoegen",
            "Avatar": "Avatar",
            "Sans genre": "Neutraal",
            "Homme": "Man",
            "Femme": "Vrouw",
            "Enfant": "Kind",
            "Choisissez un nom pour ce profil": "Kies een naam voor dit profiel",
            "Choisissez un avatar pour ce profil.": "Kies een avatar voor dit profiel.",
            "8 profils maximum": "Maximaal 8 profielen",
            "Ce contenu n’est plus disponible, mais il peut être retiré de la liste.": "Dit item is niet meer beschikbaar, maar kan uit de lijst worden verwijderd.",
            "Chargement des informations…": "Informatie laden…",
            "Chargement des épisodes…": "Afleveringen laden…",
            "Synopsis non fourni par la source.": "Geen samenvatting beschikbaar bij de bron.",
            "Langue originale : {language}": "Oorspronkelijke taal: {language}",
            "{viewer} · {preset} · selon les pistes disponibles": "{viewer} · {preset} · afhankelijk van beschikbare sporen",
            "Épisodes {from} — {to} / {total}": "Afleveringen {from} — {to} / {total}",
            "Épisodes précédents": "Vorige afleveringen",
            "Vu · {name}": "Bekeken · {name}",
            "Reprendre · {name}": "Hervatten · {name}",
            "Épisodes suivants": "Volgende afleveringen",
            "Saisons précédentes": "Vorige seizoenen",
            "Saisons suivantes": "Volgende seizoenen",
            "Informations indisponibles. Vous pouvez réessayer.": "Informatie niet beschikbaar. Je kunt het opnieuw proberen.",
            "Réessayer": "Opnieuw proberen",
            "Audio interface · sans sous-titres": "Interface-audio · geen ondertitels",
            "VO · sous-titres interface": "Originele audio · interface-ondertitels",
            "Audio interface · sous-titres interface": "Interface-audio · interface-ondertitels",
            "VO · sans sous-titres": "Originele audio · geen ondertitels",
            "Personnalisé · {audio} / {subtitles}": "Aangepast · {audio} / {subtitles}",
            "Récent": "Recent",
            "Recherches récentes": "Recente zoekopdrachten",
            "Recherche…": "Zoeken…",
            "Aucun résultat pour « {query} ».": "Geen resultaten voor ‘{query}’.",
            "Précédents": "Vorige",
            "Suivants": "Volgende",
            "Chaîne, film, série…": "Zender, film, serie…",
            "Compte IPTV (Xtream)": "IPTV-account (Xtream)",
            "Adresse du serveur": "Serveradres",
            "Identifiant": "Gebruikersnaam",
            "Votre identifiant": "Je gebruikersnaam",
            "Mot de passe": "Wachtwoord",
            "Votre mot de passe": "Je wachtwoord",
            "•••• (enregistré)": "•••• (opgeslagen)",
            "Adresse de la playlist M3U": "Adres van de M3U-afspeellijst",
            "Enregistrer et recharger": "Opslaan en herladen",
            "Actualiser la source enregistrée": "Opgeslagen bron vernieuwen",
            "Annuler": "Annuleren",
            "Enregistrez d’abord un compte IPTV ou une playlist M3U": "Sla eerst een IPTV-account of M3U-afspeellijst op",
            "Renseignez le serveur, le compte et son mot de passe": "Vul de server, het account en het wachtwoord in",
            "Renseignez un compte Xtream ou une URL M3U": "Vul een Xtream-account of een M3U-adres in",
            "Utilisez une URL complète commençant par http:// ou https://": "Gebruik een volledig adres dat begint met http:// of https://",
            "Le serveur Xtream doit être une URL sans paramètres ni fragment": "De Xtream-server moet een adres zijn zonder parameters of fragment",
            "Note : {rating}": "Beoordeling: {rating}",
            "Avec : {cast}": "Met: {cast}",
            "Réalisation : {director}": "Regie: {director}",
            "Audio : {track}": "Audio: {track}",
            "Langue : {name}": "Taal: {name}",
            "Données et confidentialité": "Gegevens en privacy",
            "Connexion réseau interrompue. Vérifiez la connexion du téléviseur.": "Netwerkverbinding verbroken. Controleer de netwerkverbinding van de tv.",
            "Connexion réseau rétablie": "Netwerkverbinding hersteld",
            "Ce lecteur ne fournit aucune chaîne, playlist ou abonnement. Utilisez uniquement des sources que vous êtes autorisé à consulter.": "Deze speler levert geen zenders, afspeellijst of abonnement. Gebruik alleen bronnen die je mag raadplegen.",
            "Les accès IPTV, profils, favoris, recherches et positions de lecture sont enregistrés sur cet appareil. Les accès ne sont pas chiffrés par l’application. Votre fournisseur et les hébergeurs des images reçoivent vos requêtes et votre adresse IP.": "IPTV-toegang, profielen, favorieten, zoekopdrachten en afspeelposities worden op dit apparaat opgeslagen. Toegangsgegevens worden niet door de app versleuteld. Je provider en de hosts van afbeeldingen ontvangen je verzoeken en IP-adres.",
            "Aucune télémétrie du projet.": "Geen projecttelemetrie.",
            "Profil enregistré": "Profiel opgeslagen",
            "Langue enregistrée": "Taal opgeslagen",
            "Effacer toutes les données…": "Alle gegevens wissen…",
            "Effacer toutes les données ?": "Alle gegevens wissen?",
            "Les accès IPTV, tous les profils, favoris, historiques et caches de cette application seront supprimés. Vous devrez configurer votre source à nouveau.": "IPTV-toegang, alle profielen, favorieten, geschiedenis en caches van deze app worden verwijderd. Je moet je bron opnieuw instellen.",
            "Confirmer l’effacement": "Wissen bevestigen",
            "Effacement…": "Bezig met wissen…",
            "Réessayer l’effacement": "Wissen opnieuw proberen",
            "L’effacement complet n’a pas pu être confirmé. Certaines données peuvent subsister. Réessayez.": "Volledig wissen kon niet worden bevestigd. Sommige gegevens zijn mogelijk nog aanwezig. Probeer het opnieuw.",
        }
    };

    function isSupported(l) {
        for (var i = 0; i < SUPPORTED.length; i++) { if (SUPPORTED[i] === l) { return true; } }
        return false;
    }

    function fromTag(tag) {
        var base = String(tag || '').toLowerCase().split(/[-_]/)[0];
        if (base === 'nl' || base === 'fr') { return base; }
        return base ? 'en' : '';
    }

    function savedLang() {
        try {
            if (typeof Storage !== 'undefined' && Storage.get) { return Storage.get(Storage.KEYS.uiLang) || ''; }
        } catch (e) { /* storage not ready: fall through to detection */ }
        return '';
    }

    function detect() {
        var saved = savedLang();
        if (isSupported(saved)) { return saved; }
        if (typeof navigator !== 'undefined' && navigator) {
            var tag = navigator.language || (navigator.languages && navigator.languages[0]) || navigator.userLanguage;
            var l = fromTag(tag);
            if (l) { return l; }
        }
        return 'en';
    }

    var current = detect();

    /* {app} is the product name, so white-label builds (tools/build-variant.js) translate too. */
    function appName() {
        return typeof Branding !== 'undefined' && Branding && Branding.name ? Branding.name : 'Chouette TV';
    }

    function fill(s, params) {
        return s.replace(/\{(\w+)\}/g, function (whole, name) {
            if (params && Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null) {
                return String(params[name]);
            }
            return name === 'app' ? appName() : whole;
        });
    }

    function lookup(fr, lang) {
        var table = TABLES[lang];
        if (table && Object.prototype.hasOwnProperty.call(table, fr)) { return table[fr]; }
        return null;
    }

    function t(fr, params) {
        var s = null;
        if (current === 'fr') {
            s = fr;
        } else {
            s = lookup(fr, current);
            if (s === null && current !== 'en') { s = lookup(fr, 'en'); }
            if (s === null) {
                try {
                    if (typeof console !== 'undefined' && console.warn) {
                        console.warn('I18n missing [' + current + ']: ' + fr);
                    }
                } catch (e) { /* ignore */ }
                s = fr;
            }
        }
        return fill(s, params);
    }

    function plural(n, oneKey, manyKey, params) {
        var key = (Number(n) === 1) ? oneKey : manyKey;
        var p = params ? params : {};
        if (!Object.prototype.hasOwnProperty.call(p, 'n')) { p.n = n; }
        return t(key, p);
    }

    function setLang(l) {
        if (!isSupported(l)) { return false; }
        current = l;
        try { Storage.set(Storage.KEYS.uiLang, l); } catch (e) { /* kept for this run only */ }
        return true;
    }

    function useSetupLanguage() {
        var saved = savedLang();
        var language = isSupported(saved) ? saved : 'en';
        if (current === language) { return false; }
        current = language;
        return true;
    }

    function next(l) {
        for (var i = 0; i < SUPPORTED.length; i++) {
            if (SUPPORTED[i] === l) { return SUPPORTED[(i + 1) % SUPPORTED.length]; }
        }
        return SUPPORTED[0];
    }

    /* Translate data-i18n text and data-i18n-attr attributes. The French source is kept in
     * data-i18n-src(-<attr>) so applying twice, or after a language change, stays correct. */
    function applyDom(root) {
        if (!root || !root.querySelectorAll) { return; }
        var i, j, el, src, attrs, name;
        var texts = root.querySelectorAll('[data-i18n]');
        for (i = 0; i < texts.length; i++) {
            el = texts[i];
            src = el.getAttribute('data-i18n-src');
            if (src === null) {
                src = (el.textContent || '').replace(/^\s+|\s+$/g, '');
                el.setAttribute('data-i18n-src', src);
            }
            if (src) { el.textContent = t(src); }
        }
        var tagged = root.querySelectorAll('[data-i18n-attr]');
        for (i = 0; i < tagged.length; i++) {
            el = tagged[i];
            attrs = el.getAttribute('data-i18n-attr').split(',');
            for (j = 0; j < attrs.length; j++) {
                name = attrs[j].replace(/^\s+|\s+$/g, '');
                if (!name) { continue; }
                src = el.getAttribute('data-i18n-src-' + name);
                if (src === null) {
                    src = el.getAttribute(name) || '';
                    el.setAttribute('data-i18n-src-' + name, src);
                }
                if (src) { el.setAttribute(name, t(src)); }
            }
        }
        if (root.documentElement) { root.documentElement.lang = current; }
    }

    return {
        t: t,
        plural: plural,
        lang: function () { return current; },
        setLang: setLang,
        useSetupLanguage: useSetupLanguage,
        next: next,
        languageName: function (l) { return NAMES[l] || l; },
        contentLang: function () { return current; },
        applyDom: applyDom,
        _tables: TABLES
    };
})();
