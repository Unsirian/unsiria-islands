// Logique pure de l'arrondi des icônes d'applis. Une image = {pixels, width, height,
// rowstride, channels} : octets RVB ou RVBA, comme GdkPixbuf.

// Rayon du rond, en part du côté de l'icône : celui des icônes Tela Circle (27 sur 64).
export const RADIUS_RATIO = 27 / 64;
// Côté le plus long d'un logo sans fond, en part du diamètre du rond.
const LOGO_RATIO = 0.62;
// Le rond est découpé un peu à l'intérieur de la tuile, pour ne pas garder son bord.
export const TILE_INSET = 0.96;
// Fonds du rond pour un logo sans fond (Catppuccin Macchiato) : sombre, ou clair si le logo est sombre.
const DARK_PLATE = [54, 58, 79];
const LIGHT_PLATE = [202, 211, 245];

function alphaAt(img, x, y) {
    return img.channels === 4 ? img.pixels[y * img.rowstride + x * 4 + 3] : 255;
}

// Où est le dessin, et est-ce une tuile (le rond inscrit dans le dessin est entièrement
// plein) ou un logo sans fond ? null pour une image vide.
export function analyze(img) {
    let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
    for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
            if (alphaAt(img, x, y) > 40) {
                x0 = Math.min(x0, x);
                y0 = Math.min(y0, y);
                x1 = Math.max(x1, x);
                y1 = Math.max(y1, y);
            }
        }
    }
    if (x1 < 0)
        return null;
    const bbox = {x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1};

    const cx = x0 + bbox.width / 2, cy = y0 + bbox.height / 2;
    const r = 0.94 * Math.min(bbox.width, bbox.height) / 2;
    let inside = 0, full = 0, opaque = 0, light = 0;
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            const a = alphaAt(img, x, y);
            if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 < r * r) {
                inside++;
                if (a > 200)
                    full++;
            }
            if (a > 200) {
                opaque++;
                const i = y * img.rowstride + x * img.channels;
                light += (0.2126 * img.pixels[i] + 0.7152 * img.pixels[i + 1] + 0.0722 * img.pixels[i + 2]) / 255;
            }
        }
    }
    return {
        bbox,
        tile: full / Math.max(1, inside) > 0.97,
        plate: light / Math.max(1, opaque) < 0.3 ? LIGHT_PLATE : DARK_PLATE,
    };
}

// Taille et place d'un logo de `width`×`height`, centré dans le rond d'une icône de `size`.
export function placeLogo(width, height, size) {
    const scale = LOGO_RATIO * 2 * RADIUS_RATIO * size / Math.max(width, height);
    const w = width * scale, h = height * scale;
    return {width: w, height: h, x: (size - w) / 2, y: (size - h) / 2};
}

// Icône RVBA `size`×`size` : le rond (bord adouci), rempli de `plate` s'il y en a un, avec
// par-dessus `layer` (une image déjà à la bonne taille, placée en layer.x, layer.y).
export function composeRound(size, layer, plate) {
    const out = new Uint8Array(size * size * 4);
    const radius = RADIUS_RATIO * size;
    const center = size / 2;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const distance = Math.hypot(x + 0.5 - center, y + 0.5 - center);
            const coverage = Math.min(1, Math.max(0, radius + 0.5 - distance));
            if (coverage === 0)
                continue;

            let [r, g, b, a] = plate ? [...plate, 1] : [0, 0, 0, 0];
            const lx = x - layer.x, ly = y - layer.y;
            if (lx >= 0 && ly >= 0 && lx < layer.width && ly < layer.height) {
                const i = ly * layer.rowstride + lx * layer.channels;
                const la = layer.channels === 4 ? layer.pixels[i + 3] / 255 : 1;
                const outA = la + a * (1 - la);
                if (outA > 0) {
                    r = (layer.pixels[i] * la + r * a * (1 - la)) / outA;
                    g = (layer.pixels[i + 1] * la + g * a * (1 - la)) / outA;
                    b = (layer.pixels[i + 2] * la + b * a * (1 - la)) / outA;
                }
                a = outA;
            }
            out.set([Math.round(r), Math.round(g), Math.round(b), Math.round(a * coverage * 255)],
                (y * size + x) * 4);
        }
    }
    return out;
}
