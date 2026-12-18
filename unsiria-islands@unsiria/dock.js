import St from 'gi://St';

import * as Dash from 'resource:///org/gnome/shell/ui/dash.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {AutoHider} from './autoHider.js';
import {BackdropBlur} from './blur.js';

const ICON_SIZE = 48;
const MARGIN = 4;

// Dock flottant en bas de l'écran : le dash GNOME (favoris + applis ouvertes),
// sans bouton Applications, translucide, qui se cache quand une fenêtre le recouvre.
export class Dock {
    enable() {
        this._dash = new Dash.Dash();

        // Icônes 48 px fixes (le dash choisit sinon sa taille selon la place).
        this._dash.iconSize = ICON_SIZE;
        this._dash._adjustIconSize = () => {};

        // Bouton Applications : invisible et sans largeur. Il reste en place
        // car le fond du dash prend sa hauteur sur lui.
        const showApps = this._dash._showAppsIcon;
        showApps.icon.setIconSize(ICON_SIZE);
        showApps.set({width: 0, opacity: 0, reactive: false});
        this._dash.showAppsButton.reactive = false;

        this._bin = new St.Bin({style_class: 'unsiria-islands-dock', child: this._dash});
        Main.layoutManager.addChrome(this._bin, {affectsStruts: false, trackFullscreen: true});

        this._bin.connectObject('notify::size', () => this._place(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._place(), this);
        this._place();

        // Vue d'ensemble : le dash de GNOME est caché, notre dock prend sa place
        // (même hauteur réservée, pour que les fenêtres ne passent pas dessous).
        const overviewDash = Main.overview.dash;
        overviewDash.hide();
        overviewDash.height = this._bin.height + MARGIN;

        this._blur = new BackdropBlur({target: this._dash._background, top: this._bin, radius: 16});
        this._blur.enable();

        this._autoHider = new AutoHider({actor: this._bin, edge: 'bottom'});
        this._autoHider.enable();
    }

    _place() {
        if (Main.overview.dash.visible === false && this._bin.height > 0)
            Main.overview.dash.height = this._bin.height + MARGIN;
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        const [width, height] = this._bin.get_size();
        this._bin.set_position(
            monitor.x + Math.floor((monitor.width - width) / 2),
            monitor.y + monitor.height - height - MARGIN);
    }

    disable() {
        this._autoHider?.disable();
        this._autoHider = null;
        this._blur?.disable();
        this._blur = null;

        Main.overview.dash.height = -1;
        Main.overview.dash.show();
        Main.layoutManager.disconnectObject(this);

        this._bin?.destroy();
        this._bin = null;
        this._dash = null;
    }
}
