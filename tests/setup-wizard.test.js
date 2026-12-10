'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { frenchI18n } = require('./i18n-fixture');

const source = name => fs.readFileSync(path.join(__dirname, '../app/js', name), 'utf8');

function persistHarness(saved = {}) {
    const values = { ...saved };
    const calls = [];
    const App = {
        toast: message => calls.push(['toast', message])
    };
    const Storage = {
        KEYS: new Proxy({}, { get: (_, key) => key }),
        get: key => values[key] || '',
        set: (key, value) => { values[key] = value; calls.push(['set', key, value]); },
        flush: () => calls.push(['flush'])
    };
    const ctx = vm.createContext({ I18n: frenchI18n(), App, Storage });
    vm.runInContext(source('xtream.js'), ctx);
    vm.runInContext(source('settings-ui.js'), ctx);
    return { App, values, calls };
}

function wizardHarness(opts = {}) {
    const values = {};
    const calls = [];
    const webapis = opts.webapis;
    const App = {
        KEY: { UP: 38, DOWN: 40, LEFT: 37, RIGHT: 39, ENTER: 13, RETURN: 10009, ESC: 27 },
        toast: message => calls.push(['toast', message]),
        catalogSourceFingerprint: () => values.playlistUrl || '',
        setExclusiveOverlays: keep => calls.push(['overlays', keep]),
        showExit: () => calls.push(['exit']),
        hasCatalogContent: () => false,
        playingItem: () => null,
        $setupWizard: { classList: { add() {}, remove() {} } },
        $wizardTitle: { textContent: '' },
        $wizardHint: { textContent: '' },
        $wizardBody: {
            innerHTML: '',
            querySelector() { return null; },
            appendChild() {},
            querySelectorAll() { return []; }
        }
    };
    const Storage = {
        KEYS: new Proxy({}, { get: (_, key) => key }),
        get: key => values[key] || '',
        set: (key, value) => { values[key] = value; },
        flush: () => calls.push(['flush'])
    };
    const documentStub = {
        createElement(tag) {
            const el = {
                tagName: String(tag).toUpperCase(),
                className: '',
                classList: {
                    _items: new Set(),
                    add(name) { this._items.add(name); el.className = [...this._items].join(' '); },
                    remove(name) { this._items.delete(name); el.className = [...this._items].join(' '); },
                    contains(name) { return this._items.has(name); },
                    toggle(name, on) {
                        if (on) { this.add(name); } else { this.remove(name); }
                    }
                },
                style: {},
                children: [],
                value: '',
                textContent: '',
                type: 'button',
                readOnly: false,
                autocomplete: '',
                id: '',
                placeholder: '',
                setAttribute() {},
                getAttribute() { return null; },
                addEventListener() {},
                appendChild(child) { this.children.push(child); return child; },
                querySelector() { return null; },
                focus() {},
                blur() {},
                select() {},
                click() {},
                scrollIntoView() {}
            };
            return el;
        }
    };
    const ctx = vm.createContext({
        I18n: frenchI18n(),
        App,
        Storage,
        document: documentStub,
        webapis,
        window: { addEventListener() {} }
    });
    vm.runInContext(source('xtream.js'), ctx);
    vm.runInContext(source('settings-ui.js'), ctx);
    vm.runInContext(source('setup-wizard.js'), ctx);
    vm.runInContext(source('boot.js'), ctx);
    App.refreshCatalogFromServer = () => calls.push(['load']);
    return { App: ctx.App, values, calls, Storage };
}

test('suggestedViewerName always suggests Athéna', () => {
    const { App } = wizardHarness({
        webapis: { network: { getTVName: () => 'Salon' } }
    });
    assert.equal(App.suggestedViewerName(), 'Athéna');
});

test('suggestedViewerName suggests Athéna without webapis', () => {
    const { App } = wizardHarness();
    assert.equal(App.suggestedViewerName(), 'Athéna');
});

test('persistSourceConfig xtream clears playlist fields', () => {
    const { App, values } = persistHarness({
        playlistUrl: 'https://old.example/list.m3u',
        epgUrl: 'https://old.example/epg.xml'
    });
    assert.equal(App.persistSourceConfig({
        kind: 'xtream',
        server: 'https://iptv.example',
        user: 'demo',
        pass: 'secret'
    }), true);
    assert.equal(values.xtreamServer, 'https://iptv.example');
    assert.equal(values.xtreamUser, 'demo');
    assert.equal(values.xtreamPass, 'secret');
    assert.equal(values.playlistUrl, '');
    assert.equal(values.epgUrl, '');
});

test('persistSourceConfig m3u clears previous Xtream credentials', () => {
    const { App, values } = persistHarness({
        xtreamServer: 'https://old.example',
        xtreamUser: 'old',
        xtreamPass: 'old-secret'
    });
    assert.equal(App.persistSourceConfig({
        kind: 'm3u',
        m3u: 'https://new.example/list.m3u',
        epg: 'https://new.example/guide.xml'
    }), true);
    assert.equal(values.xtreamServer, '');
    assert.equal(values.xtreamUser, '');
    assert.equal(values.xtreamPass, '');
    assert.equal(values.playlistUrl, 'https://new.example/list.m3u');
    assert.equal(values.epgUrl, 'https://new.example/guide.xml');
});

test('persistSourceConfig dryRun validates without writing', () => {
    const { App, values, calls } = persistHarness();
    assert.equal(App.persistSourceConfig({
        kind: 'xtream',
        server: 'https://iptv.example',
        user: 'demo',
        pass: 'secret',
        dryRun: true
    }), true);
    assert.equal(values.xtreamServer, undefined);
    assert.ok(!calls.some(c => c[0] === 'set'));
});

test('wizard Back on the language step opens quit confirmation', () => {
    const { App, calls } = wizardHarness();
    App.showSetupWizard();
    assert.equal(App.uiState, 'wizard');
    assert.equal(App.wizardStep, 'lang');
    App.wizardGoBack();
    assert.ok(calls.some(c => c[0] === 'exit'));
});

test('wizard Back walks kind → lang without quitting', () => {
    const { App, calls } = wizardHarness();
    App.showSetupWizard();
    App.wizardStep = 'kind';
    App.renderWizardStep();
    App.wizardGoBack();
    assert.equal(App.wizardStep, 'lang');
    assert.ok(!calls.some(c => c[0] === 'exit'));
});

test('finishing initial setup shows only the loading surface before requesting the catalogue', () => {
    const { App, calls, values } = wizardHarness();
    App.showSetupWizard();
    App.wizardKind = 'm3u';
    App.wizardDraft.m3u = 'https://example.test/playlist.m3u';
    App.wizardDraft.profileName = 'Athéna';
    App.wizardStep = 'avatar';
    App.renderWizardStep();

    calls.length = 0;
    App.finishSetupWizard();

    assert.equal(values.playlistUrl, 'https://example.test/playlist.m3u');
    assert.equal(App.uiState, 'loading');
    assert.equal(App.$wizardBody.innerHTML, '');
    assert.equal(calls.at(-2)[0], 'overlays');
    assert.deepEqual({ ...calls.at(-2)[1] }, { loading: true });
    assert.deepEqual(calls.at(-1), ['load']);
});

test('writeWizardProfile stores Athéna by default', () => {
    const { App, values } = wizardHarness();
    App.writeWizardProfile('  ');
    const data = JSON.parse(values.viewers);
    assert.equal(data.list[0].name, 'Athéna');
    assert.equal(data.active, 'default');
});
