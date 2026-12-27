'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { frenchI18n } = require('./i18n-fixture');

function loadUi(files, extra = {}) {
    const context = vm.createContext({ I18n: frenchI18n(),  App: {}, clearTimeout() {}, setTimeout() {}, ...extra });
    for (const file of files) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/js', file), 'utf8'), context, { filename: file });
    }
    return context;
}

function catalogApp() {
    const { App } = loadUi(['catalog.js', 'browse.js']);
    Object.assign(App, {
        catalog: { live: { categories: [{ id: 'a' }], items: [{ kind: 'live', categoryId: 'a', url: 'old' }] } },
        contentType: 'live', listLevel: 'content', activeCategoryId: 'a', visibleIndices: [0],
        uiState: 'browse', focusedIndex: 0, RECENT_CAT_ID: '__recent__',
        markPosterSourceDirty() { this._posterSourceDirty = true; },
        playingItem() { return null; }, rebuildZapList() {}, renderList() { this.rebuildPosterSource(); }
    });
    App.setContentType('live');
    return App;
}

test('a background refresh rebuilds category indices before rendering reordered channels', () => {
    const App = catalogApp();
    App.applyCatalogSoft({ live: { categories: [{ id: 'a' }, { id: 'b' }], items: [
        { kind: 'live', categoryId: 'b', name: 'B', url: 'b' },
        { kind: 'live', categoryId: 'a', name: 'A', url: 'a' }
    ] } });
    assert.deepEqual(Array.from(App.posterSource, row => row.item.url), ['a']);
});

test('a background refresh opens all content when its selected category disappears', () => {
    const App = catalogApp();
    App.applyCatalogSoft({ live: { categories: [{ id: 'b' }], items: [
        { kind: 'live', categoryId: 'b', name: 'B', url: 'b' }
    ] } });
    assert.equal(App.activeCategoryId, null);
    assert.deepEqual(Array.from(App.posterSource, row => row.item.url), ['b']);
});

test('a background refresh rebuilds the recent selection from newly added titles', () => {
    const App = catalogApp();
    App.contentType = 'vod';
    App.activeCategoryId = '__recent__';
    App.applyCatalogSoft({ vod: { categories: [], items: [
        { kind: 'vod', id: '1', addedAt: 1, url: 'old' },
        { kind: 'vod', id: '2', addedAt: 2, url: 'new' }
    ] } });
    assert.deepEqual(Array.from(App.posterSource, row => row.item.url), ['new', 'old']);
});

test('Movies and Series keep their places alongside Search and Settings while loading', () => {
    const { App } = loadUi(['home-ui.js']);
    const rail = [
        { id: 'vod', type: 'vod', action: 'type', label: 'Movies' },
        { id: 'series', type: 'series', action: 'type', label: 'Series' },
        { id: 'search', action: 'search', label: 'Search', section: 'secondary' },
        { id: 'settings', action: 'settings', label: 'Settings', section: 'secondary' }
    ];
    const buttons = rail.map(item => {
        const classes = new Set();
        return { classes, getAttribute: () => item.id,
            classList: { toggle(name, on) { if (on) { classes.add(name); } else { classes.delete(name); } } } };
    });
    const catalog = { vod: [], series: [] };
    Object.assign(App, {
        HOME_RAIL: rail,
        $homeRailNav: { children: buttons },
        catalogItems: type => catalog[type],
        updateRailFocusUi() {}
    });

    App.renderRail();
    assert.ok(buttons.every(button => !button.classes.has('hidden')));
    assert.deepEqual(buttons.map(button => button.disabled), [true, true, false, false]);

    catalog.series.push({ kind: 'series', name: 'Série démo' });
    App.renderRail();
    assert.ok(buttons.every(button => !button.classes.has('hidden')));
    assert.deepEqual(buttons.map(button => button.disabled), [true, false, false, false]);
});

