// Background color that GNOME's style engine (St) gives to the login screen elements, for a
// given stylesheet. Usage: gjs -m tests/login-colors.js style.css
import Gio from 'gi://Gio';
import St from 'gi://St';

const theme = new St.Theme();
theme.load_stylesheet(Gio.File.new_for_path(ARGV[0]));
const context = new St.ThemeContext();
context.set_theme(theme);
const node = (parent, cls, pseudo = null) =>
    St.ThemeNode.new(context, parent, theme, St.Widget.$gtype, null, cls, pseudo, '');
const hex = c => `#${[c.red, c.green, c.blue].map(v => v.toString(16).padStart(2, '0')).join('')} ${c.alpha}`;
const color = n => {
    const c = n.get_background_color();
    return c.alpha === 0 ? 'transparent' : hex(c);
};
const text = n => hex(n.get_foreground_color());

const dialog = node(context.get_root_node(), 'login-dialog');
const list = node(node(dialog, 'login-dialog-user-list-view'), 'login-dialog-user-list');
print(`accessibility: ${color(node(dialog, 'login-dialog-button a11y-button'))}`);
print(`not listed: ${color(node(dialog, 'login-dialog-not-listed-button'))}`);
print(`account: ${color(node(list, 'login-dialog-user-list-item'))}`);
const selected = node(list, 'login-dialog-user-list-item', 'selected');
print(`selected account: ${color(selected)}`);
print(`focused account: ${color(node(list, 'login-dialog-user-list-item', 'focus'))}`);
// GDM marks the hovered account as selected and gives it the focus (loginDialog.js).
print(`hovered account: ${color(node(list, 'login-dialog-user-list-item', 'selected focus hover'))}`);
const outline = n => {
    const ring = n.get_box_shadow()?.color;
    return ring ? hex(ring) : 'none';
};
print(`account outline: ${outline(node(list, 'login-dialog-user-list-item'))}`);
print(`selected account outline: ${outline(selected)}`);
print(`password: ${color(node(dialog, 'login-dialog-prompt-entry'))}`);

// Menus, cards, popups and status colors that GNOME draws on the login and lock screens.
const root = context.get_root_node();
const menu = node(root, 'popup-menu-content');
print(`menu: ${color(menu)} text ${text(menu)}`);
print(`menu item hover: ${color(node(menu, 'popup-menu-item', 'hover'))}`);
print(`toggle: ${color(node(menu, 'quick-toggle'))}`);
const checked = node(menu, 'quick-toggle', 'checked');
print(`checked toggle: ${color(checked)} text ${text(checked)}`);
print(`card: ${color(node(menu, 'message'))}`);
print(`popup: ${color(node(root, 'osd-window'))}`);
print(`error: ${color(node(root, 'destructive-action'))}`);
print(`warning: ${text(node(root, 'warning'))}`);
print(`recording: ${color(node(root, 'screen-recording'))}`);
print(`lightbox: ${color(node(root, 'lightbox'))}`);
print(`menu shadow: ${outline(menu)}`);
const level = node(node(root, 'osd-window'), 'level');
print(`volume level: ${hex(level.lookup_color('-barlevel-active-background-color', false)[1])}`);
const buttons = node(node(root, 'modal-dialog'), 'modal-dialog-button-box');
const main = node(buttons, 'modal-dialog-button', 'default');
print(`main dialog button: ${color(main)} text ${text(main)}`);
