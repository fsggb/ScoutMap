#!/usr/bin/env bash
# Assemble le site prêt à publier dans le dossier donné : sert à GitHub Pages et à l'application Android.
#   scripts/site.sh <dossier>            la clé SCAN 25 (facultative) vient de la variable SCAN25_KEY
#   scripts/site.sh <dossier> --appli    ajoute appli/site.zip et appli/site.json : la mise à jour que l'application Android télécharge seule
set -euo pipefail
cd "$(dirname "$0")/.."
out="$1"; sha=$(git rev-parse --short=8 HEAD); date=$(git log -1 --format=%ct)
rm -rf "$out"; mkdir -p "$out"
cp -a index.html sw.js manifest.webmanifest CHANGELOG.md assets css js "$out/"
# Versionne le CSS et le JS : un navigateur ne peut plus mélanger ancien cache et nouvelle page
sed -i "s/__V__/$sha/g" "$out/index.html" "$out/sw.js"
# Clé SCAN 25 : injectée seulement si elle est valide (32 caractères hexadécimaux)
if printf '%s' "${SCAN25_KEY:-}" | grep -Eq '^[0-9a-fA-F]{32}$'; then sed -i "s/__SCAN25_KEY__/${SCAN25_KEY}/" "$out/js/app.js"; echo "Clé SCAN 25 injectée"; fi
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)
printf '{"version":"%s","build":"%s","date":%s}\n' "$version" "$sha" "$date" > "$out/version.json"
if [ "${2:-}" = "--appli" ]; then
  mkdir -p "$out/appli"
  cp android/ScoutMap.apk "$out/ScoutMap.apk"   # l'application signée, à télécharger
  (cd "$out" && zip -q -r -X appli/site.zip . -x 'assets/tuto-*.mp4' 'appli/*' ScoutMap.apk)
  printf '{"version":"%s","build":"%s","date":%s,"noyau":%s,"sha256":"%s"}\n' "$version" "$sha" "$date" "$(tr -d '[:space:]' < android/noyau.txt)" "$(sha256sum "$out/appli/site.zip" | cut -d' ' -f1)" > "$out/appli/site.json"
fi
