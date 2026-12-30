/* Toast, info bar, exclusive overlays */
var App = App || {};
(function (App) {
    'use strict';

    App.toast = function (message, persistent) {
        clearTimeout(App.toastTimer);
        var surface = App.$toast;
        if (!surface) { return; }
        surface.textContent = String(message == null ? '' : message);
        surface.classList.remove('hidden');
        App.toastTimer = persistent ? null : setTimeout(function () {
            if (App.$toast === surface) { surface.classList.add('hidden'); }
        }, 3000);
    };

    /* ---------- info bar ---------- */

    App.playingItem = function () {
        if (App.playingIndex < 0 || App.playingIndex >= App.zapList.length) { return null; }
        return App.zapList[App.playingIndex];
    }

    App.fillStreamQualityEl = function (el, hintText) {
        if (!el || typeof Player.getStreamQuality !== 'function') { return; }
        var q = Player.getStreamQuality(hintText || '');
        el.textContent = '';
        if (!q.badges || !q.badges.length) {
            el.classList.add('hidden');
            el.setAttribute('aria-hidden', 'true');
            return;
        }
        for (var i = 0; i < q.badges.length; i++) {
            var badge = document.createElement('span');
            badge.className = 'sq-badge';
            var label = q.badges[i];
            var up = String(label).toUpperCase();
            if (up.indexOf('HDR') >= 0 || up.indexOf('DOLBY VISION') >= 0 || up === 'HLG') {
                badge.className += ' sq-hdr';
            } else if (up.indexOf('ATMOS') >= 0 || up.indexOf('DOLBY') >= 0 ||
                up.indexOf('DTS') === 0) {
                badge.className += ' sq-audio';
            } else if (up === 'IMAX') {
                badge.className += ' sq-imax';
            }
            badge.textContent = label;
            el.appendChild(badge);
        }
        el.classList.remove('hidden');
        el.setAttribute('aria-hidden', 'false');
    }

    App.refreshStreamQualityUi = function () {
        var ch = App.playingItem();
        var hint = ch ? ch.name : '';
        if (App.$infoQuality && App.$infoBar && !App.$infoBar.classList.contains('hidden')) {
            App.fillStreamQualityEl(App.$infoQuality, hint);
        }
        if (App.$vodQuality && App.$vodControls && !App.$vodControls.classList.contains('hidden')) {
            App.fillStreamQualityEl(App.$vodQuality, hint);
        }
    }

    App.scheduleStreamQualityRefresh = function () {
        clearTimeout(App.streamQualityTimer);
        /* Tracks often appear shortly after PLAYING (esp. adaptive). */
        App.streamQualityTimer = setTimeout(function () {
            App.refreshStreamQualityUi();
            clearTimeout(App.streamQualityTimer2);
            App.streamQualityTimer2 = setTimeout(App.refreshStreamQualityUi, 1200);
        }, 350);
    }

    App.renderInfoBar = function () {
        var ch = App.playingItem();
        if (!ch) { return; }
        App.$infoName.textContent = typeof App.displayCatalogTitle === 'function'
            ? App.displayCatalogTitle(ch.name)
            : ch.name;
        App.fillStreamQualityEl(App.$infoQuality, ch.name);

        var nn = (ch.kind === 'live' && ch.id) ? EPG.nowNext(ch.id) : null;
        if (nn && nn.now) {
            App.$epgNow.textContent = I18n.t('Maintenant') + '   ' + EPG.fmtTime(nn.now.start) + '–' +
                EPG.fmtTime(nn.now.stop) + '   ' + nn.now.title;
        } else if (ch.kind === 'live' && EPG.isLoaded()) {
            App.$epgNow.textContent = I18n.t('Aucun programme disponible pour cette chaîne');
        } else if (ch.kind === 'live') {
            App.$epgNow.textContent = I18n.t('Aucun guide TV — ajoutez une adresse EPG dans Réglages');
        } else {
            App.$epgNow.textContent = ch.kind === 'vod' ? I18n.t('Film') : (ch.kind === 'episode' ? I18n.t('Épisode') : '');
        }
        App.$epgNext.textContent = (nn && nn.next)
            ? I18n.t('À suivre  {time}   {title}', { time: EPG.fmtTime(nn.next.start), title: nn.next.title })
            : '';
        App.updateInfoFocusUi();
    }

    var infoActions = {
        guide: App.$infoActionGuide,
        aspect: App.$infoActionAspect,
        subs: App.$infoActionSubs,
        favorite: App.$infoActionFavorite
    };
    Object.keys(infoActions).forEach(function (action) {
        if (!infoActions[action]) { return; }
        infoActions[action].addEventListener('click', function () {
            App.infoFocus = action;
            App.activateInfoAction();
        });
    });

    App.updateInfoFocusUi = function () {
        Object.keys(infoActions).forEach(function (action) {
            var button = infoActions[action];
            if (button) { button.classList.toggle('focused', App.infoFocus === action); }
        });
        if (App.$infoActionFavorite) {
            var ch = App.playingItem();
            var favorite = !!(ch && ch.kind === 'live' && App.isFavoriteChannel &&
                App.isFavoriteChannel(ch));
            App.$infoActionFavorite.classList.toggle('is-on', favorite);
            App.$infoActionFavorite.setAttribute('aria-pressed', String(favorite));
        }
        if (typeof App.updateAspectActionLabels === 'function') {
            App.updateAspectActionLabels();
        }
    }

    App.showInfo = function (initialFocus) {
        if (!App.playingItem() || App.uiState === 'epg' || App.uiState === 'browse' ||
            App.uiState === 'search' || App.uiState === 'tracks') { return; }
        if (!App.$infoBar) { return; }
        if (App.$infoBar.classList.contains('hidden')) {
            App.infoFocus = initialFocus || 'guide';
        }
        App.renderInfoBar();
        App.$infoBar.classList.remove('hidden');
        var action = infoActions[App.infoFocus];
        if (action && typeof action.focus === 'function') { action.focus(); }
        clearTimeout(App.infoTimer);
        App.infoTimer = setTimeout(App.hideInfo, 5000);
    }

    App.bumpInfo = function () {
        if (!App.playingItem()) { return; }
        App.showInfo();
    }

    App.activateInfoAction = function () {
        if (App.infoFocus === 'guide') {
            App.showLiveGuide();
            return;
        }
        if (App.infoFocus === 'favorite') {
            var item = App.playingItem();
            if (item && item.kind === 'live') {
                App.toggleFavoriteChannel(item);
                App.bumpInfo();
            }
            return;
        }
        if (App.infoFocus === 'subs') {
            App.showTracksPanel();
            return;
        }
        App.cycleAspectFromOverlay();
        App.bumpInfo();
    }

    App.moveInfoFocus = function (delta) {
        var order = Object.keys(infoActions);
        var index = order.indexOf(App.infoFocus);
        if (index < 0) { index = 0; }
        App.infoFocus = order[(index + delta + order.length) % order.length];
        App.updateInfoFocusUi();
    }

    App.hideInfo = function () {
        clearTimeout(App.infoTimer);
        if (App.$infoBar) { App.$infoBar.classList.add('hidden'); }
    }

    App.setBrowseDim = function (on) {
        if (!App.$browseDim) { return; }
        if (on) { App.$browseDim.classList.remove('hidden'); }
        else { App.$browseDim.classList.add('hidden'); }
    }

    /*
     * Exclusive overlay layers — only one primary UI surface at a time.
     * keep: { list, loading, search, settings, wizard, exit, epg, tracks, resume, nextEpisode, vod, info, pause, dim }
     * Toast + subtitles stay independent (transient / stream-synced).
     */
    App.setExclusiveOverlays = function (keep) {
        keep = keep || {};
        if ((!keep.list || keep.settings) && App.releasePosterArtwork) { App.releasePosterArtwork(); }
        if (!keep.feature && App.$featurePanel) { App.$featurePanel.classList.add('hidden'); }
        if (!keep.wizard && App.$setupWizard) { App.$setupWizard.classList.add('hidden'); }
        function showEl(el, on) {
            if (!el) { return; }
            if (on) { el.classList.remove('hidden'); }
            else { el.classList.add('hidden'); }
        }
        if (!keep.info) { App.hideInfo(); }
        if (!keep.vod) { App.hideVodControls(); }
        if (!keep.pause) { App.hideVodPauseIndicator(); }
        if (!keep.resume) {
            if (App.$resumeDialog) { App.$resumeDialog.classList.add('hidden'); }
            App.resumePending = null;
        }
        if (!keep.nextEpisode) {
            if (typeof App.hideNextEpisodePrompt === 'function') {
                App.hideNextEpisodePrompt(false);
            } else {
                clearTimeout(App.nextEpisodeTimer);
                App.nextEpisodeTimer = null;
                if (App.$nextEpisodePrompt) { App.$nextEpisodePrompt.classList.add('hidden'); }
                App.nextEpisodePending = null;
                App.nextEpisodeLive = false;
            }
        }
        if (!keep.tracks && App.$tracksPanel) {
            App.$tracksPanel.classList.add('hidden');
        }
        showEl(App.$list, !!keep.list);
        showEl(App.$catalogSkeleton, !!keep.loading);
        showEl(App.$search, !!keep.search);
        showEl(App.$settings, !!keep.settings);
        showEl(App.$setupWizard, !!keep.wizard);
        showEl(App.$exit, !!keep.exit);
        showEl(App.$epgPanel, !!keep.epg);
        showEl(App.$tracksPanel, !!keep.tracks);
        showEl(App.$resumeDialog, !!keep.resume);
        showEl(App.$nextEpisodePrompt, !!keep.nextEpisode);
        if (keep.vod && App.$vodControls) { App.$vodControls.classList.remove('hidden'); }
        if (keep.info && App.$infoBar) { App.$infoBar.classList.remove('hidden'); }
        if (keep.pause && App.$vodPause) { App.$vodPause.classList.remove('hidden'); }
        App.setBrowseDim(!!keep.dim);
    }

    /* AVPlay can deliver SubRip and WebVTT markup verbatim. Convert line
     * breaks and common formatting to plain text, never to executable HTML. */
    function subtitleText(value) {
        return String(value || '')
            .replace(/\r\n?/g, '\n')
            .replace(/(?:<|&lt;)br\s*(?:\/\s*)?(?:>|&gt;)/gi, '\n')
            .replace(/<\/?(?:b|i|u|s|strong|em|font|span|ruby|rt|c(?:\.[\w.-]+)?|v)(?:\s+[^<>]*)?>/gi, '')
            .replace(/&(?:nbsp|amp|lt|gt|quot|apos|#39);/gi, function (entity) {
                return { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>',
                    '&quot;': '"', '&apos;': "'", '&#39;': "'" }[entity.toLowerCase()];
            })
            // A break tag and a literal newline often describe the same line break.
            .replace(/\n(?:[ \t\u00a0]*\n)+/g, '\n')
            .trim();
    }

    App.setSubtitleText = function (text) {
        if (!App.$subtitleOverlay) { return; }
        var hidden = App.livePreviewActive || App.uiState === 'browse' || App.uiState === 'search';
        var value = hidden ? '' : subtitleText(text);
        App.$subtitleOverlay.textContent = value;
        App.$subtitleOverlay.classList.toggle('hidden', !value.trim());
    };
})(App);
