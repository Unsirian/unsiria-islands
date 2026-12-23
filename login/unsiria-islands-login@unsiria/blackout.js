// Fade to black and back, without the pointer. Between the login screen and the desktop, GNOME
// stops then starts: for a second or so nobody can draw, and the screen stays on its last picture.
// On black, with no pointer, nothing looks stuck. Used on both sides (sessionFade.js, and
// handoff.js of the login screen's extension).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

// Leaving is quicker than arriving. As long as GNOME takes to fade the login form.
const COVER_MS = 250;
const REVEAL_MS = 500;
// Without the login screen of the pack: the plain gray of GNOME's own.
const COLOR = GLib.file_test('/var/lib/unsiria-login', GLib.FileTest.EXISTS) ? '#000000' : '#282828';

export class Blackout {
    // Black at once, or faded in. Resolves once nothing else can be seen.
    async cover(fade = true) {
        if (!this._cover) {
            // Over everything else, the island and the dialogs included.
            this._cover = new St.Widget({
                style: `background-color: ${COLOR};`,
                reactive: true,
                opacity: fade ? 0 : 255,
            });
            this._cover.add_constraint(new Clutter.BindConstraint({
                source: global.stage,
                coordinate: Clutter.BindCoordinate.SIZE,
            }));
            global.stage.add_child(this._cover);
        }
        this._hidePointer(true);
        await this._fade(255, fade ? COVER_MS : 0, Clutter.AnimationMode.EASE_IN_OUT_QUAD);
    }

    async reveal() {
        if (!this._cover)
            return;
        // From the start: it can be moved right away.
        this._hidePointer(false);
        if (await this._fade(0, REVEAL_MS, Clutter.AnimationMode.EASE_OUT_QUAD))
            this.destroy();
    }

    // Resolves to false when another fade took over.
    _fade(opacity, duration, mode) {
        return new Promise(resolve => this._cover.ease({opacity, duration, mode, onStopped: resolve}));
    }

    // GNOME counts the requests: only one of ours at a time.
    _hidePointer(hidden) {
        if (hidden === Boolean(this._pointerHidden))
            return;
        this._pointerHidden = hidden;
        const tracker = global.backend.get_cursor_tracker();
        if (hidden)
            tracker.inhibit_cursor_visibility();
        else
            tracker.uninhibit_cursor_visibility();
    }

    destroy() {
        this._hidePointer(false);
        const cover = this._cover;
        this._cover = null;
        cover?.destroy();
    }
}
