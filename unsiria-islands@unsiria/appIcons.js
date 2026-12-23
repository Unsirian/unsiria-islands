import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {analyze, composeRound, placeLogo, RADIUS_RATIO, TILE_INSET} from './lib/roundIcon.js';

// Size of the rounded icons, cached on disk.
const SIZE = 256;
// Icons that are already round, drawn for the theme: left as they are.
const ROUND_ICONS = /\/Unsiria-Round\/.*\/apps\//;

function toImage(pixbuf) {
    return {
        pixels: pixbuf.get_pixels(),
        width: pixbuf.get_width(),
        height: pixbuf.get_height(),
        rowstride: pixbuf.get_rowstride(),
        channels: pixbuf.get_n_channels(),
    };
}

// A tile (square, rounded…) is cut into a circle; a logo with no background is centered
// on a disc. null for an empty image.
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

// Every app icon in the dock, the app grid and Alt+Tab becomes round, like the theme's
// icons: the ones the theme lacks are rounded here, whatever the app.
export class RoundAppIcons {
    enable() {
        this._theme = new St.IconTheme();
        this._dir = `${GLib.get_user_cache_dir()}/unsiria-islands/icons`;
        GLib.mkdir_with_parents(this._dir, 0o755);
        // Original image → round icon (null: leave it as it is).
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
        // Icons made before are rebuilt. At session startup, once the desktop is there: these are
        // those of the app grid, not seen yet, and all of them would delay its first image.
        const rebuild = () => St.TextureCache.get_default().emit('icon-theme-changed');
        if (Main.layoutManager._startingUp)
            Main.layoutManager.connectObject('startup-complete', rebuild, this);
        else
            rebuild();
    }

    disable() {
        Main.layoutManager.disconnectObject(this);
        Shell.App.prototype.create_icon_texture = this._original;
        this._original = null;
        this._theme = null;
        this._round = null;
        St.TextureCache.get_default().emit('icon-theme-changed');
    }

    _roundIconFor(app) {
        // For an app GNOME does not know (no .desktop file), GNOME's generic icon.
        const gicon = app.get_icon();
        let path = null;
        if (gicon instanceof Gio.FileIcon)
            path = gicon.get_file().get_path();
        else if (gicon instanceof Gio.ThemedIcon)
            path = this._theme.lookup_by_gicon(gicon, SIZE, 0)?.get_filename();
        if (!path || ROUND_ICONS.test(path))
            return null;
        if (!this._round.has(path))
            this._round.set(path, this._makeRound(path));
        return this._round.get(path);
    }

    // Made once per original image (and again if it changes), then read from disk.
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
            console.warn(`Unsiria Islands: could not round the icon ${path}: ${e.message}`);
            return null;
        }
    }
}
