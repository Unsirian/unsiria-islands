#!/usr/bin/env bash
# Tests of install.sh, uninstall.sh and login.sh, with a fake pacman and a fake sudo that
# record what they are asked. Usage, from the repository root, on Linux: bash tests/scripts.test.sh
set -u
ROOT=$(pwd)
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
fails=0
# Basic commands, without ghostty: only the fake tools in $W/bin stand in for them.
mkdir -p "$W/base"
for c in bash grep cmp cp mv rm rmdir mkdir chmod sed cat dirname id gjs sh sha256sum awk mktemp glib-compile-resources; do ln -s "$(command -v $c)" "$W/base/$c"; done
check() { if eval "$2"; then echo "PASS $1"; else echo "FAIL $1"; fails=$((fails + 1)); fi; }

# Fake system. INSTALLED: packages present.
setup() {
    rm -rf "$W/bin" "$W/home" "$W/log"; mkdir -p "$W/bin" "$W/home"; touch "$W/log"
    for c in gsettings gnome-extensions gtk-update-icon-cache flatpak systemctl dconf; do
        printf '#!/bin/sh\necho "%s $*" >> "%s"\n[ "$1" = get ] && echo "@as []"\nexit 0\n' "$c" "$W/log" > "$W/bin/$c"
    done
    # Records what it is asked; runs the (fake) pacman but not the pack's system scripts.
    printf '#!/bin/sh\necho "sudo $*" >> "%s"\n[ "$1" = bash ] && exit 0\n"$@"\n' "$W/log" > "$W/bin/sudo"
    cat > "$W/bin/pacman" <<SH
#!/bin/bash
echo "pacman \$*" >> "$W/log"
case "\$1" in
    -Q) [[ " \$INSTALLED " == *" \$2 "* ]] ;;
    -S) for p in "\$@"; do case "\$p" in ghostty|qt6ct) c=\$p ;; kvantum) c=kvantummanager ;; *) continue ;; esac
            printf '#!/bin/sh\nexit 0\n' > "$W/bin/\$c" && chmod +x "$W/bin/\$c"; done; exit 0 ;;
esac
SH
    chmod +x "$W/bin"/*
}

# --- install.sh -------------------------------------------------------------------------
PACK=$W/pack
mkdir -p "$PACK/icons/Unsiria-Round/scalable/places"
cp -R "$ROOT/install.sh" "$ROOT/uninstall.sh" "$ROOT/old-packs.sha256" "$ROOT/gnome" "$ROOT/gtk" "$ROOT/qt" "$ROOT/terminal" "$ROOT/login" "$ROOT/session" "$ROOT/wallpaper" "$PACK/"
touch "$PACK/unsiria-islands@unsiria.shell-extension.zip" "$PACK/icons/Unsiria-Round/scalable/places/default-folder.svg"
ln -s default-folder.svg "$PACK/icons/Unsiria-Round/scalable/places/folder.svg"
# ANSWER: what is typed when the script asks a question (nothing = Enter).
install() { (cd "$PACK" && printf '%s\n' "${ANSWER:-}" | env -i HOME="$W/home" PATH="$W/bin:$W/base" INSTALLED="$INSTALLED" LOGIN_IMAGES="$W/login-images" bash install.sh > "$W/output" 2>&1); }

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
INSTALLED="ptyxis simple-scan malcontent snapshot gvfs-nfs gvfs-mtp" install
check "install.sh removes no app" '! grep -qE "pacman -R|Rns" "$W/log"'

setup   # Ghostty missing and declined
INSTALLED="ptyxis snapshot" ANSWER=n install
check "install.sh does not install a declined Ghostty, skips its config and runs to the end" \
    '! grep -q "pacman -S.*ghostty" "$W/log" && [ ! -e "$W/home/.config/ghostty/config.ghostty" ] &&
     grep -q "Ghostty missing" "$W/output" && grep -q "^Done" "$W/output"'

check "install.sh leaves out the font of a declined Ghostty" '! grep -q "pacman -S.*martian" "$W/log"'

setup
INSTALLED="ttf-martian-mono-nerd noto-fonts-emoji evolution-data-server" install
check "install.sh does not ask again for the fonts and the calendar service already there" \
    '! grep -qE "pacman -S.*(martian|emoji|evolution)" "$W/log"'

setup   # Ghostty missing, Enter: installed with its config, Ptyxis left in place
INSTALLED="ptyxis" install
check "install.sh offers Ghostty when it is missing and installs it with its config on Enter" \
    'grep -q "Ghostty terminal is not installed" "$W/output" && grep -q "pacman -S.*ghostty" "$W/log" &&
     cmp -s "$ROOT/terminal/ghostty/config.ghostty" "$W/home/.config/ghostty/config.ghostty" &&
     cmp -s "$ROOT/terminal/ghostty/unsiria-window.opaque" "$W/home/.config/ghostty/unsiria-window" &&
     ! grep -qE "pacman -R|Rns" "$W/log"'

# A screen with a variable refresh rate, as GNOME's display settings list it.
vrr_screen() {
    printf '#!/bin/sh\necho "(uint32 7, [((%s, %s, %s, %s), [(%s, 3440, 1440, 359.97, 1.0, [1.0], {})], {})], [], {})"\n' \
        "'DP-1'" "'CND'" "'MPG'" "'0x01'" "'3440x1440@359.977+vrr'" > "$W/bin/gdbus"
    chmod +x "$W/bin/gdbus"
}
for case in ":fullscreen:Enter" "2:never:2" "3:always:3"; do
    IFS=: read -r typed mode label <<< "$case"
    setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"; vrr_screen
    INSTALLED="gvfs-mtp" ANSWER="$typed" install
    check "install.sh offers the variable refresh rate and sets it to $mode on $label" \
        'grep -q "supports a variable refresh rate" "$W/output" &&
         grep -qx "dconf write /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate '"'"'$mode'"'"'" "$W/log" &&
         grep -q "^Done" "$W/output"'
done

# The choices of the last time, in a fake dconf: SETTING=value.
remembers() {
    local setting
    { echo '#!/bin/sh'; echo "echo \"dconf \$*\" >> \"$W/log\""; echo 'case "$*" in'
      for setting in "$@"; do echo "\"read /org/gnome/shell/extensions/unsiria-islands/${setting%%=*}\") echo \"${setting#*=}\" ;;"; done
      echo esac; } > "$W/bin/dconf"
    mkdir -p "$W/home/.local/share/gnome-shell/extensions/unsiria-islands@unsiria"
}
questions() { grep -cE "\[(Y/n|y/N|[123])\]$" "$W/output"; }
KEY=/org/gnome/shell/extensions/unsiria-islands/quick-settings-buttons
USUAL="'network', 'bluetooth', 'power-mode', 'airplane-mode', 'do-not-disturb', 'caffeine', 'keyboard-backlight', 'auto-rotate'"
KEEP=unsiria-keep-screen.service
setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
INSTALLED="gvfs-mtp" install
check "install.sh shows the usual buttons of Quick Settings, and keeps them on Enter" \
    'grep -qx "  - Bluetooth" "$W/output" && ! grep -q "  - Night Light" "$W/output" &&
     grep -qxF "dconf write $KEY @as [$USUAL]" "$W/log"'
check "install.sh asks no more than four questions when nothing is missing" '[ "$(questions)" -eq 4 ]'
check "install.sh and the extension agree on the usual buttons, and on every name" \
    'grep -qF "<default>[$USUAL]</default>" "$ROOT/unsiria-islands@unsiria/schemas/org.gnome.shell.extensions.unsiria-islands.gschema.xml" &&
     [ "$(sed -n "/^network|/,/^EOF/s/|.*//p" "$ROOT/install.sh")" = "$(sed -n "/BUTTONS = \[/,/\];/p" "$ROOT/unsiria-islands@unsiria/lib/buttonGrid.js" | grep -oE "'"'[a-z-]+'"'" | tr -d "'"'"'")" ]'
