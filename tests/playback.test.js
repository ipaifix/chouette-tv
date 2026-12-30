'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { frenchI18n } = require('./i18n-fixture');

function load(context, file) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'js', file), 'utf8'), context, { filename: file });
}

function timers() {
    const pending = new Map();
    let next = 0;
    return {
        setTimeout(fn, delay) { const id = ++next; pending.set(id, { fn, delay }); return id; },
        clearTimeout(id) { pending.delete(id); },
        setInterval() { return ++next; },
        clearInterval() {},
        flush(delay) {
            for (const [id, task] of [...pending]) {
                if (task.delay === delay) { pending.delete(id); task.fn(); }
            }
        }
    };
}

function avplayHarness() {
    const callbacks = [];
    const listeners = [];
    const statuses = [];
    const calls = { play: 0, stop: 0 };
    const avplay = {
        open() {}, close() {}, setDisplayRect() {}, setDisplayMethod() {}, setSilentSubtitle() {},
        stop() { calls.stop++; }, play() { calls.play++; },
        setListener(listener) { listeners.push(listener); },
        prepareAsync(ok, fail) { callbacks.push({ ok, fail }); },
        getCurrentTime() { return 0; }, getDuration() { return 120000; },
        getCurrentStreamInfo() { return []; }
    };
    const context = vm.createContext({ I18n: frenchI18n(),  ...timers(), webapis: { avplay }, window: { innerWidth: 1920, innerHeight: 1080 } });
    load(context, 'player.js');
    context.Player.init((...args) => statuses.push(args));
    return { ...context, avplay, callbacks, listeners, statuses, calls };
}

test('preferred tracks select interface audio without subtitles and original audio with interface subtitles', () => {
    const h = avplayHarness();
    const selected = [], silent = [];
    h.avplay.getTotalTrackInfo = () => [
        { type: 'AUDIO', index: 0, extra_info: '{"language":"fra"}' },
        { type: 'AUDIO', index: 1, extra_info: '{"language":"eng"}' },
        { type: 'TEXT', index: 2, extra_info: '{"track_lang":"fra"}' }
    ];
    h.avplay.setSelectTrack = (type, index) => selected.push([type, index]);
    h.avplay.setSilentSubtitle = value => silent.push(value);
    h.Player.applyPreferredTracks('fr', 'off');
    assert.deepEqual(selected, [['AUDIO', 0]]);
    assert.equal(silent.at(-1), true);
    selected.length = 0;
    h.Player.applyPreferredTracks('original', 'fr', 'en');
    assert.deepEqual(selected, [['AUDIO', 1], ['TEXT', 2]]);
    assert.equal(silent.at(-1), false);
    selected.length = 0;
    const result = h.Player.applyPreferredTracks('original', 'fr');
    assert.equal(result.originalUnknown, true);
    assert.deepEqual(selected, [['TEXT', 2]]);
});

test('AVPlay uses Full HD coordinates for full-screen video and preview at every viewport size', () => {
    const h = avplayHarness();
    const rectangles = [];
    h.avplay.setDisplayRect = (...rectangle) => rectangles.push(rectangle);
    for (const [width, height] of [[1280, 720], [1920, 1080], [3840, 2160], [7680, 4320]]) {
        h.window.innerWidth = width;
        h.window.innerHeight = height;
        h.Player.play('https://example.test/stream');
        assert.deepEqual(rectangles.at(-1), [0, 0, 1920, 1080]);
        h.Player.setDisplayRect(width / 2, height / 4, width / 4, height / 4);
        assert.deepEqual(rectangles.at(-1), [960, 270, 480, 270]);
        h.Player.clearDisplayRect();
        assert.deepEqual(rectangles.at(-1), [0, 0, 1920, 1080]);
    }
});

test('AVPlay ignores prepare and listener callbacks after a channel change', () => {
    const h = avplayHarness();
    h.Player.play('https://example.test/a');
    h.Player.play('https://example.test/b');
    h.callbacks[0].ok();
    h.callbacks[0].fail('old failure');
    const stops = h.calls.stop;
    h.listeners[0].onstreamcompleted();
    h.listeners[0].onerror('old error');
    assert.equal(h.calls.play, 0);
    assert.equal(h.calls.stop, stops);
    assert.deepEqual(h.statuses, []);
    h.callbacks[1].ok();
    assert.equal(h.calls.play, 1);
    assert.equal(h.statuses.at(-1)[0], 'playing');
});

