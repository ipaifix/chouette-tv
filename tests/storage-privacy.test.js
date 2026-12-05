'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '../app/js', name), 'utf8');

function storageHarness({ files = new Map(), values = {}, preferences = {}, delayed = false, denied = false } = {}) {
    const local = new Map(Object.entries(values)), prefs = new Map(Object.entries(preferences));
    const accesses = [], pending = [];
    const missing = () => Object.assign(new Error('Missing'), { name: 'NotFoundError' });
    function file(fullPath) {
        return { fullPath, readAsText(done) { done(files.get(fullPath)); }, openStream(mode, done) {
            const open = () => done({ write(value) { files.set(fullPath, value); }, close() {} });
            if (delayed) { pending.push(open); } else { open(); }
        } };
    }
    const ctx = vm.createContext({ setTimeout, clearTimeout,
        window: { localStorage: {
            get length() { return local.size; }, key(i) { return [...local.keys()][i]; },
            getItem(k) { return local.get(k) || null; }, setItem(k, v) { local.set(k, v); }, removeItem(k) { local.delete(k); }
        } },
        tizen: { preference: {
            getValue(k) { return prefs.get(k); }, setValue(k, v) { prefs.set(k, v); },
            exists(k) { return prefs.has(k); }, remove(k) { prefs.delete(k); },
            getAll() { return [...prefs.keys()].map(key => ({ key })); }
        }, filesystem: { resolve(name, done, fail) {
            accesses.push(name);
            if (denied) { fail(Object.assign(new Error(), { name: 'SecurityError' })); return; }
            if (name === 'wgt-private' || name === 'documents') {
                done({ fullPath: name, resolve(base) {
                    if (!files.has(name + '/' + base)) { throw missing(); }
                    return file(name + '/' + base);
                }, createFile(base) { files.set(name + '/' + base, ''); return file(name + '/' + base); },
                deleteFile(fullPath, ok) { files.delete(fullPath); ok(); } });
            } else if (files.has(name)) { done(file(name)); } else { fail(missing()); }
        } } }
    });
    vm.runInContext(source('storage.js'), ctx);
    return { ...ctx, files, local, prefs, accesses, pending };
}

test('fresh install never restores credentials left in shared documents', () => {
    const h = storageHarness({ files: new Map([['documents/chouette-tv-settings.json',
        JSON.stringify({ 'chouette-tv.xtreamPass': 'old-private-password' })]]) });
    h.Storage.hydrate(() => {});
    assert.equal(h.Storage.get(h.Storage.KEYS.xtreamPass), '');
    assert.ok(h.accesses.every(name => name.startsWith('wgt-private/')));
});

test('settings persist in private files and remain available after an application restart', () => {
    const h = storageHarness();
    h.Storage.set(h.Storage.KEYS.xtreamUser, 'demo'); h.Storage.flush();
    assert.ok(h.files.has('wgt-private/chouette-tv-settings.json'));
    assert.ok(h.accesses.every(name => name === 'wgt-private'));
    const restarted = storageHarness({ files: h.files });
    restarted.Storage.hydrate(() => {});
    assert.equal(restarted.Storage.get(restarted.Storage.KEYS.xtreamUser), 'demo');
});

test('complete reset removes all owned profiles, preferences, caches and old shared files, preserving other apps', async () => {
    const h = storageHarness({ values: { 'chouette-tv.xtreamPass': 'secret',
        'chouette-tv.profile.unregistered.favChannels': '[]', 'other.xtreamPass': 'keep' },
    preferences: { 'chouette-tv.custom': 'private', 'other.custom': 'keep' },
    files: new Map(['wgt-private', 'documents'].flatMap(root => [
        [root + '/chouette-tv-settings.json', 'secret'], [root + '/chouette-tv-catalog.jsonl', 'private'],
        [root + '/chouette-tv-catalog.pending.jsonl', 'partial'], [root + '/other-settings.json', 'keep']
    ])) });
    assert.equal(await new Promise(done => h.Storage.clearAll(done)), true);
    assert.deepEqual([...h.local], [['other.xtreamPass', 'keep']]);
    assert.deepEqual([...h.prefs], [['other.custom', 'keep']]);
    assert.equal(h.files.size, 2);
    h.Storage.set(h.Storage.KEYS.xtreamPass, 'late callback'); h.Storage.flush();
    assert.equal(h.local.has('chouette-tv.xtreamPass'), false);
    assert.equal(h.Storage.get(h.Storage.KEYS.xtreamPass), '');
});

test('reset waits for an in-flight settings write before deleting its result', async () => {
    const h = storageHarness({ delayed: true });
    h.Storage.set(h.Storage.KEYS.xtreamPass, 'old-secret'); h.Storage.flush();
    let completed = false;
    const reset = new Promise(done => h.Storage.clearAll(ok => { completed = true; done(ok); }));
    assert.equal(completed, false);
    h.pending.shift()();
    assert.equal(await reset, true);
    assert.equal(h.files.size, 0);
});

test('reset reports a filesystem access failure instead of claiming complete erasure', async () => {
    const h = storageHarness({ denied: true });
    assert.equal(await new Promise(done => h.Storage.clearAll(done)), false);
});

test('network loss stays visible until recovery, including gateway events and foreground checks', () => {
    const events = {}, documentEvents = {}, notices = [];
    let connected = true, listener, hidden = true, removed;
    const network = { NetworkState: { GATEWAY_DISCONNECTED: 5, GATEWAY_CONNECTED: 4 },
        isConnectedToGateway() { return connected; }, addNetworkStateChangeListener(cb) { listener = cb; return 12; },
        removeNetworkStateChangeListener(id) { removed = id; } };
    const ctx = vm.createContext({
        I18n: { t: text => text },
        App: { toast: text => notices.push(text) }, webapis: { network },
        window: { addEventListener(name, cb) { events[name] = cb; } },
        document: { hidden: false, addEventListener(name, cb) { documentEvents[name] = cb; },
            getElementById() { return { classList: { toggle(name, value) { hidden = value; } } }; } } });
    vm.runInContext(source('boot.js'), ctx);
    ctx.App.startNetworkMonitor(); assert.equal(hidden, true);
    listener(5); assert.equal(hidden, false); listener(5); assert.equal(notices.length, 0);
    listener(4); assert.equal(hidden, true); assert.equal(notices.length, 1);
    connected = false; documentEvents.visibilitychange(); assert.equal(hidden, false);
    events.unload(); assert.equal(removed, 12);
});