check "install.sh sets up the service that keeps the screen on at logout, on Enter" \
    'cmp -s "$ROOT/session/$KEEP" "$W/home/.config/systemd/user/$KEEP" && grep -qx "systemctl --user enable --now $KEEP" "$W/log"'

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
mkdir -p "$W/home/.config/systemd/user"; cp "$ROOT/session/$KEEP" "$W/home/.config/systemd/user/"
INSTALLED="gvfs-mtp" ANSWER="y
n
n
n
n
n
y
n
y
n
n
n
n" install
check "install.sh keeps only the buttons you say yes to" 'grep -qxF "dconf write $KEY @as ['"'"'caffeine'"'"', '"'"'screenshot'"'"']" "$W/log"'
check "install.sh removes the screen service when you say no to it" \
    '[ ! -e "$W/home/.config/systemd/user/$KEEP" ] && grep -qx "systemctl --user disable --now $KEEP" "$W/log" && ! grep -q "enable --now" "$W/log"'

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
remembers "quick-settings-buttons=@as []" "variable-refresh-rate='never'"; vrr_screen
INSTALLED="gvfs-mtp" install
check "install.sh asks a single question to update, and Enter keeps all your choices" \
    '[ "$(questions)" -eq 1 ] && ! grep -q "dconf write" "$W/log" &&
     ! grep -q "gsettings set org.gnome.desktop.background" "$W/log" && [ ! -e "$W/home/.config/systemd/user/$KEEP" ] &&
     grep -q "^Done" "$W/output"'
: > "$W/log"; INSTALLED="gvfs-mtp" ANSWER="n" install
check "install.sh then asks again on demand, with your last answers on Enter" \
    'grep -qx "Your choice? \[2\]" "$W/output" && grep -q "variable-refresh-rate .never.$" "$W/log" &&
     grep -qxF "dconf write $KEY @as []" "$W/log" && [ ! -e "$W/home/.config/systemd/user/$KEEP" ] &&
     ! grep -q "gsettings set org.gnome.desktop.background" "$W/log"'

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
INSTALLED="gvfs-mtp" install
check "install.sh asks nothing when Ghostty is already there, and installs its config" \
    '! grep -q "Ghostty terminal is not installed" "$W/output" && [ -f "$W/home/.config/ghostty/config.ghostty" ]'
check "install.sh keeps the Log Out button, which GNOME hides when there is a single account" \
    'grep -qx "gsettings set org.gnome.shell always-show-log-out true" "$W/log"'
check "install.sh switches the island on for the lock screen of your session" \
    'grep -qx "gnome-extensions enable unsiria-islands-login@unsiria" "$W/log"'
# With an X11 window open, GNOME Shell hangs at logout until systemd kills it, 5 s later.
check "install.sh has systemd stop GNOME Shell alone at logout, which then closes Xwayland itself" \
    'F="org.gnome.Shell@.service.d/unsiria-logout.conf" && cmp -s "$ROOT/session/$F" "$W/home/.config/systemd/user/$F" &&
     grep -qx "KillMode=mixed" "$ROOT/session/$F" && grep -qx "systemctl --user daemon-reload" "$W/log"'
check "install.sh asks nothing about the refresh rate when no screen has a variable one" \
    '! grep -q "variable refresh rate" "$W/output" && ! grep -q "variable-refresh-rate" "$W/log"'
check "install.sh offers the wallpaper and sets it on Enter, for the desktop and the lock screen" \
    'J=unsiria-moonlit-wolves.jpg && U="file://$W/home/.local/share/backgrounds/$J" &&
     grep -q "Use the Unsiria wallpaper" "$W/output" &&
     cmp -s "$ROOT/wallpaper/$J" "$W/home/.local/share/backgrounds/$J" &&
     grep -qx "gsettings set org.gnome.desktop.background picture-uri $U" "$W/log" &&
     grep -qx "gsettings set org.gnome.desktop.background picture-uri-dark $U" "$W/log" &&
     grep -qx "gsettings set org.gnome.desktop.screensaver picture-uri $U" "$W/log"'
check "install.sh installs the Macchiato color scheme of Text Editor and selects it" \
    'cmp -s "$ROOT/gtk/gtksourceview-5/styles/unsiria-macchiato.xml" "$W/home/.local/share/gtksourceview-5/styles/unsiria-macchiato.xml" &&
     grep -qx "gsettings set org.gnome.TextEditor style-scheme unsiria-macchiato" "$W/log"'

check "install.sh puts both GTK themes, opaque until the extension runs, with their two versions" \
    '(for v in gtk-4.0 gtk-3.0; do F="$W/home/.config/$v/gtk.css"; cmp -s "$ROOT/gtk/$v/gtk.css.opaque" "$F" &&
     cmp -s "$ROOT/gtk/$v/gtk.css" "$F.glass" && cmp -s "$ROOT/gtk/$v/gtk.css.opaque" "$F.opaque" || exit 1; done)'
check "the island, the dock, their menus, the notifications and the popups have the glass of app windows" \
    '[ "$(grep -c "background-color: rgba(30, 32, 48, 0.4);" "$ROOT/unsiria-islands@unsiria/stylesheet.css")" -eq 5 ] &&
     ! grep -q "rgba(36, 39, 58, 0.8)" "$ROOT/unsiria-islands@unsiria/stylesheet.css"'
check "the GTK 4 theme gives windows the look of the Files content, under the older color names too" \
    'grep -qx "  --window-bg-color: rgb(30 32 48 / 40%);" "$ROOT/gtk/gtk-4.0/gtk.css" &&
     grep -qx "@define-color window_bg_color rgba(30, 32, 48, 0.4);" "$ROOT/gtk/gtk-4.0/gtk.css" &&
     grep -qx "@define-color accent_bg_color #8aadf4;" "$ROOT/gtk/gtk-4.0/gtk.css"'
check "the GTK 3 theme has the look of the Files content: mantle at 40 %, in a single layer" \
    'grep -qx "@define-color window_bg_color rgba(30, 32, 48, 0.4);" "$ROOT/gtk/gtk-3.0/gtk.css" &&
     grep -qx "@define-color view_bg_color transparent;" "$ROOT/gtk/gtk-3.0/gtk.css" &&
     grep -qx "@define-color window_bg_color #24273a;" "$ROOT/gtk/gtk-3.0/gtk.css.opaque"'

check "install.sh installs Kvantum and qt6ct for Qt apps" \
    'grep -q "pacman -S.*kvantum" "$W/log" && grep -q "pacman -S.*qt6ct" "$W/log"'
check "install.sh installs the font of Ghostty, color emoji and the calendar service" \
    'grep -q "pacman -S.*ttf-martian-mono-nerd.*noto-fonts-emoji.*evolution-data-server" "$W/log"'
check "install.sh gives Qt apps the Catppuccin Kvantum theme through qt6ct" \
    'K="$W/home/.config/Kvantum" && T=catppuccin-macchiato-blue &&
     cmp -s "$ROOT/qt/Kvantum/kvantum.kvconfig" "$K/kvantum.kvconfig" &&
     cmp -s "$ROOT/qt/Kvantum/$T/$T.kvconfig.opaque" "$K/$T/$T.kvconfig" &&
     cmp -s "$ROOT/qt/Kvantum/$T/$T.kvconfig" "$K/$T/$T.kvconfig.glass" && cmp -s "$ROOT/qt/Kvantum/$T/$T.svg" "$K/$T/$T.svg" &&
     cmp -s "$ROOT/qt/qt6ct/qt6ct.conf" "$W/home/.config/qt6ct/qt6ct.conf" &&
     grep -qx "QT_QPA_PLATFORMTHEME=qt6ct" "$W/home/.config/environment.d/unsiria-qt.conf"'
check "install.sh leaves the settings of the CachyOS package installer alone when it is not installed" \
    '[ ! -e "$W/home/.config/CachyOS" ]'
# A session that outlives a quick logout never reads environment.d again: it is told directly.
check "install.sh also hands the Qt setting to the running session, for the next login" \
    'grep -qx "systemctl --user set-environment QT_QPA_PLATFORMTHEME=qt6ct" "$W/log"'
check "the Kvantum theme has the look of the Files content: mantle at 40 %, title bar included" \
    'T="$ROOT/qt/Kvantum/catppuccin-macchiato-blue/catppuccin-macchiato-blue" &&
     grep -qx "translucent_windows=true" "$T.kvconfig" && grep -qx "reduce_window_opacity=60" "$T.kvconfig" &&
     grep -qx "window.color=#1E203066" "$T.kvconfig" && grep -qx "base.color=#00000000" "$T.kvconfig" &&
     grep -q "<rect id=\"window-normal\" style=\"fill:#1E2030\"" "$T.svg" &&
     grep -qx "style=kvantum" "$ROOT/qt/qt6ct/qt6ct.conf" && grep -qx "custom_palette=false" "$ROOT/qt/qt6ct/qt6ct.conf"'

