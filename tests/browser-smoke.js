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
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost');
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
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => App.uiState === 'exit');
        assert.equal(await page.locator('#exit-confirm').isVisible(), true);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => App.uiState === 'wizard');
        assert.equal(await page.locator('#setup-wizard').isVisible(), true);
        console.log('PASS first launch → wizard → BACK → quit confirmation → wizard');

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

        await page.evaluate(base => {
            const cat = {
                live: { categories: [{ id: 'tv', name: 'TV' }], items: [{ kind: 'live', name: 'Demo Live', id: 'live-1', categoryId: 'tv', url: base + '/fixture.ts', logo: base + '/icon-117.png' }] },
                vod: { categories: [{ id: 'films', name: 'Films' }], items: [{ kind: 'vod', name: 'Demo Film', id: 'film-1', categoryId: 'films', url: base + '/fixture.mp4', logo: base + '/icon-117.png' }] },
                series: { categories: [{ id: 'series', name: 'Séries' }], items: [{ kind: 'series', name: 'Demo Series', id: 'series-1', seriesId: 'series-1', categoryId: 'series', logo: base + '/icon-117.png' }] }
            };
            Storage.set(Storage.KEYS.playlistUrl, base + '/fixture.m3u');
            localStorage.setItem('chouette-tv.catalogCache', JSON.stringify({ v: 1, fingerprint: App.catalogSourceFingerprint(), catalog: cat }));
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
        console.log('PASS cached live/films/series catalog restores and renders');

        await page.locator('[data-rail-id="vod"]').click();
        const filmTitle = await page.locator('#channel-list-title').innerText();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        await page.waitForFunction(() => document.activeElement.getAttribute('data-rail-id') === 'guide');
        assert.equal(await page.locator('#channel-list-title').innerText(), filmTitle);
        assert.equal(await page.locator('.home-rail-btn[aria-current="page"]').getAttribute('data-rail-id'), 'vod');
        assert.equal(await page.locator('.home-rail-btn[tabindex="0"]').count(), 1);
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('focused') &&
            !document.activeElement.classList.contains('home-rail-btn')), true);
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-rail-id')), 'vod');
        assert.equal(await page.evaluate(() => App.homeFocus.zone), 'rail');
        await page.locator('[data-rail-id="home"]').focus();
        assert.equal(await page.evaluate(() => App.homeFocus.railIndex), 0);
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#home-main').isVisible(), true);
        await page.locator('[data-rail-id="search"]').click();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-rail-id')), 'search');
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'search-query-shell');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-rail-id')), 'search');
        await page.locator('[data-rail-id="settings"]').click();
        assert.equal(await page.locator('.home-rail-btn[aria-current="page"]').getAttribute('data-rail-id'), 'settings');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-rail-id')), 'settings');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Escape');
        await page.locator('[data-rail-id="home"]').click();
        console.log('PASS native and remote rail focus agree, Tab round-trip, current section and stable pane title');

        await page.evaluate(() => App.showSettings());
        const activeSetting = () => page.locator('#settings .focused:visible');
        const key = name => page.keyboard.press(name);
        await key('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('home-rail-btn')), true);
        await key('Escape');
        assert.equal(await page.evaluate(() => App.uiState), 'settings');
        assert.equal(await page.evaluate(() => document.activeElement === App.settingsFocusables[App.settingsFocus]), true);
        await key('Enter');
        assert.equal(await activeSetting().getAttribute('id'), 'source-m3u');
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
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        await key('ArrowRight');
        await key('Enter');
        assert.equal(await activeSetting().innerText(), 'English');
        assert.equal(await activeSetting().getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => document.activeElement === App.settingsFocusables[App.settingsFocus]), true);
        await key('ArrowLeft');
        await key('Enter');
        const back = () => page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 10009, bubbles: true })));
        await back();
        assert.equal(await activeSetting().innerText(), 'Langue');
        await key('ArrowDown');
        await key('Enter');
        await key('Enter');
        await page.keyboard.type('Profil test');
        await key('Escape');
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
        assert.equal(await wizardFocus.innerText(), 'Ajouter');
        await key('ArrowLeft');
        await key('ArrowDown');
        assert.equal(await wizardFocus.innerText(), 'Ajouter');
        await key('ArrowUp');
        assert.equal(await wizardFocus.getAttribute('aria-label'), avatar);
        assert.equal(await page.evaluate(() => App.wizardDraft.avatar), 'neutral');
        await key('Escape');
        await key('Escape');
        assert.equal(await activeSetting().getAttribute('id'), 'setting-profile-create');
        assert.equal(await page.locator('#setting-profile-name').inputValue(), 'Profil test');
        assert.equal(await page.locator('#settings-profile-avatars button').nth(1).getAttribute('aria-pressed'), 'true');
        await page.locator('#setting-profile-name').click();
        await page.locator('#setting-profile-name').fill('');
        await key('Escape');
        await page.locator('#setting-profile-rename').click();
        assert.equal(await activeSetting().getAttribute('id'), 'setting-profile-name');
        assert.equal(await page.getByText('Choisissez un nom pour ce profil', { exact: true }).isVisible(), true);
        if (process.env.SETTINGS_SCREENSHOT) { await page.screenshot({ path: process.env.SETTINGS_SCREENSHOT }); }
        await key('Escape');
        assert.equal(await activeSetting().innerText(), 'Profils');
        await key('Escape');
        console.log('PASS remote settings navigation, editing, avatar draft and return focus');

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
        for (let i = 0; i < 4; i++) { await key('ArrowDown'); }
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
        await key('ArrowUp');
        await key('ArrowUp');
        await key('ArrowUp');
        await key('ArrowUp');
        await key('Enter');
        assert.equal(await page.locator('#setting-refresh').isVisible(), false);
        await back();
        console.log('PASS saved-source refresh from Settings, accessible loading state and no duplicate request');
        await page.getByRole('button', { name: 'Données et confidentialité' }).click();
        assert.ok((await page.locator('#feature-panel').innerText()).includes('chouette-tv@ouifix.fr'));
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
        assert.equal(await page.evaluate(() => localStorage.getItem('chouette-tv.catalogCache')), null);
        assert.equal(await page.evaluate(() => localStorage.getItem('other-app.keep')), 'preserve');
        console.log('PASS privacy, safe cancel and confirmed reset return to first-run wizard');
        assert.deepEqual(errors, [], 'uncaught browser errors');
        assert.deepEqual(external, [], 'no request to an external source');
        console.log('PASS no uncaught JavaScript error or external network request');
    } finally {
        if (browser) { await browser.close(); }
        await new Promise(resolve => server.close(resolve));
    }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
