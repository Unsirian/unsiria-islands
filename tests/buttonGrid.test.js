import {assertEqual} from './assert.js';
import {BUTTONS, buttonGrid} from '../unsiria-islands@unsiria/lib/buttonGrid.js';

const show = count => {
    const {columns, cells} = buttonGrid(count);
    return `${columns}: ${cells.map(cell => cell.gap ? `-${cell.gap}` : cell).join(' ')}`;
};

export const tests = {
    'Settings ends the first row, Power Off the last': () =>
        assertEqual(show(6), '4: 0 1 2 settings 3 4 5 power'),
    'a gap keeps Power Off at the right end': () =>
        assertEqual(show(5), '4: 0 1 2 settings 3 4 -1 power'),
    'four buttons fill two rows': () => assertEqual(show(4), '3: 0 1 settings 2 3 power'),
    'few buttons fit in one row': () => assertEqual(show(2), '4: 0 1 settings power'),
    'no button at all': () => assertEqual(show(0), '4: -2 settings power'),
    'the menu widens before it gets taller': () =>
        assertEqual(show(10), '6: 0 1 2 3 4 settings 5 6 7 8 9 power'),
    'a third row when two are full': () =>
        assertEqual(show(12), '6: 0 1 2 3 4 settings 5 6 7 8 9 -1 10 11 -3 power'),
    'every row is full, whatever the count': () => {
        for (let count = 0; count <= 20; count++) {
            const {columns, cells} = buttonGrid(count);
            const width = cells.reduce((sum, cell) => sum + (cell.gap ?? 1), 0);
            assertEqual(width % columns, 0);
            assertEqual(cells.at(-1), 'power');
            assertEqual(cells.filter(cell => typeof cell === 'number').length, count);
        }
    },
    'without Settings (login screen), Power Off stays at the right end': () => {
        const cells = count => buttonGrid(count, ['power']).cells.map(cell => cell.gap ? `-${cell.gap}` : cell).join(' ');
        assertEqual(cells(2), '0 1 -1 power');
        assertEqual(cells(3), '0 1 2 power');
        assertEqual(cells(5), '0 1 2 -1 3 4 -1 power');
    },
    'every button has its own name': () => assertEqual(new Set(BUTTONS).size, BUTTONS.length),
};
