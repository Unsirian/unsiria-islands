import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {AutoHider} from './autoHider.js';
import {BackdropBlur} from './blur.js';
import {islandOrder, indicatorOrder, TRAY_CLASS} from './lib/islandOrder.js';

// The GNOME panel becomes the island: Quick Settings, the clock and every other icon (including
// those of other extensions, and the tray icons last) are gathered in it, then the panel is
// shrunk to the width of that content, centered at the top of the screen.
export class PanelLook {
    enable() {
        const panel = Main.panel;
        const {layoutManager} = Main;

        this._activities = panel.statusArea.activities?.container;
        this._activities?.hide();

        // Every icon joins the clock in the island, including those other extensions add later.
        this._origins = new Map();
        this._clock = panel._centerBox.get_first_child();
        panel._leftBox.get_children().forEach((child, index) => {
            if (child !== this._activities)
                this._moveToIsland(child, panel._leftBox, index);
        });
        panel._rightBox.get_children().forEach((child, index) =>
            this._moveToIsland(child, panel._rightBox, index));
        panel._leftBox.connectObject('child-added',
            (box, child) => this._moveToIsland(child, box), this);
        panel._rightBox.connectObject('child-added',
            (box, child) => this._moveToIsland(child, box), this);

        // Power, network and sound lead the Quick Settings icons. GNOME adds them lazily, each
        // one at the end: `_indicators` keeps GNOME's own order, to put it back on disable.
        const indicators = panel.statusArea.quickSettings._indicators;
        this._indicators = indicators.get_children();
        indicators.connectObject(
            'child-added', (box, indicator) => {
                this._indicators.push(indicator);
                this._orderIndicators();
                this._pinRecordingSigns();
            },
            // Icon removed by its extension: we forget it.
            'child-removed', (box, indicator) => {
                this._indicators = this._indicators.filter(known => known !== indicator);
            },
            this);
        this._orderIndicators();

        // GNOME's buttons read their side padding from their style without resizing: the clock
        // kept the padding we take off its sides, 12 px each, until its text changed.
        panel.statusArea.dateMenu.connectObject('style-changed', clock => clock.queue_relayout(), this);
        panel.add_style_class_name('unsiria-islands-panel');

        // Quick Settings submenus (Power Off, sound, network…) as a Macchiato card
        // (stylesheet.css). GNOME adds them lazily. The menus themselves: glass.js.
        this._menuBoxes = new Set();
        panel.statusArea.quickSettings.menu._overlay.connectObject('child-added', () => this._styleSubmenus(), this);
        this._styleSubmenus();

        // Tidied Quick Settings. GNOME fills them lazily at session startup: what arrives after
        // the extension is enabled is removed too.
        this._hiddenToggles = new Map();
        panel.statusArea.quickSettings.menu._grid.connectObject('child-added', () => this._hideToggles(), this);
        this._hideToggles();

        // Menus (Quick Settings, calendar) centered below the island.
        const {setPosition} = BoxPointer.BoxPointer.prototype;
        this._centered = [panel.statusArea.quickSettings.menu, panel.statusArea.dateMenu.menu]
            .map(menu => menu._boxPointer);
        for (const boxPointer of this._centered) {
            boxPointer.setPosition = () => {
                this._autoHider?.revealNow();
                setPosition.call(boxPointer, panel, 0.5);
            };
        }

        // Keyboard shortcuts (Super+S, Super+V): the hidden island comes back first, otherwise
        // GNOME ignores the request. Nothing in fullscreen, as in GNOME.
        const {_toggleMenu} = Object.getPrototypeOf(panel);
        panel._toggleMenu = indicator => {
            if (this._autoHider?.revealNow() !== false)
                _toggleMenu.call(panel, indicator);
        };

        // Overview: the search entry moves down below the island instead of being hidden by it.
        Main.overview.searchEntry.add_style_class_name('unsiria-islands-search');

        // Width = content, centered.
        panel._centerBox.connectObject('notify::width', () => this._fitToContent(), this);
        layoutManager.connectObject('monitors-changed', () => this._fitToContent(), this);
        this._fitToContent();

        // The panel no longer reserves room: maximized windows take the whole screen.
        const {panelBox} = layoutManager;
        layoutManager.untrackChrome(panelBox);
        layoutManager.trackChrome(panelBox, {affectsStruts: false, trackFullscreen: true});

        // Blur of what lies behind the island.
        this._blur = new BackdropBlur({target: panel._centerBox, top: panelBox, radius: 16});
        this._blur.enable();

        this._autoHider = new AutoHider({actor: panelBox, rectActor: panel, edge: 'top'});
        this._autoHider.enable();
        this._pinRecordingSigns();
    }

    // While the screen is recorded or shared, the island stays in sight over windows: it holds the
    // sign that says so, and the button that stops it.
    _pinRecordingSigns() {
        const {screenRecording, screenSharing, quickSettings} = Main.panel.statusArea;
        for (const sign of [screenRecording, screenSharing, quickSettings._remoteAccess?._indicator]) {
            if (sign)
                this._autoHider?.pin(sign);
        }
    }

    // The hidden island comes back at once (see AutoHider.revealNow).
    reveal() {
        this._autoHider?.revealNow();
    }

