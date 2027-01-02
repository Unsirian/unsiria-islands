import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Mtk from 'gi://Mtk';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {capacity, downscale, reducedArea, refreshGroup, visibleArea} from './lib/blurArea.js';

export const BLUR_RADIUS = 30;
// Slightly dimmed: a white window behind does not wash out the glass.
export const BLUR_BRIGHTNESS = 0.85;
// Light content behind (a white page, a light app) is toned down to at most this lightness
// (0 to 1), gently from `KNEE` on: the light text of the glass stays readable over it (about 6:1
// over a white window, 2:1 without). Dark content behind is left as it is.
const CEILING = 0.4;
const KNEE = 0.3;
// Gray, white or warm content behind is drawn toward the blue of the accent (#8aadf4, given here for
// a lightness of 1), as light as it was: the glass stays blue in front of a web page, and its text as
// readable. The bluer it already is, the less it changes: a blue wallpaper keeps its own.
const BLUE = [0.809, 1.014, 1.43];
const BLUE_AMOUNT = 0.8;
// Tint of the glass laid on the blur (Macchiato mantle, as in stylesheet.css). High Contrast: it
// takes the place of the blur, so that a translucent window turns opaque in its own color.
export const GLASS_TINT = [0x1e, 0x20, 0x30];
// Margin around the blurred area: the blur samples its colors there, with no dark edge.
const PADDING = 40;
// A blur is recomputed at most every 16 ms (60 times per second), even on a faster display:
// through the glass, the difference cannot be seen. In between, it is kept in memory.
const REFRESH_INTERVAL = 16;
// Clutter repaints a few more pixels than the requested rectangle.
const REDRAW_MARGIN = 4;
// An actor that moved further than this (in pixels) since its blur was made gets a new one at once.
const MAX_SHIFT = 40;
// Name of the actors that carry a blur, to tell them apart from GNOME's.
const LAYER_NAME = 'unsiria-islands-blur';
// Set on the actor when there is no blur behind it: its glass becomes opaque (stylesheet.css).
const SOLID_CLASS = 'unsiria-islands-solid';

// Downscaling before the blur: each pixel is the average of all those it replaces. Reading only
// some of them made the text of a window shimmer behind a glass moving over it.
// `reduce_max_*`: as `blur_max_*` below.
const REDUCE_DECLARATIONS = `
uniform float reduce_step_u;
uniform float reduce_step_v;
uniform float reduce_max_u;
uniform float reduce_max_v;
`;

const REDUCE_CODE = `
vec2 reduce_uv = cogl_tex_coord_in[0].xy;
vec2 reduce_max = vec2(reduce_max_u, reduce_max_v);
vec4 reduced = vec4(0.0);
for (int i = 0; i < 4; i++) {
    vec2 corner = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0);
    reduced += texture2D(cogl_sampler0,
        clamp(reduce_uv + corner * vec2(reduce_step_u, reduce_step_v), vec2(0.0), reduce_max));
}
cogl_color_out = reduced * 0.25;
`;

// Two-pass gaussian blur (horizontal, then vertical), the same math as GNOME's
// (clutter-blur.c), each pass into a working buffer: done straight onto the screen, the
// second pass blurred slightly less. `blur_max_*`: last texel of the working buffer that
// holds the area to blur, so as not to sample whatever lies around it.
const BLUR_DECLARATIONS = `
uniform float blur_sigma;
uniform float blur_step_x;
uniform float blur_step_y;
uniform float blur_max_u;
uniform float blur_max_v;
`;

