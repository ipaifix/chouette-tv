'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { buildAndroidAssets } = require('../tools/build-android-assets');

const project = path.resolve(__dirname, '..');

test('Android packages the shared app and offline HLS without Samsung scripts', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chouette-android-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    buildAndroidAssets(path.join(project, 'branding/public.json'), dir);
    const assets = path.join(dir, 'assets');
    const index = fs.readFileSync(path.join(assets, 'index.html'), 'utf8');
    assert.doesNotMatch(index, /\$WEBAPIS|id="av-player"/);
    assert.match(index, /script-src 'self'/);
    assert.match(index, /platform\.js[\s\S]+playback\.js[\s\S]+app\.bundle\.js/);
    for (const [, file] of index.matchAll(/<script[^>]+src="([^"]+)"/g)) {
        assert.ok(fs.existsSync(path.join(assets, file)), file);
    }
    assert.equal(require(path.join(assets, 'js/lib/hls.js')).version, require('../app/js/lib/hls.js').version);
    assert.equal(fs.existsSync(path.join(assets, 'config.xml')), false);
    assert.match(fs.readFileSync(path.join(dir, 'res/values/strings.xml'), 'utf8'), /Chouette TV/);
});

test('Android ignores stale native callbacks and preserves transport and track state', () => {
    const source = fs.readFileSync(path.join(project, 'android/web/playback.js'), 'utf8');
    const calls = [];
    const events = [];
    const bridge = Object.fromEntries(['start', 'stop', 'seek', 'selectTrack'].map(method =>
        [method, (...args) => calls.push([method, ...args])]));
    const scope = { ChouettePlayback: bridge, document: { body: { style: {} } } };
    vm.runInNewContext(source, scope);
    const player = scope.ChouetteAndroidPlayer;
    const channel = 'https://example.invalid/live/demo/demo/1.m3u8';
    player.open(1, channel, { live: true }, event => events.push(event));
    assert.deepEqual(calls.shift(), ['start', 1, channel, '', true]);
    player.close();
    assert.deepEqual(calls.shift(), ['stop', 1]);
    player.open(2, 'https://example.invalid/sample.mkv', {}, event => events.push(event));
    player.event(1, 'ended', { position: 10000 });
    assert.equal(player.getCurrentTime(), 0);
    assert.equal(scope.document.body.style.backgroundColor, 'transparent');

    const audio = { type: 'AUDIO', index: 4 };
    player.event(2, 'playing', { position: 500, duration: 20000, seekable: true, tracks: [audio], audio: 4 });
    assert.equal(player.getState(), 'PLAYING');
    assert.equal(player.getDuration(), 20000);
    assert.equal(player.getCurrentStreamInfo()[0], audio);
    assert.ok(player.isSeekable());
    player.setSelectTrack('AUDIO', 7);
    assert.deepEqual(calls.pop(), ['selectTrack', 2, 'audio', 7]);
    player.seekTo(5000, () => events.push('seek callback'));
    assert.deepEqual(calls.pop(), ['seek', 2, 5000]);
    player.event(2, 'seeked', { position: 5000 });
    player.event(2, 'ended', {});
    assert.deepEqual(events, ['playing', 'seek callback', 'seeked', 'ended']);
    assert.equal(scope.document.body.style.backgroundColor, '');
});

test('Android HLS resolves child playlists relative to the final provider URL', () => {
    const source = fs.readFileSync(path.join(project, 'android/web/platform.js'), 'utf8');
    const scope = {
        URL, location: { href: 'http://appassets.androidplatform.net/assets/index.html' },
        document: { addEventListener() {} }
    };
    vm.runInNewContext(source, scope);
    const original = 'https://example.invalid/initial.m3u8';
    const redirected = 'https://example.test/channel/master.m3u8';
    const input = { url: original, rangeStart: 10, rangeEnd: 20 };
    class FakeLoader {
        load(context, config, callbacks) {
            assert.equal(context.url, '/source?url=' + encodeURIComponent(original));
            assert.equal(context.rangeStart, 10);
            assert.equal(context.rangeEnd, 20);
            callbacks.onSuccess({ url: context.url }, {}, context, {
                getResponseHeader: name => name === 'X-Chouette-Source' ? redirected : null
            });
        }
    }

    const options = scope.ChouetteAndroid.hlsOptions({ DefaultConfig: { loader: FakeLoader } });
    options.xhrSetup({
        open(method, url) { assert.deepEqual([method, url], ['GET', '/source']); },
        setRequestHeader(name, value) { assert.deepEqual([name, value], ['X-Chouette-Request', '1']); }
    }, '/source');
    let called = false;
    new options.loader().load(input, {}, {
        onSuccess(response, stats, context) {
            called = true;
            assert.equal(response.url, redirected);
            assert.equal(context, input);
        }
    });
    assert.ok(called);
});

test('Android retries keyboard opening only while the same field is being edited', () => {
    const calls = [];
    const timers = new Set();
    const field = { matches: () => true };
    const document = {
        activeElement: field,
        addEventListener(name, fn) { this[name] = fn; }
    };
    const scope = {
        document,
        ChouetteNative: { setKeyboardVisible: visible => calls.push(visible) },
        setTimeout(fn) { timers.add(fn); return fn; },
        clearTimeout(fn) { timers.delete(fn); }
    };
    function flush() {
        for (const fn of timers) fn();
        timers.clear();
    }
    vm.runInNewContext(fs.readFileSync(path.join(project, 'android/web/platform.js'), 'utf8'), scope);
    scope.ChouetteAndroid.showKeyboard();
    assert.deepEqual(calls, [true]);
    flush();
    assert.deepEqual(calls, [true, true]);
    calls.length = 0;
    scope.ChouetteAndroid.showKeyboard();
    document.activeElement = null;
    document.focusout({ target: field });
    flush();
    assert.deepEqual(calls, [true, false]);
});
