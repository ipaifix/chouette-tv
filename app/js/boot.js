/* Boot + load playlist/EPG ; refresh catalogue manuel (logo Accueil / Settings) */
var App = App || {};
(function (App) {
    'use strict';

    /* Invalide les callbacks réseau périmés (Save rapide, double boot, etc.). */
    App.catalogLoadGen = 0;
    var REFRESH_PERIODS = { startup: 0, '24h': 86400000, '7d': 604800000, '30d': 2592000000 };
    App.catalogRefreshInterval = function () {
        var value = Storage.get(Storage.KEYS.catalogRefreshInterval);
        return Object.prototype.hasOwnProperty.call(REFRESH_PERIODS, value) ? value : '24h';
    };
    App.catalogRefreshDue = function (savedAt, boot, now) {
        var period = REFRESH_PERIODS[App.catalogRefreshInterval()];
        if (period === 0) { return !!boot; }
        now = now == null ? Date.now() : now;
        return !Number(savedAt) || now < Number(savedAt) || now - Number(savedAt) >= period;
    };
    App.maybeRefreshCatalog = function (boot) {
        if (App.backgroundSuspended || App.catalogRequestActive || !App.catalogAvailable ||
            App.networkOnline === false || !App.catalogRefreshDue(App.catalogSavedAt, boot)) { return; }
        if (!boot && App.catalogLastAttempt && Date.now() - App.catalogLastAttempt < 15 * 60000) { return; }
        App.refreshCatalogFromServer({ soft: true });
    };

    App.showCatalogLoading = function () {
        App.uiState = 'loading';
        App.setExclusiveOverlays({ loading: true });
    };

    App.startNetworkMonitor = function () {
        if (App.networkMonitorStarted) { return; }
        App.networkMonitorStarted = true;
        var network = null, listener = null;
        function update(online) {
            var previous = App.networkOnline;
            App.networkOnline = online;
            var banner = document.getElementById('network-status');
            if (banner) { banner.classList.toggle('hidden', online); }
            if (online && previous === false) { App.toast(I18n.t('Connexion réseau rétablie')); }
        }
        function check() {
            try { if (network) { update(network.isConnectedToGateway()); return; } } catch (e) {}
            if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') { update(navigator.onLine); }
        }
        window.addEventListener('offline', function () { update(false); });
        window.addEventListener('online', check);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) { check(); } });
        try {
            if (typeof webapis !== 'undefined' && webapis.network) {
                network = webapis.network;
                listener = network.addNetworkStateChangeListener(function (state) {
                    var states = network.NetworkState || {};
                    if (state === states.INTERNET_DISCONNECTED || state === states.GATEWAY_DISCONNECTED) { update(false); }
                    else if (state === states.INTERNET_CONNECTED || state === states.GATEWAY_CONNECTED) { update(true); }
                    else { check(); }
                });
            }
        } catch (eNetwork) {}
        window.addEventListener('unload', function () {
            try { if (network && listener !== null) { network.removeNetworkStateChangeListener(listener); } } catch (e) {}
        });
        check();
    };

    

    App.loadEpg = function () {
        if (App.backgroundSuspended || App.catalogRequestActive) { return; }
        var url = Storage.get(Storage.KEYS.epgUrl) || App.headerEpgUrl;
        if (!url) { return; }
        var ids = [];
        var liveItems = App.catalogItems('live');
        for (var i = 0; i < liveItems.length; i++) {
            if (liveItems[i] && liveItems[i].id) { ids.push(liveItems[i].id); }
        }
        EPG.load(url, ids, function (count) {
            if (App.refreshLiveProgrammes) { App.refreshLiveProgrammes(); }
            if (App.refreshVisibleGuide) { App.refreshVisibleGuide(); }
            App.toast(I18n.t('Guide TV chargé ({n} chaînes)', { n: count }));
            /* Avoid full menu rebuild — refresh only visible EPG surfaces. */
            if (App.$infoBar && !App.$infoBar.classList.contains('hidden') &&
                typeof App.renderInfoBar === 'function') {
                App.renderInfoBar();
            }
            if (App.uiState === 'epg' && typeof App.renderEpgPanel === 'function') {
                App.renderEpgPanel();
            }
            if (typeof App.focusedLiveChannel === 'function' &&
                typeof App.updateLivePreviewMeta === 'function') {
                var live = App.focusedLiveChannel();
                if (live) { App.updateLivePreviewMeta(live); }
            }
        }, function (err) {
            App.toast(err);
        });
    }

    App.showHomeRefreshSpinner = function () {
        if (!App.$homeRefreshOverlay) { return; }
        App.$homeRefreshOverlay.classList.remove('hidden');
        App.$homeRefreshOverlay.setAttribute('aria-hidden', 'false');
    }

    App.hideHomeRefreshSpinner = function () {
        if (!App.$homeRefreshOverlay) { return; }
        App.$homeRefreshOverlay.classList.add('hidden');
        App.$homeRefreshOverlay.setAttribute('aria-hidden', 'true');
    }

    App.clearCatalogRefreshingUi = function () {
        App.catalogRefreshing = false;
        App.hideHomeRefreshSpinner();
    }

    App.onCatalogRefreshDone = function (fingerprint, catalog, opts) {
        opts = opts || {};
        var partial = catalog && catalog.partialTypes || [];
        if (opts.soft && (App.fullCatalog || App.hasCatalogContent()) && partial.length) {
            catalog = App.mergePartialCatalog(catalog, App.fullCatalog || App.catalog);
        }
        App.catalogAvailable = true;
        App.catalogSavedAt = partial.length ? (opts.soft ? App.catalogSavedAt || 0 : 0) : Date.now();
        if (typeof Xtream.clearSeriesInfoCache === 'function') {
            Xtream.clearSeriesInfoCache();
        }
        if (opts.soft && (App.fullCatalog || App.hasCatalogContent())) {
            App.applyCatalogSoft(catalog);
        } else {
            App.startFromCatalog(catalog);
        }
        /* Keep the original snapshot, not the filtered view. Start its write immediately
         * after displaying it, even if the viewer quickly closes the application. */
        if (fingerprint === App.catalogSourceFingerprint()) {
            App.persistCatalogCache(fingerprint, catalog, App.catalogSavedAt);
        }
        if (App.renderCatalogRefreshSettings) { App.renderCatalogRefreshSettings(); }
        App.toast(partial.length
            ? I18n.t('Catalogue partiel — rubriques indisponibles conservées')
            : I18n.t('Catalogue à jour'));
        clearTimeout(App.epgLoadTimer);
        App.epgLoadTimer = setTimeout(App.loadEpg, 1500);
        if (typeof App.scheduleFollowedSeriesRefresh === 'function') {
            App.scheduleFollowedSeriesRefresh({ notifyNew: true, rebuildHome: true });
        }
    }

    App.mergePartialCatalog = function (incoming, previous) {
        incoming = App.normalizeCatalog(incoming);
        previous = App.normalizeCatalog(previous);
        var partial = incoming.partialTypes || [];
        for (var i = 0; i < partial.length; i++) {
            var type = partial[i];
            if (type === 'live' || type === 'vod' || type === 'series') {
                incoming[type] = previous[type];
            }
        }
        return incoming;
    };

    App.onCatalogRefreshError = function (err, opts) {
        opts = opts || {};
        if (App.catalogAvailable || App.hasCatalogContent()) {
            App.toast(I18n.t('Maj catalogue échouée — dernier catalogue conservé'));
            return;
        }
        App.toast(I18n.t('{error} — vérifiez les réglages', { error: err || I18n.t('Erreur réseau') }), true);
        App.showSettings();
    }

    /**
     * Fetch always from server (Xtream live+vod+series, or M3U).
     * opts.soft — update in place if a catalogue is already on screen.
     * opts.fromHome — refresh requested via the home logo.
     */
    App.refreshCatalogFromServer = function (opts) {
        opts = opts || {};
        var soft = !!opts.soft;
        var onSettled = typeof opts.onSettled === 'function' ? opts.onSettled : null;
        var settled = false;
        if (App.cancelCatalogLoad) { App.cancelCatalogLoad(); App.cancelCatalogLoad = null; }
        var gen = ++App.catalogLoadGen;
        var fingerprint = App.catalogSourceFingerprint();
        var creds = opts.source || App.xtreamFromStorage();
        var server = creds.server;
        var user = creds.user;
        var pass = creds.pass;
        var url = opts.source ? opts.source.m3u : Storage.get(Storage.KEYS.playlistUrl);
        var displayedProgress = false;
        App.catalogRequestActive = true;
        if (!opts.source) {
            App.catalogLastAttempt = Date.now();
            App.catalogRefreshing = true;
            App.showHomeRefreshSpinner();
        }
        var loadOptions = { format: Xtream.liveFormat(), incremental: true, onProgress: function (catalog) {
            if (!stillCurrent() || soft || opts.source) { return; }
            if (displayedProgress) {
                App.applyCatalogSoft(catalog);
            } else if (!App.hasCatalogContent()) {
                displayedProgress = App.startFromCatalog(catalog) !== false;
            }
        } };

        function stillCurrent() {
            return gen === App.catalogLoadGen;
        }

        function finishRefreshUi() {
            if (settled) { return; }
            settled = true;
            if (stillCurrent()) {
                App.catalogRequestActive = false; App.cancelCatalogLoad = null;
                App.clearCatalogRefreshingUi();
            }
            if (onSettled) { onSettled(); }
        }

        function trackCancellation(cancel) {
            if (settled) { return; }
            App.cancelCatalogLoad = function () {
                if (typeof cancel === 'function') { cancel(); }
                finishRefreshUi();
            };
        }

        function loaded(catalog) {
            if (!stillCurrent()) { finishRefreshUi(); return; }
            finishRefreshUi();
            if (opts.onLoaded) { opts.onLoaded(catalog); }
            else { App.onCatalogRefreshDone(fingerprint, catalog, { soft: soft || displayedProgress }); }
        }

        function failed(err) {
            if (!stillCurrent()) { finishRefreshUi(); return; }
            finishRefreshUi();
            if (opts.onFailure) { opts.onFailure(err); }
            else { App.onCatalogRefreshError(err, { soft: soft }); }
        }

        var hasAccount = server && user && pass;

        if (hasAccount) {
            trackCancellation(Xtream.load(server, user, pass, loadOptions, loaded, failed));
            return;
        }

        var parsed = Xtream.parseM3uCredentials(url);
        if (parsed) {
            Storage.set(Storage.KEYS.xtreamServer, parsed.base);
            Storage.set(Storage.KEYS.xtreamUser, parsed.username);
            Storage.set(Storage.KEYS.xtreamPass, parsed.password);
            Storage.flush();
            fingerprint = App.catalogSourceFingerprint();
            trackCancellation(Xtream.load(parsed.base, parsed.username, parsed.password, loadOptions, loaded, failed));
            return;
        }

        if (!url) {
            finishRefreshUi();
            if (!App.hasCatalogContent()) {
                App.toast(I18n.t('Bienvenue — configurez Xtream ou une URL M3U'));
                if (typeof App.showSetupWizard === 'function') { App.showSetupWizard(); }
                else { App.showSettings(); }
            }
            return;
        }

        trackCancellation(Playlist.load(url, function (list, epgUrl, cats) {
            if (!stillCurrent()) { finishRefreshUi(); return; }
            var liveItems = [];
            for (var i = 0; i < list.length; i++) {
                var ch = list[i] || {};
                liveItems.push({
                    kind: 'live',
                    id: ch.id || '',
                    name: ch.name || I18n.t('Chaîne'),
                    url: ch.url || '',
                    categoryId: ch.categoryId || '',
                    logo: ch.logo || '',
                    language: ch.language || '',
                    country: ch.country || '',
                    userAgent: ch.userAgent || '',
                    referrer: ch.referrer || ''
                });
            }
            var catalog = App.normalizeCatalog({
                live: { categories: cats || [], items: liveItems },
                vod: App.emptyBucket(),
                series: App.emptyBucket(),
                epgUrl: epgUrl || ''
            });
            loaded(catalog);
        }, failed));
    }

    /* Actualisation manuelle du catalogue (anti double-trigger). */
    App.refreshCatalogFromHome = function () {
        if (App.catalogRequestActive || App.catalogRefreshing) { return; }
        if (!App.catalogSourceFingerprint()) {
            App.toast(I18n.t('Bienvenue — configurez Xtream ou une URL M3U'));
            if (typeof App.showSetupWizard === 'function') { App.showSetupWizard(); }
            else { App.showSettings(); }
            return;
        }
        App.catalogRefreshing = true;
        App.showHomeRefreshSpinner();
        App.refreshCatalogFromServer({
            soft: !!App.catalogAvailable || App.hasCatalogContent(),
            fromHome: true
        });
    }

    App.setHomeBrandFocused = function (on) {
        App.homeBrandFocused = !!on;
        if (App.$listBrand) {
            if (App.homeBrandFocused) {
                App.$listBrand.classList.add('is-focused');
            } else {
                App.$listBrand.classList.remove('is-focused');
            }
        }
        if (typeof App.updateListClasses === 'function') {
            App.updateListClasses();
        }
    }

    App.bindHomeBrandActions = function () {
        if (typeof App.bindHomeRailClicks === 'function') {
            App.bindHomeRailClicks();
        }
        if (!App.$listBrand || App.$listBrand.getAttribute('data-bound') === '1') { return; }
        App.$listBrand.setAttribute('data-bound', '1');
        App.$listBrand.addEventListener('click', function (e) {
            if (App.uiState !== 'browse' || App.listLevel !== 'types') { return; }
            if (e && e.preventDefault) { e.preventDefault(); }
            App.refreshCatalogFromHome();
        });
    }

    /*
     * Entry point unique (boot + Settings Save).
     * Settings Save: refresh réseau systématique.
     * opts.fromBoot — cache first, then refresh in the background if due.
     */
    App.loadPlaylist = function (opts) {
        opts = opts || {};
        var gen = ++App.catalogLoadGen;
        var fromBoot = !!opts.fromBoot;
        var fingerprint = App.catalogSourceFingerprint();

        if (!fingerprint) {
            if (typeof App.showSetupWizard === 'function') { App.showSetupWizard(); }
            else {
                App.toast(I18n.t('Bienvenue — configurez Xtream ou une URL M3U'));
                App.showSettings();
            }
            return;
        }

        if (!fromBoot) {
            App.refreshCatalogFromServer({ soft: false });
            return;
        }

        Storage.loadCatalogCache(function (cached) {
            function applyCached() {
                if (gen !== App.catalogLoadGen ||
                    fingerprint !== App.catalogSourceFingerprint()) { return; }
                var restored = cached && cached.fingerprint === fingerprint &&
                    (App.restoreCatalogUrls ? App.restoreCatalogUrls(cached.catalog) : cached.catalog);
                var cacheOk = App.isUsableCachedCatalog(restored);

                if (cacheOk) {
                    try {
                        if (App.startFromCatalog(restored) !== false) {
                            App.catalogAvailable = true;
                            App.catalogSavedAt = Number(cached.savedAt) || 0;
                            /* A sanitized v2/Android cache is already usable. Do not rewrite
                             * it at each launch or reset the age of an old snapshot. */
                            setTimeout(function () {
                                if (gen === App.catalogLoadGen && fingerprint === App.catalogSourceFingerprint()) {
                                    App.maybeRefreshCatalog(true);
                                }
                            }, 0);
                            return;
                        }
                    } catch (eCache) {}
                }
                App.refreshCatalogFromServer({ soft: false });
            }
            /* Yield one frame so shell/splash can paint before heavy catalog work. */
            setTimeout(applyCached, 0);
        });
    }

    App.isUsableCachedCatalog = function (catalog) {
        if (!catalog || typeof catalog !== 'object') { return false; }
        var types = ['live', 'vod', 'series'];
        var count = 0;
        for (var i = 0; i < types.length; i++) {
            var bucket = catalog[types[i]];
            if (!bucket) { continue; }
            if (!Array.isArray(bucket.items) || !Array.isArray(bucket.categories)) { return false; }
            for (var j = 0; j < bucket.items.length; j++) {
                var item = bucket.items[j];
                if (!item || typeof item !== 'object' || typeof item.name !== 'string' ||
                    (types[i] === 'series' ? !item.seriesId :
                        (typeof item.url !== 'string' || !item.url))) { return false; }
                count++;
            }
            for (var k = 0; k < bucket.categories.length; k++) {
                if (!bucket.categories[k] || typeof bucket.categories[k] !== 'object') { return false; }
            }
        }
        return count > 0;
    };

    App.boot = function () {
        if (typeof I18n !== 'undefined') { I18n.applyDom(document); }
        try {
            App.applyDisplaySettings();
            App.showCatalogLoading();
            Player.init(App.onPlayerStatus);
            Player.setTimeUpdate(App.onPlayerTimeUpdate);
            Player.setSubtitleHandler(App.setSubtitleText);
            App.registerTvKeys();
            App.startNetworkMonitor();
            App.bindHomeBrandActions();
            if (typeof App.bindBrowseListClicks === 'function') {
                App.bindBrowseListClicks();
            }
            if (typeof App.bindSearchShellEvents === 'function') {
                App.bindSearchShellEvents();
            }
            window.addEventListener('resize', function () {
                if (App.livePreviewActive) { App.applyLivePreviewDisplayRect(); }
                if (App.uiState === 'browse' && App.isHomeDash()) {
                    App.updateHomeFocusUi();
                    App.loadVisibleHomeImages();
                } else if (App.uiState === 'browse' && App.isCategoryPosterGrid()) {
                    App.renderPosterWindow(false);
                }
            });
            document.addEventListener('keydown', App.onKeyDown);
            window.addEventListener('blur', App.resetBrowseHold);
            document.addEventListener('keyup', function (e) {
                App.onBrowseHoldKeyUp(e);
                if (e.keyCode === App.KEY.LEFT || e.keyCode === App.KEY.RIGHT ||
                    e.keyCode === App.KEY.MEDIA_REWIND || e.keyCode === App.KEY.MEDIA_FF) {
                    if (typeof App.resetScrubHold === 'function') {
                        App.resetScrubHold();
                    }
                }
            });
            document.addEventListener('visibilitychange', function () {
                if (App.dataResetStarted) { return; }
                if (document.hidden) {
                    if (App.hideNextEpisodePrompt) { App.hideNextEpisodePrompt(true); }
                    App.persistResumePosition(true);
                    App.setBackgroundSuspended(true);
                    Storage.flush();
                    Player.suspend();
                } else {
                    App.setBackgroundSuspended(false);
                    Player.restore();
                    if (App.startResumeSaveLoop) { App.startResumeSaveLoop(); }
                }
            });
            App.catalogRefreshTimer = setInterval(function () { App.maybeRefreshCatalog(false); }, 15 * 60000);
            App.epgRefreshTimer = setInterval(App.loadEpg, App.EPG_REFRESH_MS);
            App.liveProgrammeTimer = setInterval(App.refreshLiveProgrammes, 60000);
            Storage.hydrate(function () {
                try {
                    App.applyDisplaySettings();
                    /* Boot: cache first; network refresh only when due or missing. */
                    App.loadPlaylist({ fromBoot: true });
                } catch (err) {
                    App.toast(I18n.t('Erreur de chargement : {error}', { error: err && err.message ? err.message : err }), true);
                    App.showSettings();
                }
            });
        } catch (err) {
            try {
                App.toast(I18n.t('Démarrage impossible : {error}', { error: err && err.message ? err.message : err }), true);
            } catch (e2) {}
            try { App.showSettings(); } catch (e3) {}
        }
    }

    App.setBackgroundSuspended = function (hidden) {
        App.backgroundSuspended = hidden;
        if (hidden) {
            if (App.resetBrowseHold) { App.resetBrowseHold(); }
            if (App.stopResumeSaveLoop) { App.stopResumeSaveLoop(); }
            clearInterval(App.epgRefreshTimer); App.epgRefreshTimer = null;
            clearInterval(App.liveProgrammeTimer); App.liveProgrammeTimer = null;
            clearTimeout(App._followRefreshTimer);
            App._followGeneration = (App._followGeneration || 0) + 1;
            App._followRefreshBusy = false;
            App._followRefreshAgain = null;
            if (App._followRequestCancel) { App._followRequestCancel(); App._followRequestCancel = null; }
            if (EPG.cancel) { EPG.cancel(); }
            clearTimeout(App.epgLoadTimer);
            clearTimeout(App._searchWorkTimer);
            App._searchGeneration = (App._searchGeneration || 0) + 1;
            if (App.stopLivePreview) { App.stopLivePreview(); }
        } else {
            if (!App.epgRefreshTimer) { App.epgRefreshTimer = setInterval(App.loadEpg, App.EPG_REFRESH_MS); }
            if (!App.liveProgrammeTimer) { App.liveProgrammeTimer = setInterval(App.refreshLiveProgrammes, 60000); }
            App.refreshLiveProgrammes();
            if (App.catalogAvailable) { App.maybeRefreshCatalog(false); }
            if (App.uiState === 'search' && App.runSearchFilter) { App.runSearchFilter(true); }
            if (App.scheduleFollowedSeriesRefresh) { App.scheduleFollowedSeriesRefresh({ rebuildHome: true }); }
            if (!EPG.isLoaded || !EPG.isLoaded()) { App.loadEpg(); }
        }
    };

    window.addEventListener('load', App.boot);
})(App);
