import {assertEqual} from './assert.js';
import {configFor, screens, twinMode, wantsVariable} from '../unsiria-islands@unsiria/lib/refreshRate.js';

const FIXED = '3440x1440@359.977';
const VARIABLE = `${FIXED}+vrr`;
const mode = (id, current = false) => [id, 3440, 1440, 359.977, 1, [1], current ? {'is-current': true} : {}];
const spec = ['DP-1', 'CND', 'MPG 341QR X36', '0x01010101'];
// GetCurrentState of an HDR screen at a variable rate, unpacked.
const hdrScreen = (current = VARIABLE) => [7,
    [[spec, [mode(FIXED, current === FIXED), mode(VARIABLE, current === VARIABLE), mode('1920x1080@60.000')],
        {'color-mode': 1, 'rgb-range': 1, 'min-refresh-rate': 120}]],
    [[0, 0, 1, 0, true, [spec], {}]],
    {'layout-mode': 1, 'supports-changing-layout-mode': true}];

export const tests = {
    'never: fixed': () => assertEqual(wantsVariable('never', true), false),
    'always: variable': () => assertEqual(wantsVariable('always', false), true),
    'fullscreen: variable under a fullscreen app only': () => assertEqual(
        [wantsVariable('fullscreen', true), wantsVariable('fullscreen', false)], [true, false]),

    'twin of a variable mode': () => assertEqual(twinMode(VARIABLE, [FIXED, VARIABLE], false), FIXED),
    'twin of a fixed mode': () => assertEqual(twinMode(FIXED, [FIXED, VARIABLE], true), VARIABLE),
    'same mode wanted': () => assertEqual(twinMode(FIXED, [FIXED, VARIABLE], false), FIXED),
    'screen without VRR keeps its mode': () => assertEqual(twinMode(FIXED, [FIXED], true), FIXED),

    'screens and their current mode': () => assertEqual(screens(hdrScreen()),
        [{connector: 'DP-1', modeId: VARIABLE, modeIds: [FIXED, VARIABLE, '1920x1080@60.000']}]),

    'nothing to apply when every screen runs the mode wanted': () => assertEqual(
        configFor(hdrScreen(), screen => screen.modeId), null),
    'new mode, with HDR, place and layout kept': () => assertEqual(
        configFor(hdrScreen(), () => FIXED),
        {logicalMonitors: [[0, 0, 1, 0, true, [['DP-1', FIXED, {colorMode: 1, rgbRange: 1}]]]],
            properties: {layoutMode: 1}}),
    'a screen lent to a VR headset stays lent': () => {
        const state = hdrScreen();
        const headset = ['HDMI-1', 'VAL', 'Index', '1'];
        state[1].push([headset, [mode('2880x1600@90.000', true)], {'is-for-lease': true}]);
        assertEqual(configFor(state, () => FIXED).properties.forLease, [headset]);
    },
};
