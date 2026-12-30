'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { frenchI18n } = require('./i18n-fixture');

const source = name => fs.readFileSync(path.join(__dirname, '../app/js', name), 'utf8');
function settings(saved = {}) {
    const values = { ...saved };
    const calls = [];
    const input = value => ({ value: value || '' });
    const App = {
        $settingXtreamServer: input(values.xtreamServer),
        $settingXtreamUser: input(values.xtreamUser),
        $settingXtreamPass: input(''), $settingUrl: input(''), $settingEpg: input(''),
        toast: message => calls.push(['toast', message]),
        refreshCatalogFromServer: opts => { calls.push(['load']); opts.onSettled(); opts.onLoaded({}); },
        catalogSourceFingerprint: () => 'source',
        onCatalogRefreshDone: () => {}
    };
    const Storage = {
        KEYS: new Proxy({}, { get: (_, key) => key }),
        get: key => values[key] || '',
        set: (key, value) => { values[key] = value; calls.push(['set', key]); },
        flush: () => calls.push(['flush'])
    };
    const ctx = vm.createContext({ I18n: frenchI18n(),  App, Storage });
    vm.runInContext(source('xtream.js'), ctx);
    vm.runInContext(source('settings-ui.js'), ctx);
    App.hideSettings = () => calls.push(['hide']);
    return { App, values, calls };
}

test('blank password retains the existing password for the same account', () => {
    const { App, values, calls } = settings({ xtreamServer: 'https://old.example', xtreamUser: 'old', xtreamPass: 'old-secret' });
    App.saveSettings();
    assert.equal(values.xtreamPass, 'old-secret');
    assert.ok(calls.some(c => c[0] === 'load'));
});

test('changing account requires its password before any persistence or request', () => {
    const { App, values, calls } = settings({ xtreamServer: 'https://old.example', xtreamUser: 'old', xtreamPass: 'old-secret' });
    App.$settingXtreamServer.value = 'https://new.example';
    App.$settingXtreamUser.value = 'new';
    App.saveSettings();
    assert.equal(values.xtreamServer, 'https://old.example');
    assert.deepEqual(calls.map(c => c[0]), ['toast']);
});

test('importing get.php credentials uses one complete account', () => {
    const { App, values } = settings({ xtreamServer: 'https://old.example', xtreamUser: 'old', xtreamPass: 'old-secret' });
    App.$settingXtreamServer.value = '';
    App.$settingXtreamUser.value = '';
    App.$settingUrl.value = 'https://new.example/get.php?username=new&password=new-secret';
    App.saveSettings();
    assert.equal(values.xtreamServer, 'https://new.example');
    assert.equal(values.xtreamUser, 'new');
    assert.equal(values.xtreamPass, 'new-secret');
});

test('switching to a plain M3U clears the previous account password', () => {
    const { App, values } = settings({ xtreamServer: 'https://old.example', xtreamUser: 'old', xtreamPass: 'old-secret' });
    App.settingsSourceKind = 'm3u';
    App.$settingUrl.value = 'https://new.example/list.m3u';
    App.saveSettings();
    assert.equal(values.xtreamPass, '');
    assert.equal(values.xtreamServer, '');
    assert.equal(values.playlistUrl, 'https://new.example/list.m3u');
});

test('a partial account is not mixed with credentials from another playlist', () => {
    const { App, calls } = settings();
    App.$settingXtreamServer.value = 'https://first.example';
    App.$settingUrl.value = 'https://second.example/get.php?username=second&password=secret';
    App.saveSettings();
    assert.deepEqual(calls.map(c => c[0]), ['toast']);
});

test('invalid URL schemes are rejected before persisting', () => {
    const { App, calls } = settings();
    App.$settingUrl.value = 'file:///etc/passwd';
    App.saveSettings();
    assert.deepEqual(calls.map(c => c[0]), ['toast']);
});

