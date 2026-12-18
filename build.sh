#!/bin/bash
set -eu
cd "$(dirname "$0")"
dest=build/Snowball.app/Contents
mkdir -p "$dest"/{MacOS,Resources}
bash brand/package.sh
cp native/Info.plist "$dest"
cp agent/snowball.mjs "$dest/Resources/"
cp brand/beats.webp "$dest/Resources/"
rm -f "$dest/Resources/coach.py"
node_modules/.bin/vite build web --base=./ --outDir ../build/assets --emptyOutDir >/dev/null
python3 - <<'PY'
import glob,pathlib
def contents(ext): return pathlib.Path(glob.glob('build/assets/assets/*.'+ext)[0]).read_text()
src=pathlib.Path('web/index.html').read_text()
src=src.replace('</head>','<style>'+contents('css')+'</style></head>').replace('<script type="module" src="./ui.jsx"></script>','<script type="module">'+contents('js').replace('</script>',r'<\/script>')+'</script>')
pathlib.Path('build/Snowball.app/Contents/Resources/index.html').write_text(src)
PY
extra=(native/main.swift native/Setup.swift native/Archive.swift native/Follow.swift native/Visual.swift native/Audio.swift native/LocalModel.swift native/Surfaces.swift native/Halo.swift)
swiftc -j 6 -swift-version 5 "${extra[@]}" -o "$dest/MacOS/Snowball"
codesign --force --sign - build/Snowball.app
codesign --verify --strict build/Snowball.app