test('screensaver follows playback, pause, background, errors and stale stream callbacks', () => {
    const h = avplayHarness(), states = [];
    h.webapis.appcommon = { AppCommonScreenSaverState: { SCREEN_SAVER_OFF: 0, SCREEN_SAVER_ON: 1 },
        setScreenSaver(state) { states.push(state); } };
    h.avplay.getState = () => 'PLAYING';
    h.avplay.pause = () => {};
    h.Player.play('https://example.test/first'); h.callbacks[0].ok();
    assert.equal(states.at(-1), 0);
    h.Player.suspend(); assert.equal(states.at(-1), 1);
    h.listeners[0].onbufferingcomplete(); assert.equal(states.at(-1), 1);
    h.Player.restore(); assert.equal(states.at(-1), 0);
    h.Player.pause(); assert.equal(states.at(-1), 1);
    h.avplay.getState = () => 'PAUSED';
    h.Player.resume(); assert.equal(states.at(-1), 0);
    h.listeners[0].onerror('failed'); assert.equal(states.at(-1), 1);
    h.Player.play('https://example.test/second');
    h.listeners[0].onbufferingcomplete(); assert.equal(states.at(-1), 1);
    h.callbacks[1].ok(); assert.equal(states.at(-1), 0);
    h.Player.stop(); assert.equal(states.at(-1), 1);
});

test('AVPlay cannot restart playback when preparation finishes after Stop', () => {
    const h = avplayHarness();
    h.Player.play('https://example.test/a');
    h.Player.stop();
    h.callbacks[0].ok();
    assert.equal(h.calls.play, 0);
    assert.deepEqual(h.statuses, []);
});

test('AVPlay reports asynchronous play failure and ignores obsolete seek completion', () => {
    const h = avplayHarness();
    h.Player.play('https://example.test/a');
    h.avplay.play = () => { throw new Error('decoder unavailable'); };
    assert.doesNotThrow(() => h.callbacks[0].ok());
    assert.deepEqual(h.statuses.at(-1), ['error', 'decoder unavailable']);
    let completeSeek;
    h.avplay.seekTo = (ms, ok) => { completeSeek = ok; };
    h.Player.seekTo(40);
    h.Player.stop();
    const count = h.statuses.length;
    completeSeek();
    assert.equal(h.statuses.length, count);
});

function html5Harness() {
    const scripts = [];
    const events = new Map();
    const video = {
        style: {}, paused: true, currentTime: 0, duration: 1800,
        addEventListener() {}, pause() {}, removeAttribute() {}, load() {},
        canPlayType() { return ''; }, play() { return Promise.resolve(); }
    };
    const document = {
        getElementById(id) { return id === 'html5-player' ? video : null; },
        createElement() { return {}; }, head: { appendChild(script) { scripts.push(script); } },
        addEventListener(name, fn) { events.set(name, fn); },
        removeEventListener(name, fn) { if (events.get(name) === fn) { events.delete(name); } }
    };
    const context = vm.createContext({ I18n: frenchI18n(),  ...timers(), document, window: {} });
    load(context, 'player.js');
    context.Player.init();
    return { Player: context.Player, window: context.window, video, scripts, events };
}

test('browser playback distinguishes network errors and refuses unavailable seek positions', () => {
    const { Player, video } = html5Harness();
    const statuses = [];
    Player.init((...args) => statuses.push(args));
    Player.play('https://example.test/film.mp4');
    video.seekable = { length: 1, start: () => 0, end: () => 30 };

    assert.equal(Player.seekTo(80), false);
    assert.equal(video.currentTime, 0);
    assert.deepEqual(statuses.at(-1), ['seek-unavailable']);
    assert.equal(Player.seekTo(25), true);
    assert.equal(video.currentTime, 25);

    video.error = { code: 2 };
    video.onerror();
    assert.deepEqual(statuses.at(-1), ['error', 'Erreur réseau']);
});

test('late hls.js load cannot attach the previous stream after a channel change', async () => {
    const h = html5Harness();
    const sources = [];
    function Hls() {}
    Hls.isSupported = () => true;
    Hls.Events = { ERROR: 'error' };
    Hls.prototype.loadSource = url => sources.push(url);
    Hls.prototype.attachMedia = Hls.prototype.on = function () {};
    h.Player.play('https://example.test/a.m3u8');
    h.Player.play('https://example.test/b.mp4');
    h.window.Hls = Hls;
    h.scripts[0].onload();
    await Promise.resolve();
    assert.deepEqual(sources, []);
    assert.equal(h.video.src, 'https://example.test/b.mp4');
});

