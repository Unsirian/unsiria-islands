import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {BackgroundBlur, BLUR_BRIGHTNESS, BLUR_RADIUS} from './blur.js';
import {windowBackgroundIsTranslucent} from './lib/theme.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

// Arrondi des fenêtres libadwaita (applis GNOME récentes), repris pour toutes les autres.
const RADIUS = 15;
// Clutter dessine un élément à effet dans une image un peu plus grande que lui :
// 2 px avant, 1 px après (voir _clutter_actor_box_enlarge_for_effects).
const TEXTURE_OFFSET = 2;
const TEXTURE_EXTRA = 3;
const TYPES = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG];

async function readText(path) {
    try {
        const [contents] = await Gio.File.new_for_path(path).load_contents_async(null);
        return new TextDecoder().decode(contents);
    } catch {
        return '';
    }
}

// Sans thème GTK 4 translucide, il n'y a rien à voir derrière les fenêtres : inutile de flouter.
async function themeIsTranslucent() {
    return windowBackgroundIsTranslucent(await readText(`${GLib.get_user_config_dir()}/gtk-4.0/gtk.css`));
}

// Les applis libadwaita dessinent déjà leurs coins arrondis et suivent ce thème.
// On les reconnaît à la bibliothèque chargée par leur processus.
async function usesAdwaita(window) {
    const pid = window.get_pid();
    return pid > 0 && (await readText(`/proc/${pid}/maps`)).includes('libadwaita-1');
}

// Arrondit les coins du cadre `rect` de la fenêtre. L'ombre et le fin contour dessinés
// autour par l'appli suivent la courbe : à chaque coin, un point situé à une distance d
// de l'arrondi reprend la couleur du point situé à la même distance d'un bord droit.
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
    constructor(window, radius) {
        super();
        this._window = window;
        this._radius = radius;
    }

    vfunc_get_static_snippet() {
        return Cogl.Snippet.new(Cogl.SnippetHook.FRAGMENT, CORNERS_DECLARATIONS, CORNERS_CODE);
    }

    // La fenêtre et son ombre sont dessinées dans une image : à chaque redessin, on y situe
    // le cadre. Calculé ici, et pas sur un signal, pour avoir la taille réellement dessinée.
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
});

// Flou de ce qui se trouve réellement derrière une fenêtre : fond d'écran et autres fenêtres.
class WindowBlur {
    constructor(windowActor) {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this.effect = new BackgroundBlur();
        this.effect.radius = BLUR_RADIUS * scale;
        this.effect.brightness = BLUR_BRIGHTNESS;
        this.actor = new Clutter.Actor();
        this.actor.add_effect(this.effect);
        windowActor.insert_child_at_index(this.actor, 0);
    }
}

// Cohérence des fenêtres : les applis libadwaita, quand le thème les rend translucides,
// floutent ce qui se trouve derrière elles ; toutes les autres reçoivent les mêmes coins arrondis.
export class WindowLook {
    enable() {
        this._actors = new Set();
        this._blurs = new Map();
        this._corners = new Map();
        this._translucent = themeIsTranslucent();
        this._scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;

        global.window_manager.connectObject('map', (wm, actor) => this._add(actor), this);
        for (const actor of global.get_window_actors())
            this._add(actor);
    }

    disable() {
        global.window_manager.disconnectObject(this);
        global.stage.disconnectObject(this);
        for (const actor of this._actors) {
            actor.disconnectObject(this);
            actor.meta_window.disconnectObject(this);
        }
        for (const blur of this._blurs.values())
            blur.actor.destroy();
        for (const corners of this._corners.values())
            corners.get_actor()?.remove_effect(corners);
        this._actors = null;
        this._blurs = null;
        this._corners = null;
        this._watchingCovered = false;
    }

    _add(actor) {
        const window = actor.meta_window;
        if (this._actors.has(actor))
            return;
        this._actors.add(actor);
        actor.connectObject('destroy', () => {
            window.disconnectObject(this);
            this._actors.delete(actor);
            this._blurs.delete(window);
            this._corners.delete(window);
        }, this);

        if (TYPES.includes(window.window_type))
            this._decorate(window, actor);
    }

    async _decorate(window, actor) {
        const [adwaita, translucent] = await Promise.all([usesAdwaita(window), this._translucent]);
        // Extension désactivée ou fenêtre fermée pendant la lecture.
        if (!this._actors?.has(actor))
            return;
        if (adwaita && !translucent)
            return;

        if (adwaita) {
            // Branché une seule fois : rebranché à chaque retour à zéro fenêtre floutée, le
            // contrôle tournait plusieurs fois par image.
            if (!this._watchingCovered) {
                this._watchingCovered = true;
                global.stage.connectObject('before-update', () => this._hideCoveredBlurs(), this);
            }
            this._blurs.set(window, new WindowBlur(actor));
        } else {
            this._corners.set(window, new WindowCorners(window, RADIUS * this._scale));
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
        // Agrandie, en mosaïque, en plein écran ou jeu qui couvre l'écran : coins carrés,
        // comme dans GNOME, et aucun effet sur la fenêtre.
        const square = window.is_monitor_sized() ||
            window.maximized_horizontally || window.maximized_vertically;

        const blur = this._blurs.get(window);
        if (blur) {
            const frame = window.get_frame_rect();
            const buffer = window.get_buffer_rect();
            blur.effect.cornerRadius = square ? 0 : RADIUS * this._scale;
            blur.actor.set_position(frame.x - buffer.x, frame.y - buffer.y);
            blur.actor.set_size(frame.width, frame.height);
            blur.effect.refresh();
        }

        const corners = this._corners.get(window);
        if (corners && square === Boolean(corners.get_actor())) {
            if (square)
                actor.remove_effect(corners);
            else
                actor.add_effect(corners);
        }
    }

    // Avant chaque image : un flou entièrement caché par une fenêtre posée au-dessus ne sert
    // à rien (jeu en plein écran, navigateur agrandi…), on le coupe. Revu à chaque image
    // pour suivre sans retard les animations d'ouverture et de fermeture.
    _hideCoveredBlurs() {
        if (this._blurs.size === 0)
            return;
        // Dans la vue d'ensemble, les fenêtres sont étalées : chacune se voit et garde son flou.
        const spread = Main.overview.visible;
        const actors = global.get_window_actors();
        for (const [window, blur] of this._blurs) {
            const index = actors.indexOf(window.get_compositor_private());
            // Fenêtre en cours de fermeture : on ne change plus rien.
            if (index < 0)
                continue;
            const rect = window.get_frame_rect();
            blur.actor.visible = spread || !actors.some((actor, i) => i > index && this._covers(actor, rect));
        }
    }

    // Fenêtre affichée en entier, sans animation en cours, qui recouvre tout le rectangle.
    // Une fenêtre floutée compte aussi : son propre flou brouille déjà tout ce qu'elle recouvre.
    _covers(actor, rect) {
        const window = actor.meta_window;
        return window.get_compositor_private() === actor && actor.visible &&
            actor.opacity === 255 && actor.scale_x === 1 && actor.scale_y === 1 &&
            window.get_frame_rect().contains_rect(rect);
    }
}
