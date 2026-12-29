// The buttons the install offers, in their order in the menu. Settings and Power Off are not
// listed: they always have their place, at the right end.
export const BUTTONS = [
    'network', 'bluetooth', 'power-mode', 'airplane-mode', 'do-not-disturb', 'caffeine',
    'night-light', 'screenshot', 'lock', 'keyboard-backlight', 'auto-rotate',
];

const MIN_COLUMNS = 3;
// The most that fits in a single row.
const ROW = 4;
const MAX_COLUMNS = 6;

// Two rows of round buttons, wider rather than taller as `count` grows (Settings and Power Off
// not counted): Settings ends the first row, Power Off the last one. When a single row is
// enough, both end it.
// `ends`: those of these two that are there (no Settings on the login and lock screens).
// Returns the number of columns and the cells in reading order: the index of a button,
// 'settings', 'power', or {gap: number of empty cells}.
export function buttonGrid(count, ends = ['settings', 'power']) {
    const buttons = Array.from({length: count}, (_, index) => index);
    const single = count + ends.length <= ROW;
    const columns = single ? ROW : Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, Math.ceil(count / 2) + 1));
    const row = (part, last) => {
        const gap = columns - part.length - last.length;
        return [...part, ...gap > 0 ? [{gap}] : [], ...last];
    };
    if (single)
        return {columns, cells: row(buttons, ends)};

    const perRow = columns - 1;
    const rows = Math.max(2, Math.ceil(count / perRow));
    const cells = [];
    for (let i = 0; i < rows; i++) {
        const last = i === 0 ? 'settings' : i === rows - 1 ? 'power' : null;
        cells.push(...row(buttons.slice(i * perRow, (i + 1) * perRow), ends.filter(end => end === last)));
    }
    return {columns, cells};
}