    // Puts `child`, taken from `box` (left or right) at position `index`, into the island.
    _moveToIsland(child, box, index = box.get_children().indexOf(child)) {
        this._origins.set(child, {box, index});
        box.remove_child(child);
        Main.panel._centerBox.add_child(child);
        // Icon removed by its extension: we forget it.
        child.connectObject('destroy', () => this._origins.delete(child), this);
        this._arrange();
    }

    // Left to right: icons from the left of the panel, Quick Settings, the clock, the other
    // icons from the right of the panel, then the tray icons.
    _arrange() {
        const panel = Main.panel;
        const children = panel._centerBox.get_children();
        const zones = children.map(child => {
            if (child === this._clock)
                return 'clock';
            if (child === panel.statusArea.quickSettings.container)
                return 'quick';
            if (this._origins.get(child)?.box === panel._leftBox)
                return 'left';
            return child.child?.has_style_class_name(TRAY_CLASS) ? 'tray' : 'right';
        });
        islandOrder(zones).forEach((from, to) =>
            panel._centerBox.set_child_at_index(children[from], to));
    }

    _orderIndicators() {
        const quickSettings = Main.panel.statusArea.quickSettings;
        // An indicator is named after the Quick Settings field that holds it.
        const fields = Object.entries(quickSettings);
        const names = new Map(this._indicators
            .filter(indicator => indicator.get_parent() === quickSettings._indicators)
            .map((indicator, index) =>
                [fields.find(([, value]) => value === indicator)?.[0] ?? `${index}`, indicator]));
        indicatorOrder([...names.keys()]).forEach((name, index) =>
            quickSettings._indicators.set_child_at_index(names.get(name), index));
    }

    _styleSubmenus() {
        for (const child of Main.panel.statusArea.quickSettings.menu._overlay.get_children()) {
            const box = child._delegate?.box;
            if (!box || this._menuBoxes.has(box))
                continue;
            this._menuBoxes.add(box);
            box.add_style_class_name('unsiria-islands-menu');
        }
    }

    // Without Night Light, Dark Style, Do Not Disturb or the screenshot button.
    _hideToggles() {
        const quickSettings = Main.panel.statusArea.quickSettings;
        const items = [quickSettings._nightLight, quickSettings._darkMode, quickSettings._doNotDisturb]
            .flatMap(indicator => indicator?.quickSettingsItems ?? []);
        const systemButtons = quickSettings._system?._systemItem?.child?.get_children() ?? [];
        items.push(...systemButtons.filter(button => button.constructor.name === 'ScreenshotItem'));

        for (const item of items) {
            if (this._hiddenToggles.has(item))
                continue;
            // Original visibility kept: Night Light is already hidden on a display that does not support it.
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
        const panel = Main.panel;
        const {layoutManager} = Main;
        const {panelBox} = layoutManager;

        this._autoHider?.disable();
        this._autoHider = null;
        this._blur?.disable();
        this._blur = null;

        layoutManager.untrackChrome(panelBox);
        layoutManager.trackChrome(panelBox, {affectsStruts: true, trackFullscreen: true});

        panel._centerBox.disconnectObject(this);
        layoutManager.disconnectObject(this);
        const monitor = layoutManager.primaryMonitor;
        if (monitor) {
            panelBox.set_position(monitor.x, monitor.y);
            panelBox.set_size(monitor.width, -1);
        }

        // Quick Settings icons back in GNOME's order; those that arrived since go last.
        const indicators = panel.statusArea.quickSettings._indicators;
        indicators.disconnectObject(this);
        this._indicators?.filter(indicator => indicator.get_parent() === indicators)
            .forEach((indicator, index) => indicators.set_child_at_index(indicator, index));
        this._indicators = null;

        panel.statusArea.quickSettings.menu._grid.disconnectObject(this);
        panel.statusArea.quickSettings.menu._overlay.disconnectObject(this);
        for (const [toggle, visible] of this._hiddenToggles ?? [])
            toggle.visible = visible;
        this._hiddenToggles = null;

        for (const boxPointer of this._centered ?? [])
            delete boxPointer.setPosition;
        this._centered = null;
        delete panel._toggleMenu;

        Main.overview.searchEntry.remove_style_class_name('unsiria-islands-search');

        for (const box of this._menuBoxes ?? [])
            box.remove_style_class_name('unsiria-islands-menu');
        this._menuBoxes = null;

        panel.remove_style_class_name('unsiria-islands-panel');
        panel.statusArea.dateMenu.disconnectObject(this);
        // Locked screen: GNOME already removed Activities, we do not put it back.
        if (Main.sessionMode.panel.left.includes('activities'))
            this._activities?.show();
        this._activities = null;

        // Icons go back to their original place, in their order.
        panel._leftBox.disconnectObject(this);
        panel._rightBox.disconnectObject(this);
        const origins = [...this._origins ?? []].sort(([, a], [, b]) => a.index - b.index);
        for (const [child, {box, index}] of origins) {
            child.disconnectObject(this);
            if (child.get_parent() !== panel._centerBox)
                continue;
            panel._centerBox.remove_child(child);
            box.insert_child_at_index(child, index);
        }
        this._origins = null;
        this._clock = null;
    }
}
