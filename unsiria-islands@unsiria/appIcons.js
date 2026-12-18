import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {analyze, composeRound, placeLogo, RADIUS_RATIO, TILE_INSET} from './lib/roundIcon.js';

// Taille des icônes arrondies, gardées en cache sur le disque.
const SIZE = 256;
// Icônes déjà rondes, dessinées pour le thème : laissées telles quelles.
const ROUND_THEME = '/Unsiria-Rond/';

function toImage(pixbuf) {
    return {
        pixels: pixbuf.get_pixels(),
        width: pixbuf.get_width(),
        height: pixbuf.get_height(),
        rowstride: pixbuf.get_rowstride(),
        channels: pixbuf.get_n_channels(),
    };
}

// Une tuile (carrée, arrondie…) est découpée en rond ; un logo sans fond est posé, centré,
// sur un rond. null pour une image vide.
function roundPixbuf(pixbuf) {
    const info = analyze(toImage(pixbuf));
    if (!info)
        return null;
    const {bbox} = info;
    let layer, plate = null;
    if (info.tile) {
        const side = Math.round(Math.min(bbox.width, bbox.height) * TILE_INSET);
        const diameter = Math.ceil(2 * RADIUS_RATIO * SIZE) + 2;
        const tile = pixbuf.new_subpixbuf(
            Math.round(bbox.x + (bbox.width - side) / 2), Math.round(bbox.y + (bbox.height - side) / 2),
            side, side).scale_simple(diameter, diameter, GdkPixbuf.InterpType.BILINEAR);
        const offset = Math.round((SIZE - diameter) / 2);
        layer = {...toImage(tile), x: offset, y: offset};
    } else {
        const place = placeLogo(bbox.width, bbox.height, SIZE);
        const logo = pixbuf.new_subpixbuf(bbox.x, bbox.y, bbox.width, bbox.height).scale_simple(
            Math.max(1, Math.round(place.width)), Math.max(1, Math.round(place.height)),
            GdkPixbuf.InterpType.BILINEAR);
        layer = {...toImage(logo), x: Math.round(place.x), y: Math.round(place.y)};
        plate = info.plate;
    }
    return GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(composeRound(SIZE, layer, plate)),
        GdkPixbuf.Colorspace.RGB, true, 8, SIZE, SIZE, SIZE * 4);
}

// Toutes les icônes d'applis du dock, de la grille et d'Alt+Tab deviennent rondes, comme
// celles du thème : celles qu'il n'a pas sont arrondies ici, quelle que soit l'appli.
export class RoundAppIcons {
    enable() {
        this._theme = new St.IconTheme();
        this._dir = `${GLib.get_user_cache_dir()}/unsiria-islands/icones`;
        GLib.mkdir_with_parents(this._dir, 0o755);
        // Image d'origine → icône ronde (null : à laisser telle quelle).
        this._round = new Map();

        const original = Shell.App.prototype.create_icon_texture;
        this._original = original;
        const roundIconFor = app => this._roundIconFor(app);
        Shell.App.prototype.create_icon_texture = function (size) {
            const icon = original.call(this, size);
            const round = roundIconFor(this);
            if (round)
                icon.gicon = round;
            return icon;
        };
        // Les icônes déjà affichées sont refaites.
        St.TextureCache.get_default().emit('icon-theme-changed');
    }

    disable() {
        Shell.App.prototype.create_icon_texture = this._original;
        this._original = null;
        this._theme = null;
        this._round = null;
        St.TextureCache.get_default().emit('icon-theme-changed');
    }

    _roundIconFor(app) {
        const gicon = app.get_app_info()?.get_icon();
        let path = null;
        if (gicon instanceof Gio.FileIcon)
            path = gicon.get_file().get_path();
        else if (gicon instanceof Gio.ThemedIcon)
            path = this._theme.lookup_by_gicon(gicon, SIZE, 0)?.get_filename();
        if (!path || path.includes(ROUND_THEME))
            return null;
        if (!this._round.has(path))
            this._round.set(path, this._makeRound(path));
        return this._round.get(path);
    }

    // Faite une fois par image d'origine (et refaite si elle change), puis lue sur le disque.
    _makeRound(path) {
        try {
            const modified = Gio.File.new_for_path(path)
                .query_info('time::modified', Gio.FileQueryInfoFlags.NONE, null)
                .get_modification_date_time().to_unix();
            const name = GLib.compute_checksum_for_string(GLib.ChecksumType.MD5, `${path}:${modified}`, -1);
            const file = Gio.File.new_for_path(`${this._dir}/${name}.png`);
            if (!file.query_exists(null)) {
                const round = roundPixbuf(GdkPixbuf.Pixbuf.new_from_file_at_size(path, SIZE, SIZE));
                if (!round)
                    return null;
                round.savev(file.get_path(), 'png', [], []);
            }
            return new Gio.FileIcon({file});
        } catch (e) {
            console.warn(`Unsiria Islands : icône ronde impossible pour ${path} : ${e.message}`);
            return null;
        }
    }
}
