import {assertEqual} from './assert.js';
import {toolkitOf, windowBackgroundIsTranslucent} from '../unsiria-islands@unsiria/lib/theme.js';

const check = (css, expected) => () => assertEqual(windowBackgroundIsTranslucent(css), expected);
const maps = (...libs) => libs.map(lib => `7f00-7f10 r-xp 00000000 103:02 42 /usr/lib/${lib}`).join('\n');
const kit = (text, expected) => () => assertEqual(toolkitOf(text), expected);

export const tests = {
    'libadwaita app: GTK 4 theme': kit(maps('libgtk-4.so.1', 'libadwaita-1.so.0'), 'gtk-4.0'),
    'older GTK app: GTK 3 theme': kit(maps('libgtk-3.so.0', 'libgdk-3.so.0'), 'gtk-3.0'),
    'GTK 4 app without libadwaita: no theme of ours': kit(maps('libgtk-4.so.1'), null),
    'other app (Qt, game)': kit(maps('libQt6Widgets.so.6'), null),
    'Firefox family (Zen): GTK 3 loaded, page drawn by Firefox': kit(
        maps('libgtk-3.so.0', '../../opt/zen-browser-bin/libxul.so'), null),
    'Chromium, Electron (Vesktop), Steam: GTK 3 loaded, page drawn by Chromium': kit(
        `${maps('libgtk-3.so.0')}\n7f20-7f30 r--p 00000000 103:02 43 /opt/vesktop/icudtl.dat`, null),
    'process that cannot be read': kit('', null),
    'GTK 3 translucent': check('@define-color window_bg_color rgba(30, 32, 48, 0.4);', true),
    'GTK 3 opaque': check('@define-color window_bg_color #24273a;', false),
    'no theme file': check('', false),
    'opaque hex': check(':root { --window-bg-color: #24273a; }', false),
    'opaque rgb': check(':root { --window-bg-color: rgb(36 39 58); }', false),
    'opaque rgb with commas and a zero': check(':root { --window-bg-color: rgb(36, 39, 0); }', false),
    'slash alpha': check(':root { --window-bg-color: rgb(36 39 58 / 78%); }', true),
    'slash alpha at 100% is opaque': check(':root { --window-bg-color: rgb(36 39 58 / 100%); }', false),
    'rgba': check(':root { --window-bg-color: rgba(36, 39, 58, 0.8); }', true),
    'rgba at 1 is opaque': check(':root { --window-bg-color: rgba(36, 39, 58, 1); }', false),
    'hex with alpha': check(':root { --window-bg-color: #24273acc; }', true),
    'hex with full alpha is opaque': check(':root { --window-bg-color: #24273aff; }', false),
    'transparent': check(':root { --window-bg-color: transparent; }', true),
    'define-color with alpha()': check('@define-color window_bg_color alpha(#24273a, 0.8);', true),
    'commented-out declaration is ignored': check(
        '/* --window-bg-color: rgb(0 0 0 / 50%); */ :root { --window-bg-color: #24273a; }', false),
    'last declaration without semicolon stops at the brace': check(
        ':root { --window-bg-color: #24273a } window { background: url(a/b.png); }', false),
    'other colors do not count': check(':root { --view-bg-color: rgb(30 32 48 / 40%); --window-bg-color: #24273a; }', false),
};
