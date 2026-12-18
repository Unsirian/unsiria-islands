import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {anyWindowCovers} from './lib/overlap.js';
import {shouldShow} from './lib/visibility.js';

const HIDE_DELAY_MS = 150;
const RECHECK_MS = 500;
const HIDE_ANIMATION_MS = 200;
const SHOW_ANIMATION_MS = 250;
const EDGE_PX = 4;
const REVEAL_DELAY_MS = 200;

// Fait glisser `actor` hors de l'écran quand une fenêtre chevauche `rectActor`,
// et le ramène quand la souris touche le bord de l'écran (`edge`).
export class AutoHider {
    constructor({actor, rectActor = actor, edge}) {
        this._actor = actor;
        this._rectActor = rectActor;
        this._edge = edge;
    }

    enable() {
        this._hidden = false;
        this._revealed = false;
        this._windows = new Set();

        this._trigger = new St.Widget({reactive: true});
        Main.layoutManager.addChrome(this._trigger, {
            affectsStruts: false,
            trackFullscreen: true,
        });
        this._trigger.connect('enter-event', () => this._onEdgeEntered());
        this._trigger.connect('leave-event', () => this._onEdgeLeft());
        this._placeTrigger();

        this._rectActor.reactive = true;
        this._rectActor.track_hover = true;
        this._rectActor.connectObject('notify::hover', () => this._onHoverChanged(), this);

        const update = () => this._update();
        global.display.connectObject(
            'window-created', (_display, window) => this._watchWindow(window),
            'restacked', update,
            'in-fullscreen-changed', update,
            this);
        global.workspace_manager.connectObject('active-workspace-changed', update, this);
        Main.overview.connectObject('showing', update, 'hidden', update, this);
        Main.layoutManager.connectObject(
            'monitors-changed', () => {
                this._placeTrigger();
                update();
            },
            // Au démarrage, l'écran est zoomé pendant l'animation : on se recale ensuite.
            'startup-complete', update,
            this);

        for (const actor of global.get_window_actors())
            this._watchWindow(actor.meta_window);

        this._update();
    }

    disable() {
        this._clearTimeout('_hideId');
        this._clearTimeout('_revealId');
        this._clearTimeout('_recheckId');

        for (const window of this._windows)
            window.disconnectObject(this);
        this._windows = null;

        global.display.disconnectObject(this);
        global.workspace_manager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        this._rectActor.disconnectObject(this);
        this._rectActor.track_hover = false;

        this._trigger.destroy();
        this._trigger = null;

        this._actor.remove_all_transitions();
        this._actor.translation_y = 0;
        this._actor.opacity = 255;
        this._actor.show();
        Main.layoutManager._queueUpdateRegions();
    }

    _watchWindow(window) {
        if (this._windows.has(window))
            return;
        this._windows.add(window);
        const update = () => this._update();
        window.connectObject(
            'position-changed', update,
            'size-changed', update,
            'notify::minimized', update,
            'unmanaged', () => {
                window.disconnectObject(this);
                this._windows.delete(window);
                update();
            },
            this);
        update();
    }

