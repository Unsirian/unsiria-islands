import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {AutoHider} from './autoHider.js';
import {BackdropBlur} from './blur.js';

// La barre GNOME devient l'îlot : on y regroupe l'heure et toutes les icônes (y compris
// celles des autres extensions), puis on réduit la barre à la largeur de ce contenu,
// centrée en haut de l'écran.
export class PanelLook {
    enable() {
        const panel = Main.panel;
        const {layoutManager} = Main;

        this._activities = panel.statusArea.activities?.container;
        this._activities?.hide();

        // Icônes de gauche avant l'heure, icônes de droite après, dans leur ordre.
        this._origins = new Map();
        const clock = panel._centerBox.get_first_child();
        panel._leftBox.get_children().forEach((child, index) => {
            if (child !== this._activities)
                this._moveToIsland(child, panel._leftBox, clock, index);
        });
        panel._rightBox.get_children().forEach((child, index) =>
            this._moveToIsland(child, panel._rightBox, null, index));
        // Ajoutées plus tard par d'autres extensions : à gauche juste avant l'heure,
        // à droite juste avant les icônes système.
        panel._leftBox.connectObject('child-added',
            (box, child) => this._moveToIsland(child, box, clock), this);
        panel._rightBox.connectObject('child-added',
            (box, child) => this._moveToIsland(child, box, this._firstRightIcon()), this);

        panel.add_style_class_name('unsiria-islands-panel');

        // Sous-menus des réglages rapides (Éteindre, son, réseau…) en carte Macchiato
        // (stylesheet.css). GNOME les ajoute en différé. Les menus eux-mêmes : glass.js.
        this._menuBoxes = new Set();
        panel.statusArea.quickSettings.menu._overlay.connectObject('child-added', () => this._styleSubmenus(), this);
        this._styleSubmenus();

        // Réglages rapides épurés. GNOME les remplit en différé à l'ouverture de
        // session : on retire aussi ce qui arrive après l'activation.
        this._hiddenToggles = new Map();
        panel.statusArea.quickSettings.menu._grid.connectObject('child-added', () => this._hideToggles(), this);
        this._hideToggles();

        // Menus (réglages rapides, calendrier) centrés sous l'îlot.
        const {setPosition} = BoxPointer.BoxPointer.prototype;
        this._centered = [panel.statusArea.quickSettings.menu, panel.statusArea.dateMenu.menu]
            .map(menu => menu._boxPointer);
        for (const boxPointer of this._centered) {
            boxPointer.setPosition = () => {
                this._autoHider?.revealNow();
                setPosition.call(boxPointer, panel, 0.5);
            };
        }

        // Raccourcis clavier (Super+S, Super+V) : l'îlot caché réapparaît d'abord, sinon GNOME
        // ignore la demande. Rien en plein écran, comme dans GNOME.
        const {_toggleMenu} = Object.getPrototypeOf(panel);
        panel._toggleMenu = indicator => {
            if (this._autoHider?.revealNow() !== false)
                _toggleMenu.call(panel, indicator);
        };

        // Vue d'ensemble : la recherche descend sous l'îlot au lieu d'être cachée par lui.
        Main.overview.searchEntry.add_style_class_name('unsiria-islands-search');

        // Largeur = contenu, centrée.
        panel._centerBox.connectObject('notify::width', () => this._fitToContent(), this);
        layoutManager.connectObject('monitors-changed', () => this._fitToContent(), this);
        this._fitToContent();

        // La barre ne réserve plus de place : les fenêtres agrandies prennent tout l'écran.
        const {panelBox} = layoutManager;
        layoutManager.untrackChrome(panelBox);
        layoutManager.trackChrome(panelBox, {affectsStruts: false, trackFullscreen: true});

        // Flou de ce qu'il y a derrière l'îlot.
        this._blur = new BackdropBlur({target: panel._centerBox, top: panelBox, radius: 16});
        this._blur.enable();

        this._autoHider = new AutoHider({actor: panelBox, rectActor: panel, edge: 'top'});
        this._autoHider.enable();
    }

    // Place `child`, venu de `box` (gauche ou droite) à la position `index`, dans l'îlot
    // avant `before` ou à la fin.
    _moveToIsland(child, box, before, index = box.get_children().indexOf(child)) {
        const panel = Main.panel;
        this._origins.set(child, {box, index});
        box.remove_child(child);
        if (before)
            panel._centerBox.insert_child_below(child, before);
        else
            panel._centerBox.add_child(child);
        // Icône retirée par son extension : on l'oublie.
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

    // Sans « Mode nuit », « Style sombre », « Ne pas déranger » ni bouton de capture d'écran.
    _hideToggles() {
        const quickSettings = Main.panel.statusArea.quickSettings;
        const items = [quickSettings._nightLight, quickSettings._darkMode, quickSettings._doNotDisturb]
            .flatMap(indicator => indicator?.quickSettingsItems ?? []);
        const systemButtons = quickSettings._system?._systemItem?.child?.get_children() ?? [];
        items.push(...systemButtons.filter(button => button.constructor.name === 'ScreenshotItem'));

        for (const item of items) {
            if (this._hiddenToggles.has(item))
                continue;
            // Visibilité d'origine gardée : « Mode nuit » est déjà caché sur un écran qui ne le gère pas.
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
        // Écran verrouillé : GNOME a déjà retiré « Activités », on ne le remet pas.
        if (Main.sessionMode.panel.left.includes('activities'))
            this._activities?.show();
        this._activities = null;

        // Les icônes reprennent leur place d'origine, dans leur ordre.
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