check "install.sh sets up the blurred login screen background (a single password prompt)" \
    'grep -qx "sudo bash login/login.sh $(id -un)" "$W/log"'

# The first login image needs a screen to measure: there is none here, the install goes on.
check "install.sh tries to make the first login image, and runs to the end when it cannot" \
    'grep -q "^Login screen: first image not made" "$W/output" && grep -q "^Done" "$W/output"'

# The login screen in the mode of the desktop, along with the service that keeps the screen on.
setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
mkdir -p "$W/home/.config"; echo '<monitors/>' > "$W/home/.config/monitors.xml"
INSTALLED="gvfs-mtp" install
check "install.sh gives your screen settings to the login screen" \
    'grep -q "^sudo bash login/login.sh $(id -un) $W/home/.config/monitors.xml" "$W/log"'
check "install.sh says so to login.sh when it cannot ask GNOME for the mode of the screens" \
    'grep -qx "sudo bash login/login.sh $(id -un) $W/home/.config/monitors.xml keep" "$W/log"'
remembers "quick-settings-buttons=@as []"
rm "$W/home/.config/systemd/user/$KEEP"; : > "$W/log"; INSTALLED="gvfs-mtp" install
check "install.sh does not when you said no to keeping the screen on" \
    'grep -qx "sudo bash login/login.sh $(id -un)" "$W/log"'

# The login screen gets the buttons chosen for the desktop, asked again or kept with Enter. This
# dconf remembers what it is given.
setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
mkdir -p "$W/login-images" "$W/dconf"
cat > "$W/bin/dconf" <<SH
#!/bin/bash
echo "dconf \$*" >> "$W/log"
file="$W/dconf/\${2//\\//_}"
case "\$1" in write) echo "\${3#@as }" > "\$file" ;; read) [ ! -e "\$file" ] || echo "\$(< "\$file")" ;; esac
SH
chmod +x "$W/bin/dconf"
INSTALLED="gvfs-mtp" ANSWER="y
y
n
y
n
n
n
n
n
n
n
n" install
check "install.sh hands the buttons you choose to the login screen, readable by it" \
    '[ "$(cat "$W/login-images/buttons")" = "['"'"'network'"'"', '"'"'power-mode'"'"']" ] && [ "$(stat -c %a "$W/login-images/buttons")" = 644 ]'
mkdir -p "$W/home/.local/share/gnome-shell/extensions/unsiria-islands@unsiria"; rm "$W/login-images/buttons"
INSTALLED="gvfs-mtp" install
check "install.sh hands them over again when you keep your choices" \
    'grep -q "Keep what you chose last time" "$W/output" && [ "$(cat "$W/login-images/buttons")" = "['"'"'network'"'"', '"'"'power-mode'"'"']" ]'
rm -rf "$W/login-images" "$W/dconf"

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
INSTALLED="gvfs-mtp" ANSWER="

n" install
check "install.sh leaves your wallpaper alone when its own is declined" \
    '[ ! -e "$W/home/.local/share/backgrounds" ] && ! grep -q "gsettings set org.gnome.desktop.background" "$W/log" && grep -q "^Done" "$W/output"'

setup   # CachyOS package installer there, with settings of its own
for c in ghostty cachyos-pi; do printf '#!/bin/sh\n' > "$W/bin/$c"; chmod +x "$W/bin/$c"; done
mkdir -p "$W/home/.config/CachyOS"; printf '[appearance]\ntheme=classic\n' > "$W/home/.config/CachyOS/cachyos-pi.conf"
INSTALLED="gvfs-mtp" install
# This app draws its own content, with its own themes and its own transparency setting.
check "install.sh gives the CachyOS package installer its Unsiria theme and switches its transparency on" \
    'C="$W/home/.config/CachyOS" && cmp -s "$ROOT/qt/CachyOS/cachyos-pi/unsiria/theme.json" "$C/cachyos-pi/unsiria/theme.json" &&
     cmp -s "$ROOT/qt/CachyOS/cachyos-pi.conf" "$C/cachyos-pi.conf" && grep -qx "theme=classic" "$C/cachyos-pi.conf.before-unsiria"'
check "the package installer theme has the look of the Files content: mantle at 40 %, Macchiato blue" \
    'C="$ROOT/qt/CachyOS" && grep -q "\"window\": \"#1e2030\"" "$C/cachyos-pi/unsiria/theme.json" &&
     grep -q "\"sidebar\": \"#1e2030\"" "$C/cachyos-pi/unsiria/theme.json" && grep -q "\"accent\": \"#8aadf4\"" "$C/cachyos-pi/unsiria/theme.json" &&
     grep -qx "theme=user/unsiria" "$C/cachyos-pi.conf" && grep -qx "translucent=true" "$C/cachyos-pi.conf" &&
     grep -qx "backgroundOpacity=0.4" "$C/cachyos-pi.conf" && grep -qx "mode=system" "$C/cachyos-pi.conf"'

setup   # Kvantum declined or missing: nothing of it is set up
printf '#!/bin/sh\nexit 0\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
printf '#!/bin/sh\nexit 1\n' > "$W/bin/sudo"; chmod +x "$W/bin/sudo"
INSTALLED="gvfs-mtp" install
check "install.sh leaves Qt apps alone when Kvantum or qt6ct could not be installed" \
    '[ ! -e "$W/home/.config/environment.d/unsiria-qt.conf" ] && ! grep -q "set-environment" "$W/log" && grep -q "^Done" "$W/output"'
check "install.sh says at the end what could not be done, and how to go on" \
    '! grep -q "^Done\. " "$W/output" && grep -q "^Done, except for this:" "$W/output" &&
     grep -q "  - packages not installed (.*kvantum.*)" "$W/output" && grep -q "  - login screen not set up" "$W/output" &&
     grep -q "run bash install.sh again" "$W/output"'
check "install.sh offers to update the system when the packages cannot be installed" \
    'grep -q "Update it all and try again" "$W/output" && grep -qE "^(Done|  - packages)" "$W/output"'
# Without qt6ct, Qt reads the colors of older GTK apps and paints translucent ones in black.
check "install.sh then keeps older GTK apps opaque, so that Qt apps read opaque colors" \
    'cmp -s "$ROOT/gtk/gtk-3.0/gtk.css.opaque" "$W/home/.config/gtk-3.0/gtk.css" &&
     [ ! -e "$W/home/.config/gtk-3.0/gtk.css.glass" ] && [ -e "$W/home/.config/gtk-4.0/gtk.css.glass" ] && grep -q "older apps and Qt apps stay opaque" "$W/output"'

setup; rm "$W/base/gjs"   # system without gjs: the step is skipped, the rest goes on
INSTALLED="" install
ln -s "$(command -v gjs)" "$W/base/gjs"
check "install.sh skips the login screen when gjs is missing, and runs to the end" \
    '! grep -q "login.sh" "$W/log" && grep -q "^Done, except for this:" "$W/output" && grep -q "  - login screen not set up" "$W/output"'

# The repository, without the icon theme and the built extension.
setup; mv "$PACK/icons" "$PACK/icons-aside"
INSTALLED="gvfs-mtp" install; code=$?
mv "$PACK/icons-aside" "$PACK/icons"
check "install.sh says that the source code is not the pack, and changes nothing" \
    '[ "$code" -ne 0 ] && grep -q "source code, not the pack" "$W/output" && [ -z "$(ls -A "$W/home")" ]'

# Ghostty's own icons lack the CachyOS logo (U+F385): it would come from the Mono variant
# of CachyOS's Nerd Font, a third of the size of the other prompt icons.
check "the Ghostty config takes the CachyOS logo of the prompt from the full-size Nerd Font" \
    'grep -qx "font-codepoint-map = U+F385=FantasqueSansM Nerd Font" "$ROOT/terminal/ghostty/config.ghostty"'

# Measured in Files: its content is the theme's mantle at 40 %, over the blur. Ghostty
# brightens its background (linear light): crust comes out as mantle.
check "the Ghostty body has the density and the color of the Files content" \
    'grep -qx "background = #181926" "$ROOT/terminal/ghostty/unsiria-window.glass" &&
     grep -qx "background-opacity = 0.4" "$ROOT/terminal/ghostty/unsiria-window.glass"'