test('fatal incompatible HLS codecs surface in the live preview', () => {
    const h = html5Harness();
    const placeholder = {};
    let onError;
    class Hls {
        on(event, handler) { onError = handler; }
        attachMedia() {}
        loadSource() {}
    }
    Hls.isSupported = () => true;
    Hls.Events = { ERROR: 'error' };
    h.window.Hls = Hls;
    const App = {
        $livePreviewPlaceholder: placeholder,
        setLivePreviewPlayingUi() {}, setLivePreviewLoadingUi() {}
    };
    load(vm.createContext({ App, I18n: frenchI18n() }), 'live-preview.js');
    App.livePreviewActive = true;
    h.Player.init(App.onLivePreviewPlayerStatus);
    h.Player.play('https://example.test/live.m3u8');

    onError('error', { fatal: true, type: 'mediaError', details: 'manifestIncompatibleCodecsError' });
    assert.equal(placeholder.textContent, 'Codecs incompatibles avec ce navigateur');
});

test('stopping a blocked HTML5 stream removes its gesture listeners', async () => {
    const h = html5Harness();
    h.video.play = () => Promise.reject({ name: 'NotAllowedError' });
    h.Player.play('https://example.test/a.mp4');
    await Promise.resolve();
    assert.equal(h.events.size, 2);
    h.Player.stop();
    assert.equal(h.events.size, 0);
});

test('late autoplay rejection cannot register gesture listeners after Stop', async () => {
    const h = html5Harness();
    let rejectPlay;
    h.video.play = () => new Promise((resolve, reject) => { rejectPlay = reject; });
    h.Player.play('https://example.test/a.mp4');
    h.Player.stop();
    rejectPlay({ name: 'NotAllowedError' });
    await Promise.resolve();
    assert.equal(h.events.size, 0);
});

function appHarness() {
    const clock = timers();
    const store = {};
    const App = {
        RESUME_MIN_SEC: 30, RESUME_END_RATIO: 0.95, RESUME_END_MARGIN_SEC: 60,
        CONTINUE_MAX: 100, uiState: 'watch', livePreviewActive: false,
        toast() {}, setVodBufferingUi() {}, bumpVodControls() {}, applyStoredTrackPrefs() {},
        showVodControls() {}, showVodPauseIndicator() {},
        playingItem() { return this.current; }, catalogItems() { return []; }
    };
    const Player = {
        token: 1, getPlaybackToken() { return this.token; },
        isPaused() { return false; }, getPosition() { return 0; }, getDuration() { return 0; },
        seekTo() {}
    };
    const context = vm.createContext({ I18n: frenchI18n(), 
        ...clock, App, Player,
        Storage: { KEYS: { resumeMap: 'resume' }, get(key) { return store[key]; }, set(key, value) { store[key] = value; } }
    });
    load(context, 'resume.js');
    load(context, 'playback.js');
    return { App, Player, context, clock };
}

test('live zapping wraps inside the selected category or favorite list', () => {
    const { App } = appHarness();
    const [one, two, three] = ['one', 'two', 'three'].map((url, index) => ({
        kind: 'live', url, categoryId: index === 1 ? 'other' : 'news'
    }));
    App.catalogItems = () => [one, two, three];
    App.listFavoriteChannels = () => [two, three];
    App.isGroupHeader = () => false;
    const played = [];
    App.playItem = (item, kind, opts) => {
        assert.equal(kind, 'live');
        assert.equal(opts.keepZapList, true);
        played.push(item.url);
        App.playingIndex = App.findZapIndexByUrl(item.url);
    };

    App.setLiveZapList(three);
    App.playingIndex = App.findZapIndexByUrl(three.url);
    App.zap(1);
    App.zap(-1);
    App.setLiveZapList(three, true);
    App.playingIndex = App.findZapIndexByUrl(three.url);
    App.zap(1);
    App.zap(-1);
    App.setLiveZapList(two);
    App.playingIndex = 0;
    App.zap(1);

    assert.deepEqual(played, ['one', 'three', 'two', 'three']);
});