const BLUR_CODE = `
vec2 blur_uv = cogl_tex_coord_in[0].xy;
vec2 blur_step = vec2(blur_step_x, blur_step_y);
vec2 blur_max = vec2(blur_max_u, blur_max_v);
vec3 gauss;
gauss.x = 1.0 / (sqrt(2.0 * 3.14159265) * blur_sigma);
gauss.y = exp(-0.5 / (blur_sigma * blur_sigma));
gauss.z = gauss.y * gauss.y;
float gauss_total = gauss.x;
vec4 blurred = texture2D(cogl_sampler0, blur_uv) * gauss.x;
gauss.xy *= gauss.yz;
int blur_steps = int(ceil(1.5 * blur_sigma)) * 2;
for (int i = 1; i <= blur_steps; i += 2) {
    float subtotal = gauss.x;
    gauss.xy *= gauss.yz;
    subtotal += gauss.x;
    vec2 offset = blur_step * (float(i) + gauss.x / subtotal);
    blurred += texture2D(cogl_sampler0, min(blur_uv + offset, blur_max)) * subtotal;
    blurred += texture2D(cogl_sampler0, max(blur_uv - offset, vec2(0.0))) * subtotal;
    gauss_total += 2.0 * subtotal;
    gauss.xy *= gauss.yz;
}
cogl_color_out = blurred / gauss_total;
`;

// Last step: the blur is dimmed, its light parts toned down, its grays turned blue, then it is
// clipped to a rounded rectangle. `shape_x`, `shape_y`: where the corner of the painted part sits
// within that rectangle. `shape_shift_*`: how far the actor moved since the blur was made; the blur
// stays where it was on screen, its last pixels stretched over the edge uncovered meanwhile.
const SHAPE_DECLARATIONS = `
uniform float shape_shift_u;
uniform float shape_shift_v;
uniform float shape_max_u;
uniform float shape_max_v;
uniform float shape_span_u;
uniform float shape_span_v;
uniform float shape_area_width;
uniform float shape_area_height;
uniform float shape_x;
uniform float shape_y;
uniform float shape_width;
uniform float shape_height;
uniform float shape_radius;
uniform float shape_brightness;
uniform float shape_opacity;
uniform float shape_solid;
uniform float shape_dim;
`;

const SHAPE_CODE = `
vec4 shape_blur = texture2D(cogl_sampler0, clamp(cogl_tex_coord_in[0].xy + vec2(shape_shift_u, shape_shift_v),
    vec2(0.0), vec2(shape_max_u, shape_max_v)));
vec2 p = cogl_tex_coord_in[0].xy / vec2(shape_span_u, shape_span_v)
    * vec2(shape_area_width, shape_area_height) + vec2(shape_x, shape_y);
vec2 half_size = vec2(shape_width, shape_height) * 0.5;
vec2 q = abs(p - half_size) - (half_size - vec2(shape_radius));
float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - shape_radius;
float inside = clamp(0.5 - d, 0.0, 1.0) * shape_opacity;
vec3 shape_color = shape_blur.rgb * shape_brightness;
float shape_lightness = dot(shape_color, vec3(0.2126, 0.7152, 0.0722));
if (shape_lightness > ${KNEE.toFixed(2)}) {
    float excess = shape_lightness - ${KNEE.toFixed(2)};
    float room = ${(CEILING - KNEE).toFixed(2)};
    shape_color *= (${KNEE.toFixed(2)} + room * excess / (excess + room)) / shape_lightness;
}
float shape_blueness = clamp((shape_color.b - shape_color.r) / max(shape_color.b, 0.001) / ${(1 - BLUE[0] / BLUE[2]).toFixed(4)}, 0.0, 1.0);
vec3 shape_blue = min(vec3(${BLUE.map(c => c.toFixed(4)).join(', ')}) * dot(shape_color, vec3(0.2126, 0.7152, 0.0722)), vec3(1.0));
shape_color = mix(shape_color, shape_blue, ${BLUE_AMOUNT.toFixed(2)} * (1.0 - shape_blueness));
shape_color = mix(shape_color, vec3(${GLASS_TINT.map(c => (c / 255).toFixed(4)).join(', ')}), shape_solid);
cogl_color_out = vec4(shape_color * shape_dim * inside, inside);
`;

