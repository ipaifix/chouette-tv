/* First-launch setup wizard: language → source kind → fields → profile. */
var App = App || {};
(function (App) {
    'use strict';

    var lastAvatarFocus = 0;
    App.wizardEditing = false;
    App.wizardFocusables = [];
    App.wizardFocus = 0;
    App.wizardMode = 'setup';
    App.wizardStep = 'lang';
    App.wizardKind = '';
    App.wizardDraft = {
        server: '',
        user: '',
        pass: '',
        m3u: '',
        epg: '',
        profileName: '',
        avatar: 'neutral'
    };

    App.suggestedViewerName = function () {
        return I18n.t('Athéna');
    };

    App.isWizardInput = function (el) {
        return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
    };

    App.blurWizardInputs = function () {
        App.wizardEditing = false;
        for (var i = 0; i < App.wizardFocusables.length; i++) {
            var el = App.wizardFocusables[i];
            if (App.isWizardInput(el)) {
                el.readOnly = true;
                try { el.blur(); } catch (e) {}
            }
        }
    };

    App.beginWizardEdit = function () {
        var el = App.wizardFocusables[App.wizardFocus];
        if (!App.isWizardInput(el)) { return; }
        App.wizardEditing = true;
        el.readOnly = false;
        el.focus();
        try { el.select(); } catch (e) {}
    };

    App.updateWizardFocusClasses = function () {
        for (var i = 0; i < App.wizardFocusables.length; i++) {
            var el = App.wizardFocusables[i];
            if (i === App.wizardFocus) { el.classList.add('focused'); }
            else { el.classList.remove('focused'); }
        }
        var focused = App.wizardFocusables[App.wizardFocus];
        if (focused && focused.scrollIntoView) {
            try { focused.scrollIntoView({ block: 'nearest' }); } catch (e) {
                focused.scrollIntoView(false);
            }
        }
    };

    App.setWizardFocus = function (i) {
        App.blurWizardInputs();
        if (!App.wizardFocusables.length) {
            App.wizardFocus = 0;
            return;
        }
        App.wizardFocus = Math.max(0, Math.min(App.wizardFocusables.length - 1, i));
        App.updateWizardFocusClasses();
    };

    function node(tag, text, cls, parent) {
        var el = document.createElement(tag);
        if (text != null) { el.textContent = text; }
        if (cls) { el.className = cls; }
        if (parent) { parent.appendChild(el); }
        return el;
    }

    function bindClick(el, action) {
        if (!el || !el.addEventListener) { return el; }
        el.addEventListener('click', action);
        return el;
    }

    function rememberDraftFields() {
        var body = App.$wizardBody;
        if (!body) { return; }
        var server = body.querySelector('#wizard-xtream-server');
        var user = body.querySelector('#wizard-xtream-user');
        var pass = body.querySelector('#wizard-xtream-pass');
        var m3u = body.querySelector('#wizard-m3u');
        var epg = body.querySelector('#wizard-epg');
        var profile = body.querySelector('#wizard-profile-name');
        if (server) { App.wizardDraft.server = server.value; }
        if (user) { App.wizardDraft.user = user.value; }
        if (pass) { App.wizardDraft.pass = pass.value; }
        if (m3u) { App.wizardDraft.m3u = m3u.value; }
        if (epg) { App.wizardDraft.epg = epg.value; }
        if (profile) { App.wizardDraft.profileName = profile.value; }
    }

    function makeInput(id, value, placeholder, type) {
        var input = document.createElement('input');
        input.id = id;
        input.type = type || 'text';
        input.readOnly = true;
        input.autocomplete = 'off';
        input.value = value || '';
        if (placeholder) { input.placeholder = placeholder; }
        input.addEventListener('click', function () {
            var index = App.wizardFocusables.indexOf(input);
            if (index >= 0) { App.setWizardFocus(index); }
            App.beginWizardEdit();
        });
        return input;
    }

    function renderLangStep(body) {
        if (App.$wizardTitle) { App.$wizardTitle.textContent = I18n.t('Bienvenue'); }
        if (App.$wizardHint) {
            App.$wizardHint.textContent = I18n.t('◀▶ naviguer · OK choisir · BACK quitter');
        }
        node('p', I18n.t('Choisissez la langue de l’interface.'), 'wizard-intro', body);
        var langs = ['fr', 'en', 'nl'];
        var row = node('div', null, 'wizard-actions wizard-actions-row', body);
        for (var i = 0; i < langs.length; i++) {
            (function (code) {
                var btn = node('button', I18n.languageName(code), 'feature-button', row);
                btn.type = 'button';
                if (I18n.lang() === code) { btn.classList.add('is-current'); }
                bindClick(btn, function () {
                    App.wizardStep = 'kind';
                    if (I18n.setLang(code)) {
                        Storage.flush();
                        if (typeof App.applyLanguage === 'function') { App.applyLanguage(); }
                        else {
                            I18n.applyDom(document);
                            App.renderWizardStep();
                        }
                    } else {
                        App.renderWizardStep();
                    }
                });
                App.wizardFocusables.push(btn);
            })(langs[i]);
        }
    }

    function renderKindStep(body) {
        if (App.$wizardTitle) { App.$wizardTitle.textContent = I18n.t('Votre source'); }
        if (App.$wizardHint) {
            App.$wizardHint.textContent = I18n.t('▲▼ naviguer · OK choisir · BACK retour');
        }
        node('p', I18n.t('Comment souhaitez-vous connecter vos chaînes ?'), 'wizard-intro', body);
        var row = node('div', null, 'wizard-actions wizard-actions-stack', body);

        var xtreamBtn = node('button', I18n.t('Compte IPTV (Xtream)'), 'feature-button', row);
        xtreamBtn.type = 'button';
        bindClick(xtreamBtn, function () {
            App.wizardKind = 'xtream';
            App.wizardStep = 'fields';
            App.renderWizardStep();
        });
        App.wizardFocusables.push(xtreamBtn);

        var m3uBtn = node('button', I18n.t('Playlist M3U'), 'feature-button', row);
        m3uBtn.type = 'button';
        bindClick(m3uBtn, function () {
            App.wizardKind = 'm3u';
            App.wizardStep = 'fields';
            App.renderWizardStep();
        });
        App.wizardFocusables.push(m3uBtn);

        node('p', I18n.t('Une playlist M3U fournit les chaînes en direct. Films et séries nécessitent un compte Xtream.'),
            'wizard-note', body);
    }

    function renderFieldsStep(body) {
        var kind = App.wizardKind === 'm3u' ? 'm3u' : 'xtream';
        if (App.$wizardTitle) {
            App.$wizardTitle.textContent = kind === 'm3u'
                ? I18n.t('Playlist M3U')
                : I18n.t('Compte IPTV (Xtream)');
        }
        if (App.$wizardHint) {
            App.$wizardHint.textContent = I18n.t('▲▼ naviguer · OK éditer · BACK retour');
        }

        if (kind === 'xtream') {
            node('label', I18n.t('Adresse du serveur'), null, body)
                .setAttribute('for', 'wizard-xtream-server');
            var server = makeInput('wizard-xtream-server', App.wizardDraft.server,
                'https://example.com:8080');
            body.appendChild(server);
            App.wizardFocusables.push(server);

            var creds = node('div', null, 'settings-row', body);
            var colUser = node('div', null, 'settings-col', creds);
            node('label', I18n.t('Identifiant'), null, colUser)
                .setAttribute('for', 'wizard-xtream-user');
            var user = makeInput('wizard-xtream-user', App.wizardDraft.user,
                I18n.t('Votre identifiant'));
            colUser.appendChild(user);
            App.wizardFocusables.push(user);

            var colPass = node('div', null, 'settings-col', creds);
            node('label', I18n.t('Mot de passe'), null, colPass)
                .setAttribute('for', 'wizard-xtream-pass');
            var pass = makeInput('wizard-xtream-pass', App.wizardDraft.pass,
                I18n.t('Votre mot de passe'), 'password');
            colPass.appendChild(pass);
            App.wizardFocusables.push(pass);
        } else {
            node('label', I18n.t('Adresse de la playlist M3U'), null, body)
                .setAttribute('for', 'wizard-m3u');
            var m3u = makeInput('wizard-m3u', App.wizardDraft.m3u,
                'https://example.invalid/playlist.m3u');
            body.appendChild(m3u);
            App.wizardFocusables.push(m3u);

            node('label', I18n.t('Guide TV (facultatif)'), null, body)
                .setAttribute('for', 'wizard-epg');
            var epg = makeInput('wizard-epg', App.wizardDraft.epg,
                'https://example.invalid/guide.xml');
            body.appendChild(epg);
            App.wizardFocusables.push(epg);
            node('p', I18n.t('Un seul lien playlist suffit. Le guide est optionnel : sans adresse, celui fourni par la playlist est utilisé s’il existe.'),
                'wizard-note', body);
        }

        var actions = node('div', null, 'wizard-actions', body);
        var next = node('button', I18n.t('Continuer'), 'feature-button', actions);
        next.type = 'button';
        bindClick(next, function () {
            rememberDraftFields();
            if (!App.validateWizardFields()) { return; }
            App.wizardStep = 'profile';
            App.renderWizardStep();
        });
        App.wizardFocusables.push(next);
    }

    function renderProfileStep(body) {
        if (App.$wizardTitle) { App.$wizardTitle.textContent = I18n.t('Votre profil'); }
        if (App.$wizardHint) {
            App.$wizardHint.textContent = I18n.t('▲▼ naviguer · OK éditer · BACK retour');
        }
        node('p', I18n.t('Choisissez le nom affiché pour ce profil sur l’appareil.'),
            'wizard-intro', body);
        if (!App.wizardDraft.profileName) {
            App.wizardDraft.profileName = App.suggestedViewerName();
        }
        node('label', I18n.t('Nom du profil'), null, body)
            .setAttribute('for', 'wizard-profile-name');
        var nameInput = makeInput('wizard-profile-name', App.wizardDraft.profileName,
            I18n.t('Athéna'));
        body.appendChild(nameInput);
        App.wizardFocusables.push(nameInput);

        var actions = node('div', null, 'wizard-actions', body);
        var next = node('button', I18n.t('Continuer'), 'feature-button', actions);
        next.type = 'button';
        bindClick(next, function () {
            rememberDraftFields();
            App.wizardStep = 'avatar';
            App.renderWizardStep();
        });
        App.wizardFocusables.push(next);
    }

    function renderAddNameStep(body) {
        if (App.$wizardTitle) { App.$wizardTitle.textContent = I18n.t('Ajouter un profil'); }
        if (App.$wizardHint) {
            App.$wizardHint.textContent = I18n.t('▲▼ naviguer · OK éditer · BACK retour');
        }
        node('p', I18n.t('Choisissez le nom affiché pour ce profil sur l’appareil.'),
            'wizard-intro', body);
        if (!App.wizardDraft.profileName) {
            App.wizardDraft.profileName = '';
        }
        node('label', I18n.t('Nom du profil'), null, body)
            .setAttribute('for', 'wizard-profile-name');
        var nameInput = makeInput('wizard-profile-name', App.wizardDraft.profileName,
            I18n.t('Nom du profil'));
        body.appendChild(nameInput);
        App.wizardFocusables.push(nameInput);

        var actions = node('div', null, 'wizard-actions', body);
        var next = node('button', I18n.t('Continuer'), 'feature-button', actions);
        next.type = 'button';
        bindClick(next, function () {
            rememberDraftFields();
            var name = String(App.wizardDraft.profileName || '').trim();
            if (!name) {
                App.toast(I18n.t('Choisissez un nom pour ce profil'));
                return;
            }
            App.wizardStep = 'avatar';
            App.renderWizardStep();
        });
        App.wizardFocusables.push(next);
    }

    function renderAvatarStep(body) {
        var adding = App.wizardMode === 'add-profile';
        if (App.$wizardTitle) {
            App.$wizardTitle.textContent = adding ? I18n.t('Ajouter un profil') : I18n.t('Votre profil');
        }
        if (App.$wizardHint) {
            App.$wizardHint.textContent = I18n.t('◀▶ avatar · ↓ bouton · ↑ avatars · OK choisir · BACK retour');
        }
        node('p', I18n.t('Choisissez un avatar pour ce profil.'), 'wizard-intro', body);
        if (!App.wizardDraft.avatar) { App.wizardDraft.avatar = 'neutral'; }
        var grid = node('div', null, 'profile-avatar-grid', body);
        var list = App.VIEWER_AVATARS || [];
        var current = App.wizardDraft.avatar;
        for (var i = 0; i < list.length; i++) {
            (function (avatar) {
                var btn = node('button', null, 'profile-avatar-btn', grid);
                btn.type = 'button';
                if (avatar.id === current) { btn.classList.add('is-current'); }
                var label = typeof App.viewerAvatarLabel === 'function'
                    ? App.viewerAvatarLabel(avatar.id) : avatar.id;
                btn.setAttribute('aria-label', label);
                var img = node('img', null, null, btn);
                img.src = typeof App.viewerAvatarSrc === 'function'
                    ? App.viewerAvatarSrc(avatar.id) : '';
                img.alt = '';
                img.width = 96;
                img.height = 96;
                bindClick(btn, function () {
                    App.wizardDraft.avatar = avatar.id;
                    App.renderWizardStep();
                });
                App.wizardFocusables.push(btn);
            })(list[i]);
        }
        var actions = node('div', null, 'wizard-actions', body);
        var finish = node('button',
            adding ? I18n.t('Ajouter') : I18n.t('Terminer'),
            'feature-button', actions);
        finish.type = 'button';
        bindClick(finish, function () {
            if (adding) { App.finishAddProfileWizard(); }
            else {
                rememberDraftFields();
                App.finishSetupWizard();
            }
        });
        App.wizardFocusables.push(finish);
    }

    App.validateWizardFields = function () {
        var kind = App.wizardKind === 'm3u' ? 'm3u' : 'xtream';
        var draft = App.wizardDraft;
        if (kind === 'xtream') {
            if (!draft.server || !draft.user || !draft.pass) {
                App.toast(I18n.t('Renseignez le serveur, le compte et son mot de passe'));
                return false;
            }
        } else if (!draft.m3u) {
            App.toast(I18n.t('Renseignez un compte Xtream ou une URL M3U'));
            return false;
        }
        return !!App.persistSourceConfig({
            kind: kind,
            server: draft.server,
            user: draft.user,
            pass: draft.pass,
            m3u: draft.m3u,
            epg: draft.epg,
            dryRun: true
        });
    };

    App.writeWizardProfile = function (name, avatar) {
        name = String(name || '').trim().slice(0, 24) || I18n.t('Athéna');
        var data = {
            active: 'default',
            list: [{
                id: 'default',
                name: name,
                avatar: avatar || 'neutral',
                audio: Storage.get(Storage.KEYS.prefAudioLang) || 'ui',
                subtitles: Storage.get(Storage.KEYS.prefSubLang) || 'off',
                autoplay: false
            }]
        };
        Storage.set(Storage.KEYS.viewers, JSON.stringify(data));
        if (typeof App.loadViewers === 'function') {
            /* Bust the in-memory profile cache so Accueil sees Athéna immediately. */
            try { App.loadViewers(); } catch (e) {}
        }
        return name;
    };

    App.finishSetupWizard = function () {
        var kind = App.wizardKind === 'm3u' ? 'm3u' : 'xtream';
        var draft = App.wizardDraft;
        if (!App.validateWizardFields()) { return; }
        var name = App.writeWizardProfile(draft.profileName, draft.avatar);
        if (!App.persistSourceConfig({
            kind: kind,
            server: draft.server,
            user: draft.user,
            pass: draft.pass,
            m3u: draft.m3u,
            epg: draft.epg
        })) { return; }
        App.hideSetupWizard(false);
        App.toast(I18n.t('Profil « {name} » prêt — chargement du catalogue…', { name: name }));
        App.loadPlaylist();
    };

    App.finishAddProfileWizard = function () {
        rememberDraftFields();
        var name = String(App.wizardDraft.profileName || '').trim().slice(0, 24);
        if (!name) {
            App.toast(I18n.t('Choisissez un nom pour ce profil'));
            App.wizardStep = 'add-name';
            App.renderWizardStep();
            return;
        }
        var id = typeof App.addViewer === 'function'
            ? App.addViewer(name, App.wizardDraft.avatar || 'neutral') : null;
        if (!id) { return; }
        App.hideSetupWizard(false);
        App.sessionProfilePicked = true;
        App.switchViewer(id);
    };

    App.renderWizardStep = function () {
        if (!App.$wizardBody) { return; }
        App.blurWizardInputs();
        App.$wizardBody.innerHTML = '';
        App.wizardFocusables = [];
        App.wizardFocus = 0;
        var step = App.wizardStep || 'lang';
        if (step === 'add-name') { renderAddNameStep(App.$wizardBody); }
        else if (step === 'avatar') { renderAvatarStep(App.$wizardBody); }
        else if (step === 'kind') { renderKindStep(App.$wizardBody); }
        else if (step === 'fields') { renderFieldsStep(App.$wizardBody); }
        else if (step === 'profile') { renderProfileStep(App.$wizardBody); }
        else { renderLangStep(App.$wizardBody); }
        if (typeof I18n !== 'undefined' && I18n.applyDom) { I18n.applyDom(App.$wizardBody); }
        var focusAt = 0;
        if (step === 'avatar' && App.VIEWER_AVATARS) {
            for (var a = 0; a < App.VIEWER_AVATARS.length; a++) {
                if (App.VIEWER_AVATARS[a].id === (App.wizardDraft.avatar || 'neutral')) {
                    focusAt = a;
                    break;
                }
            }
        }
        App.setWizardFocus(focusAt);
    };

    App.showSetupWizard = function (keepDraft) {
        App.uiState = 'wizard';
        App.wizardMode = 'setup';
        if (!keepDraft) {
            App.wizardStep = 'lang';
            App.wizardKind = '';
            App.wizardDraft = {
                server: '',
                user: '',
                pass: '',
                m3u: '',
                epg: '',
                profileName: '',
                avatar: 'neutral'
            };
        }
        App.setExclusiveOverlays({ wizard: true, dim: true });
        if (App.$setupWizard) { App.$setupWizard.classList.remove('hidden'); }
        App.renderWizardStep();
    };

    App.showAddProfileWizard = function () {
        App.wizardMode = 'add-profile';
        App.wizardStep = 'add-name';
        App.wizardDraft = {
            server: '',
            user: '',
            pass: '',
            m3u: '',
            epg: '',
            profileName: '',
            avatar: 'neutral'
        };
        App.uiState = 'wizard';
        App.setExclusiveOverlays({ wizard: true, dim: true });
        if (App.$setupWizard) { App.$setupWizard.classList.remove('hidden'); }
        App.renderWizardStep();
    };

    App.hideSetupWizard = function (restore) {
        if (restore !== false && restore !== 'settings' &&
            (!App.hasCatalogContent || !App.hasCatalogContent()) &&
            (!App.playingItem || !App.playingItem())) {
            App.blurWizardInputs();
            App.showExit();
            return;
        }
        App.blurWizardInputs();
        if (App.$setupWizard) { App.$setupWizard.classList.add('hidden'); }
        App.wizardFocusables = [];
        if (App.$wizardBody) { App.$wizardBody.innerHTML = ''; }
        App.wizardMode = 'setup';
        if (restore === 'settings') {
            App.uiState = 'settings';
            App.enterSettingsShell();
            App.setSettingsFocus(App.settingsFocusables.indexOf(App.$settingsProfileCreate));
            return;
        }
        if (restore === false) {
            App.uiState = 'browse';
            App.setExclusiveOverlays({ list: true, dim: true });
        }
    };

    App.wizardGoBack = function () {
        rememberDraftFields();
        if (App.wizardEditing) {
            App.blurWizardInputs();
            App.updateWizardFocusClasses();
            return;
        }
        if (App.wizardMode === 'add-profile') {
            if (App.wizardStep === 'avatar') {
                App.wizardStep = 'add-name';
                App.renderWizardStep();
                return;
            }
            App.hideSetupWizard('settings');
            return;
        }
        if (App.wizardStep === 'avatar') {
            App.wizardStep = 'profile';
            App.renderWizardStep();
            return;
        }
        if (App.wizardStep === 'profile') {
            App.wizardStep = 'fields';
            App.renderWizardStep();
            return;
        }
        if (App.wizardStep === 'fields') {
            App.wizardStep = 'kind';
            App.renderWizardStep();
            return;
        }
        if (App.wizardStep === 'kind') {
            App.wizardStep = 'lang';
            App.renderWizardStep();
            return;
        }
        App.hideSetupWizard();
    };

    App.activateWizardFocus = function () {
        var el = App.wizardFocusables[App.wizardFocus];
        if (!el) { return; }
        if (App.isWizardInput(el)) {
            if (App.wizardEditing) {
                App.blurWizardInputs();
                App.updateWizardFocusClasses();
                App.setWizardFocus(App.wizardFocus + 1);
            } else {
                App.beginWizardEdit();
            }
            return;
        }
        if (typeof el.click === 'function') { el.click(); }
    };

    App.onWizardKeys = function (e) {
        if (App.wizardStep === 'avatar') {
            var finish = App.wizardFocusables.length - 1;
            var index = App.wizardFocus;
            switch (e.keyCode) {
                case App.KEY.LEFT:
                    if (index < finish) { App.setWizardFocus(index - 1); }
                    break;
                case App.KEY.RIGHT:
                    if (index < finish - 1) { App.setWizardFocus(index + 1); }
                    break;
                case App.KEY.DOWN:
                    if (index < finish) {
                        lastAvatarFocus = index;
                        App.setWizardFocus(finish);
                    }
                    break;
                case App.KEY.UP:
                    if (index === finish && finish > 0) { App.setWizardFocus(lastAvatarFocus); }
                    break;
                default:
                    break;
            }
            if (e.keyCode === App.KEY.LEFT || e.keyCode === App.KEY.RIGHT ||
                e.keyCode === App.KEY.UP || e.keyCode === App.KEY.DOWN) {
                e.preventDefault();
                return;
            }
        }
        switch (e.keyCode) {
            case App.KEY.UP:
                if (App.wizardStep === 'lang') { e.preventDefault(); break; }
                if (App.wizardEditing) {
                    App.blurWizardInputs();
                    App.updateWizardFocusClasses();
                }
                App.setWizardFocus(App.wizardFocus - 1);
                e.preventDefault();
                break;
            case App.KEY.DOWN:
                if (App.wizardStep === 'lang') { e.preventDefault(); break; }
                if (App.wizardEditing) {
                    App.blurWizardInputs();
                    App.updateWizardFocusClasses();
                }
                App.setWizardFocus(App.wizardFocus + 1);
                e.preventDefault();
                break;
            case App.KEY.LEFT:
                if (App.wizardEditing) { break; }
                if (App.wizardStep === 'lang') {
                    App.setWizardFocus(App.wizardFocus - 1);
                }
                e.preventDefault();
                break;
            case App.KEY.RIGHT:
                if (App.wizardEditing) { break; }
                if (App.wizardStep === 'lang') {
                    App.setWizardFocus(App.wizardFocus + 1);
                }
                e.preventDefault();
                break;
            case App.KEY.ENTER:
                App.activateWizardFocus();
                e.preventDefault();
                break;
            case App.KEY.RETURN:
            case App.KEY.ESC:
                App.wizardGoBack();
                e.preventDefault();
                break;
        }
    };
})(App);
