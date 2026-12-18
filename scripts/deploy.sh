#!/usr/bin/env bash
# Copie l'extension sur la machine cible et compile son schéma. N'active rien.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/remote.conf
DEST=.local/share/gnome-shell/extensions
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "rm -rf ~/$DEST/$UUID && mkdir -p ~/$DEST"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -cf - "$UUID" | ssh "${SSH_OPTS[@]}" "$HOST" tar -xf - -C "$DEST"
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "[ -d ~/$DEST/$UUID/schemas ] && glib-compile-schemas ~/$DEST/$UUID/schemas; true"
echo "déployé"
