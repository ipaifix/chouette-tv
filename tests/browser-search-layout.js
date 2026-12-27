/* Local browser regression for compact TV search shelves; uses no provider.
 * Run with Playwright: node tests/browser-search-layout.js
 * Set BROWSER_EXECUTABLE for a system Chromium and SEARCH_LAYOUT_SCREENSHOTS
 * to capture screenshots of the three cover sizes at 720p. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
    const output = process.env.SEARCH_LAYOUT_SCREENSHOTS;
    if (output) fs.mkdirSync(output, { recursive: true });
    try {
        const page = await browser.newPage();
        const appPath = path.resolve(__dirname, '../app');
        const html = fs.readFileSync(path.join(appPath, 'index.html'), 'utf8')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
            .replace(/<link\b[^>]*>/g, '');
        await page.setContent(html);
        await page.addStyleTag({ path: path.join(appPath, 'css/style.css') });
        await page.addScriptTag({ content: 'var App = {}; var I18n = { t: function (s) { return s; } };' });
        for (const file of ['home-ui.js', 'search-ui.js']) {
            await page.addScriptTag({ path: path.join(appPath, 'js', file) });
        }
        await page.evaluate(() => {
            document.querySelectorAll('body > :not(#channel-list)').forEach(el => el.classList.add('hidden'));
            Object.assign(App, {
                $list: document.getElementById('channel-list'),
                $homeMain: document.getElementById('home-main'),
                $homeRows: document.getElementById('home-rows'),
                $searchMain: document.getElementById('search-main'),
                $searchShellRows: document.getElementById('search-shell-rows'),
                $searchQuery: document.getElementById('search-query-shell'),
                $searchShellMeta: document.getElementById('search-shell-meta'),
                $listCol: document.getElementById('channel-list-col'),
                displayCatalogTitle: s => s, homeMetaForCatalogItem: () => '2026',
                isShellRailFocused: () => false, updateRailFocusUi() {}, renderRail() {}
            });
            document.getElementById('home-rail').classList.remove('hidden');
            const nav = document.getElementById('home-rail-nav');
            nav.innerHTML = [
                ['home', 'Accueil'], ['live', 'En direct'], ['vod', 'Films'],
                ['series', 'Séries'], ['search', 'Recherche'], ['settings', 'Réglages']
            ].map(([icon, title]) => '<button class="home-rail-btn' +
                (icon === 'search' ? ' is-active is-secondary-start' : '') +
                '" data-ui-icon="' + icon + '">' + title + '</button>').join('');
            const colors = ['#38566c', '#664858', '#754331', '#344b61', '#426d64', '#362d58', '#875739', '#344d42'];
            function artwork(i) {
                const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240">' +
                    '<rect width="160" height="240" fill="' + colors[i % colors.length] + '"/>' +
                    '<circle cx="' + (55 + i % 5 * 10) + '" cy="81" r="37" fill="#d8ba88" opacity=".8"/>' +
                    '<path d="M0 180 L64 96 L110 159 L139 117 L160 140 V240 H0Z" fill="#101620" opacity=".9"/>' +
                    '<text x="80" y="207" font-family="Arial" font-size="12" fill="white" text-anchor="middle" font-weight="bold">DEMO</text>' +
                    '<text x="80" y="224" font-family="Arial" font-size="10" fill="#c6d3dd" text-anchor="middle">' +
                    (i + 1) + '</text></svg>';
                return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            }
            const titles = ['La traversée des montagnes', 'L’écho du temps', 'Au-delà des étoiles',
                'Les nuits de décembre', 'Au cœur de la forêt', 'Le retour à la maison',
                'Les secrets du lac', 'Le dernier voyage', 'Un long dimanche', 'La lumière du Nord'];
            function card(kind, name, i) {
                const item = { kind, name, logo: artwork(i) };
                return { kind, item, title: name, meta: '2026', logo: item.logo };
            }
            const items = Array.from({ length: 112 }, (_, i) =>
                card('vod', titles[i % titles.length] + ' ' + (i + 1), i));
            const series = ['Les explorateurs', 'Les chroniques du Nord', 'La grande aventure']
                .map((name, i) => card('series', name, i + 2));
            window.setupSearchFixture = function (mode, columns) {
                const root = document.documentElement;
                root.setAttribute('data-cover-layout', mode);
                root.style.setProperty('--category-cover-columns', columns);
                App.$list.className = 'is-shell is-home is-section-rows';
                App.$homeMain.classList.remove('hidden');
                App.$searchMain.classList.add('hidden');
                App.$homeRows.innerHTML = '<section class="home-row has-section-covers is-active"><div class="home-row-title">Films</div><div class="home-row-track"></div></section>';
                const homeTrack = App.$homeRows.querySelector('.home-row-track');
                App.mountShelfCardWindow(homeTrack, { items }, 0, 0, item => item);
                const homeArt = homeTrack.querySelector('.home-card-art').getBoundingClientRect();
                const homeHeight = homeTrack.clientHeight;
                App.uiState = 'search';
                App.showSearchPane();
                App.searchRows = [
                    { id: 'search-series', title: 'Séries', items: series },
                    { id: 'search-vod', title: 'Films', items }
                ];
                App.$searchQuery.value = 'Demo';
                App.searchShellFocus = { zone: 'query', rowIndex: 0, itemIndex: 0 };
                App.renderSearchShell();
                App.updateSearchFocusUi();
                return { homeArt, homeHeight };
            };
        });
        for (const [width, height] of [[1280, 720], [960, 540], [1024, 576], [1920, 1080]]) {
            await page.setViewportSize({ width, height });
            for (const [mode, columns] of [['standard', 10], ['large', 8], ['largest', 6]]) {
                const result = await page.evaluate(({ mode, columns }) => {
                    const { homeArt, homeHeight } = window.setupSearchFixture(mode, columns);
                    const host = App.$searchShellRows;
                    const track = host.querySelector('[data-row="1"] .home-row-track');
                    const art = track.querySelector('.home-card-art').getBoundingClientRect();
                    const same = Math.abs(homeArt.width - art.width) < 1 &&
                        Math.abs(homeArt.height - art.height) < 1 && homeHeight === track.clientHeight;
                    const first = host.querySelector('.home-row .home-card');
                    const pane = host.getBoundingClientRect();
                    const firstVisible = first.getBoundingClientRect().bottom <= pane.bottom + 1;
                    const titleSize = parseFloat(getComputedStyle(first.querySelector('.home-card-title')).fontSize);
                    App.moveSearchFocus(1, 0);
                    App.moveSearchFocus(1, 0);
                    let maxCards = 0, allVisible = true, stable = true, firstFailure = null;
                    function check(i) {
                        const focused = document.activeElement;
                        const box = focused.getBoundingClientRect();
                        const view = track.getBoundingClientRect();
                        const bounds = host.getBoundingClientRect();
                        const visible = focused.getAttribute('data-item') === String(i) &&
                            box.left >= view.left - 1 && box.right <= view.right + 1 &&
                            box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1;
                        if (!visible && !firstFailure) firstFailure = {
                            index: i, actual: focused.getAttribute('data-item'),
                            card: box.toJSON(), track: view.toJSON(), pane: bounds.toJSON()
                        };
                        allVisible = allVisible && visible;
                        maxCards = Math.max(maxCards, track.querySelectorAll('.home-card').length);
                    }
                    check(0);
                    for (const direction of [1, -1]) {
                        for (let i = direction > 0 ? 1 : 110; i >= 0 && i < 112; i += direction) {
                            const before = track.scrollLeft;
                            const card = track.querySelector('.home-card');
                            const step = card.offsetWidth + parseFloat(getComputedStyle(card).marginRight);
                            App.moveSearchFocus(0, direction);
                            check(i);
                            stable = stable && Math.abs(track.scrollLeft - before) <= step + 2;
                        }
                    }
                    return { viewport: [innerWidth, innerHeight], same, firstVisible, allVisible, stable,
                        maxCards, canGoBack: App.searchShellFocus.itemIndex === 0, titleSize,
                        artWidth: art.width, artHeight: art.height, pane: pane.height, firstFailure,
                        buttons: host.querySelectorAll('button').length };
                }, { mode, columns });
                const context = width + 'x' + height + ' ' + mode + ' ' + JSON.stringify(result);
                console.log(context);
                if (output && height === 720) {
                    // Capture the actual fixture at 1280 × 720 before asserting, even on failure.
                    await page.evaluate(({ mode, columns }) => window.setupSearchFixture(mode, columns), { mode, columns });
                    await page.waitForFunction(() => {
                        const imgs = document.querySelectorAll('#search-shell-rows [data-row="0"] img');
                        return imgs.length === 3 && Array.from(imgs).every(img => img.naturalWidth > 0);
                    });
                    await page.screenshot({ path: path.join(output, mode + '-search.png') });
                    await page.evaluate(() => { App.moveSearchFocus(1, 0); App.moveSearchFocus(1, 0); });
                    await page.waitForFunction(() => document.querySelector('#search-shell-rows .home-card.focused img')?.naturalWidth > 0);
                    await page.screenshot({ path: path.join(output, mode + '-films.png') });
                }
                assert.ok(result.same, 'Catalogue/search dimensions differ: ' + context);
                assert.ok(result.firstVisible, 'First result clipped: ' + context);
                assert.ok(result.allVisible, 'Focus clipped: ' + context);
                assert.ok(result.stable, 'Horizontal scroll jumped: ' + context);
                assert.ok(result.maxCards < 35, 'Too many mounted cards: ' + context);
                assert.ok(result.canGoBack, context);
                assert.ok(result.titleSize >= 16, 'Cover titles too small: ' + context);
                assert.equal(result.buttons, 0, context);
                console.log('PASS ' + width + '×' + height + ' ' + mode);
            }
        }
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
