'use strict';

/* The player labels the six TV target resolutions from 720p to 8K.
 * Unit tests go through Player.getStreamQuality() (AVPlay track info or
 * HTML5 videoWidth/videoHeight). The committed HLS fixtures
 * (tests/fixtures/master.m3u8 + one variant playlist per resolution) are
 * text-checked only — no media decoding, no network. CI-safe. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { frenchI18n } = require('./i18n-fixture');

function load(context, file) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'js', file), 'utf8'), context, { filename: file });
}

function timers() {
    const pending = new Map();
    let next = 0;
    return {
        setTimeout(fn, delay) { const id = ++next; pending.set(id, { fn, delay }); return id; },
        clearTimeout(id) { pending.delete(id); },
        setInterval() { return ++next; },
        clearInterval() {},
        flush(delay) {
            for (const [id, task] of [...pending]) {
                if (task.delay === delay) { pending.delete(id); task.fn(); }
            }
        }
    };
}

function avplayHarness() {
    const avplay = {
        open() {}, close() {}, setDisplayRect() {}, setDisplayMethod() {}, setSilentSubtitle() {},
        stop() {}, play() {}, setListener() {},
        prepareAsync(ok, fail) {},
        getCurrentTime() { return 0; }, getDuration() { return 120000; },
        getCurrentStreamInfo() { return []; }
    };
    const context = vm.createContext({ I18n: frenchI18n(),  ...timers(), webapis: { avplay }, window: { innerWidth: 1920, innerHeight: 1080 } });
    load(context, 'player.js');
    context.Player.init(() => {});
    return { Player: context.Player, avplay };
}

function html5Harness() {
    const video = {
        style: {}, paused: true, currentTime: 0, duration: 1800,
        addEventListener() {}, pause() {}, removeAttribute() {}, load() {},
        canPlayType() { return ''; }, play() { return Promise.resolve(); }
    };
    const document = {
        getElementById(id) { return id === 'html5-player' ? video : null; },
        createElement() { return {}; }, head: { appendChild() {} },
        addEventListener() {}, removeEventListener() {}
    };
    const context = vm.createContext({ I18n: frenchI18n(),  ...timers(), document, window: {} });
    load(context, 'player.js');
    context.Player.init();
    return { Player: context.Player, video };
}

const TARGETS = [
    { label: 'HD', w: 1280, h: 720 },
    { label: 'FHD', w: 1920, h: 1080 },
    { label: 'QHD', w: 2560, h: 1440 },
    { label: '4K UHD', w: 3840, h: 2160 },
    { label: '5K UHD', w: 5120, h: 2880 },
    { label: '8K UHD', w: 7680, h: 4320 }
];

test('AVPlay track info labels all six TV resolutions', () => {
    for (const t of TARGETS) {
        const h = avplayHarness();
        h.avplay.getTotalTrackInfo = () => [{ type: 'VIDEO', index: 0, extra_info: JSON.stringify({ Width: t.w, Height: t.h }) }];
        const q = h.Player.getStreamQuality();
        assert.equal(q.width, t.w);
        assert.equal(q.height, t.h);
        assert.equal(q.resolution, t.label);
        assert.deepEqual([...q.badges], [t.label]); /* spread: badges array lives in the vm realm */
    }
});

test('HTML5 video dimensions label all six TV resolutions', () => {
    for (const t of TARGETS) {
        const h = html5Harness();
        h.video.videoWidth = t.w;
        h.video.videoHeight = t.h;
        const q = h.Player.getStreamQuality();
        assert.equal(q.width, t.w);
        assert.equal(q.height, t.h);
        assert.equal(q.resolution, t.label);
        assert.deepEqual([...q.badges], [t.label]);
    }
});

test('resolution labels hold their lower boundaries', () => {
    const probes = [
        [{ w: 7599, h: 4283 }, '5K UHD'],
        [{ w: 4999, h: 2699 }, '4K UHD'],
        [{ w: 3799, h: 2099 }, 'QHD'],
        [{ w: 2499, h: 1365 }, 'FHD'],
        [{ w: 1799, h: 999 }, 'HD'],
        [{ w: 1199, h: 699 }, 'SD']
    ];
    for (const [size, label] of probes) {
        const h = avplayHarness();
        h.avplay.getTotalTrackInfo = () => [{ type: 'VIDEO', index: 0, extra_info: JSON.stringify({ Width: size.w, Height: size.h }) }];
        assert.equal(h.Player.getStreamQuality().resolution, label);
    }
});

test('committed HLS fixtures declare the six TV resolutions', () => {
    const fixtures = path.join(__dirname, 'fixtures');
    const master = fs.readFileSync(path.join(fixtures, 'master.m3u8'), 'utf8');
    assert.match(master, /^#EXTM3U$/m);
    const variants = [
        { file: '720p.m3u8', res: '1280x720' },
        { file: '1080p.m3u8', res: '1920x1080' },
        { file: '1440p.m3u8', res: '2560x1440' },
        { file: '2160p.m3u8', res: '3840x2160' },
        { file: '2880p.m3u8', res: '5120x2880' },
        { file: '4320p.m3u8', res: '7680x4320' }
    ];
    for (const v of variants) {
        assert.match(master, new RegExp('RESOLUTION=' + v.res + '[^\\n]*\\n' + v.file));
        const body = fs.readFileSync(path.join(fixtures, v.file), 'utf8');
        assert.match(body, /^#EXTM3U$/m);
        assert.match(body, /^#EXT-X-TARGETDURATION:2$/m);
        assert.match(body, /^#EXT-X-ENDLIST$/m);
        const key = v.file.slice(0, -5); /* drop the .m3u8 extension */
        assert.match(body, new RegExp('generated/segments/' + key + '/seg-00001\\.ts'));
        assert.match(body, new RegExp('generated/segments/' + key + '/seg-00002\\.ts'));
    }
});
