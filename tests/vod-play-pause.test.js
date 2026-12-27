'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture() {
    const state = { paused: false, pos: 60, calls: 0, persisted: 0, seekable: true };
    const App = {
        KEY: { UP:38, DOWN:40, LEFT:37, RIGHT:39, ENTER:13, RETURN:461, ESC:27,
            INFO:457, SPACE:32, MEDIA_PLAY_PAUSE:10252, MEDIA_PLAY:415,
            MEDIA_PAUSE:19, MEDIA_STOP:413, MEDIA_REWIND:412, MEDIA_FF:417 },
        uiState: 'watch', vodBarVisible: false, vodFocus: 'play', scrubTargetSec: null,
        isSeekablePlaying: () => state.seekable,
        playingItem: () => ({kind: 'vod', name: 'Film'}),
        persistResumePosition() { state.persisted++; }
    };
    function element(name) {
        const attrs = new Map(), classes = new Set(), listeners = new Map();
        return { style: {}, classList: {
            add: c => classes.add(c),
            remove: c => classes.delete(c),
            contains: c => classes.has(c),
            toggle(c, on) { on ? classes.add(c) : classes.delete(c); }
        }, setAttribute(k,v) { attrs.set(k,v); }, getAttribute: k => attrs.get(k),
        focus() { state.focus = name; }, addEventListener(k,fn) { listeners.set(k,fn); },
        click() { listeners.get('click')(); } };
    }
    for (const name of ['vodControls','vodTitle','vodTimeCur','vodTimeDur','vodBar','vodBarFill',
        'vodBarBuf','vodBarScrub','vodActionPlayPause','vodActionAspect','vodActionSubs','vodPause']) {
        App['$'+name] = element(name);
    }
    const Player = {
        isPaused: () => state.paused,
        togglePause() { state.calls++; state.paused = !state.paused; return state.paused; },
        getPosition: () => state.pos, getDuration: () => 600,
        seekTo(s) { state.pos = s; }, currentModeLabel: () => 'Original'
    };
    const context = vm.createContext({ App, Player, I18n: {t: s => s}, clearTimeout() {}, setTimeout() {} });
    for (const f of ['vod-controls.js','remote.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname,'../app/js',f),'utf8'),context,{filename:f});
    }
    function key(name, repeat=false) {
        let prevented = false;
        App.onWatchKeys({keyCode: App.KEY[name], repeat, preventDefault() { prevented = true; }});
        assert.equal(prevented,true);
    }
    return { App, state, key };
}

test('D-pad OK opens and then pauses/resumes without a media key or repeated OK toggles', () => {
    const { App, state, key } = fixture();
    key('ENTER');
    assert.equal(state.focus,'vodActionPlayPause');
    assert.equal(state.calls,0);
    assert.equal(App.$vodActionPlayPause.getAttribute('data-ui-icon'),'pause');
    key('ENTER',true);
    assert.equal(state.calls,0);
    key('ENTER');
    assert.equal(state.paused,true);
    assert.equal(state.persisted,1);
    assert.equal(App.$vodActionPlayPause.getAttribute('data-ui-icon'),'play');
    assert.equal(App.$vodActionPlayPause.getAttribute('aria-label'),'Reprendre la lecture');
    assert.equal(App.vodBarVisible,true);
    key('ENTER');
    assert.equal(state.paused,false);
    assert.equal(App.$vodActionPlayPause.getAttribute('data-ui-icon'),'pause');
    key('ESC');
    assert.equal(App.vodBarVisible,false);
});

test('timeline and lower row remain accessible and seeking can be confirmed or cancelled', () => {
    const { App, state, key } = fixture();
    key('ENTER'); key('RIGHT'); assert.equal(state.focus,'vodBar');
    key('LEFT'); assert.equal(state.focus,'vodActionPlayPause');
    key('RIGHT'); key('ENTER'); key('LEFT');
    assert.equal(App.scrubTargetSec,55);
    key('ENTER'); assert.equal(state.pos,55);
    key('RIGHT'); key('ENTER'); assert.equal(state.pos,60);
    key('ENTER'); key('LEFT'); key('DOWN');
    assert.equal(App.scrubTargetSec,null); assert.equal(state.pos,60);
    assert.equal(state.focus,'vodActionAspect');
    key('UP'); assert.equal(state.focus,'vodActionPlayPause');
});

test('pointer, physical media keys and asynchronous status updates use the same icon', () => {
    const { App, state, key } = fixture();
    key('ENTER');
    App.$vodActionPlayPause.click(); assert.equal(state.paused,true);
    key('SPACE'); assert.equal(state.paused,false);
    state.paused = true;
    App.updateVodProgressUi(60,600);
    assert.equal(App.$vodActionPlayPause.getAttribute('data-ui-icon'),'play');
    state.paused = false;
    App.updateVodProgressUi(60,600);
    assert.equal(App.$vodActionPlayPause.getAttribute('data-ui-icon'),'pause');
    App.hideVodControls();
    state.seekable = false;
    App.showVodControls(true);
    assert.equal(App.vodBarVisible,false);
});
