#!/usr/bin/env bash
# Removes what install.sh put in place, and gives back the files that were there before. Run it
# from the extracted pack. A file you changed since the install is not lost: it is kept next to
# its place as ….unsiria-old. Installed packages and your other files are left alone.
set -euo pipefail
cd "$(dirname "$0")"

if [ "$(id -u)" -eq 0 ]; then
    echo "Run this script without sudo: bash uninstall.sh (your password is asked when needed)." >&2
    exit 1
fi

UUID=unsiria-islands@unsiria
LOGIN_UUID=unsiria-islands-login@unsiria
CONFIG=${XDG_CONFIG_HOME:-$HOME/.config}
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
CACHE=${XDG_CACHE_HOME:-$HOME/.cache}
INTERFACE=org.gnome.desktop.interface
LOGIN=${LOGIN_SCRIPT:-/usr/local/lib/unsiria/login.sh}   # LOGIN_SCRIPT: for the tests

echo "Remove Unsiria Islands and everything its pack installed? [y/N]"
read -r answer || true
case "${answer:-}" in [yY]*) ;; *) echo "Nothing was changed."; exit 0 ;; esac

problems=()

# Takes away the file `target`, put there from one of the `source` files, then gives back the
# one that was there before the install.
take_back() { # target source…
    local target=$1 source ours=
    shift
    if [ -e "$target" ]; then
        for source in "$@"; do
            ! cmp -s "$target" "$source" || ours=yes
        done
        if [ -n "$ours" ]; then
            rm "$target"
        else
            mv "$target" "$target.unsiria-old"
            echo "    Changed since the install, kept as $target.unsiria-old"
        fi
    fi
    if [ -e "$target.before-unsiria" ]; then
        mv "$target.before-unsiria" "$target"
    fi
}

# The window of an app (install.sh, put_window): either version may be in place.
take_window_back() { # glass opaque target
    take_back "$3" "$1" "$2"
    rm -f "$3.glass" "$3.opaque"
}

# Back to GNOME's default, only if the setting still has the value of the pack.
reset_setting() { # schema key value
    if [ "$(gsettings get "$1" "$2" 2>/dev/null || true)" = "$3" ]; then
        gsettings reset "$1" "$2"
    fi
}

echo "1/5 Extension"
# Switched off by GNOME itself, which gives its own look and window buttons back.
gnome-extensions uninstall "$UUID" 2>/dev/null || true
if [ -d "$DATA/gnome-shell/extensions/$UUID" ]; then
    problems+=("extension still there: remove it with gnome-extensions uninstall $UUID")
fi
for key in variable-refresh-rate quick-settings-buttons; do
    dconf reset "/org/gnome/shell/extensions/unsiria-islands/$key" || true
done
reset_setting org.gnome.shell always-show-log-out true
for file in unsiria-logout.conf unsiria-glass.conf; do
    take_back "$CONFIG/systemd/user/org.gnome.Shell@.service.d/$file" "session/org.gnome.Shell@.service.d/$file"
done
systemctl --user disable --now unsiria-keep-screen.service 2>/dev/null || true
take_back "$CONFIG/systemd/user/unsiria-keep-screen.service" session/unsiria-keep-screen.service
systemctl --user daemon-reload 2>/dev/null || true

echo "2/5 App colors"
for version in gtk-4.0 gtk-3.0; do
    take_window_back "gtk/$version/gtk.css" "gtk/$version/gtk.css.opaque" "$CONFIG/$version/gtk.css"
