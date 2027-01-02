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
RECORD=$DATA/unsiria-islands/installed.sha256   # what install.sh put in place
OLD_PACKS=old-packs.sha256                      # what the packs up to 1.4 did
LOGIN=${LOGIN_SCRIPT:-/usr/local/lib/unsiria/login.sh}   # LOGIN_SCRIPT: for the tests

echo "Remove Unsiria Islands and everything its pack installed? [y/N]"
read -r answer || true
case "${answer:-}" in [yY]*) ;; *) echo "Nothing was changed."; exit 0 ;; esac

problems=()

# Is the content of this file in one of these lists of checksums?
listed() { # file list…
    local sum
    sum=$(sha256sum < "$1")
    shift
    grep -qsF "${sum%% *}" "$@"
}

# Takes away the file `target`, put there from one of the `source` files (by this pack or an
# older one), then gives back the one that was there before the install.
take_back() { # target source…
    local target=$1 source ours=
    shift
    if [ -e "$target" ]; then
        for source in "$@"; do
            ! cmp -s "$target" "$source" || ours=yes
        done
        if [ -n "$ours" ] || listed "$target" "$RECORD" "$OLD_PACKS"; then
            rm "$target"
        else
            mv --backup=numbered "$target" "$target.unsiria-old"
            echo "    Changed since the install, kept as $target.unsiria-old"
        fi
    fi
    # Up to 1.4, an update kept the file of the previous pack as if it were yours.
    if [ -f "$target.before-unsiria" ] && listed "$target.before-unsiria" "$OLD_PACKS"; then
        rm "$target.before-unsiria"
    elif [ -e "$target.before-unsiria" ]; then
        mv "$target.before-unsiria" "$target"
    fi
}

# The window of an app (install.sh, put_window): either version may be in place.
take_window_back() { # glass opaque target
    take_back "$3" "$1" "$2"
    take_back "$3.glass" "$1"
    take_back "$3.opaque" "$2"
}

# The CachyOS package installer keeps all its settings in one file: only [appearance] is ours.
appearance() { awk '/^\[/ { on = $0 == "[appearance]" } on && NF' "$1"; }
other_settings() { awk '/^\[/ { on = $0 != "[appearance]" } on' "$1"; }

# Back to GNOME's default, only if the setting still has the value of the pack.
reset_setting() { # schema key value
    if [ "$(gsettings get "$1" "$2" 2>/dev/null || true)" = "$3" ]; then
        gsettings reset "$1" "$2"
    fi
}

echo "1/6 Extension"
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

echo "2/6 App colors"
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
# The other settings of the package installer stay, with the appearance it had before.
conf=$CONFIG/CachyOS/cachyos-pi.conf others=
if [ -f "$conf" ] && [ "$(appearance "$conf")" = "$(cat qt/CachyOS/cachyos-pi.conf)" ]; then
    others=$(other_settings "$conf")
    cp qt/CachyOS/cachyos-pi.conf "$conf"
fi
take_back "$conf" qt/CachyOS/cachyos-pi.conf
if [ -n "$others" ]; then
    look=
    [ ! -f "$conf" ] || look=$(appearance "$conf")
    { [ -z "$look" ] || printf '%s\n\n' "$look"; printf '%s\n' "$others"; } > "$conf"
fi
# The folders of these two themes, once empty.
rmdir "$CONFIG/Kvantum/$theme" "$CONFIG/CachyOS/cachyos-pi/unsiria" 2>/dev/null || true

echo "3/6 Icons"
reset_setting $INTERFACE icon-theme "'Unsiria-Round'"
rm -rf "${DATA:?}/icons/Unsiria-Round" "${CACHE:?}/unsiria-islands"

echo "4/6 Terminal"
take_back "$CONFIG/ghostty/config.ghostty" terminal/ghostty/config.ghostty
take_window_back terminal/ghostty/unsiria-window.glass terminal/ghostty/unsiria-window.opaque \
    "$CONFIG/ghostty/unsiria-window"
take_back "$CONFIG/fastfetch/config.jsonc" terminal/fastfetch/config.jsonc
take_back "$CONFIG/fish/functions/fastfetch.fish" terminal/fish/functions/fastfetch.fish
take_back "$CONFIG/fish/conf.d/unsiria-starship.fish" terminal/fish/conf.d/unsiria-starship.fish
take_back "$CONFIG/starship.toml" terminal/starship.toml

echo "5/6 Wallpaper, login and lock screens"
wallpaper=$DATA/backgrounds/unsiria-moonlit-wolves.jpg
for key in picture-uri picture-uri-dark; do
    reset_setting org.gnome.desktop.background $key "'file://$wallpaper'"
done
reset_setting org.gnome.desktop.screensaver picture-uri "'file://$wallpaper'"
rm -f "$wallpaper" "$RECORD"
gnome-extensions disable "$LOGIN_UUID" 2>/dev/null || true
if [ -f "$LOGIN" ]; then
    echo "The login screen belongs to the whole system: your password is asked."
    # Also takes away the screen settings given to the login screen (/etc/xdg/monitors.xml) and the
    # video= option given to the kernel.
    sudo bash "$LOGIN" --remove ||
        problems+=("login screen still in Unsiria colors: run sudo bash $LOGIN --remove")
fi

echo "6/6 GNOME settings"
# Only if you took those of the pack: each one goes back to what it was, unless you changed it since.
before=$DATA/unsiria-islands/gnome-settings.before
if [ -f "$before" ]; then
    while IFS='=' read -r key old; do
        ours=$(grep "^$key=" gnome/settings.txt || true)
        # Up to 1.8.5, Super+F was GNOME's own shortcut for files.
        case "$key=$(dconf read "$key" 2>/dev/null || true)" in
            "$ours" | */media-keys/home="['<Super>f']") ;;
            *) continue ;;
        esac
        if [ -n "$old" ]; then dconf write "$key" "$old"; else dconf reset "$key"; fi ||
            problems+=("GNOME setting not given back: $key")
    done < "$before"
    rm "$before"
    # Super+F leaves the list of your own shortcuts, unless you made it yours.
    shortcuts=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings
    if [ -z "$(dconf read "$shortcuts/unsiria-files/command" 2>/dev/null || true)" ]; then
        list=$(dconf read "$shortcuts" 2>/dev/null || true)
        entry="'$shortcuts/unsiria-files/'"
        rest=${list//", $entry"/}
        rest=${rest//"$entry, "/}
        if [ "$list" = "[$entry]" ]; then
            dconf reset "$shortcuts" || problems+=("GNOME setting not given back: $shortcuts")
        elif [ "$rest" != "$list" ]; then
            dconf write "$shortcuts" "$rest" || problems+=("GNOME setting not given back: $shortcuts")
        fi
    fi
fi
rmdir "$DATA/unsiria-islands" 2>/dev/null || true

echo
if [ ${#problems[@]} -gt 0 ]; then
    echo "Removed, except for this:"
    printf '  - %s\n' "${problems[@]}"
else
    echo "Unsiria Islands is removed."
fi
echo "Packages stay installed, in case you use them: adw-gtk-theme, kvantum, qt6ct, ghostty, starship,"
echo "ttf-martian-mono-nerd, noto-fonts-emoji, evolution-data-server."
echo "Log out and back in to finish."
