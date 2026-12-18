// Does the user's GTK 4 CSS give libadwaita windows a translucent background?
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
