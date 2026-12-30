/* Chouette playback controller. Native and browser transports share lifecycle tokens. */
var Player = (function createPlaybackController() {
    'use strict';
    var projectionProfiles = [
        ['original', 'AUTO_ASPECT_RATIO', 'contain', 1],
        ['stretch', 'FULL_SCREEN', 'fill', 1],
        ['letterbox', 'LETTER_BOX', 'contain', 1],
        ['wide43', 'FULL_SCREEN', 'contain', 4 / 3]
    ];
    var androidPlayer = typeof ChouetteAndroidPlayer !== 'undefined' ? ChouetteAndroidPlayer : null;
    var nativePlayer = androidPlayer;
    if (!nativePlayer) {
        try { nativePlayer = typeof webapis === 'object' && webapis.avplay; }
        catch (unavailable) { nativePlayer = null; }
    }
    var modeIndex = 0, videoEl = null, customRect = null, customRectViewport = null;
    var statusCb = function () {}, timeCb = function () {}, subtitleCb = function () {};
    var hlsInstance = null, hlsJsLoading = null, playbackToken = 0, autoplayResume = null;
    var subtitleMenuReady = null;
    var mediaAddress = '', subtitleMetadata = [], cancelHeader = null, headerAttempted = false;
    var pausedFlag = false, timePollTimer = null, TIME_POLL_MS = 500;
    var nativeSeek = null;
    function clearNativeSeek() {
        if (nativeSeek) { clearTimeout(nativeSeek.timer); nativeSeek = null; }
    }
    var subtitlesSilent = false, selectedAudioIndex = -1, selectedTextIndex = -1;
    var activeVideo = false, background = false, suspendedSession = null;

    function updateScreenSaver() {
        if (typeof ChouetteAndroid !== 'undefined') {
            ChouetteAndroid.keepScreenOn(activeVideo && !background);
            return;
        }
        attempt(function () {
            var common = webapis.appcommon;
            if (!common || !common.setScreenSaver) { return; }
            var states = common.AppCommonScreenSaverState;
            common.setScreenSaver(activeVideo && !background ? states.SCREEN_SAVER_OFF : states.SCREEN_SAVER_ON,
                function () {}, function () {});
        });
    }

    function reportStatus(status) {
        if (status === 'playing') { activeVideo = true; }
        else if (status === 'paused' || status === 'ended' || status === 'error' || status === 'blocked') { activeVideo = false; }
        updateScreenSaver();
        statusCb.apply(null, arguments);
    }

    function attempt(operation) {
        try { return operation(); } catch (unsupported) { return undefined; }
    }

    function init(onStatus) {
        if (typeof onStatus === 'function') { statusCb = onStatus; }
        updateScreenSaver();
        if (nativePlayer) { return; }
        videoEl = document.getElementById('html5-player');
        if (!videoEl) { return; }
        var nativeSurface = document.getElementById('av-player');
        if (nativeSurface) { nativeSurface.style.display = 'none'; }
        videoEl.style.display = 'block';
        var callbacks = {
            timeupdate: emitTime,
            pause: function () { pausedFlag = true; },
            play: function () { pausedFlag = false; },
            seeking: function () { reportStatus('seeking'); },
            seeked: function () { reportStatus('seeked'); emitTime(); },
            waiting: function () { reportStatus('buffering'); },
            canplay: function () { if (!videoEl.paused) { reportStatus('playing'); } }
        };
        Object.keys(callbacks).forEach(function (event) { videoEl.addEventListener(event, callbacks[event]); });
    }

    function setSubtitleHandler(cb) {
        subtitleCb = typeof cb === 'function' ? cb : function () {};
    }

    function emitSubtitle(text) {
        try { subtitleCb(text == null ? '' : String(text)); } catch (e) {}
    }

    function clearSubtitleDisplay() {
        emitSubtitle('');
    }

    function parseExtraInfo(raw) {
        if (!raw) { return {}; }
        if (typeof raw === 'object') { return raw; }
        try {
            return JSON.parse(raw) || {};
        } catch (e) {
            return {};
        }
    }

    function trackField(values) {
        for (var i = 0; i < values.length; i++) {
            var value = values[i];
            if (typeof value !== 'string') { continue; }
            value = value.replace(/[\x00-\x1f]+/g, ' ').trim();
            if (value && !/^(?:und|unk|unknown|null|undefined|zxx|none|n\/a|[-?]+|(?:text|application|audio|video)\/\S+)$/i.test(value)) {
                return value.slice(0, 100);
            }
        }
        return '';
    }

    function trackInfo(type, index, info, extra) {
        var tags = extra.tags || info.tags || {};
        var lang = trackField([type === 'TEXT' ? extra.track_lang : extra.language,
            extra.language, extra.lang, extra.track_lang, extra.subtitle_lang, extra.subtitle_language,
            extra.Language, extra.LANG, extra.LANG_CODE, extra.TrackLanguage, extra.language_code, extra.track_language, extra.LanguageCode,
            tags.language, tags.LANGUAGE, info.language, info.lang, info.track_lang]);
        var name = trackField([extra.title, extra.name, extra.track_name, extra.track_title, extra.track_label, extra.subtitle_label,
            extra.subtitle_name, extra.subtitle_title, extra.label, extra.Title, extra.Name,
            tags.title, tags.TITLE, info.label, info.title, info.name]);
        return { index: index, type: type, lang: lang, title: name, extra: extra };
    }

    function labelTracks(tracks, type) {
        var used = Object.create(null);
        tracks.forEach(function (track, order) {
            var code = typeof App !== 'undefined' && App.trackLanguageCode && App.trackLanguageCode(track.lang);
            var language = code && App.contentLanguageNames && App.contentLanguageNames[code] || track.lang;
            // Keep the provider's raw language code for track selection.
            var title = track.title;
            if (code && title && App.trackLanguageCode(title) === code) { title = ''; }
            var parts = [];
            if (language) { parts.push(language); }
            if (title && title.toLowerCase() !== language.toLowerCase() &&
                title.toLowerCase() !== track.lang.toLowerCase()) { parts.push(title); }
            var number = order + 1;
            if (!parts.length && typeof I18n === 'undefined') {
                parts.push((type === 'AUDIO' ? 'Audio ' : 'Subtitle ') + number);
            } else if (!parts.length) {
                parts.push(type === 'AUDIO' ? I18n.t('Audio {n}', { n: number }) :
                    I18n.t('Sous-titres {n}', { n: number }));
            }
            if (type === 'AUDIO' && track.extra.channels) { parts.push(track.extra.channels + 'ch'); }
            var codec = type === 'AUDIO' && (track.extra.fourCC || track.extra.fourcc);
            if (codec) { parts.push(String(codec).replace(/^audio\/(?:x-)?/i, '').toUpperCase()); }
            track.label = parts.join(' · ');
            used[track.label] = (used[track.label] || 0) + 1;
        });
        tracks.forEach(function (track, order) {
            if (used[track.label] > 1) { track.label += ' · ' + (order + 1); }
        });
    }

    function emitTime() {
        if (nativeSeek) { return; }
        try {
            timeCb(getPosition(), getDuration());
        } catch (e) {}
    }

    function startTimePoll() {
        stopTimePoll();
        if (!nativePlayer) { return; }
        timePollTimer = setInterval(emitTime, TIME_POLL_MS);
    }

    function stopTimePoll() {
        if (timePollTimer) {
            clearInterval(timePollTimer);
            timePollTimer = null;
        }
    }

    function setTimeUpdate(cb) {
        timeCb = typeof cb === 'function' ? cb : function () {};
    }

    // AVPlay always addresses a 1920 × 1080 plane, including on UHD TVs.
    var AVPLAY_WIDTH = 1920, AVPLAY_HEIGHT = 1080;

    function setNativeDisplayRect(native, rectangle) {
        if (!rectangle) {
            native.setDisplayRect(0, 0, AVPLAY_WIDTH, AVPLAY_HEIGHT);
            return;
        }
        var scaleX = AVPLAY_WIDTH / (window.innerWidth || AVPLAY_WIDTH);
        var scaleY = AVPLAY_HEIGHT / (window.innerHeight || AVPLAY_HEIGHT);
        var left = Math.round(rectangle.x * scaleX);
        var top = Math.round(rectangle.y * scaleY);
        var right = Math.round((rectangle.x + rectangle.w) * scaleX);
        var bottom = Math.round((rectangle.y + rectangle.h) * scaleY);
        native.setDisplayRect(left, top, Math.max(1, right - left), Math.max(1, bottom - top));
    }

    function applyDisplayMode() {
        if (nativeSeek) { return; }
        var profile = projectionProfiles[modeIndex];
        var screenWidth = window.innerWidth || 1920, screenHeight = window.innerHeight || 1080;
        var rectangle = customRect || {
            x: Math.round(screenWidth * (1 - profile[3]) / 2), y: 0,
            w: Math.round(screenWidth * profile[3]), h: screenHeight
        };
        if (nativePlayer) {
            attempt(function () {
                var method = customRect ? 'AUTO_ASPECT_RATIO' : profile[1];
                nativePlayer.setDisplayMethod('PLAYER_DISPLAY_MODE_' + method);
            });
            var accepted = attempt(function () {
                setNativeDisplayRect(nativePlayer, customRect || (profile[3] === 1 ? null : rectangle));
                return true;
            });
            if (!accepted) {
                attempt(function () { setNativeDisplayRect(nativePlayer, null); });
            }
        } else if (videoEl) {
            var layout = customRect ? { left: rectangle.x + 'px', top: rectangle.y + 'px',
                width: rectangle.w + 'px', height: rectangle.h + 'px', objectFit: 'contain', transform: '' }
                : { left: '0', top: '0', width: '100%', height: '100%', objectFit: profile[2],
                    transform: profile[3] === 1 ? '' : 'scaleX(' + profile[3] + ')' };
            Object.keys(layout).forEach(function (property) { videoEl.style[property] = layout[property]; });
        }
        return profile[0];
    }

    function setDisplayRect(x, y, width, height) {
        var rectangle = x == null || width == null || height == null ? null
            : { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(width)), h: Math.max(1, Math.round(height)) };
        var viewport = rectangle && nativePlayer ? window.innerWidth + ':' + window.innerHeight : null;
        var changed = JSON.stringify(customRect) !== JSON.stringify(rectangle) || viewport !== customRectViewport;
        customRect = rectangle;
        customRectViewport = viewport;
        if (changed) { applyDisplayMode(); }
        return getDisplayRect();
    }

    function clearDisplayRect() { setDisplayRect(null); }
    function getDisplayRect() {
        if (!customRect) { return null; }
        return JSON.parse(JSON.stringify(customRect));
    }
    function currentModeLabel() {
        if (typeof I18n === 'undefined' || !I18n.t) {
            return projectionProfiles[modeIndex][0];
        }
        if (modeIndex === 1) { return I18n.t('Étiré'); }
        if (modeIndex === 2) { return I18n.t('Boîtes aux lettres'); }
        if (modeIndex === 3) { return I18n.t('Large 4:3'); }
        return I18n.t('Original');
    }
    function cycleDisplayMode(direction) {
        var count = projectionProfiles.length;
        modeIndex = ((modeIndex + (direction || 1)) % count + count) % count;
        return applyDisplayMode();
    }

    function stop() {
        mediaAddress = '';
        subtitleMetadata = [];
        headerAttempted = false;
        subtitleMenuReady = null;
        if (cancelHeader) { cancelHeader(); cancelHeader = null; }
        activeVideo = false;
        updateScreenSaver();
        playbackToken++;
        clearNativeSeek();
        clearAutoplayResume();
        stopTimePoll();
        pausedFlag = false;
        subtitlesSilent = false;
        selectedTextIndex = selectedAudioIndex = -1;
        emitSubtitle('');
        if (androidPlayer) { androidPlayer.close(); return; }
        if (nativePlayer) {
            ['stop', 'close'].forEach(function (method) { attempt(function () { nativePlayer[method](); }); });
            return;
        }
        if (!videoEl) { return; }
        ['onplaying', 'onended', 'onerror'].forEach(function (event) { videoEl[event] = null; });
        if (hlsInstance) { attempt(function () { hlsInstance.destroy(); }); hlsInstance = null; }
        attempt(function () { videoEl.pause(); });
        videoEl.removeAttribute('src');
        videoEl.load();
    }

    function play(address, options) {
        stop();
        if (nativePlayer && !androidPlayer) { mediaAddress = address; }
        if (androidPlayer) { openAndroid(address, options || {}); }
        else if (nativePlayer) { openSamsung(address, options || {}); }
        else { openBrowser(address); }
    }

    function openAndroid(address, options) {
        var session = playbackToken;
        applyDisplayMode();
        reportStatus('buffering');
        androidPlayer.open(session, address, options, function (event) {
            if (session !== playbackToken) { return; }
            if (event === 'time' || event === 'tracks') {
                emitTime();
            } else if (event === 'playing') {
                pausedFlag = false;
                reportStatus('playing');
                emitTime();
            } else if (event === 'paused') {
                if (!pausedFlag) { reportStatus('paused'); }
                pausedFlag = true;
                emitTime();
            } else if (event === 'ended') {
                playbackToken++;
                pausedFlag = false;
                reportStatus('ended');
            } else if (event === 'error') {
                reportStatus('error', I18n.t('Lecture vidéo indisponible'));
            } else if (event === 'buffering') {
                reportStatus('buffering');
            }
        });
    }

    function openSamsung(address, options) {
        var session = playbackToken;
        function guarded(action) {
            return function () { if (session === playbackToken) { action.apply(null, arguments); } };
        }
        function failure(error) { clearNativeSeek(); reportStatus('error', error && error.message ? error.message : error); }
        try {
            var native = nativePlayer;
            native.open(address);
            [['userAgent', 'USER_AGENT'], ['cookie', 'COOKIE']].forEach(function (setting) {
                if (options[setting[0]]) { attempt(function () { native.setStreamingProperty(setting[1], options[setting[0]]); }); }
            });
            setNativeDisplayRect(native, customRect);
            native.setListener({
                onerror: guarded(failure),
                onbufferingstart: guarded(function () { reportStatus('buffering'); }),
                oncurrentplaytime: guarded(emitTime),
                onbufferingcomplete: guarded(function () {
                    if (nativeSeek) { return; }
                    if (!pausedFlag) { reportStatus('playing'); } emitTime();
                }),
                onsubtitlechange: guarded(function (duration, text) { emitSubtitle(subtitlesSilent ? '' : text); }),
                onstreamcompleted: guarded(function () {
                    playbackToken++;
                    clearNativeSeek();
                    attempt(function () { native.stop(); });
                    stopTimePoll(); pausedFlag = false; emitSubtitle(''); reportStatus('ended');
                })
            });
            native.prepareAsync(guarded(function () {
                try {
                    applyDisplayMode();
                    attempt(function () { native.setSilentSubtitle(false); });
                    subtitlesSilent = false;
                    native.play();
                    pausedFlag = false;
                    startTimePoll(); refreshSelectedFromStream(); reportStatus('playing'); emitTime();
                } catch (error) { failure(error); }
            }), guarded(failure));
        } catch (error) { failure(error); }
    }

    function requestHls(ready) {
        if (window.Hls) { ready(window.Hls); return; }
        if (hlsJsLoading === null) {
            var resolveLibrary;
            hlsJsLoading = new Promise(function (resolve) { resolveLibrary = resolve; });
            var script = document.createElement('script');
            script.onload = function () { resolveLibrary(window.Hls || null); };
            script.onerror = function () { resolveLibrary(null); };
            script.src = ['https://cdn.jsdelivr.net/npm/', 'hls.js@1'].join('');
            document.head.appendChild(script);
        }
        hlsJsLoading.then(ready);
    }

    function openBrowser(address) {
        var session = playbackToken;
        if (!videoEl) { reportStatus('error', I18n.t('Lecteur vidéo HTML5 introuvable')); return; }
        function current() { return session === playbackToken; }
        videoEl.onplaying = function () {
            if (!current()) { return; }
            clearAutoplayResume(); pausedFlag = false; reportStatus('playing'); emitTime();
        };
        videoEl.onended = function () {
            if (current()) { playbackToken++; clearAutoplayResume(); pausedFlag = false; reportStatus('ended'); }
        };
        videoEl.onerror = function () {
            if (!current()) { return; }
            var code = videoEl.error && videoEl.error.code;
            var message = code === 2 ? I18n.t('Erreur réseau') : I18n.t('Ce navigateur ne peut pas lire cette vidéo');
            reportStatus('error', message);
        };
        applyDisplayMode();
        reportStatus('buffering');
        var hls = /\.m3u8(?:[?#]|$)/i.test(address);
        if (!hls || (videoEl.canPlayType('application/vnd.apple.mpegurl') &&
            (typeof ChouetteAndroid === 'undefined' || !window.Hls || !window.Hls.isSupported()))) {
            videoEl.src = address;
            tryPlay(session);
            return;
        }
        requestHls(function (Library) {
            if (!current()) { return; }
            if (!Library || !Library.isSupported()) { reportStatus('error', I18n.t('Lecture HLS indisponible dans ce navigateur')); return; }
            var options = typeof ChouetteAndroid !== 'undefined' ? ChouetteAndroid.hlsOptions(Library) : undefined;
            hlsInstance = new Library(options);
            hlsInstance.on(Library.Events.ERROR, function (event, error) {
                if (!current() || !error.fatal) { return; }
                if (error.details === 'manifestIncompatibleCodecsError') {
                    reportStatus('error', I18n.t('Codecs incompatibles avec ce navigateur'));
                } else {
                    reportStatus('error', I18n.t('Lecture HLS interrompue : {type}', { type: error.type }));
                }
            });
            hlsInstance.attachMedia(videoEl);
            hlsInstance.loadSource(address);
            tryPlay(session);
        });
    }

    function clearAutoplayResume() {
        if (autoplayResume !== null) {
            ['click', 'keydown'].forEach(function (event) { document.removeEventListener(event, autoplayResume); });
            autoplayResume = null;
        }
    }

    function tryPlay(session) {
        session = session == null ? playbackToken : session;
        if (session !== playbackToken || !videoEl) { return; }
        if (background && typeof ChouetteAndroid !== 'undefined') {
            suspendedSession = session;
            return;
        }
        var promise;
        try { promise = videoEl.play(); }
        catch (error) { reportStatus('error', I18n.t('Lecture vidéo indisponible')); return; }
        if (!promise || typeof promise.catch !== 'function') { return; }
        promise.catch(function (error) {
            if (session !== playbackToken || !error) { return; }
            if (error.name === 'NotSupportedError') {
                reportStatus('error', I18n.t('Ce navigateur ne peut pas lire cette vidéo'));
                return;
            }
            if (error.name !== 'NotAllowedError') { return; }
            clearAutoplayResume();
            autoplayResume = function () { clearAutoplayResume(); tryPlay(session); };
            ['click', 'keydown'].forEach(function (event) { document.addEventListener(event, autoplayResume); });
            reportStatus('blocked');
        });
    }

    function pause() {
        if (nativeSeek) { return false; }
        if (androidPlayer && androidPlayer.getState() === 'OPENING') {
            androidPlayer.pause();
            pausedFlag = true;
            reportStatus('paused');
            return true;
        }
        if (nativePlayer) {
            try {
                var st = nativePlayer.getState();
                if (st === 'PLAYING') {
                    nativePlayer.pause();
                    pausedFlag = true;
                    reportStatus('paused');
                    emitTime();
                    return true;
                }
            } catch (e) {}
            return false;
        }
        if (videoEl && !videoEl.paused) {
            videoEl.pause();
            pausedFlag = true;
            reportStatus('paused');
            emitTime();
            return true;
        }
        return false;
    }

    function resume() {
        if (nativeSeek) { return false; }
        if (androidPlayer) {
            if (!isPaused()) { return false; }
            androidPlayer.play();
            return true;
        }
        if (nativePlayer) {
            try {
                var st = nativePlayer.getState();
                if (st === 'PAUSED') {
                    nativePlayer.play();
                    pausedFlag = false;
                    reportStatus('playing');
                    emitTime();
                    return true;
                }
                if (st === 'READY' || st === 'IDLE') {
                    nativePlayer.play();
                    pausedFlag = false;
                    reportStatus('playing');
                    return true;
                }
            } catch (e) {}
            return false;
        }
        if (videoEl && videoEl.paused) {
            tryPlay();
            pausedFlag = false;
            reportStatus('playing');
            emitTime();
            return true;
        }
        return false;
    }

    function togglePause() {
        if (nativeSeek) { return nativeSeek.paused; }
        if (isPaused()) {
            resume();
            return false;
        }
        pause();
        return true;
    }

    function isPaused() {
        if (nativeSeek) { return nativeSeek.paused; }
        if (nativePlayer) {
            try {
                return nativePlayer.getState() === 'PAUSED';
            } catch (e) {
                return pausedFlag;
            }
        }
        if (videoEl) { return !!videoEl.paused; }
        return pausedFlag;
    }

    /* Position / duration in seconds (AVPlay APIs return ms). */
    function getPosition() {
        if (nativeSeek) { return nativeSeek.target; }
        if (nativePlayer) {
            try {
                var t = nativePlayer.getCurrentTime();
                return (typeof t === 'number' && t >= 0) ? t / 1000 : 0;
            } catch (e) {
                return 0;
            }
        }
        if (videoEl) {
            var ct = videoEl.currentTime;
            return (typeof ct === 'number' && isFinite(ct) && ct >= 0) ? ct : 0;
        }
        return 0;
    }

    function getDuration() {
        if (nativeSeek) { return nativeSeek.duration; }
        if (nativePlayer) {
            try {
                var d = nativePlayer.getDuration();
                return (typeof d === 'number' && d > 0) ? d / 1000 : 0;
            } catch (e) {
                return 0;
            }
        }
        if (videoEl) {
            var d2 = videoEl.duration;
            return (typeof d2 === 'number' && isFinite(d2) && d2 > 0) ? d2 : 0;
        }
        return 0;
    }

    function seekTo(seconds) {
        var token = playbackToken;
        if (nativeSeek) { return false; }
        function unavailable() {
            reportStatus('seek-unavailable');
            return false;
        }
        seconds = Number(seconds);
        if (!isFinite(seconds) || seconds < 0) { seconds = 0; }
        var dur = getDuration();
        if (dur > 0) {
            seconds = Math.min(seconds, Math.max(0, dur - 0.5));
        }
        if (nativePlayer) {
            if (androidPlayer && !androidPlayer.isSeekable()) { return unavailable(); }
            /* Samsung forbids other AVPlay calls while async seekTo is pending.
             * Avoid the unsupported exact start/end timestamps as well. */
            if (!androidPlayer && dur > 2) {
                seconds = Math.max(1, Math.min(seconds, dur - 1));
            }
            if (!androidPlayer) {
                var pending = { target: seconds, duration: dur, paused: isPaused() };
                nativeSeek = pending;
                function finish(ok) {
                    if (token !== playbackToken || nativeSeek !== pending) { return; }
                    clearNativeSeek();
                    if (ok) { emitTime(); reportStatus('seeked'); }
                    else { unavailable(); }
                }
                pending.timer = setTimeout(function () { finish(false); }, 15000);
                reportStatus('seeking');
                try {
                    nativePlayer.seekTo(Math.round(seconds * 1000),
                        function () { finish(true); }, function () { finish(false); });
                    return true;
                } catch (e) {
                    finish(false);
                    return false;
                }
            }
            try {
                reportStatus('seeking');
                androidPlayer.seekTo(Math.round(seconds * 1000), function () {
                    if (token !== playbackToken) { return; }
                    emitTime(); reportStatus('seeked');
                }, function () {
                    if (token === playbackToken) { unavailable(); }
                });
                return true;
            } catch (eAndroid) { return unavailable(); }
        }
        if (videoEl) {
            try {
                var ranges = videoEl.seekable;
                if (ranges) {
                    var i = 0;
                    while (i < ranges.length && (seconds < ranges.start(i) || seconds > ranges.end(i))) { i++; }
                    if (i === ranges.length) { return unavailable(); }
                }
                videoEl.currentTime = seconds;
                return true;
            } catch (e3) {
                return unavailable();
            }
        }
        return unavailable();
    }

    function decoderLifecycle(method) {
        if (nativePlayer && !androidPlayer && !nativeSeek) { attempt(function () { nativePlayer[method](); }); }
    }
    function suspend() {
        background = true;
        updateScreenSaver();
        if (typeof ChouetteAndroid !== 'undefined' && videoEl && !videoEl.paused) {
            suspendedSession = playbackToken;
            videoEl.pause();
        }
        decoderLifecycle('suspend');
    }

    function restore() {
        background = false;
        decoderLifecycle('restore');
        if (suspendedSession !== null) {
            var session = suspendedSession;
            suspendedSession = null;
            tryPlay(session);
        }
        updateScreenSaver();
    }

    function refreshSelectedFromStream() {
        if (nativePlayer) {
            try {
                var cur = nativePlayer.getCurrentStreamInfo();
                if (!cur || !cur.length) { return; }
                for (var i = 0; i < cur.length; i++) {
                    var t = cur[i];
                    if (!t) { continue; }
                    if (t.type === 'AUDIO') { selectedAudioIndex = Number(t.index); }
                    if (t.type === 'TEXT' && !subtitlesSilent) { selectedTextIndex = Number(t.index); }
                }
                return cur;
            } catch (e) {}
            return;
        }
        if (videoEl && videoEl.audioTracks) {
            for (var a = 0; a < videoEl.audioTracks.length; a++) {
                if (videoEl.audioTracks[a].enabled) {
                    selectedAudioIndex = a;
                    break;
                }
            }
        }
        if (videoEl && videoEl.textTracks) {
            selectedTextIndex = -1;
            for (var s = 0; s < videoEl.textTracks.length; s++) {
                if (videoEl.textTracks[s].mode === 'showing') {
                    selectedTextIndex = s;
                    break;
                }
            }
        }
    }

    /* Only use provider/container order when the player exposes exactly the
     * same set of subtitles. AVPlay's indices include video and audio. */
    function mergeTextMetadata(text) {
        if (!subtitleMetadata.length || subtitleMetadata.length !== text.length) { return; }
        var entries = subtitleMetadata.map(function (row, i) {
            return trackInfo('TEXT', text[i].index, row, row);
        });
        for (var i = 0; i < entries.length; i++) {
            if (text[i].lang && entries[i].lang && text[i].lang !== entries[i].lang &&
                !(typeof App !== 'undefined' && App.trackLanguageCode && App.trackLanguageCode(text[i].lang) &&
                    App.trackLanguageCode(text[i].lang) === App.trackLanguageCode(entries[i].lang))) { return; }
        }
        entries.forEach(function (entry, n) {
            if (!text[n].lang && entry.lang) {
                text[n].lang = entry.lang;
                text[n].inferredLanguage = true;
            }
            text[n].title = text[n].title || entry.title;
        });
    }

    function useSubtitleInfo(rows, item, onChange) {
        if (!nativePlayer || androidPlayer || !item || (item.kind !== 'vod' && item.kind !== 'episode') ||
            !rows.length || !rows.some(function (track) { return !track.lang; })) { return; }
        if (item.subtitleTracks && item.subtitleTracks.length === rows.length && !subtitleMetadata.length) {
            subtitleMetadata = item.subtitleTracks;
            if (onChange) { onChange(); }
            rows = getTracks().text;
            if (rows.every(function (track) { return track.lang; })) { return; }
        }
        if (headerAttempted || typeof TrackMetadata === 'undefined' ||
            !/^https?:\/\/[^#?]+\.mkv(?:[?#]|$)/i.test(mediaAddress)) { return; }
        headerAttempted = true;
        var token = playbackToken;
        cancelHeader = TrackMetadata.readHeader(mediaAddress, function (entries) {
            if (token !== playbackToken || !headerAttempted) { return; }
            cancelHeader = null;
            var ready = subtitleMenuReady;
            subtitleMenuReady = null;
            if (entries.length !== rows.length) {
                if (ready) { ready(); }
                return;
            }
            entries.forEach(function (row, n) {
                if (!row.title && subtitleMetadata[n]) { row.title = subtitleMetadata[n].title; }
            });
            subtitleMetadata = entries;
            if (onChange) { onChange(); }
            if (ready) { ready(); }
        });
    }

    function getTracks() {
        var audio = [];
        var text = [];
        if (nativePlayer) {
            try {
                var all = nativePlayer.getTotalTrackInfo() || [];
                var current = refreshSelectedFromStream() || [];
                for (var i = 0; i < all.length; i++) {
                    var tr = all[i];
                    if (!tr) { continue; }
                    var extra = parseExtraInfo(tr.extra_info || tr.extraInfo);
                    var idx = Number(tr.index);
                    if (tr.type !== 'AUDIO' && tr.type !== 'TEXT') { continue; }
                    var entry = trackInfo(tr.type, idx, tr, extra);
                    for (var c = 0; c < current.length; c++) {
                        var active = current[c];
                        if (!active || active.type !== tr.type || Number(active.index) !== idx) { continue; }
                        var meta = trackInfo(tr.type, idx, active, parseExtraInfo(active.extra_info || active.extraInfo));
                        entry.lang = entry.lang || meta.lang;
                        entry.title = entry.title || meta.title;
                        break;
                    }
                    if (tr.type === 'AUDIO') { audio.push(entry); }
                    else if (tr.type === 'TEXT') { text.push(entry); }
                }
            } catch (e) {}
            mergeTextMetadata(text);
            labelTracks(audio, 'AUDIO');
            labelTracks(text, 'TEXT');
            return {
                audio: audio,
                text: text,
                selectedAudio: selectedAudioIndex,
                selectedText: subtitlesSilent ? -1 : selectedTextIndex
            };
        }

        if (videoEl && videoEl.audioTracks && videoEl.audioTracks.length) {
            for (var a = 0; a < videoEl.audioTracks.length; a++) {
                var at = videoEl.audioTracks[a];
                audio.push(trackInfo('AUDIO', a, at, {}));
                if (at.enabled) { selectedAudioIndex = a; }
            }
        }
        if (videoEl && videoEl.textTracks && videoEl.textTracks.length) {
            for (var s = 0; s < videoEl.textTracks.length; s++) {
                var st = videoEl.textTracks[s];
                /* Skip metadata tracks */
                if (st.kind && st.kind !== 'subtitles' && st.kind !== 'captions') { continue; }
                text.push(trackInfo('TEXT', s, st, {}));
                if (st.mode === 'showing') { selectedTextIndex = s; }
            }
        }
        labelTracks(audio, 'AUDIO');
        labelTracks(text, 'TEXT');
        return {
            audio: audio,
            text: text,
            selectedAudio: selectedAudioIndex,
            selectedText: selectedTextIndex
        };
    }

    function selectAudioTrack(index) {
        index = Number(index);
        if (!isFinite(index) || index < 0) { return false; }
        if (nativePlayer) {
            try {
                nativePlayer.setSelectTrack('AUDIO', index);
                selectedAudioIndex = index;
                return true;
            } catch (e) {
                return false;
            }
        }
        if (videoEl && videoEl.audioTracks && videoEl.audioTracks.length > index) {
            for (var i = 0; i < videoEl.audioTracks.length; i++) {
                videoEl.audioTracks[i].enabled = (i === index);
            }
            selectedAudioIndex = index;
            return true;
        }
        return false;
    }

    function selectSubtitleTrack(index) {
        /* index < 0 → subtitles off */
        if (index == null || index < 0) {
            return setSubtitlesOff();
        }
        index = Number(index);
        if (!isFinite(index) || index < 0) { return false; }

        if (nativePlayer) {
            try {
                nativePlayer.setSelectTrack('TEXT', index);
                try { nativePlayer.setSilentSubtitle(false); } catch (e1) {}
                subtitlesSilent = false;
                selectedTextIndex = index;
                return true;
            } catch (e) {
                return false;
            }
        }
        if (videoEl && videoEl.textTracks) {
            var target = videoEl.textTracks[index];
            if (!target || (target.kind && target.kind !== 'captions' && target.kind !== 'subtitles')) { return false; }
            for (var i = 0; i < videoEl.textTracks.length; i++) {
                var kind = videoEl.textTracks[i].kind;
                if (kind && kind !== 'subtitles' && kind !== 'captions') { continue; }
                videoEl.textTracks[i].mode = (i === index) ? 'showing' : 'disabled';
            }
            selectedTextIndex = index;
            return true;
        }
        return false;
    }

    function setSubtitlesOff() {
        clearSubtitleDisplay();
        selectedTextIndex = -1;
        if (nativePlayer) {
            try {
                nativePlayer.setSilentSubtitle(true);
                subtitlesSilent = true;
                return true;
            } catch (e) {
                subtitlesSilent = true;
                return false;
            }
        }
        if (videoEl && videoEl.textTracks) {
            for (var i = 0; i < videoEl.textTracks.length; i++) {
                videoEl.textTracks[i].mode = 'disabled';
            }
            return true;
        }
        return true;
    }

    /*
     * Prefer language codes (e.g. "fra", "fr", "eng"). Matches prefix
     * (fr ↔ fra). audioPref / subPref: language string; subPref "off" disables.
     */
    function applyPreferredTracks(audioPref, subPref, originalLanguage) {
        var tracks = getTracks();
        var applied = { audio: false, text: false };
        if (audioPref === 'original') {
            audioPref = originalLanguage || '';
            if (!audioPref) {
                for (var oi = 0; oi < tracks.audio.length; oi++) {
                    if (/\b(original|vo)\b/i.test(tracks.audio[oi].label || '')) {
                        applied.audio = selectAudioTrack(tracks.audio[oi].index);
                        break;
                    }
                }
                applied.originalUnknown = !applied.audio;
            }
        }

        function matchLang(pref, lang) {
            if (!pref || !lang) { return false; }
            pref = String(pref).toLowerCase();
            lang = String(lang).toLowerCase();
            if (lang === 'dut') { lang = 'nld'; } /* ISO 639-2/B code for Dutch */
            return lang === pref || lang.indexOf(pref) === 0 || pref.indexOf(lang) === 0;
        }

        if (audioPref && tracks.audio.length) {
            for (var i = 0; i < tracks.audio.length; i++) {
                if (matchLang(audioPref, tracks.audio[i].lang)) {
                    applied.audio = selectAudioTrack(tracks.audio[i].index);
                    break;
                }
            }
        }

        if (subPref && typeof subPref === 'object') {
            for (var t = 0; t < tracks.text.length; t++) {
                var track = tracks.text[t];
                if (track.index === subPref.index && (!subPref.lang || track.lang === subPref.lang ||
                    (subPref.inferred && !track.lang))) {
                    applied.text = selectSubtitleTrack(track.index);
                    if (applied.text) { return applied; }
                    break;
                }
            }
            // An index can change when a provider repackages the video.
            subPref = subPref.lang || null;
        }
        if (subPref === 'off' || subPref === '') {
            applied.text = setSubtitlesOff();
        } else if (subPref && tracks.text.length) {
            for (var j = 0; j < tracks.text.length; j++) {
                if (matchLang(subPref, tracks.text[j].lang)) {
                    applied.text = selectSubtitleTrack(tracks.text[j].index);
                    break;
                }
            }
        }
        return applied;
    }

    function mapVideoCodec(fourCC) {
        var c = String(fourCC || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!c) { return ''; }
        if (c === 'H264' || c === 'AVC1' || c === 'AVC' || c === 'X264') { return 'H.264'; }
        if (c === 'H265' || c === 'HEVC' || c === 'HVC1' || c === 'HEV1') { return 'HEVC'; }
        if (c === 'AV01' || c === 'AV1') { return 'AV1'; }
        if (c === 'VP09' || c === 'VP9') { return 'VP9'; }
        if (c === 'VP08' || c === 'VP8') { return 'VP8'; }
        if (c === 'MPEG' || c === 'MP2V' || c === 'MP4V') { return 'MPEG'; }
        return String(fourCC);
    }

    function mapAudioCodec(fourCC) {
        var c = String(fourCC || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!c) { return ''; }
        if (c === 'AACL' || c === 'AAC' || c === 'MP4A' || c === 'AACLC') { return 'AAC'; }
        if (c === 'AC3' || c === 'A52') { return 'Dolby Digital'; }
        if (c === 'EC3' || c === 'EAC3' || c === 'EAC') { return 'Dolby Digital Plus'; }
        if (c === 'AC4') { return 'Dolby AC-4'; }
        if (c === 'MLPA' || c === 'TRUEHD' || c === 'THD') { return 'Dolby TrueHD'; }
        if (c === 'DTS' || c === 'DTS1' || c === 'DTS2') { return 'DTS'; }
        if (c === 'DTSH' || c === 'DTSX' || c === 'DTSHD') { return 'DTS-HD'; }
        if (c === 'OPUS') { return 'Opus'; }
        if (c === 'MP3' || c === 'MPA') { return 'MP3'; }
        if (c === 'FLAC') { return 'FLAC'; }
        if (c === 'PCM' || c === 'LPCM' || c === 'SOWT') { return 'PCM'; }
        return String(fourCC);
    }

    function channelLayoutLabel(channels) {
        var n = Number(channels);
        if (!isFinite(n) || n <= 0) { return ''; }
        if (n === 1) { return 'Mono'; }
        if (n === 2) { return I18n.t('Stéréo'); }
        if (n === 6) { return '5.1'; }
        if (n === 8) { return '7.1'; }
        return n + 'ch';
    }

    function resolutionLabel(w, h) {
        w = Number(w) || 0;
        h = Number(h) || 0;
        var longEdge = Math.max(w, h);
        var shortEdge = Math.min(w, h);
        if (longEdge >= 7600 || shortEdge >= 4300) { return '8K UHD'; }
        if (longEdge >= 5000 || shortEdge >= 2700) { return '5K UHD'; }
        if (longEdge >= 3800 || shortEdge >= 2100) { return '4K UHD'; }
        if (longEdge >= 2500 || shortEdge >= 1400) { return 'QHD'; }
        if (longEdge >= 1800 || shortEdge >= 1000) { return 'FHD'; }
        if (longEdge >= 1200 || shortEdge >= 700) { return 'HD'; }
        if (longEdge > 0 || shortEdge > 0) { return 'SD'; }
        return '';
    }

    function formatBitrate(bps) {
        var n = Number(String(bps == null ? '' : bps).replace(/\s+/g, ''));
        if (!isFinite(n) || n <= 0) { return ''; }
        if (n >= 1000000) { return (Math.round(n / 100000) / 10) + ' Mb/s'; }
        if (n >= 1000) { return Math.round(n / 1000) + ' kb/s'; }
        return n + ' b/s';
    }

    /*
     * Stream quality from AVPlay track extra_info (Width/Height/fourCC/…)
     * or HTML5 videoWidth/videoHeight. HDR / Atmos / IMAX are rarely in
     * AVPlay metadata — pass hintText (channel/title) for name-based tags.
     */
    function getStreamQuality(hintText) {
        var out = {
            width: 0,
            height: 0,
            resolution: '',
            videoCodec: '',
            videoBitrate: '',
            audioCodec: '',
            audioLayout: '',
            audioLang: '',
            hdr: '',
            atmos: false,
            imax: false,
            badges: []
        };
        var videoExtra = null;
        var audioExtra = null;

        if (nativePlayer) {
            try {
                var all = nativePlayer.getTotalTrackInfo() || [];
                refreshSelectedFromStream();
                for (var i = 0; i < all.length; i++) {
                    var tr = all[i];
                    if (!tr) { continue; }
                    var extra = parseExtraInfo(tr.extra_info || tr.extraInfo);
                    if (tr.type === 'VIDEO' && !videoExtra) { videoExtra = extra; }
                    if (tr.type === 'AUDIO') {
                        var aIdx = Number(tr.index);
                        if (selectedAudioIndex >= 0) {
                            if (aIdx === selectedAudioIndex) { audioExtra = extra; }
                        } else if (!audioExtra) {
                            audioExtra = extra;
                        }
                    }
                }
                /* Prefer current stream when available (adaptive may differ). */
                try {
                    var cur = nativePlayer.getCurrentStreamInfo() || [];
                    for (var c = 0; c < cur.length; c++) {
                        var ct = cur[c];
                        if (!ct) { continue; }
                        var cx = parseExtraInfo(ct.extra_info);
                        if (ct.type === 'VIDEO') { videoExtra = cx; }
                        if (ct.type === 'AUDIO') { audioExtra = cx; }
                    }
                } catch (eCur) {}
            } catch (e) {}
        } else if (videoEl) {
            out.width = videoEl.videoWidth || 0;
            out.height = videoEl.videoHeight || 0;
        }

        if (videoExtra) {
            out.width = Number(videoExtra.Width || videoExtra.width || 0) || out.width;
            out.height = Number(videoExtra.Height || videoExtra.height || 0) || out.height;
            out.videoCodec = mapVideoCodec(videoExtra.fourCC || videoExtra.FourCC);
            out.videoBitrate = formatBitrate(videoExtra.Bit_rate || videoExtra.bit_rate || videoExtra.bitrate);
        }
        out.resolution = resolutionLabel(out.width, out.height);

        if (audioExtra) {
            out.audioCodec = mapAudioCodec(audioExtra.fourCC || audioExtra.FourCC);
            out.audioLayout = channelLayoutLabel(audioExtra.channels || audioExtra.channel);
            out.audioLang = String(audioExtra.language || audioExtra.lang || '').trim();
        }

        var hint = String(hintText || '');
        var hintUp = hint.toUpperCase();
        if (/\bDOLBY\s*VISION\b|\bDV\b/.test(hintUp) || /DOLBY.?VISION/i.test(hint)) {
            out.hdr = 'Dolby Vision';
        } else if (/\bHDR10\+?\b/.test(hintUp)) {
            out.hdr = /HDR10\+/.test(hintUp) ? 'HDR10+' : 'HDR10';
        } else if (/\bHLG\b/.test(hintUp)) {
            out.hdr = 'HLG';
        } else if (/\bHDR\b/.test(hintUp)) {
            out.hdr = 'HDR';
        }
        if (/\bATMOS\b/.test(hintUp)) { out.atmos = true; }
        if (/\bIMAX\b/.test(hintUp)) { out.imax = true; }

        /* Also sniff HDR-ish fields some firmwares may expose. */
        if (!out.hdr && videoExtra) {
            var hdrRaw = String(
                videoExtra.hdr || videoExtra.HDR || videoExtra.hdr_type ||
                videoExtra.transfer_characteristics || ''
            ).toLowerCase();
            if (hdrRaw.indexOf('dolby') >= 0 || hdrRaw.indexOf('dv') >= 0) {
                out.hdr = 'Dolby Vision';
            } else if (hdrRaw.indexOf('hlg') >= 0) {
                out.hdr = 'HLG';
            } else if (hdrRaw.indexOf('hdr10+') >= 0) {
                out.hdr = 'HDR10+';
            } else if (hdrRaw.indexOf('hdr') >= 0) {
                out.hdr = 'HDR';
            }
        }

        if (out.resolution) { out.badges.push(out.resolution); }
        else if (out.width && out.height) {
            out.badges.push(out.width + '×' + out.height);
        }
        if (out.videoCodec) { out.badges.push(out.videoCodec); }
        if (out.hdr) { out.badges.push(out.hdr); }
        if (out.imax) { out.badges.push('IMAX'); }
        if (out.atmos) {
            out.badges.push('Dolby Atmos');
        } else if (out.audioCodec) {
            var audioBadge = out.audioCodec;
            if (out.audioLayout) { audioBadge += ' · ' + out.audioLayout; }
            out.badges.push(audioBadge);
        } else if (out.audioLayout) {
            out.badges.push(out.audioLayout);
        }
        if (out.videoBitrate) { out.badges.push(out.videoBitrate); }

        return out;
    }

    return {
        init: init,
        play: play,
        stop: stop,
        pause: pause,
        resume: resume,
        togglePause: togglePause,
        isPaused: isPaused,
        getPosition: getPosition,
        getPlaybackToken: function () { return playbackToken; },
        getDuration: getDuration,
        seekTo: seekTo,
        isSeeking: function () { return !!nativeSeek; },
        setTimeUpdate: setTimeUpdate,
        setSubtitleHandler: setSubtitleHandler,
        cycleDisplayMode: cycleDisplayMode,
        currentModeLabel: currentModeLabel,
        setDisplayRect: setDisplayRect,
        clearDisplayRect: clearDisplayRect,
        getDisplayRect: getDisplayRect,
        getTracks: getTracks,
        useSubtitleInfo: useSubtitleInfo,
        waitForSubtitleInfo: function (ready) {
            if (!cancelHeader) { return false; }
            subtitleMenuReady = ready;
            return true;
        },
        getStreamQuality: getStreamQuality,
        selectAudioTrack: selectAudioTrack,
        selectSubtitleTrack: selectSubtitleTrack,
        setSubtitlesOff: setSubtitlesOff,
        applyPreferredTracks: applyPreferredTracks,
        suspend: suspend,
        restore: restore
    };
}());
