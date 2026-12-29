import {consoleModes} from '../login/consoleMode.js';
import {assertEqual} from './assert.js';

const mode = (width, height, rate, props = {}) => [`${width}x${height}@${rate}`, width, height, rate, 1, [1], props];
const screen = (connector, ...modes) => [[connector, 'CND', 'MPG', '0x01'], modes, {}];
const state = (screens, used = screens.map(([[connector]]) => connector)) =>
    [7, screens, used.map(connector => [0, 0, 1, 0, true, [[connector, 'CND', 'MPG', '0x01']], {}]), {}];
const usual = mode(3440, 1440, 59.973, {'is-preferred': true});
const fast = mode(3440, 1440, 359.977, {'is-current': true});
const options = (...args) => consoleModes(...args).join(' ');

export const tests = {
    'console in the mode of the desktop, rate rounded as the kernel does': () =>
        assertEqual(options(state([screen('DP-1', usual, fast)]), ['DP-1', 'HDMI-A-1']), 'video=DP-1:3440x1440@360'),
    'screen in its default mode: nothing to ask': () =>
        assertEqual(options(state([screen('DP-1', mode(1920, 1080, 60, {'is-preferred': true, 'is-current': true}))]), ['DP-1']), ''),
    'HDMI: the kernel has another name for it': () =>
        assertEqual(options(state([screen('HDMI-1', usual, fast)]), ['DP-1', 'HDMI-A-1']), 'video=HDMI-A-1:3440x1440@360'),
    'connector unknown to the kernel: left alone': () =>
        assertEqual(options(state([screen('Meta-0', usual, fast)]), ['DP-1']), ''),
    'screen switched off: left alone': () =>
        assertEqual(options(state([screen('DP-1', usual, fast)], []), ['DP-1']), ''),
    'one option per screen': () =>
        assertEqual(options(state([screen('DP-1', usual, fast), screen('DP-2', usual, fast)]), ['DP-1', 'DP-2']),
            'video=DP-1:3440x1440@360 video=DP-2:3440x1440@360'),
};
