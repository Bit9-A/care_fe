#!/usr/bin/env bash
# Empaqueta un build en su bundle OTA y sube la versión del manifest.
#
#   scripts/ota-pack.sh <mobile|totem|tv> <dist-dir>
#
# Si el contenido del build no cambió desde el bundle anterior, no toca nada:
# así un redeploy no fuerza una actualización en los equipos.
set -euo pipefail

TARGET="${1:?falta el target (mobile|totem|tv)}"
DIST="${2:?falta el directorio dist}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPDATES="${OTA_UPDATES_DIR:-$ROOT_DIR/frontend/public/updates}/$TARGET"
MANIFEST="$UPDATES/manifest.json"

if [ ! -f "$DIST/index.html" ]; then
  echo "  ✗ $DIST no tiene index.html"
  exit 1
fi

if ! mkdir -p "$UPDATES" 2>/dev/null || [ ! -w "$UPDATES" ]; then
  echo "  ✗ sin permiso para escribir en $UPDATES"
  echo "    dueño actual: $(ls -ld "$UPDATES" 2>/dev/null | awk '{print $3":"$4}')"
  echo "    corregí con: sudo chown -R \$(id -u):\$(id -g) \"\$(git rev-parse --show-toplevel)\""
  exit 1
fi

# Huella del contenido: los nombres con hash de Vite cambian solo si cambia el
# bundle, así que nombres + tamaños identifican el build.
CONTENT_HASH="$(
  cd "$DIST"
  find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1
)"

if [ -f "$MANIFEST" ] && [ -f "$UPDATES/bundle.zip" ]; then
  STORED_HASH="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('content',''))" "$MANIFEST")"
  STORED_VERSION="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('version','?'))" "$MANIFEST")"
  if [ "$CONTENT_HASH" = "$STORED_HASH" ]; then
    echo "  = $TARGET sin cambios ($STORED_VERSION)"
    exit 0
  fi
fi

rm -f "$UPDATES/bundle.zip"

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

python3 - "$MANIFEST" "$CONTENT_HASH" <<'PY'
import json
import sys

path, content = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as handle:
    manifest = json.load(handle)

parts = manifest.get("version", "0.0.0").split(".")
parts[-1] = str(int(parts[-1]) + 1)
manifest["version"] = ".".join(parts)
manifest["content"] = content

with open(path, "w", encoding="utf-8") as handle:
    json.dump(manifest, handle, separators=(",", ":"))
    handle.write("\n")

print(f"  {manifest['version']}")
PY

echo "  ✓ $TARGET $(basename "$UPDATES")/bundle.zip"