function seriesApp() {
    const seasons = [{ season: '1', name: 'Saison 1', episodes: [{ id: 'episode-1' }] }];
    const { App } = loadUi(['browse-nav.js', 'search-ui.js'], {
        Xtream: { getSeriesInfo(base, user, pass, id, done) { done(seasons); } }
    });
    Object.assign(App, {
        xtreamCreds: { base: 'https://example.invalid', username: 'test', password: 'test' },
        listRows: [], seriesSeasons: [],
        toast() {}, renderList() {}, rememberMenu() {},
        buildListRows() { this.listRows = this.listLevel === 'seasons' ? this.seriesSeasons : this.activeSeason.episodes; },
        setContentType(type) { this.contentType = type; }, setExclusiveOverlays() {},
        blurSearchInput() {}, hideSearchPane() {}, focusRowForPlaying() { return 0; }
    });
    return { App, seasons };
}

test('opening a series from search keeps synchronously cached seasons', () => {
    const { App, seasons } = seriesApp();
    App.openSeriesFromSearch({ seriesId: 'series-1', categoryId: 'a', name: 'Series' });
    assert.equal(App.seriesSeasons, seasons);
    assert.equal(App.listLevel, 'seasons');
    assert.equal(App.seriesLoading, false);
});

test('restoring a cached episode menu preserves its level and season', () => {
    const { App, seasons } = seriesApp();
    App.loadSeriesAndRestore({ seriesId: 'series-1', name: 'Series' }, {
        level: 'episodes', season: '1', focusedIndex: 0
    });
    assert.equal(App.listLevel, 'episodes');
    assert.equal(App.activeSeason, seasons[0]);
    assert.equal(App.seriesSeasons, seasons);
});

function imageRows(count = 10) {
    const cards = Array.from({ length: count }, (_, i) => {
        const img = { src: '', getAttribute(name) { return name === 'data-src' ? `https://example.invalid/${i}.png` : this.src; } };
        return { img, querySelector() { return img; } };
    });
    const section = {
        classList: { contains() { return true; } }, getAttribute() { return '0'; },
        querySelector() { return { children: cards }; }
    };
    return { children: [section], cards, querySelectorAll() { return []; } };
}

test('the Settings rail click works on the empty first-launch home', () => {
    const { App } = loadUi(['home-ui.js']);
    let click;
    let activated = -1;
    Object.assign(App, {
        uiState: 'browse', listLevel: 'types', homeFocus: {},
        useTypeMenu() { return false; },
        $homeRailNav: { getAttribute() { return ''; }, setAttribute() {}, addEventListener(name, fn) { click = fn; } },
        updateRailFocusUi() {}, activateHomeRail() { activated = this.homeFocus.railIndex; }
    });
    App.bindHomeRailClicks();
    click({ target: { classList: { contains() { return true; } }, getAttribute() { return '5'; } } });
    assert.equal(activated, 5);
});

test('rail clicks can leave Search or Settings without requiring a remote key', () => {
    for (const uiState of ['search', 'settings']) {
        const { App } = loadUi(['home-ui.js']);
        let click;
        let activated = -1;
        Object.assign(App, {
            uiState, listLevel: 'types', homeFocus: {},
            usesBrowseShell() { return true; }, isHomeDash() { return true; },
            $homeRailNav: { getAttribute() { return ''; }, setAttribute() {}, addEventListener(name, fn) { click = fn; } },
            updateRailFocusUi() {}, activateHomeRail() { activated = this.homeFocus.railIndex; }
        });
        App.bindHomeRailClicks();
        click({ target: { classList: { contains() { return true; } }, getAttribute() { return '3'; } } });
        assert.equal(activated, 3);
    }
});

test('Settings stays the active rail destination even when the underlying menu is Home', () => {
    const { App } = loadUi(['home-ui.js']);
    Object.assign(App, {
        uiState: 'settings', listLevel: 'types', contentType: 'live',
        HOME_RAIL: [
            { action: 'home' }, { action: 'type', type: 'live' },
            { action: 'search' }, { action: 'settings' }
        ]
    });
    assert.equal(App.currentShellRailIndex(), 3);
    App.listLevel = 'search';
    assert.equal(App.currentShellRailIndex(), 3);
});

