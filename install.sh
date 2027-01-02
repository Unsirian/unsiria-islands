#!/usr/bin/env bash
# Installs the Unsiria look on a fresh GNOME: the extension, the app colors, the icons and
# the terminal, in the home folder. A few packages may be installed system-wide (adw-gtk3
# theme, Kvantum and qt6ct for Qt apps, Ghostty terminal if you want it and its font, starship
# prompt, color emoji, the service behind GNOME's calendar), and the login screen gets the blurred wallpaper: your password is asked for that. The wallpaper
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
# What this script installs, and what the packs up to 1.4 installed (they kept no record): so
# that a file of the pack is never taken for one of yours.
RECORD=$DATA/unsiria-islands/installed.sha256
OLD_PACKS=old-packs.sha256

# The repository has neither the icon theme nor the built extension: only the pack has them.
if [ ! -d "icons/$ICONS" ] || [ ! -f "$UUID.shell-extension.zip" ]; then
    echo "This folder is the source code, not the pack. Download unsiria-pack.zip from" >&2
    echo "https://github.com/Unsirian/unsiria-islands/releases/latest and run its install.sh." >&2
    exit 1
fi

# The icon theme is mostly made of links. Extracted on a USB stick (exFAT), it loses them:
# folders and apps would fall back to GNOME's icons.
if [ ! -L "icons/$ICONS/scalable/places/folder.svg" ]; then
    echo "The pack was extracted on a stick or a disk that does not keep links:" >&2
    echo "copy unsiria-pack.zip to your home folder, extract it there, then run install.sh again." >&2
    exit 1
fi

# Is the content of this file in one of these lists of checksums?
listed() { # file list…
    local sum
    sum=$(sha256sum < "$1")
    shift
    grep -qsF "${sum%% *}" "$@"
}
# Installs a file of ours. One of yours is kept aside first: as ….before-unsiria if it was there
# before the pack (uninstall.sh gives it back), as ….unsiria-old if you changed ours since.
edited=()
put() { # source target
    local known= line
    mkdir -p "$(dirname "$2")" "$(dirname "$RECORD")"
    if [ -e "$2.before-unsiria" ] || grep -qxF "$2" <(sed 's/^[0-9a-f]*  //' "$RECORD" 2>/dev/null); then
        known=yes
    fi
    # Up to 1.4, an update kept the file of the previous pack as if it were yours.
    if [ -f "$2.before-unsiria" ] && listed "$2.before-unsiria" "$OLD_PACKS"; then
        rm "$2.before-unsiria"
    fi
    if [ -f "$2" ] && ! cmp -s "$2" "$1" && ! listed "$2" "$RECORD" "$OLD_PACKS"; then
        if [ -n "$known" ]; then
            # An older ….unsiria-old stays, as ….unsiria-old.~1~
            cmp -s "$2" "$2.unsiria-old" || cp --backup=numbered "$2" "$2.unsiria-old"
            edited+=("$2.unsiria-old")
        else
            cp "$2" "$2.before-unsiria"
        fi
    fi
    cp "$1" "$2"
    line=$(sha256sum "$2")
    grep -qsxF "$line" "$RECORD" || echo "$line" >> "$RECORD"
}
# Windows of apps: a translucent version (.glass) and an opaque one. The extension puts the first
# in place as it starts, each session begins with the second (session/…/unsiria-glass.conf).
put_window() { # glass opaque target
    local look=$2
    if gnome-extensions list --active 2>/dev/null | grep -qx "$UUID"; then look=$1; fi
    put "$1" "$3.glass"
    put "$2" "$3.opaque"
    put "$look" "$3"
}
# The CachyOS package installer keeps all its settings in one file: only [appearance] is ours.
appearance() { awk '/^\[/ { on = $0 == "[appearance]" } on && NF' "$1"; }
other_settings() { awk '/^\[/ { on = $0 != "[appearance]" } on' "$1"; }
# A question answered by yes or no. Enter gives the usual answer (y or n), in capitals.
ask() { # question usual
    local answer= hint=y/N
    [ "$2" = n ] || hint=Y/n
    echo "$1 [$hint]"
    read -r answer || true
    case "${answer:-$2}" in [yY]*) ;; *) return 1 ;; esac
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
    ! ask "The Ghostty terminal is not installed. Install it with its Unsiria config?" y || packages+=(ghostty)
