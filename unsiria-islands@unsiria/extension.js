import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {RoundAppIcons} from './appIcons.js';
import {Caffeine, keepAwake} from './caffeine.js';
import {Dock} from './dock.js';
import {Glass} from './glass.js';
import {HighContrast} from './highContrast.js';
import {setAppGlass} from './lib/appGlass.js';
import {withMinMax} from './lib/buttons.js';
import {saveLoginButtons} from './lib/loginButtons.js';
import {LoginBackground} from './loginBackground.js';
import {PanelLook} from './panelLook.js';
import {QuickMenu} from './quickMenu.js';
import {RefreshRate} from './refreshRate.js';
import {SessionFade} from './sessionFade.js';
import {Tray} from './tray.js';
import {WindowLook} from './windows.js';

// First enable since the session started (not after a screen lock).
let firstEnable = true;

const BUTTONS_KEY = 'quick-settings-buttons';

export default class UnsiriaIslandsExtension extends Extension {
    enable() {
        this._sessionFade = new SessionFade();
        this._sessionFade.enable();
        this._skipStartupOverview();
        this._addWindowButtons();

        // Before the dock, whose icons are then round from the start.
        this._appIcons = new RoundAppIcons();
        this._appIcons.enable();
        this._panelLook = new PanelLook();
        this._panelLook.enable();
        const chosen = () => this._settings.get_strv(BUTTONS_KEY);
        this._quickMenu = new QuickMenu(chosen, () => this.makeCaffeine());
        this._quickMenu.enable();
        // The login screen, which cannot read the settings of an account, gets the same buttons.
        this._settings.connectObject(`changed::${BUTTONS_KEY}`, () => {
            this._quickMenu?.update();
            saveLoginButtons(chosen());
        }, this);
        saveLoginButtons(chosen());
        this._tray = new Tray();
        this._tray.enable();
        this._dock = new Dock();
        this._dock.enable();
        // Each session starts with opaque apps (session/…/unsiria-glass.conf): they become
        // translucent here. Before the blur, which looks at their theme to know where to go.
        setAppGlass(GLib.get_user_config_dir(), true);
        this._windowLook = new WindowLook();
        this._windowLook.enable();
        this._glass = new Glass();
        this._glass.enable();
        this._loginBackground = new LoginBackground();
        this._loginBackground.enable();
        this._refreshRate = new RefreshRate(this.getSettings());
        this._refreshRate.enable();
        this._highContrast = new HighContrast();
        this._highContrast.enable();
        this._revealForKeyboard();

        // GNOME leaves extensions enabled when the session ends: it destroys its interface, then
        // its script engine, then the windows. Whatever we still had on them by then made GNOME
        // Shell crash while stopping.
        Main.layoutManager.uiGroup.connectObject('destroy', () => {
            this._sessionFade?.keepBlack();
            this._disableParts();
        }, this);
    }

    disable() {
        Main.layoutManager.uiGroup.disconnectObject(this);
        this._highContrast.disable();
        this._highContrast = null;
        delete Main.ctrlAltTabManager.popup;
        this._refreshRate?.disable(true);
        this._refreshRate = null;
        this._disableParts();
        // A screen lock turns extensions off too: the blur is back right after it.
        if (!Main.sessionMode.isLocked)
            setAppGlass(GLib.get_user_config_dir(), false);

        this._restoreWindowButtons();

        Main.layoutManager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        if (this._hadOverview !== undefined)
            Main.sessionMode.hasOverview = this._hadOverview;
        this._hadOverview = undefined;
    }

    // For the lock screen too (login/ in the repository): the button there is this one, on or off.
    makeCaffeine() {
        return new Caffeine(this.dir.get_child('icons'));
    }

    _disableParts() {
        this._settings?.disconnectObject(this);
        this._refreshRate?.disable(false);
        this._refreshRate = null;
        this._loginBackground?.disable();
        this._loginBackground = null;
        this._appIcons?.disable();
        this._appIcons = null;
        this._glass?.disable();
        this._glass = null;
        this._windowLook?.disable();
        this._windowLook = null;
        this._dock?.disable();
        this._dock = null;
        this._tray?.disable();
        this._tray = null;
        this._quickMenu?.disable();
        this._quickMenu = null;
        if (!Main.sessionMode.isLocked)
            keepAwake(false).catch(logError);
        this._panelLook?.disable();
        this._panelLook = null;
        this._sessionFade?.disable();
        this._sessionFade = null;
    }

    // Ctrl+Alt+Tab only lists what is on screen: the hidden island and dock come back first, to
    // be reachable from the keyboard.
    _revealForKeyboard() {
        const manager = Main.ctrlAltTabManager;
        const {popup} = Object.getPrototypeOf(manager);
        manager.popup = (...args) => {
            this._panelLook?.reveal();
            this._dock?.reveal();
            popup.apply(manager, args);
        };
    }

    // At session startup, land on the desktop instead of the overview.
    _skipStartupOverview() {
        const sessionStart = firstEnable;
        firstEnable = false;
        if (!Main.layoutManager._startingUp) {
            // Enabled right after startup: the overview is already open.
            if (sessionStart)
                this._leaveStartupOverview();
            return;
        }
        // Extensions usually load just after GNOME has started to open the overview.
        if (Main.overview.visible) {
            this._cutStartupOverview().catch(logError);
            return;
        }
        this._hadOverview = Main.sessionMode.hasOverview;
        Main.sessionMode.hasOverview = false;
        Main.layoutManager.connectObject('startup-complete', () => {
            Main.sessionMode.hasOverview = this._hadOverview;
            this._hadOverview = undefined;
            Main.layoutManager.disconnectObject(this);
        }, this);
    }

    // Behind the black that the login screen left, the overview is closed at once, without its
    // animation: it is never seen.
    async _cutStartupOverview() {
        this._sessionFade.coverStartup();
        try {
            // GNOME waits for this too: hidden before, the overview would never let startup end.
            const {controls} = Main.overview._overview;
            await controls.layout_manager.ensureAllocation();
            Main.overview.hide();
            controls._stateAdjustment.remove_transition('value');
            controls._stateAdjustment.value = 0;
        } finally {
            this._sessionFade?.reveal();
        }
    }

    // Closes the overview opened at startup. During its opening animation GNOME ignores the
    // request to close: we wait until it is shown.
    _leaveStartupOverview() {
        if (!Main.overview.visible)
            return;
        if (!Main.overview.animationInProgress) {
            Main.overview.hide();
            return;
        }
        Main.overview.connectObject('shown', () => {
            Main.overview.disconnectObject(this);
            Main.overview.hide();
        }, this);
    }

    // Minimize and maximize buttons on windows. The original layout is kept in our settings:
    // it comes back when the extension is disabled, even after a logout (GNOME does not
    // disable extensions when the session ends).
    _addWindowButtons() {
        this._settings = this.getSettings();
        this._wmSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'});
        const current = this._wmSettings.get_string('button-layout');
        const wanted = withMinMax(current);
        if (wanted === current)
            return;
        this._settings.set_string('original-button-layout', current);
        this._wmSettings.set_string('button-layout', wanted);
    }

    // Restores the original, unless the layout was changed by hand in the meantime.
    _restoreWindowButtons() {
        const original = this._settings?.get_string('original-button-layout');
        if (original && this._wmSettings.get_string('button-layout') === withMinMax(original))
            this._wmSettings.set_string('button-layout', original);
        this._settings?.reset('original-button-layout');
        this._settings = null;
        this._wmSettings = null;
    }
}