test('rail focus matches the DOM in every shell surface and exposes one current destination', () => {
    for (const uiState of ['browse', 'search', 'settings']) {
        const document = { activeElement: null };
        const buttons = Array.from({ length: 3 }, () => {
            const classes = new Set(['home-rail-btn']);
            const attrs = new Map();
            return {
                classList: { contains: value => classes.has(value),
                    add: value => classes.add(value), remove: value => classes.delete(value) },
                setAttribute: (name, value) => attrs.set(name, value),
                removeAttribute: name => attrs.delete(name),
                getAttribute: name => attrs.get(name),
                focus() { document.activeElement = this; }
            };
        });
        const { App } = loadUi(['home-ui.js'], { document });
        Object.assign(App, { uiState, $homeRailNav: { children: buttons },
            homeFocus: { zone: 'rail', railIndex: 2 },
            clampHomeFocus() {}, currentShellRailIndex() { return 0; },
            shellRailAvailable(index) { return index !== 1; } });
        App.updateRailFocusUi();
        assert.equal(document.activeElement, buttons[2]);
        assert.deepEqual(buttons.map(button => button.tabIndex), [-1, -1, 0]);
        assert.deepEqual(buttons.map(button => button.getAttribute('aria-current')), ['page', undefined, undefined]);
        App.currentShellRailIndex = () => 2;
        App.homeFocus.zone = 'content';
        App.updateRailFocusUi();
        assert.deepEqual(buttons.map(button => button.getAttribute('aria-current')), [undefined, undefined, 'page']);
    }
});

test('moving along the rail preserves the title of the displayed catalogue', () => {
    const { App } = loadUi(['browse.js']);
    Object.assign(App, { listLevel: 'categories', contentType: 'vod', focusedIndex: 0,
        $listMode: {}, $listTitle: {}, isHomeDash: () => false,
        isShellRailFocused: () => true, homeFocus: { railIndex: 0 },
        HOME_RAIL: [{ action: 'guide', label: 'Guide TV' }],
        typeLabel: () => 'Films', browseRowAt: () => ({ kind: 'category', label: 'Tous les films' }) });
    App.updateBrowseContextHeader();
    assert.equal(App.$listMode.textContent, 'Films');
    assert.equal(App.$listTitle.textContent, 'Tous les films');
});

test('the browse shell exposes one global Search entry instead of duplicating it in categories', () => {
    const { App } = loadUi(['browse.js']);
    Object.assign(App, { listLevel: 'categories', contentType: 'live', usesBrowseShell: () => true });
    assert.equal(App.listLevelSupportsSearch(), false);
});

test('auxiliary screens preserve and restore the exact originating menu', () => {
    const { App } = loadUi(['home-ui.js']);
    const origin = { level: 'content', type: 'vod', categoryId: 'drama', focusedIndex: 7 };
    let restored;
    Object.assign(App, {
        menuMemory: null,
        rememberMenu() { this.menuMemory = origin; },
        restoreMenu() { restored = this.menuMemory; return true; }
    });
    App.captureAuxReturnMenu();
    App.menuMemory = { level: 'types' };
    assert.equal(App.restoreAuxReturnMenu(true), true);
    assert.equal(restored.level, 'content');
    assert.equal(restored.categoryId, 'drama');
    assert.equal(restored.focusedIndex, 7);
    assert.equal(App.auxReturnMenu, null);
});

test('opening an auxiliary rail destination restores focus to the originating content', () => {
    const { App } = loadUi(['home-ui.js']);
    let restored;
    Object.assign(App, {
        currentShellRailIndex() { return 2; },
        rememberMenu() {
            this.menuMemory = { level: 'content', type: 'vod', focusedIndex: 4,
                homeZone: 'rail', homeRailIndex: 7 };
        },
        restoreMenu() { restored = this.menuMemory; return true; }
    });
    App.captureAuxReturnMenu();
    App.restoreAuxReturnMenu(true);
    assert.equal(restored.homeZone, 'content');
    assert.equal(restored.homeRailIndex, 2);
    assert.equal(restored.focusedIndex, 4);
});

