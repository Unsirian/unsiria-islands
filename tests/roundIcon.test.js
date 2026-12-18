import {assertEqual} from './assert.js';
import {analyze, placeLogo, composeRound, RADIUS_RATIO} from '../unsiria-islands@unsiria/lib/roundIcon.js';

// `size`×`size` RGBA image; paint(x, y) returns [r, g, b, a].
function image(size, paint) {
    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++)
            pixels.set(paint(x, y), (y * size + x) * 4);
    }
    return {pixels, width: size, height: size, rowstride: size * 4, channels: 4};
}

const at = (out, size, x, y) => Array.from(out.slice((y * size + x) * 4, (y * size + x) * 4 + 4));

export const tests = {
    'full tile: cut into a circle': () => {
        const result = analyze(image(64, () => [200, 50, 50, 255]));
        assertEqual(result.tile, true);
        assertEqual(JSON.stringify(result.bbox), JSON.stringify({x: 0, y: 0, width: 64, height: 64}));
    },
    'rounded-corner tile with a transparent margin': () => {
        const inside = (x, y) => x >= 8 && x < 56 && y >= 8 && y < 56 &&
            !((x < 14 || x >= 50) && (y < 14 || y >= 50));
        const result = analyze(image(64, (x, y) => inside(x, y) ? [80, 80, 200, 255] : [0, 0, 0, 0]));
        assertEqual(result.tile, true);
        assertEqual(JSON.stringify(result.bbox), JSON.stringify({x: 8, y: 8, width: 48, height: 48}));
    },
    'logo with no background: placed on a disc': () => {
        const cross = (x, y) => (Math.abs(x - 32) < 4 || Math.abs(y - 32) < 4) && x > 10 && x < 54 && y > 10 && y < 54;
        const result = analyze(image(64, (x, y) => cross(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 0]));
        assertEqual(result.tile, false);
    },
    'empty image: nothing to do': () =>
        assertEqual(analyze(image(16, () => [0, 0, 0, 0])), null),
    'image without transparency: tile': () => {
        const pixels = new Uint8Array(16 * 16 * 3).fill(120);
        assertEqual(analyze({pixels, width: 16, height: 16, rowstride: 48, channels: 3}).tile, true);
    },
    'dark logo: light disc, light logo: dark disc': () => {
        const blob = color => image(32, (x, y) => Math.abs(x - 16) < 5 && Math.abs(y - 16) < 5 ? color : [0, 0, 0, 0]);
        const dark = analyze(blob([10, 10, 10, 255])).plate;
        const light = analyze(blob([250, 250, 250, 255])).plate;
        assertEqual(dark[0] > 150, true);
        assertEqual(light[0] < 100, true);
    },
    'logo centered, longest side at 62 % of the disc': () => {
        const place = placeLogo(100, 50, 256);
        const diameter = 2 * RADIUS_RATIO * 256;
        assertEqual(Math.round(place.width), Math.round(0.62 * diameter));
        assertEqual(Math.round(place.x + place.width / 2), 128);
        assertEqual(Math.round(place.y + place.height / 2), 128);
    },
    'disc: transparent corners, center in the tile color': () => {
        const size = 64;
        const layer = {...image(size, () => [10, 200, 30, 255]), x: 0, y: 0};
        const out = composeRound(size, layer, null);
        assertEqual(at(out, size, 0, 0)[3], 0);
        assertEqual(JSON.stringify(at(out, size, 32, 32)), JSON.stringify([10, 200, 30, 255]));
    },
    'background disc around the logo': () => {
        const size = 64;
        const layer = {...image(4, () => [255, 255, 255, 255]), x: 30, y: 30};
        const out = composeRound(size, layer, [54, 58, 79]);
        assertEqual(JSON.stringify(at(out, size, 20, 32)), JSON.stringify([54, 58, 79, 255]));
        assertEqual(JSON.stringify(at(out, size, 31, 31)), JSON.stringify([255, 255, 255, 255]));
        assertEqual(at(out, size, 2, 2)[3], 0);
    },
};
