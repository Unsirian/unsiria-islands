// The way between the login screen and the desktop. While GNOME starts or stops, for a second or
// so, nobody can draw: the screen stays on its last picture. So each side leaves the other's: at
// logout, the login screen with its accounts; at login (handoff.js of the login screen's
// extension), the desktop with its island and dock. The next one starts on that same picture.

import AccountsService from 'gi://AccountsService';
import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {UserListItem} from 'resource:///org/gnome/shell/gdm/loginDialog.js';
import {MonitorConstraint} from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {State} from 'resource:///org/gnome/shell/ui/modalDialog.js';

// Same images as on the login screen. Without the login screen of the pack: the plain gray of
// GNOME's own startup.
const SHARP = '/var/lib/unsiria-login/wallpaper.jpg';
const BLURRED = '/var/lib/unsiria-login/background.jpg';
const GRAY = '#282828';
// Left for the login screen: the accounts as we drew them, and the dock of an empty desktop.
const ACCOUNTS = '/var/lib/unsiria-login/accounts.png';
const DOCK = '/var/lib/unsiria-login/dock.png';

const REVEAL_MS = 400;
const COVER_MS = 200;
// The session is still there after this long: something holds the logout, the desktop comes back.
const RETURN_MS = 5000;

const exists = path => GLib.file_test(path, GLib.FileTest.EXISTS);

// Writes what `area` of the screen ([x, y, width, height]) shows as a PNG that the login screen can
// read. Only the account that owns the folder can: for the others, nothing happens.
async function savePicture([x, y, width, height], path) {
    if (!exists(BLURRED))
        return;
    try {
        // The whole screen, then its part: the glass has no blur on a partial capture (blur.js).
        const rect = new Mtk.Rectangle({width: global.screen_width, height: global.screen_height});
        const [, , , scale] = global.stage.get_capture_final_size(rect);
        const content = global.stage.paint_to_content(rect, scale, null, Clutter.PaintFlag.NO_CURSORS);
        const tmp = Gio.File.new_for_path(`${path}.tmp`);
        const stream = tmp.replace(null, false, Gio.FileCreateFlags.NONE, null);
        await Shell.Screenshot.composite_to_stream(content.get_texture(),
            ...[x, y, width, height].map(v => Math.round(v * scale)), 1, null, 0, 0, 1, stream);
        stream.close(null);
        GLib.chmod(tmp.get_path(), 0o644);
        tmp.move(Gio.File.new_for_path(path), Gio.FileCopyFlags.OVERWRITE, null, null);
    } catch (e) {
        if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.PERMISSION_DENIED))
            console.warn(`Unsiria Islands: ${path} not written: ${e.message}`);
    }
}

export class SessionFade {
    // `revealIsland`: brings the island back when a window hides it.
    constructor(revealIsland) {
        this._revealIsland = revealIsland;
    }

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

    // Session startup: everything but the island covered with what the login screen left, until
    // reveal(). The dock itself, whose icons are still loading, stays under its picture.
    coverStartup() {
        this._coverWith(SHARP);
        if (this._addPicture(DOCK))
            this._raiseCover();
    }

    // The picture at `path`, if there is one, at the bottom center of the cover.
    _addPicture(path) {
        const [format, width, height] = GdkPixbuf.Pixbuf.get_file_info(path);
        if (!format)
            return false;
        // As many pixels on screen as in the file.
        const scale = global.display.get_monitor_scale(global.display.get_primary_monitor()) /
            St.ThemeContext.get_for_stage(global.stage).scaleFactor;
        const screen = new St.Widget({layout_manager: new Clutter.BinLayout()});
        screen.add_constraint(new MonitorConstraint({primary: true}));
        screen.add_child(new St.Widget({
            style: `background-image: url("file://${path}"); background-size: cover;`,
            width: width / scale,
            height: height / scale,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
        }));
        this._cover.add_child(screen);
        return true;
    }

    // The cover goes over the windows, the dock and the dialogs: only the island stays above.
    _raiseCover() {
        const {uiGroup, panelBox} = Main.layoutManager;
        const cover = this._cover;
        const next = panelBox.get_next_sibling();
        uiGroup.set_child_above_sibling(cover, null);
        uiGroup.set_child_above_sibling(panelBox, null);
        cover.connect('destroy', () => {
            // Back in its place, with the blur of its glass if that came below it meanwhile.
            const children = uiGroup.get_children();
            for (const child of children.slice(children.indexOf(cover) + 1, children.indexOf(panelBox) + 1))
                uiGroup.set_child_below_sibling(child, next);
        });
    }

