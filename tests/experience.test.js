'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { frenchI18n } = require('./i18n-fixture');
const path = require('node:path');

function element(tag = 'div') {
    const attrs = {}, classes = new Set();
    return { tagName: tag.toUpperCase(), children: [], style: {}, value: '',
        classList: { add(...v) { v.forEach(c => classes.add(c)); }, remove(...v) { v.forEach(c => classes.delete(c)); },
            contains(v) { return classes.has(v); }, toggle(v, on) { on ? classes.add(v) : classes.delete(v); } },
        set textContent(v) { this.text = String(v); this.children = []; }, get textContent() { return this.text || ''; },
        get firstChild() { return this.children[0] || null; },
        removeChild(el) { this.children.splice(this.children.indexOf(el), 1); },
        insertBefore(el, sibling) {
            if (this.children.includes(el)) { this.removeChild(el); }
            this.children.splice(sibling ? this.children.indexOf(sibling) : this.children.length, 0, el);
        },
        querySelector(selector) { return this.children.find(el => selector === '.' + el.className) || null; },
        appendChild(el) { this.children.push(el); }, setAttribute(k, v) { attrs[k] = v; }, getAttribute(k) { return attrs[k]; },
        addEventListener(k, fn) { this[k] = fn; }, focus() {}, scrollIntoView() {} };
}
function harness(files, app = {}) {
    const local = new Map(), tasks = new Map();
    let seq = 0;
    const ctx = vm.createContext({ I18n: frenchI18n(), App: app, window: { localStorage: {
        getItem: k => local.get(k) || null, setItem: (k, v) => local.set(k, v), removeItem: k => local.delete(k)
    } }, document: { createElement: element, body: element(), getElementById() { return null; } },
    setTimeout(fn, delay) { const id = ++seq; tasks.set(id, { fn, delay }); return id; },
    clearTimeout(id) { tasks.delete(id); }, clearInterval() {}, Player: { stop() {} } });
    for (const file of files) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/js', file), 'utf8'), ctx, { filename: file });
    }
    return Object.assign(ctx, { tasks, tick(delay) {
        for (const [id, t] of [...tasks]) { if (t.delay === delay) { tasks.delete(id); t.fn(); } }
    } });
}

test('presets follow the interface language, and older profiles that saved a language code still match', () => {
    const { App: a } = harness(['storage.js', 'catalog.js', 'profiles.js']);
    const vf = a.viewerPresets[0];
    assert.equal(a.resolveTrackLang('ui'), 'fr');
    assert.equal(a.resolveTrackLang('original'), 'original');
    assert.ok(a.viewerMatchesPreset({ audio: 'ui', subtitles: 'off' }, vf));
    assert.ok(a.viewerMatchesPreset({ audio: 'fr', subtitles: 'off' }, vf));
    assert.ok(!a.viewerMatchesPreset({ audio: 'de', subtitles: 'off' }, vf));
});

test('people retain separate provider histories and language settings across reloads', () => {
    const h = harness(['storage.js', 'catalog.js', 'profiles.js']);
    const { App: a, Storage: s } = h;
    a.catalogSourceFingerprint = () => 'provider-one';
    a.toast = () => {};
    s.set(s.KEYS.resumeMap, '{"vod:1":{"pos":50,"id":"1"}}');
    assert.match(a.getProfileValue(s.KEYS.resumeMap), /50/);
    const id = a.addViewer('Zoé');
    const data = a.loadViewers(); data.active = id; s.set(s.KEYS.viewers, JSON.stringify(data));
    assert.equal(a.getProfileValue(s.KEYS.resumeMap), '');
    a.setProfileValue(s.KEYS.resumeMap, '{"vod:2":{"pos":90}}');
    a.updateViewer({ audio: 'original', subtitles: 'fr', autoplay: true });
    assert.equal(a.currentViewer().subtitles, 'fr');
    const updated = a.loadViewers(); updated.active = 'default'; s.set(s.KEYS.viewers, JSON.stringify(updated));
    assert.match(a.getProfileValue(s.KEYS.resumeMap), /50/);
    assert.equal(a.resolveTrackLang(a.currentViewer().audio), 'fr');
    assert.equal(a.currentViewer().autoplay, false);
    updated.active = id; s.set(s.KEYS.viewers, JSON.stringify(updated));
    assert.equal(a.currentViewer().audio, 'original');
    assert.equal(a.currentViewer().autoplay, true);
    a.catalogSourceFingerprint = () => 'provider-two';
    assert.equal(a.getProfileValue(s.KEYS.resumeMap), '');
});

