import {assertEqual} from './assert.js';
import {rectsOverlap, anyWindowCovers} from '../unsiria-islands@unsiria/lib/overlap.js';

const dock = {x: 700, y: 1000, width: 500, height: 64};
const maximized = {x: 0, y: 0, width: 1920, height: 1080};

export const tests = {
    'disjoint': () => assertEqual(
        rectsOverlap({x: 0, y: 0, width: 10, height: 10}, {x: 20, y: 20, width: 5, height: 5}), false),
    'touching edges': () => assertEqual(
        rectsOverlap({x: 0, y: 0, width: 10, height: 10}, {x: 10, y: 0, width: 10, height: 10}), false),
    'maximized covers dock': () => assertEqual(
        anyWindowCovers(dock, [{rect: maximized, minimized: false, fullscreen: false}]), true),
    'minimized ignored': () => assertEqual(
        anyWindowCovers(dock, [{rect: maximized, minimized: true, fullscreen: false}]), false),
    'fullscreen hides': () => assertEqual(
        anyWindowCovers(dock, [{rect: {x: 0, y: 0, width: 100, height: 100}, minimized: false, fullscreen: true}]), true),
    'no windows': () => assertEqual(anyWindowCovers(dock, []), false),
};
