#!/usr/bin/env bash
# Installe le look Unsiria sur un GNOME tout neuf : l'extension, les couleurs des applis,
# les icônes et le terminal, dans le dossier personnel. Trois paquets peuvent s'installer
# sur le système (thème adw-gtk3, terminal Ghostty si tu le veux, prompt starship), et l'écran de connexion
# prend le fond d'écran flouté : le mot de passe est demandé pour cela.
# Peut être relancé sans risque, par exemple pour mettre à jour.
set -euo pipefail
cd "$(dirname "$0")"

# Lancé avec sudo, tout irait dans le compte administrateur au lieu du tien.
if [ "$(id -u)" -eq 0 ]; then
    echo "Lance ce script sans sudo : bash install.sh (le mot de passe sera demandé au besoin)." >&2
    exit 1
fi

UUID=unsiria-islands@unsiria
CONFIG=${XDG_CONFIG_HOME:-$HOME/.config}
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
INTERFACE=org.gnome.desktop.interface

ICONS=Unsiria-Rond

# Le thème d'icônes est fait en grande partie de liens. Décompressé sur une clé USB (exFAT),
# il les perd : dossiers et applis retomberaient sur les icônes de GNOME.
if [ ! -L "icons/$ICONS/scalable/places/folder.svg" ]; then
    echo "Le pack a été décompressé sur une clé ou un disque qui ne garde pas les liens :" >&2
    echo "copie unsiria-pack.zip dans ton dossier personnel, décompresse-le là, puis relance install.sh." >&2
    exit 1
fi

# Garde à côté, une seule fois, un fichier déjà présent et différent, puis pose le nôtre.
put() { # source cible
    mkdir -p "$(dirname "$2")"
    if [ -f "$2" ] && ! cmp -s "$2" "$1" && [ ! -e "$2.avant-unsiria" ]; then
        cp "$2" "$2.avant-unsiria"
    fi
    cp "$1" "$2"
}
has_adw_gtk3() {
    [ -d /usr/share/themes/adw-gtk3-dark ] || [ -d "$DATA/themes/adw-gtk3-dark" ]
}

packages=()
has_adw_gtk3 || packages+=(adw-gtk-theme)
# Ghostty est proposé, pas imposé : sans lui, sa config est sautée et Ptyxis reste le terminal.
if ! command -v ghostty >/dev/null && command -v pacman >/dev/null; then
    echo "Le terminal Ghostty n'est pas installé. L'installer avec sa config Unsiria ? [O/n]"
    read -r answer || true
    case "${answer:-}" in [nN]*) ;; *) packages+=(ghostty) ;; esac
