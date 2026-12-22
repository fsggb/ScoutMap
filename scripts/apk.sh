#!/usr/bin/env bash
# Construit l'application Android signée : scripts/apk.sh <fichier.apk>   (clé : variables CLE_FICHIER et CLE_MOT_DE_PASSE)
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CLE_FICHIER:?clé de signature absente}" "${CLE_MOT_DE_PASSE:?mot de passe de la clé absent}"
scripts/site.sh android/build/embarque/site
rm -f android/build/embarque/site/assets/tuto-*.mp4   # les vidéos d'aide restent en ligne
(cd android && ./gradlew -q assembleRelease)
cp android/app/build/outputs/apk/release/app-release.apk "$1"
