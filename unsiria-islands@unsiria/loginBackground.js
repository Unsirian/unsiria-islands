// Keeps the login screen images up to date: the wallpaper, blurred and sharp, written to the folder
// that the Unsiria pack prepares (login/login.sh). Without that folder, does nothing.
// The images are only redone if the wallpaper, its date or the screen size changed.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {activeUri, sourceKey, usableUri} from './lib/loginBlur.js';
import {renderLoginImage, renderSharpImage} from './lib/loginImage.js';

const DIR = '/var/lib/unsiria-login';
// Wait after a change: changing the wallpaper often modifies two settings at once.
const DELAY_MS = 1000;

export class LoginBackground {
    enable() {
        this._background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        const schedule = () => this._schedule();
        this._background.connectObject('changed::picture-uri', schedule, 'changed::picture-uri-dark', schedule, this);
        this._interface.connectObject('changed::color-scheme', schedule, this);
        this._schedule();
    }

    disable() {
        if (this._timeoutId)
            GLib.source_remove(this._timeoutId);
        this._timeoutId = 0;
        this._cancellable?.cancel();
        this._cancellable = null;
        this._background?.disconnectObject(this);
        this._interface?.disconnectObject(this);
        this._background = null;
        this._interface = null;
    }

    _schedule() {
        if (this._timeoutId)
            GLib.source_remove(this._timeoutId);
        this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, DELAY_MS, () => {
            this._timeoutId = 0;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    async _update() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        try {
            const dir = Gio.File.new_for_path(DIR);
            if (!dir.query_exists(null) ||
                !dir.query_info('access::can-write', 0, null).get_attribute_boolean('access::can-write'))
                return;
            const uri = activeUri(this._interface.get_string('color-scheme'),
                this._background.get_string('picture-uri'), this._background.get_string('picture-uri-dark'));
            if (!usableUri(uri))
                return;

            const wallpaper = Gio.File.new_for_uri(uri);
            const mtime = wallpaper.query_info('time::modified', 0, null).get_attribute_uint64('time::modified');
            const screen = {width: global.stage.width, height: global.stage.height};
            const key = sourceKey(uri, mtime, screen);
            const source = dir.get_child('source');
            if (source.query_exists(null) && dir.get_child('wallpaper.jpg').query_exists(null) && new TextDecoder().decode(source.load_contents(null)[1]) === key)
                return;

            const start = GLib.get_monotonic_time();
            const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            await renderLoginImage(wallpaper.get_path(), `${DIR}/background.jpg`, screen, scale, cancellable);
            await renderSharpImage(wallpaper.get_path(), `${DIR}/wallpaper.jpg`, screen, cancellable);
            // It shows the old wallpaper through its glass; the next session makes a new one.
            GLib.unlink(`${DIR}/dock.png`);
            source.replace_contents(new TextEncoder().encode(key), null, false,
                Gio.FileCreateFlags.REPLACE_DESTINATION, null);
            const ms = Math.round((GLib.get_monotonic_time() - start) / 1000);
            console.log(`Unsiria Islands: login background redone in ${ms} ms`);
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.warn(`Unsiria Islands: login background not redone: ${e.message}`);
        } finally {
            if (this._cancellable === cancellable)
                this._cancellable = null;
        }
    }
}
