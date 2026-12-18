// Tient à jour le fond de l'écran de connexion : le fond d'écran flouté, déposé dans le dossier
// que le pack Unsiria prépare (connexion/connexion.sh). Sans ce dossier, ne fait rien.
// L'image n'est refaite que si le fond d'écran, sa date ou la taille de l'écran ont changé.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {activeUri, sourceKey, usableUri} from './lib/loginBlur.js';
import {renderLoginImage} from './lib/loginImage.js';

const DIR = '/var/lib/unsiria-connexion';
// Attente après un changement : changer de fond modifie souvent deux réglages d'un coup.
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
            if (source.query_exists(null) && new TextDecoder().decode(source.load_contents(null)[1]) === key)
                return;

            const start = GLib.get_monotonic_time();
            const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            await renderLoginImage(wallpaper.get_path(), `${DIR}/fond.jpg`, screen, scale, cancellable);
            source.replace_contents(new TextEncoder().encode(key), null, false,
                Gio.FileCreateFlags.REPLACE_DESTINATION, null);
            const ms = Math.round((GLib.get_monotonic_time() - start) / 1000);
            console.log(`Unsiria Islands : fond de connexion refait en ${ms} ms`);
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.warn(`Unsiria Islands : fond de connexion non refait : ${e.message}`);
        } finally {
            if (this._cancellable === cancellable)
                this._cancellable = null;
        }
    }
}
