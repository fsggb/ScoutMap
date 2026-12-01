#!/bin/sh
# Construit le site de ScoutMap pour Cloudflare : exactement ce que publiait GitHub Pages (voir .github/workflows/pages.yml).
# Commande de build de Cloudflare (Workers Builds) : sh scripts/construire-worker.sh
set -e
rm -rf build && mkdir build
cp -a index.html sw.js manifest.webmanifest CHANGELOG.md assets css js build/
# Versionne le CSS et le JS : un navigateur ne peut plus mélanger ancien cache et nouvelle page
v=$(printf '%s' "${WORKERS_CI_COMMIT_SHA:-$(git rev-parse HEAD 2>/dev/null || echo local)}" | cut -c1-8)
sed -i "s/__V__/$v/g" build/index.html build/sw.js
# Clé SCAN 25 (facultative) : variable « SCAN25_KEY » des paramètres de build ; injectée seulement si elle fait 32 caractères hexadécimaux
if printf '%s' "${SCAN25_KEY:-}" | grep -Eq '^[0-9a-fA-F]{32}$'; then sed -i "s/__SCAN25_KEY__/${SCAN25_KEY}/" build/js/app.js; echo "Clé SCAN 25 injectée"; fi
echo "$(find build -type f | wc -l) fichiers"
