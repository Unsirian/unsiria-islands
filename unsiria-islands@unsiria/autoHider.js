import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {isGame, usedOverFullscreen} from './lib/game.js';
import {anyWindowCovers} from './lib/overlap.js';
import {shouldShow} from './lib/visibility.js';

const HIDE_DELAY_MS = 150;
const RECHECK_MS = 500;
const HIDE_ANIMATION_MS = 200;
const SHOW_ANIMATION_MS = 250;
const EDGE_PX = 4;
const REVEAL_DELAY_MS = 200;
const SWIPE_HOLD_MS = 4000;
const MOVE_CHECK_MS = 50;

// The few pixels between the screen edge and the actor. They reveal the actor while it is hidden,
// then belong to the buttons next to them: a pointer pushed against the edge is on a button.
const EdgeStrip = GObject.registerClass(
class UnsiriaIslandsEdgeStrip extends St.Widget {
    _init(buttons) {
        super._init({reactive: true});
        this._buttons = buttons;
    }

    vfunc_pick(context) {
        super.vfunc_pick(context);
        const [left] = this.get_transformed_position();
        for (const button of this._buttons()) {
            if (!button?.mapped || !button.reactive)
                continue;
            const x1 = button.get_transformed_position()[0] - left;
            const x2 = x1 + button.get_transformed_size()[0];
            context.log_pick(new Clutter.ActorBox({x1, x2, y1: 0, y2: this.height}), button);
        }
    }
});

// Slides `actor` off the screen when a window overlaps `rectActor`, and brings it back
// when the pointer touches the screen edge (`edge`), or a finger swipes in from it. `buttonBox`
// holds its buttons, each in a container. Over a fullscreen app it only comes when called; over a
// fullscreen game in use, never. GNOME must not track fullscreen for `actor`: it is done here.
export class AutoHider {
    constructor({actor, rectActor = actor, buttonBox, edge}) {
        this._actor = actor;
        this._rectActor = rectActor;
        this._buttonBox = buttonBox;
        this._edge = edge;
    }

