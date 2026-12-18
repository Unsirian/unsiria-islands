#!/usr/bin/env bash
# Copies lib/ and tests/ to the target machine and runs the tests with gjs.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/remote.conf
REMOTE=/tmp/unsiria-islands-tests
paths=(tests)
[ -d "$UUID/lib" ] && paths+=("$UUID/lib")
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "rm -rf $REMOTE && mkdir -p $REMOTE"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -cf - "${paths[@]}" | ssh "${SSH_OPTS[@]}" "$HOST" tar -xf - -C "$REMOTE"
ssh "${SSH_OPTS[@]}" "$HOST" bash -s <<< "cd $REMOTE && gjs -m tests/run.js"
