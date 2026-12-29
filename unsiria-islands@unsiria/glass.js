import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {EntryMenu} from 'resource:///org/gnome/shell/ui/shellEntry.js';
import {SwitcherPopup} from 'resource:///org/gnome/shell/ui/switcherPopup.js';
import {WorkspaceSwitcherPopup} from 'resource:///org/gnome/shell/ui/workspaceSwitcherPopup.js';

import {BackdropBlur} from './blur.js';

const MENU_CLASS = 'unsiria-islands-menu';
const POPUP_CLASS = 'unsiria-islands-glass';
const DIALOG_CLASS = 'unsiria-islands-dialog';
const RADIUS = 16;
const SHELL_MENUS = ['app-menu', 'background-menu', 'window-menu'];

// Macchiato glass (colors from stylesheet.css + blur of the backdrop) on the island's
// menus, app icon menus, notifications, system dialogs and transient popups.
export class Glass {
    enable() {
        this._menus = new Map();
        this._popups = new Map();

        // Menus of the island, including icons added later by other extensions.
        for (const indicator of Object.values(Main.panel.statusArea))
            this._addMenu(indicator?.menu);
        Main.panel._centerBox.connectObject('child-added',
            (box, container) => this._addMenu(container.child?.menu), this);

        // App icon menus (dock, app grid), created on the first right-click, the desktop menu
        // (recreated when monitors change) and the window menu (right-click on a title bar,
        // recreated each time it opens). Transient popups: volume, Alt+Tab, workspaces, names.
        Main.uiGroup.connectObject('child-added', (group, actor) => this._addShellActor(actor), this);
        for (const actor of Main.uiGroup.get_children())
            this._addShellActor(actor);

        // Screenshot tool: its panel is always there, the tool around it shows and hides.
        const {screenshotUI} = Main;
        const syncScreenshot = () => {
            if (screenshotUI.visible)
                this._addPopup(screenshotUI._panel);
            else
                this._removePopup(screenshotUI._panel);
        };
        screenshotUI.connectObject('notify::visible', syncScreenshot, this);
        syncScreenshot();

        // On-screen keyboard, created when it is turned on.
        this._addPopupsOf(Main.layoutManager.keyboardBox, keyboard => keyboard);

        // Notification banner: one per notification shown.
        const bannerBin = Main.messageTray._bannerBin;
        bannerBin.connectObject(
            'child-added', (bin, banner) => this._blurBanner(banner),
            'child-removed', () => this._unblurBanner(),
            this);
        const banner = bannerBin.get_first_child();
        if (banner)
            this._blurBanner(banner);

        // System dialogs (password, Power Off, Alt+F2…): some are created once and shown again,
        // others last as long as their question.
        this._dialogs = new Map();
        const {modalDialogGroup} = Main.layoutManager;
        modalDialogGroup.connectObject('child-added', (group, dialog) => this._addDialog(dialog), this);
        for (const dialog of modalDialogGroup.get_children())
            this._addDialog(dialog);
    }

    disable() {
        Main.panel._centerBox.disconnectObject(this);
        Main.uiGroup.disconnectObject(this);
        for (const actor of [...Main.uiGroup.get_children(), Main.screenshotUI, Main.layoutManager.keyboardBox])
            actor.disconnectObject(this);
        for (const target of [...this._popups.keys()])
            this._removePopup(target);
        this._popups = null;
        Main.messageTray._bannerBin.disconnectObject(this);
        this._unblurBanner();

        for (const menu of [...this._menus.keys()]) {
            menu.box.remove_style_class_name(MENU_CLASS);
            this._removeMenu(menu);
        }
        this._menus = null;

        const {modalDialogGroup} = Main.layoutManager;
        modalDialogGroup.disconnectObject(this);
        for (const dialog of modalDialogGroup.get_children()) {
            dialog.disconnectObject(this);
            this._unblurDialog(dialog);
        }
        this._dialogs = null;
    }

    _addShellActor(actor) {
        // `EntryMenu`: right-click in a text entry.
        if (SHELL_MENUS.some(name => actor.has_style_class_name?.(name)) || actor._delegate instanceof EntryMenu)
            this._addMenu(actor._delegate);
        else if (actor.has_style_class_name?.('dash-label'))
            this._addPopup(actor);
        else if (actor._hbox?.has_style_class_name('osd-window'))
            this._addPopup(actor._hbox, actor);
        else if (actor instanceof SwitcherPopup)
            this._addPopupsOf(actor, list => list.has_style_class_name?.('switcher-list') ? list : null);
        else if (actor instanceof WorkspaceSwitcherPopup)
            this._addPopupsOf(actor, monitorPopup => monitorPopup._list);
    }

    // The popups that `top` holds, or will: `find` gives the one of each child, or null.
    _addPopupsOf(top, find) {
        const add = child => {
            const target = find(child);
            if (target)
                this._addPopup(target, top);
        };
        top.connectObject('child-added', (parent, child) => add(child), this);
        top.get_children().forEach(add);
    }

    _addPopup(target, top = target) {
        if (this._popups.has(target))
            return;
        target.add_style_class_name(POPUP_CLASS);
        const blur = new BackdropBlur({target, top});
        blur.enable();
        this._popups.set(target, blur);
        target.connectObject('destroy', () => this._removePopup(target), this);
    }

    _removePopup(target) {
        const blur = this._popups.get(target);
        if (!blur)
            return;
        target.disconnectObject(this);
        blur.disable();
        target.remove_style_class_name(POPUP_CLASS);
        this._popups.delete(target);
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

    // GNOME adds a dialog here before building its content: that is looked up when it shows.
    _addDialog(dialog) {
        const sync = () => {
            if (dialog.visible)
                this._blurDialog(dialog);
            else
                this._unblurDialog(dialog);
        };
        dialog.connectObject('notify::visible', sync, 'destroy', () => this._unblurDialog(dialog), this);
        sync();
    }

    _blurDialog(dialog) {
        const top = dialog.dialogLayout;
        const target = top?._dialog;
        if (!target || this._dialogs.has(dialog))
            return;
        target.add_style_class_name(DIALOG_CLASS);
        const blur = new BackdropBlur({target, top, radius: RADIUS});
        blur.enable();
        this._dialogs.set(dialog, {target, blur});
    }

    _unblurDialog(dialog) {
        const shown = this._dialogs.get(dialog);
        if (!shown)
            return;
        shown.blur.disable();
        shown.target.remove_style_class_name(DIALOG_CLASS);
        this._dialogs.delete(dialog);
    }
}
