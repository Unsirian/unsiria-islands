import {assertEqual} from './assert.js';
import {windowBackgroundIsTranslucent} from '../unsiria-islands@unsiria/lib/theme.js';

const check = (css, expected) => () => assertEqual(windowBackgroundIsTranslucent(css), expected);

export const tests = {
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
