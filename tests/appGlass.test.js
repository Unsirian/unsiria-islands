import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {assertEqual} from './assert.js';
import {GLASS_FILES, setAppGlass} from '../unsiria-islands@unsiria/lib/appGlass.js';

const [NAME] = GLASS_FILES;

// A settings folder that holds these versions of the first file; what it contains after `on`.
function after(files, ...switches) {
    const dir = GLib.dir_make_tmp('unsiria-XXXXXX');
    GLib.mkdir_with_parents(GLib.path_get_dirname(`${dir}/${NAME}`), 0o755);
    for (const [suffix, text] of Object.entries(files))
        GLib.file_set_contents(`${dir}/${NAME}${suffix}`, text);
    switches.forEach(on => setAppGlass(dir, on));
    const file = Gio.File.new_for_path(`${dir}/${NAME}`);
    const result = file.query_exists(null) ? new TextDecoder().decode(file.load_contents(null)[1]) : null;
    for (const suffix of ['', '.glass', '.opaque'])
        GLib.unlink(`${dir}/${NAME}${suffix}`);
    GLib.rmdir(GLib.path_get_dirname(`${dir}/${NAME}`));
    GLib.rmdir(dir);
    return result;
}

const VERSIONS = {'.glass': 'clear', '.opaque': 'solid'};

export const tests = {
    'opaque apps get their glass': () => assertEqual(after({'': 'solid', ...VERSIONS}, true), 'clear'),
    'and lose it again': () => assertEqual(after({'': 'solid', ...VERSIONS}, true, false), 'solid'),
    'a second time changes nothing': () => assertEqual(after({'': 'clear', ...VERSIONS}, true), 'clear'),
    'a file changed by hand is left alone': () => {
        assertEqual(after({'': 'mine', ...VERSIONS}, true), 'mine');
        assertEqual(after({'': 'mine', ...VERSIONS}, false), 'mine');
    },
    'without the glass version, the file stays opaque': () =>
        assertEqual(after({'': 'solid', '.opaque': 'solid'}, true), 'solid'),
    'nothing is created when the pack is not installed': () => assertEqual(after({}, true), null),
};
