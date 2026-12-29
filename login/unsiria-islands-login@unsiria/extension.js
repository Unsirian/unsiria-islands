import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Caffeine} from './caffeine.js';
import {Handoff} from './handoff.js';
import {HighContrast} from './highContrast.js';
import {islandOrder, indicatorOrder} from './islandOrder.js';
import {BUTTONS} from './lib/buttonGrid.js';
import {loadLoginButtons} from './lib/loginButtons.js';
import {QuickMenu} from './quickMenu.js';

const DESKTOP_UUID = 'unsiria-islands@unsiria';
const MENU_CLASS = 'unsiria-islands-menu';
const SOLID_CLASS = 'unsiria-islands-solid';
const WALLPAPER_CLASS = 'unsiria-login-wallpaper';

// The island of the desktop on the login and lock screens, as panelLook.js of Unsiria Islands
// makes it: Quick Settings, the clock, then the other icons, gathered at the top center, with
// the same icon order and the same round buttons in Quick Settings. Its background is in
// stylesheet.css. islandOrder.js, blackout.js, quickMenu.js, caffeine.js, tooltip.js,
// highContrast.js, desktop.css (its stylesheet), icons/ and lib/ are the desktop's:
// tests/loginCopies.test.js checks that they stay the same.
export default class UnsiriaIslandsLoginExtension extends Extension {
    enable() {
        if (Main.sessionMode.isGreeter) {
            this._handoff = new Handoff();
            this._handoff.enable();
        }
        // Black until now, in the theme (login-theme.js): the fade is over it.
        Main.screenShield?._lockDialogGroup.add_style_class_name(WALLPAPER_CLASS);

        // Not imported by stylesheet.css: GNOME's theme would win over it.
        this._desktopStyle = this.dir.get_child('desktop.css');
        St.ThemeContext.get_for_stage(global.stage).get_theme().load_stylesheet(this._desktopStyle);

        this._highContrast = new HighContrast();
        this._highContrast.enable();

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
        this._indicators = indicators.get_children();
        indicators.connectObject(
            'child-added', (_box, indicator) => {
                this._indicators.push(indicator);
                this._orderIndicators();
            },
            'child-removed', (_box, indicator) => {
                this._indicators = this._indicators.filter(known => known !== indicator);
            },
            this);
        this._orderIndicators();

        // The round buttons, and the colors of the menus.
        this._quickMenu = new QuickMenu(() => this._chosenButtons(), () => this._makeCaffeine(), {dimSettings: true});
        this._quickMenu.enable();
        this._menuBoxes = new Set();
        quickSettings.menu._overlay.connectObject('child-added', () => this._styleMenus(), this);
        this._styleMenus();
        for (const {menu} of [quickSettings, panel.statusArea.dateMenu]) {
            menu.connectObject('open-state-changed', () => this._syncSolid(menu), this);
            menu.box.connectObject('notify::height', () => this._syncSolid(menu), this);
        }

        // GNOME's buttons read their side padding from their style without resizing: the clock
        // kept the padding we take off its sides, 12 px each, until its text changed, and Quick
        // Settings sometimes started 8 px too wide.
        for (const button of [quickSettings, panel.statusArea.dateMenu])
            button.connectObject('style-changed', () => button.queue_relayout(), this);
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

    // The desktop's extension, on the lock screen: switched off, but there.
    get _desktop() {
        return Main.sessionMode.isGreeter ? null : Main.extensionManager.lookup(DESKTOP_UUID)?.stateObj;
    }

    // Lock screen: the desktop's own, which knows whether it is on.
    _makeCaffeine() {
        return this._desktop?.makeCaffeine?.() ?? new Caffeine(this.dir.get_child('icons'));
    }

    // The buttons chosen on the desktop, but for screenshots.
    _chosenButtons() {
        // Lock screen: the settings of the session are there. Login screen: what the desktop, or the
        // install, left for it.
        const chosen = this._desktop?.getSettings().get_strv('quick-settings-buttons') ?? loadLoginButtons() ?? BUTTONS;
        return chosen.filter(name => name !== 'screenshot');
    }

    // The colors of the desktop's menus. GNOME adds the lists of Quick Settings lazily.
    _styleMenus() {
        const {quickSettings, dateMenu} = Main.panel.statusArea;
        const lists = quickSettings.menu._overlay.get_children().map(child => child._delegate?.box);
        for (const box of [quickSettings.menu.box, dateMenu.menu.box, ...lists]) {
            if (!box || this._menuBoxes.has(box))
                continue;
            this._menuBoxes.add(box);
            box.add_style_class_name(MENU_CLASS);
        }
    }

    // Nothing is blurred here but the wallpaper: a menu that reaches the accounts, the password or
    // the big clock turns opaque, to stay readable.
    _syncSolid({box, isOpen}) {
        if (!isOpen)   // GNOME closes its menus as it stops, once the rest is gone
            return;
        const {_dialog: dialog} = Main.screenShield ?? {};
        const tops = [dialog?._userSelectionBox, dialog?._authPrompt, dialog?._clock]
            .filter(actor => actor?.mapped)
            .map(actor => actor.get_transformed_position()[1]);
        if (box.get_transformed_position()[1] + box.height > Math.min(...tops))
            box.add_style_class_name(SOLID_CLASS);
        else
            box.remove_style_class_name(SOLID_CLASS);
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
        Main.screenShield?._lockDialogGroup.remove_style_class_name(WALLPAPER_CLASS);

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

        const {quickSettings, dateMenu} = panel.statusArea;
        for (const {menu} of [quickSettings, dateMenu]) {
            menu.disconnectObject(this);
            menu.box.disconnectObject(this);
            menu.box.remove_style_class_name(SOLID_CLASS);
        }
        quickSettings.menu._overlay.disconnectObject(this);
        for (const box of this._menuBoxes)
            box.remove_style_class_name(MENU_CLASS);
        this._menuBoxes = null;
        this._quickMenu.disable();
        this._quickMenu = null;
        St.ThemeContext.get_for_stage(global.stage).get_theme().unload_stylesheet(this._desktopStyle);
        this._desktopStyle = null;
        this._highContrast.disable();
        this._highContrast = null;

        // Quick Settings icons back in GNOME's order.
        quickSettings._indicators.disconnectObject(this);
        this._indicators.filter(indicator => indicator.get_parent() === quickSettings._indicators)
            .forEach((indicator, index) => quickSettings._indicators.set_child_at_index(indicator, index));
        this._indicators = null;

        panel.remove_style_class_name('unsiria-islands-panel');
        quickSettings.disconnectObject(this);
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
