// Met le fond d'écran flouté (déposé par l'extension Unsiria Islands) derrière l'écran de
// connexion, dans les styles sombre et clair du thème de GNOME Shell : remplace la règle du
// fond gris, puis ajoute à la fin les couleurs Unsiria des boutons de l'écran de connexion.
// Lancé en root par connexion.sh puis par pacman après chaque mise à jour de GNOME Shell.
// Ne fait jamais échouer une mise à jour : en cas de doute, le thème reste tel quel.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const THEME = GLib.getenv('UNSIRIA_THEME') ?? '/usr/share/gnome-shell/gnome-shell-theme.gresource';
const LIB = GLib.getenv('UNSIRIA_LIB') ?? '/usr/local/lib/unsiria';
const PREFIX = '/org/gnome/shell/theme/';
const STYLES = ['gnome-shell-dark.css', 'gnome-shell-light.css'];
const MARKER = '/* unsiria-connexion */';
const RULE = '#lockDialogGroup { background-color: #24273a; ' +
    'background-image: url("file:///var/lib/unsiria-connexion/fond.jpg"); ' +
    `background-size: cover; } ${MARKER}`;

// Boutons ronds (accessibilité, session, annuler…), « Absent de la liste ? » et la ligne du compte :
// transparents sur le fond flouté, voile clair au survol. Ils restent lisibles sur n'importe quel écran
// et n'importe quel fond ; le compte choisi garde un contour blanc discret à la place du bleu de GNOME.
// Encart du mot de passe : voile clair, contour bleu quand on écrit.
const ITEM = '.login-dialog-user-list-view .login-dialog-user-list .login-dialog-user-list-item';
const BUTTONS = ['a11y-button', 'cancel-button', 'switch-user-button', 'login-dialog-auth-menu-button',
    'login-dialog-session-list-button'].map(name => `.login-dialog-button.${name}`)
    .concat('.login-dialog-not-listed-button', ITEM);
const buttons = states => BUTTONS.flatMap(button => states.map(state => button + state)).join(', ');
const ENTRY = '.login-dialog .login-dialog-prompt-entry';
const LOGIN_RULES = [
    `/* Couleurs Unsiria de l'écran de connexion */ ${MARKER}`,
    `${buttons(['', ':focus'])} { color: #fafafb; background-color: transparent; }`,
    `${buttons([':insensitive'])} { color: rgba(250, 250, 251, 0.5); background-color: transparent; }`,
    `${buttons([':hover', ':focus:hover'])} { color: #fafafb; background-color: rgba(250, 250, 251, 0.1); }`,
    `${buttons([':active', ':active:hover', ':active:focus', ':checked', ':checked:hover', ':checked:active',
        ':selected', ':selected:hover', ':selected:focus'])} { color: #fafafb; background-color: rgba(250, 250, 251, 0.16); }`,
    `${ITEM}:selected, ${ITEM}:selected:focus { background-color: transparent; }`,
    // GDM sélectionne et donne le focus au compte survolé : le voile doit gagner sur la règle du dessus.
    `${ITEM}:selected:focus:hover, ${ITEM}:selected:hover, ${ITEM}:focus:hover { background-color: rgba(250, 250, 251, 0.1); }`,
    `${ITEM}:selected, ${ITEM}:focus { box-shadow: inset 0 0 0 2px rgba(250, 250, 251, 0.3) !important; }`,
    `${ENTRY} { color: #fafafb; background-color: rgba(250, 250, 251, 0.1); }`,
    `${ENTRY}:hover { color: #fafafb; background-color: rgba(250, 250, 251, 0.13); }`,
    `${ENTRY}:focus { color: #fafafb; background-color: rgba(250, 250, 251, 0.13); box-shadow: inset 0 0 0 2px #8aadf4 !important; }`,
    `${ENTRY}:insensitive { color: rgba(250, 250, 251, 0.5); background-color: rgba(250, 250, 251, 0.06); }`,
].join('\n');

// Tous les fichiers du thème, chemins relatifs au préfixe.
function list(resource, dir = '') {
    return resource.enumerate_children(PREFIX + dir, 0).flatMap(name =>
        name.endsWith('/') ? list(resource, dir + name) : [dir + name]);
}

function run(argv) {
    const proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDERR_PIPE);
    const [, , stderr] = proc.communicate_utf8(null, null);
    if (!proc.get_successful())
        throw new Error(`${argv[0]} : ${stderr.trim()}`);
}

const xml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const styles = resource => STYLES.map(name =>
    new TextDecoder().decode(resource.lookup_data(PREFIX + name, 0).toArray()));

// Style d'origine → style Unsiria, ou null si la règle du fond n'y est pas.
function withUnsiria(css) {
    const updated = css.replace(/#lockDialogGroup\s*\{[^}]*\}/, RULE);
    return updated === css ? null : `${updated}\n${LOGIN_RULES}\n`;
}

function apply() {
    const current = Gio.Resource.load(THEME);
    const currentStyles = styles(current);
    const backup = `${LIB}/gnome-shell-theme.gresource.origine`;
    // Déjà modifié, peut-être par une version précédente de ce script : on repart de l'original.
    const installed = currentStyles.some(css => css.includes(MARKER));
    const resource = installed ? Gio.Resource.load(backup) : current;
    const updated = styles(resource).map(withUnsiria);
    if (updated.includes(null))
        return 'règle du fond introuvable dans cette version de GNOME, thème laissé tel quel';
    if (updated.every((css, i) => css === currentStyles[i]))
        return 'déjà en place';
    const read = name => resource.lookup_data(PREFIX + name, 0).toArray();

    const dir = GLib.dir_make_tmp('unsiria-connexion-XXXXXX');
    try {
        const files = list(resource);
        for (const name of files) {
            const path = `${dir}/${name}`;
            GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
            const style = STYLES.indexOf(name);
            GLib.file_set_contents(path, style >= 0 ? updated[style] : read(name));
        }
        GLib.file_set_contents(`${dir}/theme.gresource.xml`,
            `<?xml version="1.0" encoding="UTF-8"?>\n<gresources><gresource prefix="${PREFIX.slice(0, -1)}">\n` +
            `${files.map(name => `<file>${xml(name)}</file>`).join('\n')}\n</gresource></gresources>\n`);
        const tmp = `${THEME}.unsiria-tmp`;
        run(['glib-compile-resources', `--sourcedir=${dir}`, `--target=${tmp}`, `${dir}/theme.gresource.xml`]);
        GLib.chmod(tmp, 0o644);   // lisible par l'écran de connexion et la session, quel que soit l'umask
        if (!installed) {
            Gio.File.new_for_path(THEME).copy(Gio.File.new_for_path(backup),
                Gio.FileCopyFlags.OVERWRITE, null, null);
        }
        Gio.File.new_for_path(tmp).move(Gio.File.new_for_path(THEME), Gio.FileCopyFlags.OVERWRITE, null, null);
        return 'fond flouté mis en place';
    } finally {
        run(['rm', '-rf', dir]);
    }
}

try {
    print(`Écran de connexion : ${apply()}.`);
} catch (e) {
    print(`Écran de connexion : thème laissé tel quel (${e.message}).`);
}