test('switch saves playback under the departing viewer and invalidates pending work', () => {
    const { App: a } = harness(['storage.js', 'catalog.js', 'profiles.js']);
    a.catalogSourceFingerprint = () => 'provider-one';
    a.toast = () => {};
    const id = a.addViewer('Alex');
    const saved = [];
    Object.assign(a, { playingItem: () => ({ kind: 'vod' }), isSeekablePlaying: () => true,
        persistResumePosition() { saved.push(a.currentViewer().id); }, stopResumeSaveLoop() {}, hideNextEpisodePrompt() {},
        markPosterSourceDirty() {}, markListWindowDirty() {}, setExclusiveOverlays() {}, openTypes() {}, scheduleFollowedSeriesRefresh() {} });
    assert.equal(a.switchViewer(id), true);
    assert.deepEqual(saved, ['default']);
    assert.equal(a.currentViewer().id, id);
    assert.equal(a.playingIndex, -1);
    assert.equal(a._seriesCtxToken, 1);
    assert.equal(a._followGeneration, 1);
});

test('selecting the active profile is a no-op and keeps playback intact', () => {
    const { App: a } = harness(['storage.js', 'catalog.js', 'profiles.js']);
    let stopped = 0;
    a.catalogSourceFingerprint = () => 'provider-one';
    a.playingItem = () => ({ kind: 'live' });
    a.stopResumeSaveLoop = () => { stopped++; };
    assert.equal(a.switchViewer('default'), true);
    assert.equal(stopped, 0);
    assert.equal(a.currentViewer().id, 'default');
});

test('a late followed-series response cannot queue episodes for the next viewer', () => {
    const h = harness(['follow.js']);
    const a = h.App; let done, applied = 0, scope = 'a';
    h.Xtream = { getSeriesInfo(b, u, p, id, callback) { done = callback; } };
    Object.assign(a, { profileScope: () => scope, loadFollowedSeries: () => [{ seriesId: '1' }],
        xtreamCreds: {}, applyFollowedSeasons() { applied++; } });
    a.refreshFollowedSeries(); scope = 'b'; a._followGeneration = 1;
    done([]);
    assert.equal(applied, 0);
});

test('explicit series requests coalesce and discard a response after switching profiles', () => {
    const h = harness(['follow.js']);
    const a = h.App;
    const series = { kind: 'series', seriesId: '1' };
    const follow = { seriesId: '1', seenIds: [] };
    const callbacks = [];
    let scope = 'a';
    h.Xtream = { getSeriesInfo(base, user, pass, id, onDone) { callbacks.push(onDone); } };
    Object.assign(a, {
        xtreamCreds: {},
        profileScope: () => scope,
        loadFollowedSeries: () => [follow],
        applyFollowedSeasons: assert.fail
    });
    a.addFollowedSeriesToContinue(series);
    a.addFollowedSeriesToContinue(series);
    assert.equal(callbacks.length, 1);
    scope = 'b';
    a._followGeneration = 1;
    callbacks[0]([]);
});

