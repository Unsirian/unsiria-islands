// Le CSS GTK 4 de l'utilisateur donne-t-il un fond translucide aux fenêtres libadwaita ?
export function windowBackgroundIsTranslucent(css) {
    const [, color = ''] = css.replace(/\/\*[\s\S]*?\*\//g, '')
        .match(/(?:--window-bg-color\s*:|@define-color\s+window_bg_color\s)\s*([^;}]+)/) ?? [];
    if (/transparent|alpha\(/i.test(color))
        return true;

    const [, hexAlpha] = color.match(/#[0-9a-f]{6}([0-9a-f]{2})\b/i) ?? [];
    if (hexAlpha)
        return hexAlpha.toLowerCase() !== 'ff';

    // rgb(r g b / a) ou rgba(r, g, b, a) : la quatrième valeur est l'opacité.
    const alpha = color.match(/\(([^)]*)\)/)?.[1].match(/[\d.]+%?/g)?.[3];
    return alpha !== undefined && parseFloat(alpha) < (alpha.endsWith('%') ? 100 : 1);
}
