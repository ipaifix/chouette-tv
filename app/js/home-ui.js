/* Browse shell: rail persistant + panneau droit (accueil ou catalogue) */
var App = App || {};
(function (App) {
    'use strict';

    App.isHomeDash = function () {
        return App.listLevel === 'types' || App.listLevel === 'categories';
    };

    /* Rail visible dès qu’on a Live / Films / Séries. */
    App.usesBrowseShell = function () {
        return typeof App.useTypeMenu === 'function' && !!App.useTypeMenu();
    };

    App.isShellRailFocused = function () {
        return App.usesBrowseShell() && App.homeFocus && App.homeFocus.zone === 'rail';
    };

    function shellGuideOpen() {
        return App.isShellGuide && App.isShellGuide();
    }

    App.homeRailIndexForHome = function () {
        var rail = App.HOME_RAIL || [];
        for (var i = 0; i < rail.length; i++) {
            if (rail[i].action === 'home') { return i; }
        }
        return 0;
    };

    App.homeRailIndexForType = function (type) {
        var rail = App.HOME_RAIL || [];
        for (var i = 0; i < rail.length; i++) {
            if (rail[i].action === 'type' && rail[i].type === type) { return i; }
        }
        return App.homeRailIndexForHome();
    };

    /* Index rail « section courante » (actif visuel, pas forcément focus). */
    App.currentShellRailIndex = function () {
        if (shellGuideOpen()) { return App.homeRailIndexForType('live'); }
        if (App.uiState === 'settings') {
            var railS = App.HOME_RAIL || [];
            for (var s = 0; s < railS.length; s++) {
                if (railS[s].action === 'settings') { return s; }
            }
        }
        if (App.uiState === 'search' || App.listLevel === 'search') {
            var rail = App.HOME_RAIL || [];
            for (var i = 0; i < rail.length; i++) {
                if (rail[i].action === 'search') { return i; }
            }
        }
        if (App.listLevel === 'types') { return App.homeRailIndexForHome(); }
        return App.homeRailIndexForType(App.contentType);
    };

    App.cloneMenuMemory = function (memory) {
        if (!memory) { return null; }
        try { return JSON.parse(JSON.stringify(memory)); } catch (e) { return memory; }
    };

    App.captureAuxReturnMenu = function () {
        if (App.auxReturnMenu) { return; }
        var activeRailIndex = typeof App.currentShellRailIndex === 'function'
            ? App.currentShellRailIndex() : null;
        if (typeof App.rememberMenu === 'function') { App.rememberMenu(); }
        App.auxReturnMenu = App.cloneMenuMemory(App.menuMemory);
        /* Activating an auxiliary destination moves the rail focus before this
         * snapshot. Restore the catalogue content, not that transient button. */
        if (App.auxReturnMenu && activeRailIndex != null &&
            App.auxReturnMenu.homeRailIndex !== activeRailIndex) {
            App.auxReturnMenu.homeZone = 'content';
            App.auxReturnMenu.homeRailIndex = activeRailIndex;
        }
    };

    App.restoreAuxReturnMenu = function (clearAfter) {
        var memory = App.auxReturnMenu;
        if (!memory) { return false; }
        App.menuMemory = App.cloneMenuMemory(memory);
        var restored = typeof App.restoreMenu === 'function' && App.restoreMenu();
        if (clearAfter !== false) { App.auxReturnMenu = null; }
        return !!restored;
    };

    App.homeLogoForContinue = function (entry) {
        if (!entry) { return ''; }
        var item = typeof App.itemFromResumeEntry === 'function'
            ? App.itemFromResumeEntry(entry) : null;
        if (item && item.logo) { return item.logo; }
        if (entry.kind === 'episode' && entry.seriesId) {
            var series = App.catalogItems('series');
            for (var i = 0; i < series.length; i++) {
                if (series[i] && String(series[i].seriesId) === String(entry.seriesId) &&
                    series[i].logo) {
                    return series[i].logo;
                }
            }
        }
        if (entry.kind === 'vod' && entry.id) {
            var vods = App.catalogItems('vod');
            for (var v = 0; v < vods.length; v++) {
                if (vods[v] && String(vods[v].id) === String(entry.id) && vods[v].logo) {
                    return vods[v].logo;
                }
            }
        }
        return '';
    };

    App.homeMetaForContinue = function (entry) {
        if (!entry) { return ''; }
        if (entry.kind === 'episode') {
            return typeof App.seasonEpisodeLabel === 'function'
                ? (App.seasonEpisodeLabel(entry) || '')
                : '';
        }
        var item = typeof App.itemFromResumeEntry === 'function' ? App.itemFromResumeEntry(entry) : null;
        return App.homeMetaForCatalogItem(item);
    };

    App.homeMetaForLive = function (ch) {
        if (ch && ch.id && typeof EPG !== 'undefined') {
            var nn = EPG.nowNext(ch.id);
            if (nn && nn.now && nn.now.title) { return String(nn.now.title); }
        }
        return '';
    };

    App.appendLiveProgramme = function (card, channel) {
        if (!channel || !channel.id) { return; }
        var meta = document.createElement('div');
        meta.className = 'home-card-meta';
        meta.setAttribute('data-programme-channel', channel.id);
        meta.textContent = App.homeMetaForLive(channel);
        card.appendChild(meta);
    };

    App.refreshLiveProgrammes = function () {
        var roots = [App.$homeRows, App.$searchShellRows, App.$items];
        for (var i = 0; i < roots.length; i++) {
            if (!roots[i]) { continue; }
            var nodes = roots[i].querySelectorAll('[data-programme-channel]');
            for (var j = 0; j < nodes.length; j++) {
                var title = App.homeMetaForLive({ id: nodes[j].getAttribute('data-programme-channel') });
                if (!title && nodes[j].classList.contains('home-card-title')) {
                    title = I18n.t('Programme indisponible');
                }
                if (nodes[j].textContent !== title) { nodes[j].textContent = title; }
            }
        }
    };

    App.homeMetaForCatalogItem = function (item) {
        var language = item && typeof item.originalLanguage === 'string'
            ? item.originalLanguage.trim() : '';
        if (!language || /^(und|zxx)$/i.test(language)) { return ''; }
        return I18n.t('Langue originale : {language}', { language: language });
    };

    App.buildHomeRows = function () {
        if (App.listLevel === 'categories') {
            App.buildSectionRows();
            return;
        }
        var max = App.HOME_ROW_MAX || 14;
        var rows = [];
        var i;

        var personalItems = [];
        var favs = App.listFavoriteChannels
            ? App.listFavoriteChannels().slice(0, max) : [];
        for (i = 0; i < favs.length; i++) {
            var ch = favs[i];
            personalItems.push({
                kind: 'live',
                item: ch,
                title: App.homeMetaForLive(ch) || I18n.t('Programme indisponible'),
                meta: '',
                programmeAsTitle: true,
                logo: ch.logo || ''
            });
        }

        var saved = App.listWatchLater ? App.listWatchLater().slice(0, max) : [];
        for (i = 0; i < saved.length; i++) {
            var film = saved[i];
            personalItems.push({
                kind: 'vod',
                item: film,
                title: App.displayCatalogTitle(film.name || I18n.t('Film')),
                meta: I18n.t('À regarder plus tard'),
                logo: film.logo || ''
            });
        }

        var continues = App.listContinueEntries
            ? App.listContinueEntries(null).slice(0, max) : [];
        for (i = 0; i < continues.length; i++) {
            var entry = continues[i];
            personalItems.push({
                kind: 'continue',
                entry: entry,
                title: App.continueItemLabel(entry),
                meta: App.homeMetaForContinue(entry),
                logo: App.homeLogoForContinue(entry)
            });
        }
        if (personalItems.length) {
            rows.push({ id: 'my-list', title: I18n.t('Ma liste'), items: personalItems });
        }

        var recentSeries = App.listRecentForType
            ? App.listRecentForType('series', max) : [];
        if (recentSeries.length) {
            var sItems = [];
            for (i = 0; i < recentSeries.length; i++) {
                var s = recentSeries[i];
                sItems.push({
                    kind: 'series',
                    item: s,
                    title: App.displayCatalogTitle(s.name || I18n.t('Série')),
                    meta: App.homeMetaForCatalogItem(s),
                    logo: s.logo || ''
                });
            }
            rows.push({
                id: 'recent-series',
                title: I18n.t('Récemment ajouté dans Séries'),
                items: sItems
            });
        }

        var recentVod = App.listRecentForType
            ? App.listRecentForType('vod', max) : [];
        if (recentVod.length) {
            var vItems = [];
            for (i = 0; i < recentVod.length; i++) {
                var v = recentVod[i];
                vItems.push({
                    kind: 'vod',
                    item: v,
                    title: App.displayCatalogTitle(v.name || I18n.t('Film')),
                    meta: App.homeMetaForCatalogItem(v),
                    logo: v.logo || ''
                });
            }
            rows.push({
                id: 'recent-vod',
                title: I18n.t('Récemment ajouté dans Films'),
                items: vItems
            });
        }

        if (App.listFavoriteSeries) {
            var followed = App.listFavoriteSeries().slice(0, max);
            var followedItems = [];
            followed.forEach(function (item) {
                if (item) {
                    followedItems.push({ kind: 'series', item: item,
                        title: App.displayCatalogTitle(item.name), logo: item.logo || '', meta: I18n.t('Favoris') });
                }
            });
            if (followedItems.length) { rows.splice(personalItems.length ? 1 : 0, 0,
                { id: 'followed', title: I18n.t('Séries favorites'), items: followedItems }); }
        }
        if (App.personalizedAdditions) {
            var picks = App.personalizedAdditions(max);
            if (picks.length) { rows.splice(personalItems.length ? 1 : 0, 0,
                { id: 'for-you', title: I18n.t('Ajouts dans vos catégories'), items: picks }); }
        }
        App.homeRows = rows;
    };

    App.buildSectionRows = function () {
        var type = App.contentType;
        var rows = [];
        var i;
        function card(item) {
            return App.sectionCardForItem(item);
        }
        if (type === 'vod' || type === 'series') {
            var resumes = App.listContinueEntries ? App.listContinueEntries(type) : [];
            if (resumes.length) {
                rows.push({ id: 'continue', title: I18n.t('Continuer à regarder'),
                    items: resumes.map(function (entry) {
                        return { kind: 'continue', entry: entry,
                            title: App.continueItemLabel(entry),
                            meta: App.homeMetaForContinue(entry),
                            logo: App.homeLogoForContinue(entry) };
                    }) });
            }
        }
        if (type === 'live' || type === 'series') {
            var favorites = type === 'live'
                ? (App.listFavoriteChannels ? App.listFavoriteChannels() : [])
                : (App.listFavoriteSeries ? App.listFavoriteSeries() : []);
            if (favorites.length) {
                rows.push({ id: 'favorites', title: I18n.t('Favoris'),
                    items: favorites.map(card) });
            }
        }
        if (type === 'vod' && App.listWatchLater) {
            var saved = App.listWatchLater();
            if (saved.length) {
                rows.push({ id: 'watch-later', title: I18n.t('À regarder plus tard'),
                    items: saved.map(card) });
            }
        }
        var groups = Object.create(null);
        var categories = App.categories || [];
        for (i = 0; i < categories.length; i++) {
            if (categories[i]) { groups[String(categories[i].id)] = []; }
        }
        var uncategorized = [];
        var items = App.channels || [];
        for (i = 0; i < items.length; i++) {
            var item = items[i];
            if (!item || (App.isGroupHeader && App.isGroupHeader(item)) ||
                (type === 'live' && !item.url)) { continue; }
            var key = item.categoryId != null ? String(item.categoryId) : '';
            if (categories.length && groups[key]) { groups[key].push(item); }
            else { uncategorized.push(item); }
        }
        for (i = 0; i < categories.length; i++) {
            var category = categories[i];
            if (!category) { continue; }
            var contents = groups[String(category.id)] || [];
            if (contents.length) {
                rows.push({ id: 'category:' + String(category.id), title: category.name,
                    categoryId: category.id, items: contents });
            }
        }
        if (uncategorized.length) {
            rows.push({ id: 'other', title: categories.length
                ? I18n.t('Sans catégorie') : App.categoryName(null),
                categoryId: App.OTHER_CAT_ID, items: uncategorized });
        }
        App.homeRows = rows;
    };

    App.sectionCardForItem = function (item) {
        return { kind: App.contentType, item: item,
            title: App.displayCatalogTitle(item.name || ''),
            meta: App.contentType === 'live' ? '' : App.homeMetaForCatalogItem(item),
            logo: item.logo || '' };
    };

    App.clampHomeFocus = function () {
        var rail = App.HOME_RAIL || [];
        var f = App.homeFocus || { zone: 'rail', railIndex: 0, rowIndex: 0, itemIndex: 0 };
        f.railIndex = Math.max(0, Math.min(Math.max(0, rail.length - 1), f.railIndex || 0));
        if (rail.length && App.shellRailAvailable && !App.shellRailAvailable(f.railIndex)) {
                f.railIndex = App.currentShellRailIndex();
        }
        if (App.isHomeDash() && App.uiState !== 'settings') {
            var rows = App.homeRows || [];
            if (!rows.length) {
                f.zone = 'rail';
                f.rowIndex = 0;
                f.itemIndex = 0;
            } else {
                f.rowIndex = Math.max(0, Math.min(rows.length - 1, f.rowIndex || 0));
                var n = (rows[f.rowIndex] && rows[f.rowIndex].items)
                    ? rows[f.rowIndex].items.length : 0;
                f.itemIndex = n ? Math.max(0, Math.min(n - 1, f.itemIndex || 0)) : 0;
                if (f.zone !== 'rail' && f.zone !== 'content') { f.zone = 'content'; }
            }
        } else if (f.zone !== 'rail' && f.zone !== 'content') {
            f.zone = 'content';
        }
        App.homeFocus = f;
    };

    App.hideBrowseShell = function () {
        if (App.$homeRail) { App.$homeRail.classList.add('hidden'); }
        if (App.$homeMain) { App.$homeMain.classList.add('hidden'); }
        if (App.$listCol) { App.$listCol.classList.remove('hidden'); }
        if (App.$list) {
            App.$list.classList.remove('is-shell');
            App.$list.classList.remove('is-home');
        }
    };

    App.showBrowseShell = function () {
        if (App.$homeRail) { App.$homeRail.classList.remove('hidden'); }
        if (App.$listBrand) { App.$listBrand.classList.add('hidden'); }
        if (App.$list) {
            App.$list.classList.add('is-shell');
        }
        App.homeBrandFocused = false;
    };

    App.showHomePane = function () {
        if (App.releasePosterArtwork) { App.releasePosterArtwork(); }
        App.showBrowseShell();
        if (typeof App.hideSearchPane === 'function') { App.hideSearchPane(); }
        if (App.$homeMain) { App.$homeMain.classList.remove('hidden'); }
        if (App.$listCol) { App.$listCol.classList.add('hidden'); }
        if (App.$list) {
            App.$list.classList.add('is-home');
            App.$list.classList.remove('is-poster', 'is-category-grid');
            App.$list.classList.remove('is-poster-live');
            App.$list.classList.remove('is-live-preview');
            App.$list.classList.remove('is-shell-settings');
        }
        document.body.classList.remove('is-shell-settings');
        if (App.$livePreview) {
            App.$livePreview.classList.add('hidden');
            App.$livePreview.setAttribute('aria-hidden', 'true');
        }
    };

    App.showCataloguePane = function () {
        App.showBrowseShell();
        if (typeof App.hideSearchPane === 'function') { App.hideSearchPane(); }
        if (App.$homeMain && !App.$homeMain.classList.contains('hidden')) {
            App.releaseHomeArtwork(App.$homeRows);
            App.$homeMain.classList.add('hidden');
        }
        if (App.$listCol) { App.$listCol.classList.remove('hidden'); }
        if (App.$list) {
            App.$list.classList.remove('is-home');
            App.$list.classList.remove('is-shell-settings');
        }
        document.body.classList.remove('is-shell-settings');
    };

    /* Compat anciens noms */
    App.hideHomeDashChrome = function () {
        if (App.usesBrowseShell()) {
            App.showCataloguePane();
        } else {
            App.hideBrowseShell();
        }
    };

    App.showHomeDashChrome = function () {
        App.showHomePane();
    };

    App.renderRail = function () {
        if (typeof App.bindLiveGuideEntry === 'function') { App.bindLiveGuideEntry(); }
        var host = App.$homeRailNav || App.$homeRail;
        if (!host) { return; }
        var rail = App.HOME_RAIL || [];
        for (var r = 0; r < rail.length; r++) {
            var item = rail[r];
            var btn = host.children[r];
            if (!btn || btn.getAttribute('data-rail-id') !== item.id) {
                var old = btn;
                btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'home-rail-btn';
                btn.setAttribute('data-rail', String(r));
                btn.setAttribute('data-rail-id', item.id);
                if (item.action === 'profile') {
                    btn.setAttribute('aria-haspopup', 'dialog');
                    var logo = document.createElement('img');
                    logo.src = 'icon-117.png';
                    logo.alt = '';
                    logo.width = 52;
                    logo.height = 52;
                    btn.appendChild(logo);
                } else {
                    btn.setAttribute('data-ui-icon', item.id);
                }
                if (old) { host.replaceChild(btn, old); }
                else { host.appendChild(btn); }
            }
            if (item.action === 'profile') { btn.setAttribute('aria-label', item.label); }
            else if (btn.textContent !== item.label) { btn.textContent = item.label; }
            btn.classList.toggle('is-secondary-start',
                item.section === 'secondary' && (r === 0 || rail[r - 1].section !== 'secondary'));
            btn.disabled = !App.shellRailAvailable(r);
        }
        while (host.children.length > rail.length) { host.removeChild(host.lastChild); }
        App.updateRailFocusUi();
    };
    App.shellRailAvailable = function (index) {
        var item = (App.HOME_RAIL || [])[index];
        if (!item) { return false; }
        return item.action !== 'type' || !App.catalogItems || App.catalogItems(item.type).length > 0;
    };

    App.updateRailFocusUi = function () {
        var host = App.$homeRailNav || App.$homeRail;
        if (!host) { return; }
        App.clampHomeFocus();
        var f = App.homeFocus;
        var activeIdx = App.currentShellRailIndex();
        var tabIdx = f.zone === 'rail' ? f.railIndex : activeIdx;
        var focusTarget = null;
        var railBtns = host.children;
        for (var i = 0; i < railBtns.length; i++) {
            var el = railBtns[i];
            if (!el || !el.classList || !el.classList.contains('home-rail-btn')) { continue; }
            var focused = f.zone === 'rail' && i === f.railIndex;
            var active = i === activeIdx;
            el.tabIndex = i === tabIdx && App.shellRailAvailable(i) ? 0 : -1;
            if (active) { el.setAttribute('aria-current', 'page'); }
            else { el.removeAttribute('aria-current'); }
            if (active) { el.classList.add('is-active'); }
            else { el.classList.remove('is-active'); }
            if (focused) { el.classList.add('focused'); }
            else { el.classList.remove('focused'); }
            if (focused) { focusTarget = el; }
        }
        var shellState = App.uiState === 'browse' || App.uiState === 'search' ||
            App.uiState === 'settings' || shellGuideOpen();
        if (shellState && focusTarget && document.activeElement !== focusTarget) {
            focusTarget.focus();
        }
    };

    App.focusShellRail = function (preferIndex, followFocus) {
        if (!App.usesBrowseShell()) { return; }
        App.sectionGuideEntryFocused = false;
        if (App.$sectionGuideEntry) { App.$sectionGuideEntry.classList.remove('focused'); }
        App.liveGuideEntryFocused = false;
        var guideEntry = document.getElementById('live-guide-entry');
        if (guideEntry) { guideEntry.classList.remove('focused'); }
        var idx = preferIndex != null ? preferIndex : App.currentShellRailIndex();
        App.homeFocus = App.homeFocus || {};
        App.homeFocus.zone = 'rail';
        App.homeFocus.railIndex = idx;
        App.clampHomeFocus();
        var focusedTab = (App.HOME_RAIL || [])[App.homeFocus.railIndex];
        if (followFocus && focusedTab && (focusedTab.action === 'home' || focusedTab.action === 'type') &&
            App.currentShellRailIndex() !== App.homeFocus.railIndex) {
            App.activateHomeRail(true);
            return;
        }
        App.updateRailFocusUi();
        if (shellGuideOpen()) {
            App.clearGuideFocus();
            return;
        }
        if (App.uiState === 'settings' && typeof App.updateSettingsFocusClasses === 'function') {
            App.updateSettingsFocusClasses();
        } else if (App.uiState === 'search' && typeof App.updateSearchFocusUi === 'function') {
            App.updateSearchFocusUi();
        } else if (App.isHomeDash()) {
            App.updateHomeContentFocusUi();
        } else if (typeof App.updateListClasses === 'function') {
            App.updateListClasses();
        }
        if (!App.isHomeDash() && typeof App.updateBrowseContextHeader === 'function') {
            App.updateBrowseContextHeader();
        }
    };

    App.focusShellContent = function () {
        if (!App.usesBrowseShell()) { return; }
        App.sectionGuideEntryFocused = false;
        if (App.$sectionGuideEntry) { App.$sectionGuideEntry.classList.remove('focused'); }
        App.homeFocus = App.homeFocus || {};
        App.homeFocus.zone = 'content';
        App.homeFocus.railIndex = App.currentShellRailIndex();
        App.clampHomeFocus();
        App.updateRailFocusUi();
        if (shellGuideOpen()) {
            App.focusGuideContent();
            return;
        }
        if (App.uiState === 'settings' && typeof App.updateSettingsFocusClasses === 'function') {
            App.updateSettingsFocusClasses();
            return;
        }
        if (App.uiState === 'search' && typeof App.updateSearchFocusUi === 'function') {
            App.updateSearchFocusUi();
            return;
        }
        if (App.isHomeDash()) {
            App.updateHomeContentFocusUi();
        } else if (typeof App.updateListClasses === 'function') {
            App.updateListClasses();
        }
        if (typeof App.scheduleLivePreview === 'function') {
            App.scheduleLivePreview();
        }
    };

    function isPosterSaved(item) {
        return !!item && (item.kind === 'live' && App.isFavoriteChannel && App.isFavoriteChannel(item) ||
            item.kind === 'vod' && App.isWatchLater && App.isWatchLater(item) ||
            item.kind === 'series' && App.isFollowedSeries && App.isFollowedSeries(item));
    }

    App.updatePosterSavedBadge = function (art, item, animate) {
        if (!item) { return; }
        var saved = isPosterSaved(item);
        var badge = art.querySelector('.poster-saved');
        if (saved && !badge) {
            badge = document.createElement('span');
            badge.className = 'poster-saved';
            badge.setAttribute('aria-hidden', 'true');
            art.appendChild(badge);
        } else if (!saved && badge) {
            art.removeChild(badge);
        }
        if (saved && animate) { badge.classList.add('is-new'); }
    };

    App.createHomeCard = function (item, rowIndex, itemIndex) {
        var card = document.createElement('div');
        card.className = 'home-card' +
            (item.kind === 'live' ? ' is-live' : '') +
            (item.kind === 'search-query' ? ' is-query' : '');
        card.setAttribute('data-row', String(rowIndex));
        card.setAttribute('data-item', String(itemIndex));
        card.setAttribute('role', 'button');
        card.tabIndex = -1;

        if (item.kind === 'search-query') {
            var qTitle = document.createElement('div');
            qTitle.className = 'home-card-title';
            qTitle.textContent = item.title || '';
            card.appendChild(qTitle);
            if (item.meta) {
                var qMeta = document.createElement('div');
                qMeta.className = 'home-card-meta';
                qMeta.textContent = item.meta;
                card.appendChild(qMeta);
            }
            return card;
        }

        var art = document.createElement('div');
        art.className = 'home-card-art';
        var placeholder = document.createElement('span');
        placeholder.className = 'home-card-placeholder';
        placeholder.textContent = item.kind === 'live' ? I18n.t('En direct') : I18n.t('Sans image');
        art.appendChild(placeholder);

        if (item.logo) {
            var img = document.createElement('img');
            img.alt = '';
            img.width = item.kind === 'live' ? 148 : 168;
            img.height = item.kind === 'live' ? 148 : 252;
            img.setAttribute('decoding', 'async');
            img.setAttribute('data-src', item.logo);
            img.onload = function () { art.classList.remove('is-empty'); };
            img.onerror = function () {
                this.style.display = 'none';
                art.classList.add('is-empty');
            };
            art.appendChild(img);
            art.classList.add('is-empty');
        } else {
            art.classList.add('is-empty');
        }

        if (item.kind === 'continue' && item.entry &&
            typeof App.appendWatchProgress === 'function') {
            var wrap = document.createElement('div');
            App.appendWatchProgress(wrap, item.entry, {
                seriesStyle: item.entry.kind === 'episode'
            });
            var badge = wrap.querySelector('.watch-badge');
            var bar = wrap.querySelector('.watch-progress');
            if (badge) { art.appendChild(badge); }
            if (bar) { art.appendChild(bar); }
            if (wrap.className.indexOf('has-progress') >= 0) {
                card.className += ' has-progress';
            }
            if (wrap.className.indexOf('watch-done') >= 0) {
                card.className += ' watch-done';
            }
        }

        var title = document.createElement('div');
        title.className = 'home-card-title';
        title.textContent = item.title || '';

        App.updatePosterSavedBadge(art, item.item);
        card.appendChild(art);
        card.appendChild(title);
        if (item.kind === 'live' && item.programmeAsTitle && item.item && item.item.id) {
            title.setAttribute('data-programme-channel', item.item.id);
        } else if (item.kind === 'live') {
            App.appendLiveProgramme(card, item.item);
        } else if (item.meta) {
            var meta = document.createElement('div');
            meta.className = 'home-card-meta';
            meta.textContent = item.meta;
            card.appendChild(meta);
        }
        return card;
    };

    var imageQueue = [], imageActive = 0, imageGeneration = 0, imageSequence = 0, retainedImages = [];
    var collectingImages = false, artworkViewport = null;
    /* Reuse decoded posters across shelves, grids and search. Keep URLs only in
     * memory, within the existing pixel budget, and free them before playback. */
    var spareImages = [], sparePixels = 0;
    var ram = typeof navigator !== 'undefined' && Number(navigator.deviceMemory);
    var spareLimit = ram ? (ram <= 2 ? 0 : 3000000) : 1200000;

    function dropSpare(index) {
        var img = spareImages.splice(index, 1)[0];
        sparePixels -= img._homePixels;
        img.removeAttribute('src');
    }

    App.clearArtworkCache = function () {
        while (spareImages.length) { dropSpare(0); }
    };

    if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('memorypressure', App.clearArtworkCache);
        window.addEventListener('pagehide', App.clearArtworkCache);
    }

    function retainPoster(img) {
        var pixels = img._homePixels, parent = img.parentNode;
        if (!pixels || pixels > spareLimit || !parent || !parent.replaceChild ||
            !parent.classList.contains('home-card-art')) { return; }
        var src = img.getAttribute('src');
        if (!src || src !== img.getAttribute('data-src') || img._homeOversized) { return; }
        for (var i = 0; i < spareImages.length; i++) {
            if (spareImages[i].getAttribute('src') === src) { return; }
        }
        // The card may still be mounted. Leave it a fresh lazy-load target.
        var placeholder = document.createElement('img');
        placeholder.alt = '';
        placeholder.width = Number(img.getAttribute('width'));
        placeholder.height = Number(img.getAttribute('height'));
        placeholder.setAttribute('decoding', 'async');
        placeholder.setAttribute('data-src', src);
        placeholder.onload = img.onload;
        placeholder.onerror = img.onerror;
        parent.replaceChild(placeholder, img);
        parent.classList.add('is-empty');
        img.onload = img.onerror = null;
        img._homeViewport = null;
        img._homePinned = false;
        spareImages.push(img);
        sparePixels += pixels;
        while (spareImages.length > 24 || sparePixels > spareLimit) { dropSpare(0); }
        return true;
    }

    function reusePoster(img, src) {
        var parent = img.parentNode;
        if (!parent || !parent.replaceChild || !parent.classList.contains('home-card-art')) { return false; }
        for (var i = spareImages.length - 1; i >= 0; i--) {
            var cached = spareImages[i];
            if (cached.getAttribute('src') !== src) { continue; }
            if (!cached.complete || !cached.naturalWidth) {
                dropSpare(i);
                return false;
            }
            spareImages.splice(i, 1);
            sparePixels -= cached._homePixels;
            cached.width = img.width;
            cached.height = img.height;
            cached.onload = img.onload;
            cached.onerror = img.onerror;
            cached._homePinned = img._homePinned;
            cached._homeViewport = img._homeViewport;
            parent.replaceChild(cached, img);
            parent.classList.remove('is-empty');
            retainedImages.push(cached);
            trimArtwork();
            return true;
        }
        return false;
    }

    function trimArtwork() {
        var pixels = 0;
        for (var p = 0; p < retainedImages.length; p++) { pixels += retainedImages[p]._homePixels || 0; }
        while (spareImages.length && (retainedImages.length + spareImages.length > 64 ||
            pixels + sparePixels > 8000000)) { dropSpare(0); }
        while (retainedImages.length > 64 || pixels > 8000000) {
            var victim = -1;
            for (var i = 0; i < retainedImages.length; i++) {
                var candidate = retainedImages[i];
                // The cache budget covers preloaded artwork before it can affect the viewport.
                if (!candidate._homePinned && (!artworkViewport || candidate._homeViewport !== artworkViewport)) {
                    victim = i;
                    break;
                }
            }
            if (victim < 0) { break; }
            var image = retainedImages.splice(victim, 1)[0];
            pixels -= image._homePixels || 0;
            image._homePixels = 0;
            if (image.removeAttribute) { image.removeAttribute('src'); }
            if (image.parentNode && image.parentNode.classList) { image.parentNode.classList.add('is-empty'); }
        }
    }
    function pumpImages() {
        if (collectingImages || imageActive >= 4 || !imageQueue.length) { return; }
        imageQueue.sort(function (a, b) { return a.priority - b.priority || a.sequence - b.sequence; });
        while (imageActive < 4 && imageQueue.length) {
            var job = imageQueue.shift();
            if (job.img._homeLoadJob !== job || job.generation !== imageGeneration) { continue; }
            imageActive++;
            (function (active) {
                var ended = false, timer;
                function finish(event, deferPump) {
                    if (ended) { return; }
                    ended = true; clearTimeout(timer);
                    active.img.removeEventListener('load', finish);
                    active.img.removeEventListener('error', finish);
                    if (active.img._homeLoadJob === active) { active.img._homeLoadJob = null; }
                    if (event && event.type === 'load' && active.generation === imageGeneration) {
                        var width = active.img.naturalWidth || active.img.width || 0;
                        var height = active.img.naturalHeight || active.img.height || 0;
                        if (!active.keepLarge && (width > 2048 || height > 2048)) {
                            active.img._homeOversized = true;
                            active.img.removeAttribute('src');
                            if (active.img.parentNode && active.img.parentNode.classList) { active.img.parentNode.classList.add('is-empty'); }
                        } else {
                            active.img._homePixels = width * height;
                            retainedImages.push(active.img); trimArtwork();
                        }
                    }
                    if (active.generation === imageGeneration) {
                        imageActive--;
                        if (!deferPump) { pumpImages(); }
                    }
                }
                active.cancel = finish;
                active.img.addEventListener('load', finish);
                active.img.addEventListener('error', finish);
                timer = setTimeout(function () { active.img.removeAttribute('src'); finish(); }, 15000);
                active.img.style.display = '';
                active.img.src = active.src;
            })(job);
        }
    }
    function unloadImage(card) {
        if (!card || !card.querySelector) { return; }
        var img = card.querySelector('img[data-src]');
        if (!img) { return; }
        var job = img._homeLoadJob;
        var retained = retainedImages.indexOf(img);
        if (retained >= 0) {
            retainedImages.splice(retained, 1);
            if (retainPoster(img)) { return; }
        }
        img._homePixels = 0; img._homePinned = false; img._homeViewport = null;
        img._homeLoadJob = null;
        if (job && job.cancel) { job.cancel(null, true); }
        else if (job) {
            var queued = imageQueue.indexOf(job);
            if (queued >= 0) { imageQueue.splice(queued, 1); }
        }
        if (img.removeAttribute) { img.removeAttribute('src'); }
        if (img.parentNode && img.parentNode.classList) { img.parentNode.classList.add('is-empty'); }
    }
    App.releaseCardArtwork = unloadImage;
    App.releaseHomeArtwork = function (host) {
        if (!host || !host.querySelectorAll) { return; }
        var cards = host.querySelectorAll('.home-card, .detail-body');
        for (var i = 0; i < cards.length; i++) { unloadImage(cards[i]); }
    };
    App.loadHomeCardImage = function (card, priority, pinned) {
        if (!card) { return; }
        var img = card.querySelector('img[data-src]');
        if (!img) { return; }
        if (typeof pinned === 'boolean') { img._homePinned = pinned; }
        if (collectingImages && priority < 2) { img._homeViewport = artworkViewport; }
        var src = img.getAttribute('data-src');
        if (!src || img._homeOversized || img.getAttribute('src') === src) { return; }
        if (!img.addEventListener || !img.removeEventListener) { img.src = src; return; }
        // A visible pass collects the whole viewport before starting new requests.
        var deferred = typeof priority === 'number';
        var rank = img._homePinned || !deferred ? 0 : priority;
        if (img._homeLoadJob) {
            img._homeLoadJob.priority = rank;
            return;
        }
        if (spareImages.length && reusePoster(img, src)) { return; }
        var job = {
            img: img, src: src, generation: imageGeneration, priority: rank, sequence: imageSequence++,
            keepLarge: card.classList && card.classList.contains('is-poster')
        };
        img._homeLoadJob = job;
        imageQueue.push(job);
        if (!deferred) { pumpImages(); }
    };
    App.releaseBrowseViews = function () {
        App.clearArtworkCache();
        imageGeneration++;
        imageQueue = []; imageActive = 0; retainedImages = [];
        artworkViewport = null;
        clearTimeout(App._searchWorkTimer);
        App._searchGeneration = (App._searchGeneration || 0) + 1;
        [App.$homeRows, App.$searchShellRows, App.$items].forEach(function (host) {
            if (host && host.querySelectorAll) {
                var images = host.querySelectorAll('img');
                for (var i = 0; i < images.length; i++) {
                    var job = images[i]._homeLoadJob;
                    if (job && job.cancel) { job.cancel(); }
                    if (images[i].removeAttribute) { images[i].removeAttribute('src'); }
                }
            }
            if (host) { host.textContent = ''; }
        });
        App._listFocusedEl = App._listPlayingEl = null;
        App._posterFocusedEl = null;
        App._homeFocusedCard = App._homeActiveRow = null;
        if (App.markListWindowDirty) { App.markListWindowDirty(); }
    };

    function queueVisibleHomeImages(rowsHost, focus) {
        var f = focus || App.homeFocus || {};
        var rowIdx = f.zone === 'content' ? (f.rowIndex || 0) : 0;
        var rowH = App.HOME_ROW_EST_H || 320;
        var hostH = rowsHost.clientHeight || 0;
        var firstVisibleRow = hostH
            ? Math.max(0, Math.floor((rowsHost.scrollTop || 0) / rowH))
            : rowIdx;
        /* One row of margin covers mixed live/poster heights and the next scroll. */
        var visibleRowCount = hostH ? Math.ceil(hostH / rowH) + 2 : 2;
        var pane = hostH && rowsHost.getBoundingClientRect ? rowsHost.getBoundingClientRect() : null;
        var firstRow = Math.max(0, Math.min(firstVisibleRow, rowIdx) - 1);
        var lastRow = Math.max(
            firstVisibleRow + visibleRowCount,
            f.zone === 'content' ? rowIdx + 1 : 0
        );
        var sections = rowsHost.children;
        var sectionWindow = rowsHost === App.$homeRows && App.listLevel === 'categories';
        var startSection = sectionWindow ? Math.max(0, mountedSectionCenter - 1) : 0;
        var endSection = sectionWindow ? Math.min(sections.length, mountedSectionCenter + 2) : sections.length;
        for (var s = startSection; s < endSection; s++) {
            var section = sections[s];
            if (!section || !section.classList || !section.classList.contains('home-row')) {
                continue;
            }
            var ri = parseInt(section.getAttribute('data-row'), 10);
            var track = section._sectionTrack || section.querySelector('.home-row-track');
            if (!track) { continue; }
            var cards = track.children;
            for (var pin = 0; pin < cards.length; pin++) {
                var pinImage = cards[pin].querySelector && cards[pin].querySelector('img[data-src]');
                if (pinImage) {
                    var pinIndex = cards[pin].getAttribute ? parseInt(cards[pin].getAttribute('data-item'), 10) : pin;
                    pinImage._homePinned = f.zone === 'content' && ri === rowIdx && pinIndex === f.itemIndex;
                }
            }
            if (!sectionWindow && (ri < firstRow || ri > lastRow)) {
                for (var off = 0; off < cards.length; off++) { unloadImage(cards[off]); }
                continue;
            }
            var rowBounds = pane && section.getBoundingClientRect ? section.getBoundingClientRect() : null;
            var rowOnScreen = rowBounds ? rowBounds.bottom > pane.top && rowBounds.top < pane.bottom
                : ri >= firstVisibleRow && ri < firstVisibleRow + visibleRowCount - 1;
            if (section._sectionTrack) {
                var viewport = track.getBoundingClientRect();
                var margin = viewport.width / 4;
                for (var vc = 0; vc < cards.length; vc++) {
                    var visibleCard = cards[vc];
                    if (!visibleCard.classList.contains('home-card')) { continue; }
                    var bounds = visibleCard.getBoundingClientRect();
                    if (bounds.right >= viewport.left - margin && bounds.left <= viewport.right + margin) {
                        var onScreen = rowOnScreen && bounds.right > viewport.left && bounds.left < viewport.right &&
                            (!pane || (bounds.bottom > pane.top && bounds.top < pane.bottom));
                        App.loadHomeCardImage(visibleCard, onScreen ? 1 : 2);
                    } else { unloadImage(visibleCard); }
                }
                continue;
            }
            var sample = cards[0];
            var cardW = sample && sample.offsetWidth ? sample.offsetWidth :
                (sample && sample.classList && sample.classList.contains('is-live')
                    ? (App.HOME_CARD_LIVE_W || 148) : (App.HOME_CARD_W || 168));
            var gap = sample && typeof window !== 'undefined' && window.getComputedStyle
                ? parseFloat(window.getComputedStyle(sample).marginRight) : (App.HOME_CARD_GAP || 16);
            var span = cardW + gap;
            var viewW = track.clientWidth || rowsHost.clientWidth || 1200;
            var scrollLeft = track.scrollLeft || 0;
            var visibleStart = Math.floor(scrollLeft / span);
            var visibleEnd = Math.ceil((scrollLeft + viewW) / span);
            var start = Math.max(0, visibleStart - 1);
            var end = Math.min(cards.length, visibleEnd + 1);
            if (ri === rowIdx && f.zone === 'content') {
                var focusedItem = (f.itemIndex || 0) -
                    (parseInt(cards[0] && cards[0].getAttribute && cards[0].getAttribute('data-item'), 10) || 0);
                start = Math.min(start, Math.max(0, focusedItem - 2));
                end = Math.max(end,
                    Math.min(cards.length, focusedItem + 6));
            }
            for (var far = 0; far < cards.length; far++) {
                if (far < start - 1 || far > end + 1) { unloadImage(cards[far]); }
            }
            for (var c = start; c < end; c++) {
                App.loadHomeCardImage(cards[c], rowOnScreen && c >= visibleStart && c < visibleEnd ? 1 : 2);
            }
        }
    }

    App.collectArtwork = function (collect) {
        artworkViewport = {};
        collectingImages = true;
        try {
            collect();
        } finally {
            collectingImages = false;
            trimArtwork();
            pumpImages();
        }
    };

    App.loadVisibleHomeImages = function (rowsHost, focus) {
        rowsHost = rowsHost || App.$homeRows;
        if (rowsHost) {
            App.collectArtwork(function () { queueVisibleHomeImages(rowsHost, focus); });
        }
    };

    function homeRowSignature(row) {
        return JSON.stringify([I18n.lang(), row.title, row.items.map(function (card) {
            var live = card.kind === 'live' && card.item;
            var progress = card.kind === 'continue' && App.watchProgressUi &&
                App.watchProgressUi(card.entry, { seriesStyle: card.entry && card.entry.kind === 'episode' });
            return [card.kind, card.title, card.meta, card.logo, isPosterSaved(card.item), progress,
                live && live.id, card.programmeAsTitle,
                live && !card.programmeAsTitle && App.homeMetaForLive(live)];
        })]);
    }

    function renderHomeRows(sectionRows) {
        var host = App.$homeRows;
        var rows = App.homeRows;
        var loadingShelves = !sectionRows && !rows.length && App.catalogRequestActive &&
            App.$catalogSkeleton && App.$catalogSkeleton.querySelector('.catalog-skeleton-shelves');
        var emptyClass = loadingShelves ? 'catalog-skeleton-shelves' : 'home-empty';
        var signatures = Object.create(null);
        var reusable = Object.create(null);
        var i;
        if (!App._homeActiveRow) { App._homeScrollRow = -1; }
        if (sectionRows) {
            clearSectionWindow();
        } else {
            for (i = 0; i < rows.length; i++) {
                signatures[rows[i].id] = homeRowSignature(rows[i]);
            }
        }
        for (i = host.children.length - 1; i >= 0; i--) {
            var child = host.children[i];
            if (sectionRows && child._sectionTrack && i < rows.length) {
                reusable[i] = child;
            } else if (child._homeRowSignature && child._homeRowSignature === signatures[child._homeRowId]) {
                reusable[child._homeRowId] = child;
            } else if (rows.length || !child.classList.contains(emptyClass)) {
                if (child === App._homeActiveRow) { App._homeScrollRow = -1; }
                App.releaseHomeArtwork(child);
                host.removeChild(child);
            }
        }
        if (!rows.length) {
            if (!host.firstChild) {
                var empty = loadingShelves ? loadingShelves.cloneNode(true) : document.createElement('div');
                empty.className = emptyClass;
                host.appendChild(empty);
            }
            if (!loadingShelves) {
                host.firstChild.textContent = I18n.t('Rien à afficher pour l’instant — ouvre En direct, Films ou Séries.');
            }
            return;
        }
        for (i = 0; i < rows.length; i++) {
            var row = rows[i];
            var section = reusable[sectionRows ? i : row.id];
            var track;
            var j;
            if (!section) {
                section = document.createElement('section');
                section.className = 'home-row' +
                    (sectionRows && App.contentType !== 'live' ? ' has-section-covers' : '');
                section._homeRowId = row.id;
                section._homeRowSignature = signatures[row.id];
                section.setAttribute('data-row', String(i));
                var head = document.createElement('div');
                head.className = 'home-row-title';
                head.textContent = row.title;
                section.appendChild(head);
                track = document.createElement('div');
                track.className = 'home-row-track';
                section.appendChild(track);
                if (sectionRows) {
                    section._sectionTrack = track;
                } else {
                    for (j = 0; j < row.items.length; j++) {
                        track.appendChild(App.createHomeCard(row.items[j], i, j));
                    }
                }
            } else if (sectionRows) {
                section.classList.toggle('has-section-covers', App.contentType !== 'live');
                if (section.firstChild.textContent !== row.title) { section.firstChild.textContent = row.title; }
                section._homeRowId = row.id;
            } else if (section.getAttribute('data-row') !== String(i)) {
                section.setAttribute('data-row', String(i));
                track = section.querySelector('.home-row-track');
                for (j = 0; j < track.children.length; j++) {
                    track.children[j].setAttribute('data-row', String(i));
                }
            }
            if (host.children[i] !== section) { host.insertBefore(section, host.children[i] || null); }
        }
    }

    App.renderHomeDash = function (keepFocus) {
        if (!App.$homeRows) { return; }
        var sectionRows = App.listLevel === 'categories';
        var previousRow = keepFocus && App.homeFocus && App.homeRows[App.homeFocus.rowIndex];
        var previousCard = previousRow && previousRow.items[App.homeFocus.itemIndex];
        var keepItem = keepFocus === true ? previousCard && (previousCard.item || previousCard) : keepFocus;
        App.beginResumeSnap();
        try {
            App.buildHomeRows();
            if (previousRow && previousRow.id === 'watch-later' &&
                keepItem && !App.isWatchLater(keepItem)) {
                var savedRowIndex = 0;
                while (savedRowIndex < App.homeRows.length &&
                    App.homeRows[savedRowIndex].id !== 'watch-later') { savedRowIndex++; }
                if (savedRowIndex < App.homeRows.length) {
                    App.homeFocus.rowIndex = savedRowIndex;
                    // The existing clamp picks the previous card if the last one was removed.
                } else {
                    App.homeFocus.zone = 'rail';
                    App.homeFocus.railIndex = App.homeRailIndexForType('vod');
                }
            } else if (previousRow) {
                var oldRowId = previousRow.id;
                var focusKey = keepFocus === true && App.catalogFocusKey(keepItem);
                var match = -1;
                for (var r = 0; r < App.homeRows.length; r++) {
                    var items = App.homeRows[r].items;
                    var itemIndex = 0;
                    while (itemIndex < items.length) {
                        var candidate = items[itemIndex];
                        if ((candidate.item || candidate) === keepItem ||
                            (focusKey && App.catalogFocusKey(candidate.item || candidate) === focusKey) ||
                            (previousCard && previousCard.entry && candidate.entry &&
                                candidate.entry.kind === previousCard.entry.kind &&
                                candidate.entry.id === previousCard.entry.id)) { break; }
                        itemIndex++;
                    }
                    if (itemIndex === items.length) { continue; }
                    if (match < 0 || App.homeRows[r].id === oldRowId) {
                        App.homeFocus.rowIndex = match = r;
                        App.homeFocus.itemIndex = itemIndex;
                    }
                    if (App.homeRows[r].id === oldRowId) { break; }
                }
            }
            if (!App.homeFocus || App.listLevel === 'types') {
                /* Keep zone; sync rail to Accueil when landing home. */
                App.homeFocus = App.homeFocus || {};
                if (App.homeFocus.zone !== 'rail') {
                    App.homeFocus.railIndex = App.homeRailIndexForHome();
                }
            }
            App.clampHomeFocus();
            App.showHomePane();
            if (App.$homeMain) {
                App.$homeMain.setAttribute('aria-busy', String(!sectionRows &&
                    !App.homeRows.length && !!App.catalogRequestActive));
                App.$homeMain.setAttribute('aria-label', sectionRows
                    ? App.typeLabel(App.contentType) : I18n.t('Accueil'));
            }
            App.$list.classList.toggle('is-section-rows', sectionRows);
            if (App.$sectionGuideEntry) {
                App.$sectionGuideEntry.classList.toggle('hidden', !sectionRows || App.contentType !== 'live');
            }
            App.renderRail();

            renderHomeRows(sectionRows);
            App.updateHomeFocusUi();
        } catch (err) {
            try {
                App.toast(I18n.t('Erreur sur l’accueil : {error}', { error: err && err.message ? err.message : err }), true);
            } catch (e2) {}
        }
        App.endResumeSnap();
    };

    var mountedSectionCenter = -1;

    function clearSectionWindow(nextCenter) {
        var sections = App.$homeRows.children;
        for (var i = Math.max(0, mountedSectionCenter - 1);
            mountedSectionCenter >= 0 && i < sections.length && i <= mountedSectionCenter + 1; i++) {
            if (nextCenter != null && Math.abs(i - nextCenter) <= 1) { continue; }
            var track = sections[i]._sectionTrack;
            if (!track) { continue; }
            App.releaseHomeArtwork(track);
            track.textContent = '';
            track.scrollLeft = 0;
            track._sectionIndex = 0;
            track._sectionWindow = '';
        }
        mountedSectionCenter = nextCenter == null ? -1 : nextCenter;
    }

    /* Shared bounded horizontal shelf for catalogues and search results. */
    App.mountShelfCardWindow = function (track, row, i, selected, cardForItem) {
        var n = row.items.length;
        if (!n) { return; }
        var left = track.scrollLeft;
        if (!track.firstChild) {
            var before = document.createElement('span');
            var after = document.createElement('span');
            before.className = after.className = 'home-row-spacer';
            var selectedItem = cardForItem(row.items[selected]);
            track.appendChild(before);
            track.appendChild(App.createHomeCard(selectedItem, i, selected));
            track.appendChild(after);
        }

        // Measure the rendered card so the virtual spacers follow the shared CSS size.
        var card = track.firstChild.nextSibling;
        var spacing = parseFloat(window.getComputedStyle(card).marginRight) || 0;
        var cardStep = card.getBoundingClientRect().width + spacing;
        if (!cardStep) { return; }
        var buffer = Math.ceil(track.clientWidth / cardStep) + 2;
        var start = Math.max(0, selected - buffer);
        var end = Math.min(n, selected + buffer + 1);
        var key = start + ':' + end + ':' + cardStep;
        track._sectionIndex = selected;
        if (track._sectionWindow === key) { return; }

        track.firstChild.style.width = (start * cardStep) + 'px';
        track.lastChild.style.width = ((n - end) * cardStep) + 'px';

        /* Keep overlapping cards attached so their focus and images survive. */
        var child = track.firstChild.nextSibling;
        while (child !== track.lastChild) {
            var next = child.nextSibling;
            var index = Number(child.getAttribute('data-item'));
            if (index < start || index >= end) {
                unloadImage(child);
                track.removeChild(child);
            }
            child = next;
        }
        var cursor = track.firstChild.nextSibling;
        for (var j = start; j < end; j++) {
            if (cursor.getAttribute('data-item') === String(j)) {
                cursor = cursor.nextSibling;
                continue;
            }
            var item = cardForItem(row.items[j]);
            track.insertBefore(App.createHomeCard(item, i, j), cursor);
        }
        track.scrollLeft = left;
        track._sectionWindow = key;
    };

    App.mountSectionRowWindows = function () {
        if (App.listLevel !== 'categories' || !App.$homeRows) { return; }
        var focus = App.homeFocus || {};
        var active = focus.rowIndex || 0;
        var sections = App.$homeRows.children;
        clearSectionWindow(active);
        for (var i = Math.max(0, active - 1); i < sections.length && i <= active + 1; i++) {
            var track = sections[i]._sectionTrack;
            var row = App.homeRows[i];
            if (!track || !row) { continue; }

            var selected = i === active ? (focus.itemIndex || 0) : (track._sectionIndex || 0);
            var category = row.id.indexOf('category:') === 0 || row.id === 'other';
            App.mountShelfCardWindow(track, row, i, selected, category
                ? App.sectionCardForItem : function (item) { return item; });
        }
    };

    App.snapHomeRowToTop = function (section, rowIndex) {
        if (!section || !App.$homeRows) { return; }
        var target = 0;
        if (section.getBoundingClientRect && App.$homeRows.getBoundingClientRect) {
            target = Math.max(0, section.getBoundingClientRect().top -
                App.$homeRows.getBoundingClientRect().top + App.$homeRows.scrollTop);
        } else { target = Math.max(0, section.offsetTop || 0); }
        if (Math.abs(App.$homeRows.scrollTop - target) > 2) {
            App.$homeRows.scrollTop = target;
        }
    };

    App.scrollHomeTrackToCard = function (track, card, itemIndex, isLive) {
        if (!track) { return; }
        if (!itemIndex) {
            track.scrollLeft = 0;
            return;
        }
        var cardW = isLive ? (App.HOME_CARD_LIVE_W || 148) : (App.HOME_CARD_W || 168);
        var gap = App.HOME_CARD_GAP || 16;
        var pad = parseFloat(window.getComputedStyle(document.documentElement).fontSize) * 2.25;
        var viewW = track.clientWidth || 1200;
        var cardLeft = card && isFinite(card.offsetLeft) ? card.offsetLeft : itemIndex * (cardW + gap);
        var cardRight = cardLeft + (card && card.offsetWidth || cardW);
        var sl = track.scrollLeft;
        if (cardLeft < sl + pad) {
            track.scrollLeft = Math.max(0, cardLeft - pad);
        } else if (cardRight > sl + viewW - pad) {
            track.scrollLeft = Math.max(0, cardRight - viewW + pad);
        }
    };

    App.focusShelfCard = function (host, card) {
        if (document.activeElement === card) { return; }
        var track = card.parentNode;
        var left = track.scrollLeft;
        var top = host.scrollTop;
        try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
        // Older TV browsers may accept the option without honoring it.
        track.scrollLeft = left;
        host.scrollTop = top;
    };

    App.ensureShelfCardVisible = function (host, section, track, card) {
        var rootFontSize = parseFloat(window.getComputedStyle(document.documentElement).fontSize);
        var inset = rootFontSize * 0.75;
        var rowInset = rootFontSize * 0.25;
        var box = card.getBoundingClientRect();
        var viewport = track.getBoundingClientRect();
        if (box.left < viewport.left + inset) {
            track.scrollLeft += box.left - viewport.left - inset;
        } else if (box.right > viewport.right - inset) {
            track.scrollLeft += box.right - viewport.right + inset;
        }

        var pane = host.getBoundingClientRect();
        var rowBox = section.getBoundingClientRect();
        if (rowBox.top < pane.top + rowInset) {
            host.scrollTop += rowBox.top - pane.top - rowInset;
        } else if (box.bottom > pane.bottom - inset) {
            host.scrollTop += Math.min(
                rowBox.top - pane.top - rowInset, box.bottom - pane.bottom + inset
            );
        }
    };

    App.ensureHomeFocusVisible = function () {
        var f = App.homeFocus || {};
        if (f.zone !== 'content' || !App.$homeRows) { return; }
        var section = App.$homeRows.querySelector(
            '.home-row[data-row="' + f.rowIndex + '"]'
        );
        if (!section) { return; }
        var track = section.querySelector('.home-row-track');
        var card = section.querySelector(
            '.home-card[data-item="' + f.itemIndex + '"]'
        );
        var row = App.homeRows && App.homeRows[f.rowIndex];
        var item = row && row.items && row.items[f.itemIndex];
        var isLive = !!(item && item.kind === 'live');

        if (App.listLevel === 'categories' && card) {
            App.ensureShelfCardVisible(App.$homeRows, section, track, card);
            return;
        }

        if (App._homeScrollRow !== f.rowIndex) {
            App._homeScrollRow = f.rowIndex;
            App.snapHomeRowToTop(section, f.rowIndex);
        }

        App.scrollHomeTrackToCard(track, card, f.itemIndex, isLive);
    };

    App.updateHomeContentFocusUi = function () {
        if (App.listLevel === 'categories') { App.mountSectionRowWindows(); }
        var f = App.homeFocus || {};
        var prevCard = App._homeFocusedCard;
        var prevRow = App._homeActiveRow;
        var nextCard = null;
        var nextRow = null;

        if (f.zone === 'content' && !App.sectionGuideEntryFocused && App.$homeRows) {
            nextRow = App.$homeRows.querySelector(
                '.home-row[data-row="' + f.rowIndex + '"]'
            );
            if (nextRow) {
                nextCard = nextRow.querySelector(
                    '.home-card[data-item="' + f.itemIndex + '"]'
                );
            }
        }

        if (prevCard && prevCard !== nextCard) {
            prevCard.classList.remove('focused');
        }
        if (prevRow && prevRow !== nextRow) {
            prevRow.classList.remove('is-active');
        }
        if (nextCard) {
            nextCard.classList.add('focused');
            if (document.activeElement !== nextCard) {
                if (App.listLevel === 'categories') {
                    App.focusShelfCard(App.$homeRows, nextCard);
                } else {
                    try { nextCard.focus(); } catch (e) {}
                }
            }
        }
        if (nextRow) { nextRow.classList.add('is-active'); }

        App._homeFocusedCard = nextCard;
        App._homeActiveRow = nextRow;
        App.ensureHomeFocusVisible();
        App.loadVisibleHomeImages();
    };

    App.updateHomeFocusUi = function () {
        App.clampHomeFocus();
        App.updateRailFocusUi();
        App.updateHomeContentFocusUi();
    };

    App.focusSectionGuideEntry = function () {
        if (!App.$sectionGuideEntry) { return; }
        App.sectionGuideEntryFocused = true;
        App.updateHomeContentFocusUi();
        App.$sectionGuideEntry.classList.add('focused');
        App.$sectionGuideEntry.focus();
    };

    App.moveShellRailFocus = function (delta) {
        var index = App.homeFocus ? App.homeFocus.railIndex : App.currentShellRailIndex();
        var rail = App.HOME_RAIL || [];
        var next = index + delta;
        while (next >= 0 && next < rail.length && !App.shellRailAvailable(next)) { next += delta; }
        if (next >= 0 && next < rail.length) { App.focusShellRail(next, true); }
    };

    App.moveHomeFocus = function (dRow, dCol) {
        var f = App.homeFocus || { zone: 'rail', railIndex: 0, rowIndex: 0, itemIndex: 0 };
        var rows = App.homeRows || [];

        if (f.zone === 'rail') {
            if (dCol) { App.moveShellRailFocus(dCol); }
            else if (dRow > 0) { App.focusShellContent(); }
            return;
        }

        /* content (accueil rangées) */
        if (dRow < 0 && f.rowIndex === 0) {
            if (App.listLevel === 'categories' && App.contentType === 'live' &&
                App.$sectionGuideEntry && !App.$sectionGuideEntry.classList.contains('hidden')) {
                App.focusSectionGuideEntry();
            } else {
                App.focusShellRail(App.currentShellRailIndex());
            }
            return;
        }
        if (dCol) {
            var n = rows[f.rowIndex] ? rows[f.rowIndex].items.length : 0;
            if (!n) { return; }
            var nextItem = f.itemIndex + dCol;
            if (nextItem < 0 || nextItem >= n) { return; }
            f.itemIndex = nextItem;
            App.homeFocus = f;
            if (typeof App.scheduleUi === 'function') {
                App.scheduleUi(function () { App.updateHomeFocusUi(); });
            } else {
                App.updateHomeFocusUi();
            }
            return;
        }
        if (dRow) {
            var nextRow = f.rowIndex + dRow;
            if (nextRow < 0 || nextRow >= rows.length) { return; }
            var prevItem = f.itemIndex;
            f.rowIndex = nextRow;
            var nn = rows[f.rowIndex].items.length;
            f.itemIndex = Math.max(0, Math.min(nn - 1, prevItem));
            App.homeFocus = f;
            if (typeof App.scheduleUi === 'function') {
                App.scheduleUi(function () { App.updateHomeFocusUi(); });
            } else {
                App.updateHomeFocusUi();
            }
        }
    };

    App.activateHomeRail = function (keepRailFocus) {
        var rail = (App.HOME_RAIL || [])[App.homeFocus.railIndex];
        if (!rail) { return; }
        if (!App.shellRailAvailable(App.homeFocus.railIndex)) { return; }

        if (shellGuideOpen()) {
            if (rail.type === 'live') {
                App.focusShellContent();
                return;
            }
            App.closeFeature();
        }

        if (rail.action === 'profile') {
            App.showProfilePicker({ boot: false });
            return;
        }

        if (App.uiState === 'settings' && rail.action === 'settings') {
            App.focusShellContent();
            return;
        }
        if (App.uiState === 'search' && rail.action === 'search') {
            App.focusShellContent();
            return;
        }

        /* Settings hide the content pane, so even the previous section must be reopened. */
        var wasSettings = App.uiState === 'settings';
        if (wasSettings) {
            if (typeof App.dismissSettingsShell === 'function') {
                App.dismissSettingsShell();
            }
            App.uiState = 'browse';
            App.setExclusiveOverlays({ list: true, dim: true });
        }
        if (App.uiState === 'search' && rail.action !== 'search') {
            if (typeof App.dismissSearchShell === 'function') {
                App.dismissSearchShell();
            }
            App.uiState = 'browse';
            App.setExclusiveOverlays({ list: true, dim: true });
        }

        if (rail.action === 'home') {
            App.auxReturnMenu = null;
            if (!wasSettings && App.listLevel === 'types' && App.uiState === 'browse') {
                App.focusShellContent();
                return;
            }
            App.openTypes({
                homeZone: keepRailFocus ? 'rail' : 'content',
                homeRailIndex: App.homeRailIndexForHome(),
                homeRowIndex: 0,
                homeItemIndex: 0
            });
            App.rememberMenu();
            return;
        }
        if (rail.action === 'settings') {
            App.showSettings();
            return;
        }
        if (rail.action === 'search') {
            App.showSearch();
            return;
        }
        if (rail.action === 'type') {
            App.auxReturnMenu = null;
            if (!wasSettings && App.contentType === rail.type && App.listLevel !== 'types' &&
                App.listLevel !== 'search' &&
                (App.listLevel === 'categories' || App.listLevel === 'content' ||
                    App.listLevel === 'favorites' || App.listLevel === 'continue')) {
                App.focusShellContent();
                return;
            }
            App.enterType(rail.type, keepRailFocus ? 'rail' : 'content');
        }
    };

    App.activateHomeCard = function () {
        var f = App.homeFocus;
        var row = App.homeRows[f.rowIndex];
        if (!row || !row.items || !row.items[f.itemIndex]) { return; }
        var card = row.items[f.itemIndex];
        if (App.listLevel === 'categories' &&
            (row.id.indexOf('category:') === 0 || row.id === 'other')) {
            card = App.sectionCardForItem(card);
        }

        if (card.kind === 'continue') {
            var resumeItem = App.itemFromResumeEntry(card.entry);
            if (!resumeItem || !resumeItem.url) {
                App.showItemActions(resumeItem, { entry: card.entry });
            } else {
                App.playItem(resumeItem, resumeItem.kind, { skipResumePrompt: true,
                    startAt: App.shouldOfferResume(card.entry) ? card.entry.pos : 0 });
            }
            return;
        }
        if (card.kind === 'live') {
            var live = card.item;
            if (!live || !live.url) {
                App.toast(I18n.t('Flux indisponible'));
                return;
            }
            App.playItem(live, 'live', { liveFavorites: row.id === 'favorites' || row.id === 'my-list' });
            return;
        }
        if (card.kind === 'vod') {
            var vod = card.item;
            if (!vod || !vod.url) {
                App.toast(I18n.t('Flux indisponible'));
                return;
            }
            App.showDetails(vod);
            return;
        }
        if (card.kind === 'series') {
            var seriesItem = card.item;
            if (App.showDetails && seriesItem) { App.showDetails(seriesItem); return; }
            if (!seriesItem) {
                App.toast(I18n.t('Série introuvable'));
                return;
            }
            App.setContentType('series');
            App.openedFromFavorites = false;
            App.seriesBackFocus = null; /* opened from home card: no content row to restore */
            App.activeSeries = seriesItem;
            App.toast(I18n.t('Chargement de {name}…', { name: seriesItem.name }));
            App.seriesLoading = true;
            Xtream.getSeriesInfo(
                App.xtreamCreds.base, App.xtreamCreds.username, App.xtreamCreds.password,
                seriesItem.seriesId,
                function (seasons) {
                    App.seriesLoading = false;
                    App.openSeasons(seasons);
                    App.rememberMenu();
                },
                function (err) {
                    App.seriesLoading = false;
                    App.toast(err);
                }
            );
        }
    };

    App.onHomeEnter = function () {
        if (App.seriesLoading) { return; }
        if (App.homeFocus.zone === 'rail') {
            App.activateHomeRail();
        } else {
            App.activateHomeCard();
        }
    };

    App.onShellRailKeys = function (e) {
        switch (e.keyCode) {
            case 9: /* Tab enters the current pane; Shift+Tab may leave the shell. */
                if (!e.shiftKey) {
                    App.focusShellContent();
                    e.preventDefault();
                }
                break;
            case App.KEY.LEFT:
                App.moveShellRailFocus(-1);
                e.preventDefault();
                break;
            case App.KEY.RIGHT:
                App.moveShellRailFocus(1);
                e.preventDefault();
                break;
            case App.KEY.DOWN:
                App.focusShellContent();
                e.preventDefault();
                break;
            case App.KEY.UP:
                e.preventDefault();
                break;
            case App.KEY.ENTER:
                App.activateHomeRail();
                e.preventDefault();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                if (shellGuideOpen()) {
                    App.closeFeature();
                } else if (App.uiState === 'settings') {
                    App.settingsGoBack();
                } else if (App.uiState === 'search') {
                    App.hideSearch();
                } else if (App.listLevel === 'types') {
                    if (typeof App.showProfilePicker === 'function') {
                        App.showProfilePicker({ boot: false });
                    } else {
                        App.showExit();
                    }
                } else {
                    App.onListBack();
                }
                e.preventDefault();
                break;
            default:
                break;
        }
    };

    App.onHomeKeys = function (e) {
        if (App.homeFocus && App.homeFocus.zone === 'rail') {
            App.onShellRailKeys(e);
            return;
        }
        if (e.keyCode === 9 && e.shiftKey) {
            App.focusShellRail(App.currentShellRailIndex());
            e.preventDefault();
            return;
        }
        if (App.sectionGuideEntryFocused) {
            if (e.keyCode === App.KEY.UP || e.keyCode === App.KEY.RETURN || e.keyCode === App.KEY.ESC) {
                App.focusShellRail(App.currentShellRailIndex());
            } else if (e.keyCode === App.KEY.DOWN || e.keyCode === App.KEY.LEFT || e.keyCode === App.KEY.RIGHT) {
                App.sectionGuideEntryFocused = false;
                App.$sectionGuideEntry.classList.remove('focused');
                App.updateHomeFocusUi();
                if (e.keyCode !== App.KEY.DOWN) {
                    App.moveHomeFocus(0, e.keyCode === App.KEY.LEFT ? -1 : 1);
                }
            } else if (e.keyCode === App.KEY.ENTER) {
                App.sectionGuideEntryFocused = false;
                App.showLiveGuide();
            }
            e.preventDefault();
            return;
        }
        switch (e.keyCode) {
            case App.KEY.UP:
                App.moveHomeFocus(-1, 0);
                e.preventDefault();
                break;
            case App.KEY.DOWN:
                App.moveHomeFocus(1, 0);
                e.preventDefault();
                break;
            case App.KEY.LEFT:
                App.moveHomeFocus(0, -1);
                e.preventDefault();
                break;
            case App.KEY.RIGHT:
                App.moveHomeFocus(0, 1);
                e.preventDefault();
                break;
            case App.KEY.ENTER:
                App.onHomeEnter();
                e.preventDefault();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                if (App.listLevel === 'categories') {
                    App.onListBack();
                } else if (typeof App.showProfilePicker === 'function') {
                    App.showProfilePicker({ boot: false });
                } else {
                    App.showExit();
                }
                e.preventDefault();
                break;
            case App.KEY.CH_UP:
            case App.KEY.PAGE_UP:
                App.moveHomeFocus(-1, 0);
                e.preventDefault();
                break;
            case App.KEY.CH_DOWN:
            case App.KEY.PAGE_DOWN:
                App.moveHomeFocus(1, 0);
                e.preventDefault();
                break;
        }
    };

    App.bindHomeRailClicks = function () {
        var host = App.$homeRailNav || App.$homeRail;
        if (!host || host.getAttribute('data-bound') === '1') { return; }
        host.setAttribute('data-bound', '1');
        if (App.$sectionGuideEntry) {
            App.$sectionGuideEntry.addEventListener('focus', function () {
                if (App.listLevel === 'categories' && App.contentType === 'live') {
                    App.sectionGuideEntryFocused = true;
                    App.$sectionGuideEntry.classList.add('focused');
                }
            });
            App.$sectionGuideEntry.addEventListener('blur', function () {
                App.sectionGuideEntryFocused = false;
                App.$sectionGuideEntry.classList.remove('focused');
            });
            App.$sectionGuideEntry.addEventListener('click', function () {
                if (App.listLevel === 'categories' && App.contentType === 'live') {
                    App.showLiveGuide();
                }
            });
        }
        host.addEventListener('focusin', function (e) {
            var target = e.target;
            if (!target || !target.classList ||
                !target.classList.contains('home-rail-btn')) { return; }
            var idx = parseInt(target.getAttribute('data-rail'), 10);
            if (isNaN(idx) || !App.shellRailAvailable(idx)) { return; }
            if (App.homeFocus && App.homeFocus.zone === 'rail' &&
                App.homeFocus.railIndex === idx) { return; }
            if (App.uiState !== 'browse' && App.uiState !== 'search' &&
                App.uiState !== 'settings' && !shellGuideOpen()) { return; }
            App.focusShellRail(idx, true);
        });
        host.addEventListener('click', function (e) {
            var shellState = App.uiState === 'browse' || App.uiState === 'search' ||
                App.uiState === 'settings' || shellGuideOpen();
            if (!shellState || (!App.usesBrowseShell() && !App.isHomeDash())) { return; }
            var t = e.target;
            while (t && t !== host &&
                (!t.classList || !t.classList.contains('home-rail-btn'))) {
                t = t.parentNode;
            }
            if (!t || t === host) { return; }
            var idx = parseInt(t.getAttribute('data-rail'), 10);
            if (isNaN(idx)) { return; }
            App.homeFocus = {
                zone: 'rail',
                railIndex: idx,
                rowIndex: App.homeFocus.rowIndex || 0,
                itemIndex: App.homeFocus.itemIndex || 0
            };
            App.updateRailFocusUi();
            App.activateHomeRail();
        });
        if (App.$homeRows) {
            App.$homeRows.addEventListener('click', function (e) {
                if (App.uiState !== 'browse' || !App.isHomeDash()) { return; }
                var t = e.target;
                while (t && t !== App.$homeRows &&
                    (!t.classList || !t.classList.contains('home-card'))) {
                    t = t.parentNode;
                }
                if (!t || t === App.$homeRows) { return; }
                var ri = parseInt(t.getAttribute('data-row'), 10);
                var ii = parseInt(t.getAttribute('data-item'), 10);
                if (isNaN(ri) || isNaN(ii)) { return; }
                App.homeFocus = {
                    zone: 'content',
                    railIndex: App.homeRailIndexForHome(),
                    rowIndex: ri,
                    itemIndex: ii
                };
                App.updateHomeFocusUi();
                App.onHomeEnter();
            });
        }
    };
})(App);
