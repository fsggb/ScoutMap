# Application Android

`ScoutMap.apk` est IGR ScoutMap dans une vraie application Android, sans passer par le Play Store.
Lien permanent : <https://fsggb.github.io/ScoutMap/ScoutMap.apk> (Android 8 ou plus).

## Comment elle marche

- Les fichiers du site sont **dans l'application** : elle démarre sans attendre le réseau, même la première fois. Les cartes, calculs et recherches viennent d'Internet comme sur le site.
- Elle garde l'adresse `https://fsggb.github.io/ScoutMap/` : mêmes services, mêmes liens, même code. Le site reste la seule source, il n'y a rien à écrire deux fois.
- `android/app/src/main/assets/pont.js` donne à la page ce qui manque à une vue web : Téléchargements, partage, impression, presse-papiers, écran allumé, notifications.
- Le dessin des cartes et de la 3D utilise le moteur de Chrome présent dans le téléphone (« Android System WebView »).

## Mises à jour

1. **Le contenu** (tout ce qui est hors du dossier `android/`) : chaque envoi sur `main` publie `appli/site.zip` à côté du site. L'application le télécharge seule, le vérifie, et l'utilise au lancement suivant. **Rien à réinstaller.**
2. **La partie Android** (dossier `android/`) : augmenter le nombre de `android/noyau.txt` et publier une nouvelle version. L'application propose alors de télécharger le nouvel APK.
3. **Chaque version GitHub** contient `ScoutMap.apk`. Il est reconstruit si la clé de signature est dans les secrets du dépôt, sinon c'est `android/ScoutMap.apk` qui est joint. C'est aussi ce fichier que le site propose : le refaire avec `scripts/apk.sh android/ScoutMap.apk` quand la partie Android change.

## Clé de signature

Android n'accepte une mise à jour que si elle est signée avec la même clé. **Clé perdue = tout le monde doit désinstaller puis réinstaller.** Elle n'est jamais dans le dépôt.
Pour que GitHub construise l'APK : *Settings › Secrets and variables › Actions*, deux secrets :

- `CLE_APPLI` : le fichier de clé en base64 ;
- `CLE_APPLI_MDP` : son mot de passe.

À la main : `CLE_FICHIER=… CLE_MOT_DE_PASSE=… scripts/apk.sh android/ScoutMap.apk`.

## Mise à jour toute seule

- **Le contenu** (cartes, outils, interface) : l'application regarde au lancement puis toutes les heures au plus si `appli/site.json` est plus récent, télécharge `appli/site.zip`, le vérifie, et s'en sert dès qu'elle passe en arrière-plan ou au lancement suivant.
- **La partie Android** (`android/noyau.txt` augmenté) : elle télécharge `ScoutMap.apk` et se remplace elle-même (`Maj.java`). Android 12 et plus : en arrière-plan et sans rien demander, une fois l'autorisation « installer des applications inconnues » accordée à ScoutMap (Android l'exige ; elle est demandée à la première de ces mises à jour). Android 8 à 11 : Android exige une confirmation, un message propose « Installer ».
- Rien ne se fait pendant un partage, un appel, un suivi de position, un téléchargement, une saisie ou une impression (`SM.occupe`).
- Le noyau 1 (version 2.17) ne savait pas se remplacer : il faut installer une fois la version suivante à la main, par-dessus.

Le bouton « Installer l’application » du site propose toujours les deux : la version multi-appareils (le site installé) et l’application Android.

## Essais

`scripts/essai-android.sh` (lancé par `.github/workflows/android.yml` dans un Android simulé) : premier démarrage sans réseau, cartes en ligne, enregistrement, position, impression, bouton Retour, mise à jour du contenu, puis remplacement de l'application par elle-même.
