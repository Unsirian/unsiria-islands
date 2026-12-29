// Prints the kernel options that keep its console in the mode of the desktop (consoleMode.js);
// nothing when the screens are in their default mode. Run by install.sh as the user.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {consoleModes} from './consoleMode.js';

const connectors = [];
const folder = Gio.File.new_for_path('/sys/class/drm')
    .enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
for (let info = folder.next_file(null); info; info = folder.next_file(null)) {
    const [, name] = info.get_name().match(/^card\d+-(.+)$/) ?? [];
    if (name)
        connectors.push(name);
}

const state = Gio.DBus.session.call_sync('org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig',
    'org.gnome.Mutter.DisplayConfig', 'GetCurrentState', null,
    new GLib.VariantType('(ua((ssss)a(siiddada{sv})a{sv})a(iiduba(ssss)a{sv})a{sv})'),
    Gio.DBusCallFlags.NONE, 5000, null).recursiveUnpack();
const options = consoleModes(state, connectors);
if (options.length > 0)
    print(options.join(' '));
