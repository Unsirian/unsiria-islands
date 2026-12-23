#!/usr/bin/env bash
# Installs the Unsiria look on a fresh GNOME: the extension, the app colors, the icons and
# the terminal, in the home folder. A few packages may be installed system-wide (adw-gtk3
# theme, Kvantum and qt6ct for Qt apps, Ghostty terminal if you want it, starship prompt), and
# the login screen gets the blurred wallpaper: your password is asked for that. The wallpaper
# of the screenshots is offered too.
# Safe to run again, for example to update.
set -euo pipefail
cd "$(dirname "$0")"

# Run with sudo, everything would land in the administrator's account instead of yours.
if [ "$(id -u)" -eq 0 ]; then
    echo "Run this script without sudo: bash install.sh (your password is asked when needed)." >&2
    exit 1
fi

UUID=unsiria-islands@unsiria
CONFIG=${XDG_CONFIG_HOME:-$HOME/.config}
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
INTERFACE=org.gnome.desktop.interface

ICONS=Unsiria-Round

# The icon theme is mostly made of links. Extracted on a USB stick (exFAT), it loses them:
# folders and apps would fall back to GNOME's icons.
if [ ! -L "icons/$ICONS/scalable/places/folder.svg" ]; then
    echo "The pack was extracted on a stick or a disk that does not keep links:" >&2
    echo "copy unsiria-pack.zip to your home folder, extract it there, then run install.sh again." >&2
    exit 1
fi

# Keeps aside, only once, a file that is already there and different, then installs ours.
put() { # source target
    mkdir -p "$(dirname "$2")"
    if [ -f "$2" ] && ! cmp -s "$2" "$1" && [ ! -e "$2.before-unsiria" ]; then
        cp "$2" "$2.before-unsiria"
    fi
    cp "$1" "$2"
}
has_adw_gtk3() {
    [ -d /usr/share/themes/adw-gtk3-dark ] || [ -d "$DATA/themes/adw-gtk3-dark" ]
}

# What could not be done, told again at the end: a failed step does not stop the others.
problems=()

packages=()
has_adw_gtk3 || packages+=(adw-gtk-theme)
command -v kvantummanager >/dev/null || packages+=(kvantum)
command -v qt6ct >/dev/null || packages+=(qt6ct)
# Ghostty is offered, not imposed: without it, its config is skipped and the current terminal stays.
if ! command -v ghostty >/dev/null && command -v pacman >/dev/null; then
    echo "The Ghostty terminal is not installed. Install it with its Unsiria config? [Y/n]"
    read -r answer || true
    case "${answer:-}" in [nN]*) ;; *) packages+=(ghostty) ;; esac
fi
command -v starship >/dev/null || packages+=(starship)
if [ ${#packages[@]} -gt 0 ] && command -v pacman >/dev/null; then
    echo "Packages to install: ${packages[*]} (your password is asked)"
    sudo pacman -S --needed --noconfirm "${packages[@]}" ||
        problems+=("packages not installed (${packages[*]}): the apps that need them keep their look")
fi

# Switches an extension on. Until you log out and back in, GNOME does not know a new extension
# yet: it is then added straight to the list of enabled extensions.
enable_extension() {
    gnome-extensions enable "$1" 2>/dev/null && return
    local enabled
    enabled=$(gsettings get org.gnome.shell enabled-extensions)
    case "$enabled" in
        *"'$1'"*) ;;
        *"[]") gsettings set org.gnome.shell enabled-extensions "['$1']" ;;
        *) gsettings set org.gnome.shell enabled-extensions "${enabled%]}, '$1']" ;;
    esac
}

echo "1/5 Unsiria Islands extension"
gnome-extensions install --force "$UUID.shell-extension.zip"
enable_extension "$UUID"
# Variable refresh rate (VRR): the screen follows the frame rate of games. GNOME's own switch
# puts it on the whole desktop, where some screens (OLED especially) flicker as the rate changes;
# the extension can keep it for fullscreen apps. Asked only when a screen supports it.
screens=$(gdbus call --session --dest org.gnome.Mutter.DisplayConfig --object-path /org/gnome/Mutter/DisplayConfig \
    --method org.gnome.Mutter.DisplayConfig.GetCurrentState 2>/dev/null || true)
case "$screens" in
    *"+vrr'"*)
        echo "Your screen supports a variable refresh rate (VRR), which follows the frame rate of games."
        echo "  1) Automatic: only for fullscreen games and videos, no flicker on the desktop"
        echo "  2) Never"
        echo "  3) Always, on the whole desktop"
        echo "Your choice? [1]"
        read -r answer || true
        case "${answer:-}" in 2*) vrr=never ;; 3*) vrr=always ;; *) vrr=fullscreen ;; esac
        dconf write /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate "'$vrr'"
        ;;
