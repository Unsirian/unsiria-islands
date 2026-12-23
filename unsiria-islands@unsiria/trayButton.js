import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {menuTree} from './lib/dbusMenu.js';
import {TRAY_CLASS} from './lib/islandOrder.js';
import {choosePixmap, itemName} from './lib/trayLogic.js';

// Written with "AppIndicator and KStatusNotifierItem Support" as the reference
// (https://github.com/ubuntu/gnome-shell-extension-appindicator, GPL-2.0-or-later): turning
// off the panel's click gesture on GNOME 51, showing an app's raw image through
// St.ImageContent, asking for the menu before reading it, and the activation token.

const ITEM_INTERFACE = 'org.kde.StatusNotifierItem';
const MENU_INTERFACE = 'com.canonical.dbusmenu';
// At the usual text size; the icons grow with it, like GNOME's (icon-size of system-status-icon).
const ICON_SIZE = 16;
const MAIN_KEYS = [Clutter.KEY_Return, Clutter.KEY_KP_Enter, Clutter.KEY_space];

// A finger sends no button event: a tap stands for the left click, a long press for the right
// one, as on GNOME's app icons. Both are given the point touched.
function onTouch(actor, tap, longPress) {
    for (const [gesture, act] of [[new Clutter.ClickGesture(), tap], [new Clutter.LongPressGesture(), longPress]]) {
        gesture.connect('should-handle-sequence',
            (_gesture, event) => event.type() === Clutter.EventType.TOUCH_BEGIN);
        gesture.connect('recognize', () => {
            const {x, y} = gesture.get_coords_abs();
            act([x, y]);
        });
        actor.add_action(gesture);
    }
}

function centerOf(actor) {
    const [x, y] = actor.get_transformed_position();
    const [width, height] = actor.get_transformed_size();
    return [x + width / 2, y + height / 2];
}

// A point of the screen, as StatusNotifierItem wants it.
function toPosition(coords) {
    return new GLib.Variant('(ii)', coords.map(Math.round));
}

