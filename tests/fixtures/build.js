'use strict';
/* Local-only media generator for the committed HLS test manifests
 * (tests/fixtures/master.m3u8 + one variant playlist per TV resolution).
 * Synthesized segments and playable demo clips are written under
 * tests/fixtures/generated/ (gitignored). CI never runs this: the manifests
 * are plain text and the local preview/smoke servers regenerate what is
 * missing on startup.
 *
 * Usage: node tests/fixtures/build.js [--force]
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const GENERATED = path.join(__dirname, 'generated');
const SEGMENTS = path.join(GENERATED, 'segments');
const CLIPS = path.join(GENERATED, 'clips');
const force = process.argv.includes('--force');

const SETS = [
    { key: '720p', w: 1280, h: 720 },
    { key: '1080p', w: 1920, h: 1080 },
    { key: '1440p', w: 2560, h: 1440 },
    { key: '2160p', w: 3840, h: 2160 },
    { key: '2880p', w: 5120, h: 2880 },
    { key: '4320p', w: 7680, h: 4320 }
];

function ffmpegBinary() {
    for (const candidate of ['ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
        const probe = spawnSync(candidate, ['-version'], { stdio: 'ignore' });
        if (!probe.error && probe.status === 0) { return candidate; }
    }
    return null;
}

function encode(ffmpeg, size, seconds, out) {
    if (!force && fs.existsSync(out)) {
        console.log('skip   ' + path.relative(__dirname, out));
        return true;
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    console.log('encode ' + path.relative(__dirname, out));
    const result = spawnSync(ffmpeg, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'lavfi', '-i', 'testsrc2=size=' + size.w + 'x' + size.h + ':rate=25',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=' + seconds,
        '-t', String(seconds),
        '-map', '0:v', '-map', '1:a',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '96k',
        '-f', 'mpegts', out
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    if (result.error || result.status !== 0) {
        console.error(String(result.stderr || result.error || 'ffmpeg failed'));
        return false;
    }
    return true;
}

function main() {
    const ffmpeg = ffmpegBinary();
    if (!ffmpeg) {
        console.warn('ffmpeg not found — demo media skipped (the manifests stay usable for text tests).');
        return;
    }
    let ok = true;
    for (const size of SETS) {
        for (let seg = 1; seg <= 2; seg++) {
            ok = encode(ffmpeg, size, 2, path.join(SEGMENTS, size.key, 'seg-' + String(seg).padStart(5, '0') + '.ts')) && ok;
        }
    }
    /* Playable demo clips for the preview live streams (channel 1 = 4K). */
    ok = encode(ffmpeg, SETS[0], 5, path.join(CLIPS, '720p.ts')) && ok;
    ok = encode(ffmpeg, SETS[3], 5, path.join(CLIPS, '2160p.ts')) && ok;
    console.log(ok
        ? 'Demo media ready under tests/fixtures/generated/'
        : 'Demo media generation failed.');
    process.exitCode = ok ? 0 : 1;
}

main();