test('following a series promotes a short existing resume without changing its position', () => {
    const h = harness(['resume.js', 'follow.js']);
    const a = h.App;
    const values = {};
    h.Storage = { KEYS: { resumeMap: 'resumeMap', followedSeries: 'followedSeries' } };
    Object.assign(a, {
        profileScope: () => 'a',
        getProfileValue: key => values[key],
        setProfileValue: (key, value) => { values[key] = value; },
        RESUME_MIN_SEC: 30,
        RESUME_END_RATIO: 0.95,
        RESUME_END_MARGIN_SEC: 10,
        CONTINUE_MAX: 10
    });
    const series = { kind: 'series', seriesId: '1', name: 'Série test' };
    const episode = n => ({
        kind: 'episode', id: String(n), seriesId: '1', seriesTitle: series.name,
        episodeNum: n, season: '1', url: 'https://example.invalid/episode-' + n
    });
    a.saveFollowedSeries([{ seriesId: '1', seenIds: [] }]);
    a.saveResumeMap({
        'episode:2': a.buildResumePayload(episode(2), 12, 600, false)
    });
    assert.equal(a.listContinueEntries('series').length, 0);
    const result = a.applyFollowedSeasons(series, [{ episodes: [episode(1), episode(2), episode(3)] }]);
    assert.equal(result.queued, true);
    assert.equal(a.listContinueEntries('series')[0].id, '2');
    assert.equal(a.listContinueEntries('series')[0].pos, 12);
    assert.equal(a.listContinueEntries('series')[0].dur, 600);
});

function countdown() {
    const h = harness(['vod-controls.js']);
    const a = h.App;
    Object.assign(a, { $nextEpisodePrompt: element(), $nextEpisodeSub: element(), $nextEpisodeBtn: element(),
        currentViewer: () => ({ id: 'one', autoplay: true }), rememberMenu() {}, setExclusiveOverlays() {} });
    return h;
}
test('autoplay counts ten seconds, cancellation stops it and disabled autoplay stays manual', () => {
    const h = countdown(), a = h.App; let plays = 0;
    a.confirmNextEpisode = () => { plays++; };
    a.showNextEpisodePrompt({ item: { name: 'Épisode 2' } }, { exclusive: true });
    assert.match(a.$nextEpisodeSub.textContent, /10 s/);
    for (let i = 0; i < 9; i++) { h.tick(1000); }
    assert.equal(plays, 0);
    h.tick(1000); assert.equal(plays, 1);
    a.showNextEpisodePrompt({ item: { name: 'Épisode 3' } }, { exclusive: true });
    a.dismissNextEpisodePrompt();
    for (let i = 0; i < 11; i++) { h.tick(1000); }
    assert.equal(plays, 1);
    a.currentViewer = () => ({ id: 'one', autoplay: false });
    a.showNextEpisodePrompt({ item: { name: 'Épisode 4' } }, { exclusive: true });
    assert.equal(h.tasks.size, 0);
});

test('leaving a detail page ignores its pending response and restores search', () => {
    const h = harness(['experience-ui.js']), a = h.App; let done;
    h.Xtream = { getVodDetails(b, u, p, id, cb) { done = cb; } };
    Object.assign(a, { uiState: 'search', clearBrowseHold() {}, blurSearchInput() {}, blurSettingsInputs() {},
        displayCatalogTitle: s => s, profileScope: () => 'one', getResumeEntry: () => null, shouldOfferResume: () => false,
        xtreamCreds: { base: 'local' }, setExclusiveOverlays() {}, updateSearchFocusUi() {} });
    const item = { kind: 'vod', id: '1', name: 'Film' };
    a.showDetails(item); a.closeFeature(); done({ originalLanguage: 'en', plot: 'Late' });
    assert.equal(a.uiState, 'search');
    assert.equal(item.originalLanguage, undefined);
    assert.equal(a.$featurePanel.classList.contains('hidden'), true);
});

test('guide filters favorites and current shows without discarding channels lacking EPG by default', () => {
    const h = harness(['experience-ui.js']), a = h.App;
    const channels = [{ id: '1', url: 'one' }, { id: '2', url: 'two' }, { id: '3', url: 'three' }];
    h.EPG = { nowNext: id => id === '1' ? { now: {} } : null };
    a.catalogItems = () => channels; a.listFavoriteChannels = () => [channels[1]]; a.isGroupHeader = () => false;
    assert.deepEqual(Array.from(a.guideChannels(false, false), ch => ch.id), ['2', '1', '3']);
    assert.equal(a.guideChannels(false, true)[0].id, '1');
    assert.equal(a.guideChannels(true, false)[0].id, '2');
    assert.equal(a.guideChannels(true, true).length, 0);
});

