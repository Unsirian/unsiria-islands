import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {WindowDimmer} from 'resource:///org/gnome/shell/ui/windowManager.js';

import {BackgroundBlur, BLUR_BRIGHTNESS, BLUR_RADIUS} from './blur.js';
import {
    cornersOn, kvantumIsTranslucent, kvantumTheme, plainGtk4Follows, toolkitOf, windowBackgroundIsTranslucent,
} from './lib/theme.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

// Corner radius of libadwaita windows (recent GNOME apps), reused for all the others.
const RADIUS = 15;
// Clutter paints an actor with an effect into an image slightly larger than the actor:
// 2 px before, 1 px after (see _clutter_actor_box_enlarge_for_effects).
const TEXTURE_OFFSET = 2;
const TEXTURE_EXTRA = 3;
// Electron apps (Vesktop) and the bookmarks of Zen: only the title bar is translucent. Its height is
// not known: the blur is a strip taller than any, whose lower part lies hidden behind the page.
const TITLE_STRIP = 64;
// The name GNOME gives to the effect that darkens a window (windowManager.js).
const DIMMER_NAME = 'gnome-shell-window-dimmer';
const TYPES = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG];

async function readText(path) {
    try {
        const [contents] = await Gio.File.new_for_path(path).load_contents_async(null);
        return new TextDecoder().decode(contents);
    } catch {
        return '';
    }
}

// Without a translucent theme there is nothing to see behind windows: no point in blurring.
async function themeIsTranslucent(toolkit) {
    const config = GLib.get_user_config_dir();
    if (toolkit === 'gtk-4.0-plain') {
        const gtkTheme = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_string('gtk-theme');
        return plainGtk4Follows(gtkTheme) &&
            windowBackgroundIsTranslucent(await readText(`${config}/gtk-4.0/gtk.css`));
    }
    if (toolkit !== 'kvantum')
        return windowBackgroundIsTranslucent(await readText(`${config}/${toolkit}/gtk.css`));

    // A Kvantum theme lives in the user's folder or, installed with Kvantum, in the system one.
    const theme = kvantumTheme(await readText(`${config}/Kvantum/kvantum.kvconfig`));
    const settings = await readText(`${config}/Kvantum/${theme}/${theme}.kvconfig`) ||
        await readText(`/usr/share/Kvantum/${theme}/${theme}.kvconfig`);
    return kvantumIsTranslucent(settings);
}

// Toolkit of the app (see toolkitOf), recognized by the libraries loaded in its process `pid`.
async function toolkit(pid) {
    return pid > 0 ? toolkitOf(await readText(`/proc/${pid}/maps`)) : null;
}

// Rounds the corners of the window's frame `rect`. The shadow and the thin outline the app
// draws around it follow the curve: at each corner, a point at a distance d from the
// rounded edge takes the color of the point at the same distance from a straight edge.
const CORNERS_DECLARATIONS = `
uniform vec2 size;
uniform vec4 rect;
uniform float radius;
`;

const CORNERS_CODE = `
vec2 p = cogl_tex_coord_in[0].xy * size;
vec2 half_size = rect.zw * 0.5;
vec2 center = rect.xy + half_size;
vec2 s = sign(p - center);
vec2 q = abs(p - center) - (half_size - vec2(radius));
if (all(greaterThan(q, vec2(0.0)))) {
    float d = length(q) - radius;
    if (d > -0.5) {
        vec2 along_top = center + s * vec2(half_size.x - radius, half_size.y + d);
        vec2 along_side = center + s * vec2(half_size.x + d, half_size.y - radius);
        float t = atan(q.y, q.x) / 1.5707963;
        vec4 shadow = mix(texture2D(cogl_sampler0, along_side / size),
                          texture2D(cogl_sampler0, along_top / size), t) * cogl_color_in.a;
        cogl_color_out = mix(shadow, cogl_color_out, clamp(0.5 - d, 0.0, 1.0));
    }
}
`;

