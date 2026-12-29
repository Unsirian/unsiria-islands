import Gio from 'gi://Gio';

import {assertEqual} from './assert.js';

const root = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent();
const read = path => new TextDecoder().decode(root.resolve_relative_path(path).load_contents(null)[1]);

export const tests = {
    'extensions.gnome.org gets the description of the extension': () => assertEqual(
        read('EGO-DESCRIPTION.md').replace(/^# .*\n/, '').trim(),
        JSON.parse(read('unsiria-islands@unsiria/metadata.json')).description.trim()),
};
