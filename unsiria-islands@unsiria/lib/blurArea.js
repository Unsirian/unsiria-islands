// Pure logic of the blur: which part of the screen to copy, at what size to blur it, which blurs to refresh.

import {rectsOverlap} from './overlap.js';

// Part of `box` (blurred area, in pixels of the screen's framebuffer) that really lies
// within that framebuffer, expanded to whole pixels. null if nothing is visible.
export function visibleArea(box, screen) {
    const x = Math.max(Math.floor(box.x), 0);
    const y = Math.max(Math.floor(box.y), 0);
    const width = Math.min(Math.ceil(box.x + box.width), screen.width) - x;
    const height = Math.min(Math.ceil(box.y + box.height), screen.height) - y;
    return width > 0 && height > 0 ? {x, y, width, height} : null;
}

// The blur is computed on a downscaled image: four times smaller, as GNOME does for this
// radius, or two times for an area too narrow for that.
export function downscale(width, height) {
    return Math.min(width, height) >= 64 ? 4 : 2;
}

// Side of the working buffers, kept from one frame to the next: grown in steps when a
// larger window shows up, never shrunk, so that none is recreated during a resize.
export function capacity(needed, current) {
    return Math.max(current, Math.ceil(needed / 256) * 256);
}

// Blurs to refresh together. Refreshing a blur repaints its whole rectangle on screen, and
// a bit more (`margin`): the blurs it crosses must follow in the same frame, step by step,
// otherwise they would retrigger each other forever. `asked`: indices of the blurs to
// refresh; `rects[i]`: rectangle of blur i, null if it is not shown.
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
