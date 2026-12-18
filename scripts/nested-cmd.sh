#!/usr/bin/env bash
# Exécute une commande dans la session GNOME de test (son bus D-Bus, réglages keyfile).
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/remote.conf
cmd=$(printf '%q ' "$@")
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "export DBUS_SESSION_BUS_ADDRESS=\$(cat /tmp/unsiria-islands-bus) GSETTINGS_BACKEND=keyfile; $cmd"
