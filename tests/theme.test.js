import {assertEqual} from './assert.js';
import {cornersOn, kvantumIsTranslucent, kvantumTheme, plainGtk4Follows, toolkitOf, windowBackgroundIsTranslucent} from '../unsiria-islands@unsiria/lib/theme.js';

const check = (css, expected) => () => assertEqual(windowBackgroundIsTranslucent(css), expected);
const maps = (...libs) => libs.map(lib => `7f00-7f10 r-xp 00000000 103:02 42 /usr/lib/${lib}`).join('\n');
const kit = (text, expected) => () => assertEqual(toolkitOf(text), expected);

export const tests = {
    'libadwaita app: GTK 4 theme': kit(maps('libgtk-4.so.1', 'libadwaita-1.so.0'), 'gtk-4.0'),
    'older GTK app: GTK 3 theme': kit(maps('libgtk-3.so.0', 'libgdk-3.so.0'), 'gtk-3.0'),
    'GTK 4 app without libadwaita (pavucontrol): told apart': kit(maps('libgtk-4.so.1'), 'gtk-4.0-plain'),
    'Chromium with GTK 4 loaded: page drawn by Chromium': kit(
        `${maps('libgtk-4.so.1')}\n7f20-7f30 r--p 00000000 103:02 43 /opt/chromium/icudtl.dat`, null),
    'Qt app without Kvantum, with GTK 4 loaded': kit(maps('libgtk-4.so.1', 'libQt6Core.so.6'), null),
    'GTK 4 without libadwaita follows our colors with adw-gtk3 only': () => {
        assertEqual(plainGtk4Follows('adw-gtk3-dark'), true);
        assertEqual(plainGtk4Follows('Adwaita'), false);
    },
    'translucent GTK 4 window without libadwaita: only its image is rounded, over the blur': () =>
        assertEqual(cornersOn('gtk-4.0-plain', true), 'image'),
    'other app (Qt, game)': kit(maps('libQt6Widgets.so.6'), null),
    'Qt app with Kvantum: Kvantum theme': kit(maps('libQt6Widgets.so.6', 'qt6/plugins/styles/libkvantum.so'), 'kvantum'),
    'Qt app with Kvantum and GTK 3 loaded: Kvantum theme': kit(
        maps('libgtk-3.so.0', 'libQt6Widgets.so.6', 'qt6/plugins/styles/libkvantum.so'), 'kvantum'),
    'Qt Quick app with Kvantum (Package Installer): its title bar follows the Kvantum theme': kit(
        maps('libQt6Widgets.so.6', 'libQt6Quick.so.6', 'qt6/plugins/styles/libkvantum.so'), 'kvantum'),
    'Qt app without Kvantum: loads GTK 3 only to read its colors, draws its window itself': kit(
        maps('libgtk-3.so.0', 'libQt6Core.so.6', 'libQt6Widgets.so.6'), null),
    'Qt 5 app without Kvantum, the same': kit(maps('libgtk-3.so.0', 'libQt5Core.so.5'), null),
    'Kvantum theme in use': () => assertEqual(kvantumTheme('[General]\ntheme=catppuccin-macchiato-blue\n'), 'catppuccin-macchiato-blue'),
    'no Kvantum theme chosen': () => assertEqual(kvantumTheme(''), 'Default'),
    'Kvantum translucent': () => assertEqual(kvantumIsTranslucent('[%General]\ntranslucent_windows=true\n'), true),
    'Kvantum opaque': () => assertEqual(kvantumIsTranslucent('[%General]\ntranslucent_windows=false\n'), false),
    'Firefox family (Zen): only the title bar of the bookmarks follows GTK 3': kit(
        maps('libgtk-3.so.0', '../../opt/zen-browser-bin/libxul.so'), 'title-bar'),
    'Chromium, Electron (Vesktop), Steam: only the title bar follows GTK 3': kit(
        `${maps('libgtk-3.so.0')}\n7f20-7f30 r--p 00000000 103:02 43 /opt/vesktop/icudtl.dat`, 'title-bar'),
    'Electron without GTK: draws everything itself': kit(
        '7f20-7f30 r--p 00000000 103:02 43 /opt/app/icudtl.dat', null),
    'title bar of an Electron app over the blur: only its image is rounded': () =>
        assertEqual(cornersOn('title-bar', true), 'image'),
    'process that cannot be read': kit('', null),
    'libadwaita rounds its windows itself, translucent or not': () => {
        assertEqual(cornersOn('gtk-4.0', true), null);
        assertEqual(cornersOn('gtk-4.0', false), null);
    },
    'opaque window of any other app: rounded whole, with its shadow': () => {
        assertEqual(cornersOn(null, false), 'window');
        assertEqual(cornersOn('gtk-3.0', false), 'window');
        assertEqual(cornersOn('kvantum', false), 'window');
    },
    'translucent Kvantum window: only its image is rounded, over the blur': () =>
        assertEqual(cornersOn('kvantum', true), 'image'),
    'translucent GTK 3 window (Tinker: a web page fills its square corners): the same': () =>
        assertEqual(cornersOn('gtk-3.0', true), 'image'),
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
