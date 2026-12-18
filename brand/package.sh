#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
icons=build/Snowball.iconset
dest=build/Snowball.app/Contents/Resources
mkdir -p "$icons" "$dest"
for size in 16 32 128 256 512; do
  for multiple in 1 2; do
    suffix=""; if [ "$multiple" = 2 ]; then suffix="@2x"; fi
    side=$((size*multiple))
    sips -z "$side" "$side" brand/Snowball.png --out "$icons/icon_${size}x${size}${suffix}.png" >/dev/null
  done
done
iconutil -c icns "$icons" -o "$dest/Snowball.icns"
cp "$icons/icon_128x128.png" "$dest/face.png"
for lib in @openuidev/{react-lang,lang-core,devtools,observability} react react-dom scheduler zod; do
  if [ -f "node_modules/$lib/LICENSE" ]; then
    echo "$lib"
    cat "node_modules/$lib/LICENSE"
    echo
  fi
done > "$dest/Notices.txt"