fi
command -v starship >/dev/null || packages+=(starship)
if command -v pacman >/dev/null; then
    # The font of the Ghostty config, when there is a Ghostty to use it.
    if { command -v ghostty >/dev/null || [[ " ${packages[*]} " == *" ghostty "* ]]; } &&
        ! pacman -Q ttf-martian-mono-nerd >/dev/null 2>&1; then
        packages+=(ttf-martian-mono-nerd)
    fi
    # A fresh GNOME may come without them: emoji are then empty squares, and the calendar of the
    # island never shows an event (GNOME's calendar service cannot even start).
    if ! pacman -Q noto-fonts-emoji >/dev/null 2>&1 &&
        [ -z "$(fc-list ':lang=und-zsye' family 2>/dev/null || true)" ]; then
        packages+=(noto-fonts-emoji)
    fi
    pacman -Q evolution-data-server >/dev/null 2>&1 || packages+=(evolution-data-server)
fi
if [ ${#packages[@]} -gt 0 ] && command -v pacman >/dev/null; then
    echo "Packages to install: ${packages[*]} (your password is asked)"
    # With an old package list, pacman asks for versions that are gone. Refreshing the list
    # alone would leave the system half updated: it is all or nothing.
    if ! sudo pacman -S --needed --noconfirm "${packages[@]}" &&
        ! { ask "That failed, maybe because your system is not up to date. Update it all and try again?" y &&
            sudo pacman -Syu --needed "${packages[@]}"; }; then
        problems+=("packages not installed (${packages[*]}): the apps that need them keep their look")
    fi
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

echo "1/6 Unsiria Islands extension"
settings=/org/gnome/shell/extensions/unsiria-islands
updating=
[ ! -d "$DATA/gnome-shell/extensions/$UUID" ] || updating=yes
chosen=$(dconf read "$settings/quick-settings-buttons" 2>/dev/null || true)
case "$chosen" in "["*|"@as"*) ;; *) chosen= ;; esac
# To update, a single question: everything stays as you chose it.
keep=
if [ -n "$updating" ] && [ -n "$chosen" ] &&
    ask "Keep what you chose last time (refresh rate, buttons, screen at logout, wallpaper)?" y; then
    keep=yes
fi
gnome-extensions install --force "$UUID.shell-extension.zip"
enable_extension "$UUID"
# Variable refresh rate (VRR): the screen follows the frame rate of games. GNOME's own switch
# puts it on the whole desktop, where some screens (OLED especially) flicker as the rate changes;
# the extension can keep it for fullscreen apps. Asked only when a screen supports it.
screens=
[ -n "$keep" ] || screens=$(gdbus call --session --dest org.gnome.Mutter.DisplayConfig --object-path /org/gnome/Mutter/DisplayConfig \
    --method org.gnome.Mutter.DisplayConfig.GetCurrentState 2>/dev/null || true)
case "$screens" in
    *"+vrr'"*)
        echo "Your screen supports a variable refresh rate (VRR), which follows the frame rate of games."
        echo "  1) Automatic: only for fullscreen games and videos, no flicker on the desktop"
        echo "  2) Never"
        echo "  3) Always, on the whole desktop"
        case "$(dconf read "$settings/variable-refresh-rate" 2>/dev/null || true)" in
            "'never'") usual=2 ;; "'always'") usual=3 ;; *) usual=1 ;;
        esac
        echo "Your choice? [$usual]"
        answer=
        read -r answer || true
        case "${answer:-$usual}" in 2*) vrr=never ;; 3*) vrr=always ;; *) vrr=fullscreen ;; esac
        dconf write "$settings/variable-refresh-rate" "'$vrr'"
        ;;