test('original-language lookup during resume cannot apply tracks after a profile change', () => {
    const h = harness(['tracks-ui.js']), a = h.App;
    let done, viewer = { id: 'a', audio: 'original', subtitles: 'fr' };
    const calls = [];
    h.Player = { getPlaybackToken: () => 1, applyPreferredTracks(...args) { calls.push(args); return { audio: true, text: true }; } };
    h.Xtream = { getVodDetails(b, u, p, id, callback) { done = callback; } };
    const item = { id: '1', kind: 'vod', url: 'film' };
    Object.assign(a, { currentViewer: () => viewer, playingItem: () => item, xtreamCreds: { base: 'local' }, toast() {} });
    a.applyStoredTrackPrefs();
    assert.deepEqual(calls, [['', 'fr']]);
    viewer = { id: 'b', audio: 'fr', subtitles: 'off' };
    done({ originalLanguage: 'en' });
    assert.equal(calls.length, 1);
    assert.equal(item.originalLanguage, undefined);
});

test('detail metadata handles missing fields without fabricating a synopsis', () => {
    const h = harness([]); let finish;
    h.Http = { get(url, options, ok) { finish = ok; } };
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../app/js/xtream.js'), 'utf8'), h);
    let result;
    h.Xtream.getVodDetails('http://local', 'demo', 'demo', '1', r => { result = r; }, assert.fail);
    finish(JSON.stringify({ info: { plot: { unsafe: true }, year: '2026', original_language: 'en' } }));
    assert.equal(result.plot, '');
    assert.equal(result.year, '2026');
    assert.equal(result.originalLanguage, 'en');
});

function buttonsBelow(root) {
    const out = [];
    (function walk(el) {
        if (el.tagName === 'BUTTON') { out.push(el); }
        (el.children || []).forEach(walk);
    })(root);
    return out;
}

test('series details prioritize a real resume episode and mount only twenty episode controls', () => {
    const h = harness(['experience-ui.js']), a = h.App;
    const episodes = Array.from({ length: 300 }, (_, i) => ({ kind: 'episode', id: String(i + 1), episodeNum: i + 1, name: 'E' + (i + 1), url: 'episode-' + (i + 1) }));
    const loaded = [{ season: '1', name: 'Season 1', episodes }];
    let played;
    h.Xtream = { getSeriesInfo(b, u, p, id, done) { done(loaded); } };
    Object.assign(a, { uiState: 'browse', clearBrowseHold() {}, blurSearchInput() {}, blurSettingsInputs() {},
        displayCatalogTitle: s => s, profileScope: () => 'one',
        getResumeEntry: item => item.id === '151' ? { pos: 80, dur: 600, at: 3 } : null,
        shouldOfferResume: entry => !!(entry && entry.pos >= 30),
        isFollowedSeries: () => false, currentViewer: () => ({ name: 'Athéna' }), viewerPresetLabel: () => 'VF',
        xtreamCreds: { base: 'local' }, setExclusiveOverlays() {},
        playItem(...args) { played = args; } });
    a.showDetails({ kind: 'series', seriesId: '1', name: 'Long series' });
    let buttons = buttonsBelow(a.$featurePanel);
    assert.equal(buttons[0].textContent, 'Reprendre · S1 E151');
    assert.equal(buttons[0].classList.contains('focused'), true);
    assert.equal(buttons.filter(b => /^E\d/.test(b.textContent)).length, 20);
    buttons.find(b => b.textContent === 'Épisodes suivants').click();
    buttons = buttonsBelow(a.$featurePanel);
    assert.equal(buttons.filter(b => /^E\d/.test(b.textContent)).length, 20);
    assert.ok(buttons.some(b => b.textContent === 'E21'));
    assert.equal(buttons.find(b => b.textContent === 'E21').classList.contains('focused'), true);
    buttons[0].click(); assert.equal(played[0].id, '151'); assert.equal(played[2].startAt, 80);
    assert.equal(played[2].skipResumePrompt, true); assert.equal(a.$featurePanel.children.length, 0);
});

