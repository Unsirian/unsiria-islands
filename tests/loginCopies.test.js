import Gio from 'gi://Gio';

import {assertEqual} from './assert.js';

const root = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent();
const read = path => new TextDecoder().decode(root.resolve_relative_path(path).load_contents(null)[1]);
const COPIES = {
    'quickMenu.js': 'quickMenu.js',
    'caffeine.js': 'caffeine.js',
    'tooltip.js': 'tooltip.js',
    'highContrast.js': 'highContrast.js',
    'lib/buttonGrid.js': 'lib/buttonGrid.js',
    'lib/loginButtons.js': 'lib/loginButtons.js',
    'lib/blackout.js': 'blackout.js',
    'lib/islandOrder.js': 'islandOrder.js',
    'icons/caffeine-on-symbolic.svg': 'icons/caffeine-on-symbolic.svg',
    'icons/caffeine-off-symbolic.svg': 'icons/caffeine-off-symbolic.svg',
    'icons/list-light.svg': 'icons/list-light.svg',
    'icons/list-dark.svg': 'icons/list-dark.svg',
    'stylesheet.css': 'desktop.css',
};

// When this fails: bash scripts/login-copies.sh
export const tests = Object.fromEntries(Object.entries(COPIES).map(([desktop, login]) =>
    [`the login screen has the desktop's ${desktop}`, () => assertEqual(
        read(`login/unsiria-islands-login@unsiria/${login}`) === read(`unsiria-islands@unsiria/${desktop}`), true)]));
