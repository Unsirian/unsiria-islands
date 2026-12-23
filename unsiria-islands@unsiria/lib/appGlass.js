import Gio from 'gi://Gio';

// The files that make app windows translucent (GTK, Ghostty, Qt), in the folder of the user's
// settings. The pack puts two versions next to each: `.glass` and `.opaque`.
export const GLASS_FILES = [
    'gtk-4.0/gtk.css',
    'gtk-3.0/gtk.css',
    'ghostty/unsiria-window',
    'Kvantum/catppuccin-macchiato-blue/catppuccin-macchiato-blue.kvconfig',
];

function read(file) {
    return new TextDecoder().decode(file.load_contents(null)[1]);
}

// Gives apps their glass, or takes it away: without the blur, nobody could read them over
// another window. Apps already open keep what they read when they started. A file that the pack
// did not install, or that was changed since, is left alone.
export function setAppGlass(configDir, on) {
    const [from, to] = on ? ['opaque', 'glass'] : ['glass', 'opaque'];
    for (const name of GLASS_FILES) {
        const version = suffix => Gio.File.new_for_path(`${configDir}/${name}${suffix}`);
        const file = version('');
        try {
            if (read(file) === read(version(`.${from}`)))
                file.replace_contents(read(version(`.${to}`)), null, false, Gio.FileCreateFlags.NONE, null);
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                console.warn(`Unsiria Islands: ${name} not switched: ${e.message}`);
        }
    }
}
