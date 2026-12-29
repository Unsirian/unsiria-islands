// Puts the blurred wallpaper (written by the Unsiria Islands extension) behind the login
// screen, in the dark and light styles of the GNOME Shell theme: replaces the gray background
// rule, then appends the Unsiria colors of the login screen buttons. The dark style, used by
// the login and lock screens, is also repainted in Catppuccin Macchiato, Blue accent, as the
// extension paints the session: menus, calendar, dialogs, popups, on-screen keyboard.
// Run as root by login.sh, then by pacman after each GNOME Shell update.
// Never makes an update fail: when in doubt, the theme is left as it is.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const THEME = GLib.getenv('UNSIRIA_THEME') ?? '/usr/share/gnome-shell/gnome-shell-theme.gresource';
const LIB = GLib.getenv('UNSIRIA_LIB') ?? '/usr/local/lib/unsiria';
const PREFIX = '/org/gnome/shell/theme/';
const STYLES = ['gnome-shell-dark.css', 'gnome-shell-light.css'];
const MARKER = '/* unsiria-login */';
// GNOME draws its first picture before it loads extensions: the wallpaper showed for an instant,
// before the black it fades in from. So the login screen starts black, and the island asks for the
// wallpaper with this class. Without the island, GNOME fades it in with the login form.
const WALLPAPER = '#lockDialogGroup.unsiria-login-wallpaper';
const RULE = [
    `#lockDialogGroup { background-color: #000000; } ${MARKER}`,
    `.login-dialog, ${WALLPAPER} { background-color: #24273a; ` +
        'background-image: url("file:///var/lib/unsiria-login/background.jpg"); background-size: cover; }',
    `${WALLPAPER} .login-dialog { background-color: transparent; background-image: none; }`,
].join('\n');

// Each GNOME gray becomes the Macchiato shade of the same depth (in between: mixed), from
// black to text: mantle, base for popups, menus and dialogs, surface0 for cards and buttons…
// The surfaces are the bluer ones of the extension (stylesheet.css).
const SHADES = [
    ['#000000', '#000000'],
    ['#222226', '#1e2030'],
    ['#2e2e33', '#24273a'],
    ['#38383b', '#24273a'],
    ['#47474c', '#333b51'],
    ['#56565c', '#444e69'],
    ['#9b9b9d', '#939ab7'],
    ['#b2b2b4', '#a5adcb'],
    ['#cccccc', '#b8c0e0'],
    ['#fafafb', '#cad3f5'],
].map(pair => pair.map(rgb));
// GNOME's red, orange and yellow, by hue (degrees): Macchiato red, peach and yellow.
const HUES = [[15, rgb('#ed8796')], [40, rgb('#f5a97f')], [65, rgb('#eed49f')], [345, null], [360, rgb('#ed8796')]];
const ACCENT = '#8aadf4';
const ACCENT_TEXT = '#181926';