# --- Opaque without the extension -------------------------------------------------------
GLASS_CONF="$ROOT/session/org.gnome.Shell@.service.d/unsiria-glass.conf"
check "the session, the extension and the installer agree on the files that make windows translucent" \
    'F=$(sed -n "/GLASS_FILES = \[/,/\];/s/^ *.\(.*\).,$/\1/p" "$ROOT/unsiria-islands@unsiria/lib/appGlass.js") && [ "$(echo "$F" | wc -l)" -eq 4 ] &&
     [ "$(sed -n "s/.* for f in \(.*\); do if .*/\1/p" "$GLASS_CONF" | tr " " "\n")" = "$F" ] &&
     (setup && printf "#!/bin/sh\n" > "$W/bin/ghostty" && chmod +x "$W/bin/ghostty" && INSTALLED=gvfs-mtp install &&
      for f in $F; do [ -e "$W/home/.config/$f.glass" ] && [ -e "$W/home/.config/$f.opaque" ] || { echo "    $f"; exit 1; }; done)'
# What systemd runs before GNOME Shell, on the files just installed.
session_start() { (sed -n "s/^ExecStartPre=-.bin.sh -c '\(.*\)'$/\1/p" "$GLASS_CONF" | sed "s#%E#$W/home/.config#; s/\\$\\$/\$/g" | sh); }
G="$W/home/.config/gtk-4.0/gtk.css"
cp "$G.glass" "$G"; echo "/* mine */" >> "$W/home/.config/gtk-3.0/gtk.css"; cp "$W/home/.config/gtk-3.0/gtk.css" "$W/mine"
session_start
check "a session starts with opaque windows, whatever the last one left" 'cmp -s "$G" "$G.opaque" && ! cmp -s "$G" "$G.glass"'
check "a session leaves a file you changed alone" 'cmp -s "$W/mine" "$W/home/.config/gtk-3.0/gtk.css"'
cp "$G.glass" "$G"; INSTALLED="gvfs-mtp" install
check "install.sh never takes its own files for yours" '[ ! -e "$G.before-unsiria" ]'
printf '#!/bin/sh\n[ "$1" = list ] && echo unsiria-islands@unsiria\nexit 0\n' > "$W/bin/gnome-extensions"; INSTALLED="gvfs-mtp" install
check "install.sh keeps windows translucent while the extension runs" 'cmp -s "$G" "$G.glass"'
check "the opaque Qt theme only differs by its transparency" \
    'T="$ROOT/qt/Kvantum/catppuccin-macchiato-blue/catppuccin-macchiato-blue.kvconfig" &&
     [ "$(diff "$T" "$T.opaque" | grep "^>" | cut -d= -f1 | tr -d "> " | xargs)" = "translucent_windows reduce_window_opacity window.color base.color alt.base.color" ]'
check "Ctrl+C in the terminal only copies when something is selected" \
    'grep -qx "keybind = performable:ctrl+c=copy_to_clipboard" "$ROOT/terminal/ghostty/config.ghostty" &&
     grep -qx "selection-clear-on-copy = true" "$ROOT/terminal/ghostty/config.ghostty"'

# libadwaita paints the toast and the tooltips with a hard-coded gray, bypassing the color
# variables: both GTK 4 themes must override them.
for css in gtk.css gtk.css.opaque; do
    check "$css gives the toast the dialog color and the tooltips the menu color" \
        'grep -qE "^toast \{ *background: var\(--dialog-bg-color\); *color: var\(--dialog-fg-color\);" "$ROOT/gtk/gtk-4.0/$css" &&
         grep -qE "^tooltip.background \{ *background-color: var\(--popover-bg-color\); *color: var\(--popover-fg-color\);" "$ROOT/gtk/gtk-4.0/$css"'
done

# --- uninstall.sh -----------------------------------------------------------------------
uninstall() { (cd "$PACK" && printf '%s\n' "${ANSWER:-}" | env -i HOME="$W/home" PATH="$W/bin:$W/base" LOGIN_SCRIPT="$W/login.sh" bash uninstall.sh > "$W/output" 2>&1); }
home_files() { (cd "$W/home" && find . -type f -exec md5sum {} + | sort -k 2); }
# A fake gsettings that remembers what it is given; a home with files and settings of its own.
setup
for c in ghostty cachyos-pi; do printf '#!/bin/sh\n' > "$W/bin/$c"; chmod +x "$W/bin/$c"; done
rm -rf "$W/settings"; mkdir "$W/settings"; touch "$W/login.sh"
cat > "$W/bin/gsettings" <<SH
#!/bin/bash
f="$W/settings/\$2.\$3"
case "\$1" in
    get) if [ -f "\$f" ]; then cat "\$f"; else echo "@as []"; fi ;;
    set) case "\$4" in true|\[*) echo "\$4" ;; *) echo "'\$4'" ;; esac > "\$f" ;;
    reset) rm -f "\$f" ;;
esac
SH
mkdir -p "$W/home/.config/gtk-4.0" "$W/home/.config/fish/conf.d" "$W/home/.local/share/flatpak/overrides"
echo "mine" > "$W/home/.config/gtk-4.0/gtk.css"; echo "mine too" > "$W/home/.config/starship.toml"
echo "untouched" > "$W/home/.config/fish/conf.d/mine.fish"
O="$W/home/.local/share/flatpak/overrides/global"
printf '[Context]\nfilesystems=~/Games;\n' > "$O"
home_files > "$W/before"
INSTALLED="gvfs-mtp" install
printf '[Context]\nfilesystems=~/Games;xdg-config/gtk-4.0:ro;xdg-config/gtk-3.0:ro;\n' > "$O"   # what flatpak does
home_files > "$W/installed"
ANSWER= uninstall
check "uninstall.sh changes nothing unless you say yes" \
    'grep -q "Nothing was changed" "$W/output" && [ "$(home_files)" = "$(cat "$W/installed")" ]'
ANSWER=y uninstall
check "uninstall.sh gives the home folder back as it was before install.sh, your own files included" \
    '! cmp -s "$W/before" "$W/installed" && [ "$(home_files)" = "$(cat "$W/before")" ]'
check "uninstall.sh resets every setting of the pack" \
    '[ -z "$(ls "$W/settings" | grep -vxE "org.gnome.shell.enabled-extensions|org.gnome.desktop.background.picture-options")" ] &&
     grep -qx "dconf reset /org/gnome/shell/extensions/unsiria-islands/variable-refresh-rate" "$W/log" &&
     grep -qx "dconf reset $KEY" "$W/log"'
check "uninstall.sh stops the service that keeps the screen on" 'grep -qx "systemctl --user disable --now $KEEP" "$W/log"'
check "uninstall.sh removes both extensions and has the login screen restored, but removes no app" \
    'grep -qx "gnome-extensions uninstall unsiria-islands@unsiria" "$W/log" &&
     grep -qx "gnome-extensions disable unsiria-islands-login@unsiria" "$W/log" &&
     grep -qx "sudo bash $W/login.sh --remove" "$W/log" && ! grep -qE "pacman -R|Rns" "$W/log" &&
     grep -q "^Unsiria Islands is removed" "$W/output"'

INSTALLED="gvfs-mtp" ANSWER= install
echo "# my own line" >> "$W/home/.config/ghostty/config.ghostty"
"$W/bin/gsettings" set org.gnome.desktop.interface icon-theme Papirus
printf '#!/bin/sh\nexit 1\n' > "$W/bin/sudo"
ANSWER=y uninstall
check "uninstall.sh keeps a file you changed since the install, next to its place" \
    'G="$W/home/.config/ghostty/config.ghostty" && [ ! -e "$G" ] && grep -qx "# my own line" "$G.unsiria-old" && grep -q "kept as $G.unsiria-old" "$W/output"'
check "uninstall.sh leaves alone a setting you changed since the install" \
    '[ "$("$W/bin/gsettings" get org.gnome.desktop.interface icon-theme)" = "'"'"'Papirus'"'"'" ]'
check "uninstall.sh says what it could not remove" \
    'grep -q "^Removed, except for this:" "$W/output" && grep -q "  - login screen still in Unsiria colors" "$W/output"'