test('the guide row keeps flex layout despite the generic feature-button rule', () => {
    const css = fs.readFileSync(path.join(__dirname, '../app/css/style.css'), 'utf8');
    assert.match(css, /\.feature-panel\s*>\s*\.guide-row\s*\{[^}]*display\s*:\s*flex\s*;/);
});

test('the app does not ship remote-control instructions in its markup or translations', () => {
    const markup = fs.readFileSync(path.join(__dirname, '../app/index.html'), 'utf8');
    const translations = fs.readFileSync(path.join(__dirname, '../app/js/i18n.js'), 'utf8');
    assert.doesNotMatch(markup, /id="(?:[^"]*-hint|channel-list-keys)"/);
    assert.doesNotMatch(translations.split('var TABLES = ')[1], /\b(?:OK|BACK)\s+|CH\+\/-|appuyez sur une touche/i);
});

test('playback opened from Search restores the same query and focused result', () => {
    const { App } = loadUi(['search-ui.js']);
    let renderedQuery = '';
    Object.assign(App, {
        $searchQuery: { value: 'Dune' },
        searchShellFocus: { zone: 'content', rowIndex: 1, itemIndex: 3 },
        blurSearchInput() {}, setExclusiveOverlays() {}, showSearchPane() {},
        runSearchFilter() { renderedQuery = this.$searchQuery.value; },
        clampSearchFocus() {}, updateSearchFocusUi() {}
    });
    App.captureSearchPlaybackReturn();
    App.$searchQuery.value = '';
    App.searchShellFocus = { zone: 'query', rowIndex: 0, itemIndex: 0 };
    assert.equal(App.restoreSearchAfterPlayback(), true);
    assert.equal(renderedQuery, 'Dune');
    assert.equal(App.uiState, 'search');
    assert.equal(JSON.stringify(App.searchShellFocus),
        JSON.stringify({ zone: 'content', rowIndex: 1, itemIndex: 3 }));
    assert.equal(App.searchPlaybackReturn, null);
});

test('selecting a live Search result captures its return context before playback', () => {
    const { App } = loadUi(['search-ui.js']);
    let played = '';
    Object.assign(App, {
        $searchQuery: { value: 'Info' },
        searchShellFocus: { zone: 'content', rowIndex: 0, itemIndex: 2 },
        rememberSearchQuery() {}, blurSearchInput() {}, hideSearchPane() {},
        setExclusiveOverlays() {}, playItem(item) { played = item.name; }
    });
    App.onSearchSelect({ kind: 'live', name: 'Info TV', url: 'demo' });
    assert.equal(played, 'Info TV');
    assert.equal(App.searchPlaybackReturn.query, 'Info');
    assert.equal(App.searchPlaybackReturn.focus.itemIndex, 2);
});

test('pointer clicks activate the exact visible catalogue card', () => {
    const { App } = loadUi(['browse.js']);
    let click;
    let activated = -1;
    const items = {
        getAttribute() { return ''; }, setAttribute() {},
        addEventListener(name, fn) { if (name === 'click') { click = fn; } }
    };
    Object.assign(App, {
        $items: items, uiState: 'browse', homeFocus: {},
        currentShellRailIndex: () => 2,
        updateListClasses() {}, onListEnter() { activated = this.focusedIndex; }
    });
    App.bindBrowseListClicks();
    const target = { parentNode: items, getAttribute(name) { return name === 'data-index' ? '6' : null; } };
    click({ target, preventDefault() {} });
    assert.equal(activated, 6);
    assert.equal(App.homeFocus.zone, 'content');
    assert.equal(App.homeFocus.railIndex, 2);
});

test('first launch Back opens the quit confirmation instead of an empty home', () => {
    const { App } = loadUi(['settings-ui.js']);
    let exit = 0;
    Object.assign(App, {
        settingsFocusables: [], hasCatalogContent: () => false,
        playingItem: () => null, showExit() { exit++; }
    });
    App.hideSettings();
    assert.equal(exit, 1);
});

test('wizard Back without a catalogue opens the quit confirmation', () => {
    const { App } = loadUi(['setup-wizard.js']);
    let exit = 0;
    Object.assign(App, {
        wizardFocusables: [], hasCatalogContent: () => false,
        playingItem: () => null, showExit() { exit++; },
        blurWizardInputs() {}
    });
    App.hideSetupWizard();
    assert.equal(exit, 1);
});

