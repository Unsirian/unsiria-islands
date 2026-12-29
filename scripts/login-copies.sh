#!/usr/bin/env bash
# Hands the login screen's extension its copies of the desktop's files. To run after changing one of
# them: the login screen cannot read an extension installed in an account.
set -euo pipefail
cd "$(dirname "$0")/.."
from=unsiria-islands@unsiria to=login/unsiria-islands-login@unsiria
mkdir -p "$to/lib" "$to/icons"
cp "$from"/{quickMenu,caffeine,tooltip,highContrast}.js "$to/"
cp "$from"/lib/{buttonGrid,loginButtons}.js "$to/lib/"
cp "$from"/lib/{blackout,islandOrder}.js "$to/"
cp "$from"/icons/*.svg "$to/icons/"
cp "$from/stylesheet.css" "$to/desktop.css"
