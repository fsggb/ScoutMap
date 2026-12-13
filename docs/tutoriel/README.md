# Tutoriels vidéo de ScoutMap

Quatre vidéos avec narration (voix de synthèse, pas de sous-titres incrustés : YouTube les génère automatiquement) : `assets/tuto-global.mp4`, `tuto-route.mp4`, `tuto-az.mp4`, `tuto-game.mp4`, avec leurs affiches `assets/tuto-poster-*.png`. Elles s'ouvrent depuis l'accueil (« Tutoriels vidéo ») et le menu Aide.

## Les refaire après un changement d'interface

Elles sont générées par `video.js` : un vrai navigateur joue le scénario sur l'application locale (curseur visible à chaque étape), enregistre l'écran, synthétise la voix de chaque phrase (`voix.js`), puis ffmpeg assemble le MP4 (voix posée au bon moment, temps de calcul de la voix coupé au montage pour que tout s'enchaîne sans attente visible).

```
npm i -D playwright && npx playwright install chromium     # une fois
node docs/tutoriel/video.js global      # ou route, az, game, tout
```

Voix (XTTS-v2, voix « Damien Black ») : installation et licence (CPML, usage non commercial, confirmation explicite requise) dans `fsggb/outils-ia-cloud`, dossier `synthese-vocale/`. Le serveur persistant (`serveur_xtts.py`, un seul chargement du modèle pour toute une vidéo) doit être joignable ; variables `XTTS_PYTHON` et `XTTS_SERVEUR` dans `voix.js` si l'installation n'est pas aux emplacements par défaut.

- Les scénarios sont dans l'objet `SCENARIOS` de `video.js` : une étape = `say('phrase', durée)` (affichée nulle part, seulement dite) puis une action (`click`, `clickMap`, `type`, `view`…). Pour modifier une vidéo, modifier ses phrases et ses actions.
- Si un élément de l'interface a changé de nom, le script le signale (« étape manquée … ») et continue : corriger le sélecteur.
- Il faut un accès au réseau (fonds de carte IGN, calcul d'itinéraire) ; en environnement cloud, passer par le proxy sortant (déjà fait dans `video.js` via `HTTPS_PROXY`).

`tuto.js`, `cards.js` et `compose.py` sont une méthode encore plus ancienne (voix Piper, non réutilisée ici) : conservés pour mémoire, plus utilisés.

## Présentation

Une présentation Google (« ScoutMap – Tutoriel de prise en main (FSGGB) ») reprend les mêmes sujets en diapositives, pour une formation en groupe.
