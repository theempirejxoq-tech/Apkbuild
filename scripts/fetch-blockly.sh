#!/usr/bin/env bash
set -euo pipefail
out=app/src/main/assets/blockly
tmp=$(mktemp -d)
npm pack blockly@11.1.1 --pack-destination "$tmp" >/dev/null
tar -xzf "$tmp"/blockly-11.1.1.tgz -C "$tmp"
mkdir -p "$out"
cp -r "$tmp"/package/{blockly_compressed.js,blocks_compressed.js,media,LICENSE} "$out"/
cp "$tmp"/package/msg/en.js "$out"/
