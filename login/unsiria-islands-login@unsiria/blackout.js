// Fade to black and back, without the pointer. Between the login screen and the desktop, GNOME
// stops then starts: for a second or so nobody can draw, and the screen stays on its last picture.
// On black, with no pointer, nothing looks stuck. Used on both sides (sessionFade.js, and
// handoff.js of the login screen's extension).

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';

// Leaving is quicker than arriving. As long as GNOME takes to fade the login form.
const COVER_MS = 250;
const REVEAL_MS = 500;
// No picture on screen after this long: the fade starts anyway.
const PICTURE_MS = 1000;
// GNOME prepares two pictures ahead at most: once the third is drawn, the first is on screen.
const PICTURES = 3;
// Without the login screen of the pack: the plain gray of GNOME's own.
const LEVEL = GLib.file_test('/var/lib/unsiria-login', GLib.FileTest.EXISTS) ? 0 : 0x28;

export class Blackout {
    // Black at once, or faded in. Resolves once nothing else can be seen.
    async cover(fade = true) {
        if (!this._cover) {
            // Over everything else, the island and the dialogs included.
            this._cover = new Clutter.Actor({
                name: 'unsiriaBlackout',
                background_color: new Cogl.Color({red: LEVEL, green: LEVEL, blue: LEVEL, alpha: 255}),
                reactive: true,
                opacity: fade ? 0 : 255,
            });
            this._cover.add_constraint(new Clutter.BindConstraint({
                source: global.stage,
                coordinate: Clutter.BindCoordinate.SIZE,
            }));
            global.stage.add_child(this._cover);
        }
        this._stopWaiting();
        this._hidePointer(true);
        await this._fade(255, fade ? COVER_MS : 0, Clutter.AnimationMode.EASE_IN_OUT_QUAD);
    }

    async reveal() {
        if (!this._cover)
            return;
        // From the start: it can be moved right away.
        this._hidePointer(false);
        await this._firstPicture();
        if (await this._fade(0, REVEAL_MS, Clutter.AnimationMode.EASE_OUT_QUAD))
            this.destroy();
    }

    // Resolves once the screen shows our black. GNOME's first picture sets the screen up, which takes
    // a few tenths of a second: the fade, started before, was over by the time anything was seen.
    // Never resolves when something else happens meanwhile (black again, GNOME stopping).
    _firstPicture() {
        this._stopWaiting();
        return new Promise(resolve => {
            const done = () => {
                this._stopWaiting();
                resolve();
            };
            // Each screen draws its own. (The stage's `presented` signal never gets to extensions.)
            const drawn = new Map();
            this._paintId = global.stage.connect('after-paint', (_stage, view) => {
                drawn.set(view, (drawn.get(view) ?? 0) + 1);
                if (drawn.get(view) >= PICTURES)
                    done();
                else
                    this._cover.queue_redraw();
            });
            this._latestId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, PICTURE_MS, () => {
                this._latestId = 0;
                done();
            });
            this._cover.queue_redraw();
        });
    }

    _stopWaiting() {
        if (this._paintId)
            global.stage.disconnect(this._paintId);
        this._paintId = 0;
        if (this._latestId)
            GLib.source_remove(this._latestId);
        this._latestId = 0;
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

    // GNOME Shell is stopping: it puts the windows and the wallpaper back on the stage, over
    // everything, and draws once more. That picture is the one that stays: black, to the end, even
    // if the fade was not over.
    keep() {
        this._stopWaiting();
        if (!this._cover)
            return;
        this._cover.remove_all_transitions();
        this._cover.opacity = 255;
        global.stage.set_child_above_sibling(this._cover, null);
        this._cover = null;
        this._pointerHidden = false;
    }

    destroy() {
        this._stopWaiting();
        this._hidePointer(false);
        const cover = this._cover;
        this._cover = null;
        cover?.destroy();
    }
}
