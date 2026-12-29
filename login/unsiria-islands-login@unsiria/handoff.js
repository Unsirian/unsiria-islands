// From the login screen to the desktop, and back, through black (blackout.js, the desktop's). The
// desktop's side is in Unsiria Islands (sessionFade.js).

import GLib from 'gi://GLib';

import {LoginDialog} from 'resource:///org/gnome/shell/gdm/loginDialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Blackout} from './blackout.js';

// The accounts are still not there after this long: whatever is there is shown.
const LATEST_MS = 2000;

export class Handoff {
    enable() {
        this._blackout = new Blackout();
        const handoff = this;
        const {open, _startSession, _loginScreenSessionActivated} = LoginDialog.prototype;
        this._originals = {open, _startSession, _loginScreenSessionActivated};
        LoginDialog.prototype.open = function (...args) {
            const opened = open.apply(this, args);
            handoff._awaitForm(this);
            return opened;
        };
        LoginDialog.prototype._startSession = function (...args) {
            handoff._blackout.cover();
            _startSession.apply(this, args);
        };
        // Back on this screen: the session did not start, or another account logs in.
        LoginDialog.prototype._loginScreenSessionActivated = function (...args) {
            handoff._blackout.reveal();
            _loginScreenSessionActivated.apply(this, args);
        };

        if (Main.layoutManager._startingUp)
            this._start();
    }

    disable() {
        Object.assign(LoginDialog.prototype, this._originals);
        delete Main.layoutManager._startupAnimationGreeter;
        this._forgetForm();
        this._blackout.destroy();
    }

    // GNOME slides the panel in, and only then lists the accounts: no slide behind the black.
    _start() {
        this._waiting = true;
        this._blackout.cover(false);
        const {layoutManager} = Main;
        const {panelBox} = layoutManager;
        layoutManager._startupAnimationGreeter = async () => {
            panelBox.translation_y = 0;
        };
        panelBox.remove_all_transitions();
        panelBox.translation_y = 0;
        // GNOME has sometimes opened the form just before extensions load.
        if (Main.screenShield._dialog)
            this._awaitForm(Main.screenShield._dialog);
    }

    // The form is complete once the accounts are listed, or the name asked.
    _awaitForm(dialog) {
        if (!this._waiting)
            return;
        const {_userSelectionBox: selection, _userList: list, _authPrompt: prompt} = dialog;
        dialog.remove_all_transitions();
        dialog.opacity = 255;
        const check = () => {
            if (prompt.visible || (selection.visible && list.numItems() > 0))
                this._showForm();
        };
        prompt.connectObject('notify::visible', check, this);
        selection.connectObject('notify::visible', check, this);
        list.connectObject('item-added', check, this);
        this._latestId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, LATEST_MS, () => {
            this._latestId = 0;
            this._showForm();
        });
        check();
    }

    _showForm() {
        this._waiting = false;
        console.log('Unsiria Islands: login screen shown');
        this._forgetForm();
        this._blackout.reveal();
    }

    _forgetForm() {
        const {_userSelectionBox, _userList, _authPrompt} = Main.screenShield._dialog ?? {};
        for (const actor of [_userSelectionBox, _userList, _authPrompt])
            actor?.disconnectObject(this);
        if (this._latestId)
            GLib.source_remove(this._latestId);
        this._latestId = 0;
    }
}
