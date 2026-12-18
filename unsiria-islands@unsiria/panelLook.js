import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {AutoHider} from './autoHider.js';
import {BackdropBlur} from './blur.js';

// The GNOME panel becomes the island: the clock and every icon (including those of other
// extensions) are gathered in it, then the panel is shrunk to the width of that content,
// centered at the top of the screen.
export class PanelLook {
    enable() {
        const panel = Main.panel;
        const {layoutManager} = Main;

        this._activities = panel.statusArea.activities?.container;
        this._activities?.hide();

        // Left icons before the clock, right icons after it, in their order.
        this._origins = new Map();
        const clock = panel._centerBox.get_first_child();
        panel._leftBox.get_children().forEach((child, index) => {
            if (child !== this._activities)
                this._moveToIsland(child, panel._leftBox, clock, index);
        });
        panel._rightBox.get_children().forEach((child, index) =>
            this._moveToIsland(child, panel._rightBox, null, index));
        // Added later by other extensions: on the left just before the clock, on the right just
        // before the system icons.
        panel._leftBox.connectObject('child-added',
            (box, child) => this._moveToIsland(child, box, clock), this);
        panel._rightBox.connectObject('child-added',
            (box, child) => this._moveToIsland(child, box, this._firstRightIcon()), this);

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
    }

    // Puts `child`, taken from `box` (left or right) at position `index`, into the island
    // before `before` or at the end.
    _moveToIsland(child, box, before, index = box.get_children().indexOf(child)) {
        const panel = Main.panel;
        this._origins.set(child, {box, index});
        box.remove_child(child);
        if (before)
            panel._centerBox.insert_child_below(child, before);
        else
            panel._centerBox.add_child(child);
        // Icon removed by its extension: we forget it.
        child.connectObject('destroy', () => this._origins.delete(child), this);
    }

    _firstRightIcon() {
        for (const [child, {box}] of this._origins) {
            if (box === Main.panel._rightBox && child.get_parent() === Main.panel._centerBox)
                return child;
        }
        return null;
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
    }
}