// Working buffers of the blur, kept from one frame to the next; a single set serves all
// blurs, painted one after the other. GNOME's blur recreates them on every paint: as soon
// as something moved, on a 360 Hz display, the desktop could no longer keep up.
class BlurBuffers {
    constructor() {
        this._context = global.stage.context.get_backend().get_cogl_context();
        this.width = 0;
        this.height = 0;
        this._sent = new WeakMap();
        // Used to fill a working buffer: nothing is painted with it.
        this.blank = Cogl.Pipeline.new(this._context);
        this.reduce = this._pipeline(REDUCE_DECLARATIONS, REDUCE_CODE);
        this.horizontal = this._pipeline(BLUR_DECLARATIONS, BLUR_CODE);
        this.vertical = this._pipeline(BLUR_DECLARATIONS, BLUR_CODE);
        this.shape = this._pipeline(SHAPE_DECLARATIONS, SHAPE_CODE);
        // The last step blends onto the screen; the others replace what is underneath.
        for (const pipeline of [this.reduce, this.horizontal, this.vertical])
            pipeline.set_blend('RGBA = ADD(SRC_COLOR, 0)');
    }

    _pipeline(declarations, code) {
        const pipeline = Cogl.Pipeline.new(this._context);
        if (code)
            pipeline.add_snippet(Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, declarations, code));
        pipeline.set_layer_filters(0, Cogl.PipelineFilter.LINEAR, Cogl.PipelineFilter.LINEAR);
        pipeline.set_layer_wrap_mode(0, Cogl.PipelineWrapMode.CLAMP_TO_EDGE);
        return pipeline;
    }

    // Working buffers large enough for an area of `width` × `height` pixels: `full` receives
    // the image to blur; `small`, `pass` and `blurred` (half the size) its downscaled copy,
    // then the blur after each pass. One buffer per step: the GPU does not guarantee the
    // order if a buffer is read while it is written in the same paint.
    reserve(width, height) {
        width = capacity(width, this.width);
        height = capacity(height, this.height);
        if (width === this.width && height === this.height)
            return;
        this.width = width;
        this.height = height;
        this.smallWidth = width / 2;
        this.smallHeight = height / 2;
        this.full = this.target(width, height, this.reduce);
        this.small = this.target(this.smallWidth, this.smallHeight, this.horizontal);
        this.pass = this.target(this.smallWidth, this.smallHeight, this.vertical);
        this.blurred = this.target(this.smallWidth, this.smallHeight, this.shape);
    }

    // Uniforms of a paint, sent to the GPU only when they change.
    setUniforms(pipeline, values) {
        if (!this._sent.has(pipeline))
            this._sent.set(pipeline, {});
        const sent = this._sent.get(pipeline);
        for (const [name, value] of Object.entries(values)) {
            if (sent[name] === value)
                continue;
            sent[name] = value;
            pipeline.set_uniform_1f(pipeline.get_uniform_location(name), value);
        }
    }

    // Working buffer, later read by `reader`.
    target(width, height, reader) {
        // Same precision as an HDR screen's framebuffer; a regular one if the GPU cannot do it.
        let texture = Cogl.Texture2D.new_with_format(
            this._context, width, height, Cogl.PixelFormat.RGBA_FP_16161616_PRE);
        let framebuffer = Cogl.Offscreen.new_with_texture(texture);
        try {
            framebuffer.allocate();
        } catch {
            texture = Cogl.Texture2D.new_with_size(this._context, width, height);
            framebuffer = Cogl.Offscreen.new_with_texture(texture);
        }
        framebuffer.orthographic(0, 0, width, height, 0, 1);
        reader.set_layer_texture(0, texture);
        return framebuffer;
    }
}

// What all the blurs on screen share: the working buffers, and the pace at which they are
// refreshed.
class BlurPool {
    constructor() {
        this.buffers = null;
        this._effects = new Set();
        this._asked = new Set();
        this._timer = 0;
        this._refreshed = 0;
    }

    add(effect) {
        this.buffers ??= new BlurBuffers();
        this._effects.add(effect);
    }

    remove(effect) {
        this._effects.delete(effect);
        this._asked.delete(effect);
        if (this._effects.size > 0)
            return;
        // No blur left: everything is released.
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = 0;
        this.buffers = null;
    }

