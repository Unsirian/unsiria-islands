// Theme that styles an app, from the libraries loaded in its process (/proc/pid/maps):
// libadwaita apps follow the GTK 4 theme, older GTK apps the GTK 3 one, Qt apps with the
// Kvantum style the Kvantum theme. GTK 4 apps without libadwaita (PulseAudio Volume Control) are
// told apart, as 'gtk-4.0-plain': see plainGtk4Follows. The other toolkits follow none. Some apps
// load GTK but draw their window themselves: Qt apps, which only read its colors, the Firefox family
// (libxul), Chromium, Electron and Steam (ICU data icudtl.dat). These last ones, except for one thing:
// on Wayland, a title bar of theirs can be that of the GTK 3 theme, hence 'title-bar'. In the Firefox
// family, that is the one of the secondary windows (bookmarks and history).
export function toolkitOf(maps) {
    if (maps.includes('libadwaita-1'))
        return 'gtk-4.0';
    if (maps.includes('libxul.so') || maps.includes('icudtl.dat'))
        return maps.includes('libgtk-3.so') ? 'title-bar' : null;
    if (maps.includes('libkvantum.so'))
        return 'kvantum';
    if (/libQt[56]Core\.so/.test(maps))
        return null;
    if (maps.includes('libgtk-4.so'))
        return 'gtk-4.0-plain';
    return maps.includes('libgtk-3.so') ? 'gtk-3.0' : null;
}

// Do GTK 4 apps without libadwaita take the colors of the user's GTK 4 CSS? Only with the
// adw-gtk3 theme, which paints them with libadwaita's variables: GTK's own theme ignores those.
export function plainGtk4Follows(gtkTheme) {
    return gtkTheme.startsWith('adw-gtk3');
}

// What the extension rounds on a window of this toolkit: nothing (libadwaita rounds its windows
// itself), the whole 'window' with its shadow when it is opaque, or only its 'image' when it is
// translucent: the blur under it rounds its own corners. GTK 3 themes round windows too, but
// an app can paint over the corners (a web page filling the window, as in Tinker).
export function cornersOn(toolkit, translucent) {
    if (toolkit === 'gtk-4.0')
        return null;
    return translucent ? 'image' : 'window';
}

// Kvantum theme chosen in ~/.config/Kvantum/kvantum.kvconfig.
export function kvantumTheme(config) {
    return config.match(/^theme=(.+)$/m)?.[1].trim() ?? 'Default';
}

// Does a Kvantum theme (its .kvconfig) make windows translucent?
export function kvantumIsTranslucent(config) {
    return /^translucent_windows=true\s*$/m.test(config);
}

// Does the user's GTK CSS give windows a translucent background?
export function windowBackgroundIsTranslucent(css) {
    const [, color = ''] = css.replace(/\/\*[\s\S]*?\*\//g, '')
        .match(/(?:--window-bg-color\s*:|@define-color\s+window_bg_color\s)\s*([^;}]+)/) ?? [];
    if (/transparent|alpha\(/i.test(color))
        return true;

    const [, hexAlpha] = color.match(/#[0-9a-f]{6}([0-9a-f]{2})\b/i) ?? [];
    if (hexAlpha)
        return hexAlpha.toLowerCase() !== 'ff';

    // rgb(r g b / a) or rgba(r, g, b, a): the fourth value is the opacity.
    const alpha = color.match(/\(([^)]*)\)/)?.[1].match(/[\d.]+%?/g)?.[3];
    return alpha !== undefined && parseFloat(alpha) < (alpha.endsWith('%') ? 100 : 1);
}
