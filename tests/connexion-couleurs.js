// Couleur de fond que le moteur de styles de GNOME (St) donne aux éléments de l'écran de
// connexion, pour une feuille de style donnée. Usage : gjs -m tests/connexion-couleurs.js style.css
import Gio from 'gi://Gio';
import St from 'gi://St';

const theme = new St.Theme();
theme.load_stylesheet(Gio.File.new_for_path(ARGV[0]));
const context = new St.ThemeContext();
context.set_theme(theme);
const node = (parent, cls, pseudo = null) =>
    St.ThemeNode.new(context, parent, theme, St.Widget.$gtype, null, cls, pseudo, '');
const color = n => {
    const c = n.get_background_color();
    return c.alpha === 0 ? 'transparent'
        : `#${[c.red, c.green, c.blue].map(v => v.toString(16).padStart(2, '0')).join('')} ${c.alpha}`;
};

const dialog = node(context.get_root_node(), 'login-dialog');
const list = node(node(dialog, 'login-dialog-user-list-view'), 'login-dialog-user-list');
print(`accessibilité : ${color(node(dialog, 'login-dialog-button a11y-button'))}`);
print(`absent de la liste : ${color(node(dialog, 'login-dialog-not-listed-button'))}`);
print(`compte : ${color(node(list, 'login-dialog-user-list-item'))}`);
const selected = node(list, 'login-dialog-user-list-item', 'selected');
print(`compte sélectionné : ${color(selected)}`);
print(`compte avec le focus : ${color(node(list, 'login-dialog-user-list-item', 'focus'))}`);
// GDM marque le compte survolé comme sélectionné et lui donne le focus (loginDialog.js).
print(`compte survolé : ${color(node(list, 'login-dialog-user-list-item', 'selected focus hover'))}`);
const ring = selected.get_box_shadow()?.color;
print(`contour du compte : ${ring ? `#${[ring.red, ring.green, ring.blue].map(v => v.toString(16).padStart(2, '0')).join('')} ${ring.alpha}` : 'aucun'}`);
print(`mot de passe : ${color(node(dialog, 'login-dialog-prompt-entry'))}`);
