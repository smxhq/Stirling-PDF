#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 022
export NODE_OPTIONS=--max-old-space-size=10000
node_modules/.bin/vite build --mode offline --outDir dist-offline
/usr/bin/python3 offline/check_bundle.py
mkdir -p build
stage=$(mktemp -d build/package.XXXXXXXX)
trap 'rm -rf -- "$stage"' EXIT
dest="$stage/usr/lib/stirling-offline"
mkdir -p "$stage"/{DEBIAN,usr/bin,usr/share/applications,usr/share/doc/stirling-offline} "$dest"/{offline,node_modules}
cp -r dist-offline "$dest/"
cp offline/{desktop.mjs,launch.py,worker.py} "$dest/offline/"
cp -r node_modules/playwright-core "$dest/node_modules/"
# Supply a matching Node license from the build host's distribution.
node_license=${NODE_LICENSE:-$(dirname "$(command -v node)")/../LICENSE}
if [[ ! -f "$node_license" ]]; then
  node_license=$(python3 -c 'from pathlib import Path; import playwright; print(Path(playwright.__file__).parent / "driver/LICENSE")')
  test "$(readlink -f "$(dirname "$node_license")/node")" = "$(readlink -f "$(command -v node)")"
fi
grep -q 'Node.js' "$node_license"
install -m755 "$(command -v node)" "$dest/offline/node"
cp "$node_license" "$stage/usr/share/doc/stirling-offline/Node-LICENSE"
mkdir "$dest/offline/tessdata"
cp -r /usr/share/tesseract-ocr/5/tessdata/{eng.traineddata,configs,pdf.ttf} "$dest/offline/tessdata/"
cp /usr/share/doc/tesseract-ocr-eng/copyright "$stage/usr/share/doc/stirling-offline/tessdata-copyright"
cp /usr/share/common-licenses/Apache-2.0 "$stage/usr/share/doc/stirling-offline/"
cp ../LICENSE "$stage/usr/share/doc/stirling-offline/copyright"
cp src/assets/3rdPartyLicenses.json "$stage/usr/share/doc/stirling-offline/"
cat > "$stage/DEBIAN/control" <<'CONTROL'
Package: stirling-offline
Version: 3.6.1-1
Architecture: amd64
Maintainer: Local Build <local@localhost>
Depends: chromium, libseccomp2, python3, python3-pikepdf (>= 9), python3-pil, python3-reportlab, poppler-utils, ghostscript, tesseract-ocr
Description: Local Stirling PDF core editor with an isolated Chromium window
CONTROL
cat > "$stage/usr/bin/stirling-offline" <<'LAUNCH'
#!/bin/sh
exec /usr/bin/python3 -I /usr/lib/stirling-offline/offline/launch.py
LAUNCH
cat > "$stage/usr/share/applications/stirling-offline.desktop" <<'MENU'
[Desktop Entry]
Type=Application
Name=Stirling Offline
Exec=/usr/bin/stirling-offline
Icon=/usr/lib/stirling-offline/dist-offline/modern-logo/logo192.png
Categories=Office;Viewer;
Terminal=false
MENU
chmod -R a+rX "$stage"
chmod 755 "$stage/DEBIAN" "$stage/usr/bin/stirling-offline"
dpkg-deb --root-owner-group -Zxz -z3 --build "$stage" build/stirling-offline.deb
