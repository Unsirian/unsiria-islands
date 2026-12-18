#!/usr/bin/env bash
# Lance (start) ou arrête (stop) une session GNOME de test dans une fenêtre,
# avec des réglages séparés (keyfile) pour ne pas toucher la vraie session.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/remote.conf
case "${1:-}" in
start)
    ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<EOS
set -e
eval "\$(systemctl --user show-environment | grep -E '^(WAYLAND_DISPLAY|DISPLAY|XDG_RUNTIME_DIR)=' | sed 's/^/export /')"
rm -f /tmp/unsiria-islands-bus
systemd-run --user --collect --unit=unsiria-islands-nested \
    -E WAYLAND_DISPLAY="\$WAYLAND_DISPLAY" -E DISPLAY="\$DISPLAY" -E XDG_RUNTIME_DIR="\$XDG_RUNTIME_DIR" \
    -E GSETTINGS_BACKEND=keyfile \
    dbus-run-session -- bash -c 'echo "\$DBUS_SESSION_BUS_ADDRESS" > /tmp/unsiria-islands-bus; gsettings set org.gnome.shell enabled-extensions "[\"$UUID\"]"; exec gnome-shell --devkit --wayland ${NESTED_FLAGS:-}'
for i in \$(seq 1 30); do [ -s /tmp/unsiria-islands-bus ] && break; sleep 0.5; done
echo "session de test lancée"
EOS
    ;;
stop)
    ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "systemctl --user stop unsiria-islands-nested 2>/dev/null || true; rm -f \$XDG_RUNTIME_DIR/gnome-shell-disable-extensions; echo 'session de test arrêtée'"
    ;;
log)
    ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "journalctl --user -u unsiria-islands-nested --no-pager -n ${2:-60} -o cat"
    ;;
*)
    echo "usage: $0 start|stop|log [lignes]" >&2; exit 2
    ;;
esac
