// Makes the first login screen images right after the install. The extension only writes it
// one second after the next login: until then the login screen would show a plain color.
// Run by install.sh as the user. Never makes the install fail.
// Usage: gjs -m login-image.js <lib folder of the installed extension> <image folder>

import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk?version=4.0';

const [lib, dir] = ARGV;

async function make() {
    if (!Gtk.init_check())
        throw new Error('no screen to measure');
    const monitor = Gdk.Display.get_default().get_monitors().get_item(0);
    const {width, height} = monitor.get_geometry();

    const {activeUri, usableUri} = await import(`file://${lib}/loginBlur.js`);
    const {renderLoginImage, renderSharpImage} = await import(`file://${lib}/loginImage.js`);
    const background = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
    const scheme = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_string('color-scheme');
    const uri = activeUri(scheme, background.get_string('picture-uri'), background.get_string('picture-uri-dark'));
    if (!usableUri(uri))
        throw new Error('the wallpaper is not a local image');
    const wallpaper = Gio.File.new_for_uri(uri).get_path();
    const scale = monitor.get_scale_factor();
    await renderLoginImage(wallpaper, `${dir}/background.jpg`, {width, height}, scale);
    await renderSharpImage(wallpaper, `${dir}/wallpaper.jpg`, {width: width * scale, height: height * scale});
}

try {
    await make();
    print('Login screen: first image made.');
} catch (e) {
    print(`Login screen: first image not made (${e.message}), the extension will make it at the next login.`);
}
