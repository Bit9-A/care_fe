#!/usr/bin/env bash
# Empaqueta un build en su bundle OTA y sube la versión del manifest.
#
#   scripts/ota-pack.sh <mobile|totem|tv> <dist-dir>
#
# El bundle queda en frontend/public/updates/<target>/bundle.zip, que es lo que
# el frontend publicado sirve en https://<sitio>/updates/<target>/.
set -euo pipefail

TARGET="${1:?falta el target (mobile|totem|tv)}"
DIST="${2:?falta el directorio dist}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPDATES="${OTA_UPDATES_DIR:-$ROOT_DIR/frontend/public/updates}/$TARGET"

if [ ! -f "$DIST/index.html" ]; then
  echo "  ✗ $DIST no tiene index.html"
  exit 1
fi

if ! mkdir -p "$UPDATES" 2>/dev/null || ! rm -f "$UPDATES/bundle.zip" 2>/dev/null; then
  echo "  ✗ sin permiso para escribir en $UPDATES"
  echo "    dueño actual: $(ls -ld "$UPDATES" 2>/dev/null | awk '{print $3":"$4}')"
  echo "    corregí con: sudo chown -R \$(id -u):\$(id -g) \"\$(git rev-parse --show-toplevel)\""
  exit 1
fi

if command -v zip >/dev/null 2>&1; then
  (cd "$DIST" && zip -qr "$UPDATES/bundle.zip" .)
else
  python3 - "$DIST" "$UPDATES/bundle.zip" <<'PY'
import os
import sys
import zipfile

src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
    for base, _, files in os.walk(src):
        for name in files:
            path = os.path.join(base, name)
            archive.write(path, os.path.relpath(path, src))
PY
fi

python3 - "$UPDATES/manifest.json" <<'PY'
import json
import sys

path = sys.argv[1]
with open(path, encoding="utf-8") as handle:
    manifest = json.load(handle)

parts = manifest.get("version", "0.0.0").split(".")
parts[-1] = str(int(parts[-1]) + 1)
manifest["version"] = ".".join(parts)

with open(path, "w", encoding="utf-8") as handle:
    json.dump(manifest, handle, separators=(",", ":"))
    handle.write("\n")

print(f"  {manifest['version']}")
PY

echo "  ✓ $TARGET $(basename "$UPDATES")/bundle.zip"