test('home live-channel logos preserve their aspect ratio', () => {
    const css = fs.readFileSync(path.join(__dirname, '../app/css/style.css'), 'utf8');
    const rule = css.match(/\.home-card\.is-live \.home-card-art img\s*\{([^}]*)\}/);
    assert.ok(rule, 'missing home live-channel artwork rule');
    assert.match(rule[1], /object-fit\s*:\s*contain\s*;/);
});

test('home favorites show only the current programme below the channel logo', () => {
    const { App } = loadUi(['home-ui.js'], {
        EPG: { nowNext(id) { return id === 'tf1' ? { now: { title: 'Le journal' } } : null; } }
    });
    Object.assign(App, {
        HOME_ROW_MAX: 14,
        listContinueEntries() { return []; },
        listFavoriteChannels() { return [
            { id: 'tf1', name: '|FR| TF1', logo: 'tf1.png' },
            { id: 'unknown', name: '|FR| Inconnue', logo: 'unknown.png' }
        ]; },
        listRecentForType() { return []; }
    });

    App.buildHomeRows();

    assert.equal(App.homeRows[0].id, 'my-list');
    assert.deepEqual(Array.from(App.homeRows[0].items, item => [item.title, item.meta]), [
        ['Le journal', ''],
        ['Programme indisponible', '']
    ]);
});

test('search loads visible artwork and loads later cards when their focus changes', () => {
    const { App } = loadUi(['home-ui.js', 'search-ui.js']);
    const searchRows = imageRows();
    Object.assign(App, {
        $searchShellRows: searchRows, searchRows: [{ items: new Array(10).fill({}) }],
        searchShellFocus: { zone: 'query', rowIndex: 0, itemIndex: 0 },
        isShellRailFocused() { return false; }, updateRailFocusUi() {}
    });
    App.updateSearchFocusUi();
    assert.equal(searchRows.cards[0].img.src, 'https://example.invalid/0.png');
    assert.equal(searchRows.cards[9].img.src, '');
    App.searchShellFocus = { zone: 'content', rowIndex: 0, itemIndex: 9 };
    searchRows.querySelector = () => null;
    App.updateSearchFocusUi();
    assert.equal(searchRows.cards[9].img.src, 'https://example.invalid/9.png');
});

test('poster requests start with focus, then fill the viewport before overscan', () => {
    const { App } = loadUi(['home-ui.js']);
    const requests = [];
    const sections = [0, 1].map(row => {
        const cards = Array.from({ length: 5 }, (_, col) => {
            const url = `https://example.test/${row}-${col}.png`;
            const img = {
                style: {},
                getAttribute(name) { return name === 'data-src' ? url : null; },
                addEventListener() {}, removeEventListener() {},
                set src(value) { requests.push(value); }
            };
            return { offsetWidth: 100, getAttribute: () => String(col), querySelector: () => img };
        });
        const track = { children: cards, clientWidth: 232, scrollLeft: row ? 0 : 116 };
        return {
            classList: { contains: cls => cls === 'home-row' }, getAttribute: () => String(row),
            querySelector: () => track,
            getBoundingClientRect: () => ({ top: row * 180, bottom: (row + 1) * 180 })
        };
    });
    App.listLevel = 'types';
    App.loadVisibleHomeImages({
        children: sections, clientHeight: 360, getBoundingClientRect: () => ({ top: 0, bottom: 360 })
    }, { zone: 'content', rowIndex: 0, itemIndex: 2 });
    assert.deepEqual(requests.map(url => new URL(url).pathname), ['/0-2.png', '/0-1.png', '/1-0.png', '/1-1.png']);
});

