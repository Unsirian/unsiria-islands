// Logique pure du flou : quelle part de l'écran recopier, à quelle taille la flouter, quels flous refaire.

import {rectsOverlap} from './overlap.js';

// Partie de `box` (zone floutée, en pixels de l'image de l'écran) qui se trouve vraiment dans
// cette image, élargie aux pixels entiers. null si rien n'est visible.
export function visibleArea(box, screen) {
    const x = Math.max(Math.floor(box.x), 0);
    const y = Math.max(Math.floor(box.y), 0);
    const width = Math.min(Math.ceil(box.x + box.width), screen.width) - x;
    const height = Math.min(Math.ceil(box.y + box.height), screen.height) - y;
    return width > 0 && height > 0 ? {x, y, width, height} : null;
}

// Le flou est calculé sur une image réduite : quatre fois plus petite, comme le fait GNOME
// pour ce rayon, ou deux fois pour une zone trop étroite pour ça.
export function downscale(width, height) {
    return Math.min(width, height) >= 64 ? 4 : 2;
}

// Côté des images de travail, gardées d'une image à l'autre : agrandies par paliers quand une
// fenêtre plus grande arrive, jamais réduites, pour ne pas en recréer pendant un redimensionnement.
export function capacity(needed, current) {
    return Math.max(current, Math.ceil(needed / 256) * 256);
}

// Flous à refaire ensemble. Refaire un flou redessine tout son rectangle à l'écran, et un peu
// plus (`margin`) : les flous qui le croisent doivent suivre dans la même image, de proche en
// proche, sinon ils se relanceraient l'un l'autre sans fin. `asked` : numéros des flous à
// refaire ; `rects[i]` : rectangle du flou i, null s'il n'est pas affiché.
export function refreshGroup(asked, rects, margin) {
    const group = new Set(asked);
    for (const i of group) {
        const rect = rects[i];
        if (!rect)
            continue;
        const redrawn = {
            x: rect.x - margin,
            y: rect.y - margin,
            width: rect.width + 2 * margin,
            height: rect.height + 2 * margin,
        };
        rects.forEach((other, j) => {
            if (other && rectsOverlap(redrawn, other))
                group.add(j);
        });
    }
    return [...group];
}
