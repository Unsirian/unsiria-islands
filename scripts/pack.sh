#!/usr/bin/env bash
# Prépare dans dist/ :
# - le .zip de l'extension (pour extensions.gnome.org) ;
# - le pack complet pour un GNOME tout neuf : extension, couleurs des applis, terminal,
#   thème d'icônes Unsiria-Rond (Tela Circle sombre, master, + icons/mes-icones), fond de
#   l'écran de connexion (connexion/) et install.sh.
# Le pack est assemblé sur la machine cible : le script de Tela Circle demande Linux. Tela
# Circle est récupéré ici puis envoyé là-bas : la machine cible n'a pas besoin de git.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/remote.conf
mkdir -p dist
rm -f "dist/$UUID.shell-extension.zip" dist/unsiria-pack.zip
(cd "$UUID" && COPYFILE_DISABLE=1 zip -qrX "../dist/$UUID.shell-extension.zip" . -x '.*' -x '*/.*')

echo "Assemblage du pack sur $HOST (Tela Circle master)…"
REMOTE=/tmp/unsiria-pack-build
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "rm -rf $REMOTE && mkdir -p $REMOTE/pack $REMOTE/mes-icones"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -cf - README.md LICENSE install.sh gtk terminal connexion "dist/$UUID.shell-extension.zip" \
    | ssh "${SSH_OPTS[@]}" "$HOST" bash -s -c "'tar -xf - -C $REMOTE/pack && mv $REMOTE/pack/dist/* $REMOTE/pack/ && rmdir $REMOTE/pack/dist'"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -C icons/mes-icones -cf - . \
    | ssh "${SSH_OPTS[@]}" "$HOST" tar -xf - -C "$REMOTE/mes-icones"
# Sans copie de travail ici : un disque de Mac confond majuscules et minuscules dans les noms.
TELA=$(mktemp -d)
trap 'rm -rf "$TELA"' EXIT
git clone -q --bare --depth 1 https://github.com/vinceliuice/Tela-circle-icon-theme "$TELA"
git -C "$TELA" archive HEAD | ssh "${SSH_OPTS[@]}" "$HOST" bash -s -c "'mkdir $REMOTE/src && tar -xf - -C $REMOTE/src'"
git -C "$TELA" log -1 --format="Tela-circle master %h du %cs" | ssh "${SSH_OPTS[@]}" "$HOST" bash -s -c "'cat > $REMOTE/version'"
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<'EOS' > dist/unsiria-pack.zip
set -euo pipefail
REMOTE=/tmp/unsiria-pack-build
cd $REMOTE
mkdir -p out pack/icons

src/install.sh -d $REMOTE/out standard >/dev/null
cd out

# Thème autonome fait de la version sombre : ce qu'elle emprunte à la version de base (par
# liens) y est copié pour de vrai, une seule fois ; les liens suivants vers la même chose
# pointent sur cette copie.
name=Unsiria-Rond
cp -a Tela-circle-dark $name
declare -A copied=()
while read -r link; do
    real=$(readlink -f "Tela-circle-dark/${link#"$name"/}")
    case "$real" in "$PWD/Tela-circle-dark"/*|"$PWD/Tela-circle-dark") continue ;; "$PWD"/*) ;; *) continue ;; esac
    rm "$link"
    if [ -n "${copied[$real]:-}" ]; then ln -sr "${copied[$real]}" "$link"
    else cp -a "$real" "$link"; copied[$real]=$link; fi
done < <(find $name -type l | sort)
rm -f $name/icon-theme.cache
sed -i "s/^Name=.*/Name=$name/; s/^Comment=.*/Comment=Tela Circle sombre, complété par les icônes dessinées pour Unsiria/" $name/index.theme
cp ../version $name/VERSION-ORIGINE
cp ../src/AUTHORS $name/AUTHORS   # les auteurs de Tela Circle et de ses sources
cp -R ../mes-icones/. $name/   # tes icônes par-dessus
mv $name ../pack/icons/
cd ../pack && bsdtar --format zip -cf - .
cd / && rm -rf $REMOTE
EOS
unzip -l "dist/$UUID.shell-extension.zip" | tail -1
unzip -l dist/unsiria-pack.zip | grep -v 'icons/Unsiria-[A-Za-z]*/.'
ls -la dist/