# --- Updates ----------------------------------------------------------------------------
ghostty_there() { setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"; }
G="$W/home/.config/ghostty/config.ghostty"
ghostty_there
INSTALLED="gvfs-mtp" ANSWER= install
echo "# first" >> "$G"; INSTALLED="gvfs-mtp" ANSWER= install
check "an update keeps the file you changed, and says where" \
    'cmp -s "$ROOT/terminal/ghostty/config.ghostty" "$G" && grep -qx "# first" "$G.unsiria-old" &&
     grep -qxF "  - $G.unsiria-old" "$W/output" && [ ! -e "$G.before-unsiria" ]'
echo "# second" >> "$G"; INSTALLED="gvfs-mtp" ANSWER= install
check "the next update keeps your new changes, and the ones before" \
    'grep -qx "# second" "$G.unsiria-old" && grep -qx "# first" "$G.unsiria-old.~1~"'
rm "$G.unsiria-old" "$G.unsiria-old.~1~"
echo "# older pack" > "$PACK/terminal/ghostty/config.ghostty"; INSTALLED="gvfs-mtp" ANSWER= install
cp "$ROOT/terminal/ghostty/config.ghostty" "$PACK/terminal/ghostty/config.ghostty"; INSTALLED="gvfs-mtp" ANSWER= install
check "an update never takes the file of the previous pack for yours" \
    'cmp -s "$ROOT/terminal/ghostty/config.ghostty" "$G" && [ -z "$(find "$W/home" -name "*.before-unsiria" -o -name "*.unsiria-old*")" ]'
# Up to 1.4, that is what an update did. These two files have not changed since 1.4.
left_by_1_4() { ghostty_there; mkdir -p "${G%/*}"; cp "$ROOT/terminal/ghostty/config.ghostty" "$G"; cp "$ROOT/terminal/starship.toml" "$G.before-unsiria"; }
left_by_1_4; INSTALLED="gvfs-mtp" ANSWER= install
check "install.sh clears what an older pack kept as if it were yours" '[ ! -e "$G.before-unsiria" ] && [ ! -e "$G.unsiria-old" ]'
left_by_1_4; ANSWER=y uninstall
check "uninstall.sh does not bring an older pack back" '[ ! -e "$G" ] && [ ! -e "$G.before-unsiria" ]'

# The package installer writes its own settings in the file that holds its theme.
package_installer_there() { ghostty_there; printf '#!/bin/sh\n' > "$W/bin/cachyos-pi"; chmod +x "$W/bin/cachyos-pi"; mkdir -p "${P%/*}"; }
P="$W/home/.config/CachyOS/cachyos-pi.conf"
APPIMAGE='[appimage]
enabled=true
lastUpdateCheck=@DateTime(\0\0\0\x10%\x8e)'
package_installer_there
printf '[appearance]\ntheme=classic\n\n%s\n' "$APPIMAGE" > "$P"; cp "$P" "$W/mine.conf"
INSTALLED="gvfs-mtp" ANSWER= install
check "install.sh changes only the appearance of the package installer, not its other settings" \
    '[ "$(cat "$P")" = "$(cat "$ROOT/qt/CachyOS/cachyos-pi.conf")"$'"'"'\n\n'"'"'"$APPIMAGE" ]'
sed -i s/enabled=true/enabled=false/ "$P"; cp "$P" "$W/later.conf"; INSTALLED="gvfs-mtp" ANSWER= install
check "an update leaves the settings of the package installer alone, without a word" \
    'cmp -s "$P" "$W/later.conf" && [ ! -e "$P.unsiria-old" ] && ! grep -q "cachyos-pi.conf" "$W/output"'
sed -i s/theme=.*/theme=nord/ "$P"; INSTALLED="gvfs-mtp" ANSWER= install
check "an update puts the theme of the package installer back, keeps yours aside and its other settings" \
    'cmp -s "$P" "$W/later.conf" && grep -qx "theme=nord" "$P.unsiria-old"'
rm "$P.unsiria-old"; sed -i s/enabled=false/enabled=true/ "$P"; ANSWER=y uninstall
check "uninstall.sh gives the package installer its former theme back and keeps its other settings" \
    'cmp -s "$P" "$W/mine.conf" && [ ! -e "$P.before-unsiria" ] && [ ! -e "$P.unsiria-old" ]'
package_installer_there
INSTALLED="gvfs-mtp" ANSWER= install; printf '\n%s\n' "$APPIMAGE" >> "$P"; ANSWER=y uninstall
check "uninstall.sh leaves only the settings the package installer wrote itself" '[ "$(cat "$P")" = "$APPIMAGE" ]'

# --- GNOME settings ---------------------------------------------------------------------
# A fake dconf that remembers what it is given.
dconf_memory() {
    rm -rf "$W/dconf"; mkdir "$W/dconf"
    cat > "$W/bin/dconf" <<SH
#!/bin/bash
f="$W/dconf/\${2//\//_}"
case "\$1" in
    read) [ ! -f "\$f" ] || cat "\$f" ;;
    write) echo "\$3" > "\$f" ;;
    reset) rm -f "\$f" ;;
esac
SH
}
setting() { "$W/bin/dconf" "$@"; }
SPEED=/org/gnome/desktop/peripherals/mouse/speed CORNERS=/org/gnome/desktop/interface/enable-hot-corners FILES=/org/gnome/nautilus/preferences/default-folder-viewer DOCK=/org/gnome/shell/favorite-apps SHORTCUTS=/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings HOME_KEY=/org/gnome/settings-daemon/plugins/media-keys/home
ghostty_there; dconf_memory; setting write $SPEED -0.5; setting write $DOCK "['mine.desktop']"
INSTALLED="gvfs-mtp" ANSWER= install
check "install.sh offers the GNOME settings of the pack and sets each of them on Enter" \
    '[ "$(grep -c "^/" "$ROOT/gnome/settings.txt")" -gt 5 ] && (grep "^/" "$ROOT/gnome/settings.txt" | while IFS="=" read -r k v; do [ "$(setting read "$k")" = "$v" ] || exit 1; done)'
check "install.sh leaves the apps of your dock alone" '[ "$(setting read $DOCK)" = "['"'"'mine.desktop'"'"']" ]'
mkdir -p "$W/home/.local/share/gnome-shell/extensions/unsiria-islands@unsiria"   # what gnome-extensions does
setting write $FILES "'later-view'"; INSTALLED="gvfs-mtp" ANSWER= install
check "an update leaves your GNOME settings alone" '[ "$(setting read $FILES)" = "'"'"'later-view'"'"'" ]'
ANSWER=y uninstall
check "uninstall.sh gives your GNOME settings back, but not over your later changes" \
    '[ "$(setting read $SPEED)" = -0.5 ] && [ -z "$(setting read $CORNERS)" ] && [ "$(setting read $FILES)" = "'"'"'later-view'"'"'" ] && [ ! -e "$W/home/.local/share/unsiria-islands" ]'
ghostty_there; dconf_memory; setting write $CORNERS false
INSTALLED="gvfs-mtp" ANSWER="


n" install
check "install.sh leaves your GNOME settings alone when those of the pack are declined" \
    '[ -z "$(setting read $SPEED)" ] && [ ! -e "$W/home/.local/share/unsiria-islands/gnome-settings.before" ]'
ANSWER=y uninstall
check "uninstall.sh then leaves them alone too, even those the pack has as well" '[ "$(setting read $CORNERS)" = false ]'

# Super+F joins your own shortcuts, and leaves them as they were.
ghostty_there; dconf_memory; setting write $SHORTCUTS "['/mine/']"
INSTALLED="gvfs-mtp" ANSWER= install
check "install.sh adds Super+F to your own shortcuts" '[ "$(setting read $SHORTCUTS)" = "['"'"'/mine/'"'"', '"'"'$SHORTCUTS/unsiria-files/'"'"']" ]'
ANSWER=y uninstall
check "uninstall.sh takes only Super+F out of your shortcuts" \
    '[ "$(setting read $SHORTCUTS)" = "['"'"'/mine/'"'"']" ] && [ -z "$(setting read $SHORTCUTS/unsiria-files/binding)" ]'
ghostty_there; dconf_memory; INSTALLED="gvfs-mtp" ANSWER= install
check "install.sh makes the list of shortcuts when there is none" '[ "$(setting read $SHORTCUTS)" = "['"'"'$SHORTCUTS/unsiria-files/'"'"']" ]'
setting write $HOME_KEY "['"'"'<Super>f'"'"']"   # as up to 1.8.5
ANSWER=y uninstall
check "uninstall.sh empties it again, and gives back the Super+F of older packs" '[ -z "$(setting read $SHORTCUTS)" ] && [ -z "$(setting read $HOME_KEY)" ]'

