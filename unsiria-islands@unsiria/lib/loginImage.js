// Fabrique l'image de l'écran de connexion : le fond d'écran décodé directement en petit, en
// tâche de fond, puis flouté et assombri. Sans dépendance au shell : utilisable par gjs seul.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {BLUR_BRIGHTNESS, blurPixels, darken, workSize} from './loginBlur.js';

function fileInfo(path, cancellable) {
    return new Promise((resolve, reject) => {
        GdkPixbuf.Pixbuf.get_file_info_async(path, cancellable, (_, result) => {
            try {
                const [format, width, height] = GdkPixbuf.Pixbuf.get_file_info_finish(result);
                if (!format)
                    throw new Error(`format d'image inconnu : ${path}`);
                resolve({width, height});
            } catch (e) {
                reject(e);
            }
        });
    });
}

function openStream(file, cancellable) {
    return new Promise((resolve, reject) => {
        file.read_async(GLib.PRIORITY_DEFAULT, cancellable, (_, result) => {
            try {
                resolve(file.read_finish(result));
            } catch (e) {
                reject(e);
            }
        });
    });
}

function decode(stream, width, height, cancellable) {
    return new Promise((resolve, reject) => {
        GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(stream, width, height, true, cancellable, (_, result) => {
            try {
                resolve(GdkPixbuf.Pixbuf.new_from_stream_finish(result));
            } catch (e) {
                reject(e);
            }
        });
    });
}

// Écrit l'image floutée dans `outPath` (via un fichier provisoire renommé à la fin : jamais
// d'image à moitié écrite). En cas d'erreur, `outPath` n'est pas touché.
export async function renderLoginImage(sourcePath, outPath, screen, uiScale, cancellable = null) {
    const tmp = `${outPath}.tmp`;
    try {
        const size = workSize(await fileInfo(sourcePath, cancellable), screen, uiScale);
        const stream = await openStream(Gio.File.new_for_path(sourcePath), cancellable);
        let pixbuf;
        try {
            pixbuf = await decode(stream, size.width, size.height, cancellable);
        } finally {
            stream.close(null);
        }

        const width = pixbuf.get_width();
        const height = pixbuf.get_height();
        const rowstride = pixbuf.get_rowstride();
        const channels = pixbuf.get_n_channels();
        const data = pixbuf.read_pixel_bytes().toArray();
        blurPixels(data, width, height, rowstride, channels, size.sigma);
        darken(data, width, height, rowstride, channels, BLUR_BRIGHTNESS);

        GdkPixbuf.Pixbuf.new_from_bytes(GLib.Bytes.new(data), GdkPixbuf.Colorspace.RGB,
            pixbuf.get_has_alpha(), 8, width, height, rowstride)
            .savev(tmp, 'jpeg', ['quality'], ['90']);
        GLib.chmod(tmp, 0o644);   // lue par l'écran de connexion, qui tourne sous un autre compte
        Gio.File.new_for_path(tmp).move(Gio.File.new_for_path(outPath), Gio.FileCopyFlags.OVERWRITE, null, null);
        return {width, height};
    } catch (e) {
        GLib.unlink(tmp);
        throw e;
    }
}
