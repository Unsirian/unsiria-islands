import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {assertEqual} from './assert.js';
import {renderLoginImage} from '../unsiria-islands@unsiria/lib/loginImage.js';

const SCREEN = {width: 3440, height: 1440};

// Dossier temporaire avec une source 800×400 : moitié gauche blanche, moitié droite noire.
function setup() {
    const dir = GLib.dir_make_tmp('unsiria-connexion-XXXXXX');
    const data = new Uint8Array(800 * 400 * 3);
    for (let y = 0; y < 400; y++)
        data.fill(255, y * 2400, y * 2400 + 1200);
    GdkPixbuf.Pixbuf.new_from_bytes(GLib.Bytes.new(data), GdkPixbuf.Colorspace.RGB, false, 8, 800, 400, 2400)
        .savev(`${dir}/source.png`, 'png', [], []);
    return dir;
}

function cleanup(dir) {
    for (const name of ['source.png', 'fond.jpg', 'fond.jpg.tmp'])
        GLib.unlink(`${dir}/${name}`);
    GLib.rmdir(dir);
}

function pixel(pixbuf, x, y) {
    const data = pixbuf.read_pixel_bytes().toArray();
    const i = y * pixbuf.get_rowstride() + x * pixbuf.get_n_channels();
    return [...data.slice(i, i + 3)];
}

export const tests = {
    'image floutée, assombrie, à la taille de travail, sans fichier provisoire': async () => {
        const dir = setup();
        try {
            const size = await renderLoginImage(`${dir}/source.png`, `${dir}/fond.jpg`, SCREEN, 1);
            assertEqual(size, {width: 574, height: 287});
            const out = GdkPixbuf.Pixbuf.new_from_file(`${dir}/fond.jpg`);
            assertEqual([out.get_width(), out.get_height()], [574, 287]);
            assertEqual(GLib.file_test(`${dir}/fond.jpg.tmp`, GLib.FileTest.EXISTS), false, 'provisoire');
            const mode = Gio.File.new_for_path(`${dir}/fond.jpg`).query_info('unix::mode', 0, null)
                .get_attribute_uint32('unix::mode') & 0o777;
            assertEqual(mode.toString(8), '644', 'lisible par l\'écran de connexion');
            for (const v of pixel(out, 0, 0))
                assertEqual(v >= 158 && v <= 174, true, `coin ${v}`);
            for (const v of pixel(out, 287, 143))
                assertEqual(v > 20 && v < 146, true, `milieu ${v}`);
        } finally {
            cleanup(dir);
        }
    },
    'fond d\'écran disparu : échec, l\'image précédente reste intacte': async () => {
        const dir = setup();
        try {
            GLib.file_set_contents(`${dir}/fond.jpg`, 'ancien');
            let failed = false;
            try {
                await renderLoginImage(`${dir}/absent.png`, `${dir}/fond.jpg`, SCREEN, 1);
            } catch {
                failed = true;
            }
            assertEqual(failed, true, 'échec attendu');
            const [, contents] = GLib.file_get_contents(`${dir}/fond.jpg`);
            assertEqual(new TextDecoder().decode(contents), 'ancien');
            assertEqual(GLib.file_test(`${dir}/fond.jpg.tmp`, GLib.FileTest.EXISTS), false, 'provisoire');
        } finally {
            cleanup(dir);
        }
    },
};
