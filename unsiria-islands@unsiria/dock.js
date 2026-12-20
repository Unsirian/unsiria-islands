import St from 'gi://St';

import * as Dash from 'resource:///org/gnome/shell/ui/dash.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {AutoHider} from './autoHider.js';
import {BackdropBlur} from './blur.js';

const ICON_SIZE = 48;
const MARGIN = 4;
// Height of the dock with 48 px icons (stylesheet.css): given no more, the dash never picks
// the next icon size (64 px).
const HEIGHT = 72;

// Floating dock at the bottom of the screen: the GNOME dash (favorites + running apps),
// without the Show Apps button, translucent, hiding when a window covers it.
export class Dock {
    enable() {
        this._dash = new Dash.Dash();

        // 48 px icons; the dash only picks a smaller size when they do not all fit across the
        // screen (see _place).
        this._dash.iconSize = ICON_SIZE;

        // Show Apps button: invisible, with no width and out of keyboard reach. It stays in
        // place because the dash background takes its height from it.
        const showApps = this._dash._showAppsIcon;
        showApps.icon.setIconSize(ICON_SIZE);
        showApps.set({width: 0, opacity: 0, reactive: false});
        this._dash.showAppsButton.set({reactive: false, can_focus: false});

        this._bin = new St.Bin({style_class: 'unsiria-islands-dock', child: this._dash});
        Main.layoutManager.addChrome(this._bin, {affectsStruts: false, trackFullscreen: true});

        this._bin.connectObject('notify::size', () => this._place(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._place(), this);
        this._place();

        // Overview: GNOME's dash is hidden, our dock takes its place (same reserved height, so
        // that windows do not slip under it).
        const overviewDash = Main.overview.dash;
        overviewDash.hide();
        overviewDash.height = this._bin.height + MARGIN;

        this._blur = new BackdropBlur({target: this._dash._background, top: this._bin, radius: 16});
        this._blur.enable();

        this._autoHider = new AutoHider({actor: this._bin, edge: 'bottom'});
        this._autoHider.enable();
    }

    // The hidden dock comes back at once (see AutoHider.revealNow).
    reveal() {
        this._autoHider?.revealNow();
    }

    _place() {
        if (Main.overview.dash.visible === false && this._bin.height > 0)
            Main.overview.dash.height = this._bin.height + MARGIN;
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
        this._dash.setMaxSize(monitor.width - 2 * MARGIN, HEIGHT * scaleFactor);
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
