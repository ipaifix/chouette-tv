'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { checkSource, version, verifyFiles, checkAssets, sums, publish, nextTag, requireMain } = require('../tools/release');

const v = { ...version('v1.2.3'), sha: 'a'.repeat(40) };

function packages(t) {
    const assets = fs.mkdtempSync(path.join(os.tmpdir(), 'chouette-assets-'));
    t.after(() => fs.rmSync(assets, { recursive: true, force: true }));
    for (const [file, sum] of Object.entries(sums(v))) {
        fs.writeFileSync(path.join(assets, file), 'fixture ' + file);
        const digest = crypto.createHash('sha256').update('fixture ' + file).digest('hex');
        fs.writeFileSync(path.join(assets, sum), digest + '  ' + file + '\n');
    }
    const names = verifyFiles(assets, v);
    return { names, assets };
}

test('release tags keep the Android versionCode strictly increasing within each field', () => {
    assert.equal(version('v1.1.6').code, 1001006);
    assert.ok(version('v2.0.0').code > version('v1.999.999').code);
    for (const tag of ['v0.0.0', '1.2.3', 'v01.2.3', 'v1.1000.0', 'v1.0.1000', 'v1.2.3-rc', 'v2100.0.1']) {
        assert.throws(() => version(tag));
    }
});

test('each of the four downloads is mandatory, including the signed APK and both checksums', t => {
    const { names, assets } = packages(t);
    assert.deepEqual(names, ['SHA256SUMS.txt', v.wgt, 'chouette-tv.apk', 'chouette-tv.apk.sha256'].sort());
    for (const name of names) {
        const file = path.join(assets, name);
        const original = fs.readFileSync(file);
        fs.unlinkSync(file);
        assert.throws(() => verifyFiles(assets, v));
        fs.writeFileSync(file, 'changed');
        assert.throws(() => verifyFiles(assets, v));
        fs.writeFileSync(file, original);
    }
    fs.writeFileSync(path.join(assets, 'debug.apk'), 'reject');
    assert.throws(() => verifyFiles(assets, v));
});

// No network, signing or account access. Simulate an interrupted upload of the Android package.
function draftFixture(files) {
    const events = [];
    const draft = { id: 7, tag_name: v.tag, target_commitish: v.sha, draft: true, assets: [] };
    const previous = { tag_name: 'v1.2.2' };
    const remote = {
        checkSource() { events.push('checked'); },
        api(route) {
            if (route === 'releases/latest') return previous;
            if (route.startsWith('releases?')) return [draft, previous];
            if (route.startsWith('commits/')) return { sha: v.sha };
            return draft;
        },
        gh(command, action, tag, ...args) {
            assert.equal(command, 'release');
            assert.equal(tag, v.tag);
            events.push(action);
            if (action === 'upload') {
                for (const file of args) {
                    if (path.basename(file) !== 'chouette-tv.apk') {
                        draft.assets.push({ id: draft.assets.length + 1, name: path.basename(file), state: 'uploaded', size: fs.statSync(file).size });
                    }
                }
            } else {
                assert.equal(action, 'edit');
                assert.ok(args.includes('--draft=false'));
                draft.draft = false;
            }
        },
        downloadAndCompare(release, local) {
            checkAssets(release, local);
            events.push(release.draft ? 'draft' : 'public');
        }
    };
    return { events, draft, remote, previous };
}

test('a Tizen-only upload stays a draft; a retry verifies both platforms before making it public', t => {
    const files = packages(t);
    const { events, draft, remote } = draftFixture(files);
    assert.throws(() => publish(v, files, remote), /Incomplete/);
    assert.equal(draft.draft, true);
    assert.ok(!events.includes('edit'));
    draft.assets.push({ id: 4, name: 'chouette-tv.apk', state: 'uploaded', size: fs.statSync(path.join(files.assets, 'chouette-tv.apk')).size });
    events.length = 0;
    publish(v, files, remote);
    assert.deepEqual(events, ['checked', 'draft', 'checked', 'edit', 'public']);
});

test('wrong revision, a failed download or a public tag prevent publication', t => {
    const files = packages(t);
    for (const conflict of ['sha', 'etag', 'public', 'older', 'ci']) {
        const { events, draft, remote, previous } = draftFixture(files);
        if (conflict === 'sha') draft.target_commitish = 'main';
        if (conflict === 'public') draft.draft = false;
        if (conflict === 'older') previous.tag_name = 'v1.2.4';
        if (conflict === 'etag') remote.downloadAndCompare = () => { throw Error('different bytes'); };
        if (conflict === 'ci') remote.checkSource = () => { throw Error('queued'); };
        assert.throws(() => publish(v, files, remote));
        assert.ok(!events.includes('edit'));
    }
});

test('only an increased stable version starts a release', () => {
    assert.equal(nextTag('1.1.6', 'v1.1.6'), '');
    assert.equal(nextTag('1.1.7', 'v1.1.6'), 'v1.1.7');
    assert.throws(() => nextTag('1.1.5', 'v1.1.6'));
    assert.throws(() => nextTag('1.1.7-beta', 'v1.1.6'));
});

test('detached Actions checkout must match the main run and source repository', () => {
    const env = { GITHUB_ACTIONS: 'true', GITHUB_REF: 'refs/heads/main', SOURCE_SHA: v.sha,
        GITHUB_EVENT_NAME: 'workflow_run', GITHUB_REPOSITORY: 'ipaifix/chouette-tv' };
    requireMain(v.sha, null, env);
    for (const change of [{ GITHUB_REF: 'refs/heads/topic' }, { GITHUB_EVENT_NAME: 'pull_request' },
        { SOURCE_SHA: 'b'.repeat(40) }, { GITHUB_REPOSITORY: 'other/fork' }]) {
        assert.throws(() => requireMain(v.sha, null, { ...env, ...change }));
    }
});

