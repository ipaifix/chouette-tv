/* Settings UI */
var App = App || {};
(function (App) {
    'use strict';

    App.settingsEditing = false;
    App.settingsRefreshBusy = false;
    var hubFocus = 0;
    var languagePanes = ['interface-language', 'content-languages', 'playback-preferences'];

    App.isSettingsInput = function (el) {
        return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
    };

    var testingSource = false;
    function cancelSourceTest() {
        if (testingSource && App.cancelCatalogLoad) {
            App.catalogLoadGen++;
            App.cancelCatalogLoad();
            App.catalogRequestActive = false;
            if (App.clearCatalogRefreshingUi) { App.clearCatalogRefreshingUi(); }
            App.cancelCatalogLoad = null;
        }
    }

    App.beginSettingsEdit = function () {
        cancelSourceTest();
        var el = App.settingsFocusables[App.settingsFocus];
        if (!App.isSettingsInput(el)) { return; }
        App.settingsEditing = true;
        el.readOnly = false;
        el.focus();
        try { el.select(); } catch (e) {}
        if (typeof ChouetteAndroid !== 'undefined') { ChouetteAndroid.showKeyboard(); }
    };

    function saveProfileChanges(changes) {
        App.updateViewer(changes);
        Storage.flush();
        App.toast(I18n.t('Profil enregistré'));
    }

    function saveProfileName() {
        var input = App.$settingsProfileName;
        if (App.uiState !== 'settings' || App.settingsView !== 'profile' ||
            !input || !App.currentViewer || !App.updateViewer) { return; }
        var viewer = App.currentViewer();
        var name = input.value.trim().slice(0, 24) || viewer.name;
        input.value = name;
        if (name !== viewer.name) {
            saveProfileChanges({ name: name });
        }
    }

    App.blurSettingsInputs = function () {
        if (App.settingsEditing) { saveProfileName(); }
        App.settingsEditing = false;
        for (var i = 0; i < App.settingsFocusables.length; i++) {
            var el = App.settingsFocusables[i];
            if (App.isSettingsInput(el)) {
                el.readOnly = true;
                try { el.blur(); } catch (e) {}
            }
        }
    };

    App.updateSettingsFocusClasses = function () {
        var railFocused = App.isShellRailFocused && App.isShellRailFocused();
        for (var i = 0; i < App.settingsFocusables.length; i++) {
            var el = App.settingsFocusables[i];
            if (!railFocused && i === App.settingsFocus) {
                el.classList.add('focused');
            } else {
                el.classList.remove('focused');
            }
        }
        var focused = !railFocused ? App.settingsFocusables[App.settingsFocus] : null;
        if (App.uiState === 'settings' && focused && typeof focused.focus === 'function' &&
            document.activeElement !== focused) {
            focused.focus();
        }
        if (focused && focused.scrollIntoView) {
            try { focused.scrollIntoView({ block: 'nearest' }); } catch (e) {
                focused.scrollIntoView(false);
            }
        }
        if (typeof App.updateRailFocusUi === 'function') {
            App.updateRailFocusUi();
        }
    };

    function showSettingsPane(view) {
        if (App.$settingsHub) { App.$settingsHub.classList.toggle('hidden', view !== 'hub'); }
        if (App.$settingsSource) { App.$settingsSource.classList.toggle('hidden', view !== 'source'); }
        if (App.$settingsLanguage) { App.$settingsLanguage.classList.toggle('hidden', view !== 'language'); }
        if (App.$settingsInterfaceLanguage) { App.$settingsInterfaceLanguage.classList.toggle('hidden', view !== 'interface-language'); }
        if (App.$settingsContentLanguages) { App.$settingsContentLanguages.classList.toggle('hidden', view !== 'content-languages'); }
        if (App.$settingsPlaybackPreferences) { App.$settingsPlaybackPreferences.classList.toggle('hidden', view !== 'playback-preferences'); }
        if (App.$settingsDisplay) { App.$settingsDisplay.classList.toggle('hidden', view !== 'display'); }
        if (App.$settingsProfile) { App.$settingsProfile.classList.toggle('hidden', view !== 'profile'); }
    }

    var coverSizes = {
        standard: { categoryColumns: 10, posterColumns: 7 },
        large: { categoryColumns: 8, posterColumns: 6 },
        largest: { categoryColumns: 6, posterColumns: 5 }
    };

    App.applyDisplaySettings = function () {
        var margin = Storage.get(Storage.KEYS.displayMargin);
        if (['3', '5', '7'].indexOf(margin) < 0) { margin = '0'; }
        var size = Storage.get(Storage.KEYS.coverSize);
        if (!Object.prototype.hasOwnProperty.call(coverSizes, size)) { size = 'standard'; }
        App.coverLayout = coverSizes[size];
        var textSize = Storage.get(Storage.KEYS.textSize);
        if (textSize !== 'large' && textSize !== 'largest') { textSize = 'standard'; }
        var root = document.documentElement;
        root.setAttribute('data-text-size', textSize);
        root.style.setProperty('--display-margin-x', margin + 'vw');
        root.style.setProperty('--display-margin-y', margin + 'vh');
        root.style.setProperty('--display-margin-preview', margin + '%');
        root.style.setProperty('--category-cover-columns', App.coverLayout.categoryColumns);
        root.style.setProperty('--poster-cover-columns', App.coverLayout.posterColumns);
        root.classList.toggle('has-display-margins', margin !== '0');
        root.setAttribute('data-cover-layout', size);

        if (App.$settingsDisplay) {
            var buttons = App.$settingsDisplay.querySelectorAll('button');
            for (var i = 0; i < buttons.length; i++) {
                var button = buttons[i];
                button.setAttribute('aria-pressed', String(
                    button.getAttribute('data-display-margin') === margin ||
                    button.getAttribute('data-cover-size') === size ||
                    button.getAttribute('data-text-size') === textSize
                ));
            }
        }
    };

    function hubButton(label, action, icon) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'feature-button settings-hub-button';
        btn.setAttribute('data-ui-icon', icon);
        btn.textContent = label;
        btn.addEventListener('click', action);
        return btn;
    }

    App.renderSettingsHub = function () {
        var host = App.$settingsHubActions;
        if (!host) { return; }
        host.textContent = '';
        host.appendChild(hubButton(I18n.t('Source IPTV'), function () { App.openSettingsDestination('source'); }, 'live'));
        host.appendChild(hubButton(I18n.t('Langues'), function () { App.openSettingsDestination('language'); }, 'language'));
        host.appendChild(hubButton(I18n.t('Profils'), function () { App.openSettingsDestination('profile'); }, 'profile'));
        host.appendChild(hubButton(I18n.t('Affichage'), function () { App.openSettingsDestination('display'); }, 'aspect'));
        host.appendChild(hubButton(I18n.t('Données et confidentialité'), function () { App.openSettingsDestination('privacy'); }, 'privacy'));
        if (App.$settingRefresh) {
            App.$settingRefresh.className = 'feature-button settings-hub-button';
            App.$settingRefresh.textContent = App.settingsRefreshBusy
                ? I18n.t('Actualisation…') : I18n.t('Actualiser la source enregistrée');
            host.appendChild(App.$settingRefresh);
        }
        host.appendChild(hubButton(I18n.t('Quitter'), function () { App.showExit(); }, 'exit'));
    };

    App.renderSettingsLanguage = function () {
        var host = App.$settingsLangActions;
        if (!host) { return; }
        host.textContent = '';
        var codes = ['fr', 'en', 'nl'];
        var currentIndex = 0;
        for (var i = 0; i < codes.length; i++) {
            (function (code, index) {
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'feature-button';
                btn.textContent = I18n.languageName(code);
                btn.setAttribute('aria-pressed', String(I18n.lang() === code));
                if (I18n.lang() === code) {
                    btn.classList.add('is-current');
                    currentIndex = index;
                }
                btn.addEventListener('click', function () {
                    if (I18n.lang() !== code && I18n.setLang(code)) {
                        Storage.flush();
                        App.applyLanguage();
                        App.toast(I18n.t('Langue enregistrée'));
                    }
                    /* Stay on the language screen; refresh labels and keep the choice focused. */
                    App.openSettingsDestination('interface-language');
                });
                host.appendChild(btn);
            })(codes[i], i);
        }
        return currentIndex;
    };

    function renderLanguageLinks() {
        var host = document.getElementById('settings-language-links');
        if (!host) { return; }
        host.textContent = '';
        var labels = [I18n.t('Langue de l’interface'), I18n.t('Langues du catalogue'),
            I18n.t('Préférences de lecture')];
        languagePanes.forEach(function (pane, index) {
            host.appendChild(hubButton(labels[index], function () {
                App.openSettingsDestination(pane);
            }, 'language'));
        });
    };

    var INTERVAL_OPTIONS = ['startup', '24h', '7d', '30d'];
    App.renderCatalogRefreshSettings = function () {
        if (App.$settingCatalogRefreshInterval && App.catalogRefreshInterval) {
            var buttons = App.$settingCatalogRefreshInterval.querySelectorAll('button');
            for (var i = 0; i < buttons.length; i++) {
                buttons[i].setAttribute('aria-pressed', String(
                    buttons[i].getAttribute('data-interval') === App.catalogRefreshInterval()));
            }
        }
        if (App.$catalogLastRefresh) {
            var date = App.catalogSavedAt ? new Date(App.catalogSavedAt).toLocaleString(I18n.lang()) : '';
            App.$catalogLastRefresh.textContent = date ? I18n.t('Dernière actualisation : {date}', { date: date })
                : I18n.t('Dernière actualisation inconnue');
        }
    };
    if (App.$settingCatalogRefreshInterval) {
        App.$settingCatalogRefreshInterval.addEventListener('click', function (event) {
            var value = event.target.getAttribute('data-interval');
            if (INTERVAL_OPTIONS.indexOf(value) < 0) { return; }
            Storage.set(Storage.KEYS.catalogRefreshInterval, value);
            Storage.flush();
            App.renderCatalogRefreshSettings();
        });
    }

    function accountStatus() {
        return { active: I18n.t('Actif'), expired: I18n.t('Expiré'),
            disabled: I18n.t('Désactivé'), banned: I18n.t('Bloqué') };
    }
    var accountRequest = 0;
    function renderSubscription() {
        var host = App.$sourceSubscription;
        if (!host) { return; }
        var generation = ++accountRequest;
        host.textContent = '';
        if (App.settingsSourceKind !== 'xtream' || !Xtream.getAccountInfo) { return; }
        var source = App.xtreamFromStorage && App.xtreamFromStorage();
        if (!source || !source.server || !source.user || !source.pass) { return; }
        var fingerprint = App.catalogSourceFingerprint();
        host.textContent = I18n.t('Abonnement IPTV : chargement…');
        function current() {
            return accountRequest === generation && App.settingsView === 'source' &&
                App.settingsSourceKind === 'xtream' && fingerprint === App.catalogSourceFingerprint();
        }
        Xtream.getAccountInfo(source.server, source.user, source.pass, function (info) {
            if (!current()) { return; }
            var parts = [];
            if (info.status) { parts.push(accountStatus()[info.status]); }
            if (info.expiresAt) {
                parts.push(I18n.t('Valable jusqu’au {date}', { date: new Date(info.expiresAt).toLocaleDateString(I18n.lang()) }));
                var days = Math.max(0, Math.ceil((info.expiresAt - Date.now()) / 86400000));
                parts.push(I18n.t('{n} j restants', { n: days }));
            } else { parts.push(I18n.t('Échéance non communiquée')); }
            host.textContent = I18n.t('Abonnement IPTV') + ' · ' + parts.join(' · ');
        }, function () {
            if (current()) { host.textContent = I18n.t('Informations d’abonnement indisponibles'); }
        });
    }

    App.contentLanguageNames = { fr: "Français", en: "English", nl: "Nederlands", de: "Deutsch",
        es: "Español", it: "Italiano", pt: "Português", ar: "العربية", tr: "Türkçe", pl: "Polski",
        ro: "Română", ru: "Русский", hi: "हिन्दी", ja: "日本語", ko: "한국어", zh: "中文",
        sv: "Svenska", da: "Dansk", no: "Norsk", fi: "Suomi", el: "Ελληνικά", he: "עברית",
        cs: "Čeština", hu: "Magyar", uk: "Українська", vi: "Tiếng Việt", th: "ไทย",
        id: "Bahasa Indonesia", fa: "فارسی", ur: "اردو", bn: "বাংলা" };
    function renderCatalogPreference(host, codes, label) {
        if (!host) { return; }
        var mode = App.catalogPreferenceMode();
        host.textContent = '';
        ['auto', 'all'].concat(codes).forEach(function (code) {
            var button = document.createElement('button');
            button.type = 'button'; button.className = 'feature-button';
            button.textContent = code === 'auto' ? I18n.t('Automatique · langue de l’interface') : label(code);
            button.setAttribute('aria-pressed', String(code === 'auto' ? mode === 'auto' : code === 'all' ? mode === null
                : Array.isArray(mode) && mode.indexOf(code) !== -1));
            button.addEventListener('click', function () {
                var focus = App.settingsFocusables.indexOf(button);
                var prefs;
                if (code === 'auto') { prefs = 'auto'; }
                else if (code === 'all') { prefs = 'null'; }
                else {
                    // An explicit choice excludes unclassified items unless requested.
                    var list = Array.isArray(mode) ? mode.slice() : [];
                    var i = list.indexOf(code);
                    if (i >= 0) { list.splice(i, 1); } else { list.push(code); }
                    prefs = JSON.stringify(list.length ? list : null);
                }
                Storage.set(Storage.KEYS.catalogLanguages, prefs);
                Storage.flush();
                if (App.fullCatalog) { App.applyCatalogSoft(App.fullCatalog); }
                App.renderContentLanguageSettings();
                App.refreshSettingsFocusables();
                App.setSettingsFocus(focus);
            });
            host.appendChild(button);
        });
    }
    App.renderContentLanguageSettings = function () {
        var codes = ['fr', 'en', 'nl', 'unknown'];
        (App.catalogLanguageCodes || []).forEach(function (code) {
            if (codes.indexOf(code) < 0) { codes.push(code); }
        });
        renderCatalogPreference(App.$settingsContentLanguageActions, codes, function(code) {
            return code === 'all' ? I18n.t('Toutes les langues') : code === 'unknown' ?
                I18n.t('Langue non renseignée') : App.contentLanguageNames[code] || code;
        });
    };
    App.renderPlaybackPreferences = function () {
        var viewer = App.currentViewer();
        function render(host, key, options) {
            if (!host) { return; }
            host.textContent = '';
            options.forEach(function (code) {
                var button = document.createElement('button');
                button.type = 'button'; button.className = 'feature-button';
                button.textContent = code === 'ui' ? I18n.t('Langue de l’interface') : code === 'off' ?
                    I18n.t('Désactivés') : code === 'original' ? I18n.t('Version originale') : App.contentLanguageNames[code] || code;
                button.setAttribute('aria-pressed', String(viewer[key] === code));
                button.addEventListener('click', function () {
                    var focus = App.settingsFocusables.indexOf(button), change = {};
                    change[key] = code;
                    App.updateViewer(change);
                    Storage.flush();
                    App.renderPlaybackPreferences();
                    App.refreshSettingsFocusables();
                    App.setSettingsFocus(focus);
                });
                host.appendChild(button);
            });
        }
        var languages = App.catalogLanguageCodes || [];
        render(App.$settingsAudioActions, 'audio', ['ui','original'].concat(languages));
        render(App.$settingsSubtitleActions, 'subtitles', ['off','ui'].concat(languages));
    };

    function selectSource(kind) {
        cancelSourceTest();
        App.settingsSourceKind = kind;
        App.$sourceAccountFields.classList.toggle('hidden', kind !== 'xtream');
        App.$sourcePlaylistFields.classList.toggle('hidden', kind !== 'm3u');
        App.$sourceXtream.setAttribute('aria-pressed', String(kind === 'xtream'));
        App.$sourceM3u.setAttribute('aria-pressed', String(kind === 'm3u'));
        App.refreshSettingsFocusables();
        App.setSettingsFocus(kind === 'm3u' ? 1 : 0);
        renderSubscription();
    }
    if (App.$sourceXtream && App.$sourceM3u) {
        App.$sourceXtream.addEventListener('click', function () { selectSource('xtream'); });
        App.$sourceM3u.addEventListener('click', function () { selectSource('m3u'); });
    }

    App.fillSettingsSourceFields = function (keepDraft) {
        var storedServer = Storage.get(Storage.KEYS.xtreamServer);
        var storedUser = Storage.get(Storage.KEYS.xtreamUser);
        var storedPass = Storage.get(Storage.KEYS.xtreamPass);
        if (!keepDraft && App.$settingXtreamServer) { App.$settingXtreamServer.value = storedServer; }
        if (!keepDraft && App.$settingXtreamUser) { App.$settingXtreamUser.value = storedUser; }
        if (!keepDraft && App.$settingXtreamPass) {
            App.$settingXtreamPass.value = '';
            if (storedPass) {
                App.$settingXtreamPass.placeholder = I18n.t('•••• (enregistré)');
                App.$settingXtreamPass.setAttribute('data-has-saved', '1');
            } else {
                App.$settingXtreamPass.placeholder = I18n.t('Votre mot de passe');
                App.$settingXtreamPass.setAttribute('data-has-saved', '');
            }
        }
        if (!keepDraft && App.$settingUrl) { App.$settingUrl.value = Storage.get(Storage.KEYS.playlistUrl); }
        if (!keepDraft && App.$settingEpg) { App.$settingEpg.value = Storage.get(Storage.KEYS.epgUrl); }
    };

    App.openSettingsDestination = function (id) {
        cancelSourceTest();
        if (App.settingsView === 'hub' && id !== 'hub') {
            hubFocus = { source: 0, language: 1, profile: 2, display: 3, privacy: 4 }[id] || 0;
        }
        App.blurSettingsInputs();
        if (id === 'privacy') {
            if (typeof App.showDataPrivacy === 'function') { App.showDataPrivacy(); }
            return;
        }
        var focusIndex = 0;
        if (id === 'source') {
            App.settingsView = 'source';
            App.fillSettingsSourceFields(false);
            showSettingsPane('source');
            var hasAccount = Storage.get(Storage.KEYS.xtreamServer) && Storage.get(Storage.KEYS.xtreamUser) &&
                Storage.get(Storage.KEYS.xtreamPass);
            var active = hasAccount ? 'xtream' : Storage.get(Storage.KEYS.playlistUrl) ? 'm3u' : '';
            if (App.$sourceStatus) {
                App.$sourceStatus.textContent = active ? I18n.t('Source active : {source}', {
                    source: I18n.t(active === 'xtream' ? 'Compte IPTV (Xtream)' : 'Playlist M3U')
                }) : I18n.t('Aucune source enregistrée');
                App.$sourceStatus.classList.toggle('is-empty', !active);
                selectSource(active || 'xtream');
                focusIndex = App.settingsFocus;
            }
            App.renderCatalogRefreshSettings();
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Source IPTV'); }
        } else if (id === 'content-languages') {
            App.settingsView = 'content-languages';
            showSettingsPane('content-languages');
            App.renderContentLanguageSettings();
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Langues du catalogue'); }
        } else if (id === 'playback-preferences') {
            App.settingsView = id;
            showSettingsPane(id);
            App.renderPlaybackPreferences();
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Préférences de lecture'); }
        } else if (id === 'interface-language') {
            App.settingsView = id;
            focusIndex = App.renderSettingsLanguage() || 0;
            showSettingsPane(id);
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Langue de l’interface'); }
        } else if (id === 'language') {
            App.settingsView = id;
            renderLanguageLinks();
            showSettingsPane('language');
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Langues'); }
        } else if (id === 'profile') {
            App.settingsView = 'profile';
            focusIndex = App.renderSettingsProfile() || 0;
            showSettingsPane('profile');
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Profils'); }
        } else if (id === 'display') {
            App.settingsView = 'display';
            showSettingsPane('display');
            App.applyDisplaySettings();
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Affichage'); }
        } else {
            focusIndex = hubFocus;
            App.settingsView = 'hub';
            App.renderSettingsHub();
            showSettingsPane('hub');
            if (App.$settingsTitle) { App.$settingsTitle.textContent = I18n.t('Réglages'); }
        }
        if (typeof I18n !== 'undefined' && I18n.applyDom && App.$settings) {
            I18n.applyDom(App.$settings);
        }
        App.refreshSettingsFocusables();
        App.setSettingsFocus(focusIndex);
    };

    App.renderSettingsProfile = function () {
        var host = App.$settingsProfileAvatars;
        var viewer = typeof App.currentViewer === 'function' ? App.currentViewer() : null;
        var currentAvatar = (viewer && viewer.avatar) || 'neutral';
        if (host && App.VIEWER_AVATARS) {
            host.textContent = '';
            for (var i = 0; i < App.VIEWER_AVATARS.length; i++) {
                (function (avatar) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'profile-avatar-btn';
                    if (avatar.id === currentAvatar) { btn.classList.add('is-current'); }
                    btn.setAttribute('aria-pressed', String(avatar.id === currentAvatar));
                    var label = typeof App.viewerAvatarLabel === 'function'
                        ? App.viewerAvatarLabel(avatar.id) : avatar.id;
                    btn.setAttribute('aria-label', label);
                    var img = document.createElement('img');
                    img.src = typeof App.viewerAvatarSrc === 'function'
                        ? App.viewerAvatarSrc(avatar.id) : '';
                    img.alt = '';
                    img.width = 96;
                    img.height = 96;
                    btn.appendChild(img);
                    btn.addEventListener('click', function () {
                        if (App.settingsEditing) { App.blurSettingsInputs(); }
                        if (App.updateViewer && App.currentViewer().avatar !== avatar.id) {
                            saveProfileChanges({ avatar: avatar.id });
                        }
                        var buttons = host.querySelectorAll('button');
                        for (var j = 0; j < buttons.length; j++) {
                            buttons[j].classList.toggle('is-current', buttons[j] === btn);
                            buttons[j].setAttribute('aria-pressed', String(buttons[j] === btn));
                        }
                        App.setSettingsFocus(App.settingsFocusables.indexOf(btn));
                    });
                    host.appendChild(btn);
                })(App.VIEWER_AVATARS[i]);
            }
        }
        if (App.$settingsProfileName && viewer && !App.settingsEditing) {
            App.$settingsProfileName.value = viewer.name || '';
        }
        if (App.$settingsProfileCreate) {
            App.$settingsProfileCreate.textContent = I18n.t('Ajouter un profil');
        }
        return 0;
    };

    App.settingsGoBack = function () {
        if (App.settingsEditing) {
            App.blurSettingsInputs();
            App.updateSettingsFocusClasses();
            return;
        }
        var languageIndex = languagePanes.indexOf(App.settingsView);
        if (languageIndex >= 0) {
            App.openSettingsDestination('language');
            App.setSettingsFocus(languageIndex);
            return;
        }
        if (App.settingsView !== 'hub') {
            App.openSettingsDestination('hub');
            return;
        }
        App.hideSettings();
    };

    App.enterSettingsShell = function () {
        var shell = App.usesBrowseShell && App.usesBrowseShell();
        if (shell) {
            App.setExclusiveOverlays({ list: true, settings: true });
            if (App.$list) {
                App.$list.classList.remove('hidden');
                App.$list.classList.add('is-shell');
                App.$list.classList.add('is-shell-settings');
            }
            if (typeof App.hideSearchPane === 'function') { App.hideSearchPane(); }
            if (typeof App.showBrowseShell === 'function') { App.showBrowseShell(); }
            if (App.$homeMain) { App.$homeMain.classList.add('hidden'); }
            if (App.$listCol) { App.$listCol.classList.add('hidden'); }
            App.homeFocus = App.homeFocus || {};
            App.homeFocus.zone = 'content';
            App.homeFocus.railIndex = typeof App.currentShellRailIndex === 'function'
                ? App.currentShellRailIndex() : 0;
            if (typeof App.renderRail === 'function') { App.renderRail(); }
            document.body.classList.add('is-shell-settings');
        } else {
            App.setExclusiveOverlays({
                settings: true,
                dim: App.settingsReturnState === 'browse'
            });
            document.body.classList.remove('is-shell-settings');
        }
        if (App.$settings) { App.$settings.classList.remove('hidden'); }
    };

    App.showSettings = function (keepDraft) {
        if (!keepDraft && App.uiState !== 'feature') { hubFocus = 0; }
        var draftView = keepDraft ? App.settingsView : 'hub';
        var draftFocus = App.settingsFocus;
        if (App.uiState === 'browse' && typeof App.captureAuxReturnMenu === 'function') {
            App.captureAuxReturnMenu();
        }
        App.settingsReturnState = (App.uiState === 'browse' || App.uiState === 'search') ? 'browse' : 'watch';
        App.uiState = 'settings';
        App.blurSettingsInputs();
        App.fillSettingsSourceFields(!!keepDraft);
        App.enterSettingsShell();
        App.openSettingsDestination(draftView);
        if (keepDraft && App.settingsFocusables.length) {
            App.setSettingsFocus(draftFocus);
        }
    };

    App.dismissSettingsShell = function () {
        cancelSourceTest();
        App.blurSettingsInputs();
        if (App.$settings) { App.$settings.classList.add('hidden'); }
        if (App.$list) { App.$list.classList.remove('is-shell-settings'); }
        document.body.classList.remove('is-shell-settings');
        for (var i = 0; i < App.settingsFocusables.length; i++) {
            App.settingsFocusables[i].classList.remove('focused');
        }
    };

    App.hideSettings = function (restore) {
        if (restore !== false && (!App.hasCatalogContent || !App.hasCatalogContent()) &&
            (!App.playingItem || !App.playingItem())) {
            App.blurSettingsInputs();
            App.showExit();
            return;
        }
        App.dismissSettingsShell();
        if (App.settingsReturnState === 'browse' || !App.playingItem()) {
            App.uiState = 'browse';
            App.setExclusiveOverlays({ list: true, dim: true });
            if (restore !== false && typeof App.restoreAuxReturnMenu === 'function' &&
                App.restoreAuxReturnMenu(true)) {
                return;
            }
            App.auxReturnMenu = null;
            if (restore !== false && typeof App.renderList === 'function') { App.renderList(); }
            return;
        }
        App.auxReturnMenu = null;
        App.uiState = 'watch';
        App.setExclusiveOverlays({});
        if (App.isSeekablePlaying()) { App.showVodControls(Player.isPaused()); }
        else if (App.playingItem()) { App.showInfo(); }
    };

    App.setSettingsFocus = function (i) {
        App.blurSettingsInputs();
        App.settingsFocus = Math.max(0, Math.min(App.settingsFocusables.length - 1, i));
        App.updateSettingsFocusClasses();
    };

    App.refreshCatalogFromSettings = function () {
        if (App.settingsRefreshBusy || testingSource || App.catalogRequestActive) { return; }
        if (!App.catalogSourceFingerprint || !App.catalogSourceFingerprint()) {
            App.toast(I18n.t('Enregistrez d’abord un compte IPTV ou une playlist M3U'));
            return;
        }
        App.settingsRefreshBusy = true;
        if (App.$settingRefresh) {
            App.$settingRefresh.setAttribute('aria-disabled', 'true');
            App.$settingRefresh.setAttribute('aria-busy', 'true');
            App.$settingRefresh.textContent = I18n.t('Actualisation…');
        }
        App.blurSettingsInputs();
        App.updateSettingsFocusClasses();
        App.refreshCatalogFromServer({
            soft: !!App.catalogAvailable || (App.hasCatalogContent && App.hasCatalogContent()),
            fromHome: false,
            onSettled: function () {
                App.settingsRefreshBusy = false;
                if (App.$settingRefresh) {
                    App.$settingRefresh.setAttribute('aria-disabled', 'false');
                    App.$settingRefresh.setAttribute('aria-busy', 'false');
                    App.$settingRefresh.textContent = I18n.t('Actualiser la source enregistrée');
                }
            }
        });
    };

    /*
     * Persist Xtream / M3U source fields.
     * cfg.kind: 'xtream' | 'm3u' | omitted (Settings mixed form).
     * Wizard paths clear the unused source so Xtream priority cannot shadow M3U.
     * cfg.dryRun validates without writing.
     */
    function readSource(cfg, onInvalid) {
        cfg = cfg || {};
        var kind = cfg.kind || '';
        var server = Xtream.normalizeBase(String(cfg.server || '').trim());
        var user = String(cfg.user || '').trim();
        var pass = String(cfg.pass || '').trim();
        var m3u = String(cfg.m3u || '').trim();
        var epg = String(cfg.epg || '').trim();

        if (kind === 'xtream') {
            m3u = '';
        } else if (kind === 'm3u') {
            server = '';
            user = '';
            pass = '';
        }

        if (!server && !user && m3u) {
            /* A playlist supplies a complete account, never pieces of another one. */
            pass = '';
            var parsed = Xtream.parseM3uCredentials(m3u);
            if (parsed) {
                server = parsed.base;
                user = parsed.username;
                pass = parsed.password;
                if (kind === 'm3u') {
                    /* get.php credentials are an Xtream account, not a plain playlist. */
                    m3u = '';
                    epg = String(cfg.epg || '').trim();
                }
            }
        } else if (server && user && !pass &&
            server === Xtream.normalizeBase(Storage.get(Storage.KEYS.xtreamServer)) &&
            user === Storage.get(Storage.KEYS.xtreamUser)) {
            /* Empty password means keep the saved password only for this account. */
            pass = Storage.get(Storage.KEYS.xtreamPass);
        }

        if ((server || user) && (!server || !user || !pass)) {
            if (onInvalid) { onInvalid(!server ? App.$settingXtreamServer : !user ? App.$settingXtreamUser : App.$settingXtreamPass); }
            App.toast(I18n.t('Renseignez le serveur, le compte et son mot de passe'));
            return false;
        }
        if (!server && !m3u) {
            if (onInvalid) { onInvalid(kind === 'm3u' ? App.$settingUrl : App.$settingXtreamServer); }
            App.toast(I18n.t('Renseignez un compte Xtream ou une URL M3U'));
            return false;
        }
        var urls = [server, m3u, epg];
        for (var i = 0; i < urls.length; i++) {
            if (urls[i] && !/^https?:\/\/[^\s/?#]+(?:[^\s]*)$/i.test(urls[i])) {
                if (onInvalid) { onInvalid([kind === 'm3u' ? App.$settingUrl : App.$settingXtreamServer, App.$settingUrl, App.$settingEpg][i]); }
                App.toast(I18n.t('Utilisez une URL complète commençant par http:// ou https://'));
                return false;
            }
        }
        if (server && /[?#]/.test(server)) {
            if (onInvalid) { onInvalid(kind === 'm3u' ? App.$settingUrl : App.$settingXtreamServer); }
            App.toast(I18n.t('Le serveur Xtream doit être une URL sans paramètres ni fragment'));
            return false;
        }

        return { server: server, user: user, pass: pass, m3u: m3u, epg: epg };
    }

    function storeSource(source) {
        if (App.clearArtworkCache) { App.clearArtworkCache(); }
        Storage.set(Storage.KEYS.xtreamServer, source.server);
        Storage.set(Storage.KEYS.xtreamUser, source.user);
        Storage.set(Storage.KEYS.xtreamPass, source.pass);
        Storage.set(Storage.KEYS.playlistUrl, source.m3u);
        Storage.set(Storage.KEYS.epgUrl, source.epg);
        Storage.flush();
    }

    App.persistSourceConfig = function (cfg) {
        var source = readSource(cfg);
        if (!source) { return false; }
        if (!cfg.dryRun) { storeSource(source); }
        return true;
    };

    function focusSourceField(field) {
        var index = App.settingsFocusables && App.settingsFocusables.indexOf(field);
        if (index >= 0) { App.setSettingsFocus(index); }
    }

    App.saveSettings = function () {
        if (testingSource) { return; }
        var source = readSource({
            kind: App.settingsSourceKind,
            server: App.$settingXtreamServer.value,
            user: App.$settingXtreamUser.value,
            pass: App.$settingXtreamPass.value,
            m3u: App.$settingUrl.value,
            epg: App.$settingEpg.value
        }, focusSourceField);
        if (!source) { return; }
        testingSource = true;
        if (App.$settingSave) { App.$settingSave.textContent = I18n.t('Actualisation…'); }
        App.refreshCatalogFromServer({
            source: source,
            onSettled: function () {
                testingSource = false;
                if (App.$settingSave) { App.$settingSave.textContent = I18n.t('Enregistrer et recharger'); }
            },
            onFailure: function () {
                focusSourceField(App.settingsSourceKind === 'm3u' ? App.$settingUrl : App.$settingXtreamServer);
                App.toast(I18n.t('Connexion impossible. Vérifiez la source puis réessayez.'));
            },
            onLoaded: function (catalog) {
                storeSource(source);
                App.hideSettings(false);
                App.onCatalogRefreshDone(App.catalogSourceFingerprint(), catalog, {});
            }
        });
    };

    if (App.$settingSave && App.$settingSave.addEventListener) {
        App.$settingSave.addEventListener('click', App.saveSettings);
    }
    if (App.$settingRefresh && App.$settingRefresh.addEventListener) {
        App.$settingRefresh.addEventListener('click', App.refreshCatalogFromSettings);
    }
    if (App.$settingsProfileName && App.$settingsProfileName.addEventListener) {
        App.$settingsProfileName.addEventListener('blur', saveProfileName);
    }
    if (App.$settingsProfileCreate && App.$settingsProfileCreate.addEventListener) {
        App.$settingsProfileCreate.addEventListener('click', function () {
            if (typeof App.showAddProfileWizard === 'function') {
                App.blurSettingsInputs();
                App.showAddProfileWizard();
            }
        });
    }
    if (App.$settingCancel && App.$settingCancel.addEventListener) {
        App.$settingCancel.addEventListener('click', function () { App.settingsGoBack(); });
    }
    /* Interface language: cycle saves the choice and refreshes labels without a full reload. */
    App.showLanguageSetting = function () {
        if (App.$settingLang) {
            App.$settingLang.textContent = I18n.t('Langue : {name}', { name: I18n.languageName(I18n.lang()) });
        }
    };
    App.applyLanguage = function () {
        if (App.fullCatalog && App.applyCatalogSoft) { App.applyCatalogSoft(App.fullCatalog); }
        if (typeof I18n !== 'undefined' && I18n.applyDom && typeof document !== 'undefined') {
            I18n.applyDom(document);
        }
        if (typeof App.buildHomeRail === 'function') { App.buildHomeRail(); }
        if (typeof App.buildTypeRows === 'function') { App.buildTypeRows(); }
        if (typeof App.buildViewerPresets === 'function') { App.buildViewerPresets(); }
        App.showLanguageSetting();
        if (App.$settingRefresh && !App.settingsRefreshBusy) {
            App.$settingRefresh.textContent = I18n.t('Actualiser la source enregistrée');
        }
        if (App.$settingXtreamPass) {
            var hasSaved = App.$settingXtreamPass.getAttribute('data-has-saved') === '1';
            App.$settingXtreamPass.placeholder = hasSaved
                ? I18n.t('•••• (enregistré)')
                : I18n.t('Votre mot de passe');
        }
        if (typeof App.updateAspectActionLabels === 'function') { App.updateAspectActionLabels(); }
        if (typeof App.updateInfoFocusUi === 'function') { App.updateInfoFocusUi(); }
        if (typeof App.renderRail === 'function') {
            try { App.renderRail(); } catch (eRail) { /* keep rail */ }
        }
        if (App.uiState === 'epg' && typeof App.renderEpgPanel === 'function') {
            try { App.renderEpgPanel(); } catch (eEpg) { /* keep current panel */ }
        }
        if (App.uiState === 'tracks' && typeof App.renderTracksPanel === 'function') {
            try { App.renderTracksPanel(); } catch (eTracks) { /* keep current menu */ }
        }
        if (App.uiState === 'search' && typeof App.renderSearchShell === 'function') {
            try { App.renderSearchShell(); } catch (eSearch) { /* keep search */ }
        } else if (App.uiState === 'browse') {
            if (App.isHomeDash && App.isHomeDash() && typeof App.renderHomeDash === 'function') {
                try { App.renderHomeDash(); } catch (eHome) { /* keep home */ }
            } else if (typeof App.refreshBrowseLabels === 'function') {
                try { App.refreshBrowseLabels(); } catch (eBrowse) { /* keep browse */ }
            } else if (App.listLevel === 'types' && typeof App.openTypes === 'function') {
                try { App.openTypes(); } catch (eTypes) { /* keep types */ }
            }
        }
        if (App.uiState === 'settings' && typeof App.openSettingsDestination === 'function') {
            try {
                App.openSettingsDestination(App.settingsView);
            } catch (eSettings) {
                if (typeof App.updateSettingsFocusClasses === 'function') {
                    App.updateSettingsFocusClasses();
                }
            }
        }
        if (App.uiState === 'wizard' && typeof App.renderWizardStep === 'function') {
            try { App.renderWizardStep(); } catch (eWizard) { /* keep wizard */ }
        }
    };
    App.cycleLanguage = function () {
        if (!I18n.setLang(I18n.next(I18n.lang()))) { return; }
        Storage.flush();
        App.applyLanguage();
        if (App.uiState === 'settings' && App.$settingLang) {
            for (var i = 0; i < App.settingsFocusables.length; i++) {
                if (App.settingsFocusables[i] === App.$settingLang) {
                    App.setSettingsFocus(i);
                    break;
                }
            }
        }
    };
    if (App.$settingLang && App.$settingLang.addEventListener) {
        App.$settingLang.addEventListener('click', App.cycleLanguage);
    }
    App.showLanguageSetting();

    if (App.$settingsDisplay) {
        App.$settingsDisplay.addEventListener('click', function (event) {
            var margin = event.target.getAttribute('data-display-margin');
            var size = event.target.getAttribute('data-cover-size');
            var textSize = event.target.getAttribute('data-text-size');
            if (margin !== null) { Storage.set(Storage.KEYS.displayMargin, margin); }
            else if (size !== null) { Storage.set(Storage.KEYS.coverSize, size); }
            else if (textSize !== null) { Storage.set(Storage.KEYS.textSize, textSize); }
            else { return; }
            Storage.flush();
            App.applyDisplaySettings();
        });
    }
    if (App.$settingPrivacy && App.$settingPrivacy.addEventListener) {
        App.$settingPrivacy.addEventListener('click', function () { App.showDataPrivacy(); });
    }
    if (App.$settings && App.$settings.addEventListener) {
        App.$settings.addEventListener('focusin', function (event) {
            if (App.uiState !== 'settings') { return; }
            var index = App.settingsFocusables.indexOf(event.target);
            if (index < 0) { return; }
            var railFocused = App.isShellRailFocused && App.isShellRailFocused();
            if (index !== App.settingsFocus || railFocused) {
                if (railFocused) { App.homeFocus.zone = 'content'; }
                App.setSettingsFocus(index);
            }
        });
    }
    (function bindSettingsInputClicks() {
        var inputs = [App.$settingXtreamServer, App.$settingXtreamUser,
            App.$settingXtreamPass, App.$settingUrl, App.$settingEpg,
            App.$settingsProfileName];
        for (var i = 0; i < inputs.length; i++) {
            (function (input) {
                if (!input || !input.addEventListener) { return; }
                input.addEventListener('click', function () {
                    App.refreshSettingsFocusables();
                    var index = App.settingsFocusables.indexOf(input);
                    if (index >= 0) { App.setSettingsFocus(index); }
                    App.beginSettingsEdit();
                });
            })(inputs[i]);
        }
    })();
})(App);
