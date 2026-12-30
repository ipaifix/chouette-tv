/* Optional integration checks: npm-installed playwright + its Firefox browser.
 * No real IPTV account is used. All requests stay on the local fixture server.
 * Install the matching browser with: playwright install firefox */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const browsers = require('playwright');

async function main() {
    const root = path.resolve(__dirname, '../app');
    let seriesInfoRequests = 0;
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/player_api.php' && url.searchParams.get('action') === 'get_series_info') {
            assert.equal(url.searchParams.get('series_id'), 'series-1');
            const request = ++seriesInfoRequests;
            setTimeout(() => {
                res.writeHead(request === 1 ? 503 : 200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(request === 1 ? {} : {
                    info: { name: 'Demo Series' },
                    episodes: { '1': [
                        { id: 'later-fixture', title: 'Second', episode_num: 2 },
                        { id: '', title: 'Invalid', episode_num: 0 },
                        { id: 'queued-fixture', title: 'First', episode_num: 1 }
                    ] }
                }));
            }, 200);
            return;
        }
        if (url.pathname === '/$WEBAPIS/webapis/webapis.js') {
            res.writeHead(200, { 'Content-Type': 'application/javascript' });
            res.end('/* Samsung library is absent in desktop browsers. */');
            return;
        }
        const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
            res.writeHead(404); res.end(); return;
        }
        const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png' };
        res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    let browser;
    try {
        const engine = process.env.BROWSER_ENGINE || 'firefox';
        if (!['firefox', 'chromium'].includes(engine)) { throw Error('Unsupported BROWSER_ENGINE'); }
        browser = await browsers[engine].launch({ headless: true,
            ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'fr-FR' });
        const page = await context.newPage();
        const errors = [];
        const external = [];
        page.on('pageerror', err => errors.push(err.message));
        await context.route('**/*', route => {
            if (new URL(route.request().url()).origin === origin) { return route.continue(); }
            external.push(route.request().resourceType());
            return route.abort();
        });
        await page.goto(origin);
        await page.waitForFunction(() => App.uiState === 'wizard');
        assert.equal(await page.locator('#setup-wizard').isVisible(), true);
        assert.equal(await page.locator('#wizard-title').innerText(), 'Welcome');
        assert.equal(await page.locator('#wizard-body .focused.is-current').innerText(), 'English');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => App.uiState === 'exit');
        assert.equal(await page.locator('#exit-confirm').isVisible(), true);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => App.uiState === 'wizard');
        assert.equal(await page.locator('#setup-wizard').isVisible(), true);
        console.log('PASS first launch → wizard → BACK → quit confirmation → wizard');

        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => App.wizardStep === 'kind' && I18n.lang() === 'fr');

        await page.evaluate(() => {
            App.showSettings();
            App.$settingXtreamServer.value = 'https://demo.invalid';
            App.$settingXtreamUser.value = 'new-account';
            App.$settingXtreamPass.value = '';
            App.saveSettings();
        });
        assert.equal(await page.evaluate(() => App.uiState), 'settings');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.xtreamUser)), '');
        console.log('PASS incomplete credentials stay in Settings without saving');

        for (const ok of [false, true]) {
            const playlistUrl = origin + '/setup-fixture.m3u';
            await page.route(url => url.origin + url.pathname === playlistUrl, async route => {
                await page.waitForFunction(() => window.releaseSetupPlaylist === true);
                await route.fulfill({
                    status: ok ? 200 : 503,
                    body: ok ? '#EXTM3U\n#EXTINF:-1,Demo Live\n' + origin + '/fixture.ts\n' : ''
                });
            }, { times: 1 });
            await page.evaluate(url => {
                window.releaseSetupPlaylist = false;
                App.showSetupWizard();
                App.wizardKind = 'm3u';
                App.wizardDraft.m3u = url;
                App.wizardDraft.profileName = 'Athéna';
                App.wizardStep = 'avatar';
                App.renderWizardStep();
            }, playlistUrl);
            await page.locator('#wizard-body .profile-avatar-btn.is-current').click();
            assert.equal(await page.locator('#setup-wizard').isVisible(), false);
            assert.equal(await page.locator('#catalog-skeleton').isVisible(), true);
            assert.equal(await page.locator('#channel-list').isVisible(), false);
            for (const icon of ['home', 'live', 'vod', 'series', 'search', 'settings']) {
                const button = page.locator('#catalog-skeleton button[data-ui-icon="' + icon + '"]');
                assert.equal(await button.isVisible(), true);
                assert.equal(await button.isDisabled(), true);
            }
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('#exit-confirm').isVisible(), true);
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('#catalog-skeleton').isVisible(), true);
            await page.evaluate(() => { window.releaseSetupPlaylist = true; });
            await page.waitForFunction(expected => App.uiState === expected, ok ? 'browse' : 'settings');
            assert.equal(await page.locator('#catalog-skeleton').isVisible(), false);
            assert.equal(await page.locator(ok ? '#home-main' : '#settings').isVisible(), true);
        }
        console.log('PASS delayed setup playlist uses catalog skeleton until success or error');

        await page.evaluate(base => {
            const cat = {
                live: { categories: [{ id: 'france', name: 'France FHD' }, { id: 'tv', name: 'TV' }], items: Array.from({ length: 28 }, (_, i) => ({
                    kind: 'live', name: i === 0 ? '|FR| Demo Live' : 'Channel ' + (i + 1),
                    id: 'live-' + (i + 1), categoryId: i < 22 ? 'france' : 'tv', url: base + '/fixture-' + (i + 1) + '.ts',
                    logo: base + '/icon-117.png'
                })) },
                vod: { categories: [{ id: 'films', name: 'Films' }], items: [{ kind: 'vod', name: 'Demo Film', originalLanguage: 'en', id: 'film-1', categoryId: 'films', url: base + '/fixture.mp4', logo: base + '/icon-117.png' }] },
                series: { categories: [{ id: 'series', name: 'Séries' }], items: [{ kind: 'series', name: '|FR| Demo Series', id: 'series-1', seriesId: 'series-1', categoryId: 'series', logo: base + '/icon-117.png' }] }
            };
            Storage.set(Storage.KEYS.playlistUrl, base + '/fixture.m3u');
            localStorage.setItem('chouette-tv.catalogCache', JSON.stringify({ v: 1, savedAt: Date.now(), fingerprint: App.catalogSourceFingerprint(), catalog: cat }));
        }, origin);
        await page.reload();
        await page.waitForFunction(() => App.uiState === 'browse' && App.catalogItems('vod').length === 1);
        await page.evaluate(() => {
            ['Lou', 'Camille', 'Sam', 'Alex', 'Dominique', 'Jo', 'Maximilien du salon'].forEach(name => App.addViewer(name));
            Storage.flush();
        });
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.reload();
        const profile = page.locator('.profile-picker-card.focused:visible');
        assert.equal(await profile.innerText(), 'Athéna');
        async function assertCenteredRows(expectedRows) {
            const rows = await page.locator('.profile-picker-card').evaluateAll(cards => {
                const bounds = new Map();
                for (const card of cards) {
                    const rect = card.getBoundingClientRect();
                    const row = bounds.get(rect.top) || { left: rect.left };
                    row.right = rect.right;
                    bounds.set(rect.top, row);
                }
                return [...bounds.values()].map(row => row.left - (innerWidth - row.right));
            });
            assert.equal(rows.length, expectedRows);
            rows.forEach(difference => assert.ok(Math.abs(difference) <= 1));
        }
        await assertCenteredRows(2);
        await page.keyboard.press('ArrowRight');
        assert.equal(await profile.innerText(), 'Lou');
        await page.keyboard.press('ArrowDown');
        assert.equal(await profile.innerText(), 'Maximilien du salon');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await profile.innerText(), 'Maximilien du salon');
        await page.keyboard.press('ArrowUp');
        const highlighted = await profile.innerText();
        assert.notEqual(highlighted, 'Maximilien du salon');
        await page.keyboard.press('ArrowDown');
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 10009, bubbles: true })));
        assert.equal(await page.locator('#exit-confirm').isVisible(), true);
        assert.equal(await page.evaluate(() => App.exitChoiceYes), false);
        await page.keyboard.press('Enter');
        assert.equal(await profile.innerText(), 'Maximilien du salon');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => App.currentViewer().name), 'Maximilien du salon');
        await page.evaluate(() => Storage.flush());
        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.reload();
        assert.equal(await profile.innerText(), 'Maximilien du salon');
        await assertCenteredRows(1);
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => App.uiState === 'browse');
        console.log('PASS single-profile boot, wrapped profile grid, exit cancellation and last viewer');
        assert.equal(await page.locator('#home-main').isVisible(), true);
        assert.ok((await page.locator('#home-rows').innerText()).includes('Demo Film'));
        assert.deepEqual(await page.locator('#home-rows .home-row-title').allInnerTexts(),
            ['Récemment ajouté dans Séries', 'Récemment ajouté dans Films']);
        assert.deepEqual(await page.locator('#home-rows .home-card-meta').allInnerTexts(), ['Langue originale : en']);
        console.log('PASS cached live/films/series catalog restores and renders');

        const rail = page.locator('#home-rail-nav');
        const profileLogo = rail.locator('[data-rail-id="profile"]');
        assert.equal(await profileLogo.locator('img').getAttribute('src'), 'icon-117.png');
        await rail.locator('[data-rail-id="home"]').focus();
        await page.keyboard.press('ArrowLeft');
        await page.waitForFunction(() => document.activeElement.getAttribute('data-rail-id') === 'profile');
        await page.keyboard.press('Enter');
        await page.locator('.feature-profiles .profile-picker-card.is-current').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('#exit-confirm:visible').waitFor();
        assert.equal(await page.evaluate(() => App.exitChoiceYes), false);
        await page.keyboard.press('Enter');
        await page.locator('.feature-profiles .profile-picker-card.is-current:focus').waitFor();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.activeElement.getAttribute('data-rail-id') === 'profile');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => document.activeElement.getAttribute('data-rail-id') === 'home');
        await profileLogo.locator('img').click();
        await page.locator('.feature-profiles .profile-picker-card.is-current').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('#exit-confirm:visible').waitFor();
        assert.equal(await page.evaluate(() => App.exitChoiceYes), false);
        await page.keyboard.press('Enter');
        await page.locator('.feature-profiles .profile-picker-card.is-current:focus').waitFor();
        await page.keyboard.press('Enter');
        console.log('PASS profile picker opens from the brand logo by remote or click');

        await rail.locator('[data-rail-id="live"]').click();
        const liveFocus = (row, item) => page.waitForFunction(
            ([row, item]) => document.activeElement.getAttribute('data-row') === String(row) &&
                document.activeElement.getAttribute('data-item') === String(item), [row, item]
        );
        await liveFocus(0, 0);
        assert.deepEqual(await page.locator('#home-rows .home-row-title').allInnerTexts(), ['France FHD', 'TV']);
        const programme = page.locator('#home-rows [data-programme-channel="live-1"]');
        assert.equal(await programme.textContent(), '');
        await page.evaluate(() => {
            const nowNext = EPG.nowNext;
            EPG.nowNext = id => id === 'live-1' ? { now: { title: 'Journal du soir' } } : nowNext(id);
            App.refreshLiveProgrammes();
            EPG.nowNext = nowNext;
        });
        assert.equal(await programme.textContent(), 'Journal du soir');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.item), '0');
        await page.evaluate(() => App.refreshLiveProgrammes());
        assert.equal(await programme.textContent(), '');
        const oldCard = await page.locator('#home-rows .home-card[data-row="1"][data-item="0"]').elementHandle();
        await page.keyboard.press('ArrowDown');
        await liveFocus(1, 0);
        assert.equal(await oldCard.evaluate(card => document.activeElement === card), true);
        await page.keyboard.press('ArrowUp');
        await liveFocus(0, 0);
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.id === 'section-guide-entry');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => App.uiState === 'feature' &&
            document.querySelector('#feature-panel').classList.contains('feature-guide'));
        assert.equal(await page.locator('#section-guide-entry').isVisible(), true);
        assert.equal(await page.locator('.feature-guide').getAttribute('aria-modal'), null);
        const firstGuideAction = page.locator('.feature-guide .feature-actions button').first();
        await firstGuideAction.focus();
        await page.keyboard.press('Enter');
        assert.equal(await firstGuideAction.getAttribute('aria-pressed'), 'true');
        assert.equal(await firstGuideAction.evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('ArrowRight');
        const nowFilter = page.locator('[data-guide-control="now-only"]');
        assert.equal(await nowFilter.evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('Enter');
        assert.equal(await nowFilter.getAttribute('aria-pressed'), 'true');
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        assert.equal(await firstGuideAction.getAttribute('aria-pressed'), 'false');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.locator('.guide-row').first().evaluate(el => el === document.activeElement), true);
        for (let row = 0; row < 8; row++) { await page.keyboard.press('ArrowDown'); }
        assert.equal(await page.evaluate(() => document.activeElement.dataset.guideControl), 'next-page');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.guideControl), 'channel-0');
        await page.keyboard.press('ArrowUp');
        assert.equal(await firstGuideAction.evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.dataset.railId === 'live');
        await page.evaluate(() => App.refreshVisibleGuide());
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'live');
        await page.keyboard.press('ArrowDown');
        assert.equal(await firstGuideAction.evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => document.activeElement.dataset.railId === 'vod');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => App.uiState === 'browse' && App.contentType === 'vod');
        await rail.locator('[data-rail-id="live"]').click();
        await page.locator('#section-guide-entry').click();
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => App.uiState === 'browse');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.id === 'section-guide-entry');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.dataset.railId === 'live');
        await page.keyboard.press('ArrowDown');
        await liveFocus(0, 0);
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.id === 'section-guide-entry');
        await page.keyboard.press('ArrowLeft');
        await liveFocus(0, 0);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowRight');
        await liveFocus(0, 1);
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowLeft');
        await liveFocus(0, 0);

        async function reorderLiveCatalog(reordered) {
            await page.evaluate(reordered => {
                const catalog = App.normalizeCatalog(App.catalog);
                const items = catalog.live.items.map(item => ({ ...item }));
                [items[0], items[1]] = [items[1], items[0]];
                catalog.live.items = items;
                if (reordered !== (items[0].id === 'live-2')) { throw Error('Unexpected fixture order'); }
                App.applyCatalogSoft(catalog);
            }, reordered);
        }
        await reorderLiveCatalog(true);
        await liveFocus(0, 1);
        assert.match(await page.locator('#home-rows .home-card.focused').innerText(), /Demo Live/);
        await reorderLiveCatalog(false);
        await liveFocus(0, 0);
        await page.setViewportSize({ width: 960, height: 540 });
        await page.waitForFunction(() => matchMedia('(max-width: 1150px)').matches);
        const clippedTabs = await page.locator('#home-rail-nav').evaluate(nav => {
            const right = nav.getBoundingClientRect().right;
            return Array.from(nav.children).filter(el => el.offsetWidth && el.getBoundingClientRect().right - right > 1)
                .map(el => el.dataset.railId);
        });
        assert.deepEqual(clippedTabs, []);
        await page.setViewportSize({ width: 1920, height: 1080 });
        console.log('PASS live category rows, guide focus and compact menu');

        await page.keyboard.press('ArrowRight');
        await liveFocus(0, 1);
        await page.keyboard.press('ArrowLeft');
        await liveFocus(0, 0);
        await page.keyboard.press('ArrowRight');
        await liveFocus(0, 1);
        await page.keyboard.press('ArrowRight');
        await liveFocus(0, 2);
        await page.keyboard.down('ArrowLeft');
        await liveFocus(0, 1);
        await page.keyboard.down('ArrowLeft');
        await liveFocus(0, 0);
        await page.keyboard.down('ArrowLeft');
        await page.waitForTimeout(600);
        assert.equal(await page.evaluate(() => App.listLevel), 'categories');
        await page.keyboard.up('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.down('ArrowLeft');
        await page.waitForFunction(() => App.listLevel === 'content');
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('ArrowLeft');
        assert.equal(await page.locator('#home-rail-nav').isVisible(), true);
        assert.equal(await page.locator('#home-rows').isVisible(), false);
        assert.equal(await page.locator('#channel-list-title').textContent(), 'France FHD');
        assert.deepEqual(await page.evaluate(() => [App.posterSource.length, App.focusedIndex]), [22, 0]);
        await page.keyboard.press('ArrowRight');
        for (const [width, height] of [[1280, 720], [1920, 1080]]) {
            await page.setViewportSize({ width, height });
            await page.waitForFunction(() => {
                const grid = document.getElementById('channel-items');
                const first = grid.querySelector('[data-index="0"]');
                const second = grid.querySelector('[data-index="' + App.posterCols() + '"]');
                if (!first || !second) { return false; }
                const bounds = grid.getBoundingClientRect();
                const row = second.getBoundingClientRect();
                return row.top > first.getBoundingClientRect().top &&
                    row.bottom <= bounds.bottom && getComputedStyle(second).opacity === '1';
            });
        }
        await page.keyboard.press('ArrowDown');
        await page.locator('#channel-items .focused[data-index="11"]').waitFor();
        await page.keyboard.press('ArrowDown');
        await page.locator('#channel-items .focused[data-index="21"]').waitFor();
        await page.keyboard.press('ArrowUp');
        await page.locator('#channel-items .focused[data-index="11"]').waitFor();
        await page.keyboard.press('ArrowUp');
        await page.locator('#channel-items .focused[data-index="1"]').waitFor();
        await reorderLiveCatalog(true);
        const posterFocus = page.locator('#channel-items .focused[data-index="0"]');
        await posterFocus.waitFor();
        assert.equal(await posterFocus.evaluate(card => document.activeElement === card), true);
        assert.equal(await page.evaluate(() => App.posterSource[App.focusedIndex].item.id), 'live-2');
        await reorderLiveCatalog(false);
        await page.locator('#channel-items .focused[data-index="1"]').waitFor();
        await page.keyboard.press('Escape');
        await liveFocus(0, 0);
        console.log('PASS long Left opens the category grid and Back restores the shelf focus');

        await page.evaluate(() => App.openContentList(null, 0));
        const gridGuide = page.locator('#live-guide-entry');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.id === 'live-guide-entry');
        await page.keyboard.press('ArrowLeft');
        await page.waitForFunction(() => document.activeElement.dataset.index === '0');
        await gridGuide.focus();
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(() => document.activeElement.dataset.index === '1');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.id === 'live-guide-entry');
        await page.keyboard.press('ArrowLeft');
        await page.waitForFunction(() => document.activeElement.dataset.index === '0');
        await page.evaluate(() => App.enterType('live'));
        await liveFocus(0, 0);
        console.log('PASS Guide arrows and catalogue refresh preserve visible poster focus');

        async function holdPosterOK(card, added) {
            await page.keyboard.down('Enter');
            const badge = card.locator('.poster-saved');
            await badge.waitFor({ state: added ? 'visible' : 'hidden' });
            await page.keyboard.down('Enter');
            await page.keyboard.up('Enter');
            assert.equal(await badge.isVisible(), added);
            assert.equal(await page.locator('#feature-panel').isVisible(), false);
            if (added) { assert.ok(await badge.evaluate(el => el.classList.contains('is-new'))); }
        }

        for (const tab of ['live', 'vod', 'series']) {
            await rail.locator('[data-rail-id="' + tab + '"]').click();
            const first = page.locator('#home-rows .home-card.focused');
            const title = await first.locator('.home-card-title').textContent();
            const previousCreds = tab === 'series' ? await page.evaluate(base => {
                const creds = App.xtreamCreds;
                App.xtreamCreds = { base, username: 'demo', password: 'demo' };
                return creds;
            }, origin) : null;
            await holdPosterOK(first, true);
            if (tab === 'series') {
                await page.getByText('Impossible de charger l’épisode à reprendre', { exact: true }).waitFor();
                assert.equal(await page.evaluate(() => App.isFollowedSeries(App.catalogItems('series')[0])), true);
                await page.keyboard.down('Enter');
                await page.waitForFunction(() => App.homeRows.some(row => row.id === 'continue'));
                await page.keyboard.up('Enter');
                assert.equal(seriesInfoRequests, 2);
                assert.equal(await page.evaluate(() => App.listContinueEntries('series')[0].id), 'queued-fixture');
            }
            if (tab === 'vod') {
                assert.ok((await page.locator('#home-rows .home-row-title').allTextContents()).includes('À regarder plus tard'));
                assert.equal(await page.evaluate(() => JSON.parse(App.getProfileValue(Storage.KEYS.watchLater))[0]), 'film-1');
            }
            assert.equal(await first.locator('.home-card-title').textContent(), title);
            assert.ok(await first.evaluate(card => document.activeElement === card));
            if (tab === 'series') {
                assert.equal(await page.evaluate(() => App.listFavoriteSeries().length), 1);
                await page.keyboard.press('ArrowUp');
                assert.equal(await page.evaluate(() => App.homeRows[App.homeFocus.rowIndex].id), 'favorites');
                await page.keyboard.press('ArrowUp');
                await page.waitForFunction(() => App.homeRows[App.homeFocus.rowIndex].id === 'continue');
                await page.waitForFunction(() => {
                    const firstRow = document.querySelector('#home-rows .home-row');
                    const title = firstRow.querySelector('.home-row-title');
                    const image = firstRow.querySelector('img');
                    return title.textContent === 'Continuer à regarder' && image &&
                        image.complete && image.naturalWidth > 0;
                });
                await page.keyboard.down('Enter');
                await page.waitForFunction(() => !App.homeRows.some(row => row.id === 'continue'));
                await page.keyboard.up('Enter');
                assert.equal(await page.evaluate(() => {
                    const series = App.catalogItems('series')[0];
                    const episode = { kind: 'episode', id: 'queued-fixture', seriesId: series.seriesId, url: 'fixture.mp4' };
                    return App.isFollowedSeries(series) && !App.applyFollowedSeasons(series, [{ episodes: [episode] }]).queued;
                }), true);
                assert.equal(await first.locator('.home-card-title').textContent(), title);
                await page.keyboard.down('Enter');
                await page.waitForFunction(() => App.homeRows.some(row => row.id === 'continue'));
                await page.keyboard.up('Enter');
                assert.equal(await page.evaluate(() => App.isFollowedSeries(App.catalogItems('series')[0])), true);
                assert.equal(await first.locator('.home-card-title').textContent(), title);
            }
            await holdPosterOK(first, false);
            if (tab === 'series') {
                await page.evaluate(creds => {
                    App.xtreamCreds = creds;
                    App.clearResumeKey('episode:queued-fixture');
                    App.renderHomeDash(true);
                }, previousCreds);
            }
        }
        console.log('PASS long OK saves live and movies, retries Xtream series after HTTP 503, and removes/restores the fetched episode');

        await rail.locator('[data-rail-id="vod"]').click();
        await page.evaluate(() => {
            const movies = App.catalogItems('vod');
            const original = movies[0];
            movies.push({ ...original, id: 'film-other', name: 'Autre film' });
            App.setProfileValue(Storage.KEYS.watchLater, JSON.stringify([original.id, 'film-other']));
            App.homeFocus.zone = 'content';
            App.homeFocus.rowIndex = 0;
            App.homeFocus.itemIndex = 0;
            App.renderHomeDash();
        });
        const savedFilms = page.locator('#home-rows .home-row').filter({
            has: page.getByText('À regarder plus tard', { exact: true })
        });
        await page.waitForFunction(() => App.homeRows[App.homeFocus.rowIndex].id === 'watch-later');
        await page.keyboard.down('Enter');
        await savedFilms.locator('.home-card.focused').getByText('Autre film', { exact: true }).waitFor();
        await page.keyboard.up('Enter');
        assert.equal(await savedFilms.locator('.home-card').count(), 1);
        await page.keyboard.down('Enter');
        await savedFilms.waitFor({ state: 'hidden' });
        await page.keyboard.up('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'vod');
        await page.evaluate(() => { App.catalogItems('vod').pop(); });
        console.log('PASS removing saved films focuses the next saved film, then the Films tab');

        const firstShelfPoster = page.locator('#home-rows .home-card-art').first();
        for (const [width, height] of [[1920, 1080], [1280, 720], [7680, 4320]]) {
            await page.setViewportSize({ width, height });
            await rail.locator('[data-rail-id="home"]').click();
            const homeSize = await firstShelfPoster.boundingBox();
            for (const type of ['live', 'vod', 'series']) {
                await rail.locator('[data-rail-id="' + type + '"]').click();
                const posterSize = await firstShelfPoster.boundingBox();
                assert.ok(Math.abs(posterSize.width - homeSize.width) < 1, type + ' width at ' + height + 'p');
                assert.ok(Math.abs(posterSize.height - homeSize.height) < 1, type + ' height at ' + height + 'p');
                await page.evaluate(type => {
                    App.enterType(type);
                    const row = App.homeRows[0];
                    const first = row.items[0];
                    row.items = Array.from({ length: 60 }, (_, i) => ({
                        ...first, name: 'Fixture ' + i + (i % 2 ? ' with a longer catalogue title' : '')
                    }));
                    App.$homeRows.querySelector('.home-row-track').textContent = '';
                    App.$homeRows.querySelector('.home-row-track')._sectionWindow = '';
                    App.updateHomeFocusUi();
                }, type);
                for (const [direction, end] of [['ArrowRight', 18], ['ArrowLeft', 0]]) {
                    let item = direction === 'ArrowRight' ? 0 : 18;
                    while (item !== end) {
                        const next = item + (direction === 'ArrowRight' ? 1 : -1);
                        const card = await page.locator('#home-rows .home-card.focused').elementHandle();
                        const before = await card.evaluate(el => ({
                            left: el.parentElement.scrollLeft,
                            top: el.closest('#home-rows').scrollTop,
                            step: el.offsetWidth + parseFloat(getComputedStyle(el).marginRight)
                        }));
                        await page.keyboard.press(direction);
                        await liveFocus(0, next);
                        const after = await card.evaluate(el => {
                            const track = el.parentElement;
                            const view = track.getBoundingClientRect();
                            const box = document.activeElement.getBoundingClientRect();
                            return { left: track.scrollLeft, top: track.closest('#home-rows').scrollTop,
                                visible: box.left >= view.left && box.right <= view.right,
                                count: track.querySelectorAll('.home-card').length };
                        });
                        assert.ok(after.visible);
                        assert.equal(after.top, before.top);
                        assert.ok(Math.abs(after.left - before.left) <= before.step + 1);
                        assert.ok(after.count < 30);
                        await card.dispose();
                        item = next;
                    }
                }
            }
        }
        await page.setViewportSize({ width: 1920, height: 1080 });
        await rail.locator('[data-rail-id="live"]').click();
        console.log('PASS stable left/right navigation in all three catalogues at 720p, 1080p and 8K');

        for (const [width, height] of [[1366, 768], [1600, 900], [2560, 1440], [3840, 2160], [5120, 2880], [7680, 4320]]) {
            await page.setViewportSize({ width, height });
            await rail.locator('[data-rail-id="home"]').click();
            const homeSize = await firstShelfPoster.boundingBox();
            await rail.locator('[data-rail-id="live"]').click();
            const layout = await page.evaluate(() => {
                const nav = document.querySelector('#home-rail-nav');
                const right = nav.getBoundingClientRect().right;
                return {
                    clipped: Array.from(nav.children).filter(el => el.offsetWidth && el.getBoundingClientRect().right - right > 1)
                        .map(el => el.dataset.railId),
                    overflow: document.documentElement.scrollWidth - innerWidth,
                    rootSize: parseFloat(getComputedStyle(document.documentElement).fontSize),
                    cardWidth: document.querySelector('#home-rows .home-card').getBoundingClientRect().width,
                    rows: document.querySelectorAll('#home-rows .home-row').length
                };
            });
            assert.deepEqual(layout.clipped, []);
            assert.equal(layout.overflow, 0);
            const scale = Math.max(1, height / 1080);
            assert.ok(Math.abs(layout.rootSize - 16 * scale) < 0.03, `root font at ${width}×${height}`);
            assert.ok(Math.abs(layout.cardWidth - homeSize.width) < 1, `catalogue cards at ${width}×${height}`);
            assert.ok(layout.rows >= 2);
        }
        await page.setViewportSize({ width: 1920, height: 1080 });
        console.log('PASS intermediate HD, QHD, 4K, 5K and 8K adapt catalogue density without overflow');

        await page.evaluate(() => {
            App.toggleFavoriteChannel(App.catalogItems('live')[1]);
            App.enterType('live');
        });
        assert.deepEqual(await page.locator('#home-rows .home-row-title').allInnerTexts(),
            ['Favoris', 'France FHD', 'TV']);
        assert.equal(await page.locator('#home-rows .home-card[data-row="0"][data-item="0"] .home-card-title').innerText(),
            'Channel 2');
        await page.evaluate(() => {
            const film = App.catalogItems('vod')[0];
            App.saveResumeMap({ ['vod:' + film.id]: App.buildResumePayload(film, 90, 1800, false) });
        });
        await rail.locator('[data-rail-id="vod"]').click();
        assert.deepEqual(await page.locator('#home-rows .home-row-title').allInnerTexts(),
            ['Continuer à regarder', 'Films']);
        assert.equal(await page.locator('#home-rows .home-card[data-row="0"][data-item="0"] .home-card-title').innerText(),
            'Demo Film');
        await page.evaluate(() => {
            const series = App.catalogItems('series')[0];
            if (!App.isFavoriteSeries(series)) { App.toggleFavoriteSeries(series); }
            const episode = { kind: 'episode', id: 'episode-1', seriesId: 'series-1',
                seriesTitle: 'Demo Series', title: 'Episode 1',
                url: location.origin + '/episode-1.mp4' };
            const resume = App.loadResumeMap();
            resume['episode:episode-1'] = App.buildResumePayload(episode, 90, 1800, false);
            App.saveResumeMap(resume);
            App.enterType('series');
        });
        assert.deepEqual(await page.locator('#home-rows .home-row-title').allInnerTexts(),
            ['Continuer à regarder', 'Favoris', 'Séries']);
        assert.equal(await page.evaluate(() => App.isFollowedSeries(App.catalogItems('series')[0])), true);
        console.log('PASS favorites and resume rows lead their catalogue sections');

        await page.evaluate(() => App.toggleWatchLater(App.catalogItems('vod')[0]));
        await rail.locator('[data-rail-id="home"]').click();
        assert.deepEqual(await page.evaluate(() => App.homeRows[0].items.map(card => card.kind)),
            ['live', 'vod', 'continue', 'continue']);
        assert.match(await page.locator('#home-rows .home-row-title').first().textContent(), /Ma liste$/);
        const homeFilm = page.locator('#home-rows [data-row="0"][data-item="1"] .home-card-art');
        const homePoster = await homeFilm.boundingBox();
        const favoritePoster = await page.locator('#home-rows .home-card[data-row="0"][data-item="0"] .home-card-art').boundingBox();
        assert.ok(Math.abs(homePoster.y - favoritePoster.y) < 1);
        await rail.locator('[data-rail-id="vod"]').click();
        await page.evaluate(() => App.openContentList(App.categories[0].id, 0));
        const categoryPoster = await page.locator('#channel-items [data-index="0"] .poster-art').boundingBox();
        assert.ok(Math.abs(homePoster.width - categoryPoster.width) < 3);
        assert.ok(Math.abs(homePoster.height - categoryPoster.height) < 4);
        await page.evaluate(() => {
            App.toggleWatchLater(App.catalogItems('vod')[0]);
            App.onListBack();
        });
        console.log('PASS home combines personal items into one row with category-sized posters');



        await rail.locator('[data-rail-id="vod"]').click();
        await page.keyboard.press('ArrowUp');
        for (const [direction, target] of [
            ['ArrowLeft', 'live'], ['ArrowLeft', 'home'], ['ArrowRight', 'live'],
            ['ArrowRight', 'vod'], ['ArrowRight', 'series']
        ]) {
            await page.keyboard.press(direction);
            assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), target);
            assert.equal(await page.locator('.home-rail-btn[aria-current="page"]').getAttribute('data-rail-id'), target);
        }
        const activeTab = page.locator('.home-rail-btn[aria-current="page"]');
        const highlight = await activeTab.evaluate(el => getComputedStyle(el).backgroundColor);
        await page.keyboard.press('ArrowDown');
        await page.waitForFunction(() => document.activeElement.classList.contains('home-card'));
        const muted = await activeTab.evaluate(el => getComputedStyle(el).backgroundColor);
        assert.equal(highlight, 'rgb(255, 255, 255)');
        assert.notEqual(muted, highlight);
        assert.equal(await activeTab.getAttribute('data-rail-id'), 'series');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.dataset.railId === 'series');
        assert.equal(await page.evaluate(() => App.contentType), 'series');
        assert.equal(await page.locator('.home-rail-btn[tabindex="0"]').count(), 1);
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('focused') &&
            !document.activeElement.classList.contains('home-rail-btn')), true);
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'series');
        await rail.locator('[data-rail-id="home"]').focus();
        assert.equal(await page.evaluate(() => App.listLevel), 'types');
        assert.equal(await page.evaluate(() => App.homeFocus.zone), 'rail');

        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'search');
        assert.equal(await page.evaluate(() => App.contentType), 'series');
        await page.keyboard.press('Enter');
        await page.keyboard.type('Demo');
        await page.waitForFunction(() => App.searchResults.length === 3);
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'search');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'search-query-shell');
        assert.equal(await page.locator('#search-query-shell').inputValue(), 'Demo');
        await page.keyboard.press('ArrowDown');
        await page.waitForFunction(() => document.activeElement.classList.contains('home-card'));
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'search');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'series');
        assert.equal(await page.locator('.home-rail-btn[aria-current="page"]').getAttribute('data-rail-id'), 'series');
        assert.equal(await page.locator('#search-main').isVisible(), false);
        await rail.locator('[data-rail-id="settings"]').click();
        assert.equal(await page.locator('.home-rail-btn[aria-current="page"]').getAttribute('data-rail-id'), 'settings');
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-rail-id')), 'settings');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => App.uiState), 'browse');
        await rail.locator('[data-rail-id="home"]').click();
        console.log('PASS native and remote rail focus agree, Tab round-trip, current section and stable pane title');

        await page.evaluate(() => App.showSettings());
        const activeSetting = () => page.locator('#settings .focused:visible');
        const settingsGap = await page.locator('#settings-hub-actions').evaluate(host => {
            const [a, b] = host.children;
            return b.getBoundingClientRect().top - a.getBoundingClientRect().bottom;
        });
        assert.ok(settingsGap > 15, `settings gap: ${settingsGap}px`);
        const key = name => page.keyboard.press(name);
        await key('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('home-rail-btn')), true);
        await key('ArrowDown');
        assert.equal(await page.evaluate(() => App.uiState), 'settings');
        assert.equal(await page.evaluate(() => document.activeElement === App.settingsFocusables[App.settingsFocus]), true);
        await key('Enter');
        assert.equal(await activeSetting().getAttribute('id'), 'source-m3u');
        const checkSettingsRailReturn = async (view) => {
            const previousFocus = await activeSetting().elementHandle();
            await key('ArrowUp');
            assert.equal(await page.evaluate(() => document.activeElement.dataset.railId), 'settings');
            await key('ArrowDown');
            assert.equal(await page.evaluate(() => App.settingsView), view);
            assert.equal(await previousFocus.evaluate(el => el === document.activeElement), true);
        };
        await checkSettingsRailReturn('source');
        assert.match(await page.locator('#source-status').innerText(), /Playlist M3U/);
        await key('ArrowLeft');
        await key('Enter');
        assert.equal(await page.locator('#setting-url').isVisible(), false);
        await key('ArrowDown');
        await key('ArrowDown');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-xtream-user');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'setting-xtream-user');
        assert.equal(await page.locator('#setting-xtream-user').getAttribute('readonly'), '');
        await key('Tab');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-xtream-pass');
        await key('Shift+Tab');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-xtream-user');
        await key('ArrowRight');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-xtream-pass');
        await key('Enter');
        await key('Escape');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-xtream-pass');
        await key('Escape');
        await key('ArrowDown');
        await key('Enter');
        assert.equal(await activeSetting().innerText(), 'Langue de l’interface');
        assert.equal(await page.locator('#settings-lang-actions button:visible').count(), 0);
        await key('Enter');
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        await key('ArrowRight');
        await key('Enter');
        assert.equal(await activeSetting().innerText(), 'English');
        await checkSettingsRailReturn('interface-language');
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => document.activeElement === App.settingsFocusables[App.settingsFocus]), true);
        await key('ArrowLeft');
        await key('Enter');
        const back = () => page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 10009, bubbles: true })));
        await back();
        assert.equal(await activeSetting().innerText(), 'Langue de l’interface');
        await back();
        assert.equal(await activeSetting().innerText(), 'Langues');
        await key('ArrowDown');
        await key('Enter');
        await key('Enter');
        await page.keyboard.type('Profil test');
        await key('Escape');
        assert.equal(await page.locator('#toast').innerText(), 'Profil enregistré');
        await checkSettingsRailReturn('profile');
        assert.equal(await page.locator('#setting-profile-name').inputValue(), 'Profil test');
        await key('ArrowDown');
        await key('ArrowRight');
        await key('Enter');
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => document.activeElement === App.settingsFocusables[App.settingsFocus]), true);
        assert.equal(await page.locator('#setting-profile-name').inputValue(), 'Profil test');
        await page.locator('#setting-profile-create').click();
        await key('Enter');
        await page.keyboard.type('Nouveau profil');
        await key('Enter');
        await key('Enter');
        const wizardFocus = page.locator('#wizard-body .focused');
        await key('ArrowRight');
        const avatar = await wizardFocus.getAttribute('aria-label');
        await key('ArrowDown');
        assert.equal(await wizardFocus.getAttribute('aria-label'), avatar);
        assert.equal(await page.locator('#wizard-body button:not(.profile-avatar-btn)').count(), 0);
        await key('Escape');
        await key('Escape');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-profile-create');
        assert.equal(await page.locator('#setting-profile-name').inputValue(), 'Profil test');
        assert.equal(await page.locator('#settings-profile-avatars button').nth(1).getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => App.currentViewer().name), 'Profil test');
        assert.equal(await page.evaluate(() => App.currentViewer().avatar), 'masc');
        await page.locator('#setting-profile-name').click();
        await page.locator('#setting-profile-name').fill('');
        await key('Escape');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-profile-name');
        assert.equal(await page.locator('#setting-profile-name').inputValue(), 'Profil test');
        const existingViewer = await page.evaluate(() => {
            const viewers = App.loadViewers();
            viewers.list = viewers.list.filter(viewer => viewer.name !== 'Jo');
            Storage.set(Storage.KEYS.viewers, JSON.stringify(viewers));
            return viewers.active;
        });
        await page.locator('#setting-profile-create').click();
        await key('Enter');
        await page.keyboard.type('Nouveau profil');
        await key('Enter');
        await key('Enter');
        await key('ArrowRight');
        await key('Enter');
        assert.deepEqual(await page.evaluate(() => {
            const viewer = App.currentViewer();
            return [App.uiState, viewer.name, viewer.avatar];
        }), ['browse', 'Nouveau profil', 'masc']);
        await page.evaluate(id => {
            App.switchViewer(id);
            App.showSettings();
            App.openSettingsDestination('profile');
        }, existingViewer);
        if (process.env.SETTINGS_SCREENSHOT) { await page.screenshot({ path: process.env.SETTINGS_SCREENSHOT }); }
        await key('Escape');
        assert.equal(await activeSetting().innerText(), 'Profils');
        await key('Escape');
        await rail.locator('[data-rail-id="settings"]').click();
        const controls = await page.evaluate(() => {
            const selectors = [
                '[data-rail-id="home"]', '[data-rail-id="live"]', '[data-rail-id="vod"]', '[data-rail-id="series"]',
                '#settings-hub-actions .settings-hub-button', '#setting-refresh', '#info-action-favorite', '#resume-yes'
            ];
            return selectors.map(selector => {
                const button = document.querySelector(selector);
                const icon = getComputedStyle(button, '::before');
                return { radius: getComputedStyle(button).borderRadius, mask: icon.maskImage };
            });
        });
        for (const control of controls) {
            assert.equal(control.radius, controls[0].radius);
            assert.match(control.mask, /data:image/);
        }
        await page.keyboard.press('Escape');
        console.log('PASS remote settings navigation, profile autosave and wizard return focus');

        await page.setViewportSize({ width: 960, height: 540 });
        await rail.locator('[data-rail-id="vod"]').click();
        const standardCover = await firstShelfPoster.boundingBox();
        await rail.locator('[data-rail-id="settings"]').click();
        await page.getByRole('button', { name: 'Affichage', exact: true }).click();
        await checkSettingsRailReturn('display');
        await key('ArrowRight');
        await key('ArrowRight');
        await key('Enter');
        assert.equal(await activeSetting().getAttribute('data-display-margin'), '5');
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        await key('ArrowDown');
        assert.equal(await activeSetting().getAttribute('data-cover-size'), 'large');
        await key('ArrowRight');
        assert.equal(await activeSetting().getAttribute('data-cover-size'), 'largest');
        await key('Enter');
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        assert.deepEqual(await page.locator('#home-rail-nav').evaluate(nav => {
            const right = nav.getBoundingClientRect().right;
            return Array.from(nav.children).filter(el => el.offsetWidth && el.getBoundingClientRect().right > right + 1)
                .map(el => el.dataset.railId);
        }), []);
        const safeRail = await page.locator('#home-rail-nav').boundingBox();
        assert.ok(safeRail.x >= 48 && safeRail.y >= 27);
        if (process.env.DISPLAY_SCREENSHOT) { await page.screenshot({ path: process.env.DISPLAY_SCREENSHOT }); }
        await key('Escape');
        assert.equal(await activeSetting().innerText(), 'Affichage');
        await rail.locator('[data-rail-id="vod"]').click();
        assert.ok((await firstShelfPoster.boundingBox()).width > standardCover.width);
        await page.evaluate(() => {
            const movies = App.catalogItems('vod');
            const first = movies[0];
            for (let i = 0; i < 12; i++) {
                movies.push({ ...first, id: 'display-fixture-' + i, name: 'Affiche démo ' + i,
                    url: location.origin + '/display-fixture-' + i + '.mp4' });
            }
            App.openContentList(App.categories[0].id, 0);
        });
        const firstGridRow = await page.locator('#channel-items li.is-poster').evaluateAll(cards => {
            const top = cards[0].getBoundingClientRect().top;
            return cards.filter(card => Math.abs(card.getBoundingClientRect().top - top) < 1).length;
        });
        assert.equal(firstGridRow, 6);
        await key('ArrowDown');
        await page.locator('#channel-items .focused[data-index="6"]').waitFor();
        await page.evaluate(() => {
            App.catalogItems('vod').splice(-12);
            App.onListBack();
        });

        const restoredPage = await context.newPage();
        await restoredPage.goto(origin);
        assert.equal(await restoredPage.locator('html').getAttribute('data-cover-layout'), 'largest');
        assert.equal(await restoredPage.locator('html').evaluate(el => el.style.getPropertyValue('--display-margin-x')), '5vw');
        await restoredPage.close();
        await rail.locator('[data-rail-id="settings"]').click();
        await page.getByRole('button', { name: 'Affichage', exact: true }).click();
        await page.locator('[data-display-margin="0"]').click();
        await page.locator('[data-cover-size="standard"]').click();
        await key('Escape');
        await key('Escape');
        await page.setViewportSize({ width: 1920, height: 1080 });
        console.log('PASS display preview, safe area, cover sizing, grid navigation and persistence');

        await page.evaluate(() => App.showSearch());
        await page.keyboard.type('Demo');
        await page.waitForFunction(() => App.searchResults.length === 3);
        assert.equal(await page.locator('#search-main').isVisible(), true);
        assert.equal(await page.locator('#search-shell-rows .home-row').count(), 3);
        await page.waitForFunction(() => {
            const imgs = Array.from(document.querySelectorAll('#search-shell-rows img[data-src]'));
            return imgs.length === 3 && imgs.every(img => img.complete && img.naturalWidth > 0);
        });
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => App.searchShellFocus.zone), 'content');
        const searchCard = page.locator('#search-shell-rows .home-card.focused');
        const searchTitle = await searchCard.locator('.home-card-title').textContent();
        await holdPosterOK(searchCard, true);
        await holdPosterOK(searchCard, false);
        assert.equal(await searchCard.locator('.home-card-title').textContent(), searchTitle);
        assert.ok(await searchCard.evaluate(card => document.activeElement === card));
        console.log('PASS keyboard search → all three types → loaded posters → navigation');

        await page.evaluate(() => App.showLiveGuide());
        const guideLayout = await page.locator('.guide-row').first().evaluate(el => ({
            display: getComputedStyle(el).display,
            timelineWidth: el.querySelector('.guide-timeline').getBoundingClientRect().width
        }));
        assert.equal(guideLayout.display, 'flex');
        assert.ok(guideLayout.timelineWidth > 100);
        console.log('PASS Guide TV rows keep a usable timeline width');
        if (process.env.AUDIT_SCREENSHOT) { await page.screenshot({ path: process.env.AUDIT_SCREENSHOT }); }
        await context.setOffline(true);
        await page.waitForFunction(() => !document.getElementById('network-status').classList.contains('hidden'));
        await context.setOffline(false);
        await page.waitForFunction(() => document.getElementById('network-status').classList.contains('hidden'));
        console.log('PASS persistent network-loss notice clears on recovery');

        await page.evaluate(() => App.closeFeature());
        await page.evaluate(() => App.showSettings());
        await page.route('https://example.invalid/player_api.php?*', route => route.fulfill({
            json: { user_info: { status: 'Active', exp_date: '2051222400' } }
        }));
        await page.evaluate(() => {
            Storage.set(Storage.KEYS.xtreamServer, 'https://example.invalid');
            Storage.set(Storage.KEYS.xtreamUser, 'demo');
            Storage.set(Storage.KEYS.xtreamPass, 'demo');
        });
        await key('Enter');
        assert.match(await page.locator('#setting-xtream-pass').getAttribute('placeholder'), /enregistré/);
        await key('ArrowRight');
        await key('Enter');
        async function submitPlaylist(url) {
            await page.locator('#setting-url').click();
            await page.locator('#setting-url').fill(url);
            await key('Enter');
            await key('ArrowDown');
            await key('Enter');
        }
        await submitPlaylist('bad');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-url');
        await submitPlaylist(origin + '/missing.m3u');
        await page.waitForFunction(() => !App.catalogRequestActive);
        assert.equal(await activeSetting().getAttribute('id'), 'setting-url');
        assert.equal(await page.locator('#setting-url').inputValue(), origin + '/missing.m3u');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.xtreamUser)), 'demo');
        assert.equal(await page.evaluate(() => App.catalogItems('vod')[0].name), 'Demo Film');
        await page.route('**/replacement.m3u?*', route => route.fulfill({
            body: '#EXTM3U\n#EXTINF:-1,Replacement\n' + origin + '/stream.ts\n'
        }));
        await submitPlaylist(origin + '/replacement.m3u');
        await page.waitForFunction(() => App.catalogItems('live')[0]?.name === 'Replacement');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.xtreamUser)), '');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.playlistUrl)), origin + '/replacement.m3u');
        await page.evaluate(() => App.showSettings());
        console.log('PASS invalid field focus, saved password, failed source retry and successful switch');
        let releaseRefresh;
        let signalRefresh;
        let refreshRequests = 0;
        const refreshReleased = new Promise(resolve => { releaseRefresh = resolve; });
        const refreshStarted = new Promise(resolve => { signalRefresh = resolve; });
        await page.route('**/replacement.m3u?*', async route => {
            refreshRequests++;
            signalRefresh();
            await refreshReleased;
            await route.fulfill({ body: '#EXTM3U\n#EXTINF:-1,Replacement\n' + origin + '/stream.ts\n' });
        });
        for (let i = 0; i < 5; i++) { await key('ArrowDown'); }
        assert.equal(await activeSetting().getAttribute('id'), 'setting-refresh');
        assert.equal(await activeSetting().innerText(), 'Actualiser la source enregistrée');
        await key('Enter');
        await refreshStarted;
        assert.equal(await page.locator('#setting-refresh').getAttribute('aria-busy'), 'true');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'setting-refresh');
        await key('Enter');
        assert.equal(refreshRequests, 1);
        releaseRefresh();
        await page.waitForFunction(() => !App.settingsRefreshBusy);
        assert.equal(await activeSetting().getAttribute('id'), 'setting-refresh');
        assert.equal(await page.locator('#setting-refresh').getAttribute('aria-busy'), 'false');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.playlistUrl)), origin + '/replacement.m3u');
        for (let i = 0; i < 5; i++) { await key('ArrowUp'); }
        await key('Enter');
        assert.equal(await page.locator('#setting-refresh').isVisible(), false);
        await back();
        console.log('PASS saved-source refresh from Settings, accessible loading state and no duplicate request');
        await page.getByRole('button', { name: 'Données et confidentialité' }).click();
        const privacyLink = page.getByRole('link', { name: 'github.com/ipaifix/chouette-tv' });
        assert.equal(await privacyLink.getAttribute('href'), 'https://github.com/ipaifix/chouette-tv');
        assert.doesNotMatch(await page.locator('#feature-panel').innerText(), /@/);
        const privacyGap = await privacyLink.evaluate(link =>
            link.nextElementSibling.getBoundingClientRect().top - link.getBoundingClientRect().bottom);
        assert.ok(privacyGap > 31, `privacy action gap: ${privacyGap}px`);
        await key('ArrowUp');
        assert.equal(await privacyLink.evaluate(link => document.activeElement === link), true);
        await key('ArrowDown');
        if (process.env.AUDIT_SCREENSHOT_DIR) {
            fs.mkdirSync(process.env.AUDIT_SCREENSHOT_DIR, { recursive: true });
            await page.screenshot({ path: path.join(process.env.AUDIT_SCREENSHOT_DIR, 'privacy.png') });
        }
        await page.getByRole('button', { name: 'Effacer toutes les données…' }).click();
        const confirm = page.getByRole('button', { name: 'Confirmer l’effacement' });
        assert.equal(await confirm.evaluate(el => el.classList.contains('focused')), false);
        await key('Escape');
        assert.equal(await page.locator('#feature-panel .focused').innerText(), 'Effacer toutes les données…');
        await key('Enter');
        await back();
        assert.equal(await page.locator('#feature-panel .focused').innerText(), 'Effacer toutes les données…');
        await key('Enter');
        await page.getByRole('button', { name: 'Annuler', exact: true }).click();
        assert.ok(await page.evaluate(() => !!Storage.get(Storage.KEYS.playlistUrl)));
        await page.getByRole('button', { name: 'Effacer toutes les données…' }).click();
        if (process.env.AUDIT_SCREENSHOT_DIR) {
            await page.screenshot({ path: path.join(process.env.AUDIT_SCREENSHOT_DIR, 'reset-confirm.png') });
        }
        await page.evaluate(() => localStorage.setItem('other-app.keep', 'preserve'));
        await Promise.all([page.waitForEvent('load'), confirm.click()]);
        await page.waitForFunction(() => App.uiState === 'wizard');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.playlistUrl)), '');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.displayMargin)), '');
        assert.equal(await page.evaluate(() => Storage.get(Storage.KEYS.coverSize)), '');
        assert.equal(await page.evaluate(() => localStorage.getItem('chouette-tv.catalogCache')), null);
        assert.equal(await page.evaluate(() => localStorage.getItem('other-app.keep')), 'preserve');
        console.log('PASS privacy, safe cancel and confirmed reset return to first-run wizard');
        const guide = await page.evaluate(async () => {
            const now = Date.now();
            const body = JSON.stringify({ constructor: [
                { start: now - 10000, stop: now + 60000, title: 'Programme démo' }
            ], unused: 'x'.repeat(300000) });
            const get = Http.get;
            const parse = JSON.parse;
            let parsedOnPage = false;
            Http.get = (_, options, done) => { done(body); };
            JSON.parse = function (value) {
                if (value === body) { parsedOnPage = true; }
                return parse.apply(this, arguments);
            };
            try {
                const count = await new Promise((resolve, reject) => {
                    EPG.load('/fixture-guide.json', ['constructor'], resolve, reject);
                });
                return { count, parsedOnPage, title: EPG.nowNext('constructor').now.title,
                    unknown: EPG.hasData('toString') };
            } finally {
                Http.get = get;
                JSON.parse = parse;
            }
        });
        assert.deepEqual(guide, { count: 1, parsedOnPage: false, title: 'Programme démo', unknown: false });
        console.log('PASS large JSON guide loads in a worker and preserves channel IDs');
        assert.deepEqual(errors, [], 'uncaught browser errors');
        assert.deepEqual(external, [], 'no request to an external source');
        console.log('PASS no uncaught JavaScript error or external network request');
    } finally {
        if (browser) { await browser.close(); }
        await new Promise(resolve => server.close(resolve));
    }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
