#!/bin/sh
# Couleurs communes à toutes les applications de la fédération (thème clair et thème sombre).
# L'outil et la palette sont dans le dépôt de l'intranet, dossier « charte » (clone à côté de celui-ci, ou INTRANET=/chemin).
# À relancer après avoir ajouté une couleur dans css/style.css. « sh scripts/charte.sh --verifier » : contrôle seulement.
cd "$(dirname "$0")/.." || exit 1
I="${INTRANET:-../intranet}"; [ -d "$I/charte" ] || I=../ScoutHub
[ "$1" = --verifier ] || cp "$I/theme.js" js/theme.js
node "$I/charte/convertir.mjs" "$@" --papier ".sheet,.leaflet-pane,.leaflet-control-container,.th-page" --sombre-dans ".leaflet-popup-pane" --barre ".menubar" css/couleurs.css css/style.css