esac
# The buttons of Quick Settings: the usual ones at first, then yours when the script is run again.
buttons_table() { cat <<'EOF'
network|Network (wired, Wi-Fi, VPN)
bluetooth|Bluetooth
power-mode|Power mode (saver, balanced, performance)
airplane-mode|Airplane mode
do-not-disturb|Do Not Disturb
caffeine|Caffeine, a cup that keeps the computer awake
night-light|Night Light
screenshot|Screenshot
lock|Lock the screen
keyboard-backlight|Keyboard backlight
auto-rotate|Automatic screen rotation
EOF
}
if [ -z "$keep" ]; then
    wanted=${chosen:-"['network', 'bluetooth', 'power-mode', 'airplane-mode', 'do-not-disturb', 'caffeine', 'keyboard-backlight', 'auto-rotate']"}
    echo "Quick Settings, below the sound and brightness sliders, will have these buttons:"
    while IFS='|' read -r name label; do
        case "$wanted" in *"'$name'"*) echo "  - $label" ;; esac
    done < <(buttons_table)
    echo "Settings and Power Off are always there. A button your computer has no use for stays hidden."
    one_by_one=
    ! ask "Choose them one by one instead?" n || one_by_one=yes
    buttons=
    while IFS='|' read -r name label <&3; do
        case "$wanted" in *"'$name'"*) usual=y ;; *) usual=n ;; esac
        if [ -n "$one_by_one" ]; then
            if ask "  $label?" "$usual"; then usual=y; else usual=n; fi
        fi
        [ "$usual" = n ] || buttons+="${buttons:+, }'$name'"
    done 3< <(buttons_table)
    dconf write "$settings/quick-settings-buttons" "@as [$buttons]"
fi
# With a single account, GNOME hides "Log Out" in the power menu.
gsettings set org.gnome.shell always-show-log-out true
# Logging out with an X11 window open (a Wine game, for example) froze for 5 s: systemd now
# stops GNOME Shell alone, which closes Xwayland itself (see the file for the details).
put "session/org.gnome.Shell@.service.d/unsiria-logout.conf" \
    "$CONFIG/systemd/user/org.gnome.Shell@.service.d/unsiria-logout.conf"
# App windows start each session opaque: the extension makes them translucent (see the file).
put "session/org.gnome.Shell@.service.d/unsiria-glass.conf" \
    "$CONFIG/systemd/user/org.gnome.Shell@.service.d/unsiria-glass.conf"
# Between the session and the login screen, nobody holds the graphics card for a moment: the
# kernel changes the screen mode, and the monitor goes black twice. See the file for the details.
keep_screen=unsiria-keep-screen.service
# Without the service, whoever has already answered said no.
usual=y
[ -z "$chosen" ] || [ -e "$CONFIG/systemd/user/$keep_screen" ] || usual=n
if [ -z "$keep" ]; then
    echo "When you log out, the monitor may go black for a few seconds before the login screen: it"
    echo "changes mode. The login screen and the kernel's text console (boot option video=) can use"
    echo "the resolution and refresh rate of your desktop instead."
    if ask "Keep the screen on when you log out?" "$usual"; then usual=y; else usual=n; fi
fi
if [ "$usual" = n ]; then
    systemctl --user disable --now "$keep_screen" 2>/dev/null || true
    rm -f "$CONFIG/systemd/user/$keep_screen"
    systemctl --user daemon-reload 2>/dev/null || true
else
    put "session/$keep_screen" "$CONFIG/systemd/user/$keep_screen"
    systemctl --user daemon-reload 2>/dev/null || true
    systemctl --user enable --now "$keep_screen" 2>/dev/null ||
        problems+=("screen not kept on at logout: the service $keep_screen did not start")
fi

