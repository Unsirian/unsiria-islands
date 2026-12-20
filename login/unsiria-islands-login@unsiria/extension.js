import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// The island of the desktop on the login screen: Quick Settings, the clock, then the other
// icons, gathered at the top center. Its background stays the transparent one of the login
// screen (the colors come from the login theme).
export default class UnsiriaIslandsLoginExtension extends Extension {
    enable() {
        const panel = Main.panel;

        this._origins = new Map();
        for (const box of [panel._leftBox, panel._rightBox]) {
            box.get_children().forEach((child, index) => this._moveToIsland(child, box, index));
            box.connectObject('child-added', (_box, child) => this._moveToIsland(child, box), this);
        }

        panel.add_style_class_name('unsiria-islands-panel');

        // Menus (Quick Settings, calendar) centered below the island.
        const {setPosition} = BoxPointer.BoxPointer.prototype;
        this._centered = [panel.statusArea.quickSettings, panel.statusArea.dateMenu]
            .filter(Boolean).map(button => button.menu._boxPointer);
        for (const boxPointer of this._centered)
            boxPointer.setPosition = () => setPosition.call(boxPointer, panel, 0.5);

        // Width = content, centered.
        panel._centerBox.connectObject('notify::width', () => this._fitToContent(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._fitToContent(), this);
        this._fitToContent();
    }

    // Quick Settings go left of the clock, every other icon right of it, as on the desktop.
    _moveToIsland(child, box, index = box.get_children().indexOf(child)) {
        const panel = Main.panel;
        this._origins.set(child, {box, index});
        box.remove_child(child);
        const quick = child === panel.statusArea.quickSettings?.container;
        panel._centerBox.insert_child_at_index(child, quick ? 0 : -1);
        // Icon removed by GNOME: we forget it.
        child.connectObject('destroy', () => this._origins.delete(child), this);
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

        panel.remove_style_class_name('unsiria-islands-panel');

        // Icons go back to their original place, in their order.
        panel._leftBox.disconnectObject(this);
        panel._rightBox.disconnectObject(this);
        const origins = [...this._origins].sort(([, a], [, b]) => a.index - b.index);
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
