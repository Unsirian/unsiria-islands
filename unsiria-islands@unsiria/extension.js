import Gio from 'gi://Gio';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {RoundAppIcons} from './appIcons.js';
import {Dock} from './dock.js';
import {Glass} from './glass.js';
import {withMinMax} from './lib/buttons.js';
import {LoginBackground} from './loginBackground.js';
import {PanelLook} from './panelLook.js';
import {WindowLook} from './windows.js';

// Première activation depuis l'ouverture de session (pas après un verrouillage).
let firstEnable = true;

export default class UnsiriaIslandsExtension extends Extension {
    enable() {
        this._skipStartupOverview();
        this._addWindowButtons();

        this._panelLook = new PanelLook();
        this._panelLook.enable();
        this._dock = new Dock();
        this._dock.enable();
        this._windowLook = new WindowLook();
        this._windowLook.enable();
        this._glass = new Glass();
        this._glass.enable();
        this._appIcons = new RoundAppIcons();
        this._appIcons.enable();
        this._loginBackground = new LoginBackground();
        this._loginBackground.enable();
    }

    disable() {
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
        this._panelLook?.disable();
        this._panelLook = null;

        this._restoreWindowButtons();

        Main.layoutManager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        if (this._hadOverview !== undefined)
            Main.sessionMode.hasOverview = this._hadOverview;
        this._hadOverview = undefined;
    }

    // Au démarrage de la session, arriver sur le bureau plutôt que sur la vue d'ensemble.
    _skipStartupOverview() {
        const sessionStart = firstEnable;
        firstEnable = false;
        if (!Main.layoutManager._startingUp) {
            // Activée juste après le démarrage : la vue d'ensemble est déjà ouverte.
            if (sessionStart)
                this._leaveStartupOverview();
            return;
        }
        this._hadOverview = Main.sessionMode.hasOverview;
        Main.sessionMode.hasOverview = false;
        Main.layoutManager.connectObject('startup-complete', () => {
            Main.sessionMode.hasOverview = this._hadOverview;
            this._hadOverview = undefined;
            Main.layoutManager.disconnectObject(this);
            // L'extension s'active parfois après le lancement de la vue d'ensemble.
            this._leaveStartupOverview();
        }, this);
    }

    // Referme la vue d'ensemble ouverte au démarrage. Pendant son animation
    // d'ouverture, GNOME ignore la fermeture : on attend qu'elle soit affichée.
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

    // Boutons « réduire » et « agrandir » sur les fenêtres. La disposition d'origine est
    // gardée dans nos réglages : elle revient à la désactivation, même après une
    // déconnexion (GNOME ne désactive pas les extensions en quittant la session).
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

    // Remise d'origine, sauf si la disposition a été changée à la main entre-temps.
    _restoreWindowButtons() {
        const original = this._settings?.get_string('original-button-layout');
        if (original && this._wmSettings.get_string('button-layout') === withMinMax(original))
            this._wmSettings.set_string('button-layout', original);
        this._settings?.reset('original-button-layout');
        this._settings = null;
        this._wmSettings = null;
    }
}