function boot(xtream) {
    const timers = [];
    const callbacks = [];
    const applied = [];
    let fingerprint = 'source-a';
    let refreshes = 0;
    const App = {
        catalogSourceFingerprint: () => fingerprint,
        startFromCatalog: cat => { applied.push(cat); return true; }
    };
    const ctx = vm.createContext({ I18n: frenchI18n(),
        App, Xtream: xtream, Storage: { KEYS: { playlistUrl: 'playlistUrl' },
            get: () => '', loadCatalogCache: cb => callbacks.push(cb) },
        window: { addEventListener() {} },
        setTimeout: cb => timers.push(cb)
    });
    vm.runInContext(source('boot.js'), ctx);
    if (!xtream) {
        App.refreshCatalogFromServer = () => { App.catalogLoadGen++; refreshes++; };
    }
    return { App, callbacks, applied, setSource: s => { fingerprint = s; },
        drain: () => { while (timers.length) timers.shift()(); },
        refreshes: () => refreshes };
}
const catalog = () => ({ live: { items: [{ name: 'Demo', url: 'https://example.test/live.ts' }], categories: [] } });

test('a cold Xtream refresh opens the navigation as soon as Live arrives and updates in place', () => {
    let progress, done, finalSoft;
    const updates = [];
    const { App, callbacks, applied, drain } = boot({
        liveFormat: () => 'ts',
        load(server, user, pass, options, onDone) {
            progress = options.onProgress;
            done = onDone;
        }
    });
    App.uiState = 'loading';
    App.xtreamFromStorage = () => ({ server: 'https://example.test', user: 'demo', pass: 'demo' });
    App.hasCatalogContent = () => applied.length > 0;
    App.applyCatalogSoft = cat => updates.push(cat);
    App.onCatalogRefreshDone = (_, cat, opts) => { finalSoft = opts.soft; };
    App.loadPlaylist({ fromBoot: true });
    callbacks[0](null);
    drain();

    const liveFirst = { ...catalog(), vod: { items: [] }, series: { items: [] } };
    progress(liveFirst);
    assert.deepEqual(applied, [liveFirst]);
    assert.equal(App.catalogRequestActive, true);

    const ready = { ...liveFirst, vod: { items: [{ name: 'Film démo' }] } };
    progress(ready);
    assert.deepEqual(updates, [ready]);
    done(ready);
    assert.deepEqual(applied, [liveFirst]);
    assert.equal(finalSoft, true);
    assert.equal(App.catalogRequestActive, false);
});

test('valid boot cache displays without an automatic network refresh', () => {
    const b = boot();
    b.App.loadPlaylist({ fromBoot: true });
    b.callbacks[0]({ fingerprint: 'source-a', savedAt: Date.now(), catalog: catalog() });
    b.drain();
    assert.equal(b.applied.length, 1);
    assert.equal(b.refreshes(), 0);
});

test('legacy and expired caches remain visible during a background refresh', () => {
    for (const savedAt of [undefined, Date.now() - 86400001]) {
        const b = boot();
        b.App.loadPlaylist({ fromBoot: true });
        b.callbacks[0]({ fingerprint: 'source-a', savedAt, catalog: catalog() });
        b.drain();
        assert.equal(b.applied.length, 1);
        assert.equal(b.refreshes(), 1);
    }
});

test('boot cache cannot overwrite a later settings reload', () => {
    const b = boot();
    b.App.loadPlaylist({ fromBoot: true });
    b.App.loadPlaylist();
    b.callbacks[0]({ fingerprint: 'source-a', catalog: catalog() });
    b.drain();
    assert.equal(b.applied.length, 0);
    assert.equal(b.refreshes(), 1);
});

test('a changed source invalidates the deferred boot cache', () => {
    const b = boot();
    b.App.loadPlaylist({ fromBoot: true });
    b.callbacks[0]({ fingerprint: 'source-a', catalog: catalog() });
    b.setSource('source-b');
    b.drain();
    assert.equal(b.applied.length, 0);
});

test('malformed cached items trigger a network recovery', () => {
    const b = boot();
    b.App.loadPlaylist({ fromBoot: true });
    b.callbacks[0]({ fingerprint: 'source-a', catalog: { live: { items: [null], categories: [] } } });
    b.drain();
    assert.equal(b.applied.length, 0);
    assert.equal(b.refreshes(), 1);
});

test('failure to render a valid cache triggers a network recovery', () => {
    const b = boot();
    b.App.startFromCatalog = () => false;
    b.App.loadPlaylist({ fromBoot: true });
    b.callbacks[0]({ fingerprint: 'source-a', catalog: catalog() });
    b.drain();
    assert.equal(b.refreshes(), 1);
});

