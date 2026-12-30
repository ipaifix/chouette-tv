/* Run with Playwright and BROWSER_EXECUTABLE pointing to Chrome. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'fr-FR' });
        const errors = [], requests = [];
        page.on('pageerror', e => errors.push(e.message));
        const app = path.resolve(__dirname, '../app');
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.hostname !== 'example.test' || url.pathname === '/fixture.m3u') {
                requests.push(url.pathname);
                return route.abort();
            }
            if (url.pathname === '/player_api.php') {
                return route.fulfill({ json: { user_info: { status: 'Active', exp_date: '2000000000' } } });
            }
            const file = path.join(app, url.pathname === '/' ? 'index.html' : url.pathname);
            return fs.existsSync(file) ? route.fulfill({ path: file }) : route.abort();
        });
        await page.goto('https://example.test/');
        await page.waitForFunction(() => App.uiState === 'wizard');
        await page.evaluate(() => {
            I18n.setLang('fr');
            Storage.set(Storage.KEYS.playlistUrl, 'https://example.test/fixture.m3u');
            Storage.flush();
            const catalog = { live: {
                categories: [{ id: 'fr', name: '[FR] Sports' }, { id: 'gb', name: 'Sport', parentName: '[GB] TV' },
                    { id: 'other', name: 'Divers' }],
                items: ['fr','gb','other'].map(id => ({ id, categoryId: id, name: 'Demo ' + id,
                    kind: 'live', url: 'https://example.test/' + id + '.ts' }))
            } };
            catalog.live.categories.push({ id: 'mixed', name: 'International' },
                { id: 'ar', name: 'FR | Pack Arabic' });
            catalog.live.items.push({ id: 'mix1', kind: 'live', categoryId: 'mixed', name: 'FR: Sport', url: 'https://example.test/1.ts' },
                { id: 'mix2', kind: 'live', categoryId: 'mixed', name: 'ES: Sport', url: 'https://example.test/2.ts' },
                { id: 'ar', kind: 'live', categoryId: 'ar', name: 'FR: Infos', url: 'https://example.test/3.ts' });
            localStorage.setItem('chouette-tv.catalogCache', JSON.stringify({
                v: 1, savedAt: Date.now(), fingerprint: App.catalogSourceFingerprint(), catalog
            }));
        });
        const restart = async () => {
            await page.reload();
            await page.waitForFunction(() => App.catalogAvailable);
            if (await page.evaluate(() => App.uiState === 'feature')) {
                await page.evaluate(() => App.closeFeature());
            }
        };
        await restart();
        const results = () => page.evaluate(() => {
            App.showSearch();
            App.$searchQuery.value = 'Demo';
            App.runSearchFilter();
            return App.searchResults.map(item => item.name);
        });
        assert.deepEqual(await results(), ['Demo fr', 'Demo other']);
        await page.evaluate(() => App.showSettings());
        const open = id => page.evaluate(id => App.openSettingsDestination(id), id);
        const artwork = await page.evaluate(async () => {
            const src = location.origin + '/icon-117.png';
            const card = document.createElement('div');
            card.className = 'home-card';
            card.innerHTML = '<div class="home-card-art"><img width="168" height="252" alt=""></div>';
            const first = card.querySelector('img');
            first.setAttribute('data-src', src);
            App.loadHomeCardImage(card);
            const loaded = new Promise((ok, fail) => {
                first.addEventListener('load', ok);
                first.addEventListener('error', fail);
            });
            await loaded;
            App.releaseCardArtwork(card);
            const placeholder = card.querySelector('img');
            App.loadHomeCardImage(card);
            const reused = first === card.querySelector('img');
            App.releaseCardArtwork(card);
            App.clearArtworkCache();
            const lowMemory = navigator.deviceMemory && navigator.deviceMemory <= 2;
            return [first !== placeholder, reused, first.hasAttribute('src'), !!lowMemory];
        });
        assert.equal(artwork[0], !artwork[3], 'only keep spare posters when memory permits');
        assert.equal(artwork[1], true, 'the same image node is reused');
        assert.equal(artwork[2], false, 'discard artwork on release');
        await open('hub');
        assert.equal(await page.locator('#settings-hub-actions button').count(), 7);
        const solidFocus = async () => {
            const style = await page.evaluate(() => {
                const button = document.activeElement;
                const css = getComputedStyle(button);
                return [button.classList.contains('focused'), css.backgroundColor, css.outlineWidth, css.boxShadow];
            });
            assert.deepEqual(style, [true, 'rgb(245, 245, 247)', '0px', 'none']);
        };
        await solidFocus();
        await open('interface-language');
        await solidFocus();
        await page.keyboard.press('Escape');
        await open('hub');
        await page.locator('#settings-hub-actions button').nth(1).click();
        assert.equal(await page.locator('#settings-language-links button').count(), 3);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => App.settingsView), 'content-languages');
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => document.activeElement.parentNode.id), 'settings-language-links');
        for (const pane of ['playback-preferences', 'content-languages']) {
            await open(pane);
            const focus = await page.evaluate(() => {
                const rect = document.activeElement.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth &&
                    rect.top >= 0 && rect.bottom <= innerHeight && document.activeElement.classList.contains('focused');
            });
            assert.ok(focus, pane + ' initial focus is visible');
        }
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#settings-content-language-actions button').nth(1).getAttribute('aria-pressed'), 'true');
        await page.getByRole('button', { name: 'Français', exact: true }).click();
        assert.deepEqual(await page.evaluate(() => App.catalog.live.categories.map(c => c.id)), ['fr']);
        assert.deepEqual(await page.evaluate(() => App.catalog.live.items.map(c => c.id)), ['fr']);
        assert.deepEqual(await results(), ['Demo fr']);
        await page.evaluate(() => App.showSettings());
        await open('content-languages');
        await page.getByRole('button', { name: 'English', exact: true }).click();
        assert.deepEqual(await results(), ['Demo fr', 'Demo gb']);
        await page.evaluate(() => App.showSettings());
        await open('playback-preferences');
        await page.locator('#settings-audio-actions button').filter({ hasText: 'English' }).click();
        await page.locator('#settings-subtitle-actions button').filter({ hasText: 'Français' }).click();
        assert.deepEqual(await page.evaluate(() => {
            const viewer = App.currentViewer();
            return [viewer.audio, viewer.subtitles];
        }), ['en', 'fr']);
        await page.evaluate(() => App.switchViewer(App.addViewer('Test')));
        assert.deepEqual(await page.evaluate(() => [App.currentViewer().audio, App.currentViewer().subtitles]), ['ui', 'off']);
        await restart();
        assert.deepEqual(await results(), ['Demo fr', 'Demo gb']);
        await page.evaluate(() => {
            App.showSettings();
            Storage.set(Storage.KEYS.xtreamServer, 'https://example.test');
            Storage.set(Storage.KEYS.xtreamUser, 'demo');
            Storage.set(Storage.KEYS.xtreamPass, 'demo');
        });
        await open('source');
        await page.waitForFunction(() => document.getElementById('source-subscription').textContent.includes('2033'));
        const interval = page.locator('#setting-catalog-refresh-interval');
        assert.equal(await interval.locator('button').count(), 4);
        assert.equal(await interval.locator('[aria-pressed="true"]').getAttribute('data-interval'), '24h');
        for (const expected of ['7d', '30d', 'startup', '24h']) {
            await interval.locator('[data-interval="' + expected + '"]').click();
            assert.equal(await page.evaluate(() => App.catalogRefreshInterval()), expected);
            assert.equal(await interval.locator('[aria-pressed="true"]').getAttribute('data-interval'), expected);
        }
        await open('display');
        for (const size of ['standard', 'large', 'largest']) {
            await page.locator('button[data-text-size="' + size + '"]').click();
            assert.equal(await page.locator('button[data-text-size="' + size + '"]').getAttribute('aria-pressed'), 'true');
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        }
        assert.equal(await page.evaluate(() => document.documentElement.dataset.textSize), 'largest');
        await open('language');
        assert.equal(await page.evaluate(() => document.activeElement.parentNode.id), 'settings-language-links');
        for (let n = 0; n < 3; n++) { await page.keyboard.press('ArrowDown'); }
        assert.ok(await page.evaluate(() => document.activeElement.getBoundingClientRect().bottom <= innerHeight));
        await open('display');
        await page.locator('button[data-text-size="standard"]').click();
        await open('source');
        await interval.locator('button').first().focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-interval')), '24h');
        const rects = await interval.locator('button').evaluateAll(nodes => nodes.map(node => {
            const rect = node.getBoundingClientRect();
            return rect.width >= node.scrollWidth && rect.left >= 0 && rect.right <= innerWidth;
        }));
        assert.ok(rects.every(Boolean), 'all four interval labels fit');
        const elapsed = await page.evaluate(() => {
            const cat = App.normalizeCatalog({ live: {
                categories: [{ id: 'fr', name: '[FR] Sports' }],
                items: Array.from({ length: 20000 }, (_, i) => ({
                    id: String(i), name: 'Demo ' + i, categoryId: 'fr', language: i % 2 ? 'fr' : 'en'
                }))
            } });
            const start = performance.now();
            const filtered = App.filterCatalog(cat, ['fr']);
            return [filtered.live.items.length, performance.now() - start];
        });
        assert.equal(elapsed[0], 10000);
        console.log('20 000 items, filter and index in ' + elapsed[1].toFixed(1) + ' ms');
        await page.evaluate(() => {
            App.dismissSettingsShell();
            App.uiState = 'watch';
            App.setSubtitleText('Une ligne<br><i>Deuxième</i><BR />Troisième&lt;br/&gt;A &amp; B');
        });
        const overlay = page.locator('#subtitle-overlay');
        assert.equal(await overlay.textContent(), 'Une ligne\nDeuxième\nTroisième\nA & B');
        assert.equal(await overlay.evaluate(el => getComputedStyle(el).whiteSpace), 'pre-wrap');
        await page.evaluate(() => App.setSubtitleText('\r\nÉté<br />\r\n&nbsp;<br><i>Ça va ?</i>\n'));
        assert.equal(await overlay.textContent(), 'Été\nÇa va ?');
        const metrics = await overlay.evaluate(el => {
            const css = getComputedStyle(el);
            return [el.offsetHeight, parseFloat(css.lineHeight), parseFloat(css.fontSize)];
        });
        assert.ok(Math.abs(metrics[0] - 2 * metrics[1]) <= 1, 'exactly two rendered lines');
        assert.ok(metrics[1] >= metrics[2] && metrics[1] <= 1.15 * metrics[2], 'compact subtitle spacing');
        await page.evaluate(() => App.setSubtitleText('<img src="bad" onerror="throw 1">1 < 2'));
        assert.equal(await overlay.locator('*').count(), 0);
        await page.evaluate(() => App.setSubtitleText('<br />'));
        assert.equal(await overlay.isVisible(), false);
        await page.evaluate(() => {
            App.uiState = 'browse';
            App.setSubtitleText('Demo<br>Demo');
        });
        assert.equal(await overlay.textContent(), '');
        await page.evaluate(() => {
            App.uiState = 'watch';
            App.playingItem = () => ({ kind: 'vod', id: 'test-film' });
            const video = document.getElementById('html5-player');
            video.addTextTrack('subtitles', 'text/plain', 'und');
            video.addTextTrack('subtitles', 'text/plain', '');
            video.addTextTrack('subtitles', 'text/plain', '');
            video.addTextTrack('subtitles', 'Forcés', 'fra');
            App.showTracksPanel();
        });
        const tracks = page.locator('#tracks-text button');
        assert.deepEqual(await tracks.allTextContents(), ['Désactivé', 'Sous-titres 1', 'Sous-titres 2', 'Sous-titres 3', 'Français · Forcés']);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => App.tracksRows[App.tracksFocus].index), 0);
        assert.equal(await tracks.nth(1).evaluate(button => document.activeElement === button), true);
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => Player.getTracks().selectedText), 0);
        await page.evaluate(() => {
            App.hideTracksPanel(true);
            const getTracks = Player.getTracks;
            let ready = false;
            Player.getTracks = () => ({
                audio: [], selectedText: -1,
                text: [{ index: 0, label: ready ? 'Français' : 'Sous-titres 1' }]
            });
            Player.waitForSubtitleInfo = done => {
                window.finishTracks = () => {
                    ready = true;
                    done();
                    Player.getTracks = getTracks;
                };
                return true;
            };
            App.showTracksPanel();
        });
        assert.equal(await tracks.count(), 0);
        await page.evaluate(() => window.finishTracks());
        assert.deepEqual(await tracks.allTextContents(), ['Désactivé', 'Français']);
        await page.evaluate(() => App.hideTracksPanel(true));
        assert.deepEqual(requests, []);
        assert.deepEqual(errors, []);
        console.log('PASS 720p catalog filters, remote focus, search, profiles, restart, Xtream and refresh periods');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
