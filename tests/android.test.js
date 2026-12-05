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
    assert.match(index, /platform\.js[\s\S]+app\.bundle\.js/);
    for (const [, file] of index.matchAll(/<script[^>]+src="([^"]+)"/g)) {
        assert.ok(fs.existsSync(path.join(assets, file)), file);
    }
    assert.equal(require(path.join(assets, 'js/lib/hls.js')).version, require('../app/js/lib/hls.js').version);
    assert.equal(fs.existsSync(path.join(assets, 'config.xml')), false);
    assert.match(fs.readFileSync(path.join(dir, 'res/values/strings.xml'), 'utf8'), /Chouette TV/);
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
