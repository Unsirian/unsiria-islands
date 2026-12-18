import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Mtk from 'gi://Mtk';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {capacity, downscale, refreshGroup, visibleArea} from './lib/blurArea.js';

export const BLUR_RADIUS = 30;
// Assombri un peu : une fenêtre blanche derrière ne délave pas le verre.
export const BLUR_BRIGHTNESS = 0.85;
// Marge autour de la zone floutée : le flou y puise ses couleurs, sans bord sombre.
const PADDING = 40;
// Un flou est recalculé au plus toutes les 16 ms (60 fois par seconde), même sur un écran plus
// rapide : à travers le verre, la différence ne se voit pas. Entre deux, il est gardé en mémoire.
const REFRESH_INTERVAL = 16;
// Clutter redessine quelques pixels de plus que le rectangle demandé.
const REDRAW_MARGIN = 4;
// Posée sur l'élément quand il n'y a pas de flou derrière lui : son verre devient opaque (stylesheet.css).
const SOLID_CLASS = 'unsiria-islands-solid';

// Flou gaussien en deux passes (horizontale puis verticale), le même calcul que celui de
// GNOME (clutter-blur.c), chacune dans une image de travail : faite directement à l'écran,
// la seconde floutait un peu moins. `blur_max_*` : dernier point de l'image de travail qui contient
// la zone à flouter, pour ne pas puiser dans ce qui traîne autour.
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

// Dernière étape : le flou est assombri puis découpé en rectangle arrondi. `shape_x`,
// `shape_y` : où se trouve, dans ce rectangle, le coin de la partie dessinée.
const SHAPE_DECLARATIONS = `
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
`;

const SHAPE_CODE = `
vec2 p = cogl_tex_coord_in[0].xy / vec2(shape_span_u, shape_span_v)
    * vec2(shape_area_width, shape_area_height) + vec2(shape_x, shape_y);
vec2 half_size = vec2(shape_width, shape_height) * 0.5;
vec2 q = abs(p - half_size) - (half_size - vec2(shape_radius));
float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - shape_radius;
float inside = clamp(0.5 - d, 0.0, 1.0) * shape_opacity;
cogl_color_out = vec4(cogl_color_out.rgb * shape_brightness * inside, inside);
`;