// The icon of one app in the island, as the app describes it over D-Bus (StatusNotifierItem),
// with its menu (dbusmenu). Left click, tap, Enter or Space: the app's main action, or its menu
// when it has none; right click, long press or Menu key: its menu; middle click and wheel are
// passed on.
// An app that answers badly or leaves mid-call only loses its icon or its menu: nothing is logged.
export const TrayButton = GObject.registerClass(
class TrayButton extends PanelMenu.Button {
    // `iconTheme`: an St.IconTheme, to tell whether an icon name exists.
    _init({busName, path}, iconTheme) {
        super._init(0.5, busName, false);
        this._busName = busName;
        this._path = path;
        this._iconTheme = iconTheme;
        this._cancellable = new Gio.Cancellable();
        this.add_style_class_name(TRAY_CLASS);
        // Clicks are sorted out below, not by the panel's "any click opens the menu".
        this._clickGesture.set_enabled(false);
        onTouch(this,
            coords => this._mainAction(toPosition(coords), global.get_current_time()),
            coords => this._toggleMenu(toPosition(coords)));
        this._addKeyboard();

        // Not stretched to the height of the island: its hover area is a circle.
        this._icon = new St.Icon({style_class: 'system-status-icon', y_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._icon);
        // Shown once the app has told what its icon is.
        this.hide();

        // Most apps do not send the standard "properties changed" signal: any signal of theirs
        // (new icon, new status…) is a reason to read them again.
        this._signalId = Gio.DBus.session.signal_subscribe(busName, ITEM_INTERFACE, null, path, null,
            Gio.DBusSignalFlags.NONE, () => this._queueRefresh());
        this.menu.connect('open-state-changed', (menu, open) => {
            // The app may want to update its menu before it shows.
            if (open)
                this._callMenu('AboutToShow', new GLib.Variant('(i)', [0]), reply => reply?.deepUnpack()[0] && this._loadMenu());
        });
        this.connect('destroy', () => this._onTrayDestroy());
        this.refresh();
    }

    // Calls the app, then `done` with its answer, or with null when it failed or left.
    _call(path, iface, method, params, done) {
        const cancellable = this._cancellable;
        Gio.DBus.session.call(this._busName, path, iface, method, params, null,
            Gio.DBusCallFlags.NONE, -1, cancellable, (connection, result) => {
                let reply = null;
                try {
                    reply = connection.call_finish(result);
                } catch {
                    // App gone, not answering, or without that method.
                }
                if (!cancellable.is_cancelled())
                    done?.(reply);
            });
    }

    _callItem(method, params, done) {
        this._call(this._path, ITEM_INTERFACE, method, params, done);
    }

    _callMenu(method, params, done) {
        if (this._menuPath)
            this._call(this._menuPath, MENU_INTERFACE, method, params, done);
    }

    // Several signals in a row: one single read.
    _queueRefresh() {
        this._refreshId ??= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._refreshId = null;
            this.refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    refresh() {
        this._call(this._path, 'org.freedesktop.DBus.Properties', 'GetAll',
            new GLib.Variant('(s)', [ITEM_INTERFACE]), reply => {
                let props = null;
                try {
                    [props] = reply.recursiveUnpack();
                } catch {
                    // No answer, or not the expected one.
                }
                this._show(props);
            });
    }

    _show(props) {
        // An app asking for attention may have a second icon for that; else its usual one.
        const icons = props ? [[props.IconName, props.IconPixmap]] : [];
        if (props?.Status === 'NeedsAttention')
            icons.unshift([props.AttentionIconName, props.AttentionIconPixmap]);
        let gicon = null;
        for (const [name, pixmaps] of icons)
            gicon ??= this._namedIcon(name, props.IconThemePath) ?? this._pixmapIcon(pixmaps);
        if (gicon)
            this._icon.gicon = gicon;
        this.visible = Boolean(gicon) && props.Status !== 'Passive';
        // Read out by screen readers: the app's name rather than its D-Bus address.
        this.accessible_name = itemName(props);

        this._itemIsMenu = props?.ItemIsMenu === true;
        // "/NO_DBUSMENU" is how KDE apps say they have no menu to read.
        const hasMenu = typeof props?.Menu === 'string' && !['/', '/NO_DBUSMENU'].includes(props.Menu);
        this._setMenuPath(hasMenu ? props.Menu : null);
    }

    // An icon given by name: a file, a name looked up in the app's own folder (flat, or laid
    // out like an icon theme), or a name of the icon theme.
    _namedIcon(name, themePath) {
        if (typeof name !== 'string' || !name)
            return null;
        if (name.startsWith('/'))
            return this._fileIcon(name);
        if (typeof themePath === 'string' && themePath) {
            const {scaleFactor} = St.ThemeContext.get_for_stage(global.stage);
            const file = ['png', 'svg'].map(extension => `${themePath}/${name}.${extension}`)
                .find(path => GLib.file_test(path, GLib.FileTest.EXISTS)) ??
                this._appIconTheme(themePath)
                    .lookup_icon_for_scale(name, ICON_SIZE, scaleFactor, St.IconLookupFlags.FORCE_SIZE)
                    ?.get_filename();
            if (file)
                return this._fileIcon(file);
        }
        return this._iconTheme.has_icon(name) ? new Gio.ThemedIcon({name}) : null;
    }

    _fileIcon(path) {
        return GLib.file_test(path, GLib.FileTest.EXISTS) ? Gio.FileIcon.new(Gio.File.new_for_path(path)) : null;
    }

    // The app's own folder as an icon theme, kept while the app keeps pointing to it.
    _appIconTheme(themePath) {
        if (this._appThemePath !== themePath) {
            this._appThemePath = themePath;
            this._appTheme = new St.IconTheme();
            this._appTheme.append_search_path(themePath);
        }
        return this._appTheme;
    }

    // An icon given as raw images (ARGB, several sizes).
    _pixmapIcon(pixmaps) {
        const size = this._icon.get_stage()
            ? this._icon.get_theme_node().get_length('icon-size')
            : ICON_SIZE * St.ThemeContext.get_for_stage(global.stage).scaleFactor;
        const pixmap = choosePixmap(pixmaps, size);
        if (!pixmap)
            return null;
        const [width, height, bytes] = pixmap;
        const image = new St.ImageContent({preferredWidth: width, preferredHeight: height});
        image.set_bytes(global.stage.context.get_backend().get_cogl_context(), bytes,
            Cogl.PixelFormat.ARGB_8888, width, height, width * 4);
        return image;
    }

    // The app's menu lives at `path`; it is read now, then each time the app says it changed.
    _setMenuPath(path) {
        if (path === this._menuPath)
            return;
        if (this._menuSignalId)
            Gio.DBus.session.signal_unsubscribe(this._menuSignalId);
        this._menuSignalId = null;
        this._menuPath = path;
        this.menu.removeAll();
        if (!path)
            return;
        this._menuSignalId = Gio.DBus.session.signal_subscribe(this._busName, MENU_INTERFACE, null, path, null,
            Gio.DBusSignalFlags.NONE, () => this._queueMenu());
        this._prepareMenu();
    }

    // Some apps only fill their menu once told it is about to show.
    _prepareMenu(done) {
        this._callMenu('AboutToShow', new GLib.Variant('(i)', [0]), () => this._loadMenu(done));
    }

    _queueMenu() {
        this._menuId ??= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._menuId = null;
            this._loadMenu();
            return GLib.SOURCE_REMOVE;
        });
    }

    _loadMenu(done) {
        this._callMenu('GetLayout', new GLib.Variant('(iias)', [0, -1, []]), reply => {
            let nodes = [];
            try {
                nodes = menuTree(reply.recursiveUnpack()[1]);
            } catch {
                // No answer, or not the expected one: no menu.
            }
            this._fill(this.menu, nodes);
            if (this.menu.isEmpty())
                this.menu.close();
            done?.();
        });
    }

    _fill(menu, nodes) {
        menu.removeAll();
        for (const node of nodes) {
            let item;
            if (node.kind === 'separator') {
                item = new PopupMenu.PopupSeparatorMenuItem();
            } else if (node.kind === 'submenu') {
                item = new PopupMenu.PopupSubMenuMenuItem(node.label);
                this._fill(item.menu, node.children);
            } else {
                item = new PopupMenu.PopupMenuItem(node.label);
                if (node.toggle === 'check')
                    item.setOrnament(node.checked ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
                else if (node.toggle === 'radio')
                    item.setOrnament(node.checked ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NO_DOT);
                item.connect('activate', () => this._callMenu('Event',
                    new GLib.Variant('(isvu)', [node.id, 'clicked', new GLib.Variant('i', 0), global.get_current_time()])));
            }
            if (node.kind !== 'separator')
                item.setSensitive(node.enabled);
            menu.addMenuItem(item);
        }
    }

    // The app's menu, or its own way of showing one when it gave none to read.
    _toggleMenu(position) {
        if (!this._menuPath) {
            this._callItem('ContextMenu', position);
        } else if (!this.menu.isEmpty()) {
            this.menu.toggle();
        } else {
            // Still empty: asked once more, in case the app was waiting for this click.
            this._prepareMenu(() => {
                if (this.menu.isEmpty())
                    this._callItem('ContextMenu', position);
                else
                    this.menu.open();
            });
        }
    }

    // The app's main action. On Wayland an app may only raise its window with a token from
    // the shell, so it gets one first.
    _activate(position, time) {
        const token = global.create_app_launch_context(time, -1).get_startup_notify_id(null, []);
        this._callItem('ProvideXdgActivationToken', new GLib.Variant('(s)', [token ?? '']), () =>
            this._callItem('Activate', position, reply => reply ?? this._toggleMenu(position)));
    }

    // GNOME's panel buttons only open their menu from the keyboard: Enter and Space do what the
    // left click does, the Menu key (or Shift+F10) what the right one does. Down still opens the menu.
    _addKeyboard() {
        const {menu} = this;
        const onKeyPress = menu._onKeyPress;
        menu._onKeyPress = () => {
            const [, symbol] = menu._keyController.get_key();
            const [, pressed, latched] = menu._keyController.get_state();
            if (pressed || latched || !MAIN_KEYS.includes(symbol))
                return onKeyPress.call(menu);
            this._mainAction(toPosition(centerOf(this)), global.get_current_time());
            return Clutter.EVENT_STOP;
        };
        this.connect('popup-menu', () => this._toggleMenu(toPosition(centerOf(this))));
    }

    _mainAction(position, time) {
        if (this._itemIsMenu || this.menu.isOpen)
            this._toggleMenu(position);
        else
            this._activate(position, time);
    }

    vfunc_button_press_event(event) {
        const position = toPosition(event.get_coords());
        switch (event.get_button()) {
        case Clutter.BUTTON_PRIMARY:
            this._mainAction(position, event.get_time());
            break;
        case Clutter.BUTTON_MIDDLE:
            this._callItem('SecondaryActivate', position);
            break;
        case Clutter.BUTTON_SECONDARY:
            this._toggleMenu(position);
            break;
        }
        return Clutter.EVENT_STOP;
    }

    vfunc_scroll_event(event) {
        const scroll = {
            [Clutter.ScrollDirection.UP]: [-1, 'vertical'],
            [Clutter.ScrollDirection.DOWN]: [1, 'vertical'],
            [Clutter.ScrollDirection.LEFT]: [-1, 'horizontal'],
            [Clutter.ScrollDirection.RIGHT]: [1, 'horizontal'],
        }[event.get_scroll_direction()];
        if (scroll)
            this._callItem('Scroll', new GLib.Variant('(is)', scroll));
        return Clutter.EVENT_STOP;
    }

    _onTrayDestroy() {
        this._cancellable.cancel();
        Gio.DBus.session.signal_unsubscribe(this._signalId);
        if (this._menuSignalId)
            Gio.DBus.session.signal_unsubscribe(this._menuSignalId);
        for (const id of [this._refreshId, this._menuId]) {
            if (id)
                GLib.source_remove(id);
        }
    }
});

// The icon of an app that still draws its own little window (XEmbed: Wine apps, older
// toolkits). GNOME embeds that window; clicks are passed on and the app shows its own menu.
// Adapted from IndicatorStatusTrayIcon in "AppIndicator and KStatusNotifierItem Support"
// (https://github.com/ubuntu/gnome-shell-extension-appindicator, GPL-2.0-or-later).
export const LegacyTrayButton = GObject.registerClass(
class LegacyTrayButton extends PanelMenu.Button {
    // `icon`: the Shell.TrayIcon GNOME made for the app.
    _init(icon) {
        super._init(0.5, icon.title ?? '', true);
        this.add_style_class_name(TRAY_CLASS);

        icon.set({xAlign: Clutter.ActorAlign.CENTER, yAlign: Clutter.ActorAlign.CENTER});
        // Same size and same room around it as the other icons.
        const bin = new St.Bin({style_class: 'system-status-icon', child: icon, y_align: Clutter.ActorAlign.CENTER});
        bin.connect('style-changed', () => {
            const size = Math.round(bin.get_theme_node().get_length('icon-size'));
            icon.set_size(size, size);
        });
        this.add_child(bin);
        this.connect('button-release-event', (actor, event) => {
            icon.click(event);
            return Clutter.EVENT_STOP;
        });

        // Made in advance: a click sent right after it is made is lost.
        this._pointer = global.stage.context.get_backend().get_default_seat()
            .create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        onTouch(this,
            coords => this._click(Clutter.BUTTON_PRIMARY, coords),
            coords => this._click(Clutter.BUTTON_SECONDARY, coords));
        this.connect('popup-menu', () => this._click(Clutter.BUTTON_SECONDARY, centerOf(this)));
    }

    vfunc_key_press_event(event) {
        if (!MAIN_KEYS.includes(event.get_key_symbol()))
            return super.vfunc_key_press_event(event);
        this._click(Clutter.BUTTON_PRIMARY, centerOf(this));
        return Clutter.EVENT_STOP;
    }

    // These apps only know the mouse, and open their menu where it is: a finger or a key moves
    // it onto the icon and clicks.
    _click(button, [x, y]) {
        const time = GLib.get_monotonic_time();
        this._pointer.notify_absolute_motion(time, x, y);
        this._pointer.notify_button(time, button, Clutter.ButtonState.PRESSED);
        this._pointer.notify_button(time, button, Clutter.ButtonState.RELEASED);
    }
});
