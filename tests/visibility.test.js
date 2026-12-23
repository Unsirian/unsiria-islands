import {assertEqual} from './assert.js';
import {shouldShow} from '../unsiria-islands@unsiria/lib/visibility.js';

const base = {covered: false, hovered: false, menuOpen: false, inOverview: false};

export const tests = {
    'covered hides': () => assertEqual(shouldShow({...base, covered: true}), false),
    'uncovered shows': () => assertEqual(shouldShow(base), true),
    'menu open keeps visible': () => assertEqual(shouldShow({...base, covered: true, menuOpen: true}), true),
    'hover keeps visible': () => assertEqual(shouldShow({...base, covered: true, hovered: true}), true),
    'something that must stay in sight keeps it visible': () => assertEqual(
        shouldShow({...base, covered: true, pinned: true}), true),
    'overview shows even when covered': () => assertEqual(
        shouldShow({...base, inOverview: true, covered: true}), true),
};