// Images de travail du flou, gardées d'une image à l'autre ; un seul jeu sert à tous les
// flous, dessinés l'un après l'autre. Le flou de GNOME en recrée à chaque dessin : dès
// que quelque chose bouge, sur un écran à 360 images par seconde, le bureau n'arrivait
// plus à suivre.
class BlurBuffers {
    constructor() {
        this._context = global.stage.context.get_backend().get_cogl_context();
        this.width = 0;
        this.height = 0;
        this._sent = new WeakMap();
        // Sert à remplir une image de travail : rien n'est dessiné avec.
        this.blank = Cogl.Pipeline.new(this._context);
        this.reduce = this._pipeline();
        this.horizontal = this._pipeline(BLUR_DECLARATIONS, BLUR_CODE);
        this.vertical = this._pipeline(BLUR_DECLARATIONS, BLUR_CODE);
        this.shape = this._pipeline(SHAPE_DECLARATIONS, SHAPE_CODE);
        // La dernière étape se pose sur l'écran ; les autres remplacent ce qu'il y a dessous.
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

    // Images de travail assez grandes pour une zone de `width` × `height` pixels : `full`
    // reçoit l'image à flouter ; `small`, `pass` et `blurred` (moitié moins grandes) sa
    // réduction, puis le flou après chaque passe. Une image par étape : la carte graphique
    // ne garantit pas l'ordre si on en relit une qu'on réécrit dans le même dessin.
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

    // Réglages d'un dessin, envoyés à la carte graphique seulement quand ils changent.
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

    // Image de travail, lue ensuite par `reader`.
    target(width, height, reader) {
        // Même précision que l'image d'un écran HDR ; ordinaire si la carte ne sait pas faire.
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

// Ce que tous les flous affichés partagent : les images de travail, et le rythme auquel ils
// sont refaits.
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
        // Plus aucun flou : tout est rendu.
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = 0;
        this.buffers = null;
    }

    // `effect` vient d'être redessiné depuis sa mémoire : quelque chose a bougé à cet endroit,
    // peut-être derrière lui. Il sera refait, REFRESH_INTERVAL au plus tôt après la dernière fois.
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

// Flou aux coins arrondis de ce qui est déjà dessiné à l'écran sous son élément : cette image
// est réduite, floutée en deux passes, puis posée à l'écran, assombrie et découpée.
// Le flou est gardé en mémoire : tant que rien ne bouge derrière, le redessiner ne coûte rien.
export const BackgroundBlur = GObject.registerClass(
class BackgroundBlur extends Clutter.Effect {
    // Marge de l'élément laissée hors du rectangle arrondi : le flou y puise ses couleurs.
    inset = 0;
    // Rayon des coins, 0 pour des coins carrés.
    cornerRadius = 0;
    // Rayon du flou et assombrissement, comme pour le flou de GNOME.
    radius = 0;
    brightness = 1;
    // Flou gardé, pour l'image de chaque écran où l'élément se dessine.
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

    // Le flou sera refait au prochain dessin. Ce dessin porte sur tout l'élément : l'écran
    // relu dessous est alors à jour partout (dessiné en partie, il garderait ailleurs l'image
    // précédente, avec l'élément lui-même dessus).
    refresh() {
        for (const kept of this._kept.values())
            kept.stale = true;
        this.get_actor()?.queue_redraw();
    }

    // Rectangle de l'élément à l'écran, null s'il n'est pas affiché.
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
        // Dans une copie de l'élément (vignette de la vue d'ensemble, changement d'espace de
        // travail), ce qui est dessiné dessous n'est pas ce qu'il y a derrière lui : la copie
        // reprend le dernier flou gardé, pour rester en verre dépoli.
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

        // Cas de loin le plus fréquent, à chaque image quand l'élément ou ce qui est posé dessus
        // se redessine : rien n'a bougé, le flou gardé est reposé tel quel. Ce qu'il y a
        // derrière a peut-être changé : il sera refait sous peu.
        let kept = this._kept.get(framebuffer);
        if (kept && !kept.stale && geometry.every((value, i) => value === kept.geometry[i])) {
            pool.ask(this);
            this._put(node, kept);
            return;
        }

        // Pas d'écran pour une capture ou un enregistrement : le flou est fait pour l'occasion.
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
        const reducedWidth = Math.ceil(area.width / reduction);
        const reducedHeight = Math.ceil(area.height / reduction);
        if (view)
            kept = this._keptFor(framebuffer, view, reducedWidth, reducedHeight);

        // Refait si on l'a demandé, ou si l'élément a changé de place ou de taille. Dans les deux
        // cas ce dessin porte sur tout l'élément : l'écran relu dessous est à jour partout.
        const areaKey = [area.x, area.y, area.width, area.height];
        if (!kept || kept.stale || !areaKey.every((value, i) => value === kept.area[i])) {
            // GNOME floute avec un écart-type égal à la moitié du rayon demandé.
            this._blur(node, framebuffer, area, reduction, this.radius * scaleX / 2 / reduction, kept?.framebuffer);
        } else {
            pool.ask(this);
        }

        // Le flou, assombri et découpé, est posé à l'écran sur la partie visible de l'élément.
        const shown = kept ?? {pipeline: buffers.shape, width: buffers.smallWidth, height: buffers.smallHeight};
        shown.u = reducedWidth / shown.width;
        shown.v = reducedHeight / shown.height;
        shown.rect = new Clutter.ActorBox({
            x1: (area.x - box.x) / scaleX,
            y1: (area.y - box.y) / scaleY,
            x2: (area.x - box.x + area.width) / scaleX,
            y2: (area.y - box.y + area.height) / scaleY,
        });
        buffers.setUniforms(shown.pipeline, {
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
        });
        this._put(node, shown);
        if (kept) {
            kept.stale = false;
            kept.area = areaKey;
            kept.geometry = geometry;
        }
    }

    // Le flou `shown` est posé à l'écran.
    _put(node, shown) {
        const shape = Clutter.PipelineNode.new(shown.pipeline);
        shape.add_texture_rectangle(shown.rect, 0, 0, shown.u, shown.v);
        node.add_child(shape);
    }

    // Image qui garde le flou pour l'écran `view`, dessiné dans `screen`, assez grande pour
    // `width` × `height` pixels.
    _keptFor(screen, view, width, height) {
        let kept = this._kept.get(screen);
        if (kept && kept.width >= width && kept.height >= height)
            return kept;
        // Écrans débranchés : leurs images sont rendues.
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

    // La partie `area` de l'écran est recopiée, réduite, puis floutée en deux passes dans
    // `target` (par défaut l'image de travail commune).
    _blur(node, screen, area, reduction, sigma, target) {
        const {buffers} = pool;
        buffers.reserve(area.width, area.height);
        const reducedWidth = Math.ceil(area.width / reduction);
        const reducedHeight = Math.ceil(area.height / reduction);
        const reducedBox = new Clutter.ActorBox({x1: 0, y1: 0, x2: reducedWidth, y2: reducedHeight});
        const u = reducedWidth / buffers.smallWidth;
        const v = reducedHeight / buffers.smallHeight;
        // `blur_max_*` : dernier point de l'image de travail qui contient la zone à flouter.
        const blur = {
            blur_sigma: sigma,
            blur_max_u: (reducedWidth - 0.5) / buffers.smallWidth,
            blur_max_v: (reducedHeight - 0.5) / buffers.smallHeight,
        };

        // 1. L'écran, là où se trouve l'élément.
        const source = Clutter.BlitNode.new(screen);
        source.add_blit_rectangle(area.x, area.y, 0, 0, area.width, area.height);
        this._fill(node, buffers.full, source);

        // 2. Il est réduit.
        const reduce = Clutter.PipelineNode.new(buffers.reduce);
        reduce.add_texture_rectangle(reducedBox, 0, 0, area.width / buffers.width, area.height / buffers.height);
        this._fill(node, buffers.small, reduce);

        // 3. Flou horizontal, puis vertical.
        buffers.setUniforms(buffers.horizontal, {...blur, blur_step_x: 1 / buffers.smallWidth, blur_step_y: 0});
        const horizontal = Clutter.PipelineNode.new(buffers.horizontal);
        horizontal.add_texture_rectangle(reducedBox, 0, 0, u, v);
        this._fill(node, buffers.pass, horizontal);

        buffers.setUniforms(buffers.vertical, {...blur, blur_step_x: 0, blur_step_y: 1 / buffers.smallHeight});
        const vertical = Clutter.PipelineNode.new(buffers.vertical);
        vertical.add_texture_rectangle(reducedBox, 0, 0, u, v);
        this._fill(node, target ?? buffers.blurred, vertical);
    }

    // `content` est dessiné dans l'image de travail `framebuffer`.
    _fill(node, framebuffer, content) {
        const layer = Clutter.LayerNode.new_to_framebuffer(framebuffer, pool.buffers.blank);
        layer.add_child(content);
        node.add_child(layer);
    }

    // Place dans l'image de l'écran `view`, en pixels, d'un rectangle du bureau.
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

// Flou de l'écran sous un rectangle arrondi. Il déborde de PADDING autour du rectangle pour
// que le flou garde des bords nets.
class BlurLayer {
    constructor() {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._effect = new BackgroundBlur();
        this._effect.inset = PADDING;
        this._effect.radius = BLUR_RADIUS * scale;
        this._effect.brightness = BLUR_BRIGHTNESS;
        this.actor = new Clutter.Actor({reactive: false});
        this.actor.add_effect(this._effect);
    }

    // Rectangle (x, y, width, height) dans le parent du flou, et rayon de ses coins.
    // Appelé à chaque image : ne fait rien tant que rien ne bouge.
    place(...values) {
        const geometry = values.map(Math.round);
        // Élément pas encore mis en page : sa position est inconnue, on attend l'image suivante.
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

// Flou de ce qui se trouve derrière `target` (fenêtres et fond d'écran), aux coins arrondis.
// `top` est l'élément affiché qui glisse, s'efface ou s'ouvre : le flou le suit.
export class BackdropBlur {
    constructor({target, top, radius}) {
        this._target = target;
        this._top = top;
        this._radius = radius;
    }

    enable() {
        // Le flou n'existe que tant que `top` se voit : rien ne tourne pour un menu fermé ou
        // un îlot caché. Pas de flou dans la vue d'ensemble, qui a son propre fond.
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
        this._bindings = ['translation-x', 'translation-y', 'opacity'].map(property =>
            this._top.bind_property(property, this._layer.actor, property, GObject.BindingFlags.SYNC_CREATE));

        // Recalé à la fin de chaque image, une fois la mise en page finie : les signaux de
        // taille arrivent parfois avant la position finale et laissaient le flou décalé.
        global.stage.connectObject('after-update', () => this._sync(), this);
        this._sync();
    }

    _hide() {
        global.stage.disconnectObject(this);
        this._bindings?.forEach(binding => binding.unbind());
        this._bindings = null;
        this._layer?.destroy();
        this._layer = null;
    }

    // Sur `target` à sa place de repos, sans le glissement ni l'animation en cours.
    _sync() {
        const [x, y] = this._target.get_transformed_position();
        const [width, height] = this._target.get_transformed_size();
        const left = x - this._top.translation_x;
        const top = y - this._top.translation_y;
        // Le flou est placé dans le parent de `top`, qui n'est pas toujours en haut à gauche de l'écran.
        const [parentX, parentY] = this._layer.actor.get_parent().get_transformed_position();
        this._layer.place(left - parentX, top - parentY, width, height, this._radius);
    }
}
