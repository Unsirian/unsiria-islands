import {assertEqual} from './assert.js';
import {islandOrder, indicatorOrder} from '../unsiria-islands@unsiria/lib/islandOrder.js';

export const tests = {
    'default GNOME order': () => assertEqual(
        islandOrder(['clock', 'right', 'right', 'quick']), [3, 0, 1, 2]),
    'left icons stay first, tray last': () => assertEqual(
        islandOrder(['left', 'clock', 'tray', 'right', 'quick', 'tray']), [0, 4, 1, 3, 2, 5]),
    'already ordered': () => assertEqual(islandOrder(['quick', 'clock', 'tray']), [0, 1, 2]),
    'empty': () => assertEqual(islandOrder([]), []),
    'indicators: power, network, sound first': () => assertEqual(
        indicatorOrder(['_camera', '_network', '_bluetooth', '_volumeOutput', '_system']),
        ['_system', '_network', '_volumeOutput', '_camera', '_bluetooth']),
    'indicators: missing ones skipped': () => assertEqual(
        indicatorOrder(['_camera', '_system']), ['_system', '_camera']),
};
