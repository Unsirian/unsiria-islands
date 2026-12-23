import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {assertEqual} from './assert.js';
import {renderLoginImage, renderSharpImage} from '../unsiria-islands@unsiria/lib/loginImage.js';

const SCREEN = {width: 3440, height: 1440};

// Temporary folder with an 800×400 source: left half white, right half black.
function setup() {
    const dir = GLib.dir_make_tmp('unsiria-login-XXXXXX');
    const data = new Uint8Array(800 * 400 * 3);
    for (let y = 0; y < 400; y++)
        data.fill(255, y * 2400, y * 2400 + 1200);
    GdkPixbuf.Pixbuf.new_from_bytes(GLib.Bytes.new(data), GdkPixbuf.Colorspace.RGB, false, 8, 800, 400, 2400)
        .savev(`${dir}/source.png`, 'png', [], []);
    return dir;
}

function cleanup(dir) {
    for (const name of ['source.png', 'background.jpg', 'background.jpg.tmp'])
        GLib.unlink(`${dir}/${name}`);
    GLib.rmdir(dir);
}

function pixel(pixbuf, x, y) {
    const data = pixbuf.read_pixel_bytes().toArray();
    const i = y * pixbuf.get_rowstride() + x * pixbuf.get_n_channels();
    return [...data.slice(i, i + 3)];
}

export const tests = {
    'sharp image: covers the screen, not blurred, readable by the login screen': async () => {
        const dir = setup();
        try {
            const size = await renderSharpImage(`${dir}/source.png`, `${dir}/background.jpg`, {width: 400, height: 100});
            assertEqual(size, {width: 400, height: 200});
            const out = GdkPixbuf.Pixbuf.new_from_file(`${dir}/background.jpg`);
            assertEqual(pixel(out, 190, 100)[0] > 245, true, 'white up to the edge');
            assertEqual(pixel(out, 210, 100)[0] < 10, true, 'black right after it');
            const mode = Gio.File.new_for_path(`${dir}/background.jpg`).query_info('unix::mode', 0, null)
                .get_attribute_uint32('unix::mode') & 0o777;
            assertEqual(mode.toString(8), '644');
        } finally {
            cleanup(dir);
        }
    },
    'image blurred, dimmed, at the working size, with no temporary file': async () => {
        const dir = setup();
        try {
            const size = await renderLoginImage(`${dir}/source.png`, `${dir}/background.jpg`, SCREEN, 1);
            assertEqual(size, {width: 574, height: 287});
            const out = GdkPixbuf.Pixbuf.new_from_file(`${dir}/background.jpg`);
            assertEqual([out.get_width(), out.get_height()], [574, 287]);
            assertEqual(GLib.file_test(`${dir}/background.jpg.tmp`, GLib.FileTest.EXISTS), false, 'temporary');
            const mode = Gio.File.new_for_path(`${dir}/background.jpg`).query_info('unix::mode', 0, null)
                .get_attribute_uint32('unix::mode') & 0o777;
            assertEqual(mode.toString(8), '644', 'readable by the login screen');
            for (const v of pixel(out, 0, 0))
                assertEqual(v >= 158 && v <= 174, true, `corner ${v}`);
            for (const v of pixel(out, 287, 143))
                assertEqual(v > 20 && v < 146, true, `middle ${v}`);
        } finally {
            cleanup(dir);
        }
    },
    'wallpaper gone: failure, the previous image stays intact': async () => {
        const dir = setup();
        try {
            GLib.file_set_contents(`${dir}/background.jpg`, 'old');
            let failed = false;
            try {
                await renderLoginImage(`${dir}/missing.png`, `${dir}/background.jpg`, SCREEN, 1);
            } catch {
                failed = true;
            }
            assertEqual(failed, true, 'failure expected');
            const [, contents] = GLib.file_get_contents(`${dir}/background.jpg`);
            assertEqual(new TextDecoder().decode(contents), 'old');
            assertEqual(GLib.file_test(`${dir}/background.jpg.tmp`, GLib.FileTest.EXISTS), false, 'temporary');
        } finally {
            cleanup(dir);
        }
    },
};
