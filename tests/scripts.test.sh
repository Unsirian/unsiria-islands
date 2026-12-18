#!/usr/bin/env bash
# Tests de install.sh et de restaure.sh, avec un faux pacman et un faux sudo qui notent ce
# qu'on leur demande. Usage, depuis la racine du dépôt, sur Linux : bash tests/scripts.test.sh
set -u
ROOT=$(pwd)
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
fails=0
# Commandes de base, sans ghostty ni rsync : seuls les faux outils de $W/bin les simulent.
mkdir -p "$W/base"
for c in bash grep cmp cp mv rm mkdir chmod sed cat dirname id python3 gjs glib-compile-resources; do ln -s "$(command -v $c)" "$W/base/$c"; done
check() { if eval "$2"; then echo "PASS $1"; else echo "FAIL $1"; fails=$((fails + 1)); fi; }

# Faux système. INSTALLED : paquets présents ; REQUIRED : paquets dont un autre a besoin.
setup() {
    rm -rf "$W/bin" "$W/home" "$W/log"; mkdir -p "$W/bin" "$W/home"; touch "$W/log"
    for c in gsettings gnome-extensions gtk-update-icon-cache flatpak; do
        printf '#!/bin/sh\necho "%s $*" >> "%s"\n[ "$1" = get ] && echo "@as []"\nexit 0\n' "$c" "$W/log" > "$W/bin/$c"
    done
    # Note ce qu'on lui demande ; lance pacman (faux) mais pas les scripts système du pack.
    printf '#!/bin/sh\necho "sudo $*" >> "%s"\n[ "$1" = bash ] && exit 0\n"$@"\n' "$W/log" > "$W/bin/sudo"
    # Aucun programme en cours : le vrai pgrep verrait le Faugus ouvert sur cette machine.
    printf '#!/bin/sh\nexit 1\n' > "$W/bin/pgrep"
    cat > "$W/bin/pacman" <<SH
#!/bin/bash
echo "pacman \$*" >> "$W/log"
case "\$1" in
    -Q) [[ " \$INSTALLED " == *" \$2 "* ]] ;;
    -Qi) [[ " \$INSTALLED " == *" \$2 "* ]] || exit 1
         if [[ " \$REQUIRED " == *" \$2 "* ]]; then echo "Required By     : autre"; else echo "Required By     : None"; fi ;;
    -S) for p in "\$@"; do case "\$p" in rsync|ghostty) printf '#!/bin/sh\nexit 0\n' > "$W/bin/\$p" && chmod +x "$W/bin/\$p" ;; esac; done; exit 0 ;;
