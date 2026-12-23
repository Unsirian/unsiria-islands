import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Handoff} from './handoff.js';
import {islandOrder, indicatorOrder} from './islandOrder.js';

// The island of the desktop on the login and lock screens, as panelLook.js of Unsiria Islands
// makes it: Quick Settings, the clock, then the other icons, gathered at the top center, with
// the same icon order and the same tidied Quick Settings. Its background stays the transparent
// one of these screens (the colors come from the login theme). islandOrder.js is the desktop's.
export default class UnsiriaIslandsLoginExtension extends Extension {
    enable() {
        if (Main.sessionMode.isGreeter) {
            this._handoff = new Handoff();
            this._handoff.enable();
        }

        const panel = Main.panel;

        this._origins = new Map();
        const {dateMenu} = panel.statusArea;
        this._clock = dateMenu.container;
        // Lock screen: GNOME takes the clock out of its panel. Ours shows the date and time but
        // does not open, by pointer, keyboard or shortcut: the calendar and the notifications
        // stay behind the lock.
        this._clockAdded = !this._clock.visible;
        if (this._clockAdded) {
            this._clock.show();
            dateMenu.setSensitive(false);
        }
        for (const box of [panel._leftBox, panel._rightBox]) {
            box.get_children().forEach((child, index) => this._moveToIsland(child, box, index));
            box.connectObject('child-added', (_box, child) => this._moveToIsland(child, box), this);
        }

        // Power, network and sound lead the Quick Settings icons. GNOME adds them lazily, each
        // one at the end: `_indicators` keeps GNOME's own order, to put it back on disable.
        const {quickSettings} = panel.statusArea;
        const indicators = quickSettings._indicators;
        if (Main.layoutManager._startingUp && !quickSettings._system)
            this._addFirstIcons(indicators);
        this._indicators = indicators.get_children();
        indicators.connectObject(
            'child-added', (_box, indicator) => {
                this._indicators.push(indicator);
                if (quickSettings._system) {
                    this._firstIcons?.destroy();
                    this._firstIcons = null;
                }
                this._orderIndicators();
            },
            'child-removed', (_box, indicator) => {
                this._indicators = this._indicators.filter(known => known !== indicator);
            },
            this);
        this._orderIndicators();

        // Tidied Quick Settings, filled lazily by GNOME too.
        this._hiddenToggles = new Map();
        quickSettings.menu._grid.connectObject('child-added', () => this._hideToggles(), this);
        this._hideToggles();

        // GNOME's buttons read their side padding from their style without resizing: the clock
        // kept the padding we take off its sides, 12 px each, until its text changed.
        panel.statusArea.dateMenu.connectObject('style-changed', clock => clock.queue_relayout(), this);
        panel.add_style_class_name('unsiria-islands-panel');

        // Menus (Quick Settings, calendar) centered below the island.
        const {setPosition} = BoxPointer.BoxPointer.prototype;
        this._centered = [quickSettings, panel.statusArea.dateMenu]
            .map(button => button.menu._boxPointer);
        for (const boxPointer of this._centered)
            boxPointer.setPosition = () => setPosition.call(boxPointer, panel, 0.5);

        // Width = content, centered.
        panel._centerBox.connectObject('notify::width', () => this._fitToContent(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._fitToContent(), this);
        this._fitToContent();
    }

    // GNOME's icons come a moment after the first image: the usual three meanwhile, so that the
    // island looks as it did on the desktop.
    _addFirstIcons(indicators) {
        this._firstIcons = new St.BoxLayout({style_class: 'panel-status-indicators-box'});
        for (const name of ['system-shutdown', 'network-wired', 'audio-volume-high'])
            this._firstIcons.add_child(new St.Icon({style_class: 'system-status-icon', icon_name: `${name}-symbolic`}));
        indicators.add_child(this._firstIcons);
    }

    // Puts `child`, taken from `box` (left or right) at position `index`, into the island.
    _moveToIsland(child, box, index = box.get_children().indexOf(child)) {
        this._origins.set(child, {box, index});
        // Clutter shows a hidden button again when it changes parent: Activities, which GNOME
        // hides on the lock screen, would come back.
        const {visible} = child;
        box.remove_child(child);
        Main.panel._centerBox.add_child(child);
        child.visible = visible;
        // Icon removed by GNOME: we forget it.
        child.connectObject('destroy', () => this._origins.delete(child), this);
        this._arrange();
    }

    // Left to right: icons from the left of the panel, Quick Settings, the clock, then the
    // other icons from the right of the panel.
    _arrange() {
        const panel = Main.panel;
        const children = panel._centerBox.get_children();
        const zones = children.map(child => {
            if (child === this._clock)
                return 'clock';
            if (child === panel.statusArea.quickSettings.container)
                return 'quick';
            return this._origins.get(child)?.box === panel._leftBox ? 'left' : 'right';
        });
        islandOrder(zones).forEach((from, to) =>
            panel._centerBox.set_child_at_index(children[from], to));
    }

    _orderIndicators() {
        const {quickSettings} = Main.panel.statusArea;
        // An indicator is named after the Quick Settings field that holds it.
        const fields = Object.entries(quickSettings);
        const names = new Map(this._indicators
            .filter(indicator => indicator.get_parent() === quickSettings._indicators)
            .map((indicator, index) =>
                [fields.find(([, value]) => value === indicator)?.[0] ?? `${index}`, indicator]));
        indicatorOrder([...names.keys()]).forEach((name, index) =>
            quickSettings._indicators.set_child_at_index(names.get(name), index));
    }

    // Without Night Light, Dark Style, Do Not Disturb or the screenshot button.
    _hideToggles() {
        const {quickSettings} = Main.panel.statusArea;
        const items = [quickSettings._nightLight, quickSettings._darkMode, quickSettings._doNotDisturb]
            .flatMap(indicator => indicator?.quickSettingsItems ?? []);
        const systemButtons = quickSettings._system?._systemItem?.child?.get_children() ?? [];
        items.push(...systemButtons.filter(button => button.constructor.name === 'ScreenshotItem'));

        for (const item of items) {
            if (this._hiddenToggles.has(item))
                continue;
            // Original visibility kept: GNOME already hides some of them on the login screen.
            this._hiddenToggles.set(item, item.visible);
            item.hide();
        }
    }

    _fitToContent() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor)
            return;
        const [, width] = Main.panel._centerBox.get_preferred_width(-1);
        const {panelBox} = Main.layoutManager;
        panelBox.set_size(width, -1);
        panelBox.set_position(monitor.x + Math.floor((monitor.width - width) / 2), monitor.y);
    }

    disable() {
        this._handoff?.disable();
        this._handoff = null;

        const panel = Main.panel;
        const {layoutManager} = Main;

        panel._centerBox.disconnectObject(this);
        layoutManager.disconnectObject(this);
        const monitor = layoutManager.primaryMonitor;
        if (monitor) {
            layoutManager.panelBox.set_position(monitor.x, monitor.y);
            layoutManager.panelBox.set_size(monitor.width, -1);
        }

        for (const boxPointer of this._centered)
            delete boxPointer.setPosition;
        this._centered = null;

        // Quick Settings icons back in GNOME's order, and its buttons back.
        const {quickSettings} = panel.statusArea;
        quickSettings._indicators.disconnectObject(this);
        this._firstIcons?.destroy();
        this._firstIcons = null;
        this._indicators.filter(indicator => indicator.get_parent() === quickSettings._indicators)
            .forEach((indicator, index) => quickSettings._indicators.set_child_at_index(indicator, index));
        this._indicators = null;
        quickSettings.menu._grid.disconnectObject(this);
        for (const [toggle, visible] of this._hiddenToggles)
            toggle.visible = visible;
        this._hiddenToggles = null;

        panel.remove_style_class_name('unsiria-islands-panel');
        panel.statusArea.dateMenu.disconnectObject(this);
        if (this._clockAdded) {
            panel.statusArea.dateMenu.setSensitive(true);
            // Back on the desktop, GNOME may already have shown its clock again.
            this._clock.visible = Main.sessionMode.panel.center.includes('dateMenu');
        }

        // Icons go back to their original place, in their order.
        panel._leftBox.disconnectObject(this);
        panel._rightBox.disconnectObject(this);
        const origins = [...this._origins].sort(([, a], [, b]) => a.index - b.index);
        for (const [child, {box, index}] of origins) {
            child.disconnectObject(this);
            if (child.get_parent() !== panel._centerBox)
                continue;
            const {visible} = child;
            panel._centerBox.remove_child(child);
            box.insert_child_at_index(child, index);
            child.visible = visible;
        }
        this._origins = null;
        this._clock = null;
    }
}
