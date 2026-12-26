/* Local browser regression for compact TV search shelves; uses no provider.
 * Run with Playwright: node tests/browser-search-layout.js
 * Set BROWSER_EXECUTABLE for a system Chromium. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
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
        });
        for (const [width, height] of [[960, 540], [1024, 576], [1280, 720], [1920, 1080]]) {
            await page.setViewportSize({ width, height });
            for (const [mode, columns] of [['standard', 10], ['large', 8], ['largest', 6]]) {
                const result = await page.evaluate(({ mode, columns }) => {
                    const root = document.documentElement;
                    root.setAttribute('data-cover-layout', mode);
                    root.style.setProperty('--category-cover-columns', columns);
                    const items = Array.from({ length: 112 }, (_, i) => ({
                        kind: 'vod', item: { kind: 'vod', name: 'Film de démonstration ' + i },
                        title: 'Film de démonstration ' + i, meta: '2026'
                    }));
                    // Render a catalogue track using the very same windowing helper.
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
                        { id: 'search-series', title: 'Séries', items: items.slice(0, 3) },
                        { id: 'search-vod', title: 'Films', items }
                    ];
                    App.$searchQuery.value = 'Demo';
                    App.searchShellFocus = { zone: 'query', rowIndex: 0, itemIndex: 0 };
                    App.renderSearchShell();
                    App.updateSearchFocusUi();
                    const track = App.$searchShellRows.querySelector('[data-row="1"] .home-row-track');
                    const art = track.querySelector('.home-card-art').getBoundingClientRect();
                    const same = Math.abs(homeArt.width - art.width) < 1 &&
                        Math.abs(homeArt.height - art.height) < 1 && homeHeight === track.clientHeight;
                    const first = App.$searchShellRows.querySelector('.home-row .home-card');
                    const hostBounds = App.$searchShellRows.getBoundingClientRect();
                    const firstVisible = first.getBoundingClientRect().bottom <= hostBounds.bottom;
                    App.moveSearchFocus(1, 0);
                    App.moveSearchFocus(1, 0);
                    let maxCards = 0, allVisible = true, stable = true;
                    for (let i = 1; i < items.length; i++) {
                        const before = track.scrollLeft;
                        const step = track.querySelector('.home-card').offsetWidth + 16 * (innerWidth / 1920 > 1 ? innerWidth / 1920 : 1);
                        App.moveSearchFocus(0, 1);
                        const focused = document.activeElement;
                        const box = focused.getBoundingClientRect();
                        const view = track.getBoundingClientRect();
                        const pane = App.$searchShellRows.getBoundingClientRect();
                        allVisible = allVisible && focused.getAttribute('data-item') === String(i) &&
                            box.left >= view.left - 1 && box.right <= view.right + 1 &&
                            box.top >= pane.top - 1 && box.bottom <= pane.bottom + 1;
                        stable = stable && Math.abs(track.scrollLeft - before) <= step + 2;
                        maxCards = Math.max(maxCards, track.querySelectorAll('.home-card').length);
                    }
                    App.moveSearchFocus(0, -1);
                    const canGoBack = App.searchShellFocus.itemIndex === 110;
                    return { same, firstVisible, allVisible, stable, maxCards, canGoBack,
                        artWidth: art.width, artHeight: art.height, pane: hostBounds.height,
                        buttons: App.$searchShellRows.querySelectorAll('button').length };
                }, { mode, columns });
                const context = width + 'x' + height + ' ' + mode + ' ' + JSON.stringify(result);
                assert.ok(result.same, 'Catalogue/search dimensions differ: ' + context);
                assert.ok(result.firstVisible, 'First result clipped: ' + context);
                assert.ok(result.allVisible, 'Focus clipped: ' + context);
                assert.ok(result.stable, 'Horizontal scroll jumped: ' + context);
                assert.ok(result.maxCards < 35, 'Too many mounted cards: ' + context);
                assert.ok(result.canGoBack, context);
                assert.equal(result.buttons, 0, context);
                console.log('PASS ' + context);
            }
        }
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
