# Tutoriels vidéo de ScoutMap

Des vidéos courtes (3 minutes au plus), une par sujet, avec voix, sans sous-titres (YouTube les ajoute tout seul). Elles s'ouvrent depuis l'accueil (« Tutoriels vidéo ») et le menu Aide.

| Sujet | Scénario | Vidéo |
|---|---|---|
| Itinéraire et azimuts, pour débuter | `itineraire.js` | `assets/tuto-route.mp4` |
| Survol en 3D | `survol.js` | `assets/tuto-vol.mp4` |
| Ciel et météo | `ciel.js` | à refaire avec le nouvel écran météo |
| Grand jeu (ancienne méthode, `video.js`) | `video.js` | `assets/tuto-game.mp4` |

## Refaire une vidéo, ou en ajouter une

Un scénario est une liste d'étapes : une phrase dite, et ce qu'on fait pendant. Le reste est automatique.

1. `node docs/tutoriel/film.js repere <scénario> <dossier>` : répétition. Le programme clique partout une fois et note où est chaque bouton.
2. `node docs/tutoriel/film.js tourne <scénario> <dossier>` : tournage sans interruption. Avant chaque clic, il attend que tout soit chargé, et il date chaque action à la milliseconde dans `journal.json`.
3. `voix.py` : chaque phrase est synthétisée (XTTS-v2), réécoutée (Whisper) et refaite si elle n'est pas fidèle au texte.
4. `montage.py` : coupe les attentes d'après le journal, dessine la souris, pose la voix (`SOUS_TITRES=1` ajoute des sous-titres et un fichier `.srt`).

Les étapes 3 et 4 lisent `scen.json`, la liste des étapes (`cle`, `dire`, `avant`, `carton`, `film`, `haut`) exportée du scénario. Ne pas lancer la voix et le tournage en même temps : ils se ralentissent beaucoup. Il faut un accès au réseau (cartes IGN, calcul d'itinéraire, météo).

## Les astuces de la page d'accueil

`node docs/tutoriel/astuces.js` retourne les six petits films (`assets/astuces/*.mp4`, avec une image fixe `.webp` pour le hors connexion). Quelques secondes, sans son ni texte dans l'image : la phrase est écrite dessous, dans `src/app/15-accueil.js`. Pour n'en refaire qu'un : `node docs/tutoriel/astuces.js relief`.

## Présentation

Une présentation Google (« ScoutMap – Tutoriel de prise en main (FSGGB) ») reprend les mêmes sujets en diapositives, pour une formation en groupe.