test('Continue watching resumes directly and DOWN moves to the next row', () => {
    const h = harness(['home-ui.js']), a = h.App; let played = 0, options = 0, startAt;
    const entry = { kind: 'vod', id: '1', pos: 75 }, item = { kind: 'vod', id: '1', url: 'movie' };
    Object.assign(a, { homeFocus: { zone: 'content', rowIndex: 0, itemIndex: 0 },
        homeRows: [{ items: [{ kind: 'continue', entry }] }, { items: [{ kind: 'continue', entry }] }], itemFromResumeEntry: () => item,
        shouldOfferResume: () => true, updateHomeFocusUi() {},
        playItem(target, kind, opts) { played++; startAt = opts.startAt; assert.equal(opts.skipResumePrompt, true); },
        showItemActions(target, opts) { options++; assert.equal(opts.entry, entry); } });
    a.activateHomeCard(); assert.equal(played, 1); assert.equal(startAt, 75);
    a.moveHomeFocus(1, 0); assert.equal(a.homeFocus.rowIndex, 1);
    assert.equal(options, 0);
    a.activateHomeCard(); assert.equal(played, 2);
});

test('incremental Home renders keep existing poster nodes when shelves arrive or stay unchanged', () => {
    const host = element();
    const { App } = harness(['home-ui.js']);
    const released = [];
    const errors = [];
    let rows = [];
    const series = { id: 'recent-series', title: 'Séries', items: [{ kind: 'series', title: 'Série démo' }] };
    const films = { id: 'recent-vod', title: 'Films', items: [{ kind: 'vod', title: 'Film démo' }] };
    Object.assign(App, {
        listLevel: 'types', $homeRows: host, $list: element(), $homeMain: element(),
        $catalogSkeleton: { querySelector: () => ({ cloneNode: () => element() }) },
        catalogRequestActive: true,
        catalogFocusKey: card => card && card.title,
        buildHomeRows() { App.homeRows = rows; },
        createHomeCard(item, row) {
            const card = element();
            card.setAttribute('data-row', String(row));
            return card;
        },
        releaseHomeArtwork: row => released.push(row),
        toast: message => errors.push(message),
        beginResumeSnap() {}, endResumeSnap() {}, showHomePane() {}, updateHomeFocusUi() {}
    });

    App.renderHomeDash();
    const placeholder = host.firstChild;
    assert.equal(placeholder.className, 'catalog-skeleton-shelves');
    assert.equal(App.$homeMain.getAttribute('aria-busy'), 'true');

    rows = [films];
    App.renderHomeDash();
    assert.equal(App.$homeMain.getAttribute('aria-busy'), 'false');
    assert.deepEqual(released, [placeholder]);
    const filmRow = host.firstChild;
    const filmCard = filmRow.querySelector('.home-row-track').firstChild;
    rows = [series, films];
    App.renderHomeDash(true);
    App.renderHomeDash(true);
    assert.deepEqual(errors, []);
    assert.equal(host.children[1], filmRow);
    assert.equal(filmRow.querySelector('.home-row-track').firstChild, filmCard);
    assert.equal(filmCard.getAttribute('data-row'), '1');
    assert.deepEqual(released, [placeholder]);

    const seriesRow = host.firstChild;
    rows = [series, { ...films, items: [{ kind: 'vod', title: 'Autre film' }] }];
    App.renderHomeDash(true);
    assert.equal(host.firstChild, seriesRow);
    assert.deepEqual(released, [placeholder, filmRow]);
});

