// The way between the login screen and the desktop: both meet on the same image, while GNOME
// starts or stops behind it. At login, the wallpaper, which the login screen has just turned
// sharp (handoff.js of its extension); at logout, the blurred one of the login screen.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {State} from 'resource:///org/gnome/shell/ui/modalDialog.js';

// Same images and same frame as on the login screen. Without the login screen of the pack: the
// plain gray of GNOME's own startup.
const SHARP = '/var/lib/unsiria-login/wallpaper.jpg';
const BLURRED = '/var/lib/unsiria-login/background.jpg';
const GRAY = '#282828';

const REVEAL_MS = 400;
const COVER_MS = 250;
// The logout itself starts before the end of the fade: GNOME takes longer than the rest to stop.
const CONFIRM_MS = 150;
// The session is still there after this long: something holds the logout, the desktop comes back.
const RETURN_MS = 5000;

export class SessionFade {
    enable() {
        // The dialog confirms once closed, or by itself at the end of its countdown.
        const dialog = Main.endSessionDialog;
        const {_confirm: confirm} = Object.getPrototypeOf(dialog);
        dialog._confirm = async signal => {
            if (signal === 'ConfirmedLogout') {
                const wasOpen = dialog.state === State.OPENED;
                await this._fadeOut();
                if (wasOpen && dialog.state !== State.OPENED) {   // canceled meanwhile
                    this.reveal();
                    return;
                }
            }
            await confirm.call(dialog, signal);
        };
        // GNOME asks again (an app has unsaved work…): its dialog must be seen.
        dialog.connectObject('notify::state', () => {
            if (dialog.state === State.OPENING)
                this.reveal();
        }, this);
    }

    disable() {
        Main.endSessionDialog.disconnectObject(this);
        delete Main.endSessionDialog._confirm;
        this._clearReturn();
        this._cover?.destroy();
    }

    // Session startup: the whole screen covered with the wallpaper, until reveal().
    coverStartup() {
        this._coverWith(SHARP);
    }

    // Covers the whole screen with the image, above everything.
    _coverWith(path) {
        this._cover?.destroy();
        const image = GLib.file_test(path, GLib.FileTest.EXISTS)
            ? `background-image: url("file://${path}"); background-size: cover;` : '';
        this._cover = new St.Widget({style: `background-color: ${GRAY}; ${image}`});
        this._cover.add_constraint(new Clutter.BindConstraint({
            source: global.stage,
            coordinate: Clutter.BindCoordinate.ALL,
        }));
        const cover = this._cover;
        cover.connect('destroy', () => {
            if (this._cover === cover)
                this._cover = null;
        });
        global.stage.add_child(cover);
    }

    reveal() {
        this._clearReturn();
        const cover = this._cover;
        cover?.ease({
            opacity: 0,
            duration: REVEAL_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => cover.destroy(),
        });
    }

    // Resolves when the logout can start.
    _fadeOut() {
        this._clearReturn();
        this._coverWith(BLURRED);
        this._cover.opacity = 0;
        this._cover.ease({
            opacity: 255,
            duration: COVER_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
        this._returnId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, RETURN_MS, () => {
            this._returnId = 0;
            this.reveal();
        });
        return new Promise(resolve =>
            GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, CONFIRM_MS, resolve));
    }

    _clearReturn() {
        if (this._returnId)
            GLib.source_remove(this._returnId);
        this._returnId = 0;
    }
}