test('delayed resume seek belongs only to the playback that scheduled it', () => {
    const { App, Player, clock } = appHarness();
    const seeks = [];
    App.current = { kind: 'vod', id: 'a' };
    App.pendingSeekSec = 500;
    Player.seekTo = sec => seeks.push(sec);
    App.onPlayerStatus('playing');
    App.current = { kind: 'vod', id: 'b' };
    Player.token++;
    clock.flush(200);
    assert.deepEqual(seeks, []);
    App.pendingSeekSec = 200;
    App.onPlayerStatus('playing');
    clock.flush(200);
    assert.deepEqual(seeks, [200]);
});

test('clicking the film timeline seeks and only a completed seek saves progress', () => {
    const { App, Player, context } = appHarness();
    const seeks = [], saved = [];
    let click;
    App.current = { kind: 'vod', id: 'demo' };
    App.$vodBar = {
        addEventListener(name, callback) { if (name === 'click') { click = callback; } },
        getBoundingClientRect: () => ({ left: 100, width: 400 })
    };
    Player.getDuration = () => 200;
    Player.seekTo = seconds => seeks.push(seconds);
    load(context, 'vod-controls.js');
    App.persistResumePosition = force => saved.push(force);

    click({ clientX: 400 });
    assert.deepEqual(seeks, [150]);
    assert.deepEqual(saved, []);
    App.onPlayerStatus('seek-unavailable');
    assert.deepEqual(saved, []);
    App.onPlayerStatus('seeked');
    assert.deepEqual(saved, [true]);
});

test('resume metadata follows the episode even when another series is active', () => {
    const { App } = appHarness();
    App.activeSeries = { seriesId: 'b', name: 'Series B' };
    App.catalogItems = () => [{ seriesId: 'a', name: 'Series A' }];
    const episode = { kind: 'episode', id: '1', seriesId: 'a', name: 'Episode A1' };
    const result = App.buildResumePayload(episode, 100, 1800, false);
    assert.equal(result.seriesId, 'a');
    assert.equal(result.seriesTitle, 'Series A');
});

test('series context callbacks cannot overwrite a newer series or consume its waiters', () => {
    const { App, context } = appHarness();
    const requests = [];
    context.Xtream = { getSeriesInfo(base, user, pass, sid, ok, fail) { requests.push({ sid, ok, fail }); } };
    App.xtreamCreds = {};
    load(context, 'vod-controls.js');
    const a = { kind: 'episode', id: 'a1', seriesId: 'a', seriesTitle: 'A' };
    const b = { kind: 'episode', id: 'b1', seriesId: 'b', seriesTitle: 'B' };
    const outcomes = [];
    App.ensureSeriesContextForEpisode(a, ok => outcomes.push(['a', ok]));
    App.ensureSeriesContextForEpisode(b, ok => outcomes.push(['b', ok]));
    App.ensureSeriesContextForEpisode(b, ok => outcomes.push(['b waiter', ok]));
    requests[0].ok([{ season: 1, episodes: [a] }]);
    assert.equal(App._seriesCtxLoading, 'b');
    assert.deepEqual(outcomes, [['a', false]]);
    requests[1].ok([{ season: 1, episodes: [b] }]);
    assert.equal(App.activeSeason.episodes[0].id, 'b1');
    assert.deepEqual(outcomes, [['a', false], ['b', true], ['b waiter', true]]);
});

test('next episode lookup never uses the playing index from another series', () => {
    const { App, context } = appHarness();
    load(context, 'vod-controls.js');
    App.activeSeason = {
        season: 1,
        episodes: [{ kind: 'episode', id: 'a1', url: 'a1' }, { kind: 'episode', id: 'a2', url: 'a2' }]
    };
    App.seriesSeasons = [App.activeSeason];
    App.playingIndex = 0;
    assert.equal(App.findNextEpisode({ kind: 'episode', id: 'b1', url: 'b1' }), null);
    assert.equal(App.findNextEpisode(App.activeSeason.episodes[0]).item.id, 'a2');
});

test('a completed film remains marked watched and leaves Continue watching', () => {
    const { App } = appHarness();
    App.current = { kind: 'vod', id: 'film', name: 'Film' };
    App.lastKnownPos = 119;
    App.lastKnownDur = 120;
    App.hideVodControls = App.hideVodPauseIndicator = function () {};
    App.onPlayerStatus('ended');
    const entry = App.getResumeEntry(App.current);
    assert.ok(entry);
    assert.equal(entry.done, true);
    assert.equal(entry.pos, 120);
    assert.equal(App.listContinueEntries('vod').length, 0);
});