test('an open guide is repainted after import without changing its channel page or timeline', () => {
    const h = harness(['experience-ui.js']), a = h.App;
    let populated = false;
    h.EPG = { fmtTime: () => '12:00', schedule: () => populated ? [{ start: Date.now() + 7200000, stop: Date.now() + 7260000, title: 'Fresh programme' }] : [], nowNext: () => null };
    Object.assign(a, { uiState: 'browse', clearBrowseHold() {}, blurSearchInput() {}, blurSettingsInputs() {},
        setExclusiveOverlays() {}, displayCatalogTitle: value => value, isGroupHeader: () => false,
        listFavoriteChannels: () => [],
        catalogItems: () => Array.from({ length: 20 }, (_, i) => ({ id: String(i), name: 'TV ' + i, url: 'live-' + i })) });
    a.showLiveGuide({ start: 8, offset: 2, favorites: false, now: false });
    populated = true; a.refreshVisibleGuide();
    const buttons = buttonsBelow(a.$featurePanel);
    const channels = buttons.filter(b => b.classList.contains('guide-row'));
    assert.equal(channels.length, 8); assert.equal(channels[0].children[0].textContent, 'TV 8');
    assert.ok(channels[0].children[1].children.some(el => el.textContent.includes('Fresh programme')));
    assert.equal(channels[0].classList.contains('focused'), true);
});

test('the live player toggles favorites directly and keeps the button state in sync', () => {
    const button = element('button');
    const h = harness(['storage.js', 'ui-overlays.js', 'favorites.js'], {
        uiState: 'watch', $infoBar: element(), $infoActionFavorite: button, $toast: element(),
        zapList: [{ kind: 'live', name: 'La Une', url: 'https://example.test/live.ts' }],
        playingIndex: 0, isGroupHeader: () => false
    });
    const a = h.App;
    a.renderInfoBar = a.updateInfoFocusUi;

    button.click();
    assert.equal(a.loadFavoriteList().length, 1);
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    assert.equal(button.classList.contains('focused'), true);
    assert.equal(a.$toast.textContent, 'Ajouté aux favoris');

    a.activateInfoAction();
    assert.equal(a.loadFavoriteList().length, 0);
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.equal(a.$toast.textContent, 'Retiré des favoris');
    assert.equal(a.uiState, 'watch');
    assert.equal(a.playingIndex, 0);
    assert.equal(a.$infoBar.classList.contains('hidden'), false);
});

test('continue watching can be cleaned from its visible action menu even if content vanished', () => {
    const h = harness(['experience-ui.js']), a = h.App;
    let removed = 0, rendered = 0;
    Object.assign(a, { uiState: 'browse', clearBrowseHold() {}, blurSearchInput() {}, blurSettingsInputs() {},
        displayCatalogTitle: s => s, continueItemLabel: () => 'Ancien film', setExclusiveOverlays() {},
        removeContinueEntry() { removed++; return true; }, renderList() { rendered++; } });
    a.showItemActions(null, { entry: { kind: 'vod', id: '404' } });
    const buttons = buttonsBelow(a.$featurePanel);
    assert.deepEqual(buttons.map(b => b.textContent), ['Retirer de Continuer à regarder']);
    buttons[0].click();
    assert.equal(removed, 1);
    assert.equal(rendered, 1);
});

test('browse source contains no long-press deletion or favorite shortcut', () => {
    const remote = fs.readFileSync(path.join(__dirname, '../app/js/remote.js'), 'utf8');
    const browse = fs.readFileSync(path.join(__dirname, '../app/js/browse.js'), 'utf8');
    assert.doesNotMatch(remote, /armBrowseHold|releaseBrowseHold|toggleFavoriteFocused\(\)/);
    assert.doesNotMatch(browse, /maintenir\s*▶|INFO\s*[★a-z]/i);
});

