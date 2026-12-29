#!/usr/bin/env bash
# Builds in dist/:
# - the extension .zip (for extensions.gnome.org);
# - the full pack for a fresh GNOME: extension, app colors, terminal, Unsiria-Round icon
#   theme (Tela Circle dark, master, + icons/custom), login screen background (login/),
#   install.sh and uninstall.sh.
# The pack is assembled on the target machine: Tela Circle's script needs Linux. Tela Circle
# is fetched here and sent over: the target machine does not need git.
# On Linux, without scripts/remote.conf, everything is done on this computer.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -e scripts/remote.conf ] || [ "$(uname)" != Linux ]; then
    source scripts/remote.conf
else
    UUID=unsiria-islands@unsiria HOST=localhost SSH_OPTS=()
    ssh() { shift; bash -c "$*"; }
    tar() { bsdtar "$@"; }
fi
mkdir -p dist
rm -f "dist/$UUID.shell-extension.zip" dist/unsiria-pack.zip
if command -v zip >/dev/null; then
    (cd "$UUID" && COPYFILE_DISABLE=1 zip -qrX "../dist/$UUID.shell-extension.zip" . -x '.*' -x '*/.*')
else
    (cd "$UUID" && bsdtar --format zip --exclude '.*' --exclude '*.compiled' -cf "../dist/$UUID.shell-extension.zip" -- *)
fi

echo "Assembling the pack on $HOST (Tela Circle master)…"
REMOTE=/tmp/unsiria-pack-build
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "rm -rf $REMOTE && mkdir -p $REMOTE/pack $REMOTE/custom"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -cf - README.md LICENSE install.sh uninstall.sh old-packs.sha256 gnome gtk qt terminal login session wallpaper "dist/$UUID.shell-extension.zip" \
    | ssh "${SSH_OPTS[@]}" "$HOST" bash -s -c "'tar -xf - -C $REMOTE/pack && mv $REMOTE/pack/dist/* $REMOTE/pack/ && rmdir $REMOTE/pack/dist'"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -C icons/custom -cf - . \
    | ssh "${SSH_OPTS[@]}" "$HOST" tar -xf - -C "$REMOTE/custom"
# No working copy here: a Mac disk does not tell upper and lower case apart in names.
TELA=$(mktemp -d)
trap 'rm -rf "$TELA"' EXIT
git clone -q --bare --depth 1 https://github.com/vinceliuice/Tela-circle-icon-theme "$TELA"
git -C "$TELA" archive HEAD | ssh "${SSH_OPTS[@]}" "$HOST" bash -s -c "'mkdir $REMOTE/src && tar -xf - -C $REMOTE/src'"
git -C "$TELA" log -1 --format="Tela-circle master %h, %cs" | ssh "${SSH_OPTS[@]}" "$HOST" bash -s -c "'cat > $REMOTE/version'"
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<'EOS' > dist/unsiria-pack.zip
set -euo pipefail
REMOTE=/tmp/unsiria-pack-build
cd $REMOTE
mkdir -p out pack/icons

src/install.sh -d $REMOTE/out standard >/dev/null
cd out

# Standalone theme made from the dark variant: what it borrows from the base variant (through
# links) is really copied into it, only once; later links to the same thing point to that
# copy.
name=Unsiria-Round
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
find $name -xtype l -delete   # links that already lead nowhere in Tela Circle
sed -i "s/^Name=.*/Name=$name/; s/^Comment=.*/Comment=Tela Circle dark, plus the icons drawn for Unsiria/" $name/index.theme
cp ../version $name/UPSTREAM-VERSION
cp ../src/AUTHORS $name/AUTHORS   # the authors of Tela Circle and of its sources
cp -R ../custom/. $name/   # your icons on top
mv $name ../pack/icons/
cd ../pack && bsdtar --format zip -cf - .
cd / && rm -rf $REMOTE
EOS
unzip -l "dist/$UUID.shell-extension.zip" | tail -1
unzip -l dist/unsiria-pack.zip | grep -v 'icons/Unsiria-[A-Za-z]*/.'
ls -la dist/