esac
SH
    chmod +x "$W/bin"/*
}

# --- install.sh -------------------------------------------------------------------------
PACK=$W/pack
mkdir -p "$PACK/icons/Unsiria-Rond/scalable/places"
cp -R "$ROOT/install.sh" "$ROOT/gtk" "$ROOT/terminal" "$ROOT/connexion" "$PACK/"
touch "$PACK/unsiria-islands@unsiria.shell-extension.zip" "$PACK/icons/Unsiria-Rond/scalable/places/default-folder.svg"
ln -s default-folder.svg "$PACK/icons/Unsiria-Rond/scalable/places/folder.svg"
# REPONSE : ce qu'on tape quand le script pose une question (rien = Entrée).
install() { (cd "$PACK" && printf '%s\n' "${REPONSE:-}" | env -i HOME="$W/home" PATH="$W/bin:$W/base" INSTALLED="$INSTALLED" REQUIRED="$REQUIRED" bash install.sh > "$W/sortie" 2>&1); }

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
INSTALLED="ptyxis simple-scan malcontent gvfs-nfs gvfs-mtp" REQUIRED="malcontent" install
check "install.sh retire les applis inutiles que rien n'utilise" \
    'grep -qx "pacman -Rns --noconfirm ptyxis simple-scan gvfs-nfs" "$W/log"'

setup   # Ghostty absent et refusé : Ptyxis reste, sinon plus aucun terminal
INSTALLED="ptyxis snapshot" REQUIRED="" REPONSE=n install
check "install.sh garde Ptyxis quand on refuse Ghostty" \
    'grep -qx "pacman -Rns --noconfirm snapshot" "$W/log"'
check "install.sh n'installe pas Ghostty refusé, saute sa config et va jusqu'au bout" \
    '! grep -q "pacman -S.*ghostty" "$W/log" && [ ! -e "$W/home/.config/ghostty/config.ghostty" ] &&
     grep -q "Ghostty absent" "$W/sortie" && grep -q "Terminé" "$W/sortie"'

setup   # Ghostty absent, Entrée : installé avec sa config, Ptyxis retiré
INSTALLED="ptyxis" REQUIRED="" install
check "install.sh propose Ghostty quand il manque et l'installe avec sa config sur Entrée" \
    'grep -q "Ghostty n.est pas installé" "$W/sortie" && grep -q "pacman -S.*ghostty" "$W/log" &&
     cmp -s "$ROOT/terminal/ghostty/config.ghostty" "$W/home/.config/ghostty/config.ghostty" &&
     grep -qx "pacman -Rns --noconfirm ptyxis" "$W/log"'

setup; printf '#!/bin/sh\n' > "$W/bin/ghostty"; chmod +x "$W/bin/ghostty"
INSTALLED="gvfs-mtp" REQUIRED="" install
check "install.sh ne retire rien quand tout est déjà propre" '! grep -q -- "-Rns" "$W/log"'
check "install.sh ne pose pas de question quand Ghostty est déjà là, et pose sa config" \
    '! grep -q "Ghostty n.est pas installé" "$W/sortie" && [ -f "$W/home/.config/ghostty/config.ghostty" ]'
check "install.sh garde le bouton Fermer la session, que GNOME cache quand il n'y a qu'un compte" \
    'grep -qx "gsettings set org.gnome.shell always-show-log-out true" "$W/log"'
check "install.sh pose le thème Macchiato de l'Éditeur de texte et le choisit" \
    'cmp -s "$ROOT/gtk/gtksourceview-5/styles/unsiria-macchiato.xml" "$W/home/.local/share/gtksourceview-5/styles/unsiria-macchiato.xml" &&
     grep -qx "gsettings set org.gnome.TextEditor style-scheme unsiria-macchiato" "$W/log"'

check "install.sh pose le fond flouté de l'écran de connexion (une seule demande de mot de passe)" \
    'grep -qx "sudo bash connexion/connexion.sh $(id -un)" "$W/log"'

setup; rm "$W/base/gjs"   # système sans gjs : l'étape est sautée, le reste continue
INSTALLED="" REQUIRED="" install
ln -s "$(command -v gjs)" "$W/base/gjs"
check "install.sh saute l'écran de connexion quand gjs manque, et va jusqu'au bout" \
    '! grep -q "connexion.sh" "$W/log" && grep -q "Terminé" "$W/sortie"'

# libadwaita peint le bandeau (toast) et les infobulles avec un gris écrit en dur,
# sans passer par les variables de couleur : les deux thèmes GTK 4 doivent les reprendre.
for css in gtk.css gtk.css.opaque; do
    check "$css donne au bandeau la couleur des dialogues et aux infobulles celle des menus" \
        'grep -qE "^toast \{ *background: var\(--dialog-bg-color\); *color: var\(--dialog-fg-color\);" "$ROOT/gtk/gtk-4.0/$css" &&
         grep -qE "^tooltip.background \{ *background-color: var\(--popover-bg-color\); *color: var\(--popover-fg-color\);" "$ROOT/gtk/gtk-4.0/$css"'
done

# --- connexion/connexion.sh --------------------------------------------------------------
# Faux thème du shell, compilé comme le vrai : les trois styles ont la règle du fond de
# connexion (écrite comme dans GNOME 51), plus une autre règle et une image à garder intactes.
T=$W/theme-src
mkdir -p "$T/assets"
for f in dark light high-contrast; do
    printf 'stage { color: white; }\n#lockDialogGroup {\n  background-color: #222226; }\n.login-dialog { color: grey; }\n' > "$T/gnome-shell-$f.css"
    # Fonds gris de GNOME 51 que nos règles doivent remplacer.
    printf '.login-dialog-button.a11y-button { background-color: #404045; }\n.login-dialog-not-listed-button { background-color: #222226; }\n' >> "$T/gnome-shell-$f.css"
    printf '.login-dialog .login-dialog-prompt-entry { background-color: #404045; }\n' >> "$T/gnome-shell-$f.css"
done
echo '<svg/>' > "$T/assets/x.svg"
cat > "$T/theme.xml" <<'XML'
<?xml version="1.0" encoding="UTF-8"?>
<gresources><gresource prefix="/org/gnome/shell/theme">
<file>gnome-shell-dark.css</file><file>gnome-shell-light.css</file><file>gnome-shell-high-contrast.css</file><file>assets/x.svg</file>
</gresource></gresources>
XML
glib-compile-resources --sourcedir="$T" --target="$W/origine.gresource" "$T/theme.xml"
P=$W/racine
THEME=$P/usr/share/gnome-shell/gnome-shell-theme.gresource
REGLE='#lockDialogGroup { background-color: #24273a; background-image: url("file:///var/lib/unsiria-connexion/fond.jpg"); background-size: cover; } /* unsiria-connexion */'
nouveau() { rm -rf "$P"; mkdir -p "$(dirname "$THEME")"; cp "$1" "$THEME"; }
connexion() { PREFIX="$P" bash "$ROOT/connexion/connexion.sh" "$@" > "$W/sortie" 2>&1; }
extrait() { gjs -c 'const {Gio} = imports.gi; print(new TextDecoder().decode(Gio.Resource.load(ARGV[0]).lookup_data(`/org/gnome/shell/theme/${ARGV[1]}`, 0).toArray()))' "$THEME" "$1"; }
a_le_fond() { extrait "$1" | grep -qxF "$REGLE"; }
# Couleurs calculées par le moteur de styles de GNOME (bibliothèques du shell installé).
couleurs() {
    extrait gnome-shell-dark.css > "$W/dark.css"
    GI_TYPELIB_PATH="/usr/lib/gnome-shell:$(ls -d /usr/lib/mutter-[0-9]* | tail -1)" \
        LD_LIBRARY_PATH="/usr/lib/gnome-shell:$(ls -d /usr/lib/mutter-[0-9]* | tail -1)" \
        gjs -m "$ROOT/tests/connexion-couleurs.js" "$W/dark.css" 2>/dev/null
}

