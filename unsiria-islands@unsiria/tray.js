import Cogl from 'gi://Cogl';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {ExtensionState} from 'resource:///org/gnome/shell/misc/extensionUtils.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {GLASS_TINT} from './blur.js';
import {appIndicatorPresent, itemKey, parseItemId} from './lib/trayLogic.js';
import {LegacyTrayButton, TrayButton} from './trayButton.js';

const WATCHER_NAME = 'org.kde.StatusNotifierWatcher';
const WATCHER_PATH = '/StatusNotifierWatcher';
const WATCHER_XML = `<node>
  <interface name="org.kde.StatusNotifierWatcher">
    <method name="RegisterStatusNotifierItem"><arg type="s" direction="in"/></method>
    <method name="RegisterStatusNotifierHost"><arg type="s" direction="in"/></method>
    <property name="RegisteredStatusNotifierItems" type="as" access="read"/>
    <property name="IsStatusNotifierHostRegistered" type="b" access="read"/>
    <property name="ProtocolVersion" type="i" access="read"/>
    <signal name="StatusNotifierItemRegistered"><arg type="s"/></signal>
    <signal name="StatusNotifierItemUnregistered"><arg type="s"/></signal>
    <signal name="StatusNotifierHostRegistered"/>
  </interface>
</node>`;

// What old-style icons are drawn on when their app cannot draw on a transparent window: the
// tint of the island's glass.
const [red, green, blue] = GLASS_TINT;
const ISLAND_COLOR = new Cogl.Color({red, green, blue, alpha: 0xff});

// Written with "AppIndicator and KStatusNotifierItem Support" as the reference
// (https://github.com/ubuntu/gnome-shell-extension-appindicator, GPL-2.0-or-later): the watcher
// interface it offers, and the way it hands old-style icons to Shell.TrayManager.

// An extension in one of these states is running, or about to.
const BUSY = [ExtensionState.ACTIVE, ExtensionState.ACTIVATING, ExtensionState.DEACTIVATING];

// Apps that registered an icon, kept while the extension is off (GNOME disables it on the lock
// screen): not every app registers again when the tray comes back.
const knownItems = new Map();

// The tray of the island: the apps running in the background (chat, game launchers…) get
// their icon at its far right. Speaks the StatusNotifierItem protocol, and takes in the
// old-style icons (XEmbed) through GNOME's own tray manager; stands aside while the
// AppIndicator extension runs, which does the same job.
export class Tray {
    enable() {
        this._buttons = new Map();
        // An extension is "activating" before its enable() runs: time to leave it the room.
        Main.extensionManager.connectObject('extension-state-changed', () => this._sync(), this);
        this._sync();
    }

    disable() {
        Main.extensionManager.disconnectObject(this);
        this._stop();
        this._buttons = null;
    }

    _sync() {
        const {extensionManager} = Main;
        const extensions = extensionManager.getUuids()
            .map(uuid => ({uuid, busy: BUSY.includes(extensionManager.lookup(uuid).state)}));
        if (appIndicatorPresent(extensions))
            this._stop();
        else
            this._start();
    }

    // Offers the registration service. Icons only show once the name is ours: another program
    // may already hold it.
    _start() {
        if (this._dbus)
            return;
        const dbus = Gio.DBusExportedObject.wrapJSObject(WATCHER_XML, this);
        try {
            dbus.export(Gio.DBus.session, WATCHER_PATH);
        } catch {
            // Another extension already offers the service from GNOME Shell: the tray is its job.
            return;
        }
        this._dbus = dbus;
        this._nameId = Gio.DBus.session.own_name(WATCHER_NAME, Gio.BusNameOwnerFlags.NONE,
            () => this._host(), () => this._unhost());
    }

    _stop() {
        if (!this._dbus)
            return;
        this._unhost();
        Gio.DBus.session.unown_name(this._nameId);
        this._dbus.unexport();
        this._dbus = null;
    }