const WindowCorners = GObject.registerClass(
class WindowCorners extends Clutter.ShaderEffect {
    // `target`: the actor whose image is rounded, the window actor or only its surface.
    constructor(window, radius, target) {
        super();
        this._window = window;
        this._radius = radius;
        this.target = target;
    }

    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, CORNERS_DECLARATIONS, CORNERS_CODE);
    }

    // The window and its shadow are painted into an image: on every repaint, the frame is
    // located in it. Computed here, not on a signal, to get the size actually painted.
    vfunc_pre_paint(node, paintContext) {
        const frame = this._window.get_frame_rect();
        const buffer = this._window.get_buffer_rect();
        const volume = this.get_actor().get_paint_volume();
        const origin = volume?.get_origin() ?? {x: 0, y: 0};
        const geometry = [
            Math.round(volume?.get_width() ?? buffer.width) + TEXTURE_EXTRA,
            Math.round(volume?.get_height() ?? buffer.height) + TEXTURE_EXTRA,
            frame.x - buffer.x - origin.x + TEXTURE_OFFSET,
            frame.y - buffer.y - origin.y + TEXTURE_OFFSET,
            frame.width,
            frame.height,
        ];
        if (!this._geometry?.every((value, i) => value === geometry[i])) {
            this._geometry = geometry;
            this.set_uniform_float('size', 2, geometry.slice(0, 2));
            this.set_uniform_float('rect', 4, geometry.slice(2));
            this.set_uniform_float('radius', 1, [this._radius]);
        }
        return super.vfunc_pre_paint(node, paintContext);
    }

    // Clutter keeps that image until the app draws again. Made while the window was scaled (its
    // opening animation, the overview), it is blurry: it stayed so for as long as the app had
    // nothing new to draw. It is made again the first time the window is shown at its real size.
    vfunc_paint(node, paintContext, flags) {
        // The usual case, on every frame: a sharp image, and nothing new to draw.
        if (this._sharp && !(flags & Clutter.EffectPaintFlags.ACTOR_DIRTY)) {
            super.vfunc_paint(node, paintContext, flags);
            return;
        }
        const windowActor = this._window.get_compositor_private();
        const realSize = windowActor?.scale_x === 1 && windowActor.scale_y === 1 &&
            !this.get_actor().is_in_clone_paint();
        if (realSize && !this._sharp)
            flags |= Clutter.EffectPaintFlags.ACTOR_DIRTY;
        if (flags & Clutter.EffectPaintFlags.ACTOR_DIRTY)
            this._sharp = realSize;
        super.vfunc_paint(node, paintContext, flags);
    }
});

// GNOME darkens a window that waits behind its dialog with an effect on the whole window, looked up
// by its name. That effect paints the window apart, into an image: its blur found nothing under it
// there, and turned black. This one takes its place and never paints: it darkens the image of the app
// with GNOME's own effect, and the blur by itself.
const GlassDimmer = GObject.registerClass(
class GlassDimmer extends Clutter.Effect {
    constructor(surface, blurEffect) {
        super({name: DIMMER_NAME, enabled: false});
        this._dimmer = new WindowDimmer();
        this._dimmer.connect('notify::brightness', ({brightness}) => {
            blurEffect.dim = Math.min(brightness.red / 127, 1);
            blurEffect.refresh();
        });
        surface.add_effect(this._dimmer);
    }

    // Called by GNOME.
    setDimmed(dimmed, animate) {
        this._dimmer.setDimmed(dimmed, animate);
    }

    release() {
        const surface = this._dimmer.actor;
        surface.remove_transition(`@effects.${DIMMER_NAME}.brightness`);
        surface.remove_effect(this._dimmer);
    }
});

// Blur of what really lies behind a window: wallpaper and other windows. `surface`: the image of
// the app. `solid`: a plain color instead (High Contrast).
class WindowBlur {
    constructor(windowActor, surface, solid) {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this.effect = new BackgroundBlur();
        this.effect.radius = BLUR_RADIUS * scale;
        this.effect.brightness = BLUR_BRIGHTNESS;
        this.effect.solid = solid;
        this.actor = new Clutter.Actor();
        this.actor.add_effect(this.effect);
        windowActor.insert_child_at_index(this.actor, 0);

        this._windowActor = windowActor;
        this._dimmer = new GlassDimmer(surface, this.effect);
        this._replaceDimmer(this._dimmer);
    }

    destroy() {
        this._dimmer.release();
        this._replaceDimmer(null);
        this.actor.destroy();
    }

    // Ours or, with null, GNOME's, which it makes when it needs it. A window already darkened stays so.
    _replaceDimmer(dimmer) {
        this._windowActor.remove_effect_by_name(DIMMER_NAME);
        if (dimmer)
            this._windowActor.add_effect(dimmer);
        const window = this._windowActor.meta_window;
        if (window._dimmed)
            Main.wm._dimWindow(window);
    }
}

// Consistent windows: apps whose theme makes them translucent blur what lies behind them, and
// all windows get the rounded corners of libadwaita ones.
export class WindowLook {
    enable() {
        this._actors = new Set();
        this._blurs = new Map();
        this._corners = new Map();
        // Process → its toolkit, read once for all its windows.
        this._toolkits = new Map();
        this._translucent = Object.fromEntries(['gtk-4.0', 'gtk-4.0-plain', 'gtk-3.0', 'kvantum']
            .map(toolkit => [toolkit, themeIsTranslucent(toolkit)]));
        this._translucent['title-bar'] = this._translucent['gtk-3.0'];
        this._scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;

        // GNOME's High Contrast setting: nothing shows through translucent windows anymore,
        // whatever their toolkit.
        St.Settings.get().connectObject('notify::high-contrast', settings => {
            for (const blur of this._blurs.values()) {
                blur.effect.solid = settings.high_contrast;
                blur.effect.refresh();
            }
        }, this);

        global.window_manager.connectObject('map', (wm, actor) => this._add(actor), this);
        for (const actor of global.get_window_actors())
            this._add(actor);
    }

