/* Profile, detail and guide surfaces share keyboard and pointer focus. */
var App = App || {};
(function (App) {
    'use strict';
    var cancelDetails = null;
    var controls = [], focus = 0, returnState = 'browse', generation = 0;
    var guide = null, surfaceType = '';
    App.isShellGuide = function () {
        return App.uiState === 'feature' && surfaceType === 'guide' && returnState === 'browse' &&
            App.usesBrowseShell && App.usesBrowseShell();
    };
    App.focusGuideContent = function () { focusAt(focus); };
    App.clearGuideFocus = function () {
        controls.forEach(function (el) { el.classList.remove('focused'); });
    };
    function node(tag, text, cls, parent) {
        var el = document.createElement(tag);
        if (text != null) { el.textContent = text; }
        if (cls) { el.className = cls; }
        if (parent) { parent.appendChild(el); }
        return el;
    }
    function focusAt(index) {
        focus = Math.max(0, Math.min(controls.length - 1, index));
        controls.forEach(function (el, i) {
            el.classList.toggle('focused', i === focus);
        });
        var el = controls[focus];
        if (el) {
            el.focus();
            if (el.scrollIntoView) {
                try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { el.scrollIntoView(false); }
            }
        }
    }
    function moveFocusSpatial(key) {
        var current = controls[focus];
        if (!current || !current.getBoundingClientRect) {
            focusAt(focus + ((key === App.KEY.UP || key === App.KEY.LEFT) ? -1 : 1));
            return;
        }
        var from = current.getBoundingClientRect();
        var fx = from.left + from.width / 2;
        var fy = from.top + from.height / 2;
        var best = -1;
        var bestScore = Infinity;
        var nearestRow = Infinity;
        var profiles = surfaceType === 'profiles-boot' || surfaceType === 'profiles';
        var horizontal = key === App.KEY.LEFT || key === App.KEY.RIGHT;
        for (var i = 0; i < controls.length; i++) {
            if (i === focus || !controls[i] || !controls[i].getBoundingClientRect || controls[i].disabled) { continue; }
            var rect = controls[i].getBoundingClientRect();
            var x = rect.left + rect.width / 2;
            var y = rect.top + rect.height / 2;
            var dx = x - fx;
            var dy = y - fy;
            var primary;
            var cross;
            if (key === App.KEY.LEFT && dx < -1) { primary = -dx; cross = Math.abs(dy); }
            else if (key === App.KEY.RIGHT && dx > 1) { primary = dx; cross = Math.abs(dy); }
            else if (key === App.KEY.UP && dy < -1) { primary = -dy; cross = Math.abs(dx); }
            else if (key === App.KEY.DOWN && dy > 1) { primary = dy; cross = Math.abs(dx); }
            else { continue; }
            var score = primary * 4 + cross;
            if (profiles) {
                var sameRow = rect.top < from.bottom && rect.bottom > from.top;
                if (horizontal !== sameRow) { continue; }
                if (!horizontal) {
                    var rowDistance = Math.abs(rect.top - from.top);
                    if (rowDistance > nearestRow) { continue; }
                    if (rowDistance < nearestRow) { bestScore = Infinity; }
                    nearestRow = rowDistance;
                }
                score = horizontal ? primary : cross;
            }
            if (score < bestScore) { bestScore = score; best = i; }
        }
        if (best >= 0) { focusAt(best); }
        else if (key === App.KEY.UP && App.isShellGuide()) { App.focusShellRail(); }
    }
    function control(el, action) {
        var index = controls.length;
        controls.push(el);
        el.addEventListener('focus', function () {
            if (App.isShellGuide() && App.isShellRailFocused()) {
                App.homeFocus.zone = 'content';
                App.updateRailFocusUi();
            }
            focus = index;
            if (guide && index < guide.toolbarSize) {
                guide.toolbarFocus = el.getAttribute('data-guide-control');
            }
            controls.forEach(function (c, i) { c.classList.toggle('focused', i === index); });
        });
        if (action) { el.addEventListener('click', action); }
        return el;
    }
    function button(text, action, parent, icon) {
        var el = node('button', text, 'feature-button', parent || App.$featurePanel);
        el.type = 'button';
        if (icon) { el.setAttribute('data-ui-icon', icon); }
        return control(el, action);
    }
    function surface(title, type) {
        if (cancelDetails) { cancelDetails(); cancelDetails = null; }
        if (App.releaseHomeArtwork) {
            App.releaseHomeArtwork(App.$homeRows); App.releaseHomeArtwork(App.$searchShellRows);
            App.releaseHomeArtwork(App.$featurePanel);
        }
        if (App.uiState !== 'feature') { returnState = App.uiState; }
        if (App.blurSearchInput) { App.blurSearchInput(); }
        if (App.blurSettingsInputs) { App.blurSettingsInputs(); }
        App.clearBrowseHold();
        if (App.stopLivePreview && App.livePreviewActive) { App.stopLivePreview(); }
        if (!App.$featurePanel) {
            App.$featurePanel = node('section', null, '', document.body);
            App.$featurePanel.id = 'feature-panel';
        }
        generation++;
        surfaceType = type;
        controls = [];
        focus = 0;
        guide = null;
        App.uiState = 'feature';
        var shellGuide = App.isShellGuide();
        App.setExclusiveOverlays(shellGuide ? { feature: true, list: true } : { feature: true });
        App.$featurePanel.setAttribute('role', shellGuide ? 'region' : 'dialog');
        if (shellGuide) { App.$featurePanel.removeAttribute('aria-modal'); }
        else { App.$featurePanel.setAttribute('aria-modal', 'true'); }
        App.$featurePanel.className = 'feature-panel feature-' + type;
        App.$featurePanel.textContent = '';
        App.$featurePanel.scrollTop = 0;
        App.$featurePanel.setAttribute('aria-label', title);
        node('h1', title, 'feature-title', App.$featurePanel);
        return App.$featurePanel;
    }
    App.closeFeature = function (restore) {
        if (App.dataResetBusy) { return; }
        if (surfaceType === 'reset' && !App.dataResetStarted && restore !== false) {
            App.showDataPrivacy();
            return;
        }
        if (App.dataResetStarted) { window.location.reload(); return; }
        if (cancelDetails) { cancelDetails(); cancelDetails = null; }
        if (App.releaseHomeArtwork) { App.releaseHomeArtwork(App.$featurePanel); }
        generation++;
        guide = null;
        if (App.$featurePanel) {
            App.$featurePanel.classList.add('hidden');
            App.$featurePanel.textContent = '';
        }
        controls = [];
        App.uiState = returnState;
        if (restore === false) { return; }
        if (returnState === 'search') {
            App.setExclusiveOverlays({ list: true, dim: true });
            App.updateSearchFocusUi();
        } else if (returnState === 'settings') {
            App.setExclusiveOverlays({ list: true, settings: true });
            App.updateSettingsFocusClasses();
        } else if (returnState === 'watch') {
            App.setExclusiveOverlays({});
        } else {
            App.uiState = 'browse';
            App.setExclusiveOverlays({ list: true, dim: true });
            App.renderList();
        }
    };
    App.onFeatureKeys = function (e) {
        if (App.dataResetBusy) { e.preventDefault(); return; }
        var key = e.keyCode;
        var current = controls[focus];
        if (key === App.KEY.RETURN || key === App.KEY.ESC) {
            if (surfaceType === 'profiles-boot') {
                App.showExit(function () {
                    App.uiState = 'feature';
                    App.setExclusiveOverlays({ feature: true });
                    App.$featurePanel.classList.remove('hidden');
                    focusAt(focus);
                });
            } else { App.closeFeature(); }
        } else if (current && current.tagName === 'INPUT' &&
            key !== App.KEY.UP && key !== App.KEY.DOWN && key !== App.KEY.ENTER && key !== 9) {
            return; /* Native text entry and caret movement. */
        } else if (key === 9 && e.shiftKey) {
            if (focus === 0 && App.isShellGuide()) { App.focusShellRail(); }
            else { focusAt(focus - 1); }
        } else if (key === 9) {
            focusAt(focus + 1);
        } else if (key === App.KEY.UP || key === App.KEY.LEFT ||
            key === App.KEY.DOWN || key === App.KEY.RIGHT) {
            if (guide) { moveGuideFocus(key, current); }
            else { moveFocusSpatial(key); }
        } else if (key === App.KEY.ENTER && current) {
            if (current.tagName === 'INPUT') { focusAt(focus + 1); }
            else { current.click(); }
        }
        e.preventDefault();
    };

    App.showDataPrivacy = function () {
        var host = surface(I18n.t('Données et confidentialité'), 'privacy');
        node('p', I18n.t('Ce lecteur ne fournit aucune chaîne, playlist ou abonnement. Utilisez uniquement des sources que vous êtes autorisé à consulter.'), 'feature-muted', host);
        node('p', I18n.t('Les accès IPTV, profils, favoris, recherches et positions de lecture sont enregistrés sur cet appareil. Les accès ne sont pas chiffrés par l’application. Votre fournisseur et les hébergeurs des images reçoivent vos requêtes et votre adresse IP.'), 'feature-muted', host);
        node('p', I18n.t('Aucune télémétrie du projet.'), 'feature-muted', host);
        var project = node('a', 'github.com/ipaifix/chouette-tv', 'privacy-link', host);
        project.href = 'https://github.com/ipaifix/chouette-tv';
        project.target = '_blank';
        project.rel = 'noopener noreferrer';
        control(project);
        button(I18n.t('Effacer toutes les données…'), function () { App.showDataResetConfirmation(); }, host);
        focusAt(1);
    };

    App.showDataResetConfirmation = function () {
        var host = surface(I18n.t('Effacer toutes les données ?'), 'reset');
        node('p', I18n.t('Les accès IPTV, tous les profils, favoris, historiques et caches de cette application seront supprimés. Vous devrez configurer votre source à nouveau.'), 'feature-muted', host);
        button(I18n.t('Annuler'), function () { App.showDataPrivacy(); }, host);
        var erase = button(I18n.t('Confirmer l’effacement'), function () {
            if (App.dataResetBusy) { return; }
            App.dataResetBusy = true; App.dataResetStarted = true;
            controls.forEach(function (el) { el.disabled = true; });
            erase.textContent = I18n.t('Effacement…');
            App.catalogLoadGen = (App.catalogLoadGen || 0) + 1;
            if (App.cancelCatalogLoad) { App.cancelCatalogLoad(); App.cancelCatalogLoad = null; }
            if (App.setBackgroundSuspended) { App.setBackgroundSuspended(true); }
            Player.stop();
            Storage.clearAll(function (ok) {
                App.dataResetBusy = false;
                if (ok) { window.location.reload(); return; }
                erase.disabled = false; erase.textContent = I18n.t('Réessayer l’effacement');
                node('p', I18n.t('L’effacement complet n’a pas pu être confirmé. Certaines données peuvent subsister. Réessayez.'), 'feature-muted', host);
                focusAt(controls.indexOf(erase));
            });
        }, host);
        focusAt(0);
    };
    App.showProfilePicker = function (opts) {
        opts = opts || {};
        var boot = !!opts.boot;
        var host = surface(I18n.t('Qui regarde ?'), boot ? 'profiles-boot' : 'profiles');
        var people = node('div', null, 'profile-picker-grid', host);
        var viewer = App.currentViewer();
        var currentIndex = 0;
        var personIndex = 0;
        App.loadViewers().list.forEach(function (person) {
            var card = node('button', null, 'profile-picker-card', people);
            card.type = 'button';
            if (person.id === viewer.id) {
                card.classList.add('is-current');
                currentIndex = personIndex;
            }
            var img = node('img', null, 'profile-picker-avatar', card);
            img.src = typeof App.viewerAvatarSrc === 'function'
                ? App.viewerAvatarSrc(person.avatar) : '';
            img.alt = '';
            img.width = 112;
            img.height = 112;
            node('span', person.name, 'profile-picker-name', card);
            control(card, function () {
                App.sessionProfilePicked = true;
                if (boot) {
                    App.closeFeature(false);
                    if (person.id !== viewer.id) {
                        App.switchViewer(person.id);
                    } else if (typeof App.enterBrowseFromCatalog === 'function') {
                        App.enterBrowseFromCatalog();
                    }
                    return;
                }
                if (person.id === viewer.id) {
                    App.closeFeature();
                    return;
                }
                App.closeFeature(false);
                App.switchViewer(person.id);
            });
            personIndex += 1;
        });
        if (!boot) {
            button(I18n.t('Profils'), function () {
                App.closeFeature(false);
                if (typeof App.showSettings === 'function') {
                    App.showSettings();
                    App.openSettingsDestination('profile');
                }
            });
        }
        focusAt(currentIndex);
    };

    App.showProfileManage = function () {
        if (typeof App.showSettings === 'function') {
            App.showSettings();
            App.openSettingsDestination('profile');
            return;
        }
        App.showProfilePicker({ boot: false });
    };

    App.showProfiles = function () {
        App.showProfilePicker({ boot: false });
    };

    App.showItemActions = function (item, opts) {
        opts = opts || {};
        /* Live TV never pauses on an intermediate menu. */
        if (item && item.kind === 'live') {
            if (item.url) { App.playItem(item, 'live'); }
            else { App.toast(I18n.t('Flux indisponible')); }
            return;
        }
        var title = item && item.name ? App.displayCatalogTitle(item.name) :
            (opts.entry && App.continueItemLabel ? App.continueItemLabel(opts.entry) : I18n.t('Contenu'));
        var host = surface('Options · ' + title, 'item-actions');
        var actions = node('div', null, 'feature-action-list', host);
        var playable = item && item.url;
        if (playable) {
            var resume = opts.entry || (App.getResumeEntry ? App.getResumeEntry(item) : null);
            var playLabel = resume && App.shouldOfferResume && App.shouldOfferResume(resume)
                ? I18n.t('Reprendre la lecture') : I18n.t('Lire');
            button(playLabel, function () {
                App.closeFeature(false);
                App.playItem(item, item.kind || opts.kind || 'live', {
                    skipResumePrompt: true, startAt: App.shouldOfferResume && App.shouldOfferResume(resume) ? resume.pos : 0
                });
            }, actions);
            if (resume && App.shouldOfferResume && App.shouldOfferResume(resume)) {
                button(I18n.t('Recommencer depuis le début'), function () {
                    App.closeFeature(false);
                    App.playItem(item, item.kind || 'vod', { skipResumePrompt: true, startAt: 0 });
                }, actions);
            }
        }
        if (opts.entry) {
            var remove = button(I18n.t('Retirer de Continuer à regarder'), function () {
                if (!App.removeContinueEntry(opts.entry)) { return; }
                App.closeFeature();
            }, actions);
            remove.classList.add('is-destructive');
        }
        if (!playable) {
            node('p', I18n.t('Ce contenu n’est plus disponible, mais il peut être retiré de la liste.'), 'feature-muted', host);
        }
        focusAt(0);
        host.scrollTop = 0;
    };

    App.showDetails = function (item) {
        if (!item) { return; }
        var host = surface(App.displayCatalogTitle(item.name || I18n.t('Fiche')), 'details');
        var token = generation;
        var scope = App.profileScope();
        var actions = node('div', null, 'feature-actions', host);
        var body = node('div', I18n.t('Chargement des informations…'), 'detail-body', host);
        var isSeries = item.kind === 'series';
        var seasons = null;
        function valid() { return token === generation && App.uiState === 'feature' && scope === App.profileScope(); }
        function start(target, season, entry) {
            if (season) { App.activeSeries = item; App.seriesSeasons = seasons; App.activeSeason = season; }
            if (returnState === 'search' && typeof App.captureSearchPlaybackReturn === 'function') {
                App.captureSearchPlaybackReturn();
            }
            App.closeFeature(false);
            App.playItem(target, target.kind, entry !== undefined
                ? { skipResumePrompt: true, startAt: App.shouldOfferResume(entry) ? entry.pos : 0 } : {});
        }
        if (!isSeries) {
            var entry = App.getResumeEntry(item);
            button(App.shouldOfferResume(entry) ? I18n.t('Reprendre') : I18n.t('Lire'), function () { start(item, null, entry); }, actions, 'play');
        } else {
            var primaryEpisode = null, primarySeason = null, primaryEntry = null;
            var primaryButton = button(I18n.t('Chargement des épisodes…'), function () {
                if (primaryEpisode) { start(primaryEpisode, primarySeason, primaryEntry); }
            }, actions, 'play');
            primaryButton.disabled = true;
            var seriesFavorite = App.isFavoriteSeries && App.isFavoriteSeries(item);
            var favoriteButton = button(seriesFavorite ? I18n.t('Retirer des favoris') : I18n.t('Ajouter aux favoris'), function () {
                App.toggleFavoriteSeries(item);
                App.showDetails(item);
            }, actions, 'favorite');
            if (seriesFavorite) { favoriteButton.classList.add('is-destructive'); }
            var followed = App.isFollowedSeries(item);
            button(followed ? I18n.t('Série suivie — retirer') : I18n.t('Suivre cette série'), function () {
                App.toggleFollowSeries(item);
                if (seasons && App.isFollowedSeries(item)) { App.applyFollowedSeasons(item, seasons); }
                App.showDetails(item);
            }, actions, followed ? 'check' : 'add');
        }
        function render(details) {
            if (!valid()) { return; }
            details = details || {};
            body.textContent = '';
            if (details.originalLanguage) { item.originalLanguage = details.originalLanguage; }
            var picture = details.poster || item.logo;
            if (/^https?:\/\//i.test(picture || '')) {
                var img = node('img', null, 'detail-image', body);
                img.alt = ''; img.width = 300; img.height = 450;
                img.onerror = function () { this.style.display = 'none'; };
                if (App.loadHomeCardImage) {
                    img.setAttribute('data-src', picture);
                    App.loadHomeCardImage(body);
                } else { img.src = picture; }
            }
            var summary = node('div', null, 'detail-summary', body);
            node('p', [details.year, details.duration, details.genre, details.rating ? I18n.t('Note : {rating}', { rating: details.rating }) : ''].filter(Boolean).join(' · '), 'detail-meta', summary);
            node('p', details.plot || I18n.t('Synopsis non fourni par la source.'), 'detail-plot', summary);
            if (details.cast) { node('p', I18n.t('Avec : {cast}', { cast: details.cast }), '', summary); }
            if (details.director) { node('p', I18n.t('Réalisation : {director}', { director: details.director }), '', summary); }
            if (details.originalLanguage) { node('p', I18n.t('Langue originale : {language}', { language: details.originalLanguage }), '', summary); }
            node('p', I18n.t('{viewer} · {preset} · selon les pistes disponibles', { viewer: App.currentViewer().name, preset: App.viewerPresetLabel() }), 'feature-muted', summary);
        }
        function renderSeasons(loaded) {
            if (!valid()) { return; }
            seasons = loaded;
            var bestAt = -1;
            if (App.beginResumeSnap) { App.beginResumeSnap(); }
            loaded.forEach(function (season) {
                season.episodes.forEach(function (episode) {
                    var entry = App.getResumeEntry(episode);
                    if (!primaryEpisode && !(entry && entry.done)) {
                        primaryEpisode = episode; primarySeason = season; primaryEntry = entry;
                    }
                    if (entry && !entry.done && Number(entry.at || 0) > bestAt) {
                        bestAt = Number(entry.at || 0);
                        primaryEpisode = episode; primarySeason = season; primaryEntry = entry;
                    }
                });
            });
            if (App.endResumeSnap) { App.endResumeSnap(); }
            if (!primaryEpisode && loaded[0] && loaded[0].episodes[0]) {
                primaryEpisode = loaded[0].episodes[0]; primarySeason = loaded[0];
            }
            if (primaryEpisode) {
                primaryButton.disabled = false;
                primaryButton.textContent = (App.shouldOfferResume(primaryEntry) ? I18n.t('Reprendre') : I18n.t('Lire')) +
                    ' · S' + primarySeason.season + ' E' + (primaryEpisode.episodeNum || 1);
            }
            render(loaded.details);
            var area = node('div', null, 'detail-seasons', host);
            var episodeArea = node('div', null, 'detail-episodes', host);
            var actionControls = controls.slice();
            var seasonControlCount;
            var seasonButtons = [];
            function chooseSeason(season, keepCurrentFocus, page) {
                seasonButtons.forEach(function (choice) {
                    var selected = choice.season === season;
                    choice.button.setAttribute('aria-pressed', String(selected));
                    if (selected) { choice.button.setAttribute('data-ui-icon', 'check'); }
                    else { choice.button.removeAttribute('data-ui-icon'); }
                });
                controls = controls.slice(0, seasonControlCount);
                episodeArea.textContent = '';
                page = page || 0;
                var pageSize = 20;
                var episodes = season.episodes || [];
                node('h2', season.name.replace(/^Season\b/, I18n.t('Saison')), '', episodeArea);
                if (episodes.length > pageSize) {
                    node('p', I18n.t('Épisodes {from} — {to} / {total}', { from: page * pageSize + 1, to: Math.min(episodes.length, (page + 1) * pageSize), total: episodes.length }), 'feature-muted', episodeArea);
                }
                if (page > 0) { button(I18n.t('Épisodes précédents'), function () { chooseSeason(season, false, page - 1); }, episodeArea, 'previous'); }
                if (App.beginResumeSnap) { App.beginResumeSnap(); }
                episodes.slice(page * pageSize, (page + 1) * pageSize).forEach(function (episode) {
                    var rec = App.getResumeEntry(episode);
                    button((rec && rec.done ? I18n.t('Vu · {name}', { name: episode.name }) : rec && rec.pos > 0 ? I18n.t('Reprendre · {name}', { name: episode.name }) : episode.name),
                        function () { start(episode, season); }, episodeArea, rec && rec.done ? 'check' : 'play');
                });
                if (App.endResumeSnap) { App.endResumeSnap(); }
                if ((page + 1) * pageSize < episodes.length) {
                    button(I18n.t('Épisodes suivants'), function () { chooseSeason(season, false, page + 1); }, episodeArea, 'next');
                }
                if (!keepCurrentFocus) { focusAt(seasonControlCount + (page > 0 ? 1 : 0)); }
            }
            function seasonPage(from, keepFocus) {
                area.textContent = '';
                seasonButtons = [];
                controls = actionControls.slice();
                if (from > 0) { button(I18n.t('Saisons précédentes'), function () { seasonPage(Math.max(0, from - 12), false); }, area, 'previous'); }
                loaded.slice(from, from + 12).forEach(function (season) {
                    var choice = button(season.name.replace(/^Season\b/, I18n.t('Saison')),
                        function () { chooseSeason(season, false); }, area);
                    seasonButtons.push({ season: season, button: choice });
                });
                if (from + 12 < loaded.length) { button(I18n.t('Saisons suivantes'), function () { seasonPage(from + 12, false); }, area, 'next'); }
                seasonControlCount = controls.length;
                if (loaded[from]) { chooseSeason(loaded[from], keepFocus); }
            }
            seasonPage(0, true);
            focusAt(focus);
        }
        var c = App.xtreamCreds;
        if (!c || !c.base) { render({}); focusAt(isSeries ? 1 : 0); return; }
        function fail() {
            if (!valid()) { return; }
            render({});
            node('p', I18n.t('Informations indisponibles. Vous pouvez réessayer.'), 'feature-muted', body);
            button(I18n.t('Réessayer'), function () { App.showDetails(item); }, body);
        }
        if (isSeries) { cancelDetails = Xtream.getSeriesInfo(c.base, c.username, c.password, item.seriesId, renderSeasons, fail); }
        else { cancelDetails = Xtream.getVodDetails(c.base, c.username, c.password, item.id || item.streamId, render, fail); }
        focusAt(controls[0].disabled ? 1 : 0);
    };

    App.guideChannels = function (favoritesOnly, nowOnly, favorites) {
        favorites = favorites || App.listFavoriteChannels();
        var seen = Object.create(null);
        var channels = favoritesOnly ? favorites : favorites.concat(App.catalogItems('live'));
        return channels.filter(function (ch) {
            if (!ch || !ch.url || App.isGroupHeader(ch) || seen[ch.url]) { return false; }
            seen[ch.url] = true;
            var nn = nowOnly ? EPG.nowNext(ch.id) : null;
            return !nowOnly || !!(nn && nn.now);
        });
    };

    function focusGuideControl(key) {
        for (var i = 0; i < controls.length; i++) {
            if (controls[i].getAttribute('data-guide-control') === key) { focusAt(i); return true; }
        }
        return false;
    }

    function moveGuideFocus(key, current) {
        if (!current) { return; }
        var id = current.getAttribute('data-guide-control');
        var horizontal = key === App.KEY.LEFT || key === App.KEY.RIGHT;
        var back = key === App.KEY.LEFT || key === App.KEY.UP;
        if (focus < guide.toolbarSize) {
            guide.toolbarFocus = id;
            if (horizontal) {
                focusAt(Math.max(0, Math.min(guide.toolbarSize - 1, focus + (back ? -1 : 1))));
            } else if (key === App.KEY.UP) {
                if (App.isShellGuide()) { App.focusShellRail(); }
            } else { focusGuideControl('channel-0'); }
            return;
        }
        var row = focus - guide.toolbarSize;
        if (row >= guide.visibleCount) {
            if (horizontal) { focusGuideControl(back ? 'previous-page' : 'next-page'); }
            else if (back) { focusGuideControl('channel-' + (guide.visibleCount - 1)); }
            return;
        }
        if (horizontal) {
            guide.offset = Math.max(0, Math.min(12, guide.offset + (back ? -2 : 2)));
            App.showLiveGuide(guide, id);
        } else if (row === 0 && back) {
            focusGuideControl(guide.toolbarFocus || 'favorites');
        } else if (row + 1 === guide.visibleCount && !back) {
            if (!focusGuideControl('next-page')) { focusGuideControl('previous-page'); }
        } else { focusAt(focus + (back ? -1 : 1)); }
    }

    App.showLiveGuide = function (state, focusKey) {
        var playing = App.uiState === 'watch' ? App.playingItem() : null;
        state = state || { start: 0, offset: 0, favorites: false, now: false };
        var opening = !App.isShellGuide();
        var host = surface(I18n.t('Guide TV'), 'guide');
        if (opening && App.isShellGuide()) {
            App.homeFocus.zone = 'content';
            App.updateRailFocusUi();
        }
        guide = state;
        var toolbar = node('div', null, 'feature-actions', host);
        function guideButton(id, label, action, icon, parent) {
            var el = button(label, action, parent || toolbar, icon);
            el.setAttribute('data-guide-control', id);
            return el;
        }
        guideButton('favorites', I18n.t('Favoris'), function () {
            state.favorites = !state.favorites;
            state.start = 0;
            App.showLiveGuide(state, 'favorites');
        }, 'favorite').setAttribute('aria-pressed', String(state.favorites));
        guideButton('now-only', I18n.t('Programmes en cours'), function () {
            state.now = !state.now;
            state.start = 0;
            state.offset = 0;
            App.showLiveGuide(state, 'now-only');
        }, 'live').setAttribute('aria-pressed', String(state.now));
        guideButton('earlier', I18n.t('2 h'), function () {
            state.offset = Math.max(0, state.offset - 2);
            App.showLiveGuide(state, 'earlier');
        }, 'previous');
        guideButton('now', I18n.t('Maintenant'), function () {
            state.offset = 0;
            App.showLiveGuide(state, 'now');
        }, 'guide');
        guideButton('later', I18n.t('+ 2 h'), function () {
            state.offset = Math.min(12, state.offset + 2);
            App.showLiveGuide(state, 'later');
        }, 'next');
        guideButton('previous-live', I18n.t('Chaîne précédente'), function () {
            var previous = App.previousLive;
            if (!previous) { App.toast(I18n.t('Aucune chaîne précédente')); return; }
            App.closeFeature(false);
            App.playItem(previous, 'live');
        }, 'live');
        state.toolbarSize = controls.length;

        var favorites = App.listFavoriteChannels();
        var channels = App.guideChannels(state.favorites, state.now, favorites);
        var viewportHeight = window.innerHeight || 1080;
        var pageSize = viewportHeight <= 580 ? 2 : (viewportHeight <= 800 ? 4 : 8);
        if (playing) {
            for (var i = 0; i < channels.length; i++) {
                if (channels[i].url !== playing.url) { continue; }
                state.start = i;
                focusKey = 'channel-' + (i % pageSize);
                break;
            }
        }
        state.start = Math.floor(Math.min(state.start, Math.max(0, channels.length - 1)) / pageSize) * pageSize;
        var now = Date.now();
        var from = now + state.offset * 3600000;
        var until = from + 7200000;
        var hours = node('div', null, 'guide-hours feature-muted', host);
        node('span', EPG.fmtTime(from), '', hours);
        node('span', EPG.fmtTime(from + 3600000), '', hours);
        node('span', EPG.fmtTime(until), '', hours);
        if (!channels.length) {
            node('p', I18n.t('Aucune chaîne pour ce filtre. Désactivez-le pour afficher toutes les chaînes.'), '', host);
        }
        var visible = channels.slice(state.start, state.start + pageSize);
        state.visibleCount = visible.length;
        var favoriteUrls = Object.create(null);
        favorites.forEach(function (ch) { favoriteUrls[ch.url] = true; });
        visible.forEach(function (ch, index) {
            var row = guideButton('channel-' + index, '', function () {
                App.closeFeature(false);
                App.playItem(ch, 'live', { liveFavorites: state.favorites });
            }, null, host);
            row.classList.add('guide-row');
            var channel = node('span', App.displayCatalogTitle(ch.name), 'guide-channel', row);
            if (favoriteUrls[ch.url]) { channel.setAttribute('data-ui-icon', 'favorite'); }
            var timeline = node('span', null, 'guide-timeline', row);
            var programs = EPG.schedule(ch.id).filter(function (p) { return p.stop > from && p.start < until; });
            if (!programs.length) { node('span', I18n.t('Programme non renseigné'), 'guide-empty', timeline); }
            programs.forEach(function (p) {
                var cell = node('span', EPG.fmtTime(p.start) + ' ' + p.title, 'guide-program', timeline);
                if (p.start <= now && p.stop > now) { cell.classList.add('is-current'); }
                cell.style.left = (Math.max(0, p.start - from) / 7200000 * 100) + '%';
                cell.style.width = ((Math.min(until, p.stop) - Math.max(from, p.start)) / 7200000 * 100) + '%';
                cell.title = p.title;
            });
        });
        var pager = node('div', null, 'guide-pager', host);
        if (state.start > 0) {
            guideButton('previous-page', I18n.t('Chaînes précédentes'), function () {
                state.start -= pageSize;
                App.showLiveGuide(state, 'channel-' + (pageSize - 1));
            }, 'up', pager);
        }
        if (state.start + pageSize < channels.length) {
            guideButton('next-page', I18n.t('Chaînes suivantes'), function () {
                state.start += pageSize;
                App.showLiveGuide(state, 'channel-0');
            }, 'down', pager);
        }
        if (App.isShellGuide() && App.isShellRailFocused()) { return; }
        if (!focusGuideControl(focusKey || 'channel-0') && !focusGuideControl('channel-0')) { focusAt(0); }
    };

    App.refreshVisibleGuide = function () {
        if (App.uiState !== 'feature' || surfaceType !== 'guide' || !guide) { return; }
        var current = controls[focus];
        var railFocused = App.isShellGuide() && App.isShellRailFocused();
        var previousFocus = focus;
        App.showLiveGuide(guide, current && current.getAttribute('data-guide-control'));
        if (railFocused) { focus = Math.min(previousFocus, controls.length - 1); }
    };
})(App);
