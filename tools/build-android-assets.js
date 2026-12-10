/* Prepare APK web assets and public or local Android resources from the shared variant. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { buildVariant, readBrand } = require('./build-variant');

const ROOT = path.resolve(__dirname, '..');
const WEBAPIS = '  <script src="$WEBAPIS/webapis/webapis.js"></script>';
const POLICY = [
    "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' http: https: data: blob:", "media-src http: https: blob:",
    "connect-src 'self'", "worker-src 'self' blob:", "base-uri 'none'", "form-action 'none'"
].join('; ');
const escapeXml = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function buildAndroidAssets(configFile, output) {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'chouette-android-'));
    const app = path.join(temporary, 'app');
    const assets = path.join(output, 'assets');
    const res = path.join(output, 'res');
    try {
        const brand = readBrand(configFile);
        buildVariant(configFile, app);
        const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
        if (!html.includes(WEBAPIS)) throw Error('Expected the Samsung Web API script in app/index.html');
        const index = html.replace(WEBAPIS, '  <script src="platform.js"></script>\n  <script src="playback.js"></script>')
            .replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n  <meta http-equiv="Content-Security-Policy" content="' + POLICY + '">\n  <meta name="referrer" content="no-referrer">')
            .replace(/^.*<object[^>]*id="av-player"[^>]*><\/object>\n/m, '');

        fs.mkdirSync(assets, { recursive: true });
        fs.mkdirSync(path.join(res, 'drawable-xhdpi'), { recursive: true });
        fs.mkdirSync(path.join(res, 'values'), { recursive: true });
        for (const dir of ['avatars', 'css']) {
            fs.cpSync(path.join(app, dir), path.join(assets, dir), { recursive: true });
        }
        for (const filename of ['js/app.bundle.js', 'js/lib/hls.js', 'icon.png', 'icon-117.png', 'icon-512.png']) {
            const target = path.join(assets, filename);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.copyFileSync(path.join(app, filename), target);
        }
        fs.writeFileSync(path.join(assets, 'index.html'), index);
        for (const filename of ['platform.js', 'playback.js']) {
            fs.copyFileSync(path.join(ROOT, 'android/web', filename), path.join(assets, filename));
        }
        fs.copyFileSync(path.join(app, 'icon-512.png'), path.join(res, 'drawable-xhdpi/tv_icon.png'));
        const label = escapeXml(brand.name.replace(/[\\"']/g, char => '\\' + char));
        fs.writeFileSync(path.join(res, 'values/strings.xml'), '<resources><string name="app_name">"' + label + '"</string></resources>\n');
    } finally {
        fs.rmSync(temporary, { recursive: true, force: true });
    }
}

if (require.main === module) {
    try {
        const [config, output] = process.argv.slice(2);
        if (!config || !output || process.argv.length !== 4) {
            throw Error('Usage: node tools/build-android-assets.js <branding.json> <output-directory>');
        }
        buildAndroidAssets(path.resolve(config), path.resolve(output));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
module.exports = { buildAndroidAssets };
