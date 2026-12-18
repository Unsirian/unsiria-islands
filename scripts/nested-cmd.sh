#!/usr/bin/env bash
# Runs a command in the GNOME test session (its D-Bus bus, keyfile settings).
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/remote.conf
cmd=$(printf '%q ' "$@")
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "export DBUS_SESSION_BUS_ADDRESS=\$(cat /tmp/unsiria-islands-bus) GSETTINGS_BACKEND=keyfile; $cmd"