    // Covers the desktop with the image, right below the island and the dock.
    _coverWith(path) {
        this._cover?.destroy();
        const {uiGroup, panelBox} = Main.layoutManager;
        const cover = new St.Widget({
            style: exists(path)
                ? `background-image: url("file://${path}"); background-size: cover;`
                : `background-color: ${GRAY};`,
            reactive: true,
        });
        cover.add_constraint(new Clutter.BindConstraint({
            source: global.stage,
            coordinate: Clutter.BindCoordinate.SIZE,
        }));
        cover.connect('destroy', () => {
            if (this._cover === cover)
                this._cover = null;
        });
        uiGroup.insert_child_below(cover, panelBox);
        this._cover = cover;
    }

    // Resolves once the desktop is there.
    reveal() {
        this._clearReturn();
        const cover = this._cover;
        return new Promise(resolve => {
            if (!cover) {
                resolve();
                return;
            }
            cover.ease({
                opacity: 0,
                duration: REVEAL_MS,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                onStopped: () => {
                    cover.destroy();
                    resolve();
                },
            });
        });
    }

    // Resolves when the logout can start: GNOME takes longer than the rest to stop.
    async _fadeOut() {
        this._clearReturn();
        this._coverWith(BLURRED);
        this._raiseCover();
        const cover = this._cover;
        this._revealIsland();
        const accounts = exists(BLURRED) ? this._drawAccounts(cover) : null;

        this._returnId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, RETURN_MS, () => {
            this._returnId = 0;
            this.reveal();
        });
        cover.opacity = 0;
        await new Promise(resolve => cover.ease({
            opacity: 255,
            duration: COVER_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: resolve,
        }));
        if (accounts && this._cover === cover)
            await this._saveAccounts(accounts);
    }

    // The accounts and the logo, laid out as on the login screen (loginDialog.js) with its own
    // styles. Returns the list of accounts, or null when that screen does not show it.
    _drawAccounts(cover) {
        const settings = new Gio.Settings({schema_id: 'org.gnome.login-screen'});
        const users = AccountsService.UserManager.get_default().list_users()
            .filter(user => user.is_loaded && !user.is_system_account() && !user.locked);
        if (settings.get_boolean('disable-user-list') || !users.length)
            return null;

        const screen = new St.Widget({
            style_class: 'login-dialog',
            layout_manager: new Clutter.BinLayout(),
        });
        screen.add_constraint(new MonitorConstraint({primary: true}));
        cover.add_child(screen);

        const list = new St.BoxLayout({
            style_class: 'login-dialog-user-list',
            pseudo_class: 'expanded',
            orientation: Clutter.Orientation.VERTICAL,
        });
        users.forEach((user, index) => {
            const item = new UserListItem(user);
            // The login screen selects the first one; nobody is logged in there any more.
            if (index === 0)
                item.add_style_pseudo_class('selected');
            item._updateLoggedIn = () => {};
            item.remove_style_pseudo_class('logged-in');
            list.add_child(item);
        });
        const box = new St.BoxLayout({
            style_class: 'login-dialog-user-selection-box',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        box.add_child(new St.Bin({style_class: 'login-dialog-user-list-view', child: list}));
        box.add_child(new St.Button({
            style_class: 'login-dialog-not-listed-button',
            x_align: Clutter.ActorAlign.START,
            child: new St.Label({
                style_class: 'login-dialog-not-listed-label',
                text: GLib.dgettext('gnome-shell', 'Not listed?'),
            }),
        }));
        screen.add_child(box);

        const logo = settings.get_string('logo');
        if (logo && exists(logo)) {
            const bin = new St.Bin({
                style_class: 'login-dialog-logo-bin',
                x_expand: true,
                y_expand: true,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.END,
            });
            const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
            bin.child = St.TextureCache.get_default().load_file_async(
                Gio.File.new_for_path(logo), -1, -1, scaleFactor, cover.get_resource_scale());
            screen.add_child(bin);
        }
        // Nothing answers here: neither these buttons nor the windows below.
        screen.add_child(new Clutter.Actor({reactive: true, x_expand: true, y_expand: true}));
        return box;
    }

    // The middle column of the screen, from the island to the bottom: the accounts and the logo.
    async _saveAccounts(accounts) {
        const {x, y, width, height} = Main.layoutManager.primaryMonitor;
        const {panelBox} = Main.layoutManager;
        const column = 2 * Math.ceil(accounts.width / 2);
        const top = panelBox.y + panelBox.height;
        await savePicture([x + (width - column) / 2, top, column, y + height - top], ACCOUNTS);
    }

    // `area`: the dock over the empty desktop.
    async saveDock(area) {
        await savePicture(area, DOCK);
    }

    _clearReturn() {
        if (this._returnId)
            GLib.source_remove(this._returnId);
        this._returnId = 0;
    }
}
