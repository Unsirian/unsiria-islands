// The buttons of Quick Settings chosen on the desktop, handed to the login screen through the
// folder that the Unsiria pack prepares (login/login.sh).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {BUTTONS} from './buttonGrid.js';

const FILE = '/var/lib/unsiria-login/buttons';

// Known names only, whatever the file holds: separated by spaces, or as dconf writes a list.
export function parseButtons(text) {
    return (text.match(/[a-z-]+/g) ?? []).filter(name => BUTTONS.includes(name));
}

// Without the folder, or in the one of another account: nothing.
export function saveLoginButtons(names, path = FILE) {
    const text = `${names.join(' ')}\n`;
    try {
        if (GLib.access(GLib.path_get_dirname(path), 2) !== 0 || readFile(path) === text)
            return;
        GLib.file_set_contents(path, text);
        GLib.chmod(path, 0o644);   // readable by the login screen, whatever the umask
    } catch (e) {
        console.warn(`Unsiria Islands: buttons of the login screen not saved: ${e.message}`);
    }
}

// null when nothing was saved.
export function loadLoginButtons(path = FILE) {
    const text = readFile(path);
    return text === null ? null : parseButtons(text);
}

function readFile(path) {
    try {
        return new TextDecoder().decode(Gio.File.new_for_path(path).load_contents(null)[1]);
    } catch {
        return null;
    }
}
