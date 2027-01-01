/* Build and publish both TV packages from one tested GitHub revision. */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { prepare } = require('./prepare-public');

const root = path.resolve(__dirname, '..');
const local = path.join(root, 'dist/android-local');
// Prefer explicit settings, otherwise reuse the isolated SDK and Gradle cache on the Mac.
if (process.platform === 'darwin' && fs.existsSync(local)) {
    const java = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home';
    if (!process.env.JAVA_HOME && fs.existsSync(java)) process.env.JAVA_HOME = java;
    process.env.ANDROID_HOME ||= path.join(local, 'sdk');
    process.env.GRADLE_USER_HOME ||= path.join(local, 'gradle-user');
    process.env.ANDROID_USER_HOME ||= path.join(local, 'android-user');
}
const sdk = process.env.ANDROID_HOME || path.join(local, 'sdk');
const android = name => path.join(sdk, 'build-tools/35.0.0', name);
const packageId = 'io.github.ipaifix.chouettetv';
// Public certificate shared by the signed 1.1.1 and 1.1.6 APKs.
const certificate = 'd223cc1e094c13d9627da2dd35019c9dc76584b7b36d4ae9154d9e20a9dbfd70';

function requireThat(condition, message) {
    if (!condition) throw Error(message);
}
function run(cmd, args, opts = {}) {
    return execFileSync(cmd, args, { cwd: root, encoding: 'utf8', ...opts });
}
function git(...args) { return run('git', args).trim(); }
function version(tag) {
    const m = /^v(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(tag);
    requireThat(m, 'Expected a stable tag such as v1.2.3');
    const code = Number(m[1]) * 1000000 + Number(m[2]) * 1000 + Number(m[3]);
    requireThat(code > 0 && code <= 2100000000, 'Invalid Android versionCode');
    return { tag, name: tag.slice(1), code, wgt: 'chouette-tv-' + tag + '-unsigned.wgt' };
}
function identity(tag) {
    const v = version(tag);
    const sha = git('rev-parse', 'HEAD');
    requireThat(!git('status', '--porcelain', '--untracked-files=all'), 'Commit or set aside local changes first');
    if (git('tag', '--list', tag)) {
        requireThat(git('rev-parse', 'refs/tags/' + tag + '^{commit}') === sha, 'Tag points to another commit');
    }
    const xml = fs.readFileSync(path.join(root, 'app/config.xml'), 'utf8');
    requireThat(xml.match(/<widget\b[^>]*\bversion="([^"]+)"/)?.[1] === v.name, 'Tag differs from app/config.xml');
    return { ...v, sha };
}

function checkAndroid(v, apk, signed) {
    const info = run(android('aapt'), ['dump', 'badging', apk]);
    const pkg = info.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/);
    requireThat(pkg && pkg[1] === packageId && Number(pkg[2]) === v.code && pkg[3] === v.name,
        'Wrong Android application ID, versionCode or versionName');
    requireThat(info.includes('leanback-launchable-activity:'), 'Android TV launcher missing');
    run(android('zipalign'), ['-c', '-P', '16', '4', apk]);
    if (signed) {
        const report = run(android('apksigner'), ['verify', '--print-certs', apk]);
        const signers = Array.from(report.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})$/gm));
        requireThat(signers.length === 1 && signers[0][1] === certificate, 'Unexpected Android update certificate');
    }
}

function androidBuild(src, v, out) {
    const bundledGradle = path.join(local, 'gradle-8.13/bin/gradle');
    const gradle = fs.existsSync(bundledGradle) ? bundledGradle : 'gradle';
    const options = process.env.CHOUETTE_OFFLINE === '1' ? ['--offline'] : [];
    run(gradle, [...options, '--no-daemon', '-p', 'android', ':app:assembleRelease', ':app:lintRelease',
        '-PappVersion=' + v.name, '-PappVersionCode=' + v.code], { cwd: src, stdio: 'inherit' });
    const input = path.join(src, 'android/app/build/outputs/apk/release/app-release-unsigned.apk');
    const aligned = path.join(out, 'chouette-tv-unsigned.apk');
    run(android('zipalign'), ['-P', '16', '4', input, aligned]);
    checkAndroid(v, aligned, false);
}

