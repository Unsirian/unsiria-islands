import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {QuickMenuToggle, QuickSlider, QuickToggle} from 'resource:///org/gnome/shell/ui/quickSettings.js';

import {BUTTONS, buttonGrid} from './lib/buttonGrid.js';
import {Tooltip} from './tooltip.js';

const MENU_CLASS = 'unsiria-islands-round-menu';
const ROUND_CLASS = 'unsiria-islands-round';
const LIST_CLASS = 'unsiria-islands-has-list';
const ABOVE_CLASS = 'unsiria-islands-above-buttons';
// Settings where GNOME does not let it open.
const DIMMED = 110;
// Named so by GNOME (st-button.c).
const CLICK_GESTURE = 'StButton click gesture';

// Our button names: the Quick Settings field that holds each button…
const FIELDS = {
    _network: 'network',
    _bluetooth: 'bluetooth',
    _powerProfiles: 'power-mode',
    _rfkill: 'airplane-mode',
    _doNotDisturb: 'do-not-disturb',
    _nightLight: 'night-light',
    _darkMode: 'dark-style',   // not offered: the look has a single palette
    _backlight: 'keyboard-backlight',
    _autoRotate: 'auto-rotate',
};
// … or, for the first line of GNOME's menu, its class.
const SYSTEM_BUTTONS = {
    ScreenshotItem: 'screenshot',
    SettingsItem: 'settings',
    LockItem: 'lock',
    ShutdownItem: 'power',
};

// Quick Settings: the sliders first, then round buttons, those chosen in our settings, with
// Settings at the right end and Power Off below it. They are GNOME's own buttons, moved and
// made round: a click does what it did, a right click or a long press opens the list of those
// that have one (networks, power modes…).
// The login and lock screens have a copy of this file and of those it needs.
export class QuickMenu {
    // `chosen`: a function that returns the names of the buttons to show; `makeCaffeine`: one that
    // returns the button that GNOME does not have (caffeine.js). `dimSettings`: where GNOME hides
    // Settings (login and lock screens), it keeps its place, dimmed, and does nothing.
    constructor(chosen, makeCaffeine, {dimSettings = false} = {}) {
        this._chosen = chosen;
        this._makeCaffeine = makeCaffeine;
        this._dimSettings = dimSettings;
    }

    enable() {
        this._quickSettings = Main.panel.statusArea.quickSettings;
        this._menu = this._quickSettings.menu;
        this._grid = this._menu._grid;
        this._layout = this._grid.layout_manager;
        this._columns = this._layout.nColumns;
        this._items = new Map();     // GNOME's items, in its order, with their column span
        this._gestures = new Map();
        this._gaps = [];
        this._tooltip = new Tooltip();

        this._caffeine = this._makeCaffeine();
        this._caffeine.toggle.show();
        this._makeRound(this._caffeine.toggle);
        this._quickSettings._indicators.add_child(this._caffeine.indicator);

        this._menu.box.add_style_class_name(MENU_CLASS);
        // GNOME fills the menu lazily at session startup, other extensions add to it later.
        this._grid.connectObject('child-added', () => this._queueArrange(), this);
        this._queueArrange();
    }

    // Other buttons were chosen.
    update() {
        this._queueArrange();
    }

    // Once per batch of changes, when GNOME is done with them.
    _queueArrange() {
        if (this._queued || this._arranging)
            return;
        this._queued = true;
        Promise.resolve().then(() => {
            this._queued = false;
            if (!this._items || !this._quickSettings._system)
                return;
            this._arranging = true;
            this._arrange();
        }).catch(logError).finally(() => (this._arranging = false));
    }

