/* VOD overlay regression: use the real HTML/CSS and remote key routing.
 * Run: BROWSER_EXECUTABLE=/usr/bin/chromium node tests/browser-vod-play-pause.js
 * Playback is stubbed to avoid providers and native TV dependencies. */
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
        const app = path.resolve(__dirname, '../app');
        const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
            .replace(/<link\b[^>]*>/g, '');
        await page.setContent(html);
        await page.addStyleTag({ path: path.join(app, 'css/style.css') });
        await page.addScriptTag({ content: `
            var paused = false, position = 60, toggles = 0, persisted = 0, seekable = true;
            var App = {
                KEY: { UP:38, DOWN:40, LEFT:37, RIGHT:39, ENTER:13, RETURN:461, ESC:27,
                    INFO:457, SPACE:32, MEDIA_PLAY_PAUSE:10252, MEDIA_PLAY:415,
                    MEDIA_PAUSE:19, MEDIA_STOP:413, MEDIA_REWIND:412, MEDIA_FF:417 },
                uiState: 'watch', vodBarVisible: false, VOD_BAR_HIDE_MS: 60000,
                vodFocus: 'play', scrubTargetSec: null,
                isSeekablePlaying: function() { return seekable; },
                playingItem: function() { return {kind:'vod', name:'Film de démonstration'}; },
                persistResumePosition: function() { persisted++; },
                isNextEpisodeCtaVisible: function() { return false; }
            };
            var Player = {
                isPaused: function() { return paused; },
                togglePause: function() { toggles++; paused = !paused; return paused; },
                getPosition: function() { return position; },
                getDuration: function() { return 600; },
                seekTo: function(sec) { position = sec; },
                currentModeLabel: function() { return 'Original'; }
            };
            var I18n = { t: function(s) { return s; } };
            var ids = {
                vodControls:'vod-controls', vodTitle:'vod-controls-title', vodTimeCur:'vod-time-cur',
                vodTimeDur:'vod-time-dur', vodBar:'vod-bar', vodBarFill:'vod-bar-fill',
                vodBarBuf:'vod-bar-buf', vodBarScrub:'vod-bar-scrub', vodActionPlayPause:'vod-action-play-pause',
                vodActionAspect:'vod-action-aspect', vodActionSubs:'vod-action-subs',
                vodActionFollow:'vod-action-follow', vodPause:'vod-pause-indicator'
            };
            Object.keys(ids).forEach(function(k) { App['$'+k] = document.getElementById(ids[k]); });
            Array.from(document.body.children).forEach(function(el) { el.classList.add('hidden'); });
        ` });
        for (const file of ['vod-controls.js','remote.js']) {
            await page.addScriptTag({ path: path.join(app, 'js', file) });
        }
        await page.evaluate(() => {
            document.addEventListener('keydown', App.onWatchKeys);
        });
        const play = page.locator('#vod-action-play-pause');
        const bar = page.locator('#vod-bar');
        for (const [width,height] of [[960,540],[1024,576],[1280,720],[1920,1080]]) {
            await page.setViewportSize({width,height});
            await page.keyboard.press('Enter');
            assert.equal(await page.evaluate(() => document.activeElement.id), 'vod-action-play-pause');
            assert.equal(await page.evaluate(() => toggles), 0);
            assert.equal(await play.getAttribute('data-ui-icon'), 'pause');
            const b = await play.boundingBox(), t = await bar.boundingBox();
            assert(b.width >= 32 && b.height >= 32 && b.x+b.width < t.x);
            assert(t.width > width * 0.6 && t.x+t.width <= width);
            assert((await page.locator('#vod-controls').boundingBox()).y >= 0);
            if (process.env.VOD_SCREENSHOT) {
                fs.mkdirSync(path.dirname(process.env.VOD_SCREENSHOT), {recursive: true});
                await page.screenshot({path: process.env.VOD_SCREENSHOT + '-' + height + '.png'});
            }
            await page.keyboard.press('Escape');
            assert.equal(await play.isVisible(), false);
        }
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => paused), true);
        assert.equal(await play.getAttribute('data-ui-icon'), 'play');
        assert.equal(await play.getAttribute('aria-label'), 'Reprendre la lecture');
        assert.equal(await page.locator('#vod-pause-indicator').isVisible(), true);
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter'); // repeat should not toggle again
        await page.keyboard.up('Enter');
        assert.equal(await page.evaluate(() => paused), false);
        assert.equal(await page.evaluate(() => toggles), 2);
        assert.equal(await play.getAttribute('data-ui-icon'), 'pause');
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'vod-bar');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'vod-action-play-pause');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter'); // start an explicit seek
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => App.scrubTargetSec), 55);
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => position), 55);
        await page.keyboard.press('ArrowRight'); // fast forward shortcut remains
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => position), 60);
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'vod-action-aspect');
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'vod-action-play-pause');
        await play.click();
        assert.equal(await page.evaluate(() => paused), true);
        await page.keyboard.press('Space'); // existing media key path
        assert.equal(await page.evaluate(() => paused), false);
        assert.equal(await play.getAttribute('data-ui-icon'), 'pause');
        assert.equal(await page.evaluate(() => persisted), 2);
        await page.keyboard.press('Escape');
        await page.evaluate(() => { seekable = false; App.showVodControls(true); });
        assert.equal(await play.isVisible(), false);
        console.log('VOD overlay: 540p/576p/720p/1080p layout, D-pad, clicks, media keys, pause state, scrubbing and live isolation passed.');
    } finally {
        await browser.close();
    }
})().catch(err => { console.error(err); process.exitCode = 1; });
