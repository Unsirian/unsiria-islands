import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const CLASS = 'unsiria-islands-high-contrast';

// GNOME's High Contrast setting: the glass turns opaque and outlined (stylesheet.css).
export class HighContrast {
    enable() {
        const settings = St.Settings.get();
        const {uiGroup} = Main.layoutManager;
        const sync = () => {
            if (settings.high_contrast)
                uiGroup.add_style_class_name(CLASS);
            else
                uiGroup.remove_style_class_name(CLASS);
        };
        settings.connectObject('notify::high-contrast', sync, this);
        sync();
    }

    disable() {
        St.Settings.get().disconnectObject(this);
        Main.layoutManager.uiGroup.remove_style_class_name(CLASS);
    }
}