nouveau "$W/origine.gresource"; connexion "$(id -un)"
check "connexion.sh met le fond d'écran flouté dans les styles sombre et clair" \
    'a_le_fond gnome-shell-dark.css && a_le_fond gnome-shell-light.css'
check "connexion.sh laisse le style à fort contraste, les autres règles et les images" \
    '[ "$(extrait gnome-shell-high-contrast.css)" = "$(cat "$T/gnome-shell-high-contrast.css")" ] &&
     extrait gnome-shell-dark.css | grep -qx ".login-dialog { color: grey; }" && [ "$(extrait assets/x.svg)" = "<svg/>" ]'
couleurs > "$W/couleurs"
check "connexion.sh rend transparents le bouton d'accessibilité, « Absent de la liste ? » et le compte" \
    'grep -qx "accessibilité : transparent" "$W/couleurs" && grep -qx "absent de la liste : transparent" "$W/couleurs" &&
     grep -qx "compte : transparent" "$W/couleurs" && grep -qx "compte sélectionné : transparent" "$W/couleurs" &&
     grep -qx "compte avec le focus : transparent" "$W/couleurs"'
check "connexion.sh garde un voile clair sur le compte survolé, comme sur les boutons" \
    'grep -qE "^compte survolé : #fafafb (25|26)$" "$W/couleurs"'
check "connexion.sh remplace le contour bleu du compte par un contour blanc discret" \
    'grep -qE "^contour du compte : #fafafb (76|77)$" "$W/couleurs"'
check "connexion.sh met l'encart du mot de passe en voile clair" \
    'grep -qE "^mot de passe : #fafafb (25|26)$" "$W/couleurs"'
check "connexion.sh n'imbrique pas de commentaires (ce qui casserait la règle suivante)" \
    '! grep -qE "/\*([^*]|\*[^/])*/\*" "$W/dark.css"'
check "connexion.sh garde une copie du thème d'origine" \
    'cmp -s "$W/origine.gresource" "$P/usr/local/lib/unsiria/gnome-shell-theme.gresource.origine"'
check "connexion.sh crée le dossier de l'image pour l'utilisateur, lisible par l'écran de connexion" \
    '[ "$(stat -c %a:%U "$P/var/lib/unsiria-connexion")" = "755:$(id -un)" ]'
check "connexion.sh pose la règle pacman et les scripts" \
    'cmp -s "$ROOT/connexion/unsiria-connexion.hook" "$P/etc/pacman.d/hooks/unsiria-connexion.hook" &&
     cmp -s "$ROOT/connexion/connexion-theme.js" "$P/usr/local/lib/unsiria/connexion-theme.js" &&
     [ -x "$P/usr/local/lib/unsiria/connexion.sh" ]'

cp "$THEME" "$W/premier.gresource"; connexion "$(id -un)"
check "connexion.sh relancé ne change plus rien et garde le vrai original" \
    'cmp -s "$W/premier.gresource" "$THEME" && cmp -s "$W/origine.gresource" "$P/usr/local/lib/unsiria/gnome-shell-theme.gresource.origine"'

