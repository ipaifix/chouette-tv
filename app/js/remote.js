/* Remote key routing */
var App = App || {};
(function (App) {
    'use strict';

    

    App.registerTvKeys = function () {
        if (typeof tizen === 'undefined' || !tizen.tvinputdevice) { return; }
        var names = [
            'ChannelUp', 'ChannelDown',
            'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop',
            'MediaRewind', 'MediaFastForward', 'Info'
        ];
        for (var i = 0; i < names.length; i++) {
            try { tizen.tvinputdevice.registerKey(names[i]); } catch (e) {}
        }
    }

    var browseHold = null;
    var categoryHold = null;

    function focusedCategoryRow() {
        var f = App.homeFocus;
        if (App.uiState !== 'browse' || App.listLevel !== 'categories' || !f ||
            f.zone !== 'content' || App.sectionGuideEntryFocused) { return null; }
        var row = App.homeRows && App.homeRows[f.rowIndex];
        return row && row.categoryId != null ? row : null;
    }

    function handleCategoryHold(e) {
        if (e.keyCode !== App.KEY.LEFT) {
            if (categoryHold) {
                clearTimeout(categoryHold.timer);
                categoryHold.cancelled = true;
            }
            return false;
        }
        if (categoryHold) {
            e.preventDefault();
            return true;
        }
        var row = focusedCategoryRow();
        if (!row || e.repeat) { return false; }
        e.preventDefault();
        App.clearBrowseHold();
        var hold = { row: row, index: App.homeFocus.itemIndex };
        categoryHold = hold;
        hold.timer = setTimeout(function () {
            hold.cancelled = true;
            if (focusedCategoryRow() !== row || App.homeFocus.itemIndex !== hold.index) { return; }
            App.openContentList(row.categoryId, hold.index);
        }, 550);
        return true;
    }

    function focusedPoster() {
        var row, card, f;
        if (App.uiState === 'search' && !App.searchEditing &&
            !(App.isShellRailFocused && App.isShellRailFocused())) {
            f = App.searchShellFocus;
            row = f && f.zone === 'content' && App.searchRows[f.rowIndex];
        } else if (App.uiState === 'browse' && !App.liveGuideEntryFocused && !App.sectionGuideEntryFocused &&
            !(App.isShellRailFocused && App.isShellRailFocused())) {
            if (App.isHomeDash && App.isHomeDash()) {
                f = App.homeFocus;
                row = f && f.zone === 'content' && App.homeRows[f.rowIndex];
            } else if (App.isPosterBrowse && App.isPosterBrowse()) {
                card = App.posterSource && App.posterSource[App.focusedIndex];
            }
        }
        if (row) { card = row.items[f.itemIndex]; }
        if (!card) { return null; }
        var item = card.item || card;
        if (card.kind === 'continue' && card.entry) { return card; }
        return item && (item.kind === 'live' || item.kind === 'vod' || item.kind === 'series') ? item : null;
    }

    function stillOnPoster(hold) {
        if (App.uiState !== hold.state) { return false; }
        var item = focusedPoster();
        if (!item || item.kind !== hold.item.kind) { return false; }
        if (item.kind === 'continue') { return item.entry.key === hold.item.entry.key; }
        return item === hold.item || (item.id != null && item.id === hold.item.id);
    }

    App.clearBrowseHold = function () {
        if (!browseHold) { return; }
        clearTimeout(browseHold.timer);
        browseHold.cancelled = true;
    };

    App.resetBrowseHold = function () {
        App.clearBrowseHold();
        browseHold = null;
        if (categoryHold) {
            clearTimeout(categoryHold.timer);
            categoryHold = null;
        }
    };

    App.onBrowseHoldKeyUp = function (e) {
        if (e.keyCode === App.KEY.LEFT && categoryHold) {
            var category = categoryHold;
            clearTimeout(category.timer);
            categoryHold = null;
            e.preventDefault();
            if (!category.cancelled && focusedCategoryRow() === category.row &&
                App.homeFocus.itemIndex === category.index) { App.moveHomeFocus(0, -1); }
            return;
        }
        if (e.keyCode !== App.KEY.ENTER || !browseHold) { return; }
        var hold = browseHold;
        var activate = !hold.cancelled && stillOnPoster(hold);
        App.resetBrowseHold();
        e.preventDefault();
        if (!activate) { return; }
        if (App.uiState === 'search') { App.onSearchKeys(e); }
        else { App.onBrowseKeys(e); }
    };

    function togglePosterSave(hold) {
        var item = hold.item;
        if (item.kind === 'continue') {
            if (App.removeContinueEntry(item.entry)) { App.renderList(); }
            return;
        }
        var added;
        if (item.kind === 'live') {
            added = App.toggleFavoriteChannel(item);
        } else if (item.kind === 'vod') {
            if (item.id == null) { return; }
            added = App.toggleWatchLater(item);
            App.toast(added ? I18n.t('Ajouté à la liste à regarder') : I18n.t('Retiré de la liste à regarder'));
        } else {
            var seriesId = App.seriesIdFromItem(item);
            var followed = App.getFollowedSeriesEntry(seriesId);
            var retry = followed && (!followed.seenIds.length || App.hasDismissedSeriesContinue(seriesId));
            added = retry || App.toggleFollowSeries(item);
            if (added) { App.addFollowedSeriesToContinue(item); }
        }

        var shelfChanged = App.listLevel === 'types' ||
            (App.listLevel === 'categories' && item.kind !== 'series' && App.contentType === item.kind);
        if (App.uiState === 'browse' && shelfChanged) { App.renderHomeDash(item); }
        var card = document.activeElement;
        if (card && stillOnPoster(hold)) {
            var art = card.querySelector('.home-card-art');
            if (art) { App.updatePosterSavedBadge(art, item, added); }
        }
    }

    function handleBrowseHold(e) {
        if (e.keyCode !== App.KEY.ENTER) {
            App.clearBrowseHold();
            return false;
        }
        if (browseHold) {
            e.preventDefault();
            return true;
        }
        var item = focusedPoster();
        if (!item) { return false; }
        e.preventDefault();
        if (e.repeat) { return true; }
        var hold = { item: item, state: App.uiState, cancelled: false };
        browseHold = hold;
        hold.timer = setTimeout(function () {
            if (!hold.cancelled && stillOnPoster(hold)) {
                App.clearBrowseHold();
                togglePosterSave(hold);
            }
        }, 550);
        return true;
    }

    App.onKeyDown = function (e) {
        if (handleCategoryHold(e) || handleBrowseHold(e)) { return; }
        if (App.uiState === 'feature') {
            if (App.isShellGuide && App.isShellGuide() && App.isShellRailFocused()) {
                App.onShellRailKeys(e);
            } else { App.onFeatureKeys(e); }
            return;
        }
        if (App.uiState === 'wizard') { App.onWizardKeys(e); return; }
        if (App.uiState === 'exit') { App.onExitKeys(e); return; }
        if (App.uiState === 'resume') { App.onResumeKeys(e); return; }
        if (App.uiState === 'nextEpisode') { App.onNextEpisodeKeys(e); return; }
        if (App.uiState === 'liveFavorite') { App.onLiveFavoriteKeys(e); return; }

        /* Play/Pause/Stop/RW/FF — always while a seekable stream is active. */
        if (App.isSeekablePlaying() && App.handleVodMediaKeys(e)) { return; }

        if (App.uiState === 'settings') {
            if (App.usesBrowseShell && App.usesBrowseShell() &&
                App.isShellRailFocused && App.isShellRailFocused() &&
                typeof App.onShellRailKeys === 'function') {
                App.onShellRailKeys(e);
                return;
            }
            App.onSettingsKeys(e);
            return;
        }
        if (App.uiState === 'search') { App.onSearchKeys(e); return; }
        if (App.uiState === 'tracks') { App.onTracksKeys(e); return; }
        if (App.uiState === 'epg') { App.onEpgKeys(e); return; }

        if (App.uiState === 'browse') {
            App.onBrowseKeys(e);
            return;
        }

        /* ---- WATCH mode (fullscreen stream only) ---- */
        App.onWatchKeys(e);
    }

    App.onBrowseKeys = function (e) {
        if (App.liveGuideEntryFocused && App.isLivePosterBrowse && App.isLivePosterBrowse()) {
            if (e.keyCode === App.KEY.UP) {
                App.liveGuideEntryFocused = false;
                App.focusShellRail();
            } else if (e.keyCode === App.KEY.DOWN || e.keyCode === App.KEY.LEFT || e.keyCode === App.KEY.RIGHT) {
                App.liveGuideEntryFocused = false;
                App.updateListClasses();
                if (e.keyCode !== App.KEY.DOWN) {
                    App.movePosterFocus(0, e.keyCode === App.KEY.LEFT ? -1 : 1);
                }
            } else if (e.keyCode === App.KEY.ENTER) {
                App.liveGuideEntryFocused = false;
                App.showLiveGuide();
            } else if (e.keyCode === App.KEY.RETURN || e.keyCode === App.KEY.ESC) {
                App.liveGuideEntryFocused = false;
                App.focusShellRail();
            }
            e.preventDefault();
            return;
        }
        if (App.usesBrowseShell && App.usesBrowseShell() &&
            App.isShellRailFocused && App.isShellRailFocused() &&
            typeof App.onShellRailKeys === 'function') {
            App.clearBrowseHold();
            App.onShellRailKeys(e);
            return;
        }
        if (App.isHomeDash && App.isHomeDash() && typeof App.onHomeKeys === 'function') {
            App.clearBrowseHold();
            App.onHomeKeys(e);
            return;
        }
        if (App.isPosterBrowse()) {
            switch (e.keyCode) {
                case App.KEY.UP:
                    if (App.usesBrowseShell && App.usesBrowseShell() &&
                        App.focusedIndex < App.posterCols()) {
                        if (App.isLivePosterBrowse && App.isLivePosterBrowse() &&
                            App.focusLiveGuideEntry) { App.focusLiveGuideEntry(); }
                        else { App.focusShellRail(); }
                    } else {
                        App.movePosterFocus(-1, 0);
                    }
                    e.preventDefault();
                    break;
                case App.KEY.DOWN:
                    App.movePosterFocus(1, 0);
                    e.preventDefault();
                    break;
                case App.KEY.LEFT:
                    App.movePosterFocus(0, -1);
                    e.preventDefault();
                    break;
                case App.KEY.RIGHT:
                    App.movePosterFocus(0, 1);
                    e.preventDefault();
                    break;
                case App.KEY.ENTER:
                    App.onListEnter();
                    e.preventDefault();
                    break;
                case App.KEY.RETURN:
                case App.KEY.ESC:
                    App.onListBack();
                    e.preventDefault();
                    break;
                case App.KEY.CH_UP:
                case App.KEY.PAGE_UP:
                    App.movePosterFocus(-(App.getPosterWindowRows ? App.getPosterWindowRows() : (App.POSTER_WINDOW_ROWS || 2)), 0);
                    e.preventDefault();
                    break;
                case App.KEY.CH_DOWN:
                case App.KEY.PAGE_DOWN:
                    App.movePosterFocus(App.getPosterWindowRows ? App.getPosterWindowRows() : (App.POSTER_WINDOW_ROWS || 2), 0);
                    e.preventDefault();
                    break;
            }
            return;
        }

        switch (e.keyCode) {
            case App.KEY.UP:
                App.clearBrowseHold();
                if (App.listLevel === 'types' && App.homeBrandFocused) {
                    App.setHomeBrandFocused(false);
                    e.preventDefault();
                    break;
                }
                if (App.focusedIndex === 0 && App.usesBrowseShell && App.usesBrowseShell()) {
                    App.focusShellRail();
                    e.preventDefault();
                    break;
                }
                App.focusedIndex = Math.max(0, App.focusedIndex - 1);
                if (typeof App.scheduleUi === 'function') {
                    App.scheduleUi(function () { App.updateListClasses(); });
                } else {
                    App.updateListClasses();
                }
                break;
            case App.KEY.DOWN:
                App.clearBrowseHold();
                if (App.listLevel === 'types' && App.homeBrandFocused) {
                    App.setHomeBrandFocused(false);
                    e.preventDefault();
                    break;
                }
                App.focusedIndex = Math.min(Math.max(0, App.listRows.length - 1), App.focusedIndex + 1);
                if (typeof App.scheduleUi === 'function') {
                    App.scheduleUi(function () { App.updateListClasses(); });
                } else {
                    App.updateListClasses();
                }
                break;
            case App.KEY.LEFT: {
                App.clearBrowseHold();
                if (App.listLevel === 'types' && App.homeBrandFocused) {
                    App.setHomeBrandFocused(false);
                    e.preventDefault();
                    break;
                }
                /* In the top-tab shell, LEFT stays in the list. */
                if (App.usesBrowseShell && App.usesBrowseShell() &&
                    typeof App.focusShellRail === 'function') {
                    e.preventDefault();
                    break;
                }
                App.onListBack();
                break;
            }
            case App.KEY.RIGHT: {
                if (App.listLevel === 'types') {
                    if (!App.homeBrandFocused) {
                        App.setHomeBrandFocused(true);
                    }
                    e.preventDefault();
                    break;
                }
                App.onListEnter();
                e.preventDefault();
                break;
            }
            case App.KEY.ENTER:
                App.clearBrowseHold();
                if (App.listLevel === 'types' && App.homeBrandFocused) {
                    App.refreshCatalogFromHome();
                    e.preventDefault();
                    break;
                }
                App.onListEnter();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                App.clearBrowseHold();
                if (App.listLevel === 'types' && App.homeBrandFocused) {
                    App.setHomeBrandFocused(false);
                    e.preventDefault();
                    break;
                }
                App.onListBack();
                e.preventDefault();
                break;
            case App.KEY.CH_UP:
            case App.KEY.PAGE_UP:
            case App.KEY.CH_DOWN:
            case App.KEY.PAGE_DOWN:
                /* Stream stopped in browse — ignore zap. */
                break;
        }
    }

    App.onWatchKeys = function (e) {
        /*
         * WATCH key contract:
         *   OK        → open player overlay (never pause); activate focused action
         *   Play/Pause→ pause/play only (media keys + Space)
         *   VOD overlay (2 rows): timeline scrub (default) · Aspect | Audio & ST
         *     ▲▼      → timeline ↔ bottom row · ◀▶ scrub on timeline / toggle bottom
         *   Live overlay: ◀▶ Aspect ↔ Audio ↔ Favori · ▼ guide
         *   Arrows    → if overlay closed, open it (no blind seek)
         *   BACK      → 1) close overlay/info if open · 2) stop + catalogue
         *               (safer two-step; not single-shot quit)
         */
        switch (e.keyCode) {
            case App.KEY.UP:
                if (App.isSeekablePlaying()) {
                    if (!App.vodBarVisible) {
                        App.openWatchOverlay();
                    } else if (App.moveVodFocus(-1)) {
                        App.bumpVodControls();
                    } else {
                        App.bumpVodControls();
                    }
                } else {
                    App.bumpInfo();
                }
                e.preventDefault();
                break;
            case App.KEY.DOWN:
                if (App.isSeekablePlaying()) {
                    if (!App.vodBarVisible) {
                        App.openWatchOverlay();
                    } else if (App.moveVodFocus(1)) {
                        App.showVodControls(true);
                    } else {
                        App.bumpVodControls();
                    }
                } else if (App.playingItem()) {
                    if (App.isWatchOverlayOpen()) {
                        if (App.showLiveGuide) { App.showLiveGuide(); }
                        else { App.showEpgPanel(); }
                    } else {
                        App.openWatchOverlay();
                    }
                }
                e.preventDefault();
                break;
            case App.KEY.LEFT:
                if (App.isSeekablePlaying()) {
                    if (!App.vodBarVisible) {
                        App.openWatchOverlay();
                    } else if (App.vodFocus === 'seek') {
                        App.scrubVod(-App.scrubStepForHold(-1));
                    } else if (typeof App.toggleVodBottomFocus === 'function' &&
                        App.toggleVodBottomFocus(-1)) {
                        App.bumpVodControls();
                    } else {
                        App.bumpVodControls();
                    }
                } else if (App.isWatchOverlayOpen()) {
                    App.moveInfoFocus(-1);
                    App.bumpInfo();
                } else {
                    App.openWatchOverlay();
                }
                e.preventDefault();
                break;
            case App.KEY.RIGHT:
                if (App.isSeekablePlaying()) {
                    if (!App.vodBarVisible) {
                        App.openWatchOverlay();
                    } else if (App.vodFocus === 'seek') {
                        App.scrubVod(App.scrubStepForHold(1));
                    } else if (typeof App.toggleVodBottomFocus === 'function' &&
                        App.toggleVodBottomFocus(1)) {
                        App.bumpVodControls();
                    } else {
                        App.bumpVodControls();
                    }
                } else if (App.isWatchOverlayOpen()) {
                    App.moveInfoFocus(1);
                    App.bumpInfo();
                } else {
                    App.openWatchOverlay();
                }
                e.preventDefault();
                break;
            case App.KEY.ENTER:
                if (typeof App.isNextEpisodeCtaVisible === 'function' &&
                    App.isNextEpisodeCtaVisible() && App.nextEpisodeLive) {
                    App.confirmNextEpisode();
                    e.preventDefault();
                    break;
                }
                if (App.isSeekablePlaying()) {
                    if (!App.vodBarVisible) {
                        App.openWatchOverlay();
                    } else if (App.vodFocus === 'subs') {
                        App.showTracksPanel();
                    } else if (App.vodFocus === 'follow') {
                        if (typeof App.toggleFollowPlayingSeries === 'function') {
                            App.toggleFollowPlayingSeries();
                        }
                        App.bumpVodControls();
                    } else if (App.vodFocus === 'aspect') {
                        App.cycleAspectFromOverlay();
                        App.bumpVodControls();
                    } else if (App.scrubTargetSec != null) {
                        App.confirmVodScrub();
                    } else {
                        App.bumpVodControls();
                    }
                } else if (App.isWatchOverlayOpen()) {
                    App.activateInfoAction();
                } else {
                    App.openWatchOverlay();
                }
                e.preventDefault();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                /* Step 1: dismiss overlay. Step 2: dismiss next-episode CTA. Step 3: catalogue. */
                if (App.closeWatchOverlay()) {
                    e.preventDefault();
                    break;
                }
                if (typeof App.isNextEpisodeCtaVisible === 'function' &&
                    App.isNextEpisodeCtaVisible() && App.nextEpisodeLive) {
                    App.dismissNextEpisodePrompt();
                    e.preventDefault();
                    break;
                }
                App.showList();
                e.preventDefault();
                break;
            case App.KEY.INFO:
                App.openWatchOverlay();
                e.preventDefault();
                break;
            case App.KEY.SPACE:
            case App.KEY.MEDIA_PLAY_PAUSE:
            case App.KEY.MEDIA_PLAY:
            case App.KEY.MEDIA_PAUSE:
            case App.KEY.MEDIA_STOP:
            case App.KEY.MEDIA_REWIND:
            case App.KEY.MEDIA_FF:
                if (App.handleVodMediaKeys(e)) { return; }
                break;
            case App.KEY.CH_UP:
            case App.KEY.PAGE_UP:
                App.zap(1);
                e.preventDefault();
                break;
            case App.KEY.CH_DOWN:
            case App.KEY.PAGE_DOWN:
                App.zap(-1);
                e.preventDefault();
                break;
        }
    }

    App.handleVodMediaKeys = function (e) {
        switch (e.keyCode) {
            case App.KEY.SPACE:
            case App.KEY.MEDIA_PLAY_PAUSE:
                if (App.uiState === 'browse' || App.uiState === 'search') { return false; }
                if (!App.isSeekablePlaying()) { return false; }
                if (App.uiState === 'tracks') { App.hideTracksPanel(true); App.uiState = 'watch'; }
                App.toggleVodPause();
                e.preventDefault();
                return true;
            case App.KEY.MEDIA_PLAY:
                if (App.uiState === 'browse' || App.uiState === 'search') { return false; }
                if (!App.isSeekablePlaying()) { return false; }
                if (Player.isPaused()) { App.toggleVodPause(); }
                else if (App.uiState === 'watch') { App.bumpVodControls(); }
                e.preventDefault();
                return true;
            case App.KEY.MEDIA_PAUSE:
                if (App.uiState === 'browse' || App.uiState === 'search') { return false; }
                if (!App.isSeekablePlaying()) { return false; }
                if (!Player.isPaused()) { App.toggleVodPause(); }
                else if (App.uiState === 'watch') { App.showVodControls(true); }
                e.preventDefault();
                return true;
            case App.KEY.MEDIA_STOP:
                if (App.uiState === 'browse' || App.uiState === 'search') { return false; }
                if (App.isSeekablePlaying()) { App.persistResumePosition(true); }
                App.showList();
                e.preventDefault();
                return true;
            case App.KEY.MEDIA_REWIND:
                if (App.uiState === 'browse' || App.uiState === 'search') { return false; }
                if (!App.isSeekablePlaying()) { return false; }
                if (App.uiState === 'tracks') {
                    App.hideTracksPanel(true);
                    App.uiState = 'watch';
                }
                /* Dedicated seek key: open overlay then scrub (no blind seek). */
                App.scrubVod(-App.scrubStepForHold(-1));
                e.preventDefault();
                return true;
            case App.KEY.MEDIA_FF:
                if (App.uiState === 'browse' || App.uiState === 'search') { return false; }
                if (!App.isSeekablePlaying()) { return false; }
                if (App.uiState === 'tracks') {
                    App.hideTracksPanel(true);
                    App.uiState = 'watch';
                }
                App.scrubVod(App.scrubStepForHold(1));
                e.preventDefault();
                return true;
            default:
                return false;
        }
    }

    function moveSettingsFocus(key) {
        var items = App.settingsFocusables;
        var from = items[App.settingsFocus].getBoundingClientRect();
        var horizontal = key === App.KEY.LEFT || key === App.KEY.RIGHT;
        var forward = key === App.KEY.RIGHT || key === App.KEY.DOWN;
        /* Subpixel tolerance: zero-gap rows can overlap < 1px after layout
         * rounding, which would misclassify the adjacent row as same-row. */
        var EPS = 0.5;
        var best = -1, nearest = Infinity, alignment = Infinity;
        items.forEach(function (item, index) {
            if (item.disabled || index === App.settingsFocus) { return; }
            var rect = item.getBoundingClientRect();
            if (!rect.width || !rect.height) { return; }
            var sameRow = rect.top < from.bottom - EPS && rect.bottom > from.top + EPS;
            if (sameRow !== horizontal) { return; }
            var distance = horizontal ? rect.left - from.left : rect.top - from.top;
            if (!forward) { distance = -distance; }
            var offset = Math.abs(rect.left - from.left);
            if (distance > 0 && (distance < nearest || (distance === nearest && offset < alignment))) {
                best = index;
                nearest = distance;
                alignment = offset;
            }
        });
        if (best >= 0) { App.setSettingsFocus(best); }
        else if (key === App.KEY.UP && App.usesBrowseShell()) {
            App.focusShellRail(App.currentShellRailIndex());
            App.updateSettingsFocusClasses();
        }
    }

    App.onSettingsKeys = function (e) {
        switch (e.keyCode) {
            case App.KEY.UP:
            case App.KEY.DOWN:
            case App.KEY.LEFT:
            case App.KEY.RIGHT:
                if (App.settingsEditing) { break; }
                moveSettingsFocus(e.keyCode);
                e.preventDefault();
                break;
            case App.KEY.ENTER:
                var el = App.settingsFocusables[App.settingsFocus];
                if (el === App.$settingSave) { App.saveSettings(); }
                else if (el === App.$settingRefresh) { App.refreshCatalogFromSettings(); }
                else if (el === App.$settingCancel) { App.settingsGoBack(); }
                else if (el && el === App.$settingLang && App.cycleLanguage) { App.cycleLanguage(); }
                else if (el === App.$settingPrivacy) { App.showDataPrivacy(); }
                else if (App.isSettingsInput(el)) {
                    if (App.settingsEditing) {
                        App.blurSettingsInputs();
                        App.updateSettingsFocusClasses();
                        App.setSettingsFocus(App.settingsFocus + 1);
                    } else {
                        App.beginSettingsEdit();
                    }
                } else if (el && typeof el.click === 'function') {
                    el.click();
                }
                e.preventDefault();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                App.settingsGoBack();
                e.preventDefault();
                break;
        }
    }

    /* Compact guide and confirmation screens use action maps rather than switches. */
    function dispatchKeys(event, commands) {
        var action = commands[event.keyCode];
        if (action) { action(); }
        event.preventDefault();
    }

    App.onEpgKeys = function (event) {
        var commands = {};
        function move(delta) {
            var limit = Math.max(0, App.epgItems.length - 1);
            App.epgFocusIndex = Math.min(limit, Math.max(0, App.epgFocusIndex + delta));
            App.updateEpgPanelClasses();
        }
        commands[App.KEY.UP] = function () { move(-1); };
        commands[App.KEY.DOWN] = function () { move(1); };
        commands[App.KEY.CH_UP] = commands[App.KEY.PAGE_UP] = function () { App.zap(1); };
        commands[App.KEY.CH_DOWN] = commands[App.KEY.PAGE_DOWN] = function () { App.zap(-1); };
        commands[App.KEY.ESC] = commands[App.KEY.RETURN] = App.hideEpgPanel;
        commands[App.KEY.ENTER] = function () { App.hideEpgPanel(); App.showList(); };
        dispatchKeys(event, commands);
    };

    App.onExitKeys = function (event) {
        var commands = {};
        commands[App.KEY.LEFT] = commands[App.KEY.RIGHT] = function () {
            App.exitChoiceYes = !App.exitChoiceYes;
            App.updateExitChoice();
        };
        commands[App.KEY.ESC] = commands[App.KEY.RETURN] = App.hideExit;
        commands[App.KEY.ENTER] = function () {
            var confirmed = App.exitChoiceYes;
            App.hideExit();
            if (confirmed) { App.exitApp(); }
        };
        dispatchKeys(event, commands);
    };
}(App));