    enable() {
        this._hidden = false;
        this._revealed = false;
        this._swiped = false;
        this._windows = new Set();
        this._pinning = new Set();

        this._trigger = new EdgeStrip(
            () => this._hidden ? [] : this._buttonBox.get_children().map(container => container.child));
        Main.layoutManager.addChrome(this._trigger, {
            affectsStruts: false,
            trackFullscreen: false,
        });
        this._trigger.connect('enter-event', () => this._onEdgeEntered());
        this._trigger.connect('leave-event', () => this._onEdgeLeft());
        this._placeTrigger();

        this._rectActor.reactive = true;
        this._rectActor.track_hover = true;
        this._rectActor.connectObject('notify::hover', () => this._onHoverChanged(), this);

        // Touch screens have no pointer to push against the edge: a swipe in from that edge
        // shows the actor for a moment. At the bottom that swipe is GNOME's own, the one that
        // brings up the on-screen keyboard (a second one would never get it). At the top, ours
        // only takes the finger while the actor is hidden: the rest of the time that swipe
        // stays the window's (dragging a title bar).
        if (this._edge === 'top') {
            this._ownSwipe = new Shell.EdgeDragGesture({name: 'Unsiria Islands top swipe', side: St.Side.TOP});
            this._ownSwipe.connect('may-recognize',
                () => this._hidden && Main.actionMode === Shell.ActionMode.NORMAL && !this._inGame());
            global.stage.add_action(this._ownSwipe);
        }
        this._swipe = this._ownSwipe ?? Main.keyboard?._bottomDragGesture;
        this._swipe?.connectObject('end', () => this._onSwiped(), this);

        const update = () => this._update();
        global.display.connectObject(
            'window-created', (_display, window) => this._watchWindow(window),
            'restacked', update,
            'in-fullscreen-changed', update,
            'notify::focus-window', update,
            this);
        global.workspace_manager.connectObject('active-workspace-changed', update, this);
        Main.overview.connectObject('showing', update, 'hidden', update, this);
        Main.layoutManager.connectObject(
            'monitors-changed', () => {
                this._placeTrigger();
                update();
            },
            // At startup the screen is zoomed during the animation: we realign afterwards.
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
        this._clearTimeout('_moveId');
        this._clearTimeout('_swipeId');

        this._swipe?.disconnectObject(this);
        this._swipe = null;
        if (this._ownSwipe)
            global.stage.remove_action(this._ownSwipe);
        this._ownSwipe = null;

        for (const window of this._windows)
            window.disconnectObject(this);
        this._windows = null;

        global.display.disconnectObject(this);
        global.workspace_manager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        for (const actor of this._pinning)
            actor.disconnectObject(this);
        this._pinning = null;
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

    // As long as `actor`, something it holds, is visible, windows no longer hide it.
    pin(actor) {
        if (this._pinning.has(actor))
            return;
        this._pinning.add(actor);
        actor.connectObject('notify::visible', () => this._update(), this);
        this._update();
    }

    _watchWindow(window) {
        if (this._windows.has(window))
            return;
        this._windows.add(window);
        const update = () => this._update();
        // A window being dragged or resized moves on every frame: checked a few times per
        // second only, which the hiding delay and the slide make unnoticeable.
        const updateSoon = () => {
            this._moveId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, MOVE_CHECK_MS, () => {
                this._moveId = 0;
                this._update();
                return GLib.SOURCE_REMOVE;
            });
        };
        window.connectObject(
            'position-changed', updateSoon,
            'size-changed', updateSoon,
            'notify::minimized', update,
            'unmanaged', () => {
                window.disconnectObject(this);
                this._windows.delete(window);
                update();
            },
            this);
        update();
    }

    // Reveal zone: the screen edge, only across the width of the actor.
    _placeTrigger() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor || !this._trigger)
            return;
        const {x, width} = this._rect();
        // Actor not laid out yet: position unknown, the next update will handle it.
        if (Number.isNaN(x))
            return;
        const y = this._edge === 'top' ? monitor.y : monitor.y + monitor.height - EDGE_PX;
        this._trigger.set_position(x, y);
        this._trigger.set_size(width, EDGE_PX);
    }

    // Hidden, the strip steps aside as soon as it has seen the pointer: a click there is for the
    // window (the tabs of a maximized browser…). The actor comes if the pointer stays.
    _onEdgeEntered() {
        if (!this._hidden) {
            this._revealed = true;
            return;
        }
        this._trigger.reactive = false;
        this._clearTimeout('_revealId');
        this._revealId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REVEAL_DELAY_MS, () => {
            const atEdge = this._pointerAtEdge();
            const [, , state] = global.get_pointer();
            if (atEdge && state & Clutter.ModifierType.BUTTON1_MASK)   // a window being dragged
                return GLib.SOURCE_CONTINUE;
            this._revealId = 0;
            this._trigger.reactive = true;
            this._revealed = atEdge;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    // The pointer leaves the edge: the actor only stays shown if the pointer moves onto it.
    _onEdgeLeft() {
        if (!this._trigger.reactive)
            return;
        this._revealed = false;
        this._update();
    }

    _pointerAtEdge() {
        const [x, y] = global.get_pointer();
        const {x: left, y: top, width, height} = this._trigger;
        return x >= left && x < left + width && y >= top && y < top + height;
    }

    _onHoverChanged() {
        if (!this._rectActor.hover)
            this._revealed = false;
        this._update();
    }

    // A finger swiped in from the edge: shown long enough to reach it. A menu opened from it
    // keeps it shown afterwards, as with the pointer.
    _onSwiped() {
        // The swipe just brought up the on-screen keyboard: the dock would sit under it.
        if (!this._ownSwipe && Main.keyboard._keyboard)
            return;
        this._swiped = true;
        this._update();
        this._clearTimeout('_swipeId');
        this._swipeId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SWIPE_HOLD_MS, () => {
            this._swipeId = 0;
            this._swiped = false;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    // Held in place by the pointer, the screen edge, a swipe or the keyboard (Ctrl+Alt+Tab
    // puts the keyboard focus in it).
    _held() {
        const focus = global.stage.key_focus;
        return this._rectActor.hover || (this._revealed && this._pointerAtEdge()) || this._swiped ||
            (focus !== null && this._actor.contains(focus));
    }

    // Rectangle of the actor at its resting place (without the slide in progress). Its width
    // is the one of `actor`: while hidden, GNOME's panel asks for the whole monitor width,
    // which stretched the reveal zone to the right edge of the screen.
    _rect() {
        const [x] = this._actor.get_transformed_position();
        const [width] = this._actor.get_transformed_size();
        const [, y] = this._rectActor.get_transformed_position();
        const [, height] = this._rectActor.get_transformed_size();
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

    _inFullscreen() {
        return !Main.overview.visible && Boolean(Main.layoutManager.primaryMonitor?.inFullscreen);
    }

    // Fullscreen game: nothing is shown on top of it, as in GNOME. The window asked is the last
    // one used; without any (old-style games cover the screen on their own), it is a game. Once the
    // user is on another window over the game, it is like any fullscreen app.
    _inGame() {
        if (!this._inFullscreen())
            return false;
        const monitor = Main.layoutManager.primaryIndex;
        const workspace = global.workspace_manager.get_active_workspace();
        // GNOME puts first the windows of other workspaces that ask for attention: not in sight.
        const windows = global.display.get_tab_list(Meta.TabList.NORMAL_ALL, workspace)
            .filter(w => w.get_monitor() === monitor && !w.minimized && w.located_on_workspace(workspace));
        if (usedOverFullscreen(windows.map(w => ({fullscreen: w.is_fullscreen()}))))
            return false;
        const window = windows.find(w => w.is_fullscreen());
        if (!window)
            return true;
        const app = Shell.WindowTracker.get_default().get_window_app(window);
        const info = app?.get_app_info();
        let program = null;
        try {
            program = GLib.file_read_link(`/proc/${window.get_pid()}/exe`);
        } catch {
            // Another account's process, or gone.
        }
        return isGame({
            categories: info ? info.get_categories() ?? '' : null,
            wmClass: window.get_wm_class(),
            program,
        });
    }

    _covered() {
        return anyWindowCovers(this._rect(), this._coveringWindows());
    }

    _shouldShow(covered) {
        const inOverview = Main.overview.visible;
        const inFullscreen = this._inFullscreen();
        return !this._inGame() && shouldShow({
            covered,
            hovered: this._held(),
            // Over a fullscreen app, a menu or a recording keeps it there, but does not call it.
            menuOpen: !inOverview && Main.modalCount > 0 && !(inFullscreen && this._hidden),
            inOverview,
            pinned: !inFullscreen && [...this._pinning].some(actor => actor.visible),
        });
    }

    _update() {
        if (!this._trigger)
            return;

        this._placeTrigger();
        const inGame = this._inGame();
        this._trigger.visible = !inGame;
        if (inGame) {
            this._hideNow();
            return;
        }
        const covered = this._covered();
        if (this._shouldShow(covered)) {
            this._clearTimeout('_hideId');
            this._slide(false);
            // Kept visible by the pointer, the keyboard or a menu: check again later.
            if (covered && !Main.overview.visible)
                this._scheduleRecheck();
        } else if (this._hidden && !this._actor.get_transition('opacity')) {
            // Shown again by someone else: it stays hidden for good.
            this._actor.hide();
        } else if (!this._hidden && !this._hideId) {
            this._hideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, HIDE_DELAY_MS, () => {
                this._hideId = 0;
                if (!this._shouldShow(this._covered()))
                    this._slide(true);
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    // Shows right away, without sliding: a menu of the island is opening (from the keyboard,
    // for example) and must be placed below it, or Ctrl+Alt+Tab is about to list what is on
    // screen. The recheck hides it again once the menu is closed and the keyboard gone. Returns
    // false in a fullscreen game, where the island stays hidden.
    revealNow() {
        if (this._inGame())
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

    // Gone at once, without sliding: a game takes the screen.
    _hideNow() {
        this._clearTimeout('_hideId');
        this._clearTimeout('_revealId');
        this._trigger.reactive = true;
        this._revealed = false;
        this._swiped = false;
        if (this._hidden && !this._actor.visible)
            return;
        this._hidden = true;
        this._actor.remove_all_transitions();
        this._actor.translation_y = this._hiddenOffset();
        this._actor.opacity = 0;
        this._actor.hide();
        Main.layoutManager._queueUpdateRegions();
    }

    // How far it slides to leave the screen.
    _hiddenOffset() {
        const distance = this._actor.height + EDGE_PX;
        return this._edge === 'top' ? -distance : distance;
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
        // Slides towards the edge while fading out, comes back while fading in. Once hidden it
        // no longer exists: no click swallowed on a neighboring monitor, nothing shown in fullscreen.
        this._actor.ease({
            translation_y: hide ? this._hiddenOffset() : 0,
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