    disable() {
        global.window_manager.disconnectObject(this);
        global.stage.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
        for (const actor of this._actors) {
            actor.disconnectObject(this);
            actor.meta_window.disconnectObject(this);
        }
        for (const blur of this._blurs.values())
            blur.destroy();
        for (const corners of this._corners.values())
            corners.get_actor()?.remove_effect(corners);
        this._actors = null;
        this._blurs = null;
        this._corners = null;
        this._toolkits = null;
        this._watchingCovered = false;
    }

    _add(actor) {
        const window = actor.meta_window;
        if (this._actors.has(actor))
            return;
        this._actors.add(actor);
        const pid = window.get_pid();
        actor.connectObject('destroy', () => {
            window.disconnectObject(this);
            this._actors.delete(actor);
            this._blurs.delete(window);
            this._corners.delete(window);
            // Last window of its process: the next one with that number may be another app.
            if (![...this._actors].some(other => other.meta_window.get_pid() === pid))
                this._toolkits.delete(pid);
        }, this);

        if (!TYPES.includes(window.window_type))
            return;
        if (!this._toolkits.has(pid))
            this._toolkits.set(pid, toolkit(pid));
        this._decorate(window, actor, this._toolkits.get(pid));
    }

    // `reading`: promise of the toolkit of the window's app.
    async _decorate(window, actor, reading) {
        let kit = await reading;
        // On X11 (Steam), they draw a title bar of their own, or GNOME draws it.
        if (kit === 'title-bar' && window.get_client_type() !== Meta.WindowClientType.WAYLAND)
            kit = null;
        const translucent = kit !== null && await this._translucent[kit];
        // Extension disabled or window closed during the read.
        if (!this._actors?.has(actor))
            return;
        const rounded = cornersOn(kit, translucent);
        // Opaque libadwaita window: nothing to add.
        if (!translucent && !rounded)
            return;

        // Image of the app, before the blur goes under it.
        const surface = actor.get_first_child();
        if (translucent) {
            // Connected only once: reconnected each time the count of blurred windows dropped back to
            // zero, the check ran several times per frame.
            if (!this._watchingCovered) {
                this._watchingCovered = true;
                global.stage.connectObject('before-update', () => this._hideCoveredBlurs(), this);
            }
            const blur = new WindowBlur(actor, surface, St.Settings.get().high_contrast);
            blur.titleOnly = kit === 'title-bar';
            this._blurs.set(window, blur);
        }
        if (rounded) {
            this._corners.set(window,
                new WindowCorners(window, RADIUS * this._scale, rounded === 'image' ? surface : actor));
        }

        const sync = () => this._sync(window, actor);
        window.connectObject(
            'size-changed', sync,
            'notify::maximized-horizontally', sync,
            'notify::maximized-vertically', sync,
            'notify::fullscreen', sync,
            this);
        sync();
    }

    _sync(window, actor) {
        // Maximized, tiled, fullscreen or a game covering the screen: square corners, as in
        // GNOME, and no effect on the window.
        const square = window.is_monitor_sized() ||
            window.maximized_horizontally || window.maximized_vertically;

        const blur = this._blurs.get(window);
        if (blur) {
            const frame = window.get_frame_rect();
            const buffer = window.get_buffer_rect();
            blur.effect.cornerRadius = square ? 0 : RADIUS * this._scale;
            blur.actor.set_position(frame.x - buffer.x, frame.y - buffer.y);
            blur.actor.set_size(frame.width, blur.titleOnly ? Math.min(TITLE_STRIP, frame.height) : frame.height);
            blur.effect.refresh();
        }

        const corners = this._corners.get(window);
        if (corners && square === Boolean(corners.get_actor())) {
            if (square)
                corners.target.remove_effect(corners);
            else
                corners.target.add_effect(corners);
        }
    }

    // Before each frame: a blur entirely hidden by a window above it is useless (fullscreen
    // game, maximized browser…), so it is turned off. Checked on every frame to follow
    // opening and closing animations without lag.
    _hideCoveredBlurs() {
        let left = this._blurs.size;
        if (left === 0)
            return;
        // In the overview windows are spread out: each one is visible and keeps its blur.
        const spread = Main.overview.visible;
        // One pass from the top of the stack down to the last blurred window, keeping the
        // frames of the windows that hide what lies under them.
        const covering = [];
        const actors = global.get_window_actors();
        for (let i = actors.length - 1; i >= 0 && left > 0; i--) {
            const actor = actors[i];
            const window = actor.meta_window;
            // Window being closed: nothing is changed anymore.
            if (window.get_compositor_private() !== actor)
                continue;
            const rect = window.get_frame_rect();
            const blur = this._blurs.get(window);
            if (blur) {
                // Fullscreen, there is no title bar.
                blur.actor.visible = !(blur.titleOnly && window.fullscreen) &&
                    (spread || !covering.some(above => above.contains_rect(rect)));
                left--;
            }
            if (!spread && left > 0 && this._shownInFull(actor))
                covering.push(rect);
        }
    }

    // Window shown in full, with no animation in progress: it hides what it covers. A blurred
    // window counts too: its own blur already smears everything it covers.
    _shownInFull(actor) {
        return actor.visible && actor.opacity === 255 && actor.scale_x === 1 && actor.scale_y === 1;
    }
}
