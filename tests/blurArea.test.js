import {assertEqual} from './assert.js';
import {capacity, downscale, reducedArea, refreshGroup, visibleArea} from '../unsiria-islands@unsiria/lib/blurArea.js';

const SCREEN = {width: 3440, height: 1440};
// Repaint margin, then three blurs: A and B overlap, so do B and C, but not A and C.
const MARGIN = 4;
const A = {x: 0, y: 0, width: 400, height: 300};
const B = {x: 300, y: 200, width: 400, height: 300};
const C = {x: 650, y: 450, width: 400, height: 300};
const FAR = {x: 2000, y: 900, width: 400, height: 300};

export const tests = {
    'reduced area: starts on the grid of the screen and covers the whole area': () => assertEqual(
        reducedArea({x: 603, y: 421, width: 700, height: 500}, 4),
        {x: 600, y: 420, width: 176, height: 126}),
    'reduced area already on the grid: nothing added': () => assertEqual(
        reducedArea({x: 600, y: 420, width: 700, height: 500}, 4),
        {x: 600, y: 420, width: 175, height: 125}),
    'area fully on screen: expanded to whole pixels': () => assertEqual(
        visibleArea({x: 100.4, y: 50.6, width: 400, height: 300}, SCREEN),
        {x: 100, y: 50, width: 401, height: 301}),
    'area overflowing at the top left: only the visible part': () => assertEqual(
        visibleArea({x: -8, y: -5, width: 700, height: 420}, SCREEN),
        {x: 0, y: 0, width: 692, height: 415}),
    'area overflowing at the bottom right': () => assertEqual(
        visibleArea({x: 3000, y: 1000, width: 700, height: 600}, SCREEN),
        {x: 3000, y: 1000, width: 440, height: 440}),
    'area off screen: nothing': () => assertEqual(
        visibleArea({x: 3440, y: 100, width: 700, height: 600}, SCREEN), null),
    'empty area: nothing': () => assertEqual(
        visibleArea({x: 100, y: 100, width: 0, height: 600}, SCREEN), null),

    'large area: blurred at a quarter of its size': () => assertEqual(downscale(800, 600), 4),
    'narrow area: blurred at half its size': () => assertEqual(downscale(700, 40), 2),

    'working buffer: in steps of 256 pixels': () => assertEqual(capacity(700, 0), 768),
    'working buffer already large enough: kept': () => assertEqual(capacity(700, 1024), 1024),
    'working buffer too small: grown': () => assertEqual(capacity(1025, 1024), 1280),

    'lone blur: refreshed alone': () => assertEqual(refreshGroup([1], [A, FAR], MARGIN), [1]),
    'overlapping blurs: refreshed together': () => assertEqual(refreshGroup([0], [A, B, FAR], MARGIN), [0, 1]),
    'step by step': () => assertEqual(refreshGroup([0], [A, B, C], MARGIN), [0, 1, 2]),
    'asked twice: refreshed once': () => assertEqual(refreshGroup([0, 0], [A, FAR], MARGIN), [0]),
    'side-by-side windows: the repaint spills over, refreshed together': () => assertEqual(
        refreshGroup([0], [A, {x: 400, y: 0, width: 400, height: 300}], MARGIN), [0, 1]),
    'blur that is not shown: left alone': () => assertEqual(refreshGroup([0], [A, null, B], MARGIN), [0, 2]),
};
