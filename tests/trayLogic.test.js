import {assertEqual} from './assert.js';
import {parseItemId, itemKey, choosePixmap, appIndicatorPresent, itemName} from '../unsiria-islands@unsiria/lib/trayLogic.js';

const px = n => [n, n, new Uint8Array(n * n * 4)];

export const tests = {
    'name: the title first': () => assertEqual(
        itemName({Title: 'Steam', ToolTip: ['', [], 'Steam tooltip', ''], Id: 'steam'}), 'Steam'),
    'name: else the tooltip title': () => assertEqual(
        itemName({Title: '  ', ToolTip: ['', [], 'Discord', 'text'], Id: 'discord'}), 'Discord'),
    'name: else the id': () => assertEqual(itemName({Id: 'nextcloud'}), 'nextcloud'),
    'name: nothing usable': () => assertEqual(itemName({Title: 3, ToolTip: 'x'}), ''),
    'name: no properties': () => assertEqual(itemName(null), ''),
    'path form uses the sender': () => assertEqual(
        parseItemId('/org/ayatana/NotificationItem/steam', ':1.42'),
        {busName: ':1.42', path: '/org/ayatana/NotificationItem/steam'}),
    'name form uses the default path': () => assertEqual(
        parseItemId('org.kde.StatusNotifierItem-4077-1', ':1.42'),
        {busName: 'org.kde.StatusNotifierItem-4077-1', path: '/StatusNotifierItem'}),
    'unique name form': () => assertEqual(
        parseItemId(':1.42', ':1.42'), {busName: ':1.42', path: '/StatusNotifierItem'}),
    'bus name followed by a path': () => assertEqual(
        parseItemId(':1.42/org/ayatana/NotificationItem/x', ':1.99'),
        {busName: ':1.42', path: '/org/ayatana/NotificationItem/x'}),
    'key': () => assertEqual(
        itemKey({busName: ':1.42', path: '/StatusNotifierItem'}), ':1.42/StatusNotifierItem'),
    'smallest pixmap that covers the size': () => assertEqual(
        choosePixmap([px(48), px(16), px(24), px(22)], 22)[0], 22),
    'scale 2 asks for 32: next size up': () => assertEqual(
        choosePixmap([px(16), px(24), px(48)], 32)[0], 48),
    'none big enough: the largest': () => assertEqual(choosePixmap([px(16), px(24)], 64)[0], 24),
    'wrong byte count ignored': () => assertEqual(
        choosePixmap([[32, 32, new Uint8Array(7)], px(16)], 32)[0], 16),
    'zero size ignored': () => assertEqual(choosePixmap([[0, 0, new Uint8Array(0)]], 16), null),
    'empty list': () => assertEqual(choosePixmap([], 16), null),
    'malformed entries ignored': () => assertEqual(
        choosePixmap([null, [16], 'x', [16, 16, null], px(24)], 16)[0], 24),
    'not a list': () => assertEqual(choosePixmap('nope', 16), null),
    'appindicator active': () => assertEqual(
        appIndicatorPresent([{uuid: 'appindicatorsupport@rgcjonas.gmail.com', busy: true}]), true),
    'ubuntu flavour': () => assertEqual(
        appIndicatorPresent([{uuid: 'ubuntu-appindicators@ubuntu.com', busy: true}]), true),
    'installed but off': () => assertEqual(
        appIndicatorPresent([{uuid: 'appindicatorsupport@rgcjonas.gmail.com', busy: false}]), false),
    'other extensions': () => assertEqual(appIndicatorPresent([{uuid: 'x@y', busy: true}]), false),
};