    _arrange() {
        this._adoptItems();

        const chosen = this._chosen().filter(name => BUTTONS.includes(name));
        const names = this._names();
        const sliders = [];
        const wide = [];
        const buttons = [];
        for (const [item, span] of this._items) {
            if (item instanceof QuickSlider)
                sliders.push(item);
            else if (span > 1)
                wide.push(item);
            else if (!names.has(item) || chosen.includes(names.get(item)))
                buttons.push(item);
            else
                this._take(item);
        }
        for (const [name, button] of this._system) {
            if (chosen.includes(name))
                buttons.push(button);
            else if (BUTTONS.includes(name))
                this._take(button);
        }
        if (chosen.includes('caffeine'))
            buttons.push(this._caffeine.toggle);
        else
            this._take(this._caffeine.toggle);
        // Those of other extensions come last.
        const rank = button => names.has(button) ? BUTTONS.indexOf(names.get(button)) : BUTTONS.length;
        buttons.sort((a, b) => rank(a) - rank(b));

        const visible = buttons.filter(button => button.visible);
        const {columns, cells} = buttonGrid(visible.length,
            ['settings', 'power'].filter(name => this._endButton(name)?.visible));
        if (this._dimmed && this._endButton('settings') !== this._dimmed)
            this._take(this._dimmed);
        this._layout.nColumns = columns;
        this._gaps.forEach(gap => gap.destroy());
        this._gaps = [];
        const line = cells.map(cell => {
            if (typeof cell === 'number')
                return visible[cell];
            if (typeof cell === 'string')
                return this._endButton(cell);
            const gap = new Clutter.Actor();
            gap.show();
            this._gaps.push(gap);
            this._place(gap, cell.gap);
            return gap;
        });
        this._firstButton = line.find(item => !this._gaps.includes(item));

        // The battery stays in GNOME's first line, now below the sliders; apps running in the
        // background stay at the bottom.
        const {_systemItem: battery} = this._quickSettings._system;
        const above = [...sliders, battery];
        const lowest = above.findLast(item => item.visible);
        for (const item of above) {
            if (item === lowest)
                item.add_style_class_name(ABOVE_CLASS);
            else
                item.remove_style_class_name(ABOVE_CLASS);
        }
        const order = [
            ...above, ...line,
            ...buttons.filter(button => !button.visible),
            ...wide.filter(item => item !== battery),
        ];
        order.forEach((item, index) => {
            if (!this._gaps.includes(item))
                this._place(item, sliders.includes(item) || wide.includes(item) ? columns : 1);
            this._grid.set_child_at_index(item, index);
        });
    }

    // Settings or Power Off.
    _endButton(name) {
        const button = this._system.get(name);
        return name === 'settings' && this._dimmed && !button?.visible ? this._dimmed : button;
    }

    // GNOME's items that arrived since the last time.
    _adoptItems() {
        // Its first line is opened: each of its buttons gets a cell of its own.
        if (!this._system) {
            const line = this._quickSettings._system._systemItem;
            this._systemLine = line.child.get_children();
            this._system = new Map(this._systemLine
                .filter(child => child.constructor.name in SYSTEM_BUTTONS)
                .map(child => [SYSTEM_BUTTONS[child.constructor.name], child]));
            for (const button of this._system.values()) {
                button.x_align = Clutter.ActorAlign.CENTER;
                this._watchName(button, () => button.accessible_name);
                this._watch(button);
            }
            const settings = this._system.get('settings');
            if (this._dimSettings && settings) {
                this._dimmed = new St.Button({
                    style_class: 'icon-button',
                    child: new St.Icon({gicon: settings.child.gicon}),
                    accessible_name: settings.accessible_name ?? '',
                    x_align: Clutter.ActorAlign.CENTER,
                    opacity: DIMMED,
                    reactive: false,
                });
                this._dimmed.show();
            }
            this._batteryBinding = line.powerToggle.bind_property('visible', line, 'visible',
                GObject.BindingFlags.SYNC_CREATE);
            // The menu of Power Off, whose button has left that line.
            this._lineMenu = line.menu;
            line.menu = null;
        }

        const ours = [...this._system.values(), this._caffeine.toggle, this._dimmed, ...this._gaps, this._layout._overlay];
        for (const item of this._grid.get_children()) {
            if (ours.includes(item) || this._items.has(item))
                continue;
            this._items.set(item, this._layout.get_child_meta(this._grid, item).columnSpan);
            this._makeRound(item);
            this._watch(item);
        }
    }

    _watch(item) {
        item.connectObject(
            'notify::visible', () => this._queueArrange(),
            'destroy', () => {
                this._items?.delete(item);
                this._gestures?.delete(item);
            },
            this);
    }

    _names() {
        const names = new Map([[this._caffeine.toggle, 'caffeine']]);
        for (const [field, name] of Object.entries(FIELDS))
            this._quickSettings[field]?.quickSettingsItems.forEach(item => names.set(item, name));
        this._system.forEach((button, name) => names.set(button, name));
        return names;
    }

    _take(item) {
        item.get_parent()?.remove_child(item);
    }

    // Clutter shows an actor that gets a parent: a button hidden by GNOME must stay so.
    _give(item, parent) {
        const {visible} = item;
        this._take(item);
        parent.add_child(item);
        item.visible = visible;
    }

