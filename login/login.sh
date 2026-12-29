#!/usr/bin/env bash
# Blurred wallpaper and island on the login screen. Run as root:
#   login.sh <user> [monitors.xml [kernel options]]
#                       installs the script that patches the GNOME Shell theme, the pacman hook
#                       that reruns it after each update, the folder where <user>'s extension
#                       drops the image, and the island (an extension for the login screen,
#                       with the desktop's icons). With <user>'s screen settings, the login
#                       screen gets the same mode (resolution, refresh rate, HDR): the monitor
#                       does not go black to change it. Without, it goes back to its own. The
#                       options (console-mode.js) do the same for the kernel's text console,
#                       on screen for a moment in between (`keep`: those of the last time);
#   login.sh --remove   restores the original theme and removes everything.
# PREFIX (normally empty) is for the tests.
set -eu
umask 022   # sudo keeps the account's umask: the theme must stay readable by everyone
PREFIX=${PREFIX:-}
LIB=$PREFIX/usr/local/lib/unsiria
IMAGES=$PREFIX/var/lib/unsiria-login
HOOK=$PREFIX/etc/pacman.d/hooks/unsiria-login.hook
THEME=$PREFIX/usr/share/gnome-shell/gnome-shell-theme.gresource
ISLAND=$PREFIX/usr/share/gnome-shell/extensions/unsiria-islands-login@unsiria
ICONS=$PREFIX/usr/share/icons/Unsiria-Login
# Settings of the login screen: GDM's own list of sources, ours once "system-db:gdm" is in it.
GDM_PROFILE=$PREFIX/usr/share/dconf/profile/gdm
DCONF=$PREFIX/etc/dconf
# Screen settings for whoever has none of their own, the login screen first of all. The copy in
# $LIB tells ours from a file of the administrator, which is left alone.
MONITORS=$PREFIX/etc/xdg/monitors.xml
OUR_MONITORS=$LIB/monitors.xml
# The options CachyOS's systemd-boot manager gives the kernel, ours in a file of their own.
BOOT_OPTIONS=$PREFIX/etc/sdboot-manage.conf.d
OUR_OPTIONS=$BOOT_OPTIONS/90-unsiria-console-mode.conf

remove_monitors() {
    if [ -f "$OUR_MONITORS" ] && cmp -s "$OUR_MONITORS" "$MONITORS"; then rm -f "$MONITORS"; fi
    rm -f "$OUR_MONITORS"
}

remove_console_mode() {
    [ -f "$OUR_OPTIONS" ] || return 0
    rm -f "$OUR_OPTIONS"
    sdboot-manage gen || echo "Boot entries not updated: run sudo sdboot-manage gen."
}

# The kernel's console in the mode of the desktop: `options`, for the next start.
set_console_mode() { # options
    local line="LINUX_OPTIONS+=\" $1\""
    # The file is read as a script, by root: nothing but what console-mode.js writes.
    if ! [[ "$1" =~ ^video=[A-Za-z0-9-]+:[0-9]+x[0-9]+@[0-9]+(\ video=[A-Za-z0-9-]+:[0-9]+x[0-9]+@[0-9]+)*$ ]]; then
        echo "Kernel options not understood, left out: $1"
    elif [ ! -d "$BOOT_OPTIONS" ] || ! command -v sdboot-manage >/dev/null; then
        echo "For the monitor to stay on at logout, add this to the kernel options of your boot loader: $1"
    elif grep -qsE '^[^#]*video=' "$PREFIX/etc/kernel/cmdline" "$PREFIX/etc/sdboot-manage.conf"; then
        echo "Kernel console left alone: you already chose its mode (video=)."
    elif ! grep -qsxF "$line" "$OUR_OPTIONS"; then
        echo "$line" > "$OUR_OPTIONS"
        if sdboot-manage gen; then
            echo "The monitor will stay on at logout once you have restarted the computer."
        else
            rm -f "$OUR_OPTIONS"
            echo "Boot entries not updated: the monitor may go black for a few seconds at logout."
        fi
    fi
}

