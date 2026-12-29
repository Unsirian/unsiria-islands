import GLib from 'gi://GLib';

import {assertEqual} from './assert.js';
import {loadLoginButtons, parseButtons, saveLoginButtons} from '../unsiria-islands@unsiria/lib/loginButtons.js';

export const tests = {
    'as dconf writes the list (install.sh)': () =>
        assertEqual(parseButtons("['network', 'power-mode']\n").join(), 'network,power-mode'),
    'an empty list stays empty': () => assertEqual(parseButtons('@as []').length, 0),
    'nothing but known buttons': () => assertEqual(parseButtons('network ../../etc rm lock').join(), 'network,lock'),
    'what the desktop saves, the login screen reads': () => {
        const path = `${GLib.dir_make_tmp('unsiria-XXXXXX')}/buttons`;
        assertEqual(loadLoginButtons(path), null);
        saveLoginButtons(['network', 'lock'], path);
        assertEqual(loadLoginButtons(path).join(), 'network,lock');
        GLib.unlink(path);
        GLib.rmdir(GLib.path_get_dirname(path));
    },
    'no folder: nothing happens': () => saveLoginButtons(['network'], '/nonexistent/buttons'),
};