echo "2/6 App colors (Catppuccin Macchiato)"
for version in gtk-4.0 gtk-3.0; do
    put_window "gtk/$version/gtk.css" "gtk/$version/gtk.css.opaque" "$CONFIG/$version/gtk.css"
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
    put "qt/Kvantum/$theme/$theme.svg" "$CONFIG/Kvantum/$theme/$theme.svg"
    put_window "qt/Kvantum/$theme/$theme.kvconfig" "qt/Kvantum/$theme/$theme.kvconfig.opaque" \
        "$CONFIG/Kvantum/$theme/$theme.kvconfig"
    put qt/qt6ct/qt6ct.conf "$CONFIG/qt6ct/qt6ct.conf"
    put qt/environment.d/unsiria-qt.conf "$CONFIG/environment.d/unsiria-qt.conf"
    systemctl --user set-environment QT_QPA_PLATFORMTHEME=qt6ct 2>/dev/null || true
    # The CachyOS package installer draws its own content, with its own themes and its own
    # transparency setting: it gets an Unsiria theme, and that setting at the opacity of Files.
    # Its settings file needs every key (mode too): with one missing, the app writes its defaults
    # back on first start and turns transparency off.
    if command -v cachyos-pi >/dev/null; then
        put qt/CachyOS/cachyos-pi/unsiria/theme.json "$CONFIG/CachyOS/cachyos-pi/unsiria/theme.json"
        conf=$CONFIG/CachyOS/cachyos-pi.conf
        if [ ! -f "$conf" ]; then
            put qt/CachyOS/cachyos-pi.conf "$conf"
        elif [ "$(appearance "$conf")" != "$(cat qt/CachyOS/cachyos-pi.conf)" ]; then
            merged=$(mktemp)
            others=$(other_settings "$conf")
            cp qt/CachyOS/cachyos-pi.conf "$merged"
            [ -z "$others" ] || printf '\n%s\n' "$others" >> "$merged"
            put "$merged" "$conf"
            rm "$merged"
        fi
    fi
else
    # Without qt6ct, Qt reads the colors of older GTK apps and paints translucent ones in black.
    cp gtk/gtk-3.0/gtk.css.opaque "$CONFIG/gtk-3.0/gtk.css"
    rm "$CONFIG/gtk-3.0/gtk.css.glass"
    echo "    Kvantum or qt6ct missing: older apps and Qt apps stay opaque."
fi

echo "3/6 Round icons (Tela Circle)"
mkdir -p "$DATA/icons"
rm -rf "${DATA:?}/icons/$ICONS"
cp -R "icons/$ICONS" "$DATA/icons/$ICONS"
gtk-update-icon-cache -q "$DATA/icons/$ICONS" 2>/dev/null || true
gsettings set $INTERFACE icon-theme "$ICONS"

echo "4/6 Terminal: Ghostty, fastfetch and prompt"
if command -v ghostty >/dev/null; then
    put terminal/ghostty/config.ghostty "$CONFIG/ghostty/config.ghostty"
    put_window terminal/ghostty/unsiria-window.glass terminal/ghostty/unsiria-window.opaque \
        "$CONFIG/ghostty/unsiria-window"
else
    echo "    Ghostty missing: its config is skipped, your current terminal stays in place."
fi
put terminal/fastfetch/config.jsonc "$CONFIG/fastfetch/config.jsonc"
put terminal/fish/functions/fastfetch.fish "$CONFIG/fish/functions/fastfetch.fish"
put terminal/fish/conf.d/unsiria-starship.fish "$CONFIG/fish/conf.d/unsiria-starship.fish"
put terminal/starship.toml "$CONFIG/starship.toml"

echo "5/6 Wallpaper, login and lock screens"
# The wallpaper of the screenshots is offered, not imposed: to update, Enter keeps yours. It is
# set before the login image is made below, which blurs whatever wallpaper you use.
wallpaper=$DATA/backgrounds/unsiria-moonlit-wolves.jpg
usual=y
[ -z "$updating" ] || usual=n
if [ "$(gsettings get org.gnome.desktop.background picture-uri 2>/dev/null || true)" = "'file://$wallpaper'" ]; then
    mkdir -p "$DATA/backgrounds"
    cp wallpaper/unsiria-moonlit-wolves.jpg "$wallpaper"
elif [ -z "$keep" ] && ask "Use the Unsiria wallpaper, two wolves under the moon?" "$usual"; then
    mkdir -p "$DATA/backgrounds"
    cp wallpaper/unsiria-moonlit-wolves.jpg "$wallpaper"
    gsettings set org.gnome.desktop.background picture-uri "file://$wallpaper"
    gsettings set org.gnome.desktop.background picture-uri-dark "file://$wallpaper"
    gsettings set org.gnome.desktop.background picture-options zoom
    gsettings set org.gnome.desktop.screensaver picture-uri "file://$wallpaper"
