#!/usr/bin/env bash
# Fond d'écran flouté sur l'écran de connexion. À lancer en root :
#   connexion.sh <utilisateur>   pose le script qui modifie le thème de GNOME Shell, la règle
#                                pacman qui le relance après chaque mise à jour, et le dossier
#                                où l'extension de <utilisateur> dépose l'image ;
#   connexion.sh --retire        remet le thème d'origine et retire tout.
# PREFIX (vide d'habitude) sert aux tests.
set -eu
umask 022   # sudo garde l'umask du compte : le thème doit rester lisible par tous
PREFIX=${PREFIX:-}
LIB=$PREFIX/usr/local/lib/unsiria
DOSSIER=$PREFIX/var/lib/unsiria-connexion
REGLE=$PREFIX/etc/pacman.d/hooks/unsiria-connexion.hook
THEME=$PREFIX/usr/share/gnome-shell/gnome-shell-theme.gresource

if [ "${1:-}" = --retire ]; then
    # Seulement si le thème est encore le nôtre : après une mise à jour de GNOME, la copie
    # serait celle de la version précédente.
    if [ -f "$LIB/gnome-shell-theme.gresource.origine" ] && grep -qF '/* unsiria-connexion */' "$THEME"; then
        cp "$LIB/gnome-shell-theme.gresource.origine" "$THEME.unsiria-tmp"
        mv "$THEME.unsiria-tmp" "$THEME"
    fi
    rm -rf "$LIB" "$DOSSIER" "$REGLE"
    echo "Écran de connexion d'origine remis."
    exit 0
fi

UTILISATEUR=${1:?"usage : connexion.sh <utilisateur> | --retire"}
ICI=$(dirname "$(readlink -f "$0")")
install -d -m 755 "$DOSSIER"
chown "$UTILISATEUR:" "$DOSSIER"   # le dernier compte qui installe le pack fournit l'image
install -Dm 644 "$ICI/connexion-theme.js" "$LIB/connexion-theme.js"
install -Dm 755 "$ICI/connexion.sh" "$LIB/connexion.sh"
install -Dm 644 "$ICI/unsiria-connexion.hook" "$REGLE"
UNSIRIA_THEME="$THEME" UNSIRIA_LIB="$LIB" gjs -m "$LIB/connexion-theme.js"
