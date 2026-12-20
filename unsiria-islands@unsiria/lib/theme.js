// Theme that styles an app, from the libraries loaded in its process (/proc/pid/maps):
// libadwaita apps follow the GTK 4 theme, older GTK apps the GTK 3 one, Qt apps with the
// Kvantum style the Kvantum theme. GTK 4 apps without libadwaita and the other toolkits follow
// none. Some apps load GTK 3 but draw their window themselves: the Firefox family (libxul),
// Chromium, Electron, Steam (ICU data icudtl.dat) and Qt apps, which only read its colors.
export function toolkitOf(maps) {
    if (maps.includes('libadwaita-1'))
        return 'gtk-4.0';
    if (/libxul\.so|icudtl\.dat/.test(maps))
        return null;
    if (maps.includes('libkvantum.so'))
        return 'kvantum';
    if (/libQt[56]Core\.so/.test(maps))
        return null;
    return maps.includes('libgtk-3.so') ? 'gtk-3.0' : null;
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