    _host() {
        if (this._hosting)
            return;
        this._hosting = true;
        this._iconTheme = new St.IconTheme();

        // Old-style icons: GNOME hands over one actor per app. XWayland starts on demand, the
        // tray manager waits for it by itself.
        this._legacy = new Map();
        this._legacyCount = 0;
        this._trayManager = new Shell.TrayManager({bgColor: ISLAND_COLOR});
        this._trayManager.connectObject(
            'tray-icon-added', (manager, icon) => this._addLegacy(icon),
            'tray-icon-removed', (manager, icon) => this._removeLegacy(icon),
            this);
        this._trayManager.manage_screen(Main.panel);

        this._dbus.emit_signal('StatusNotifierHostRegistered', null);
        // Back after a lock screen: the icons of the apps that are still there.
        for (const [key, item] of knownItems) {
            Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
                'NameHasOwner', new GLib.Variant('(s)', [item.busName]), null,
                Gio.DBusCallFlags.NONE, -1, null, (connection, result) => {
                    let alive = false;
                    try {
                        [alive] = connection.call_finish(result).deepUnpack();
                    } catch {
                        // The bus is going away with the session.
                    }
                    if (alive)
                        this._addItem(item);
                    else if (!this._buttons?.has(key))
                        knownItems.delete(key);
                });
        }
    }

    _unhost() {
        if (!this._hosting)
            return;
        this._hosting = false;
        for (const key of [...this._buttons.keys()])
            this._removeButton(key);
        this._iconTheme = null;

        this._trayManager.disconnectObject(this);
        for (const icon of [...this._legacy.keys()])
            this._removeLegacy(icon);
        this._trayManager.unmanage_screen();
        this._trayManager = null;
        this._legacy = null;
    }

    _addItem(item) {
        const key = itemKey(item);
        if (!this._hosting || this._buttons.has(key))
            return;
        knownItems.set(key, item);
        const button = new TrayButton(item, this._iconTheme);
        // App gone: its icon goes with it.
        const watchId = Gio.DBus.session.watch_name(item.busName, Gio.BusNameWatcherFlags.NONE, null, () => {
            knownItems.delete(key);
            this._removeButton(key);
        });
        this._buttons.set(key, {button, watchId});
        Main.panel.addToStatusArea(`unsiria-islands-tray-${key}`, button, 0, 'right');
        this._dbus.emit_signal('StatusNotifierItemRegistered', new GLib.Variant('(s)', [key]));
    }

    _removeButton(key) {
        const entry = this._buttons.get(key);
        if (!entry)
            return;
        this._buttons.delete(key);
        Gio.DBus.session.unwatch_name(entry.watchId);
        entry.button.destroy();
        this._dbus.emit_signal('StatusNotifierItemUnregistered', new GLib.Variant('(s)', [key]));
    }

    _addLegacy(icon) {
        const button = new LegacyTrayButton(icon);
        this._legacy.set(icon, button);
        Main.panel.addToStatusArea(`unsiria-islands-tray-legacy-${++this._legacyCount}`, button, 0, 'right');
    }

    _removeLegacy(icon) {
        this._legacy.get(icon)?.destroy();
        this._legacy.delete(icon);
    }

    // org.kde.StatusNotifierWatcher, called by the apps.
    RegisterStatusNotifierItemAsync([service], invocation) {
        const item = parseItemId(service, invocation.get_sender());
        if (!Gio.dbus_is_name(item.busName) || !GLib.Variant.is_object_path(item.path)) {
            invocation.return_dbus_error('org.freedesktop.DBus.Error.InvalidArgs',
                `Not a status notifier item: ${service}`);
            return;
        }
        this._addItem(item);
        invocation.return_value(null);
    }

    RegisterStatusNotifierHost() {
    }

    get RegisteredStatusNotifierItems() {
        return [...this._buttons.keys()];
    }

    get IsStatusNotifierHostRegistered() {
        return true;
    }

    get ProtocolVersion() {
        return 0;
    }
}