function checksum(dir, filename) {
    const bytes = fs.readFileSync(path.join(dir, filename));
    return crypto.createHash('sha256').update(bytes).digest('hex') + '  ' + filename + '\n';
}
function apkName(signed) {
    return signed ? 'chouette-tv.apk' : 'chouette-tv-unsigned.apk';
}
function sums(v, signed = true) {
    const apk = apkName(signed);
    return { [apk]: apk + '.sha256', [v.wgt]: 'SHA256SUMS.txt' };
}
function verifyFiles(dir, v, signed = true) {
    const required = Object.entries(sums(v, signed)).flat().sort();
    const actual = fs.readdirSync(dir).sort();
    requireThat(actual.length === required.length && actual.every((name, i) => name === required[i]),
        'Expected exactly the APK, the WGT and their two checksum files');
    for (const name of required) {
        const file = fs.lstatSync(path.join(dir, name));
        requireThat(file.isFile() && file.size > 0, 'Invalid asset: ' + name);
    }
    for (const [file, sum] of Object.entries(sums(v, signed))) {
        requireThat(checksum(dir, file) === fs.readFileSync(path.join(dir, sum), 'utf8'), 'Checksum mismatch: ' + file);
    }
    return required;
}

function checkTizen(v, wgt) {
    run('unzip', ['-tq', wgt]);
    const config = run('unzip', ['-p', wgt, 'config.xml']);
    const brand = require('../branding/public.json');
    requireThat(config.includes('version="' + v.name + '"') &&
        config.includes('id="' + brand.packageId + '.' + brand.appSuffix + '"') &&
        config.includes('package="' + brand.packageId + '"'), 'Wrong Tizen identity or version');
    const js = run('unzip', ['-p', wgt, 'js/app.bundle.js'], { maxBuffer: 8 * 1024 * 1024 });
    requireThat(js === fs.readFileSync(path.join(root, 'app/js/app.bundle.js'), 'utf8'), 'Wrong Tizen bundle');
}

function build(v) {
    const dist = path.join(root, 'dist/releases');
    const target = path.join(dist, v.tag + '-unsigned');
    requireThat(!fs.existsSync(target), 'Output already exists: ' + target);
    fs.mkdirSync(dist, { recursive: true });
    const work = fs.mkdtempSync(path.join(dist, '.prepare-'));
    try {
        const src = path.join(work, 'source');
        const out = path.join(work, 'assets');
        fs.mkdirSync(out);
        run('bash', ['tools/check.sh'], { stdio: 'inherit' });
        run(process.execPath, ['tools/privacy-audit.js'], { stdio: 'inherit' });
        // Both builds see only the audited public export, never private/ or stale Gradle output.
        prepare(src, true);
        const tizen = path.join(work, 'tizen');
        run(process.execPath, ['tools/build-variant.js', 'branding/public.json', tizen], { cwd: src });
        const wgt = path.join(out, v.wgt);
        run('zip', ['-Xqr', wgt, '.'], { cwd: tizen });
        checkTizen(v, wgt);
        androidBuild(src, v, out);
        const files = [v.wgt, 'chouette-tv-unsigned.apk'];
        for (const file of files) {
            fs.writeFileSync(path.join(out, file === v.wgt ? 'SHA256SUMS.txt' : file + '.sha256'), checksum(out, file));
        }
        requireThat(identity(v.tag).sha === v.sha, 'Source changed during build');
        const ready = path.join(work, 'ready');
        fs.mkdirSync(ready);
        fs.renameSync(out, path.join(ready, 'assets'));
        fs.writeFileSync(path.join(ready, 'commit.txt'), v.sha + '\n');
        fs.renameSync(ready, target);
        console.log('Prepared ' + v.tag + ' @ ' + v.sha + '\n' + target);
    } finally { fs.rmSync(work, { recursive: true, force: true }); }
}

function verify(v, signed = true) {
    const dir = path.join(root, 'dist/releases', v.tag + (signed ? '' : '-unsigned'));
    const assets = path.join(dir, 'assets');
    requireThat(fs.readFileSync(path.join(dir, 'commit.txt'), 'utf8').trim() === v.sha, 'Rebuild from the current revision');
    const names = verifyFiles(assets, v, signed);
    checkAndroid(v, path.join(assets, apkName(signed)), signed);
    checkTizen(v, path.join(assets, v.wgt));
    return { assets, names };
}