test('a soft partial refresh preserves only unavailable catalog sections', () => {
    const b = boot();
    b.App.normalizeCatalog = value => ({
        live: value.live || { items: [], categories: [] },
        vod: value.vod || { items: [], categories: [] },
        series: value.series || { items: [], categories: [] },
        partialTypes: value.partialTypes ? Array.from(value.partialTypes) : []
    });
    const previous = {
        live: { items: [{ id: 'old-live' }], categories: [] },
        vod: { items: [{ id: 'old-vod' }], categories: [] },
        series: { items: [{ id: 'old-series' }], categories: [] }
    };
    const incoming = {
        live: { items: [{ id: 'new-live' }], categories: [] },
        vod: { items: [], categories: [] },
        series: { items: [{ id: 'new-series' }], categories: [] },
        partialTypes: ['vod']
    };
    const merged = b.App.mergePartialCatalog(incoming, previous);
    assert.equal(merged.live.items[0].id, 'new-live');
    assert.equal(merged.vod.items[0].id, 'old-vod');
    assert.equal(merged.series.items[0].id, 'new-series');
});

test('the Samsung WebAPI library loads before AVPlay detection in the bundle', () => {
    const html = fs.readFileSync(path.join(__dirname, '../app/index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]);
    assert.ok(scripts.includes('$WEBAPIS/webapis/webapis.js'));
    assert.ok(scripts.indexOf('$WEBAPIS/webapis/webapis.js') < scripts.indexOf('js/app.bundle.js'));
});

test('changing language refreshes labels without reload and keeps focus on the language button', () => {
    let reloads = 0;
    const el = () => ({ textContent: '', classList: { add() {}, remove() {} }, scrollIntoView() {} });
    const lang = el();
    const App = {
        $settingLang: lang,
        settingsFocusables: [el(), el(), lang],
        settingsFocus: 0,
        uiState: 'settings'
    };
    const Storage = { KEYS: { uiLang: 'uiLang' }, get: () => '', set() {}, flush() {} };
    const window = { location: { reload() { reloads++; } } };
    const I18n = frenchI18n();
    const ctx = vm.createContext({ App, Storage, window, I18n });
    vm.runInContext(source('settings-ui.js'), ctx);
    App.setSettingsFocus = i => { App.settingsFocus = i; };

    assert.equal(I18n.lang(), 'fr');
    App.cycleLanguage();
    assert.equal(reloads, 0);
    assert.equal(I18n.lang(), 'en');
    assert.equal(App.settingsFocus, 2);
    assert.match(lang.textContent, /English|Language|Langue/);
});

test('catalog refresh defaults to 24 hours and honors each duration boundary', () => {
    let setting = '';
    const ctx = { window: { addEventListener() {} }, Storage: { KEYS: {}, get: () => setting } };
    vm.runInNewContext(source('boot.js'), ctx);
    for (const [choice, days] of [['', 1], ['24h', 1], ['7d', 7], ['30d', 30]]) {
        setting = choice;
        const deadline = 1000 + days * 86400000;
        assert.equal(ctx.App.catalogRefreshDue(1000, true, deadline - 1), false);
        assert.equal(ctx.App.catalogRefreshDue(1000, false, deadline), true);
    }
    setting = 'startup';
    assert.equal(ctx.App.catalogRefreshDue(1000, true, 1001), true);
    assert.equal(ctx.App.catalogRefreshDue(1000, false, 1001), false);
});

test('background refresh leaves the catalog usable and avoids overlapping requests', () => {
    const b = boot();
    b.App.catalogAvailable = true;
    b.App.catalogRequestActive = true;
    b.App.maybeRefreshCatalog(true);
    b.App.catalogRequestActive = false;
    b.App.networkOnline = false;
    b.App.maybeRefreshCatalog(true);
    assert.equal(b.refreshes(), 0);
    b.App.networkOnline = true;
    let request;
    b.App.refreshCatalogFromServer = options => { request = options; };
    b.App.maybeRefreshCatalog(true);
    assert.equal(request.soft, true);
    assert.equal(b.App.catalogAvailable, true);
});

test('restoring an expired cache preserves its age', () => {
    const b = boot();
    b.App.loadPlaylist({ fromBoot: true });
    b.callbacks[0]({ fingerprint: 'source-a', savedAt: 1000, catalog: catalog() });
    b.drain();
    assert.equal(b.App.catalogSavedAt, 1000);
});