esac
# The buttons of Quick Settings. Enter keeps the answer in capitals: at first the usual choice,
# then yours when the script is run again.
buttons_key=/org/gnome/shell/extensions/unsiria-islands/quick-settings-buttons
chosen=$(dconf read "$buttons_key" 2>/dev/null || true)
case "$chosen" in
    "["*|"@as"*) ;;
    *) chosen="['network', 'bluetooth', 'power-mode', 'airplane-mode', 'do-not-disturb', 'caffeine', 'keyboard-backlight', 'auto-rotate']" ;;
esac
echo "Quick Settings: which buttons do you want below the sound and brightness sliders?"
echo "Settings and Power Off are always there. A button your computer has no use for stays hidden."
buttons=
while IFS='|' read -r name label <&3; do
    case "$chosen" in *"'$name'"*) usual=yes hint="Y/n" ;; *) usual=no hint="y/N" ;; esac
    printf '  %s? [%s] ' "$label" "$hint"
    answer=
    read -r answer || true
    case "${answer:-$usual}" in [yY]*) buttons+="${buttons:+, }'$name'" ;; esac
done 3<<'EOF'
network|Network (wired, Wi-Fi, VPN)
bluetooth|Bluetooth
power-mode|Power mode (saver, balanced, performance)
airplane-mode|Airplane mode
do-not-disturb|Do Not Disturb
caffeine|Caffeine, a cup that keeps the computer awake
night-light|Night Light
dark-style|Dark Style
screenshot|Screenshot
lock|Lock the screen
keyboard-backlight|Keyboard backlight
auto-rotate|Automatic screen rotation
EOF
echo
dconf write "$buttons_key" "@as [$buttons]"
# With a single account, GNOME hides "Log Out" in the power menu.
gsettings set org.gnome.shell always-show-log-out true
# Logging out with an X11 window open (a Wine game, for example) froze for 5 s: systemd now
# stops GNOME Shell alone, which closes Xwayland itself (see the file for the details).
put "session/org.gnome.Shell@.service.d/unsiria-logout.conf" \
    "$CONFIG/systemd/user/org.gnome.Shell@.service.d/unsiria-logout.conf"
# Between the session and the login screen, nobody holds the graphics card for a moment: the
# kernel changes the screen mode, and the monitor goes black twice. See the file for the details.
keep_screen=unsiria-keep-screen.service
echo "Keep the screen on when you log out? Without this, the monitor may go black for a few seconds"
echo "before the login screen. A tiny program, asleep the rest of the time, prevents it. [Y/n]"
read -r answer || true
case "${answer:-}" in
    [nN]*)
        systemctl --user disable --now "$keep_screen" 2>/dev/null || true
        rm -f "$CONFIG/systemd/user/$keep_screen"
        systemctl --user daemon-reload 2>/dev/null || true
        ;;
    *)
        put "session/$keep_screen" "$CONFIG/systemd/user/$keep_screen"
        systemctl --user daemon-reload 2>/dev/null || true
        systemctl --user enable --now "$keep_screen" 2>/dev/null ||
            problems+=("screen not kept on at logout: the service $keep_screen did not start")
        ;;
esac

echo "2/5 App colors (Catppuccin Macchiato)"
for version in gtk-4.0 gtk-3.0; do
    put "gtk/$version/gtk.css" "$CONFIG/$version/gtk.css"
    cp "gtk/$version/gtk.css.opaque" "$CONFIG/$version/gtk.css.opaque"
done
# Text Editor paints the background of its text itself, from its color scheme: this one has
# none, so the editing area keeps the translucent background of the other apps.
put gtk/gtksourceview-5/styles/unsiria-macchiato.xml "$DATA/gtksourceview-5/styles/unsiria-macchiato.xml"
gsettings set org.gnome.TextEditor style-scheme unsiria-macchiato 2>/dev/null || true
gsettings set $INTERFACE color-scheme prefer-dark
if has_adw_gtk3; then
    gsettings set $INTERFACE gtk-theme adw-gtk3-dark
else
    echo "    adw-gtk3 theme missing: older apps keep their look (see README)."
fi
if command -v flatpak >/dev/null; then
    flatpak override --user --filesystem=xdg-config/gtk-4.0:ro --filesystem=xdg-config/gtk-3.0:ro
