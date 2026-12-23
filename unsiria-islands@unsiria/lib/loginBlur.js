// Pure logic of the login screen background: the wallpaper blurred and dimmed like the
// GNOME 51 lock screen (same settings), computed once on a small image.

export const BLUR_RADIUS = 90;
export const BLUR_BRIGHTNESS = 0.65;

// The working image covers the screen divided by 6: small enough for a quick computation,
// and the blur is so wide that no pixel shows once it is stretched over the screen.
const WORK_DIVISOR = 6;

// Size at which the image covers the area, in its own proportions (never larger than itself).
export function coverSize(source, area) {
    const scale = Math.min(1, Math.max(area.width / source.width, area.height / source.height));
    return {width: Math.round(source.width * scale), height: Math.round(source.height * scale)};
}

// Size of the working image (never larger than the source) and blur to apply to it so
// that, once stretched over the screen, it has the blur of the lock screen.
export function workSize(source, screen, uiScale) {
    const {width, height} = coverSize(source, {
        width: Math.ceil(screen.width / WORK_DIVISOR),
        height: Math.ceil(screen.height / WORK_DIVISOR),
    });
    const coverScale = Math.max(screen.width / width, screen.height / height);
    return {width, height, sigma: BLUR_RADIUS / 2 * uiScale / coverScale};
}

// Box sizes (odd) whose successive blurs approximate a gaussian blur.
export function boxSizes(sigma, n = 3) {
    const ideal = Math.sqrt(12 * sigma * sigma / n + 1);
    let lower = Math.floor(ideal);
    if (lower % 2 === 0)
        lower--;
    const upper = lower + 2;
    const m = Math.round((12 * sigma * sigma - n * lower * lower - 4 * n * lower - 3 * n) / (-4 * lower - 4));
    return Array.from({length: n}, (_, i) => i < m ? lower : upper);
}

// Moving average over `count` values spaced by `step` starting at `start`, edges extended.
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

// Approximate gaussian blur, in place, on the color channels (alpha is left alone).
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

// Dims the color channels, in place.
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

// Wallpaper in use: the dark variant in dark mode, if there is one.
export function activeUri(colorScheme, uri, uriDark) {
    return colorScheme === 'prefer-dark' && uriDark ? uriDark : uri;
}

// Only a local image is blurred; GNOME slideshows (.xml) are left aside.
export function usableUri(uri) {
    return uri.startsWith('file://') && !uri.toLowerCase().endsWith('.xml');
}

// Fingerprint of the original wallpaper: if it has not changed, the image is not redone.
export function sourceKey(uri, mtime, screen) {
    return `${uri}|${mtime}|${screen.width}x${screen.height}`;
}
