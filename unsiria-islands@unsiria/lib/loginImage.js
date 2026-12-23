// Builds the login screen image: the wallpaper decoded straight to a small size, in the
// background, then blurred and dimmed. No dependency on the shell: usable from plain gjs.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {BLUR_BRIGHTNESS, blurPixels, coverSize, darken, workSize} from './loginBlur.js';

function fileInfo(path, cancellable) {
    return new Promise((resolve, reject) => {
        GdkPixbuf.Pixbuf.get_file_info_async(path, cancellable, (_, result) => {
            try {
                const [format, width, height] = GdkPixbuf.Pixbuf.get_file_info_finish(result);
                if (!format)
                    throw new Error(`unknown image format: ${path}`);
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

async function decodeAt(sourcePath, {width, height}, cancellable) {
    const stream = await openStream(Gio.File.new_for_path(sourcePath), cancellable);
    try {
        return await decode(stream, width, height, cancellable);
    } finally {
        stream.close(null);
    }
}

// Through a temporary file renamed at the end: never a half-written image.
function writeJpeg(pixbuf, outPath, quality) {
    const tmp = `${outPath}.tmp`;
    try {
        pixbuf.savev(tmp, 'jpeg', ['quality'], [`${quality}`]);
        GLib.chmod(tmp, 0o644);   // read by the login screen, which runs under another account
        Gio.File.new_for_path(tmp).move(Gio.File.new_for_path(outPath), Gio.FileCopyFlags.OVERWRITE, null, null);
    } catch (e) {
        GLib.unlink(tmp);
        throw e;
    }
}

// Writes the blurred image to `outPath`. On error, `outPath` is left untouched.
export async function renderLoginImage(sourcePath, outPath, screen, uiScale, cancellable = null) {
    const size = workSize(await fileInfo(sourcePath, cancellable), screen, uiScale);
    const pixbuf = await decodeAt(sourcePath, size, cancellable);

    const width = pixbuf.get_width();
    const height = pixbuf.get_height();
    const rowstride = pixbuf.get_rowstride();
    const channels = pixbuf.get_n_channels();
    const data = pixbuf.read_pixel_bytes().toArray();
    blurPixels(data, width, height, rowstride, channels, size.sigma);
    darken(data, width, height, rowstride, channels, BLUR_BRIGHTNESS);

    writeJpeg(GdkPixbuf.Pixbuf.new_from_bytes(GLib.Bytes.new(data), GdkPixbuf.Colorspace.RGB,
        pixbuf.get_has_alpha(), 8, width, height, rowstride), outPath, 90);
    return {width, height};
}

// Writes the wallpaper itself, at the size of the screen: the login screen turns sharp once the
// password is accepted. On error, `outPath` is left untouched.
export async function renderSharpImage(sourcePath, outPath, screen, cancellable = null) {
    const size = coverSize(await fileInfo(sourcePath, cancellable), screen);
    const pixbuf = await decodeAt(sourcePath, size, cancellable);
    writeJpeg(pixbuf, outPath, 95);
    return {width: pixbuf.get_width(), height: pixbuf.get_height()};
}