    _place(item, span) {
        if (item.get_parent() !== this._grid)
            this._give(item, this._grid);
        this._layout.child_set_property(this._grid, item, 'column-span', span);
    }

    // The icon alone, in a circle: the text is hidden, but still read out by screen readers.
    _makeRound(item) {
        const toggle = this._toggleOf(item);
        if (!toggle)
            return;
        item.add_style_class_name(ROUND_CLASS);
        item.x_align = Clutter.ActorAlign.CENTER;
        toggle._box.get_last_child().hide();
        // GNOME writes under the name what is chosen in the list (network, power mode…).
        this._watchName(toggle, () => [item.title, item.subtitle].filter(Boolean).join(' · '));
        if (toggle === item)
            return;

        // The arrow that opens its list goes too: right click and long press instead.
        const arrow = item._menuButton;
        arrow.connectObject('notify::visible', () => arrow.hide(), this);
        arrow.hide();
        // A small arrow under the icon tells that there is a list.
        const markList = () => {
            if (item.menuEnabled)
                toggle.add_style_class_name(LIST_CLASS);
            else
                toggle.remove_style_class_name(LIST_CLASS);
        };
        item.connectObject('notify::menu-enabled', markList, this);
        markList();
        // GNOME's own click gesture answers to every button of the mouse, and cancels the others.
        const click = toggle.get_action(CLICK_GESTURE);
        click.required_button = Clutter.BUTTON_PRIMARY;
        const open = () => {
            this._tooltip.hide();
            if (item.menuEnabled)
                item.menu.open();
        };
        const gestures = [
            new Clutter.ClickGesture({required_button: Clutter.BUTTON_SECONDARY}),
            new Clutter.LongPressGesture(),
        ];
        for (const gesture of gestures) {
            gesture.connect('recognize', open);
            toggle.add_action(gesture);
        }
        this._gestures.set(item, gestures);
    }

    // The name must not hide another button: above the first row, in the space left under the
    // sliders (stylesheet.css), and below the others.
    _watchName(button, name) {
        const rowOf = actor => actor.get_transformed_position()[1];
        this._tooltip.watch(button, name, () => rowOf(button) <= rowOf(this._firstButton));
    }

    _makeWide(item) {
        const toggle = this._toggleOf(item);
        if (!toggle)
            return;
        item.remove_style_class_name(ROUND_CLASS);
        item.x_align = Clutter.ActorAlign.FILL;
        toggle._box.get_last_child().show();
        this._tooltip.unwatch(toggle);
        if (toggle === item)
            return;
        toggle.remove_style_class_name(LIST_CLASS);
        item._menuButton.disconnectObject(this);
        item._menuButton.visible = item.menuEnabled;
        this._gestures.get(item).forEach(gesture => toggle.remove_action(gesture));
        toggle.get_action(CLICK_GESTURE).required_button = 0;
    }

    // The part of a button that holds its icon and its text, or null.
    _toggleOf(item) {
        if (item instanceof QuickMenuToggle)
            return item._box.get_first_child();
        return item instanceof QuickToggle ? item : null;
    }

    disable() {
        this._grid.disconnectObject(this);
        this._menu.box.remove_style_class_name(MENU_CLASS);
        this._gaps.forEach(gap => gap.destroy());
        this._caffeine.destroy();
        this._dimmed?.destroy();
        this._dimmed = null;

        // Back into GNOME's first line, in their order.
        if (this._system) {
            const line = this._quickSettings._system._systemItem;
            this._batteryBinding.unbind();
            this._systemLine.forEach((child, index) => {
                if ([...this._system.values()].includes(child))
                    this._tooltip.unwatch(child);
                if (child.get_parent() !== line.child) {
                    this._give(child, line.child);
                    child.x_align = Clutter.ActorAlign.FILL;
                    child.disconnectObject(this);
                }
                line.child.set_child_at_index(child, index);
            });
            line.menu = this._lineMenu;
            line.show();
        }
        this._layout.nColumns = this._columns;
        let index = 0;
        for (const [item, span] of this._items) {
            item.disconnectObject(this);
            item.remove_style_class_name(ABOVE_CLASS);
            this._makeWide(item);
            this._place(item, span);
            this._grid.set_child_at_index(item, index++);
        }
        this._tooltip.destroy();
        this._tooltip = null;
        this._items = null;
        this._gestures = null;
        this._system = null;
        this._systemLine = null;
        this._lineMenu = null;
        this._caffeine = null;
        this._firstButton = null;
        this._gaps = null;
    }
}