fi
# The login screen theme belongs to the whole system: a small script patches it and a pacman
# hook redoes it after each GNOME update. The extension provides the image. The same script
# installs the island of the login screen, a small extension of its own, which your session
# switches on for its lock screen.
if command -v pacman >/dev/null && command -v gjs >/dev/null && command -v glib-compile-resources >/dev/null &&
    [ -f /usr/share/gnome-shell/gnome-shell-theme.gresource ]; then
    # The login screen in the mode of the desktop (refresh rate, HDR): otherwise the monitor goes
    # black to change it, at logout and at login. Goes with the choice to keep the screen on.
    # The kernel's text console, on screen for a moment in between, gets it too.
    screen_settings= console_mode=
    if [ -e "$CONFIG/systemd/user/$keep_screen" ] && [ -f "$CONFIG/monitors.xml" ]; then
        screen_settings=$CONFIG/monitors.xml
        # `keep`: GNOME did not answer (install over SSH…).
        console_mode=$(gjs -m login/console-mode.js 2>/dev/null) || console_mode=keep
    fi
    sudo bash login/login.sh "$(id -un)" ${screen_settings:+"$screen_settings"} ${console_mode:+"$console_mode"} ||
        problems+=("login screen not set up: its background, colors and island are missing or incomplete")
    enable_extension unsiria-islands-login@unsiria
    # Your Quick Settings buttons there too, from the first logout: then the extension does it.
    buttons=$(dconf read "$settings/quick-settings-buttons" 2>/dev/null || true)
    login_buttons=${LOGIN_IMAGES:-/var/lib/unsiria-login}/buttons   # LOGIN_IMAGES: for the tests
    if [ -n "$buttons" ] && [ -w "${login_buttons%/*}" ]; then
        echo "$buttons" > "$login_buttons"
        chmod 644 "$login_buttons"
    fi
    # The extension only writes the image at the next login: it is made here once, so that
    # the login screen is blurred from the very first logout.
    gjs -m login/login-image.js "$DATA/gnome-shell/extensions/$UUID/lib" /var/lib/unsiria-login || true
else
    problems+=("login screen not set up: it needs Arch or CachyOS (pacman), gjs and glib-compile-resources")
fi

echo "6/6 GNOME settings"
# What each setting was before is noted once, for uninstall.sh. To update, Enter leaves them alone.
if [ -z "$keep" ]; then
    echo "The pack also has GNOME settings of its own:"
    echo "  - mouse without acceleration and a bit faster, Num Lock on, no hot corner"
    echo "  - Super+F opens a new window of your files, Shift+Super+S takes a screenshot (instead of Print Screen)"
    echo "  - the power button asks what to do, Night Light on fixed hours, Files as a list"
    usual=y
    [ -z "$updating" ] || usual=n
    if ask "Use them?" "$usual"; then
        before=$DATA/unsiria-islands/gnome-settings.before
        mkdir -p "$(dirname "$before")"
        while IFS='=' read -r key value; do
            case "$key" in /*) ;; *) continue ;; esac
            grep -qs "^$key=" "$before" ||
                printf '%s=%s\n' "$key" "$(dconf read "$key" 2>/dev/null || true)" >> "$before"
            dconf write "$key" "$value" || problems+=("GNOME setting not changed: $key")
        done < gnome/settings.txt
        # Super+F: GNOME's own shortcut for files opens a tab when a window is already there. This one
        # joins the list of your own shortcuts.
        shortcuts=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings
        list=$(dconf read "$shortcuts" 2>/dev/null || true)
        case "$list" in
            *"'$shortcuts/unsiria-files/'"*) ;;
            *"'"*) list="${list%]}, '$shortcuts/unsiria-files/']" ;;
            *) list="['$shortcuts/unsiria-files/']" ;;
        esac
        dconf write "$shortcuts" "$list" || problems+=("GNOME setting not changed: $shortcuts")
    fi
else
    echo "    Left as they are."
fi

if [ ${#edited[@]} -gt 0 ]; then
    echo
    echo "You had changed some files of the pack. They are up to date again, and yours are kept here:"
    printf '  - %s\n' "${edited[@]}"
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