const repo = 'ipaifix/chouette-tv';
function gh(...args) {
    return run('gh', [...args, '--repo', 'github.com/' + repo], { stdio: 'inherit' });
}
function api(endpoint) {
    return JSON.parse(run('gh', ['api', '--hostname', 'github.com', 'repos/' + repo + '/' + endpoint]));
}
function checkSource(v, read = api, query = git) {
    requireMain(v.sha, query);
    requireThat(read('commits/main').sha === v.sha, 'Local HEAD differs from GitHub main');
    const runs = read('actions/workflows/check.yml/runs?branch=main&event=push&head_sha=' + v.sha).workflow_runs;
    const check = runs.find(r => r.head_sha === v.sha && r.event === 'push' && r.head_branch === 'main');
    requireThat(check && check.conclusion === 'success', 'Wait for Check application on this exact commit: ' +
        (check?.html_url || 'no run found'));
    const tags = query('ls-remote', 'https://github.com/' + repo + '.git',
        'refs/tags/' + v.tag, 'refs/tags/' + v.tag + '^{}');
    requireThat(!tags || tags.split('\n').pop().split(/\s/)[0] === v.sha, 'Remote tag points to another revision');
}

// Compare the exact bytes downloaded from GitHub, not only the filenames in its UI.
function checkAssets(release, files) {
    const remote = release.assets;
    requireThat(remote.length === files.names.length, 'Incomplete or unexpected GitHub assets');
    for (const name of files.names) {
        const asset = remote.find(a => a.name === name);
        const size = fs.statSync(path.join(files.assets, name)).size;
        requireThat(asset && asset.state === 'uploaded' && asset.size === size, 'Missing or incomplete upload: ' + name);
    }
}
function downloadAndCompare(release, files) {
    checkAssets(release, files);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chouette-verify-'));
    try {
        for (const asset of release.assets) {
            const file = path.join(dir, asset.name);
            if (release.draft) {
                const fd = fs.openSync(file, 'wx', 0o600);
                try {
                    run('gh', ['api', '--hostname', 'github.com', '-H', 'Accept: application/octet-stream',
                        'repos/' + repo + '/releases/assets/' + asset.id], { stdio: ['ignore', fd, 'inherit'] });
                } finally { fs.closeSync(fd); }
            } else {
                fetchPublic(asset, file);
            }
            requireThat(checksum(dir, asset.name) === checksum(files.assets, asset.name), 'Download mismatch: ' + asset.name);
        }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// Check anonymous downloads independently, including releases created in the web UI.
function publicRelease(v) {
    const data = run('curl', ['-fsSL', '--retry', '2', '--max-time', '30',
        'https://api.github.com/repos/' + repo + '/releases/tags/' + v.tag]);
    const release = JSON.parse(data);
    requireThat(!release.draft && !release.prerelease && release.tag_name === v.tag, 'Expected a public stable release');
    const names = Object.entries(sums(v)).flat();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chouette-public-'));
    try {
        requireThat(release.assets.length === names.length, 'Expected four published files');
        for (const name of names) {
            const asset = release.assets.find(a => a.name === name);
            requireThat(asset?.state === 'uploaded', 'Missing public file: ' + name);
            fetchPublic(asset, path.join(dir, name));
        }
        verifyFiles(dir, v);
        checkAndroid(v, path.join(dir, 'chouette-tv.apk'), true);
        checkTizen(v, path.join(dir, v.wgt));
        console.log('Verified public TV release: ' + release.html_url);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function fetchPublic(asset, file) {
    run('curl', ['-fsSL', '--retry', '2', '--max-time', '300', '--proto', '=https',
        '--output', file, asset.browser_download_url]);
}

function publish(v, files, remote = { api, gh, checkSource, downloadAndCompare }) {
    remote.checkSource(v);
    const releases = remote.api('releases?per_page=100');
    const matches = releases.filter(r => r.tag_name === v.tag);
    requireThat(matches.length <= 1, 'Multiple releases for this tag');
    const latest = remote.api('releases/latest');
    const previous = version(latest.tag_name);
    requireThat(previous.code < v.code, 'Version must increase; never overwrite a public release');
    let draft = matches[0];
    if (draft) {
        requireThat(draft.draft && draft.target_commitish === v.sha && !draft.prerelease,
            'Existing version is public or targets a different commit');
    } else {
        remote.gh('release', 'create', v.tag, '--draft', '--target', v.sha,
            '--title', 'Chouette TV ' + v.name, '--generate-notes');
        draft = remote.api('releases?per_page=100').find(r => r.tag_name === v.tag && r.draft);
    }
    requireThat(draft && draft.draft && !draft.prerelease && draft.target_commitish === v.sha, 'Could not identify the draft for this revision');
    for (const asset of draft.assets) {
        requireThat(files.names.includes(asset.name) && asset.state === 'uploaded', 'Review the draft asset: ' + asset.name);
    }
    const missing = files.names.filter(name => !draft.assets.some(a => a.name === name));
    if (missing.length) {
        remote.gh('release', 'upload', v.tag, ...missing.map(n => path.join(files.assets, n)));
    }
    const ready = remote.api('releases/' + draft.id);
    requireThat(ready.draft && !ready.prerelease && ready.tag_name === v.tag && ready.target_commitish === v.sha, 'Draft changed');
    remote.downloadAndCompare(ready, files);
    remote.checkSource(v);
    const finalDraft = remote.api('releases/' + draft.id);
    requireThat(finalDraft.draft && !finalDraft.prerelease && finalDraft.tag_name === v.tag &&
        finalDraft.target_commitish === v.sha && finalDraft.updated_at === ready.updated_at &&
        finalDraft.assets.length === ready.assets.length &&
        ready.assets.every(a => finalDraft.assets.some(b => b.id === a.id && b.name === a.name && b.state === 'uploaded')),
        'Draft changed during verification');
    remote.gh('release', 'edit', v.tag, '--draft=false', '--latest');
    const release = remote.api('releases/tags/' + v.tag);
    requireThat(release.id === draft.id && !release.draft && !release.prerelease && remote.api('commits/' + v.tag).sha === v.sha,
        'Check the published release and tag');
    remote.downloadAndCompare(release, files);
    console.log('Verified four public downloads: ' + release.html_url);
}

function requireMain(sha, query = git, env = process.env) {
    if (env.GITHUB_ACTIONS === 'true') {
        requireThat(env.GITHUB_REPOSITORY === repo && env.GITHUB_REF === 'refs/heads/main' &&
            ['workflow_run', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) &&
            env.SOURCE_SHA === sha, 'Expected a trusted main workflow and exact checkout');
    } else {
        requireThat(query('branch', '--show-current') === 'main', 'Publish from main only');
    }
}

function nextTag(name, latest) {
    const current = version('v' + name);
    const previous = version(latest);
    requireThat(current.code >= previous.code, 'Version is older than the latest release');
    return current.code > previous.code ? current.tag : '';
}

function plan() {
    requireMain(git('rev-parse', 'HEAD'));
    const xml = fs.readFileSync(path.join(root, 'app/config.xml'), 'utf8');
    const name = xml.match(/<widget\b[^>]*\bversion="([^"]+)"/)?.[1];
    const preview = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && process.env.PREVIEW === 'true';
    const tag = preview ? version('v' + name).tag : nextTag(name, api('releases/latest').tag_name);
    if (tag && !preview) checkSource(identity(tag));
    fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tag=' + tag + '\n');
    console.log(tag ? 'Preparing ' + tag : 'Version already published');
}

function main([command, tag, ...extra]) {
    if (command === 'plan' && !tag) return plan();
    requireThat(['ci', 'verify', 'unsigned', 'public', 'publish'].includes(command) && tag && !extra.length,
        'Usage: node tools/release.js plan | ci|unsigned|verify|public|publish vX.Y.Z');
    const v = identity(tag);
    if (command === 'public') return publicRelease(v);
    if (command === 'verify') return verify(v);
    requireMain(v.sha);
    if (command === 'unsigned') return verify(v, false);
    if (command === 'publish') return publish(v, verify(v));
    build(v);
}
if (require.main === module) {
    try { main(process.argv.slice(2)); }
    catch (err) { console.error(err.message); process.exitCode = 1; }
}
module.exports = { checkSource, version, verifyFiles, checkAssets, sums, publish, nextTag, requireMain };