test('cached catalog reconstructs playback credentials from settings', () => {
    let bootError = '';
    const App = {
        normalizeCatalog: value => ({
            live: value.live, vod: value.vod, series: value.series,
            base: '', username: '', password: '', epgUrl: ''
        }),
        xtreamFromStorage: () => ({ server: 'https://provider.test', user: 'alice', pass: 'secret' }),
        catalogItems(type) { return this.catalog[type].items; },
        isGroupHeader: () => false,
        rebuildCatalogIndexes() {}, loadPersistedMenuExpanded() {}, setContentType() {},
        rebuildZapList() {}, stopResumeSaveLoop() {}, setExclusiveOverlays() {},
        useTypeMenu: () => true, openTypes() {}, rememberMenu() {},
        $list: { classList: { remove() {} } },
        toast(message) { bootError = message; }, showSettings() {}
    };
    const context = vm.createContext({ I18n: frenchI18n(),  App, Player: { stop() {} }, setTimeout() {}, clearTimeout() {} });
    load(context, 'playback.js');
    const ok = App.startFromCatalog({
        live: { categories: [], items: [{ kind: 'live', name: 'One', url: 'https://stream.test' }] },
        vod: { categories: [], items: [] }, series: { categories: [], items: [] }
    });
    assert.equal(ok, true, bootError);
    assert.equal(App.xtreamCreds.base, 'https://provider.test');
    assert.equal(App.xtreamCreds.username, 'alice');
    assert.equal(App.xtreamCreds.password, 'secret');
});

test('an exact subtitle selection distinguishes tracks sharing a language and unnamed tracks', () => {
    const h = avplayHarness();
    const selected = [];
    h.avplay.getTotalTrackInfo = () => [
        { type: 'TEXT', index: 3, extra_info: '{"track_lang":"fra"}' },
        { type: 'TEXT', index: 4, extra_info: '{"track_lang":"fra"}' },
        { type: 'TEXT', index: 5 }
    ];
    h.avplay.setSelectTrack = (type, index) => selected.push([type, index]);
    for (const pref of [{ index: 4, lang: 'fra' }, { index: 5, lang: '' }, { index: 5, lang: 'fra' }]) {
        assert.equal(h.Player.applyPreferredTracks('', pref).text, true);
    }
    assert.deepEqual(selected, [['TEXT', 4], ['TEXT', 5], ['TEXT', 3]]);
});

test('AVPlay exposes subtitle languages and titles instead of repeated text/plain codec labels', () => {
    const h = avplayHarness();
    h.avplay.getTotalTrackInfo = () => [
        { type: 'VIDEO', index: 0 },
        { type: 'AUDIO', index: 1, extra_info: '{"language":"fre","channels":6}' },
        { type: 'TEXT', index: 5, extra_info: '{"fourCC":"text/plain","track_lang":"und","subtitle_lang":"fra","track_name":"Forcés"}' },
        { type: 'TEXT', index: 6, extra_info: { fourCC: 'text/plain', tags: { language: 'eng', title: 'SDH' } } },
        { type: 'TEXT', index: 7, extra_info: '{"fourCC":"text/plain","track_lang":""}' }
    ];
    const tracks = h.Player.getTracks();
    assert.match(tracks.text[0].label, /fra.*Forcés/);
    assert.match(tracks.text[1].label, /eng.*SDH/);
    assert.equal(tracks.text[2].label, 'Sous-titres 3');
    assert.equal(tracks.text[2].lang, '');
    assert.equal(tracks.text[2].index, 7);
    assert.equal(tracks.audio[0].lang, 'fre');
});

test('Samsung metadata fallback numbers unknown tracks without changing AVPlay indices or inventing languages', () => {
    const h = avplayHarness();
    h.avplay.getTotalTrackInfo = () => [5, 6, 8].map(index => ({
        type: 'TEXT', index, extra_info: '{"fourCC":"text/plain"}'
    }));
    const rows = h.Player.getTracks().text;
    assert.deepEqual(Array.from(rows, r => r.label), ['Sous-titres 1', 'Sous-titres 2', 'Sous-titres 3']);
    const source = { kind: 'episode', subtitleTracks: [{ language: 'deu' }] };
    h.Player.useSubtitleInfo(rows, source, assert.fail);
    source.subtitleTracks = [{ language: 'fra' }, { language: 'fra' }, { language: 'eng' }];
    let updates = 0;
    h.Player.useSubtitleInfo(rows, source, () => { updates++; });
    assert.equal(updates, 1);
    const updated = h.Player.getTracks().text;
    assert.notEqual(updated[0].label, updated[1].label);
    assert.deepEqual(Array.from(updated, t => [t.index, t.lang]), [[5,'fra'],[6,'fra'],[8,'eng']]);
    h.Player.stop();
    assert.equal(h.Player.getTracks().text[0].lang, '');
});