# --- The glass --------------------------------------------------------------------------
# Its tint is written in each toolkit's own language, hence in many files: all must agree.
read -r R G B <<< "$(sed -n 's/^export const GLASS_TINT = \[0x\(..\), 0x\(..\), 0x\(..\)\];$/\1 \2 \3/p' "$ROOT/unsiria-islands@unsiria/blur.js")"
TINT_FILES="unsiria-islands@unsiria/stylesheet.css gtk/gtk-4.0/gtk.css gtk/gtk-4.0/gtk.css.opaque gtk/gtk-3.0/gtk.css gtk/gtk-3.0/gtk.css.opaque
qt/Kvantum/catppuccin-macchiato-blue/catppuccin-macchiato-blue.kvconfig qt/Kvantum/catppuccin-macchiato-blue/catppuccin-macchiato-blue.svg
qt/CachyOS/cachyos-pi/unsiria/theme.json login/login-theme.js login/unsiria-islands-login@unsiria/stylesheet.css README.md"
check "the glass has the same tint everywhere: desktop, GTK and Qt apps, login screen" \
    '[ -n "$B" ] && D="$((16#$R)), $((16#$G)), $((16#$B))" &&
     (for f in $TINT_FILES; do grep -qiE "#$R$G$B|rgba\($D," "$ROOT/$f" || { echo "    $f: other tint"; exit 1; }; done)'

# --- login/login.sh ---------------------------------------------------------------------
# Fake shell theme, compiled like the real one: the three styles have the login background
# rule (written as in GNOME 51), plus another rule and an image that must stay intact.
T=$W/theme-src
mkdir -p "$T/assets"
for f in dark light high-contrast; do
    printf 'stage { color: white; }\n#lockDialogGroup {\n  background-color: #222226; }\n.login-dialog { color: grey; }\n' > "$T/gnome-shell-$f.css"
    # GNOME 51 gray backgrounds that our rules must replace.
    printf '.login-dialog-button.a11y-button { background-color: #404045; }\n.login-dialog-not-listed-button { background-color: #222226; }\n' >> "$T/gnome-shell-$f.css"
    printf '.login-dialog .login-dialog-prompt-entry { background-color: #404045; }\n' >> "$T/gnome-shell-$f.css"
    # GNOME 51 grays, accent and status colors, written as in its dark style.
    cat >> "$T/gnome-shell-$f.css" <<'CSS'