test('selecting a live channel starts playback instead of opening an options menu', () => {
    const browse = fs.readFileSync(path.join(__dirname, '../app/js/browse-nav.js'), 'utf8');
    const home = fs.readFileSync(path.join(__dirname, '../app/js/home-ui.js'), 'utf8');
    assert.doesNotMatch(browse, /showItemActions\(favItem/);
    assert.doesNotMatch(browse, /showItemActions\(chItem/);
    assert.doesNotMatch(home, /showItemActions\(live/);
    assert.match(browse, /App\.playItem\(favItem, 'live', \{ liveFavorites: true \}\)/);
    assert.match(home, /App\.playItem\(live, 'live', \{ liveFavorites: row.id === 'favorites' \|\| row.id === 'my-list' \}\)/);
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../app/js/experience-ui.js'), 'utf8'),
        /item\.kind === 'live' \? 'Regarder'/);
});

test('series bookmarks merge with followed episodes once per viewer without dropping history', () => {
    const h = harness(['storage.js', 'favorites.js', 'follow.js']);
    const a = h.App, values = {};
    let scope = 'first';
    const series = ['1','2','3'].map(seriesId => ({ kind: 'series', seriesId }));
    Object.assign(a, { catalogItems: () => series, profileScope: () => scope, toast() {},
        getProfileValue: key => values[scope + key] || '',
        setProfileValue: (key, value) => { values[scope + key] = value; } });
    a.setProfileValue(h.Storage.KEYS.favSeries, JSON.stringify([{ seriesId: '1' }, { seriesId: '2' }]));
    a.setProfileValue(h.Storage.KEYS.followedSeries, JSON.stringify([{ seriesId: '1', seenIds: ['e1'] }]));
    assert.equal(a.listFavoriteSeries().length, 2);
    assert.deepEqual([...a.getFollowedSeriesEntry('1').seenIds], ['e1']);
    assert.ok(a.isFollowedSeries(series[1]));
    assert.equal(a.toggleFavoriteSeries(series[0]), false);
    assert.equal(a.isFollowedSeries(series[0]), false);
    a.FOLLOW_MAX = 1;
    assert.equal(a.toggleFollowSeries(series[2]), true);
    assert.equal(a.countFavoriteSeries(), 2);
    scope = 'second';
    assert.equal(a.countFavoriteSeries(), 0);
    scope = 'first';
    assert.equal(a.isFavoriteSeries(series[0]), false);
    assert.equal(a.countFavoriteSeries(), 2);
});

test('manual unlabelled subtitles survive pause, seek and reopening only on the chosen item', () => {
    const h = harness(['storage.js', 'catalog.js', 'profiles.js', 'tracks-ui.js', 'playback.js']);
    const a = h.App, calls = [];
    let item = { kind: 'vod', id: '42' }, seeking = false, token = 1;
    Object.assign(a, { playingItem: () => item, catalogSourceFingerprint: () => 'demo',
        toast() {}, renderTracksPanel() {}, isSeekablePlaying: () => false, setVodBufferingUi() {} });
    h.Player = { getPlaybackToken: () => token, isSeeking: () => seeking, selectSubtitleTrack: () => true,
        setSubtitlesOff() {}, applyPreferredTracks(audio, text) { calls.push(text); return { audio: true, text: true }; } };
    a.tracksRows = [{ kind: 'text', lang: '', index: 4, label: 'Track 4' }];
    a.tracksFocus = 0;
    a.applyTracksSelection();
    a.onPlayerStatus('playing');
    seeking = true;
    h.tick(400);
    assert.equal(calls.length, 0);
    seeking = false;
    a.onPlayerStatus('seeked');
    h.tick(400);
    assert.equal(calls.pop().index, 4);
    token++;
    a.applyStoredTrackPrefs();
    assert.equal(calls.pop().index, 4);
    item = { kind: 'vod', id: '43' };
    a.applyStoredTrackPrefs();
    assert.equal(calls.pop(), 'off');
    item.id = '42';
    a.updateViewer({ subtitles: 'fr' });
    a.applyStoredTrackPrefs();
    assert.equal(calls.pop(), 'fr');
    a.scheduleTrackPreferences();
    token++;
    h.tick(400);
    assert.equal(calls.length, 0);
});
