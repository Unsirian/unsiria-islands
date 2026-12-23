// From the login screen to the desktop, and back. Once the password is accepted, the blurred
// wallpaper turns sharp while the form fades: the desktop, which starts on that same sharp image
// (sessionFade.js of Unsiria Islands), then only has its island, dock and windows to bring in.
// After a logout, the form comes back faster than GNOME's full second.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {LoginDialog} from 'resource:///org/gnome/shell/gdm/loginDialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// Kept up to date by Unsiria Islands.
const SHARP = '/var/lib/unsiria-login/wallpaper.jpg';
const BLURRED = '/var/lib/unsiria-login/background.jpg';

const SHARPEN_MS = 250;   // as long as GNOME takes to fade the form
const FORM_MS = 400;

export class Handoff {
    enable() {
        const handoff = this;
        const {open, _startSession, _loginScreenSessionActivated} = LoginDialog.prototype;
        this._originals = {open, _startSession, _loginScreenSessionActivated};
        LoginDialog.prototype.open = function (...args) {
            const opened = open.apply(this, args);
            handoff._showForm(this);
            return opened;
        };
        LoginDialog.prototype._startSession = function (...args) {
            handoff._sharpen(255);
            _startSession.apply(this, args);
        };
        // Back on this screen: the session did not start, or another account logs in.
        LoginDialog.prototype._loginScreenSessionActivated = function (...args) {
            handoff._sharpen(1);
            _loginScreenSessionActivated.apply(this, args);
        };

        // GNOME has often opened the form just before extensions load.
        const dialog = Main.screenShield._dialog;
        if (dialog && dialog.opacity < 255)
            this._showForm(dialog);

        // GNOME starts on a plain gray, for a moment: the blurred image right away instead.
        if (Main.layoutManager._startingUp) {
            this._backdrop = this._image(BLURRED, global.stage);
            if (this._backdrop) {
                global.stage.insert_child_below(this._backdrop, Main.layoutManager.uiGroup);
                Main.layoutManager.connectObject('startup-complete', () => this._removeBackdrop(), this);
            }
        }

        const group = Main.screenShield._lockDialogGroup;
        this._wallpaper = this._image(SHARP, group);
        if (this._wallpaper) {
            this._wallpaper.opacity = 1;   // not 0: loaded now, not when it has to appear
            group.insert_child_at_index(this._wallpaper, 0);
        }
    }

    disable() {
        Object.assign(LoginDialog.prototype, this._originals);
        this._wallpaper?.destroy();
        this._wallpaper = null;
        this._removeBackdrop();
    }

    // The image at `path`, over the whole of `area`; null without the image.
    _image(path, area) {
        if (!GLib.file_test(path, GLib.FileTest.EXISTS))
            return null;
        const image = new St.Widget({
            style: `background-image: url("file://${path}"); background-size: cover;`,
        });
        image.add_constraint(new Clutter.BindConstraint({
            source: area,
            coordinate: Clutter.BindCoordinate.SIZE,
        }));
        return image;
    }

    _removeBackdrop() {
        Main.layoutManager.disconnectObject(this);
        this._backdrop?.destroy();
        this._backdrop = null;
    }

    _showForm(dialog) {
        dialog.ease({
            opacity: 255,
            duration: FORM_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    _sharpen(opacity) {
        this._wallpaper?.ease({
            opacity,
            duration: SHARPEN_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }
}
