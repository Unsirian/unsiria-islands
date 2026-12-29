// Login and logout: the desktop comes out of black, and goes back to it (lib/blackout.js).

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {State} from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {Blackout} from './lib/blackout.js';

// Black for this long: something holds the logout, or the startup. The desktop comes back, whatever
// happens.
const RETURN_MS = 5000;

export class SessionFade {
    enable() {
        this._blackout = new Blackout();
        // The dialog confirms once closed, or by itself at the end of its countdown.
        const dialog = Main.endSessionDialog;
        const {_confirm: confirm} = Object.getPrototypeOf(dialog);
        dialog._confirm = async signal => {
            if (signal === 'ConfirmedLogout') {
                const wasOpen = dialog.state === State.OPENED;
                await this._leave();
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
        this._blackout.destroy();
    }

    // The session ends: the black stays, whatever is disabled next.
    keepBlack() {
        this._blackout.keep();
    }

    // Session startup: black, as the login screen left it, until reveal().
    coverStartup() {
        this._planReturn();
        this._blackout.cover(false);
    }

    reveal() {
        this._clearReturn();
        this._blackout.reveal();
    }

    // Resolves when the logout can start: GNOME stops a few hundredths of a second after, too soon
    // for a fade.
    async _leave() {
        // With the message of the login screen (handoff.js), tells in the journal how long it took.
        console.log('Unsiria Islands: logout confirmed');
        this._planReturn();
        await this._blackout.cover();
    }

    _planReturn() {
        this._clearReturn();
        this._returnId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, RETURN_MS, () => {
            this._returnId = 0;
            this.reveal();
        });
    }

    _clearReturn() {
        if (this._returnId)
            GLib.source_remove(this._returnId);
        this._returnId = 0;
    }
}