# Thème déjà modifié par une version précédente du script : refait depuis la copie d'origine.
sed 's/#lockDialogGroup {/#lockDialogGroup { \/* unsiria-connexion *\/ /' "$T/gnome-shell-dark.css" > "$W/ancien.css"
mkdir -p "$W/ancien"; cp -R "$T/." "$W/ancien/"; cp "$W/ancien.css" "$W/ancien/gnome-shell-dark.css"
glib-compile-resources --sourcedir="$W/ancien" --target="$THEME" "$T/theme.xml"
connexion "$(id -un)"
check "connexion.sh met à jour un thème modifié par une version précédente, sans perdre l'original" \
    'a_le_fond gnome-shell-dark.css && a_le_fond gnome-shell-light.css && [ "$(extrait gnome-shell-dark.css | grep -c unsiria-connexion)" -eq 2 ] &&
     cmp -s "$W/origine.gresource" "$P/usr/local/lib/unsiria/gnome-shell-theme.gresource.origine"'

connexion --retire
check "connexion.sh --retire remet le thème d'origine et ne laisse rien" \
    'cmp -s "$W/origine.gresource" "$THEME" && [ ! -e "$P/usr/local/lib/unsiria" ] &&
     [ ! -e "$P/var/lib/unsiria-connexion" ] && [ ! -e "$P/etc/pacman.d/hooks/unsiria-connexion.hook" ]'

sed -i 's/#lockDialogGroup/#autreGroupe/' "$T"/*.css   # thème d'une future version de GNOME
glib-compile-resources --sourcedir="$T" --target="$W/sans-regle.gresource" "$T/theme.xml"
nouveau "$W/sans-regle.gresource"; connexion "$(id -un)"; code=$?
check "thème sans la règle : laissé tel quel, sans faire échouer la mise à jour" \
    '[ "$code" -eq 0 ] && cmp -s "$W/sans-regle.gresource" "$THEME"'

# GNOME mis à jour après l'installation, avec un thème sans la règle : --retire ne doit pas
# remettre par-dessus le thème sauvegardé de la version précédente.
nouveau "$W/origine.gresource"; connexion "$(id -un)"
cp "$W/sans-regle.gresource" "$THEME"; connexion "$(id -un)"; connexion --retire
check "connexion.sh --retire garde le thème d'une version plus récente de GNOME" \
    'cmp -s "$W/sans-regle.gresource" "$THEME"'

# Compte à umask 077 : sudo la garde. Le thème doit rester lisible par l'écran de connexion
# et par la session, sinon GNOME Shell ne démarre plus.
nouveau "$W/origine.gresource"; (umask 077; connexion "$(id -un)")
mode_pose=$(stat -c %a "$THEME"); (umask 077; connexion --retire)
check "connexion.sh laisse le thème lisible par tous, même avec un umask strict" \
    '[ "$mode_pose" = 644 ] && [ "$(stat -c %a "$THEME")" = 644 ]'

# --- restaure.sh ------------------------------------------------------------------------
# Dossier jeux/ absent (il n'est pas dans le dépôt public) : partie sautée.
if [ -f "$ROOT/jeux/gta-larp/restaure.sh" ]; then
CLE=$W/cle
mkdir -p "$CLE/jeu" "$CLE/larp-frontier/bin" "$CLE/faugus"
cp "$ROOT/jeux/gta-larp/restaure.sh" "$CLE/"
echo '{"gameid": "gta-vi", "_home": "/home/x"}' > "$CLE/faugus/gta-vi.json"
restore() { # Faugus, umu, Proton et PowerShell déjà là : seules la copie et la fin tournent.
    local P=$W/home/Faugus/gta-vi
    mkdir -p "$P/drive_c/Program Files/PowerShell/7" "$W/home/.local/share/faugus-launcher" \
        "$W/home/.local/share/Steam/compatibilitytools.d/Proton-GE Latest"
    touch "$P/drive_c/Program Files/PowerShell/7/pwsh.exe"
    for f in "$W/home/.local/share/faugus-launcher/umu-run" "$W/home/.local/share/Steam/compatibilitytools.d/Proton-GE Latest/proton"; do
        printf '#!/bin/sh\n' > "$f"; chmod +x "$f"
    done
    env -i HOME="$W/home" PATH="$W/bin:$W/base" INSTALLED="faugus-launcher" REQUIRED="" bash "$CLE/restaure.sh" > "$W/sortie" 2>&1
}

setup; restore
check "restaure.sh installe rsync puis le retire à la fin" \
    'grep -q "pacman -S.*rsync" "$W/log" && grep -qx "pacman -Rns --noconfirm rsync" "$W/log" && grep -q "Terminé" "$W/sortie"'

setup; printf '#!/bin/sh\nexit 0\n' > "$W/bin/rsync"; chmod +x "$W/bin/rsync"; restore
check "restaure.sh laisse rsync s'il était déjà là" '! grep -q -- "-Rns" "$W/log" && grep -q "Terminé" "$W/sortie"'
fi

echo "$fails échec(s)"
[ "$fails" -eq 0 ]
