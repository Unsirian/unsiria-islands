// Logique pure : un rectangle = {x, y, width, height}.

export function rectsOverlap(a, b) {
    return a.x < b.x + b.width && b.x < a.x + a.width &&
        a.y < b.y + b.height && b.y < a.y + a.height;
}

// windows : [{rect, minimized, fullscreen}]
export function anyWindowCovers(rect, windows) {
    return windows.some(w => !w.minimized && (w.fullscreen || rectsOverlap(rect, w.rect)));
}
