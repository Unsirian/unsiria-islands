// From the login screen to the desktop, and back. While GNOME starts or stops, for a second or
// so, nobody can draw: the screen stays on its last picture. So this screen leaves the desktop
// there once the password is accepted (its sharp wallpaper, its dock, the island), and starts on
// the picture that the session left: this very screen, with its accounts. Unsiria Islands
// (sessionFade.js) makes these pictures and does the same on its side.

import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {LoginDialog} from 'resource:///org/gnome/shell/gdm/loginDialog.js';
import {MonitorConstraint} from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const DIR = '/var/lib/unsiria-login';
const SHARP = `${DIR}/wallpaper.jpg`;
const BLURRED = `${DIR}/background.jpg`;
const DOCK = `${DIR}/dock.png`;
const ACCOUNTS = `${DIR}/accounts.png`;

// The island with the glass of the desktop's (stylesheet.css).
const GLASS_CLASS = 'unsiria-islands-glass';

const DESKTOP_MS = 250;   // as long as GNOME takes to fade the form
const FORM_MS = 400;
const SAME_FORM_MS = 150; // over its own picture
// The accounts are still not there after this long: whatever is there is shown.
const LATEST_MS = 2000;

const exists = path => GLib.file_test(path, GLib.FileTest.EXISTS);

export class Handoff {
    enable() {
        const handoff = this;
        const {panelBox} = Main.layoutManager;
        const {open, _bindOpacity, _startSession, _loginScreenSessionActivated} = LoginDialog.prototype;
        this._originals = {open, _bindOpacity, _startSession, _loginScreenSessionActivated};
        LoginDialog.prototype.open = function (...args) {
            const opened = open.apply(this, args);
            handoff._awaitForm(this);
            return opened;
        };
        // The island does not fade with the form.
        LoginDialog.prototype._bindOpacity = function () {
            _bindOpacity.call(this);
            this._bindings.find(binding => binding.dup_target() === panelBox)?.unbind();
        };
        LoginDialog.prototype._startSession = function (...args) {
            handoff._showDesktop(this._user);
            _startSession.apply(this, args);
        };
        // Back on this screen: the session did not start, or another account logs in.
        LoginDialog.prototype._loginScreenSessionActivated = function (...args) {
            handoff._hideDesktop();
            _loginScreenSessionActivated.apply(this, args);
        };

        const group = Main.screenShield._lockDialogGroup;
        this._desktop = this._image(SHARP, DOCK, group);
        if (this._desktop) {
            this._desktop.opacity = 1;   // not 0: loaded now, not when it has to appear
            group.insert_child_at_index(this._desktop, 0);
        }

        if (Main.layoutManager._startingUp)
            this._start();
    }

    disable() {
        Object.assign(LoginDialog.prototype, this._originals);
        delete Main.layoutManager._startupAnimationGreeter;
        Main.panel.remove_style_class_name(GLASS_CLASS);
        this._desktop?.destroy();
        this._desktop = null;
        this._removeBackdrop();
    }

    // GNOME starts on a plain gray, slides the panel in, and only then lists the accounts: the
    // picture left by the session right away instead, the island in its place, and no slide.
    _start() {
        const {layoutManager} = Main;
        const {panelBox, uiGroup} = layoutManager;
        layoutManager._startupAnimationGreeter = async () => {
            panelBox.translation_y = 0;
        };
        panelBox.remove_all_transitions();
        panelBox.translation_y = 0;

        this._backdrop = this._image(BLURRED, ACCOUNTS, uiGroup);
        if (!this._backdrop)
            return;
        // There from the first image, not faded in.
        Main.panel._centerBox.style = 'transition-duration: 0ms;';
        Main.panel.add_style_class_name(GLASS_CLASS);
        uiGroup.insert_child_below(this._backdrop, panelBox);
        // GNOME has sometimes opened the form just before extensions load.
        if (Main.screenShield._dialog)
            this._awaitForm(Main.screenShield._dialog);
    }

    // Behind the backdrop, the form is complete once the accounts are listed, or the name asked.
    _awaitForm(dialog) {
        if (!this._backdrop)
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
        this._forgetForm();
        Main.panel._centerBox.style = null;
        Main.panel.remove_style_class_name(GLASS_CLASS);
        this._backdrop.ease({
            opacity: 0,
            duration: exists(ACCOUNTS) ? SAME_FORM_MS : FORM_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => this._removeBackdrop(),
        });
    }

    _forgetForm() {
        const {_userSelectionBox, _userList, _authPrompt} = Main.screenShield._dialog ?? {};
        for (const actor of [_userSelectionBox, _userList, _authPrompt])
            actor?.disconnectObject(this);
        if (this._latestId)
            GLib.source_remove(this._latestId);
        this._latestId = 0;
    }

    _removeBackdrop() {
        this._forgetForm();
        this._backdrop?.destroy();
        this._backdrop = null;
    }

    // The image at `path` over the whole of `area`, and the picture at `picturePath`, if there is
    // one, at the bottom center of the main screen. Null without the image.
    _image(path, picturePath, area) {
        if (!exists(path))
            return null;
        const image = new St.Widget({
            style: `background-image: url("file://${path}"); background-size: cover;`,
        });
        image.add_constraint(new Clutter.BindConstraint({
            source: area,
            coordinate: Clutter.BindCoordinate.SIZE,
        }));
        const [format, width, height] = GdkPixbuf.Pixbuf.get_file_info(picturePath);
        if (!format)
            return image;

        // As many pixels on screen as in the file.
        const scale = global.display.get_monitor_scale(global.display.get_primary_monitor()) /
            St.ThemeContext.get_for_stage(global.stage).scaleFactor;
        const screen = new St.Widget({layout_manager: new Clutter.BinLayout()});
        screen.add_constraint(new MonitorConstraint({primary: true}));
        screen.add_child(new St.Widget({
            style: `background-image: url("file://${picturePath}"); background-size: cover;`,
            width: width / scale,
            height: height / scale,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
        }));
        image.add_child(screen);
        return image;
    }

    // The dock is the one of the account that made the picture: the others do not get to see it.
    _showDesktop(user) {
        const dock = this._desktop?.get_first_child();
        if (dock) {
            const owner = Gio.File.new_for_path(DOCK).query_info('unix::uid', 0, null)
                .get_attribute_uint32('unix::uid');
            dock.visible = user?.get_uid() === owner;
        }
        Main.panel.add_style_class_name(GLASS_CLASS);
        this._fadeDesktop(255);
    }

    _hideDesktop() {
        Main.panel.remove_style_class_name(GLASS_CLASS);
        this._fadeDesktop(1);
    }

    _fadeDesktop(opacity) {
        this._desktop?.ease({
            opacity,
            duration: DESKTOP_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }
}
