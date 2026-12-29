import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// The timings of the names in GNOME's dash (dash.js), hence of the dock.
const DELAY_MS = 300;
const SHOW_MS = 150;
const HIDE_MS = 100;

// The name of a button that only shows an icon, next to it, once the pointer or the keyboard focus
// stays there. Same look as the names of the dock (stylesheet.css).
export class Tooltip {
    constructor() {
        this._label = new St.Label({style_class: 'dash-label unsiria-islands-name', visible: false});
        Main.layoutManager.uiGroup.add_child(this._label);
    }

    // `text`: a function that returns the name; `above`: one that tells whether it goes above the
    // button rather than below. Both are asked when it shows.
    watch(button, text, above) {
        const sync = () => {
            if (button.hover || button.has_key_focus())
                this._queue(button, text, above);
            else if (this._button === button)
                this.hide();
        };
        button.connectObject(
            'notify::hover', sync,
            'key-focus-in', sync,
            'key-focus-out', sync,
            'clicked', () => this.hide(),
            'notify::mapped', () => this._button === button && this.hide(),
            this);
    }

    unwatch(button) {
        button.disconnectObject(this);
        if (this._button === button)
            this.hide();
    }

    // From one button to the next, the name follows at once, even across the gap between them.
    _queue(button, text, above) {
        const sinceHidden = (GLib.get_monotonic_time() - (this._hiddenAt ?? -Infinity)) / 1000;
        const wait = this._label.visible || sinceHidden < DELAY_MS ? 0 : DELAY_MS;
        this._clearTimeout();
        this._button = button;
        this._timeoutId = GLib.timeout_add_once(GLib.PRIORITY_DEFAULT, wait, () => {
            this._timeoutId = 0;
            this._show(button, text(), above());
        });
    }

    _show(button, text, above) {
        if (!text || !button.mapped)
            return;
        const label = this._label;
        const shown = label.visible;
        label.remove_all_transitions();
        label.text = text;
        label.show();
        Main.layoutManager.uiGroup.set_child_above_sibling(label, null);

        const extents = button.get_transformed_extents();
        const x = extents.get_x() + (extents.get_width() - label.width) / 2;
        const gap = label.get_theme_node().get_length('-y-offset');
        label.set_position(
            Math.round(Math.clamp(x, 0, global.stage.width - label.width)),
            Math.round(above ? extents.get_y() - label.height - gap : extents.get_y() + extents.get_height() + gap));
        if (!shown)
            label.opacity = 0;
        label.ease({opacity: 255, duration: SHOW_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    hide() {
        this._clearTimeout();
        if (this._label.visible)
            this._hiddenAt = GLib.get_monotonic_time();
        this._button = null;
        this._label.ease({
            opacity: 0,
            duration: HIDE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => this._label.hide(),
        });
    }

    _clearTimeout() {
        if (this._timeoutId)
            GLib.source_remove(this._timeoutId);
        this._timeoutId = 0;
    }

    destroy() {
        this._clearTimeout();
        this._label.destroy();
    }
}