test('Matroska header parsing reads only complete subtitle entries and prefers BCP 47 tags', () => {
    const h = vm.createContext({ Uint8Array });
    load(h, 'track-metadata.js');
    function element(hex, bytes) {
        const payload = Buffer.from(bytes);
        assert.ok(payload.length < 127);
        return Buffer.concat([Buffer.from(hex, 'hex'), Buffer.from([128 + payload.length]), payload]);
    }
    const audio = element('ae', element('83', [2]));
    const fr = element('ae', Buffer.concat([element('83', [17]), element('22b59c', 'fre'),
        element('536e', 'Français forcés'), element('22b59d', 'fr-FR')]));
    const en = element('ae', Buffer.concat([element('83', [17]), element('22b59c', 'eng')]));
    const tracks = element('1654ae6b', Buffer.concat([audio, fr, en]));
    const data = Buffer.concat([element('1a45dfa3', []), Buffer.from('1853806701ffffffffffffff', 'hex'), tracks]);
    const read = bytes => JSON.parse(JSON.stringify(h.TrackMetadata.matroska(bytes)));
    assert.deepEqual(read(data), [{ type: 17, language: 'fr-FR', title: 'Français forcés' },
        { type: 17, language: 'eng', title: '' }]);
    assert.deepEqual(read(data.subarray(0, -1)), []);
    assert.deepEqual(read(Buffer.alloc(65537)), []);
    assert.deepEqual(read(Buffer.from('not a Matroska stream')), []);
});

test('AVPlay cancels Matroska metadata lookups when playback changes and ignores stale callbacks', () => {
    const h = avplayHarness();
    const requests = [];
    let cancelled = 0, updates = 0;
    h.avplay.getTotalTrackInfo = () => [{ type: 'TEXT', index: 4, extra_info: '{"fourCC":"text/plain"}' }];
    const context = vm.createContext({ ...timers(), I18n: frenchI18n(), webapis: { avplay: h.avplay },
        window: { innerWidth: 1280, innerHeight: 720 },
        TrackMetadata: { readHeader(url, done) { requests.push(done); return () => cancelled++; } } });
    load(context, 'player.js');
    const player = context.Player;
    player.init();
    function openMenu(kind) {
        player.useSubtitleInfo(player.getTracks().text, { kind }, () => { updates++; });
    }
    player.play('https://example.test/film.mkv');
    openMenu('live');
    assert.equal(requests.length, 0);
    openMenu('vod');
    openMenu('vod');
    assert.equal(requests.length, 1);
    player.play('https://example.test/next.mkv');
    assert.equal(cancelled, 1);
    requests[0]([{ language: 'eng', title: 'SDH' }]);
    assert.equal(updates, 0);
    openMenu('episode');
    let ready = 0;
    assert.equal(player.waitForSubtitleInfo(() => { ready++; }), true);
    requests[1]([{ language: 'fra', title: 'Forcés' }]);
    assert.equal(updates, 1);
    assert.equal(ready, 1);
    assert.equal(player.waitForSubtitleInfo(assert.fail), false);
    assert.match(player.getTracks().text[0].label, /fra.*Forcés/);
    assert.equal(player.getTracks().text[0].index, 4);
    player.stop();
});

test('a provider ignoring byte ranges is stopped as soon as the response headers arrive', () => {
    let xhr;
    const context = vm.createContext({ XMLHttpRequest: class {
        constructor() { xhr = this; }
        open(method, url) { assert.equal(method, 'GET'); }
        setRequestHeader(k, v) { assert.equal(k, 'Range'); assert.equal(v, 'bytes=0-65535'); }
        abort() { this.cancelled = true; }
        send() { this.status = 200; this.readyState = 2; this.onreadystatechange(); }
    } });
    load(context, 'track-metadata.js');
    let fallback;
    context.TrackMetadata.readHeader('https://example.test/demo.mkv', tracks => { fallback = tracks.length; });
    xhr.onloadend();
    assert.equal(fallback, 0);
    assert.equal(xhr.cancelled, true);
});