test('home image loading follows the visible screen size instead of fixed row and card limits', () => {
    const rows = Array.from({ length: 4 }, (_, rowIndex) => {
        const cards = Array.from({ length: 14 }, (_, cardIndex) => {
            const img = {
                src: '',
                getAttribute(name) {
                    return name === 'data-src'
                        ? `https://example.invalid/${rowIndex}-${cardIndex}.png`
                        : this.src;
                }
            };
            return {
                img,
                offsetWidth: 168,
                classList: { contains() { return false; } },
                querySelector() { return img; }
            };
        });
        const track = { children: cards, clientWidth: 1840, scrollLeft: 0 };
        return {
            cards,
            classList: { contains(name) { return name === 'home-row'; } },
            getAttribute() { return String(rowIndex); },
            querySelector() { return track; }
        };
    });
    const rowsHost = {
        children: rows,
        clientWidth: 1840,
        clientHeight: 960,
        scrollTop: 0
    };
    const { App } = loadUi(['home-ui.js']);

    App.loadVisibleHomeImages(rowsHost, { zone: 'rail', rowIndex: 0, itemIndex: 0 });

    assert.equal(rows[0].cards[9].img.src, 'https://example.invalid/0-9.png');
    assert.equal(rows[2].cards[0].img.src, 'https://example.invalid/2-0.png');
    assert.equal(rows[0].cards[13].img.src, '');
});

test('search keeps every match reachable, including films and series in a large live catalog', () => {
    const { App } = loadUi(['catalog.js', 'search-ui.js']);
    Object.assign(App, {
        catalog: {
            live: { items: Array.from({ length: 100 }, (_, i) => ({ kind: 'live', name: `Match ${i}` })) },
            vod: { items: [{ kind: 'vod', name: 'Match Film' }] },
            series: { items: [{ kind: 'series', name: 'Match Series' }] }
        },
        $searchQuery: { value: 'Match' }, SEARCH_MAX_RESULTS: 80,
        renderSearchShell() {}, updateSearchFocusUi() {}
    });
    App.runSearchFilter();
    assert.equal(App.searchResults.length, 102);
    assert.equal(App.searchRows[0].items.length, 100);
    assert.deepEqual(Array.from(App.searchRows, row => row.id), ['search-live', 'search-series', 'search-vod']);
});

test('an immediate series loading error is not replaced by an empty seasons placeholder', () => {
    const { App } = loadUi(['search-ui.js'], {
        Xtream: { getSeriesInfo(base, user, pass, id, done, fail) { fail('Unavailable'); } }
    });
    Object.assign(App, {
        xtreamCreds: {}, toast() {}, setContentType() {}, setExclusiveOverlays() {},
        blurSearchInput() {}, hideSearchPane() {}, renderList() {},
        openContentList() { this.listLevel = 'content'; }
    });
    App.openSeriesFromSearch({ seriesId: 'series-1', name: 'Series' });
    assert.equal(App.listLevel, 'content');
    assert.equal(App.seriesLoading, false);
});

test('search shares the catalogue shelf window and reaches results beyond the former page limit', () => {
    const { App } = loadUi(['home-ui.js', 'search-ui.js']);
    const items = Array.from({ length: 112 }, (_, i) => ({ kind: 'vod', item: { name: 'Film ' + i } }));
    const track = {};
    const calls = [];
    Object.assign(App, {
        $searchShellRows: { children: [{ _sectionTrack: track }] },
        searchRows: [{ id: 'search-vod', items }],
        searchShellFocus: { zone: 'content', rowIndex: 0, itemIndex: 0 },
        displayCatalogTitle: s => s, homeMetaForCatalogItem: () => '2026',
        mountShelfCardWindow(host, row, ri, selected, cardForItem) {
            assert.equal(host, track);
            assert.equal(row.items, items);
            assert.equal(ri, 0);
            calls.push([selected, cardForItem(row.items[selected]).title]);
        },
        updateSearchFocusUi() { this.mountSearchShelfWindows(); }
    });
    App.mountSearchShelfWindows();
    for (let i = 1; i < items.length; i++) App.moveSearchFocus(0, 1);
    assert.deepEqual(calls[14], [14, 'Film 14']);
    assert.deepEqual(calls[111], [111, 'Film 111']);
    App.moveSearchFocus(0, 1);
    assert.equal(calls.length, 112);
    App.moveSearchFocus(0, -1);
    assert.deepEqual(calls.at(-1), [110, 'Film 110']);
});
