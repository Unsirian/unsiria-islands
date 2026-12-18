#!/usr/bin/env bash
# Blurred wallpaper on the login screen. Run as root:
#   login.sh <user>     installs the script that patches the GNOME Shell theme, the pacman hook
#                       that reruns it after each update, and the folder where <user>'s
#                       extension drops the image;
#   login.sh --remove   restores the original theme and removes everything.
# PREFIX (normally empty) is for the tests.
set -eu
umask 022   # sudo keeps the account's umask: the theme must stay readable by everyone
PREFIX=${PREFIX:-}
LIB=$PREFIX/usr/local/lib/unsiria
IMAGES=$PREFIX/var/lib/unsiria-login
HOOK=$PREFIX/etc/pacman.d/hooks/unsiria-login.hook
THEME=$PREFIX/usr/share/gnome-shell/gnome-shell-theme.gresource

# Installed by the 1.0 pack, under its French names: its own script first puts everything back.
if [ -f "$LIB/connexion.sh" ]; then
    bash "$LIB/connexion.sh" --retire >/dev/null
fi

if [ "${1:-}" = --remove ]; then
    # Only if the theme is still ours: after a GNOME update, the copy would be the one from
    # the previous version.
    if [ -f "$LIB/gnome-shell-theme.gresource.orig" ] && grep -qF '/* unsiria-login */' "$THEME"; then
        cp "$LIB/gnome-shell-theme.gresource.orig" "$THEME.unsiria-tmp"
        mv "$THEME.unsiria-tmp" "$THEME"
    fi
    rm -rf "$LIB" "$IMAGES" "$HOOK"
    echo "Original login screen restored."
    exit 0
fi

OWNER=${1:?"usage: login.sh <user> | --remove"}
HERE=$(dirname "$(readlink -f "$0")")
install -d -m 755 "$IMAGES"
chown "$OWNER:" "$IMAGES"   # the last account that installs the pack provides the image
install -Dm 644 "$HERE/login-theme.js" "$LIB/login-theme.js"
install -Dm 755 "$HERE/login.sh" "$LIB/login.sh"
install -Dm 644 "$HERE/unsiria-login.hook" "$HOOK"
UNSIRIA_THEME="$THEME" UNSIRIA_LIB="$LIB" gjs -m "$LIB/login-theme.js"
