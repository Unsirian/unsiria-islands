// Puts the blurred wallpaper (written by the Unsiria Islands extension) behind the login
// screen, in the dark and light styles of the GNOME Shell theme: replaces the gray background
// rule, then appends the Unsiria colors of the login screen buttons.
// Run as root by login.sh, then by pacman after each GNOME Shell update.
// Never makes an update fail: when in doubt, the theme is left as it is.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const THEME = GLib.getenv('UNSIRIA_THEME') ?? '/usr/share/gnome-shell/gnome-shell-theme.gresource';
const LIB = GLib.getenv('UNSIRIA_LIB') ?? '/usr/local/lib/unsiria';
const PREFIX = '/org/gnome/shell/theme/';
const STYLES = ['gnome-shell-dark.css', 'gnome-shell-light.css'];
const MARKER = '/* unsiria-login */';
const RULE = '#lockDialogGroup { background-color: #24273a; ' +
    'background-image: url("file:///var/lib/unsiria-login/background.jpg"); ' +
    `background-size: cover; } ${MARKER}`;

// Round buttons (accessibility, session, cancel…), "Not listed?" and the account row:
// transparent over the blurred background, light veil on hover. They stay readable on any
// screen and any wallpaper. The account always shows a subtle white outline, brighter once
// selected, instead of GNOME's blue. Password entry: light veil, blue outline while typing.
const ITEM = '.login-dialog-user-list-view .login-dialog-user-list .login-dialog-user-list-item';
const BUTTONS = ['a11y-button', 'cancel-button', 'switch-user-button', 'login-dialog-auth-menu-button',
    'login-dialog-session-list-button'].map(name => `.login-dialog-button.${name}`)
    .concat('.login-dialog-not-listed-button', ITEM);
const buttons = states => BUTTONS.flatMap(button => states.map(state => button + state)).join(', ');
const ENTRY = '.login-dialog .login-dialog-prompt-entry';
// GNOME draws an inner outline only over a border or a background that is not fully
// transparent: outside hover, the account gets a background too faint to see (1/255).
const FAINT = 'rgba(250, 250, 251, 0.005)';
const LOGIN_RULES = [
    `/* Unsiria colors of the login screen */ ${MARKER}`,
    `${buttons(['', ':focus'])} { color: #fafafb; background-color: transparent; }`,
    `${buttons([':insensitive'])} { color: rgba(250, 250, 251, 0.5); background-color: transparent; }`,
    `${buttons([':hover', ':focus:hover'])} { color: #fafafb; background-color: rgba(250, 250, 251, 0.1); }`,
    `${buttons([':active', ':active:hover', ':active:focus', ':checked', ':checked:hover', ':checked:active',
        ':selected', ':selected:hover', ':selected:focus'])} { color: #fafafb; background-color: rgba(250, 250, 251, 0.16); }`,
    `${ITEM}, ${ITEM}:focus, ${ITEM}:selected, ${ITEM}:selected:focus { background-color: ${FAINT}; }`,
    // GDM selects and focuses the hovered account: the veil must win over the rule above.
    `${ITEM}:selected:focus:hover, ${ITEM}:selected:hover, ${ITEM}:focus:hover { background-color: rgba(250, 250, 251, 0.1); }`,
    `${ITEM} { box-shadow: inset 0 0 0 2px rgba(250, 250, 251, 0.3); }`,
    `${ITEM}:selected, ${ITEM}:focus { box-shadow: inset 0 0 0 2px rgba(250, 250, 251, 0.5) !important; }`,
    `${ENTRY} { color: #fafafb; background-color: rgba(250, 250, 251, 0.1); }`,
    `${ENTRY}:hover { color: #fafafb; background-color: rgba(250, 250, 251, 0.13); }`,
    `${ENTRY}:focus { color: #fafafb; background-color: rgba(250, 250, 251, 0.13); box-shadow: inset 0 0 0 2px #8aadf4 !important; }`,
    `${ENTRY}:insensitive { color: rgba(250, 250, 251, 0.5); background-color: rgba(250, 250, 251, 0.06); }`,
].join('\n');

// Every file of the theme, paths relative to the prefix.
function list(resource, dir = '') {
    return resource.enumerate_children(PREFIX + dir, 0).flatMap(name =>
        name.endsWith('/') ? list(resource, dir + name) : [dir + name]);
}

function run(argv) {
    const proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDERR_PIPE);
    const [, , stderr] = proc.communicate_utf8(null, null);
    if (!proc.get_successful())
        throw new Error(`${argv[0]}: ${stderr.trim()}`);
}

const xml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const styles = resource => STYLES.map(name =>
    new TextDecoder().decode(resource.lookup_data(PREFIX + name, 0).toArray()));

// Original style → Unsiria style, or null if the background rule is not in it.
function withUnsiria(css) {
    const updated = css.replace(/#lockDialogGroup\s*\{[^}]*\}/, RULE);
    return updated === css ? null : `${updated}\n${LOGIN_RULES}\n`;
}

function apply() {
    const current = Gio.Resource.load(THEME);
    const currentStyles = styles(current);
    const backup = `${LIB}/gnome-shell-theme.gresource.orig`;
    // Already patched, maybe by an earlier version of this script: start again from the original.
    const installed = currentStyles.some(css => css.includes(MARKER));
    const resource = installed ? Gio.Resource.load(backup) : current;
    const updated = styles(resource).map(withUnsiria);
    if (updated.includes(null))
        return 'background rule not found in this GNOME version, theme left as it is';
    if (updated.every((css, i) => css === currentStyles[i]))
        return 'already in place';
    const read = name => resource.lookup_data(PREFIX + name, 0).toArray();

    const dir = GLib.dir_make_tmp('unsiria-login-XXXXXX');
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
        GLib.chmod(tmp, 0o644);   // readable by the login screen and the session, whatever the umask
        if (!installed) {
            Gio.File.new_for_path(THEME).copy(Gio.File.new_for_path(backup),
                Gio.FileCopyFlags.OVERWRITE, null, null);
        }
        Gio.File.new_for_path(tmp).move(Gio.File.new_for_path(THEME), Gio.FileCopyFlags.OVERWRITE, null, null);
        return 'blurred background installed';
    } finally {
        run(['rm', '-rf', dir]);
    }
}

try {
    print(`Login screen: ${apply()}.`);
} catch (e) {
    print(`Login screen: theme left as it is (${e.message}).`);
}