fi
command -v starship >/dev/null || packages+=(starship)
if [ ${#packages[@]} -gt 0 ] && command -v pacman >/dev/null; then
    echo "Paquets à installer : ${packages[*]} (ton mot de passe est demandé)"
    sudo pacman -S --needed --noconfirm "${packages[@]}" || true
fi

# Applis livrées avec GNOME qui ne servent pas ici : Ptyxis (remplacé par Ghostty), contrôle
# parental, statistiques de batterie, numérisation, webcam, appareils photo, partages NFS.
# Seules celles dont aucun autre paquet n'a besoin sont retirées.
unused=()
if command -v pacman >/dev/null; then
    for app in ptyxis malcontent gnome-power-manager simple-scan snapshot gvfs-gphoto2 gvfs-nfs; do
        # Sans Ghostty, Ptyxis reste : il faut bien un terminal.
        [ "$app" = ptyxis ] && ! command -v ghostty >/dev/null && continue
        LC_ALL=C pacman -Qi "$app" 2>/dev/null | grep -q '^Required By *: None' && unused+=("$app")
    done
fi
if [ ${#unused[@]} -gt 0 ]; then
    echo "Applis inutiles retirées : ${unused[*]}"
    sudo pacman -Rns --noconfirm "${unused[@]}" || true
fi

echo "1/5 Extension Unsiria Islands"
gnome-extensions install --force "$UUID.shell-extension.zip"
# Tant que la session n'a pas été rouverte, GNOME ne connaît pas encore l'extension :
# on l'inscrit alors directement dans la liste des extensions activées.
if ! gnome-extensions enable "$UUID" 2>/dev/null; then
    enabled=$(gsettings get org.gnome.shell enabled-extensions)
    case "$enabled" in
        *"'$UUID'"*) ;;
        *"[]") gsettings set org.gnome.shell enabled-extensions "['$UUID']" ;;
        *) gsettings set org.gnome.shell enabled-extensions "${enabled%]}, '$UUID']" ;;
    esac
fi
# Avec un seul compte, GNOME cache « Fermer la session » dans le menu d'alimentation.
gsettings set org.gnome.shell always-show-log-out true

echo "2/5 Couleurs des applis (Catppuccin Macchiato)"
for version in gtk-4.0 gtk-3.0; do
    put "gtk/$version/gtk.css" "$CONFIG/$version/gtk.css"
done
cp gtk/gtk-4.0/gtk.css.opaque "$CONFIG/gtk-4.0/gtk.css.opaque"
# L'Éditeur de texte peint lui-même le fond de son texte, d'après son thème de coloration :
# celui-ci n'en a pas, la zone d'écriture garde le fond translucide des autres applis.
put gtk/gtksourceview-5/styles/unsiria-macchiato.xml "$DATA/gtksourceview-5/styles/unsiria-macchiato.xml"
gsettings set org.gnome.TextEditor style-scheme unsiria-macchiato 2>/dev/null || true
gsettings set $INTERFACE color-scheme prefer-dark
if has_adw_gtk3; then
    gsettings set $INTERFACE gtk-theme adw-gtk3-dark
else
    echo "    Thème adw-gtk3 absent : les anciennes applis gardent leur allure (voir README)."
fi
if command -v flatpak >/dev/null; then
    flatpak override --user --filesystem=xdg-config/gtk-4.0:ro --filesystem=xdg-config/gtk-3.0:ro
fi

echo "3/5 Icônes rondes (Tela Circle)"
mkdir -p "$DATA/icons"
rm -rf "$DATA/icons/Unsiria" "$DATA/icons/Unsiria-Carre"   # anciennes versions
rm -rf "${DATA:?}/icons/$ICONS"
cp -R "icons/$ICONS" "$DATA/icons/$ICONS"
gtk-update-icon-cache -q "$DATA/icons/$ICONS" 2>/dev/null || true
gsettings set $INTERFACE icon-theme "$ICONS"

echo "4/5 Terminal : Ghostty, fastfetch et prompt"
if command -v ghostty >/dev/null; then
    put terminal/ghostty/config.ghostty "$CONFIG/ghostty/config.ghostty"
else
    echo "    Ghostty absent : sa config est sautée, ton terminal actuel reste en place."
fi
put terminal/fastfetch/config.jsonc "$CONFIG/fastfetch/config.jsonc"
put terminal/fish/functions/fastfetch.fish "$CONFIG/fish/functions/fastfetch.fish"
put terminal/fish/conf.d/unsiria-starship.fish "$CONFIG/fish/conf.d/unsiria-starship.fish"
put terminal/starship.toml "$CONFIG/starship.toml"

echo "5/5 Écran de connexion : ton fond d'écran, flouté"
# Le thème de l'écran de connexion est à tout le système : un petit script le modifie et une
# règle pacman le refait après chaque mise à jour de GNOME. L'extension fournit l'image.
if command -v pacman >/dev/null && command -v gjs >/dev/null && command -v glib-compile-resources >/dev/null &&
    [ -f /usr/share/gnome-shell/gnome-shell-theme.gresource ]; then
    sudo bash connexion/connexion.sh "$(id -un)" || true
else
    echo "    Étape sautée : elle demande Arch ou CachyOS (pacman), gjs et glib-compile-resources."
fi

echo "Terminé. Ferme ta session puis rouvre-la pour tout voir."
