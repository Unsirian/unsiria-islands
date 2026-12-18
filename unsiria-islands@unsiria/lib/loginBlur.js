// Logique pure du fond de l'écran de connexion : le fond d'écran flouté et assombri comme
// l'écran de verrouillage de GNOME 51 (mêmes réglages), calculé une fois sur une petite image.

export const BLUR_RADIUS = 90;
export const BLUR_BRIGHTNESS = 0.65;

// L'image de travail couvre l'écran divisé par 6 : assez petite pour un calcul rapide, et
// le flou est si large qu'une fois agrandie à l'écran, on ne voit aucun pixel.
const WORK_DIVISOR = 6;

// Taille de l'image de travail (jamais plus grande que la source) et flou à y appliquer pour
// qu'une fois étalée sur l'écran, elle ait le flou de l'écran de verrouillage.
export function workSize(source, screen, uiScale) {
    const scale = Math.min(1, Math.max(
        Math.ceil(screen.width / WORK_DIVISOR) / source.width,
        Math.ceil(screen.height / WORK_DIVISOR) / source.height));
    const width = Math.round(source.width * scale);
    const height = Math.round(source.height * scale);
    const coverScale = Math.max(screen.width / width, screen.height / height);
    return {width, height, sigma: BLUR_RADIUS / 2 * uiScale / coverScale};
}

// Tailles de boîtes (impaires) dont les flous successifs approchent un flou gaussien.
export function boxSizes(sigma, n = 3) {
    const ideal = Math.sqrt(12 * sigma * sigma / n + 1);
    let lower = Math.floor(ideal);
    if (lower % 2 === 0)
        lower--;
    const upper = lower + 2;
    const m = Math.round((12 * sigma * sigma - n * lower * lower - 4 * n * lower - 3 * n) / (-4 * lower - 4));
    return Array.from({length: n}, (_, i) => i < m ? lower : upper);
}

// Moyenne glissante sur `count` valeurs espacées de `step` à partir de `start`, bords prolongés.
function boxPass(plane, line, start, step, count, radius) {
    const at = i => plane[start + Math.min(Math.max(i, 0), count - 1) * step];
    let sum = 0;
    for (let k = -radius; k <= radius; k++)
        sum += at(k);
    const size = 2 * radius + 1;
    for (let i = 0; i < count; i++) {
        line[i] = sum / size;
        sum += at(i + radius + 1) - at(i - radius);
    }
    for (let i = 0; i < count; i++)
        plane[start + i * step] = line[i];
}

// Flou gaussien approché, en place, sur les canaux de couleur (l'alpha n'est pas touché).
export function blurPixels(data, width, height, rowstride, channels, sigma) {
    const colors = channels === 4 ? 3 : channels;
    const boxes = boxSizes(sigma);
    const plane = new Float32Array(width * height);
    const line = new Float32Array(Math.max(width, height));
    for (let c = 0; c < colors; c++) {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++)
                plane[y * width + x] = data[y * rowstride + x * channels + c];
        }
        for (const size of boxes) {
            const radius = (size - 1) / 2;
            for (let y = 0; y < height; y++)
                boxPass(plane, line, y * width, 1, width, radius);
            for (let x = 0; x < width; x++)
                boxPass(plane, line, x, width, height, radius);
        }
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++)
                data[y * rowstride + x * channels + c] = Math.round(plane[y * width + x]);
        }
    }
}

// Assombrit les canaux de couleur, en place.
export function darken(data, width, height, rowstride, channels, brightness) {
    const colors = channels === 4 ? 3 : channels;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            for (let c = 0; c < colors; c++) {
                const i = y * rowstride + x * channels + c;
                data[i] = Math.round(data[i] * brightness);
            }
        }
    }
}

// Fond d'écran affiché : la version sombre en mode sombre, si elle existe.
export function activeUri(colorScheme, uri, uriDark) {
    return colorScheme === 'prefer-dark' && uriDark ? uriDark : uri;
}

// Seule une image locale se floute ; les diaporamas de GNOME (.xml) sont laissés de côté.
export function usableUri(uri) {
    return uri.startsWith('file://') && !uri.toLowerCase().endsWith('.xml');
}

// Repère du fond d'origine : s'il n'a pas changé, l'image n'est pas refaite.
export function sourceKey(uri, mtime, screen) {
    return `${uri}|${mtime}|${screen.width}x${screen.height}`;
}
