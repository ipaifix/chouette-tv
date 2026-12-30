/* People share a provider, never a watch history. Default retains existing data. */
var App = App || {};
(function (App) {
    'use strict';
    var viewerRaw = null, viewerCache = null;
    /* 'ui' = the interface language, resolved at playback, so a preset keeps meaning
     * "my language" after the interface language changes. */
    /* Owl logo variants, inlined so preview/TV packages show them without a separate asset fetch. */
    App.VIEWER_AVATAR_DATA = {
        neutral: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+CiAgPHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIHJ4PSIxMTIiIGZpbGw9IiMxMzFmMmIiLz4KICA8cGF0aCBkPSJNMzkyIDcyYTY1IDY1IDAgMSAwIDQ4IDEwOCA1NyA1NyAwIDAgMS00OC0xMDhaIiBmaWxsPSIjZTdiNjZhIi8+CiAgPHBhdGggZD0iTTEyMiAxNzRjMzItMzAgNTctMzkgMTM0LTM5czEwMiA5IDEzNCAzOXYxMjdjMCA3OC02MCAxMzctMTM0IDEzN3MtMTM0LTU5LTEzNC0xMzdaIiBmaWxsPSIjYmU4NzU2Ii8+CiAgPHBhdGggZD0iTTEzOSAyMDNjMjktNDAgODMtNDEgMTE3LTQgMzQtMzcgODgtMzYgMTE3IDQgMjkgNDAgOCAxMDQtNDMgMTE0bC03NCA1NC03NC01NGMtNTEtMTAtNzItNzQtNDMtMTE0WiIgZmlsbD0iI2Y1ZThkNCIvPgogIDxjaXJjbGUgY3g9IjE5OSIgY3k9IjI0OCIgcj0iMjgiIGZpbGw9IiMxMzFmMmIiLz4KICA8Y2lyY2xlIGN4PSIzMTMiIGN5PSIyNDgiIHI9IjI4IiBmaWxsPSIjMTMxZjJiIi8+CiAgPGNpcmNsZSBjeD0iMjA3IiBjeT0iMjQwIiByPSI3IiBmaWxsPSIjZmZmIi8+CiAgPGNpcmNsZSBjeD0iMzIxIiBjeT0iMjQwIiByPSI3IiBmaWxsPSIjZmZmIi8+CiAgPHBhdGggZD0ibTIzOCAyOTAgMTggMzIgMTgtMzJaIiBmaWxsPSIjZTdiNjZhIi8+CiAgPHBhdGggZD0iTTIwNSAzNzlxNTEgMzIgMTAyIDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2Y1ZThkNCIgc3Ryb2tlLXdpZHRoPSIxMyIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+Cjwvc3ZnPgo=',
        masc: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+CiAgPHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIHJ4PSIxMTIiIGZpbGw9IiMxMzFmMmIiLz4KICA8cGF0aCBkPSJNMzkyIDcyYTY1IDY1IDAgMSAwIDQ4IDEwOCA1NyA1NyAwIDAgMS00OC0xMDhaIiBmaWxsPSIjZDRhMDVhIi8+CiAgPHBhdGggZD0iTTEyMiAxNzRjMzItMzAgNTctMzkgMTM0LTM5czEwMiA5IDEzNCAzOXYxMjdjMCA3OC02MCAxMzctMTM0IDEzN3MtMTM0LTU5LTEzNC0xMzdaIiBmaWxsPSIjYTY3NDQ4Ii8+CiAgPHBhdGggZD0iTTEzOSAyMDNjMjktNDAgODMtNDEgMTE3LTQgMzQtMzcgODgtMzYgMTE3IDQgMjkgNDAgOCAxMDQtNDMgMTE0bC03NCA1NC03NC01NGMtNTEtMTAtNzItNzQtNDMtMTE0WiIgZmlsbD0iI2VmZTBjOCIvPgogIDxjaXJjbGUgY3g9IjE5OSIgY3k9IjI0OCIgcj0iMjgiIGZpbGw9IiMxMzFmMmIiLz4KICA8Y2lyY2xlIGN4PSIzMTMiIGN5PSIyNDgiIHI9IjI4IiBmaWxsPSIjMTMxZjJiIi8+CiAgPGNpcmNsZSBjeD0iMjA3IiBjeT0iMjQwIiByPSI3IiBmaWxsPSIjZmZmIi8+CiAgPGNpcmNsZSBjeD0iMzIxIiBjeT0iMjQwIiByPSI3IiBmaWxsPSIjZmZmIi8+CiAgPHBhdGggZD0ibTIzOCAyOTAgMTggMzIgMTgtMzJaIiBmaWxsPSIjZDRhMDVhIi8+CiAgPHBhdGggZD0iTTIwNSAzNzlxNTEgMzIgMTAyIDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI2VmZTBjOCIgc3Ryb2tlLXdpZHRoPSIxMyIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPHBhdGggZD0iTTE4NiAzMzBoMTQwYzggMCAxMiAxMCA2IDE2bC03MCA0Mi03MC00MmMtNi02LTItMTYgNi0xNloiIGZpbGw9IiMzZDVhODAiLz4KICA8cmVjdCB4PSIyMzYiIHk9IjM0OCIgd2lkdGg9IjQwIiBoZWlnaHQ9IjI4IiByeD0iNCIgZmlsbD0iI2U3YjY2YSIvPgo8L3N2Zz4K',
        fem: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+CiAgPHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIHJ4PSIxMTIiIGZpbGw9IiMxMzFmMmIiLz4KICA8cGF0aCBkPSJNMzkyIDcyYTY1IDY1IDAgMSAwIDQ4IDEwOCA1NyA1NyAwIDAgMS00OC0xMDhaIiBmaWxsPSIjZTdiNjZhIi8+CiAgPHBhdGggZD0iTTEyMiAxNzRjMzItMzAgNTctMzkgMTM0LTM5czEwMiA5IDEzNCAzOXYxMjdjMCA3OC02MCAxMzctMTM0IDEzN3MtMTM0LTU5LTEzNC0xMzdaIiBmaWxsPSIjYzk5NTZhIi8+CiAgPHBhdGggZD0iTTEzOSAyMDNjMjktNDAgODMtNDEgMTE3LTQgMzQtMzcgODgtMzYgMTE3IDQgMjkgNDAgOCAxMDQtNDMgMTE0bC03NCA1NC03NC01NGMtNTEtMTAtNzItNzQtNDMtMTE0WiIgZmlsbD0iI2Y4ZWZlNCIvPgogIDxwYXRoIGQ9Ik0xNjggMjI4YzgtMTQgMjAtMTggMjgtOE0zMTYgMjI4Yy04LTE0LTIwLTE4LTI4LTgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzEzMWYyYiIgc3Ryb2tlLXdpZHRoPSI2IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8Y2lyY2xlIGN4PSIxOTkiIGN5PSIyNTIiIHI9IjI2IiBmaWxsPSIjMTMxZjJiIi8+CiAgPGNpcmNsZSBjeD0iMzEzIiBjeT0iMjUyIiByPSIyNiIgZmlsbD0iIzEzMWYyYiIvPgogIDxjaXJjbGUgY3g9IjIwNyIgY3k9IjI0NCIgcj0iNyIgZmlsbD0iI2ZmZiIvPgogIDxjaXJjbGUgY3g9IjMyMSIgY3k9IjI0NCIgcj0iNyIgZmlsbD0iI2ZmZiIvPgogIDxwYXRoIGQ9Im0yMzggMjkyIDE4IDI4IDE4LTI4WiIgZmlsbD0iI2U3YjY2YSIvPgogIDxwYXRoIGQ9Ik0yMDUgMzc5cTUxIDMyIDEwMiAwIiBmaWxsPSJub25lIiBzdHJva2U9IiNmOGVmZTQiIHN0cm9rZS13aWR0aD0iMTMiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDxwYXRoIGQ9Ik0xNzAgMTY1YzIwLTI4IDQ4LTM4IDg2LTM4czY2IDEwIDg2IDM4Yy0yOCA4LTU2IDEyLTg2IDEycy01OC00LTg2LTEyWiIgZmlsbD0iIzhiNWE2YiIvPgo8L3N2Zz4K',
        child: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiB2aWV3Qm94PSIwIDAgNTEyIDUxMiI+CiAgPHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIHJ4PSIxMTIiIGZpbGw9IiMxYTI4MzgiLz4KICA8cGF0aCBkPSJNMzkyIDg4YTUyIDUyIDAgMSAwIDM4IDg2IDQ2IDQ2IDAgMCAxLTM4LTg2WiIgZmlsbD0iI2YwYzU3YSIvPgogIDxwYXRoIGQ9Ik0xNDggMTk4YzI4LTM0IDU0LTQ2IDEwOC00NnM4MCAxMiAxMDggNDZ2MTEwYzAgNjgtNDggMTE4LTEwOCAxMThzLTEwOC01MC0xMDgtMTE4WiIgZmlsbD0iI2Q0YTA2YSIvPgogIDxwYXRoIGQ9Ik0xNjIgMjIyYzI0LTM2IDY4LTM4IDk0LTQgMjYtMzQgNzAtMzIgOTQgNCAyNCAzNiA2IDkyLTM2IDEwMGwtNTggNDItNTgtNDJjLTQyLTgtNjAtNjQtMzYtMTAwWiIgZmlsbD0iI2ZmZjZlOCIvPgogIDxjaXJjbGUgY3g9IjIxMCIgY3k9IjI2MiIgcj0iMzAiIGZpbGw9IiMxMzFmMmIiLz4KICA8Y2lyY2xlIGN4PSIzMDIiIGN5PSIyNjIiIHI9IjMwIiBmaWxsPSIjMTMxZjJiIi8+CiAgPGNpcmNsZSBjeD0iMjE4IiBjeT0iMjUyIiByPSI4IiBmaWxsPSIjZmZmIi8+CiAgPGNpcmNsZSBjeD0iMzEwIiBjeT0iMjUyIiByPSI4IiBmaWxsPSIjZmZmIi8+CiAgPHBhdGggZD0ibTIzOCAzMDIgMTggMjggMTgtMjhaIiBmaWxsPSIjZjBjNTdhIi8+CiAgPHBhdGggZD0iTTIxNCAzODhxNDIgMjggODQgMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmNmU4IiBzdHJva2Utd2lkdGg9IjE0IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8Y2lyY2xlIGN4PSIxNjgiIGN5PSIzMTgiIHI9IjE0IiBmaWxsPSIjZTg5YThhIi8+CiAgPGNpcmNsZSBjeD0iMzQ0IiBjeT0iMzE4IiByPSIxNCIgZmlsbD0iI2U4OWE4YSIvPgo8L3N2Zz4K'
    };
    App.VIEWER_AVATARS = [
        { id: 'neutral' },
        { id: 'masc' },
        { id: 'fem' },
        { id: 'child' }
    ];
    App.viewerAvatarSrc = function (id) {
        var code = String(id || 'neutral');
        return App.VIEWER_AVATAR_DATA[code] || App.VIEWER_AVATAR_DATA.neutral;
    };

    App.viewerAvatarLabel = function (id) {
        if (id === 'masc') { return I18n.t('Homme'); }
        if (id === 'fem') { return I18n.t('Femme'); }
        if (id === 'child') { return I18n.t('Enfant'); }
        return I18n.t('Sans genre');
    };
    App.buildViewerPresets = function () {
        App.viewerPresets = [
            { name: I18n.t('Audio interface · sans sous-titres'), audio: 'ui', subtitles: 'off' },
            { name: I18n.t('VO · sous-titres interface'), audio: 'original', subtitles: 'ui' },
            { name: I18n.t('Audio interface · sous-titres interface'), audio: 'ui', subtitles: 'ui' },
            { name: I18n.t('VO · sans sous-titres'), audio: 'original', subtitles: 'off' }
        ];
    };
    App.buildViewerPresets();
    App.resolveTrackLang = function (pref) {
        return pref === 'ui' ? I18n.contentLang() : pref;
    };
    /* Profiles saved before 'ui' existed hold a language code: it matches while it is the interface language. */
    App.viewerMatchesPreset = function (viewer, preset) {
        return App.resolveTrackLang(viewer.audio) === App.resolveTrackLang(preset.audio) &&
            App.resolveTrackLang(viewer.subtitles) === App.resolveTrackLang(preset.subtitles);
    };
    App.loadViewers = function () {
        var data;
        var raw = Storage.get(Storage.KEYS.viewers) || '';
        var defaults = (Storage.get(Storage.KEYS.prefAudioLang) || 'ui') + '|' +
            (Storage.get(Storage.KEYS.prefSubLang) || 'off');
        var cacheKey = raw || defaults;
        if (cacheKey === viewerRaw && viewerCache) { return viewerCache; }
        try { data = JSON.parse(raw || 'null'); } catch (e) {}
        if (!data || !Array.isArray(data.list) || !data.list.length) {
            data = { active: 'default', list: [{ id: 'default', name: I18n.t('Athéna'),
                avatar: 'neutral',
                audio: Storage.get(Storage.KEYS.prefAudioLang) || 'ui',
                subtitles: Storage.get(Storage.KEYS.prefSubLang) || 'off', autoplay: false }] };
        }
        data.list.forEach(function (person) {
            if (!person.avatar) { person.avatar = 'neutral'; }
        });
        viewerRaw = cacheKey; viewerCache = data;
        return data;
    };
    App.currentViewer = function () {
        var data = App.loadViewers();
        for (var i = 0; i < data.list.length; i++) {
            if (data.list[i].id === data.active) { return data.list[i]; }
        }
        return data.list[0];
    };
    App.updateViewer = function (changes) {
        var data = App.loadViewers();
        var id = App.currentViewer().id;
        data.list.forEach(function (p) {
            if (p.id !== id) { return; }
            if (Object.prototype.hasOwnProperty.call(changes, 'subtitles')) {
                delete p.subtitleChoice;
            }
            ['name', 'avatar', 'audio', 'subtitles', 'subtitleChoice', 'autoplay'].forEach(function (key) {
                if (Object.prototype.hasOwnProperty.call(changes, key)) { p[key] = changes[key]; }
            });
        });
        Storage.set(Storage.KEYS.viewers, JSON.stringify(data));
    };
    App.addViewer = function (name, avatar) {
        name = String(name || '').trim().slice(0, 24);
        if (!name) { return null; }
        var data = App.loadViewers();
        if (data.list.length >= 8) { App.toast(I18n.t('8 profils maximum')); return null; }
        var id = 'user-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
        var avatarId = 'neutral';
        if (avatar) {
            for (var a = 0; a < App.VIEWER_AVATARS.length; a++) {
                if (App.VIEWER_AVATARS[a].id === avatar) { avatarId = avatar; break; }
            }
        }
        data.list.push({ id: id, name: name, avatar: avatarId, audio: 'ui', subtitles: 'off', autoplay: false });
        Storage.set(Storage.KEYS.viewers, JSON.stringify(data));
        return id;
    };
    App.switchViewer = function (id) {
        var data = App.loadViewers();
        if (!data.list.some(function (p) { return p.id === id; })) { return false; }
        if (App.currentViewer().id === id) { return true; }
        /* Complete the legacy household migration before selecting a new person. */
        var household = App.catalogSourceFingerprint();
        [Storage.KEYS.resumeMap, Storage.KEYS.favChannels, Storage.KEYS.favSeries,
            Storage.KEYS.searchHistory, Storage.KEYS.followedSeries].forEach(function (key) {
            Storage.getScoped(key, household);
        });
        if (App.playingItem() && App.isSeekablePlaying()) { App.persistResumePosition(true); }
        App.stopResumeSaveLoop();
        App.hideNextEpisodePrompt(false);
        if (App.stopLivePreview) { App.stopLivePreview(); }
        Player.stop();
        App.playingIndex = -1;
        App.livePreviewActive = false;
        App.previousLive = null;
        App.pendingSeekSec = null;
        App.resumeSnap = null;
        App.activeSeries = null;
        App.activeSeason = null;
        App.seriesSeasons = [];
        App._seriesCtxToken = (App._seriesCtxToken || 0) + 1;
        App._seriesCtxLoading = '';
        App._seriesCtxWaiters = [];
        if (App.clearArtworkCache) { App.clearArtworkCache(); }
        App._followGeneration = (App._followGeneration || 0) + 1;
        App._followRefreshBusy = false;
        App._followRefreshAgain = null;
        App._followCursor = 0;
        clearTimeout(App._followRefreshTimer);
        if (App._followRequestCancel) { App._followRequestCancel(); App._followRequestCancel = null; }
        data.active = id;
        Storage.set(Storage.KEYS.viewers, JSON.stringify(data));
        App.markPosterSourceDirty();
        App.markListWindowDirty();
        App.uiState = 'browse';
        App.setExclusiveOverlays({ list: true, dim: true });
        App.openTypes({ homeZone: 'content', homeRowIndex: 0, homeItemIndex: 0 });
        App.scheduleFollowedSeriesRefresh({ rebuildHome: true });
        return true;
    };
    App.viewerPresetLabel = function () {
        var p = App.currentViewer();
        for (var i = 0; i < App.viewerPresets.length; i++) {
            var preset = App.viewerPresets[i];
            if (App.viewerMatchesPreset(p, preset)) { return preset.name; }
        }
        return I18n.t('Personnalisé · {audio} / {subtitles}',
            { audio: App.resolveTrackLang(p.audio), subtitles: App.resolveTrackLang(p.subtitles) });
    };
    App.personalizedAdditions = function (max) {
        var categories = Object.create(null);
        var resume = App.loadResumeMap();
        var watched = Object.create(null);
        Object.keys(resume).forEach(function (key) {
            var rec = resume[key];
            if (!rec) { return; }
            if (rec.kind === 'vod') { watched['vod:' + rec.id] = true; }
            if (rec.seriesId) { watched['series:' + rec.seriesId] = true; }
        });
        App.loadFollowedSeries().forEach(function (rec) { watched['series:' + rec.seriesId] = true; });
        if (!Object.keys(watched).length) { return []; }
        ['vod', 'series'].forEach(function (type) {
            App.catalogItems(type).forEach(function (item) {
                if (watched[type + ':' + (item.seriesId || item.id)] && item.categoryId) {
                    categories[type + ':' + item.categoryId] = true;
                }
            });
        });
        var out = [];
        ['vod', 'series'].forEach(function (type) {
            App.listRecentForType(type, 50).forEach(function (item) {
                if (out.length >= max || !categories[type + ':' + item.categoryId] ||
                    watched[type + ':' + (item.seriesId || item.id)]) { return; }
                out.push({ kind: type, item: item, title: App.displayCatalogTitle(item.name),
                    logo: item.logo || '', meta: I18n.t('Selon vos contenus regardés et suivis') });
            });
        });
        return out;
    };
})(App);