if [ "${1:-}" = --remove ]; then
    # Only if the theme is still ours: after a GNOME update, the copy would be the one from
    # the previous version.
    if [ -f "$LIB/gnome-shell-theme.gresource.orig" ] && grep -qF '/* unsiria-login */' "$THEME"; then
        cp "$LIB/gnome-shell-theme.gresource.orig" "$THEME.unsiria-tmp"
        mv "$THEME.unsiria-tmp" "$THEME"
    fi
    remove_monitors
    remove_console_mode
    rm -rf "$LIB" "$IMAGES" "$HOOK" "$ISLAND" "$ICONS"
    rm -f "$DCONF/db/gdm.d/90-unsiria-login"
    if rmdir "$DCONF/db/gdm.d" 2>/dev/null; then   # nothing else in there
        rm -f "$DCONF/db/gdm"
        ! grep -qsxF '# unsiria-login' "$DCONF/profile/gdm" || rm -f "$DCONF/profile/gdm"
    elif [ -d "$DCONF/db/gdm.d" ]; then
        dconf compile "$DCONF/db/gdm" "$DCONF/db/gdm.d"
    fi
    echo "Original login screen restored."
    exit 0
fi

OWNER=${1:?"usage: login.sh <user> [monitors.xml [kernel options]] | --remove"}
SCREENS=${2:-}
CONSOLE=${3:-}
HERE=$(dirname "$(readlink -f "$0")")
install -d -m 755 "$IMAGES"
chown "$OWNER:" "$IMAGES"   # the last account that installs the pack provides the image
install -Dm 644 "$HERE/login-theme.js" "$LIB/login-theme.js"
install -Dm 755 "$HERE/login.sh" "$LIB/login.sh"
install -Dm 644 "$HERE/unsiria-login.hook" "$HOOK"
if [ -z "$SCREENS" ]; then
    remove_monitors
elif [ ! -e "$MONITORS" ] || cmp -s "$MONITORS" "$SCREENS" || cmp -s "$MONITORS" "$OUR_MONITORS"; then
    install -Dm 644 "$SCREENS" "$OUR_MONITORS"
    install -Dm 644 "$SCREENS" "$MONITORS"
else
    echo "Screen settings of the login screen left alone: $MONITORS is not from this pack."
fi
case "$CONSOLE" in
    keep) ;;
    "") remove_console_mode ;;
    *) set_console_mode "$CONSOLE" ;;
esac
UNSIRIA_THEME="$THEME" UNSIRIA_LIB="$LIB" gjs -m "$LIB/login-theme.js"

# The island: an extension for the whole system, switched on in the settings of the login
# screen alone (sessions do not read them).
if command -v dconf >/dev/null && { [ -e "$DCONF/profile/gdm" ] || [ -f "$GDM_PROFILE" ]; }; then
    rm -rf "$ISLAND"
    install -d "$(dirname "$ISLAND")" "$DCONF/profile" "$DCONF/db/gdm.d"
    cp -R "$HERE/$(basename "$ISLAND")" "$ISLAND"
    if [ ! -e "$DCONF/profile/gdm" ]; then
        { echo '# unsiria-login'; sed '/^user-db:user$/a system-db:gdm' "$GDM_PROFILE"; } > "$DCONF/profile/gdm"
    fi
    printf "[org/gnome/shell]\nenabled-extensions=['%s']\n" "$(basename "$ISLAND")" > "$DCONF/db/gdm.d/90-unsiria-login"
    # The island's icons (network, sound…) as on the desktop: the login screen cannot read the
    # icon theme of an account, so the pack's symbolic icons get a copy of their own.
    PACK_ICONS=$HERE/../icons/Unsiria-Round
    if [ -d "$PACK_ICONS/symbolic" ]; then
        rm -rf "$ICONS"
        install -d "$ICONS"
        cp -R "$PACK_ICONS/symbolic" "$PACK_ICONS/AUTHORS" "$ICONS/"
        find "$ICONS" -xtype l -delete   # links to the rest of the theme, which stays out
        sed 's/^Name=.*/Name=Unsiria-Login\nHidden=true/' "$PACK_ICONS/index.theme" > "$ICONS/index.theme"
    fi
    [ ! -d "$ICONS" ] ||
        printf "\n[org/gnome/desktop/interface]\nicon-theme='%s'\n" "$(basename "$ICONS")" >> "$DCONF/db/gdm.d/90-unsiria-login"
    dconf compile "$DCONF/db/gdm" "$DCONF/db/gdm.d"
    grep -qx 'system-db:gdm' "$DCONF/profile/gdm" ||
        echo "Add the line system-db:gdm to /etc/dconf/profile/gdm to switch the island of the login screen on."
else
    echo "Island of the login screen skipped: this GDM version keeps its settings elsewhere."
fi