    // `effect` was just repainted from memory: something moved at that spot, maybe behind it.
    // It will be refreshed, no sooner than REFRESH_INTERVAL after the last time.
    ask(effect) {
        this._asked.add(effect);
        if (this._timer)
            return;
        const wait = this._refreshed + REFRESH_INTERVAL - GLib.get_monotonic_time() / 1000;
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(Math.ceil(wait), 0), () => {
            this._timer = 0;
            this._refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    _refresh() {
        this._refreshed = GLib.get_monotonic_time() / 1000;
        const effects = [...this._effects];
        const asked = [...this._asked].map(effect => effects.indexOf(effect));
        this._asked.clear();
        const rects = effects.map(effect => effect.stageRect());
        for (const i of refreshGroup(asked, rects, REDRAW_MARGIN))
            effects[i].refresh();
    }
}

const pool = new BlurPool();

// Rounded-corner blur of what is already painted on screen under its actor: that image is
// downscaled, blurred in two passes, then put on screen, dimmed and clipped.
// The blur is kept in memory: as long as nothing moves behind it, repainting it is free.
export const BackgroundBlur = GObject.registerClass(
class BackgroundBlur extends Clutter.Effect {
    // Margin of the actor left outside the rounded rectangle: the blur samples its colors there.
    inset = 0;
    // Corner radius, 0 for square corners.
    cornerRadius = 0;
    // Blur radius and brightness, as for GNOME's blur.
    radius = 0;
    brightness = 1;
    // A plain color instead of the blur (High Contrast).
    solid = false;
    // Darkening of the whole, color included, as for the window that waits behind its dialog (1: none).
    dim = 1;
    // Kept blur, for the framebuffer of each screen the actor is painted on.
    _kept = new Map();

    vfunc_set_actor(actor) {
        super.vfunc_set_actor(actor);
        if (actor) {
            pool.add(this);
        } else {
            pool.remove(this);
            this._kept.clear();
        }
    }

    // The blur will be redone on the next paint. That paint covers the whole actor: the screen
    // read underneath is then up to date everywhere (painted in part, it would keep the
    // previous frame elsewhere, with the actor itself on top).
    refresh() {
        for (const kept of this._kept.values())
            kept.stale = true;
        this.get_actor()?.queue_redraw();
    }

    // Rectangle of the actor on screen, null if it is not shown.
    stageRect() {
        const actor = this.get_actor();
        if (!actor?.mapped)
            return null;
        const [x, y] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        return {x, y, width, height};
    }

    vfunc_paint_node(node, paintContext, _flags) {
        const actor = this.get_actor();
        // In a clone of the actor (overview thumbnail, workspace switch), what is painted
        // underneath is not what lies behind it: the clone reuses the last kept blur, to stay
        // frosted.
        if (actor.is_in_clone_paint()) {
            const [kept] = this._kept.values();
            if (kept?.rect)
                this._put(node, kept);
            return;
        }
        const framebuffer = paintContext.get_framebuffer();
        const [x, y] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        const opacity = actor.get_paint_opacity();
        const geometry = [x, y, width, height, opacity];

        // By far the most common case, on every frame when the actor or something on top of it
        // repaints: nothing moved, the kept blur is put back as is. What lies behind may have
        // changed: it will be refreshed shortly.
        let kept = this._kept.get(framebuffer);
        if (kept && !kept.stale && geometry.every((value, i) => value === kept.geometry[i])) {
            pool.ask(this);
            this._put(node, kept);
            return;
        }

        // No screen for a screenshot or a recording: the blur is made for the occasion.
        const view = kept?.view ?? global.stage.peek_stage_views().find(v => v.get_framebuffer() === framebuffer);
        const box = this._screenBox(x, y, width, height, view);
        const [actorWidth, actorHeight] = actor.get_size();
        const area = actorWidth >= 1 && actorHeight >= 1 &&
            visibleArea(box, {width: framebuffer.get_width(), height: framebuffer.get_height()});
        if (!area)
            return;

        const {buffers} = pool;
        const scaleX = box.width / actorWidth;
        const scaleY = box.height / actorHeight;
        const reduction = downscale(area.width, area.height);
        const reduced = reducedArea(area, reduction);
        if (view)
            kept = this._keptFor(framebuffer, view, reduced.width, reduced.height);

        // Redone if asked, or if the actor changed size. In both cases this paint covers the whole
        // actor: the screen read underneath is up to date everywhere. An actor that only moved
        // (a window being dragged, a sliding island) or faded keeps its blur, which stays in place
        // on screen while the actor slides over it: it is refreshed shortly, like when something
        // moves behind it. Redone on every frame, a window dragged on a 360 Hz display doubled the
        // desktop's work; taken along by the window, what lies behind seemed to shake.
        // `areaKey`: the blurred area, then what its blur depends on besides its place on screen.
        const areaKey = [area.x, area.y, area.width, area.height, area.x - box.x, area.y - box.y, scaleX];
        const sameShape = kept?.area.length && areaKey.every((value, i) => i < 2 || value === kept.area[i]);
        const moved = kept?.blurred && Math.max(Math.abs(area.x - kept.blurred.x), Math.abs(area.y - kept.blurred.y));
        if (!kept || kept.stale || !sameShape || moved > MAX_SHIFT) {
            // GNOME blurs with a standard deviation equal to half the requested radius.
            this._blur(node, framebuffer, area, reduction, reduced, this.radius * scaleX / 2 / reduction, kept?.framebuffer);
            if (kept)
                kept.blurred = reduced;
        } else {
            pool.ask(this);
        }

        // The blur, dimmed and clipped, is put on screen over the visible part of the actor.
        const shown = kept ?? {pipeline: buffers.shape, width: buffers.smallWidth, height: buffers.smallHeight};
        shown.u = area.width / reduction / shown.width;
        shown.v = area.height / reduction / shown.height;
        shown.rect = new Clutter.ActorBox({
            x1: (area.x - box.x) / scaleX,
            y1: (area.y - box.y) / scaleY,
            x2: (area.x - box.x + area.width) / scaleX,
            y2: (area.y - box.y + area.height) / scaleY,
        });
        const blurred = kept?.blurred ?? reduced;
        buffers.setUniforms(shown.pipeline, {
            shape_shift_u: (area.x - blurred.x) / reduction / shown.width,
            shape_shift_v: (area.y - blurred.y) / reduction / shown.height,
            shape_max_u: (blurred.width - 0.5) / shown.width,
            shape_max_v: (blurred.height - 0.5) / shown.height,
            shape_span_u: shown.u,
            shape_span_v: shown.v,
            shape_area_width: area.width,
            shape_area_height: area.height,
            shape_x: area.x - box.x - this.inset * scaleX,
            shape_y: area.y - box.y - this.inset * scaleY,
            shape_width: box.width - 2 * this.inset * scaleX,
            shape_height: box.height - 2 * this.inset * scaleY,
            shape_radius: this.cornerRadius * Math.min(scaleX, scaleY),
            shape_brightness: this.brightness,
            shape_opacity: opacity / 255,
            shape_solid: this.solid ? 1 : 0,
            shape_dim: this.dim,
        });
        this._put(node, shown);
        if (kept) {
            kept.stale = false;
            kept.area = areaKey;
            kept.geometry = geometry;
        }
    }

    // The blur `shown` is put on screen.
    _put(node, shown) {
        const shape = Clutter.PipelineNode.new(shown.pipeline);
        shape.add_texture_rectangle(shown.rect, 0, 0, shown.u, shown.v);
        node.add_child(shape);
    }

    // Buffer that keeps the blur for the screen `view`, painted into `screen`, large enough
    // for `width` × `height` pixels.
    _keptFor(screen, view, width, height) {
        let kept = this._kept.get(screen);
        if (kept && kept.width >= width && kept.height >= height)
            return kept;
        // Unplugged screens: their buffers are released.
        const screens = global.stage.peek_stage_views().map(v => v.get_framebuffer());
        for (const old of this._kept.keys()) {
            if (!screens.includes(old))
                this._kept.delete(old);
        }
        const pipeline = pool.buffers.shape.copy();
        kept = {
            view,
            pipeline,
            width: capacity(width, kept?.width ?? 0),
            height: capacity(height, kept?.height ?? 0),
            stale: true,
            area: [],
            geometry: [],
        };
        kept.framebuffer = pool.buffers.target(kept.width, kept.height, pipeline);
        this._kept.set(screen, kept);
        return kept;
    }

    // The part `area` of the screen is copied, downscaled, then blurred in two passes into
    // `target` (the shared working buffer by default).
    _blur(node, screen, area, reduction, reduced, sigma, target) {
        const {buffers} = pool;
        buffers.reserve(area.width + 2 * reduction, area.height + 2 * reduction);
        const reducedBox = new Clutter.ActorBox({x1: 0, y1: 0, x2: reduced.width, y2: reduced.height});
        const u = reduced.width / buffers.smallWidth;
        const v = reduced.height / buffers.smallHeight;
        // `blur_max_*`: last texel of the working buffer that holds the area to blur.
        const blur = {
            blur_sigma: sigma,
            blur_max_u: (reduced.width - 0.5) / buffers.smallWidth,
            blur_max_v: (reduced.height - 0.5) / buffers.smallHeight,
        };

        // 1. The screen, where the actor is.
        const source = Clutter.BlitNode.new(screen);
        source.add_blit_rectangle(area.x, area.y, 0, 0, area.width, area.height);
        this._fill(node, buffers.full, source);

        // 2. It is downscaled, along the grid of the screen.
        buffers.setUniforms(buffers.reduce, {
            reduce_step_u: reduction / 4 / buffers.width,
            reduce_step_v: reduction / 4 / buffers.height,
            reduce_max_u: (area.width - 0.5) / buffers.width,
            reduce_max_v: (area.height - 0.5) / buffers.height,
        });
        const left = reduced.x - area.x;
        const top = reduced.y - area.y;
        const reduce = Clutter.PipelineNode.new(buffers.reduce);
        reduce.add_texture_rectangle(reducedBox, left / buffers.width, top / buffers.height,
            (left + reduced.width * reduction) / buffers.width, (top + reduced.height * reduction) / buffers.height);
        this._fill(node, buffers.small, reduce);

        // 3. Horizontal blur, then vertical.
        buffers.setUniforms(buffers.horizontal, {...blur, blur_step_x: 1 / buffers.smallWidth, blur_step_y: 0});
        const horizontal = Clutter.PipelineNode.new(buffers.horizontal);
        horizontal.add_texture_rectangle(reducedBox, 0, 0, u, v);
        this._fill(node, buffers.pass, horizontal);

        buffers.setUniforms(buffers.vertical, {...blur, blur_step_x: 0, blur_step_y: 1 / buffers.smallHeight});
        const vertical = Clutter.PipelineNode.new(buffers.vertical);
        vertical.add_texture_rectangle(reducedBox, 0, 0, u, v);
        this._fill(node, target ?? buffers.blurred, vertical);
    }

    // `content` is painted into the working buffer `framebuffer`.
    _fill(node, framebuffer, content) {
        const layer = Clutter.LayerNode.new_to_framebuffer(framebuffer, pool.buffers.blank);
        layer.add_child(content);
        node.add_child(layer);
    }

    // Position of a stage rectangle within the framebuffer of the screen `view`, in pixels.
    _screenBox(x, y, width, height, view) {
        let scale = 1;
        if (view) {
            const layout = new Mtk.Rectangle();
            view.get_layout(layout);
            x -= layout.x;
            y -= layout.y;
            scale = view.get_scale();
        }
        return {x: x * scale, y: y * scale, width: width * scale, height: height * scale};
    }
});

// Blur of the screen under a rounded rectangle. It extends PADDING beyond the rectangle so
// that the blur keeps clean edges.
class BlurLayer {
    constructor() {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._effect = new BackgroundBlur();
        this._effect.inset = PADDING;
        this._effect.radius = BLUR_RADIUS * scale;
        this._effect.brightness = BLUR_BRIGHTNESS;
        this.actor = new Clutter.Actor({name: LAYER_NAME, reactive: false});
        this.actor.add_effect(this._effect);
    }

    // Rectangle (x, y, width, height) in the blur's parent, and its corner radius.
    // Called on every frame: does nothing as long as nothing moves.
    place(...values) {
        const geometry = values.map(Math.round);
        // Actor not laid out yet: its position is unknown, we wait for the next frame.
        if (geometry.some(Number.isNaN) || this._geometry?.every((value, i) => value === geometry[i]))
            return;
        this._geometry = geometry;
        const [x, y, width, height, radius] = geometry;

        this.actor.set_position(x - PADDING, y - PADDING);
        this.actor.set_size(width + 2 * PADDING, height + 2 * PADDING);
        this._effect.cornerRadius = radius;
    }

    destroy() {
        this.actor.destroy();
    }
}

// Rounded-corner blur of what lies behind `target` (windows and wallpaper).
// `top` is the shown actor that slides, fades or opens: the blur follows it. `radius`: that of the
// theme when left out.
export class BackdropBlur {
    constructor({target, top, radius}) {
        this._target = target;
        this._top = top;
        this._radius = radius;
    }

    enable() {
        // The blur only exists while `top` is visible: nothing runs for a closed menu or a hidden
        // island. No blur in the overview, which has its own background.
        const syncVisible = () => this._syncVisible();
        Main.overview.connectObject('showing', syncVisible, 'hidden', syncVisible, this);
        this._top.connectObject('notify::visible', syncVisible, 'notify::opacity', syncVisible, this);
        this._syncVisible();
    }

    disable() {
        Main.overview.disconnectObject(this);
        this._top.disconnectObject(this);
        this._target.remove_style_class_name(SOLID_CLASS);
        this._hide();
    }

    _syncVisible() {
        if (Main.overview.visible)
            this._target.add_style_class_name(SOLID_CLASS);
        else
            this._target.remove_style_class_name(SOLID_CLASS);

        const visible = this._top.visible && this._top.opacity > 0 && !Main.overview.visible;
        if (visible && !this._layer)
            this._show();
        else if (!visible && this._layer)
            this._hide();
    }

    _show() {
        this._layer = new BlurLayer();
        this._top.get_parent().insert_child_below(this._layer.actor, this._top);
        this._bindings = ['translation-x', 'translation-y'].map(property =>
            this._top.bind_property(property, this._layer.actor, property, GObject.BindingFlags.SYNC_CREATE));
        // `target` can fade on its own inside `top` (window previews of Alt+Tab, on-screen keyboard).
        const fade = () => (this._layer.actor.opacity = Math.round(this._top.opacity * this._target.opacity / 255));
        for (const actor of new Set([this._top, this._target]))
            actor.connectObject('notify::opacity', fade, this._layer);
        fade();
        this._shownRadius = this._radius ?? this._target.get_theme_node().get_border_radius(St.Corner.TOPLEFT);

        // Realigned at the end of each frame, once layout is done: size signals sometimes arrive
        // before the final position and used to leave the blur offset.
        global.stage.connectObject('after-update', () => this._sync(), this);
        this._sync();
    }

    _hide() {
        global.stage.disconnectObject(this);
        if (this._layer) {
            this._top.disconnectObject(this._layer);
            this._target.disconnectObject(this._layer);
        }
        this._bindings?.forEach(binding => binding.unbind());
        this._bindings = null;
        this._layer?.destroy();
        this._layer = null;
    }

    // On `target` at its resting place, without the slide or the animation in progress.
    _sync() {
        this._stayUnderTop();
        const [x, y] = this._target.get_transformed_position();
        const [width, height] = this._target.get_transformed_size();
        const left = x - this._top.translation_x;
        const top = y - this._top.translation_y;
        // The blur is placed in the parent of `top`, which is not always at the screen's top left.
        const [parentX, parentY] = this._layer.actor.get_parent().get_transformed_position();
        // Rounder than half its side (the pill of the volume), a shape is a half circle.
        const radius = Math.min(this._shownRadius, width / 2, height / 2);
        this._layer.place(left - parentX, top - parentY, width, height, radius);
    }

    // GNOME raises some actors after showing them (volume, names): the blur goes along. Other
    // blurs may sit in between: those of the same `top` on the other screens.
    _stayUnderTop() {
        const {actor} = this._layer;
        let next = actor.get_next_sibling();
        while (next?.name === LAYER_NAME)
            next = next.get_next_sibling();
        if (next !== this._top)
            actor.get_parent().set_child_below_sibling(actor, this._top);
    }
}