fi
# Qt apps (CachyOS tools…): Catppuccin's Kvantum theme, made translucent like the GTK apps.
# qt6ct hands Qt this theme's colors instead of GNOME's, through a session setting read at the
# next login. A session that outlives a quick logout does not read it again: it is told too.
if command -v kvantummanager >/dev/null && command -v qt6ct >/dev/null; then
    theme=catppuccin-macchiato-blue
    put qt/Kvantum/kvantum.kvconfig "$CONFIG/Kvantum/kvantum.kvconfig"
    for file in "$theme.kvconfig" "$theme.svg"; do
        put "qt/Kvantum/$theme/$file" "$CONFIG/Kvantum/$theme/$file"
    done
    put qt/qt6ct/qt6ct.conf "$CONFIG/qt6ct/qt6ct.conf"
    put qt/environment.d/unsiria-qt.conf "$CONFIG/environment.d/unsiria-qt.conf"
    systemctl --user set-environment QT_QPA_PLATFORMTHEME=qt6ct 2>/dev/null || true
    # The CachyOS package installer draws its own content, with its own themes and its own
    # transparency setting: it gets an Unsiria theme, and that setting at the opacity of Files.
    # Its settings file needs every key (mode too): with one missing, the app writes its defaults
    # back on first start and turns transparency off.
    if command -v cachyos-pi >/dev/null; then
        put qt/CachyOS/cachyos-pi/unsiria/theme.json "$CONFIG/CachyOS/cachyos-pi/unsiria/theme.json"
        put qt/CachyOS/cachyos-pi.conf "$CONFIG/CachyOS/cachyos-pi.conf"
    fi
else
    # Without qt6ct, Qt reads the colors of older GTK apps and paints translucent ones in black.
    cp gtk/gtk-3.0/gtk.css.opaque "$CONFIG/gtk-3.0/gtk.css"
    echo "    Kvantum or qt6ct missing: older apps and Qt apps stay opaque."
fi

echo "3/5 Round icons (Tela Circle)"
mkdir -p "$DATA/icons"
rm -rf "$DATA/icons/Unsiria" "$DATA/icons/Unsiria-Carre" "$DATA/icons/Unsiria-Rond"   # older versions
rm -rf "${DATA:?}/icons/$ICONS"
cp -R "icons/$ICONS" "$DATA/icons/$ICONS"
gtk-update-icon-cache -q "$DATA/icons/$ICONS" 2>/dev/null || true
gsettings set $INTERFACE icon-theme "$ICONS"

echo "4/5 Terminal: Ghostty, fastfetch and prompt"
if command -v ghostty >/dev/null; then
    put terminal/ghostty/config.ghostty "$CONFIG/ghostty/config.ghostty"
else
    echo "    Ghostty missing: its config is skipped, your current terminal stays in place."
fi
put terminal/fastfetch/config.jsonc "$CONFIG/fastfetch/config.jsonc"
put terminal/fish/functions/fastfetch.fish "$CONFIG/fish/functions/fastfetch.fish"
put terminal/fish/conf.d/unsiria-starship.fish "$CONFIG/fish/conf.d/unsiria-starship.fish"
put terminal/starship.toml "$CONFIG/starship.toml"

echo "5/5 Wallpaper, login and lock screens"
# The wallpaper of the screenshots is offered, not imposed. It is set before the login image is
# made below, which blurs whatever wallpaper you use.
echo "Use the Unsiria wallpaper, two wolves under the moon? [Y/n]"
read -r answer || true
case "${answer:-}" in
    [nN]*) ;;
    *)
        wallpaper="$DATA/backgrounds/unsiria-moonlit-wolves.jpg"
        mkdir -p "$DATA/backgrounds"
        cp wallpaper/unsiria-moonlit-wolves.jpg "$wallpaper"
        gsettings set org.gnome.desktop.background picture-uri "file://$wallpaper"
        gsettings set org.gnome.desktop.background picture-uri-dark "file://$wallpaper"
        gsettings set org.gnome.desktop.background picture-options zoom
        gsettings set org.gnome.desktop.screensaver picture-uri "file://$wallpaper"
        ;;
esac
# The login screen theme belongs to the whole system: a small script patches it and a pacman
# hook redoes it after each GNOME update. The extension provides the image. The same script
# installs the island of the login screen, a small extension of its own, which your session
# switches on for its lock screen.
if command -v pacman >/dev/null && command -v gjs >/dev/null && command -v glib-compile-resources >/dev/null &&
    [ -f /usr/share/gnome-shell/gnome-shell-theme.gresource ]; then
    sudo bash login/login.sh "$(id -un)" ||
        problems+=("login screen not set up: its background, colors and island are missing or incomplete")
    enable_extension unsiria-islands-login@unsiria
    # The extension only writes the image at the next login: it is made here once, so that
    # the login screen is blurred from the very first logout.
    gjs -m login/login-image.js "$DATA/gnome-shell/extensions/$UUID/lib" /var/lib/unsiria-login || true
else
    echo "    Step skipped: it needs Arch or CachyOS (pacman), gjs and glib-compile-resources."
fi

if [ ${#problems[@]} -gt 0 ]; then
    echo
    echo "Done, except for this:"
    printf '  - %s\n' "${problems[@]}"
    echo "The reason is in the messages above. Once it is solved, run bash install.sh again."
    echo "The rest is in place: log out and back in to see it."
else
    echo "Done. Log out and back in to see everything."
fi