done
take_back "$DATA/gtksourceview-5/styles/unsiria-macchiato.xml" gtk/gtksourceview-5/styles/unsiria-macchiato.xml
reset_setting org.gnome.TextEditor style-scheme "'unsiria-macchiato'"
reset_setting $INTERFACE color-scheme "'prefer-dark'"
reset_setting $INTERFACE gtk-theme "'adw-gtk3-dark'"
# Flatpak's own command can only add a refusal or forget all your permissions: ours alone are
# taken out of its file.
overrides=$DATA/flatpak/overrides/global
if [ -f "$overrides" ]; then
    sed -i -E '/^filesystems=/{s#xdg-config/gtk-[34]\.0:ro(;|$)##g; /^filesystems=$/d}' "$overrides"
    # Nothing left but the title of the section.
    if ! grep -qvE '^(\[Context\])?$' "$overrides"; then rm "$overrides"; fi
fi
theme=catppuccin-macchiato-blue
if [ -e "$CONFIG/environment.d/unsiria-qt.conf" ]; then
    systemctl --user unset-environment QT_QPA_PLATFORMTHEME 2>/dev/null || true
fi
take_back "$CONFIG/environment.d/unsiria-qt.conf" qt/environment.d/unsiria-qt.conf
take_back "$CONFIG/qt6ct/qt6ct.conf" qt/qt6ct/qt6ct.conf
take_back "$CONFIG/Kvantum/kvantum.kvconfig" qt/Kvantum/kvantum.kvconfig
take_back "$CONFIG/Kvantum/$theme/$theme.svg" "qt/Kvantum/$theme/$theme.svg"
take_window_back "qt/Kvantum/$theme/$theme.kvconfig" "qt/Kvantum/$theme/$theme.kvconfig.opaque" \
    "$CONFIG/Kvantum/$theme/$theme.kvconfig"
take_back "$CONFIG/CachyOS/cachyos-pi/unsiria/theme.json" qt/CachyOS/cachyos-pi/unsiria/theme.json
take_back "$CONFIG/CachyOS/cachyos-pi.conf" qt/CachyOS/cachyos-pi.conf
# The folders of these two themes, once empty.
rmdir "$CONFIG/Kvantum/$theme" "$CONFIG/CachyOS/cachyos-pi/unsiria" 2>/dev/null || true

echo "3/5 Icons"
reset_setting $INTERFACE icon-theme "'Unsiria-Round'"
rm -rf "${DATA:?}/icons/Unsiria-Round" "${CACHE:?}/unsiria-islands"

echo "4/5 Terminal"
take_back "$CONFIG/ghostty/config.ghostty" terminal/ghostty/config.ghostty
take_window_back terminal/ghostty/unsiria-window.glass terminal/ghostty/unsiria-window.opaque \
    "$CONFIG/ghostty/unsiria-window"
take_back "$CONFIG/fastfetch/config.jsonc" terminal/fastfetch/config.jsonc
take_back "$CONFIG/fish/functions/fastfetch.fish" terminal/fish/functions/fastfetch.fish
take_back "$CONFIG/fish/conf.d/unsiria-starship.fish" terminal/fish/conf.d/unsiria-starship.fish
take_back "$CONFIG/starship.toml" terminal/starship.toml

echo "5/5 Wallpaper, login and lock screens"
wallpaper=$DATA/backgrounds/unsiria-moonlit-wolves.jpg
for key in picture-uri picture-uri-dark; do
    reset_setting org.gnome.desktop.background $key "'file://$wallpaper'"
done
reset_setting org.gnome.desktop.screensaver picture-uri "'file://$wallpaper'"
rm -f "$wallpaper"
gnome-extensions disable "$LOGIN_UUID" 2>/dev/null || true
if [ -f "$LOGIN" ]; then
    echo "The login screen belongs to the whole system: your password is asked."
    sudo bash "$LOGIN" --remove ||
        problems+=("login screen still in Unsiria colors: run sudo bash $LOGIN --remove")
fi

echo
if [ ${#problems[@]} -gt 0 ]; then
    echo "Removed, except for this:"
    printf '  - %s\n' "${problems[@]}"
else
    echo "Unsiria Islands is removed."
fi
echo "Packages stay installed, in case you use them: adw-gtk-theme, kvantum, qt6ct, ghostty, starship."
echo "Log out and back in to finish."
