import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {BackdropBlur} from './blur.js';

const MENU_CLASS = 'unsiria-islands-menu';
const RADIUS = 16;
const SHELL_MENUS = ['app-menu', 'background-menu', 'window-menu'];

// Verre Macchiato (couleurs de stylesheet.css + flou de l'arrière-plan) sur les menus de
// l'îlot, les menus des icônes d'applis et les notifications.
export class Glass {
    enable() {
        this._menus = new Map();

        // Menus de l'îlot, y compris les icônes ajoutées plus tard par d'autres extensions.
        for (const indicator of Object.values(Main.panel.statusArea))
            this._addMenu(indicator?.menu);
        Main.panel._centerBox.connectObject('child-added',
            (box, container) => this._addMenu(container.child?.menu), this);

        // Menus des icônes d'applis (dock, grille d'applis), créés au premier clic droit,
        // menu du bureau (recréé quand les écrans changent) et menu des fenêtres (clic droit
        // sur une barre de titre, recréé à chaque ouverture).
        Main.uiGroup.connectObject('child-added', (group, actor) => this._addShellMenu(actor), this);
        for (const actor of Main.uiGroup.get_children())
            this._addShellMenu(actor);

        // Bannière de notification : une par notification affichée.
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
        // Menu détruit (icône retirée, extension désactivée) : son flou part avec lui.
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
