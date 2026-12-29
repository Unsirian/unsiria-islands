import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import {QuickToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';

// "The session must not be seen as idle": no dimmed screen, no lock, no automatic suspend.
const INHIBIT_IDLE = 8;

// Kept here rather than in the button: a screen lock turns extensions off, and a download
// under way must not be cut by the suspend that would follow.
let awake = false;
let cookie = null;

async function callSessionManager(method, params) {
    const reply = await Gio.DBus.session.call('org.gnome.SessionManager', '/org/gnome/SessionManager',
        'org.gnome.SessionManager', method, params, null, Gio.DBusCallFlags.NONE, -1, null);
    return reply.deepUnpack()[0];
}

export async function keepAwake(wanted) {
    awake = wanted;
    if (awake && cookie === null) {
        const granted = await callSessionManager('Inhibit',
            new GLib.Variant('(susu)', ['unsiria-islands', 0, 'Caffeine is on', INHIBIT_IDLE]));
        // Two clicks in a row: the first request may be answered after the second.
        if (awake && cookie === null)
            cookie = granted;
        else
            await callSessionManager('Uninhibit', new GLib.Variant('(u)', [granted]));
    } else if (!awake && cookie !== null) {
        const given = cookie;
        cookie = null;
        await callSessionManager('Uninhibit', new GLib.Variant('(u)', [given]));
    }
}

// The only text of ours that GNOME does not translate for us.
const NAMES = {de: 'Koffein', es: 'Cafeína', fr: 'Caféine', it: 'Caffeina', pt: 'Cafeína'};
const NAME = GLib.get_language_names().map(language => NAMES[language]).find(Boolean) ?? 'Caffeine';

// Keeps the computer awake while it is on. The cup is the one of the Caffeine extension
// (https://github.com/eonpatapon/gnome-shell-extension-caffeine, GPL-2.0-or-later).
const CaffeineToggle = GObject.registerClass(
class CaffeineToggle extends QuickToggle {
    _init(iconsDir) {
        super._init({title: NAME, toggleMode: true, checked: awake});
        const syncIcon = () => {
            const name = `caffeine-${this.checked ? 'on' : 'off'}-symbolic.svg`;
            this.gicon = new Gio.FileIcon({file: iconsDir.get_child(name)});
        };
        syncIcon();
        this.connect('notify::checked', () => {
            syncIcon();
            keepAwake(this.checked).catch(logError);
        });
    }
});

// The cup in the island, next to power, network and sound, while Caffeine is on.
const CaffeineIndicator = GObject.registerClass(
class CaffeineIndicator extends SystemIndicator {
    _init(toggle) {
        super._init();
        const icon = this._addIndicator();
        toggle.bind_property('gicon', icon, 'gicon', GObject.BindingFlags.SYNC_CREATE);
        toggle.bind_property('checked', icon, 'visible', GObject.BindingFlags.SYNC_CREATE);
    }
});

// The button and its sign in the island, for QuickMenu. They come and go with the lock screen, which
// has its own: what they switched on stays on (keepAwake).
export class Caffeine {
    constructor(iconsDir) {
        this.toggle = new CaffeineToggle(iconsDir);
        this.indicator = new CaffeineIndicator(this.toggle);
    }

    destroy() {
        this.indicator.destroy();
        this.toggle.destroy();
    }
}
