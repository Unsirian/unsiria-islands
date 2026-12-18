import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {BackdropBlur} from './blur.js';

const MENU_CLASS = 'unsiria-islands-menu';
const RADIUS = 16;
const SHELL_MENUS = ['app-menu', 'background-menu', 'window-menu'];

// Macchiato glass (colors from stylesheet.css + blur of the backdrop) on the island's
// menus, app icon menus and notifications.
export class Glass {
    enable() {
        this._menus = new Map();

        // Menus of the island, including icons added later by other extensions.
        for (const indicator of Object.values(Main.panel.statusArea))
            this._addMenu(indicator?.menu);
        Main.panel._centerBox.connectObject('child-added',
            (box, container) => this._addMenu(container.child?.menu), this);

        // App icon menus (dock, app grid), created on the first right-click, the desktop menu
        // (recreated when monitors change) and the window menu (right-click on a title bar,
        // recreated each time it opens).
        Main.uiGroup.connectObject('child-added', (group, actor) => this._addShellMenu(actor), this);
        for (const actor of Main.uiGroup.get_children())
            this._addShellMenu(actor);

        // Notification banner: one per notification shown.
        const bannerBin = Main.messageTray._bannerBin;
        bannerBin.connectObject(
            'child-added', (bin, banner) => this._blurBanner(banner),
            'child-removed', () => this._unblurBanner(),
            this);
        const banner = bannerBin.get_first_child();
        if (banner)
            this._blurBanner(banner);
    }

    disable() {
        Main.panel._centerBox.disconnectObject(this);
        Main.uiGroup.disconnectObject(this);
        Main.messageTray._bannerBin.disconnectObject(this);
        this._unblurBanner();

        for (const menu of [...this._menus.keys()]) {
            menu.box.remove_style_class_name(MENU_CLASS);
            this._removeMenu(menu);
        }
        this._menus = null;
    }

    _addShellMenu(actor) {
        if (SHELL_MENUS.some(name => actor.has_style_class_name?.(name)))
            this._addMenu(actor._delegate);
    }

    _addMenu(menu) {
        if (!menu?.box || !menu._boxPointer || this._menus.has(menu))
            return;
        menu.box.add_style_class_name(MENU_CLASS);
        const blur = new BackdropBlur({target: menu.box, top: menu._boxPointer, radius: RADIUS});
        blur.enable();
        this._menus.set(menu, blur);
        // Menu destroyed (icon removed, extension disabled): its blur goes with it.
        menu._boxPointer.connectObject('destroy', () => this._removeMenu(menu), this);
    }

    _removeMenu(menu) {
        menu._boxPointer.disconnectObject(this);
        this._menus.get(menu).disable();
        this._menus.delete(menu);
    }

    _blurBanner(banner) {
        this._unblurBanner();
        this._bannerBlur = new BackdropBlur({target: banner, top: Main.messageTray._bannerBin, radius: RADIUS});
        this._bannerBlur.enable();
    }

    _unblurBanner() {
        this._bannerBlur?.disable();
        this._bannerBlur = null;
    }
}
