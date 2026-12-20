import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {configFor, screens, twinMode, wantsVariable} from './lib/refreshRate.js';

// Waits for things to settle (Alt+Tab over a game) before changing the rate.
const DELAY_MS = 500;
const TEMPORARY = 1;

// Mutter's own display settings, the ones GNOME's Displays panel uses.
function displayConfig(method, parameters, replyType) {
    return new Promise((resolve, reject) => {
        Gio.DBus.session.call('org.gnome.Mutter.DisplayConfig', '/org/gnome/Mutter/DisplayConfig',
            'org.gnome.Mutter.DisplayConfig', method, parameters,
            replyType ? new GLib.VariantType(replyType) : null, Gio.DBusCallFlags.NONE, -1, null,
            (bus, result) => {
                try {
                    resolve(bus.call_finish(result));
                } catch (e) {
                    reject(e);
                }
            });
    });
}

async function currentState() {
    const reply = await displayConfig('GetCurrentState', null,
        '(ua((ssss)a(siiddada{sv})a{sv})a(iiduba(ssss)a{sv})a{sv})');
    return reply.recursiveUnpack();
}

// Applies `config` (see configFor) as a temporary configuration: GNOME neither saves it nor asks
// to confirm it, and goes back to the saved one at the next login or screen change.
function apply(serial, {logicalMonitors, properties}) {
    const logical = logicalMonitors.map(([x, y, scale, transform, primary, monitors]) => [
        x, y, scale, transform, primary,
        monitors.map(([connector, modeId, {colorMode, rgbRange, underscanning}]) => {
            const props = {};
            if (colorMode !== undefined)
                props['color-mode'] = new GLib.Variant('u', colorMode);
            if (rgbRange !== undefined)
                props['rgb-range'] = new GLib.Variant('u', rgbRange);
            if (underscanning !== undefined)
                props['underscanning'] = new GLib.Variant('b', underscanning);
            return [connector, modeId, props];
        }),
    ]);
    const global = {};
    if (properties.layoutMode !== undefined)
        global['layout-mode'] = new GLib.Variant('u', properties.layoutMode);
    if (properties.forLease)
        global['monitors-for-lease'] = new GLib.Variant('a(ssss)', properties.forLease);
    return displayConfig('ApplyMonitorsConfig',
        new GLib.Variant('(uua(iiduba(ssa{sv}))a{sv})', [serial, TEMPORARY, logical, global]), null);
}

// Variable refresh rate (VRR) as the 'variable-refresh-rate' setting asks. GNOME's own switch
// puts it on the whole desktop, where some screens (OLED especially) flicker as the rate
// changes: 'fullscreen' keeps a fixed rate except under a fullscreen app (game, video), like
// KDE's "Automatic"; 'never' and 'always' do what they say; 'system', the default, leaves
// GNOME's switch in charge. Only the rate changes: resolution, HDR and the rest stay as they
// are. Disabling puts back the modes GNOME had.
export class RefreshRate {
    constructor(settings) {
        this._settings = settings;
    }

    enable() {
        // Connector → mode before our changes, and the mode we gave it.
        this._original = new Map();
        this._applied = new Map();
        const queue = () => this._queue();
        this._settings.connectObject('changed::variable-refresh-rate', queue, this);
        global.display.connectObject('in-fullscreen-changed', queue, this);
        Main.layoutManager.connectObject('monitors-changed', queue, this);
        this._queue();
    }

    // `restore`: put back GNOME's modes (not when the session ends: they go with it).
    disable(restore) {
        this._settings.disconnectObject(this);
        global.display.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        if (this._timeoutId)
            GLib.source_remove(this._timeoutId);
        this._timeoutId = 0;
        if (restore && this._applied.size > 0) {
            const original = this._original;
            this._change(screen => original.get(screen.connector) ?? screen.modeId).catch(logError);
        }
        this._original = null;
        this._applied = null;
        this._settings = null;
    }

    _queue() {
        // GNOME in charge and nothing of ours left to undo: not even a look at the screens.
        if (this._settings.get_string('variable-refresh-rate') === 'system' && this._applied.size === 0)
            return;
        if (this._timeoutId)
            GLib.source_remove(this._timeoutId);
        this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, DELAY_MS, () => {
            this._timeoutId = 0;
            this._sync().catch(logError);
            return GLib.SOURCE_REMOVE;
        });
    }

    async _sync() {
        if (this._syncing) {
            this._again = true;
            return;
        }
        this._syncing = true;
        try {
            await this._change(screen => this._wanted(screen));
        } finally {
            this._syncing = false;
        }
        if (this._again && this._settings) {
            this._again = false;
            this._queue();
        }
    }

    // Applies the modes `wanted(screen)` returns, and keeps track of what is ours.
    async _change(wanted) {
        const state = await currentState();
        const tracking = Boolean(this._applied);
        if (tracking) {
            // A mode we did not set: GNOME's (settings changed, screen plugged in…).
            for (const {connector, modeId} of screens(state)) {
                if (this._applied.get(connector) !== modeId) {
                    this._applied.delete(connector);
                    this._original.set(connector, modeId);
                }
            }
        }
        const config = configFor(state, wanted);
        if (!config)
            return;
        await apply(state[0], config);
        if (tracking && this._applied) {
            for (const [, , , , , monitors] of config.logicalMonitors) {
                for (const [connector, modeId] of monitors) {
                    if (modeId === this._original.get(connector))
                        this._applied.delete(connector);
                    else
                        this._applied.set(connector, modeId);
                }
            }
        }
    }

    _wanted(screen) {
        // Disabled while the screens were being read.
        if (!this._settings)
            return screen.modeId;
        const setting = this._settings.get_string('variable-refresh-rate');
        if (setting === 'system')
            return this._original.get(screen.connector) ?? screen.modeId;
        const index = global.backend.get_monitor_manager().get_monitor_for_connector(screen.connector);
        const fullscreen = index >= 0 && global.display.get_monitor_in_fullscreen(index);
        return twinMode(screen.modeId, screen.modeIds, wantsVariable(setting, fullscreen));
    }
}