    // Zone de réveil : bord de l'écran, sur la largeur de l'élément seulement.
    _placeTrigger() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || !this._trigger)
            return;
        const {x, width} = this._rect();
        // Élément pas encore mis en page : position inconnue, la prochaine mise à jour le fera.
        if (Number.isNaN(x))
            return;
        const y = this._edge === 'top' ? monitor.y : monitor.y + monitor.height - EDGE_PX;
        this._trigger.set_position(x, y);
        this._trigger.set_size(width, EDGE_PX);
    }

    _onEdgeEntered() {
        this._clearTimeout('_revealId');
        this._revealId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REVEAL_DELAY_MS, () => {
            this._revealId = 0;
            this._revealed = true;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    // La souris quitte le bord : l'élément ne reste affiché que si elle passe dessus.
    _onEdgeLeft() {
        this._clearTimeout('_revealId');
        this._revealed = false;
        this._update();
    }

    _onHoverChanged() {
        if (!this._rectActor.hover)
            this._revealed = false;
        this._update();
    }

    // Rectangle de l'élément à sa place normale (sans le glissement en cours).
    _rect() {
        const [x, y] = this._rectActor.get_transformed_position();
        const [width, height] = this._rectActor.get_transformed_size();
        return {x, y: y - this._actor.translation_y, width, height};
    }

    _coveringWindows() {
        const monitor = Main.layoutManager.primaryIndex;
        const workspace = global.workspace_manager.get_active_workspace();
        return global.display.get_tab_list(Meta.TabList.NORMAL_ALL, workspace)
            .filter(window => window.get_monitor() === monitor)
            .map(window => ({
                rect: window.get_frame_rect(),
                minimized: window.minimized,
                fullscreen: window.is_fullscreen(),
            }));
    }

    // Appli en plein écran (jeu, vidéo) : rien ne s'affiche par-dessus, comme dans GNOME.
    _inFullscreen() {
        return !Main.overview.visible && Boolean(Main.layoutManager.primaryMonitor?.inFullscreen);
    }

    _update() {
        if (!this._trigger)
            return;

        this._placeTrigger();
        const inOverview = Main.overview.visible;
        const covered = anyWindowCovers(this._rect(), this._coveringWindows());
        const show = !this._inFullscreen() && shouldShow({
            covered,
            hovered: this._rectActor.hover || this._revealed,
            menuOpen: !inOverview && Main.modalCount > 0,
            inOverview,
        });

        if (show) {
            this._clearTimeout('_hideId');
            this._slide(false);
            // Gardé visible par la souris ou un menu : revérifier plus tard.
            if (covered && !inOverview)
                this._scheduleRecheck();
        } else if (this._hidden && !this._actor.get_transition('opacity')) {
            // GNOME a pu le réafficher (sortie du plein écran) : il reste caché pour de bon.
            this._actor.hide();
        } else if (!this._hidden && !this._hideId) {
            this._hideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, HIDE_DELAY_MS, () => {
                this._hideId = 0;
                if (this._shouldStillHide())
                    this._slide(true);
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _shouldStillHide() {
        const inOverview = Main.overview.visible;
        return this._inFullscreen() || !shouldShow({
            covered: anyWindowCovers(this._rect(), this._coveringWindows()),
            hovered: this._rectActor.hover || this._revealed,
            menuOpen: !inOverview && Main.modalCount > 0,
            inOverview,
        });
    }

    // Affiche tout de suite, sans glissement : un menu de l'îlot s'ouvre (au clavier par
    // exemple) et doit se placer sous lui. La revérification le recache une fois fermé.
    // Renvoie false en plein écran, où l'îlot reste caché.
    revealNow() {
        if (this._inFullscreen())
            return false;
        this._clearTimeout('_hideId');
        this._actor.remove_all_transitions();
        this._actor.translation_y = 0;
        this._actor.opacity = 255;
        this._actor.show();
        this._hidden = false;
        Main.layoutManager._queueUpdateRegions();
        this._scheduleRecheck();
        return true;
    }

    _scheduleRecheck() {
        if (this._recheckId)
            return;
        this._recheckId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RECHECK_MS, () => {
            this._recheckId = 0;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    _slide(hide) {
        if (this._hidden === hide)
            return;
        this._hidden = hide;
        if (!hide)
            this._actor.show();
        // Glisse vers le bord en s'effaçant, revient en apparaissant. Une fois caché, il
        // n'existe plus : ni clic avalé sur un écran voisin, ni affichage en plein écran.
        const distance = this._actor.height + EDGE_PX;
        this._actor.ease({
            translation_y: hide ? (this._edge === 'top' ? -distance : distance) : 0,
            opacity: hide ? 0 : 255,
            duration: hide ? HIDE_ANIMATION_MS : SHOW_ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_EXPO,
            onStopped: finished => {
                if (finished && this._hidden)
                    this._actor.hide();
                Main.layoutManager._queueUpdateRegions();
            },
        });
    }

    _clearTimeout(name) {
        if (this[name]) {
            GLib.source_remove(this[name]);
            this[name] = 0;
        }
    }
}