function rgb(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

function hue([r, g, b]) {
    const max = Math.max(r, g, b), range = max - Math.min(r, g, b);
    const h = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range;
    return (h * 60 + 360) % 360;
}

function macchiato(color) {
    if (Math.max(...color) - Math.min(...color) > 24)
        return HUES.find(([limit]) => hue(color) < limit)[1] ?? color;
    const level = c => (c[0] + c[1] + c[2]) / 3;
    const upper = SHADES.findIndex(([gnome]) => level(gnome) >= level(color));
    if (upper <= 0)
        return SHADES[upper < 0 ? SHADES.length - 1 : 0][1];
    const [[lowGnome, low], [highGnome, high]] = [SHADES[upper - 1], SHADES[upper]];
    const t = (level(color) - level(lowGnome)) / (level(highGnome) - level(lowGnome));
    return low.map((v, i) => Math.round(v + (high[i] - v) * t));
}

// Colors of the declarations only (selectors such as #panel stay as they are). The accent
// comes last, so that its Macchiato colors are not converted again.
const recolor = css => css.replace(/\{[^}]*\}/g, block => block
    .replace(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, hex => {
        const full = hex.length === 4 ? `#${[...hex.slice(1)].map(c => c + c).join('')}` : hex;
        return `#${macchiato(rgb(full)).map(v => v.toString(16).padStart(2, '0')).join('')}`;
    })
    .replace(/rgb(a?)\((\d+), *(\d+), *(\d+)/g, (match, a, ...color) =>
        `rgb${a}(${macchiato(color.slice(0, 3).map(Number)).join(', ')}`)
    .replace(/-st-accent-fg-color/g, ACCENT_TEXT)
    .replace(/-st-accent-color/g, ACCENT));

// Round buttons (accessibility, session, cancel…), "Not listed?" and the account row:
// transparent over the blurred background, light veil on hover. They stay readable on any
// screen and any wallpaper. The account always shows a subtle light outline, brighter once
// selected, instead of GNOME's blue. Password entry: light veil, blue outline while typing.
const ITEM = '.login-dialog-user-list-view .login-dialog-user-list .login-dialog-user-list-item';
const BUTTONS = ['a11y-button', 'cancel-button', 'switch-user-button', 'login-dialog-auth-menu-button',
    'login-dialog-session-list-button'].map(name => `.login-dialog-button.${name}`)
    .concat('.login-dialog-not-listed-button', ITEM);
const buttons = states => BUTTONS.flatMap(button => states.map(state => button + state)).join(', ');
const ENTRY = '.login-dialog .login-dialog-prompt-entry';
const DEFAULT = '.modal-dialog .modal-dialog-button-box .modal-dialog-button:default';
// GNOME draws an inner outline only over a border or a background that is not fully
// transparent: outside hover, the account gets a background too faint to see (1/255).
const FAINT = 'rgba(202, 211, 245, 0.005)';
const LOGIN_RULES = [
    `/* Unsiria colors of the login screen */ ${MARKER}`,
    `${buttons([''])} { color: #cad3f5; background-color: transparent; }`,
    // Keyboard focus: GNOME's focus ring is an inner outline too, it needs that faint background.
    `${buttons([':focus'])} { color: #cad3f5; background-color: ${FAINT}; }`,
    `${buttons([':insensitive'])} { color: rgba(202, 211, 245, 0.5); background-color: transparent; }`,
    `${buttons([':hover', ':focus:hover'])} { color: #cad3f5; background-color: rgba(202, 211, 245, 0.1); }`,
    `${buttons([':active', ':active:hover', ':active:focus', ':checked', ':checked:hover', ':checked:active',
        ':selected', ':selected:hover', ':selected:focus'])} { color: #cad3f5; background-color: rgba(202, 211, 245, 0.16); }`,
    `${ITEM}, ${ITEM}:focus, ${ITEM}:selected, ${ITEM}:selected:focus { background-color: ${FAINT}; }`,
    // GDM selects and focuses the hovered account: the veil must win over the rule above.
    `${ITEM}:selected:focus:hover, ${ITEM}:selected:hover, ${ITEM}:focus:hover { background-color: rgba(202, 211, 245, 0.1); }`,
    `${ITEM} { box-shadow: inset 0 0 0 2px rgba(202, 211, 245, 0.3); }`,
    `${ITEM}:selected, ${ITEM}:focus { box-shadow: inset 0 0 0 2px rgba(202, 211, 245, 0.5) !important; }`,
    `${ENTRY} { color: #cad3f5; background-color: rgba(202, 211, 245, 0.1); }`,
    `${ENTRY}:hover { color: #cad3f5; background-color: rgba(202, 211, 245, 0.13); }`,
    `${ENTRY}:focus { color: #cad3f5; background-color: rgba(202, 211, 245, 0.13); box-shadow: inset 0 0 0 2px #8aadf4 !important; }`,
    // As in the session (extension stylesheet): volume level and main dialog button in blue.
    '.osd-window .level { -barlevel-active-background-color: #8aadf4; }',
    `${DEFAULT} { background-color: #8aadf4; color: #181926; }`,
    `${DEFAULT}:hover, ${DEFAULT}:focus { background-color: #a0bcf6; color: #181926; }`,
    `${ENTRY}:insensitive { color: rgba(202, 211, 245, 0.5); background-color: rgba(202, 211, 245, 0.06); }`,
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
function withUnsiria(css, index) {
    const source = STYLES[index] === 'gnome-shell-dark.css' ? recolor(css) : css;
    const updated = source.replace(/#lockDialogGroup\s*\{[^}]*\}/, RULE);
    return updated === source ? null : `${updated}\n${LOGIN_RULES}\n`;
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
