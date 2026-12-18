#!/usr/bin/env bash
# Installs the Unsiria look on a fresh GNOME: the extension, the app colors, the icons and
# the terminal, in the home folder. Three packages may be installed system-wide (adw-gtk3
# theme, Ghostty terminal if you want it, starship prompt), and the login screen gets the
# blurred wallpaper: your password is asked for that.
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

packages=()
has_adw_gtk3 || packages+=(adw-gtk-theme)
# Ghostty is offered, not imposed: without it, its config is skipped and Ptyxis stays the terminal.
if ! command -v ghostty >/dev/null && command -v pacman >/dev/null; then
    echo "The Ghostty terminal is not installed. Install it with its Unsiria config? [Y/n]"
    read -r answer || true
    case "${answer:-}" in [nN]*) ;; *) packages+=(ghostty) ;; esac
fi
command -v starship >/dev/null || packages+=(starship)
if [ ${#packages[@]} -gt 0 ] && command -v pacman >/dev/null; then
    echo "Packages to install: ${packages[*]} (your password is asked)"
    sudo pacman -S --needed --noconfirm "${packages[@]}" || true
fi

# Apps shipped with GNOME that are not needed here: Ptyxis (replaced by Ghostty), parental
# controls, battery statistics, scanning, webcam, cameras, NFS shares.
# Only the ones no other package needs are removed.
unused=()
if command -v pacman >/dev/null; then
    for app in ptyxis malcontent gnome-power-manager simple-scan snapshot gvfs-gphoto2 gvfs-nfs; do
        # Without Ghostty, Ptyxis stays: a terminal is needed after all.
        [ "$app" = ptyxis ] && ! command -v ghostty >/dev/null && continue
        LC_ALL=C pacman -Qi "$app" 2>/dev/null | grep -q '^Required By *: None' && unused+=("$app")
    done
fi
if [ ${#unused[@]} -gt 0 ]; then
    echo "Unneeded apps removed: ${unused[*]}"
    sudo pacman -Rns --noconfirm "${unused[@]}" || true
fi

echo "1/5 Unsiria Islands extension"
gnome-extensions install --force "$UUID.shell-extension.zip"
# Until you log out and back in, GNOME does not know the extension yet: it is then added
# straight to the list of enabled extensions.
if ! gnome-extensions enable "$UUID" 2>/dev/null; then
    enabled=$(gsettings get org.gnome.shell enabled-extensions)
    case "$enabled" in
        *"'$UUID'"*) ;;
        *"[]") gsettings set org.gnome.shell enabled-extensions "['$UUID']" ;;
        *) gsettings set org.gnome.shell enabled-extensions "${enabled%]}, '$UUID']" ;;
    esac
fi
# With a single account, GNOME hides "Log Out" in the power menu.
gsettings set org.gnome.shell always-show-log-out true

echo "2/5 App colors (Catppuccin Macchiato)"
for version in gtk-4.0 gtk-3.0; do
    put "gtk/$version/gtk.css" "$CONFIG/$version/gtk.css"
done
cp gtk/gtk-4.0/gtk.css.opaque "$CONFIG/gtk-4.0/gtk.css.opaque"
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

echo "5/5 Login screen: your wallpaper, blurred"
# The login screen theme belongs to the whole system: a small script patches it and a pacman
# hook redoes it after each GNOME update. The extension provides the image.
if command -v pacman >/dev/null && command -v gjs >/dev/null && command -v glib-compile-resources >/dev/null &&
    [ -f /usr/share/gnome-shell/gnome-shell-theme.gresource ]; then
    sudo bash login/login.sh "$(id -un)" || true
    # The extension only writes the image at the next login: it is made here once, so that
    # the login screen is blurred from the very first logout.
    gjs -m login/login-image.js "$DATA/gnome-shell/extensions/$UUID/lib" /var/lib/unsiria-login || true
else
    echo "    Step skipped: it needs Arch or CachyOS (pacman), gjs and glib-compile-resources."
fi

echo "Done. Log out and back in to see everything."