.popup-menu-content { background-color: #36363a; color: #ffffff; box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.2); }
.popup-menu-item:hover { background-color: rgba(255, 255, 255, 0.1); }
.quick-toggle { background-color: st-mix(#ffffff, #36363a, 9%); }
.quick-toggle:checked { background-color: -st-accent-color; color: -st-accent-fg-color; }
.message { background-color: #47474c; }
.osd-window { background-color: #2e2e33; }
.destructive-action { background-color: #c01c28; }
.warning { color: #cd9309; }
.screen-recording { background-color: #ff7800; }
.lightbox { background-color: black; }
CSS
done
echo '<svg/>' > "$T/assets/x.svg"
cat > "$T/theme.xml" <<'XML'
<?xml version="1.0" encoding="UTF-8"?>
<gresources><gresource prefix="/org/gnome/shell/theme">
<file>gnome-shell-dark.css</file><file>gnome-shell-light.css</file><file>gnome-shell-high-contrast.css</file><file>assets/x.svg</file>
</gresource></gresources>
XML
glib-compile-resources --sourcedir="$T" --target="$W/original.gresource" "$T/theme.xml"
P=$W/root
THEME=$P/usr/share/gnome-shell/gnome-shell-theme.gresource
# GNOME draws its first picture before it loads extensions: black, like the end of the session.
FIRST='#lockDialogGroup { background-color: #000000; } /* unsiria-login */'
# Then the wallpaper, on every screen once the island is there, else behind the login form.
RULE='.login-dialog, #lockDialogGroup.unsiria-login-wallpaper { background-color: #24273a; background-image: url("file:///var/lib/unsiria-login/background.jpg"); background-size: cover; }'
# The settings of the login screen, as GDM 51 ships them.
GDM_PROFILE=$'user-db:user\nfile-db:/usr/share/gdm/greeter-dconf-defaults'
fresh() {
    rm -rf "$P"; mkdir -p "$(dirname "$THEME")" "$P/usr/share/dconf/profile"; cp "$1" "$THEME"
    echo "$GDM_PROFILE" > "$P/usr/share/dconf/profile/gdm"
}
ISLAND=$P/usr/share/gnome-shell/extensions/unsiria-islands-login@unsiria
# What the login screen reads in the compiled settings.
login_setting() { printf 'file-db:%s\n' "$P/etc/dconf/db/gdm" > "$W/profile"; DCONF_PROFILE="$W/profile" dconf read "$1"; }
# The pack as login.sh sees it: itself and the icon theme next to it.
LOGIN_PACK=$W/login-pack
mkdir -p "$LOGIN_PACK/icons/Unsiria-Round/symbolic/status" "$LOGIN_PACK/icons/Unsiria-Round/16/actions"
cp -R "$ROOT/login" "$LOGIN_PACK/"
(cd "$LOGIN_PACK/icons/Unsiria-Round" && echo '<svg/>' > symbolic/status/network-wired-symbolic.svg &&
    ln -s network-wired-symbolic.svg symbolic/status/network-wired-secure-symbolic.svg &&
    echo '<svg/>' > 16/actions/zoom.svg && ln -s ../../16/actions/zoom.svg symbolic/status/zoom-symbolic.svg &&
    echo Tela > AUTHORS && printf '[Icon Theme]\nName=Unsiria-Round\nInherits=hicolor,Adwaita\n' > index.theme)
LOGIN_ICONS=$P/usr/share/icons/Unsiria-Login
login() { PREFIX="$P" bash "$LOGIN_PACK/login/login.sh" "$@" > "$W/output" 2>&1; }
extract() { gjs -c 'const {Gio} = imports.gi; print(new TextDecoder().decode(Gio.Resource.load(ARGV[0]).lookup_data(`/org/gnome/shell/theme/${ARGV[1]}`, 0).toArray()))' "$THEME" "$1"; }
has_background() { extract "$1" | grep -qxF "$RULE"; }
starts_black() { extract "$1" | grep -qxF "$FIRST" && [ "$(extract "$1" | grep -c "^#lockDialogGroup {")" -eq 1 ]; }
# Colors computed by GNOME's style engine (libraries of the installed shell).
colors() {
    extract gnome-shell-dark.css > "$W/dark.css"
    GI_TYPELIB_PATH="/usr/lib/gnome-shell:$(ls -d /usr/lib/mutter-[0-9]* | tail -1)" \
        LD_LIBRARY_PATH="/usr/lib/gnome-shell:$(ls -d /usr/lib/mutter-[0-9]* | tail -1)" \
        gjs -m "$ROOT/tests/login-colors.js" "$W/dark.css" 2>/dev/null
}

fresh "$W/original.gresource"; login "$(id -un)"
check "login.sh puts the blurred wallpaper in the dark and light styles" \
    'has_background gnome-shell-dark.css && has_background gnome-shell-light.css'
check "login.sh keeps the login screen black until the island fades it in" \
    'starts_black gnome-shell-dark.css && starts_black gnome-shell-light.css'
check "login.sh leaves the high-contrast style, the other rules and the images alone" \
    '[ "$(extract gnome-shell-high-contrast.css)" = "$(cat "$T/gnome-shell-high-contrast.css")" ] &&
     extract gnome-shell-dark.css | grep -qx ".login-dialog { color: grey; }" && [ "$(extract assets/x.svg)" = "<svg/>" ]'
colors > "$W/colors"
check "login.sh makes the accessibility button and \"Not listed?\" transparent" \
    'grep -qx "accessibility: transparent" "$W/colors" && grep -qx "not listed: transparent" "$W/colors"'
# GNOME only draws an inner outline over a background that is not fully transparent.
check "login.sh gives the account a background too faint to see, so that its outline is drawn" \
    'grep -qx "account: #cad3f5 1" "$W/colors" && grep -qx "selected account: #cad3f5 1" "$W/colors" &&
     grep -qx "focused account: #cad3f5 1" "$W/colors"'
check "login.sh keeps a light veil on the hovered account, as on the buttons" \
    'grep -qE "^hovered account: #cad3f5 (25|26)$" "$W/colors"'
check "login.sh keeps a subtle light outline around the account, hovered or not" \
    'grep -qE "^account outline: #cad3f5 (76|77)$" "$W/colors"'
check "login.sh replaces the blue outline of the selected account with a brighter light one" \
    'grep -qE "^selected account outline: #cad3f5 (127|128)$" "$W/colors"'
check "login.sh gives the password entry a light veil" \
    'grep -qE "^password: #cad3f5 (25|26)$" "$W/colors"'
# Macchiato: base #24273a, surface0 #333b51, text #cad3f5, blue #8aadf4, crust #181926,
# red #ed8796, yellow #eed49f, peach #f5a97f.
check "login.sh paints GNOME's menus in Macchiato base with Macchiato text" \
    'grep -qx "menu: #24273a 255 text #cad3f5 255" "$W/colors" && grep -qx "popup: #24273a 255" "$W/colors"'
check "login.sh turns GNOME's lighter grays and white veils into Macchiato ones" \
    'grep -qx "card: #333b51 255" "$W/colors" && grep -qE "^menu item hover: #cad3f5 (25|26)$" "$W/colors" &&
     grep -qx "toggle: #32364a 255" "$W/colors"'
check "login.sh replaces GNOME's blue accent with Macchiato blue and a dark text" \
    'grep -qx "checked toggle: #8aadf4 255 text #181926 255" "$W/colors"'
check "login.sh turns GNOME's red, yellow and orange into Macchiato ones" \
    'grep -qx "error: #ed8796 255" "$W/colors" && grep -qx "warning: #eed49f 255" "$W/colors" &&
     grep -qx "recording: #f5a97f 255" "$W/colors"'
check "login.sh fills the volume level and the main dialog button in blue, as in the session" \
    'grep -qx "volume level: #8aadf4 255" "$W/colors" &&
     grep -qx "main dialog button: #8aadf4 255 text #181926 255" "$W/colors"'
check "login.sh keeps black shadows and named colors" \
    'grep -qx "menu shadow: #000000 51" "$W/colors" && grep -qx "lightbox: #000000 255" "$W/colors"'
check "login.sh leaves the light style in GNOME colors" \
    'extract gnome-shell-light.css | grep -qF ".popup-menu-content { background-color: #36363a;"'
check "login.sh does not nest comments (which would break the next rule)" \
    '! grep -qE "/\*([^*]|\*[^/])*/\*" "$W/dark.css"'
check "login.sh keeps a copy of the original theme" \
    'cmp -s "$W/original.gresource" "$P/usr/local/lib/unsiria/gnome-shell-theme.gresource.orig"'
check "login.sh creates the image folder for the user, readable by the login screen" \
    '[ "$(stat -c %a:%U "$P/var/lib/unsiria-login")" = "755:$(id -un)" ]'
check "login.sh installs the pacman hook and the scripts" \
    'cmp -s "$ROOT/login/unsiria-login.hook" "$P/etc/pacman.d/hooks/unsiria-login.hook" &&
     cmp -s "$ROOT/login/login-theme.js" "$P/usr/local/lib/unsiria/login-theme.js" &&
     [ -x "$P/usr/local/lib/unsiria/login.sh" ]'

check "the island of the login screen orders its icons with the desktop's own code" \
    'cmp -s "$ROOT/unsiria-islands@unsiria/lib/islandOrder.js" "$ROOT/login/unsiria-islands-login@unsiria/islandOrder.js"'
check "the login screen fades to black with the desktop's own code" \
    'cmp -s "$ROOT/unsiria-islands@unsiria/lib/blackout.js" "$ROOT/login/unsiria-islands-login@unsiria/blackout.js"'
check "login.sh installs the island of the login screen for the whole system" \
    'diff -r "$ROOT/login/unsiria-islands-login@unsiria" "$ISLAND" > /dev/null'
check "login.sh switches the island on in the settings of the login screen only" \
    '[ "$(login_setting /org/gnome/shell/enabled-extensions)" = "['"'"'unsiria-islands-login@unsiria'"'"']" ] &&
     [ "$(cat "$P/etc/dconf/profile/gdm")" = "# unsiria-login
user-db:user
system-db:gdm
file-db:/usr/share/gdm/greeter-dconf-defaults" ] && [ ! -e "$P/etc/dconf/profile/user" ]'

# The login screen cannot read the icon theme of an account.
check "login.sh gives the login screen the symbolic icons of the pack, credits included, as a hidden theme of its own" \
    'cmp -s "$LOGIN_PACK/icons/Unsiria-Round/symbolic/status/network-wired-symbolic.svg" "$LOGIN_ICONS/symbolic/status/network-wired-symbolic.svg" &&
     [ -L "$LOGIN_ICONS/symbolic/status/network-wired-secure-symbolic.svg" ] && cmp -s "$LOGIN_PACK/icons/Unsiria-Round/AUTHORS" "$LOGIN_ICONS/AUTHORS" &&
     grep -qx "Name=Unsiria-Login" "$LOGIN_ICONS/index.theme" && grep -qx "Hidden=true" "$LOGIN_ICONS/index.theme" &&
     grep -qx "Inherits=hicolor,Adwaita" "$LOGIN_ICONS/index.theme" && [ ! -e "$LOGIN_ICONS/16" ]'
check "login.sh leaves out the icons that are links to the rest of the theme" \
    '[ ! -L "$LOGIN_ICONS/symbolic/status/zoom-symbolic.svg" ] && [ -z "$(find "$LOGIN_ICONS" -xtype l)" ]'
check "login.sh selects these icons in the settings of the login screen only" \
    '[ "$(login_setting /org/gnome/desktop/interface/icon-theme)" = "'"'"'Unsiria-Login'"'"'" ]'

cp "$THEME" "$W/first.gresource"; login "$(id -un)"
check "login.sh run again changes nothing more and keeps the real original" \
    'cmp -s "$W/first.gresource" "$THEME" && cmp -s "$W/original.gresource" "$P/usr/local/lib/unsiria/gnome-shell-theme.gresource.orig"'

# Theme already patched by an earlier version of the script: redone from the original copy.
sed 's/#lockDialogGroup {/#lockDialogGroup { \/* unsiria-login *\/ /' "$T/gnome-shell-dark.css" > "$W/older.css"
mkdir -p "$W/older"; cp -R "$T/." "$W/older/"; cp "$W/older.css" "$W/older/gnome-shell-dark.css"
glib-compile-resources --sourcedir="$W/older" --target="$THEME" "$T/theme.xml"
login "$(id -un)"
check "login.sh updates a theme patched by an earlier version, without losing the original" \
    'has_background gnome-shell-dark.css && has_background gnome-shell-light.css && [ "$(extract gnome-shell-dark.css | grep -cF "/* unsiria-login */")" -eq 2 ] &&
     cmp -s "$W/original.gresource" "$P/usr/local/lib/unsiria/gnome-shell-theme.gresource.orig"'

login --remove
check "login.sh --remove restores the original theme and leaves nothing behind" \
    'cmp -s "$W/original.gresource" "$THEME" && [ ! -e "$P/usr/local/lib/unsiria" ] &&
     [ ! -e "$P/var/lib/unsiria-login" ] && [ ! -e "$P/etc/pacman.d/hooks/unsiria-login.hook" ] &&
     [ ! -e "$ISLAND" ] && [ ! -e "$LOGIN_ICONS" ] && [ ! -e "$P/etc/dconf/profile/gdm" ] && [ ! -e "$P/etc/dconf/db/gdm" ] && [ ! -e "$P/etc/dconf/db/gdm.d" ]'

# Login screen settings already customized by the administrator: kept, ours added beside them.
fresh "$W/original.gresource"; mkdir -p "$P/etc/dconf/profile" "$P/etc/dconf/db/gdm.d"
printf 'user-db:user\nsystem-db:gdm\n' > "$P/etc/dconf/profile/gdm"; cp "$P/etc/dconf/profile/gdm" "$W/admin-profile"
printf '[org/gnome/login-screen]\nbanner-message-enable=true\n' > "$P/etc/dconf/db/gdm.d/01-admin"
login "$(id -un)"
check "login.sh adds the island to login screen settings that already exist" \
    'cmp -s "$W/admin-profile" "$P/etc/dconf/profile/gdm" && [ "$(login_setting /org/gnome/login-screen/banner-message-enable)" = true ] &&
     [ "$(login_setting /org/gnome/shell/enabled-extensions)" = "['"'"'unsiria-islands-login@unsiria'"'"']" ]'
login --remove
check "login.sh --remove takes only the island out of login screen settings that are not ours" \
    'cmp -s "$W/admin-profile" "$P/etc/dconf/profile/gdm" && [ "$(login_setting /org/gnome/login-screen/banner-message-enable)" = true ] &&
     [ -z "$(login_setting /org/gnome/shell/enabled-extensions)" ] && [ -z "$(login_setting /org/gnome/desktop/interface/icon-theme)" ] &&
     [ ! -e "$ISLAND" ] && [ ! -e "$LOGIN_ICONS" ]'

# GDM version that keeps the settings of the login screen elsewhere: no island, the rest goes on.
fresh "$W/original.gresource"; rm "$P/usr/share/dconf/profile/gdm"; login "$(id -un)"; code=$?
check "login.sh skips the island when the login screen settings are not where GDM 51 puts them" \
    '[ "$code" -eq 0 ] && [ ! -e "$ISLAND" ] && [ ! -e "$LOGIN_ICONS" ] && [ ! -e "$P/etc/dconf" ] && has_background gnome-shell-dark.css &&
     grep -q "Island of the login screen skipped" "$W/output"'

sed -i 's/#lockDialogGroup/#otherGroup/' "$T"/*.css   # theme of a future GNOME version
glib-compile-resources --sourcedir="$T" --target="$W/no-rule.gresource" "$T/theme.xml"
fresh "$W/no-rule.gresource"; login "$(id -un)"; code=$?
check "theme without the rule: left as it is, without failing the update" \
    '[ "$code" -eq 0 ] && cmp -s "$W/no-rule.gresource" "$THEME"'

# GNOME updated after the install, with a theme without the rule: --remove must not put the
# saved theme of the previous version back over it.
fresh "$W/original.gresource"; login "$(id -un)"
cp "$W/no-rule.gresource" "$THEME"; login "$(id -un)"; login --remove
check "login.sh --remove keeps the theme of a newer GNOME version" \
    'cmp -s "$W/no-rule.gresource" "$THEME"'

# Screen settings of the login screen: only a file of ours is replaced or removed.
SCREENS=$P/etc/xdg/monitors.xml
echo 360 > "$W/360.xml"; echo 240 > "$W/240.xml"
fresh "$W/original.gresource"; login "$(id -un)" "$W/360.xml"
check "login.sh gives the login screen your screen settings, readable by everyone" \
    'cmp -s "$W/360.xml" "$SCREENS" && [ "$(stat -c %a "$SCREENS")" = 644 ]'
login "$(id -un)" "$W/240.xml"
check "login.sh updates them" 'cmp -s "$W/240.xml" "$SCREENS"'
login "$(id -un)"
check "login.sh takes them away when it is given none" '[ ! -e "$SCREENS" ]'
login "$(id -un)" "$W/360.xml"; login --remove
check "login.sh --remove takes them away" '[ ! -e "$SCREENS" ]'
mkdir -p "$P/etc/xdg"; echo admin > "$SCREENS"; login "$(id -un)" "$W/360.xml"
check "login.sh leaves alone the screen settings of the administrator, and says so" \
    '[ "$(cat "$SCREENS")" = admin ] && grep -q "is not from this pack" "$W/output"'
login "$(id -un)"; login --remove
check "login.sh --remove leaves them alone too" '[ "$(cat "$SCREENS")" = admin ]'

# The mode of the kernel's console, with a fake systemd-boot manager.
MODE='video=DP-1:3440x1440@360'
OPTIONS=$P/etc/sdboot-manage.conf.d/90-unsiria-console-mode.conf
mkdir -p "$W/boot"; printf '#!/bin/sh\necho "$*" >> "%s"\nexit "$(cat "%s")"\n' "$W/gen.log" "$W/gen.code" > "$W/boot/sdboot-manage"; chmod +x "$W/boot/sdboot-manage"
boot_login() { : > "$W/gen.log"; PATH="$W/boot:$PATH" login "$@"; }
echo 0 > "$W/gen.code"
fresh "$W/original.gresource"; mkdir -p "$P/etc/sdboot-manage.conf.d"; boot_login "$(id -un)" "$W/360.xml" "$MODE"
check "login.sh gives the kernel's console the mode of the desktop" \
    '[ "$(LINUX_OPTIONS=quiet; . "$OPTIONS"; echo "$LINUX_OPTIONS")" = "quiet $MODE" ] && [ "$(cat "$W/gen.log")" = gen ]'
boot_login "$(id -un)" "$W/360.xml" "$MODE"
check "login.sh leaves the boot entries alone when nothing changes" '[ -f "$OPTIONS" ] && [ ! -s "$W/gen.log" ]'
boot_login "$(id -un)" "$W/360.xml" keep
check "login.sh keeps the mode of the console when the present one is unknown" \
    '[ -f "$OPTIONS" ] && [ ! -s "$W/gen.log" ] && ! grep -q "not understood" "$W/output"'
boot_login "$(id -un)"
check "login.sh takes the mode of the console away when it is given none" '[ ! -e "$OPTIONS" ] && [ "$(cat "$W/gen.log")" = gen ]'
boot_login "$(id -un)" "$W/360.xml" "$MODE"; boot_login --remove
check "login.sh --remove takes it away too" '[ ! -e "$OPTIONS" ] && [ "$(cat "$W/gen.log")" = gen ]'
boot_login "$(id -un)" "$W/360.xml" 'video=DP-1:1x1@1"; touch /tmp/x; "'
check "login.sh writes nothing but a mode in the options of the kernel" '[ ! -e "$OPTIONS" ] && [ ! -s "$W/gen.log" ]'
mkdir -p "$P/etc/kernel"; echo 'quiet video=DP-1:1920x1080' > "$P/etc/kernel/cmdline"; boot_login "$(id -un)" "$W/360.xml" "$MODE"
check "login.sh leaves alone the mode you chose yourself" '[ ! -e "$OPTIONS" ] && [ ! -s "$W/gen.log" ]'
rm "$P/etc/kernel/cmdline"; echo 1 > "$W/gen.code"; boot_login "$(id -un)" "$W/360.xml" "$MODE"; code=$?
check "login.sh goes on without the option when the boot entries cannot be updated" '[ "$code" -eq 0 ] && [ ! -e "$OPTIONS" ]'
rmdir "$P/etc/sdboot-manage.conf.d"; boot_login "$(id -un)" "$W/360.xml" "$MODE"
check "login.sh shows the option to add with another boot loader" 'grep -qF "$MODE" "$W/output" && [ ! -s "$W/gen.log" ]'

# Account with umask 077: sudo keeps it. The theme must stay readable by the login screen
# and by the session, otherwise GNOME Shell no longer starts.
fresh "$W/original.gresource"; (umask 077; login "$(id -un)")
installed_mode=$(stat -c %a "$THEME"); (umask 077; login --remove)
check "login.sh leaves the theme readable by everyone, even with a strict umask" \
    '[ "$installed_mode" = 644 ] && [ "$(stat -c %a "$THEME")" = 644 ]'

# --- scripts/test.sh --------------------------------------------------------------------
# On a fake test PC, which only has what the script sends.
if command -v bsdtar >/dev/null; then
    mkdir -p "$W/source" "$W/pc"
    cp -R "$ROOT/scripts" "$ROOT/tests" "$ROOT/login" "$ROOT/unsiria-islands@unsiria" "$ROOT/EGO-DESCRIPTION.md" "$W/source/"
    echo 'UUID=unsiria-islands@unsiria HOST=pc SSH_OPTS=()' > "$W/source/scripts/remote.conf"
    printf '#!/bin/bash\nshift\nexec bash -c "$*"\n' > "$W/pc/ssh"; printf '#!/bin/bash\nexec bsdtar "$@"\n' > "$W/pc/tar"
    chmod +x "$W/pc/ssh" "$W/pc/tar"
    PATH="$W/pc:$PATH" bash "$W/source/scripts/test.sh" > "$W/output" 2>&1; code=$?
    check "scripts/test.sh sends all that the tests need" '[ "$code" -eq 0 ] && grep -q " 0 failed" "$W/output"'
fi

echo "$fails failure(s)"
[ "$fails" -eq 0 ]
