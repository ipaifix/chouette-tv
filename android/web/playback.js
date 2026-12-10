/* Android transport for the shared player controls. Native callbacks are scoped to one playback session. */
var ChouetteAndroidPlayer = typeof ChouettePlayback === 'undefined' ? null : (function () {
    'use strict';
    var token = null;
    var listener;
    var phase = 'IDLE';
    var info = {};
    var seeked;
    var rectangle = [0, 0, 1920, 1080];
    var fill = false;

    function setSurface(visible) {
        document.body.style.backgroundColor = visible ? 'transparent' : '';
    }

    function applyDisplay() {
        ChouettePlayback.display(rectangle[0], rectangle[1], rectangle[2], rectangle[3], fill);
    }

    function close() {
        if (token !== null) ChouettePlayback.stop(token);
        token = null;
        listener = seeked = null;
        phase = 'IDLE';
        info = {};
        setSurface(false);
    }

    return {
        open: function (session, address, options, onEvent) {
            token = session;
            listener = onEvent;
            phase = 'OPENING';
            info = {};
            setSurface(true);
            ChouettePlayback.start(session, address, options.userAgent || '', !!options.live);
        },
        event: function (session, name, snapshot) {
            if (session !== token) return;
            Object.assign(info, snapshot);
            if (name === 'playing') phase = 'PLAYING';
            else if (name === 'paused') phase = 'PAUSED';
            else if (name === 'ended' || name === 'error') {
                phase = 'IDLE';
                setSurface(false);
            }
            if (name === 'seeked' && seeked) {
                var callback = seeked;
                seeked = null;
                callback();
            }
            if (listener) listener(name);
        },
        close: close,
        pause: function () { phase = 'PAUSED'; ChouettePlayback.pause(token); },
        play: function () { ChouettePlayback.resume(token); },
        getState: function () { return phase; },
        getCurrentTime: function () { return info.position || 0; },
        getDuration: function () { return info.duration || 0; },
        isSeekable: function () { return !!info.seekable; },
        seekTo: function (milliseconds, callback) {
            seeked = callback;
            ChouettePlayback.seek(token, milliseconds);
        },
        setDisplayMethod: function (method) {
            fill = method === 'PLAYER_DISPLAY_MODE_FULL_SCREEN';
            applyDisplay();
        },
        setDisplayRect: function (x, y, width, height) {
            rectangle = [x, y, width, height];
            applyDisplay();
        },
        getTotalTrackInfo: function () { return info.tracks || []; },
        getCurrentStreamInfo: function () {
            return (info.tracks || []).filter(function (track) {
                return track.type === 'VIDEO' || (track.type === 'AUDIO' && track.index === info.audio) ||
                    (track.type === 'TEXT' && track.index === info.text);
            });
        },
        setSelectTrack: function (type, index) {
            var kind = type === 'AUDIO' ? 'audio' : 'text';
            info[kind] = index;
            ChouettePlayback.selectTrack(token, kind, index);
        },
        setSilentSubtitle: function (silent) {
            if (silent && info.text !== -1) {
                info.text = -1;
                ChouettePlayback.selectTrack(token, 'text', -1);
            }
        }
    };
})();