test('only the signing step receives keys and only the publisher can write', () => {
    const workflow = fs.readFileSync(path.join(__dirname, '../.github/workflows/android-release.yml'), 'utf8');
    const [build, sign, publish] = workflow.split(/\n  (?:sign|publish):\n/);
    assert.match(build, /workflow_run\.event == 'push'/);
    assert.match(build, /workflow_run\.conclusion == 'success'/);
    assert.match(build, /release\.js ci /);
    assert.match(sign, /environment: tv-release/);
    assert.equal((sign.match(/secrets\./g) || []).length, 2);
    assert.match(sign, /release\.js unsigned [\s\S]*apksigner[\s\S]*release\.js verify /);
    assert.doesNotMatch(build + publish, /secrets\.|KEYSTORE/);
    assert.doesNotMatch(build + sign, /contents: write/);
    assert.match(publish, /contents: write/);
    assert.match(publish, /release\.js publish /);
    assert.doesNotMatch(workflow, /uses: [^\n@]+@(?![0-9a-f]{40} )/);
});

test('unsigned build artifacts cannot be published as signed downloads', t => {
    const { assets } = packages(t);
    assert.throws(() => verifyFiles(assets, v, false));
    fs.unlinkSync(path.join(assets, 'chouette-tv.apk'));
    fs.unlinkSync(path.join(assets, 'chouette-tv.apk.sha256'));
    const name = 'chouette-tv-unsigned.apk';
    fs.writeFileSync(path.join(assets, name), 'sample');
    const hash = crypto.createHash('sha256').update('sample').digest('hex');
    fs.writeFileSync(path.join(assets, name + '.sha256'), hash + '  ' + name + '\n');
    verifyFiles(assets, v, false);
    assert.throws(() => verifyFiles(assets, v));
});

test('only green checks for the exact main revision and a compatible tag allow publication', t => {
    const original = process.env.GITHUB_ACTIONS;
    delete process.env.GITHUB_ACTIONS;
    t.after(() => { if (original !== undefined) process.env.GITHUB_ACTIONS = original; });
    const ci = { head_sha: v.sha, event: 'push', head_branch: 'main', conclusion: 'success' };
    const hub = route => route === 'commits/main' ? { sha: v.sha } : { workflow_runs: [ci] };
    const refs = (cmd) => cmd === 'branch' ? 'main' : '';
    checkSource(v, hub, refs);
    for (const change of [{ conclusion: null }, { conclusion: 'failure' }, { head_sha: 'b'.repeat(40) },
        { event: 'pull_request' }, { head_branch: 'test' }]) {
        const response = route => route === 'commits/main' ? hub(route) : { workflow_runs: [{ ...ci, ...change }] };
        assert.throws(() => checkSource(v, response, refs), /Check application/);
    }
    assert.throws(() => checkSource(v, hub, cmd => cmd === 'branch' ? 'main' : 'b'.repeat(40) + '\trefs/tags/' + v.tag));
    assert.throws(() => checkSource(v, () => ({ sha: 'b'.repeat(40) }), refs));
    assert.throws(() => checkSource(v, hub, () => 'wip'));
});

test('a fresh publication creates a draft pinned to the tested commit, then verifies every upload', t => {
    const files = packages(t);
    const { remote, events, draft, previous } = draftFixture(files);
    let created = false;
    const original = remote.api;
    remote.api = route => route.startsWith('releases?') && !created ? [previous] : original(route);
    const action = remote.gh;
    remote.gh = (cmd, verb, tag, ...args) => {
        if (verb === 'create') {
            assert.equal(tag, v.tag);
            assert.ok(args.includes('--draft'));
            assert.ok(args.includes('--generate-notes'));
            assert.equal(args[args.indexOf('--target') + 1], v.sha);
            created = true;
            events.push(verb);
        } else if (verb === 'upload') {
            assert.ok(created);
            assert.deepEqual(args.map(a => path.basename(a)).sort(), files.names);
            draft.assets = args.map((file, id) => ({ id, name: path.basename(file), state: 'uploaded', size: fs.statSync(file).size }));
            events.push(verb);
        } else {
            action(cmd, verb, tag, ...args);
        }
    };
    publish(v, files, remote);
    assert.deepEqual(events, ['checked', 'create', 'upload', 'draft', 'checked', 'edit', 'public']);
});

test('a partial upload or a concurrent change must never expose an unverified asset', t => {
    const files = packages(t);
    for (const state of ['starter', 'wrong-size', 'replaced']) {
        const { events, draft, remote } = draftFixture(files);
        draft.assets = files.names.map((name, i) => ({ name, id: i + 1, state: 'uploaded',
            size: fs.statSync(path.join(files.assets, name)).size }));
        if (state === 'starter') draft.assets[0].state = 'starter';
        if (state === 'wrong-size') draft.assets[0].size++;
        if (state === 'replaced') {
            const api = remote.api;
            remote.api = route => {
                if (events.includes('draft') && route === 'releases/7') return { ...draft, assets: draft.assets.slice(1) };
                return api(route);
            };
        }
        assert.throws(() => publish(v, files, remote));
        assert.ok(!events.includes('edit'));
    }
});
