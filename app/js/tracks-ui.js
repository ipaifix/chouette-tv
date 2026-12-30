/* Audio/subtitle tracks */
var App = App || {};
(function (App) {
    'use strict';

    /* ---------- audio / subtitle tracks (watch mode) ---------- */

    /* Keep the last exact choice for this viewer, including unnamed and forced
     * tracks. Never persist a stream URL or a provider-supplied track title. */
    function saveSubtitleChoice(row) {
        var key = App.subtitleItemKey(App.playingItem());
        var changes = {};
        if (row.index < 0) { changes.subtitles = 'off'; }
        else if (row.lang) { changes.subtitles = row.lang; }
        changes.subtitleChoice = key && row.index >= 0 ?
            { key: key, index: row.index, lang: row.lang || '', inferred: !!row.inferredLanguage } : null;
        App.updateViewer(changes);
        Storage.flush();
    }

    function buildTracksRows() {
        var info = Player.getTracks();
        var rows = [];

        function addTracks(kind, tracks, active, emptyLabel) {
            tracks.forEach(function (track) {
                rows.push({
                    kind: kind,
                    index: track.index,
                    lang: track.lang || '',
                    inferredLanguage: track.inferredLanguage,
                    label: track.label,
                    selected: track.index === active
                });
            });
            if (!tracks.length) { rows.push({ kind: kind, label: emptyLabel, empty: true }); }
        }

        addTracks('audio', info.audio, info.selectedAudio, I18n.t('Aucune piste audio'));
        rows.push({ kind: 'text', index: -1, lang: 'off', label: I18n.t('Désactivé'), selected: info.selectedText < 0 });
        addTracks('text', info.text, info.selectedText, I18n.t('Aucune piste de sous-titres'));
        return rows;
    }

    function preferredTrackIndex(kind) {
        var rows = App.tracksRows;
        var first = -1;
        for (var i = 0; i < rows.length; i++) {
            var row = rows[i];
            if (row.empty || (kind && row.kind !== kind)) { continue; }
            if (row.selected) { return i; }
            if (first < 0) { first = i; }
        }
        return first;
    }

    App.renderTracksPanel = function (initial) {
        App.tracksRows = buildTracksRows();
        var rows = App.tracksRows;
        var current = rows[App.tracksFocus];
        if (initial || !current || current.empty) {
            App.tracksFocus = preferredTrackIndex();
        }
        App.$tracksAudio.textContent = '';
        App.$tracksText.textContent = '';
        rows.forEach(function (row, index) {
            var list = row.kind === 'audio' ? App.$tracksAudio : App.$tracksText;
            var li = document.createElement('li');
            if (row.empty) {
                li.className = 'tracks-empty';
                li.textContent = row.label;
            } else {
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'watch-action';
                button.tabIndex = -1;
                button.textContent = row.label;
                button.setAttribute('aria-pressed', String(row.selected));
                if (row.selected) { button.setAttribute('data-ui-icon', 'check'); }
                button.addEventListener('click', function () {
                    App.tracksFocus = index;
                    App.updateTracksFocusUi();
                    App.applyTracksSelection();
                });
                row.button = button;
                li.appendChild(button);
            }
            list.appendChild(li);
        });
        App.updateTracksFocusUi();
    };

    App.updateTracksFocusUi = function () {
        var focused;
        App.tracksRows.forEach(function (row, index) {
            if (!row.button) { return; }
            var active = App.tracksFocus === index;
            row.button.classList.toggle('focused', active);
            if (active) { focused = row.button; }
        });
        if (focused && App.uiState === 'tracks') {
            focused.focus();
            try { focused.scrollIntoView({ block: 'nearest' }); } catch (e) { focused.scrollIntoView(false); }
        }
    };

    function moveTracksFocus(delta, kind) {
        var rows = App.tracksRows;
        var current = rows[App.tracksFocus];
        if (!current) { return; }
        var index = App.tracksFocus;
        for (var n = 0; n < rows.length; n++) {
            index = (index + delta + rows.length) % rows.length;
            if (!rows[index].empty && (!kind || rows[index].kind === kind)) {
                App.tracksFocus = index;
                App.updateTracksFocusUi();
                return;
            }
        }
    }

    function focusTracksGroup(kind) {
        var current = App.tracksRows[App.tracksFocus];
        if (!current || current.kind === kind) { return; }
        var index = preferredTrackIndex(kind);
        if (index >= 0) {
            App.tracksFocus = index;
            App.updateTracksFocusUi();
        }
    }

    App.applyTracksSelection = function () {
        var row = App.tracksRows[App.tracksFocus];
        if (!row || row.empty) { return; }
        if (row.kind === 'audio') {
            if (Player.selectAudioTrack(row.index)) {
                if (row.lang) { App.updateViewer({ audio: row.lang }); }
                App.toast(I18n.t('Audio : {track}', { track: row.label }));
                App.renderTracksPanel();
                if (typeof App.refreshStreamQualityUi === 'function') {
                    App.refreshStreamQualityUi();
                }
            } else {
                App.toast(I18n.t('Impossible de changer de piste audio'));
            }
            return;
        }
        if (row.kind === 'text') {
            if (row.index < 0) {
                Player.setSubtitlesOff();
                saveSubtitleChoice(row);
                App.toast(I18n.t('Sous-titres : désactivés'));
            } else if (Player.selectSubtitleTrack(row.index)) {
                saveSubtitleChoice(row);
                App.toast(I18n.t('Sous-titres : {track}', { track: row.label }));
            } else {
                App.toast(I18n.t('Impossible de changer de piste de sous-titres'));
                return;
            }
            App.renderTracksPanel();
        }
    }

    App.showTracksPanel = function () {
        if (App.uiState === 'browse' || App.uiState === 'search' || App.uiState === 'settings' ||
            App.uiState === 'exit' || App.uiState === 'resume' ||
            App.uiState === 'nextEpisode') {
            return;
        }
        if (!App.playingItem()) {
            App.toast(I18n.t('Aucune lecture en cours'));
            return;
        }
        var info = Player.getTracks();
        if (!info.audio.length && !info.text.length) {
            App.toast(I18n.t('Aucune piste audio ou de sous-titres'));
            return;
        }
        var token = Player.getPlaybackToken();
        Player.useSubtitleInfo(info.text, App.playingItem());
        App.uiState = 'tracks';
        function showRows() {
            if (App.uiState === 'tracks' && token === Player.getPlaybackToken()) {
                App.renderTracksPanel(true);
            }
        }
        App.setExclusiveOverlays({ tracks: true });
        if (Player.waitForSubtitleInfo(showRows)) {
            App.tracksRows = [];
            App.$tracksAudio.textContent = '';
            App.$tracksText.textContent = I18n.t('Chargement…');
        } else {
            showRows();
        }
    }

    App.hideTracksPanel = function (silent) {
        if (App.$tracksPanel) { App.$tracksPanel.classList.add('hidden'); }
        if (App.uiState !== 'tracks') { return; }
        App.uiState = 'watch';
        if (!silent) {
            App.setExclusiveOverlays({});
            if (App.isSeekablePlaying()) {
                var paused = Player.isPaused();
                App.showVodPauseIndicator(paused);
                App.showVodControls(paused, 'subs');
            } else if (App.playingItem()) { App.showInfo('subs'); }
        }
    }

    App.onTracksKeys = function (e) {
        var current = App.tracksRows[App.tracksFocus];
        switch (e.keyCode) {
            case App.KEY.UP:
            case App.KEY.DOWN:
                if (current) { moveTracksFocus(e.keyCode === App.KEY.UP ? -1 : 1, current.kind); }
                break;
            case App.KEY.LEFT:
                focusTracksGroup('audio');
                break;
            case App.KEY.RIGHT:
                focusTracksGroup('text');
                break;
            case 9:
                moveTracksFocus(e.shiftKey ? -1 : 1);
                break;
            case App.KEY.ENTER:
                App.applyTracksSelection();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                App.hideTracksPanel();
                break;
        }
        e.preventDefault();
    }

    App.applyStoredTrackPrefs = function (skipMetadata) {
        var viewer = App.currentViewer ? App.currentViewer() : null;
        var resolve = App.resolveTrackLang || function (v) { return v; };
        var audioPref = resolve(viewer ? viewer.audio : Storage.get(Storage.KEYS.prefAudioLang));
        var subPref = resolve(viewer ? viewer.subtitles : Storage.get(Storage.KEYS.prefSubLang));
        if (Player.isSeeking && Player.isSeeking()) { return; }
        var item = App.playingItem();
        var choice = viewer && viewer.subtitleChoice;
        if (choice && choice.key && choice.key === App.subtitleItemKey(item)) {
            subPref = choice;
        }
        if (!audioPref && !subPref) { return; }
        var creds = App.xtreamCreds;
        if (!skipMetadata && audioPref === 'original' && item && !item.originalLanguage &&
            creds && creds.base && (item.kind === 'vod' || item.seriesId)) {
            var token = Player.getPlaybackToken();
            var viewerId = viewer && viewer.id;
            function finish(details) {
                if (token !== Player.getPlaybackToken() || App.currentViewer().id !== viewerId) { return; }
                var current = App.playingItem();
                if (!current || current.url !== item.url) { return; }
                if (details && details.originalLanguage) { current.originalLanguage = details.originalLanguage; }
                App.applyStoredTrackPrefs(true);
            }
            if (item.kind === 'vod') {
                Xtream.getVodDetails(creds.base, creds.username, creds.password, item.id, finish, function () { finish(null); });
            } else {
                Xtream.getSeriesInfo(creds.base, creds.username, creds.password, item.seriesId,
                    function (seasons) { finish(seasons.details); }, function () { finish(null); });
            }
            /* Subtitles should not wait for a potentially slow metadata request. */
            Player.applyPreferredTracks('', subPref || '');
            return;
        }
        try {
            var result = Player.applyPreferredTracks(audioPref, subPref || '', item && item.originalLanguage);
            if (!result.text && subPref && subPref !== 'off' && !skipMetadata) {
                // Some native streams announce text tracks after the first playing event.
                var retryToken = Player.getPlaybackToken();
                var retryViewer = viewer && viewer.id;
                setTimeout(function () {
                    if (Player.getPlaybackToken() === retryToken && (!viewer || App.currentViewer().id === retryViewer)) {
                        App.applyStoredTrackPrefs(true);
                    }
                }, 1000);
                return;
            }
            if (result.originalUnknown) {
                App.toast(I18n.t('VO non identifiée : piste actuelle conservée. Vérifiez dans Audio / sous-titres.'));
            } else if ((!result.audio && audioPref) || (!result.text && subPref !== 'off')) {
                App.toast(I18n.t('Langue préférée indisponible sur ce contenu'));
            }
        } catch (e) {}
    }
})(App);
