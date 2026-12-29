# Architecture de ScoutMap

Site statique servi par GitHub Pages. Aucun framework : JavaScript « classique » (ES5 pour l'essentiel), Leaflet pour la carte, proj4js pour les projections. Tout le texte visible et les commentaires sont en français.

## Chargement (ordre des scripts dans `index.html`)

| Fichier | Rôle |
|---|---|
| `js/geo.js` | Calculs purs : distances, caps, formats, conversions d'azimut, GPX/KML/GeoJSON (`window.Geo`). |
| `js/position.js` | Position GPS filtrée, une seule pour toute l'application (`window.SMGeo`). |
| `js/app.js` | **Le moteur**, généré depuis `src/app/` (voir plus bas). Expose `window.SM`. |
| `js/game.js`, `js/calques.js`, `js/themes*.js` | Grand jeu (outils, thèmes, calques réalistes). `themes*.js` sont chargés à la demande. |
| `js/paginate.js` | Découpage d'un tracé en feuilles A4/A3 (calcul pur, `window.Paginate`). |
| `js/doc.js` | Impression : fenêtre de choix, aperçu éditable, feuilles de route, cartes, onglets de l'impression groupée. |
| `js/grid.js` | Grilles (Lambert-93, UTM, carroyage bleu IGN, lat/lon, quadrillage de jeu). |
| `js/couverture.js` | Réseau mobile : couleurs, antennes, fiche au toucher. |
| `js/reseau.js` | Réseau faible : mode économe, réserve d'altitudes et de prévisions sur l'appareil. |
| `js/offline.js` | Installation, cartes hors connexion (téléchargement, vérification, stockage), service worker. |
| `js/notif.js`, `js/live.js`, `js/chat.js`, `js/appel.js` | Partage en direct (WebSocket chiffré, discussion, appel WebRTC). |
| `js/settings.js` | Page Réglages (catégories, valeurs par défaut). |
| `js/nav.js` | Bouton Retour du navigateur (ne quitte jamais l'application). |
| `sw.js` | Service worker : fichiers de la version en cours servis depuis le cache ; page : réseau 2,5 s au plus, puis cache ; tuiles enregistrées, puis tuiles déjà vues (30 jours), puis réseau. |

Les modules après `app.js` n'accèdent au moteur que par `window.SM` (état `SM.S`, carte `SM.map`, `SM.toast`, `SM.LAYERS`…).

## Le moteur : `src/app/` → `js/app.js`

`js/app.js` est une seule fonction (IIFE) dont toutes les parties partagent les variables internes (`S`, `RT`, `map`, `toast`…). Pour la lire et la modifier facilement, elle est découpée en parties numérotées dans `src/app/` ; `scripts/build.js` les met bout à bout. La partie `00` ouvre la fonction, la `17` la referme et publie `window.SM`.

| Partie | Contenu |
|---|---|
| 00 | État `S` (sauvegardé dans `localStorage`), valeurs par défaut `DEF`, tracés neufs, historique |
| 01 | Fonds et couches (`LAYERS`), SCAN 25, avis de nouvelle version |
| 02 | Carte Leaflet, dates de mise à jour IGN |
| 03 | Sentiers balisés, points d'eau |
| 04 | Échelle, notifications (`toast`), sélection, outils, panneau, barre latérale, ateliers, plein écran |
| 05 | Calques (tracé ouvert + tracés affichés), empreinte `traceSig` |
| 06 | Altitudes, profil, noms de lieux |
| 07–08 | Itinéraire : points, ordre, calcul par tronçons, secours, alertes |
| 09 | Nature du parcours, azimuts, mesures, traces importées |
| 10 | Panneau des calques, bibliothèque (sélection, impression groupée) |
| 11–12 | Travaux enregistrés, fichiers, liens `#projet=`, fenêtres Fonds/Échelle, GPX |
| 13 | Menus contextuels, recherche |
| 14 | Simulation et export vidéo |
| 15 | Annuler/rétablir, menus, clavier, démarrage |
| 16 | Ma position, boussole, carte orientée |
| 17 | Liens d'action et raccourcis de l'application installée, `window.SM` |

## Données

- **État courant** : `localStorage['scoutmap.v3']` (le tracé ouvert, l'interface).
- **Bibliothèque** : `localStorage['scoutmap.projects']`, 40 travaux au plus. Chaque travail peut afficher des tracés d'autres travaux (`S.layers[].pid`) ; à l'ouverture ils sont relus depuis la bibliothèque (jamais de copie périmée), et l'impression écarte les doublons (`traceSig`).
- **Valeurs par défaut** : `localStorage['scoutmap.defaults']` (`route`, `az`, `print`).
- **Cartes hors connexion** : liste dans `localStorage['scoutmap.offline']`, tuiles dans le cache `sm-tiles-v1` (Cache Storage). Tuiles vues : `sm-vues-v1` (1 500 au plus). Relief : `sm-relief-garde` (cartes préparées, jusqu'au niveau 13) et `sm-relief-vu` (400 carrés) ; un carré absent est agrandi depuis celui d'au-dessus. Prévisions : `sm-meteo-v1`.
- **Ateliers** : `S.voir` (consultation, au démarrage) prime sur `S.mode` ; `atelier()` / `setAtelier()` dans la partie 04. Choisir un outil de tracé fait sortir de la consultation.
- **Caméra 3D** (`js/relief3d.js`, « La caméra ») : pendant un geste, on déplace l'œil et le regard (`libre`), jamais le centre de MapLibre, qui peut être caché derrière le relief. `cible(x, y)` donne l'endroit exact sous le doigt, `appuiSol` le sol auquel s'accrocher, `tourner` pivote autour de lui, `approcher` avance vers lui. À la fin, `rendre` redonne la main à MapLibre sans que l'image bouge. Au-dessus du zoom 10,5 seulement ; de plus loin, `bougerLoin`. Les tests `e2e` vérifient que l'endroit touché reste sous les doigts. `pivotDe` choisit autour de quoi tourner : l'endroit touché vu d'en haut, soi-même s'il est loin devant (plus de 3,5 fois la hauteur). Incliner ne fait jamais monter plus haut qu'au départ.
- **Jamais de blanc** (partie 01, « Un fond ne s'efface jamais ») : `assise` est le même fond 2 niveaux plus haut, sous le fond ; `relayer` garde l'ancien fond jusqu'à ce que le nouveau soit dessiné ; Leaflet ne vide plus ses images à chaque vue. En 3D, la couche `assise` joue le même rôle et la finesse du fond est choisie une fois à l'ouverture.
- **Fichiers** : la page web exportée contient tout le site et le travail ; un PDF imprimé contient le travail dans un lien invisible (rouvert par « Ouvrir »).

## Services externes

Géoplateforme IGN (`data.geopf.fr` : tuiles WMTS, itinéraire, altimétrie, géocodage, WFS BD TOPO, catalogue CSW), serveur ScoutHub sur Cloudflare (SCAN 25, partage en direct, relais TURN), Overpass/OpenStreetMap, Waymarked Trails. Toutes les erreurs réseau doivent laisser l'application utilisable (message dans les notifications, pas de blocage).

## Carte en relief (`js/relief3d.js`, `js/altitudes.js`, `js/gestes.js`)

- **Un seul bouton 2D/3D**, toujours présent. Il met en relief le fond affiché, quel qu'il soit. L'interface ne change jamais : le relief (MapLibre GL, `js/vendor/`, chargé au premier usage) est dessiné *sous* la carte Leaflet, dont on remplace seulement le calcul « lieu ↔ point de l'écran ». Clics, points, menus, recherche et jeu utilisent donc le même code qu'en 2D. Les tracés sont recopiés pour épouser le terrain.
- **Maillage maison** (`altitudes.js`) : altitudes brutes de l'IGN (WMS, 32 bits), légèrement lissées. Secours : LiDAR → altitudes IGN → altitudes mondiales.
- **Couches dessinées sur l'appareil** (`peint` dans `LAYERS`) : `peint(z, x, y)` rend une tuile (canvas), utilisée telle quelle à plat (`CouchePeinte`) et en 3D (protocole `peint://`). **Plan IGN HD** (`planHD`, partie 01) : le dessin de l'IGN, encore en essai, plus les noms de lieux ; le plan ordinaire là où il manque et hors connexion. **LiDAR** (`lidarsurf`, `SMAlti.dessin`) : formes du LiDAR et couleurs de la photo ; en 3D, le maillage prend aussi les arbres et les bâtiments (`alti-surf`). **Rues photographiées** (`js/rues.js`).
- **Réseau mobile** (`js/couverture.js`, couche `mobile`) : images et antennes fabriquées par `scripts/couverture.py` à partir des données ouvertes de l'Arcep. `.github/workflows/couverture.yml` vérifie chaque semaine s'il y a du nouveau, range le résultat dans la version GitHub « couverture » (`couverture.zip`, environ 180 Mo, hors du dépôt), puis relance `pages.yml`, qui le déplie dans `couverture/`. Une image = un octet par carré, deux bits par opérateur : l'application choisit les couleurs. La 5G n'a pas de carte publiée, seulement ses antennes. La 3G compte comme « limitée » là où la 4G manque. Les cartes de voix « MTVS », annoncées pour mars 2027, sont prises dès qu'elles existent.
- **Gestes** (`gestes.js`, calculs purs et testés) : les mêmes partout. Un doigt déplace ; deux doigts ensemble (ou qui pivotent) tournent et inclinent ; deux doigts qui s'écartent avancent. Souris : bouton gauche, bouton droit, molette ; clavier : flèches, Maj + flèches, + et −. À plat, la partie 16 applique les mêmes règles.
- **Lever la tête** (`relief3d.js`, état `libre`) : deux états, jamais entre les deux, la carte OU le ciel. `pousser` ne lève la tête que si la carte était déjà à la butée au début du geste et qu'on pousse encore de 12° ; `regler` finit le geste (ciel ou carte) ; `rendre` ramène au même centre et au même zoom. Le relief peut bloquer l'inclinaison dès 58° en montagne : ne jamais prendre ce blocage seul pour une demande de ciel. Événement `smtete`, qui ouvre le ciel sans météo (`E.discret`, sans nuages ni ombres). Vérifié par `e2e/smoke.js`.
- **Jamais sous le terrain** : `auDessus()` redresse la vue avant chaque image. Au plus près, on est debout sur le sol.
- `calibrer()` s'appuie sur des noms internes de MapLibre (`_touchZoom`, `_mouseRotate`…) : à revérifier si la bibliothèque est mise à jour.
- **Survol** (`survol()`, partie 14) : c'est la simulation du parcours, avec une caméra qui la suit (`SM3D.vol`) quand la carte est en relief, à la hauteur `VOL.haut`. Le tracé est une ligne à dégradé (`SM3D.trace` / `tracer`) coupée net au curseur ; les autres tracés sont cachés pendant ce temps. La vidéo (`filmerVol`) refait le vol image par image (VideoEncoder, puis fichier WebM écrit par `js/webm.js`) ; sans VideoEncoder, elle enregistre en direct.
- **Neige au sol** (`js/neige.js`) : images quotidiennes de la NASA (GIBS, gratuites, sans clé) croisées avec les altitudes pour trouver la limite de la neige, corrigée par les chutes prévues (`fraiche`). Dessinée par `SM3D.neige` (sur les photos seulement).
- **Avions en direct** : mis de côté, tout est dans `docs/avions/`.
- **Sommets et réalité augmentée** (`js/reperes.js`, `filmer()` dans `js/ciel.js`) : noms de la BD TOPO de l’IGN, gardés si le relief ne les cache pas ; la vidéo de la caméra prend la place du paysage calculé, qui n’est alors plus dessiné. Le champ de la caméra n’est pas donné par les navigateurs : 64° sur le grand côté, valeur moyenne.
- **Calage de la caméra** (`js/calage.js`) : ligne de crête suivie dans l’image réduite à 160 points, comparée à l’horizon calculé avec les altitudes ; accepté si le résultat est net et identique sur deux images de suite. Vérifié sur de vraies photos de webcams de montagne.
- **Tourner le téléphone** (`js/telephone.js`) : capteurs partagés par le ciel, les photos au sol et le survol (`SM3D.vol(…, regard)` garde la caméra en place).
- **Webcams** (`assets/webcams.json`) : liste tirée d'OpenStreetMap (ODbL) par `scripts/webcams.py`, à relancer de temps en temps. Seulement des liens : les images appartiennent à ceux qui les publient.
- **Adresse de ScoutHub** : `/intranet/` d'abord, `/ScoutHub/` (ancienne, copies dans le dépôt `fsggb.github.io`) en secours (`hubAutre` dans `index.html`, partie 01, `sw.js`, application Android).
- **Ciel et météo** (`js/ciel.js`, trois modes). « ciel » : la carte passe en relief, son ciel devient transparent (`SM3D.transparent`), le vrai ciel est dessiné derrière en suivant la caméra, et `SMLumiere.moment(t)` pose les ombres de l'heure choisie ; en sortant, la carte retrouve l'état mémorisé dans `avant`. « camera » : l'image du téléphone avec les noms des sommets. « rue » : photos Panoramax, à 360° ou ordinaires, avec des flèches au sol ; sans photo à moins de 3 km, un lien ouvre Google Street View (rien n'est envoyé avant le clic). `#meteo-btn` et `#rue-btn` : un clic ouvre, un autre ferme ; ses réglages sont le volet `data-pane="meteo"`. `js/astres.js` (lune, planètes, levers, couleur du ciel : calculs purs et testés, comparés à PyEphem), `js/satellite.js` (altitude des nuages tirée de l'infrarouge EUMETSAT ; étalonnage à ± 4 °C). `js/meteo.js` (prévisions, lune, voûte étoilée : calculs purs et testés), `js/ciel3d.js` (maillage du relief, nuages en volume, brume, étoiles, photos à 360°), `js/ciel.js` (l'écran). Sources : Open-Meteo et MET Norway (comparées), Panoramax pour les photos au sol, d3-celestial pour les étoiles (`js/vendor/etoiles.js`).
- **Air** (`js/air.js`). Nuages vus d'en haut : une couche MapLibre de nappes empilées entre la base et le sommet, visible sous le zoom 10,8, dessinée seulement quand la carte se redessine. Les images viennent de `js/satellite.js` : `monde` (température infrarouge de tous les satellites, toutes les 3 h, plus le masque des nuages sur l'Europe et l'Afrique), `region` (2 200 km autour du lieu : infrarouge toutes les 10 min, masque, pluie, photo de jour, décalage de vue corrigé), `prevue` (36 points Open-Meteo quand le satellite ne peut pas répondre). Lieux arrondis au degré ; après un échec, on attend une minute. Pluie et neige : gouttes en mètres autour du lieu regardé, entre le terrain et la base des nuages, projetées sur un canevas 2D ; plus rien sous le zoom 9,6.
- **Consultation** : `consulter()` dans `js/ciel.js` met l'outil de tracé en pause (météo, photos, caméra) et le rend en sortant ; choisir un outil de tracé (`setTool`) ferme ces écrans.
- **Globe** (`js/globe.js`) : nuit, soleil, lune et étoiles quand la carte en relief est dézoomée à fond. **Précision** (`js/puissance.js`) : trois niveaux, choisis d'après la carte graphique ou dans les Réglages.
- **« Ce qu'on voit d'ici » et « Soleil en direct »** (`js/lumiere.js`) : calculs purs et testés (soleil, ombres, zone visible), affichés comme une image transparente, à plat (Leaflet) ou sur le terrain (`SM3D.voile`).
- Le serveur d'altitudes répond parfois en 10 à 20 s, au hasard : `lancer()` refait la demande en parallèle au bout de 3 s.
- En ligne uniquement.

## Azimut dans un itinéraire (`azTouche`, partie 08)

Un azimut part du point choisi, sinon du dernier. Toucher le tracé ou un point choisit le départ (`AZD = 'pose'`), toucher ensuite la carte pose l'arrivée ; une arrivée sur le tracé remplace le morceau sauté. `azConsigne` dit toujours d'où il part.

## Règles de développement

1. Modifier `src/app/`, puis `npm run build`. `npm test` échoue si `js/app.js` n'est pas à jour.
2. Tout texte visible en français clair (vocabulaire scout, pas de jargon informatique). Les messages passent par `toast(message, { kind, action })`.
3. Pas de dépendance nouvelle sans raison. Toute bibliothèque dont l'appli dépend pour fonctionner (Leaflet, proj4js…) est vendorisée dans `js/vendor/` (copie locale, versions exactes) plutôt que chargée depuis un CDN : sinon elle peut manquer hors connexion indépendamment des cartes déjà téléchargées (voir CHANGELOG 2.11.6).
4. Vérifier sur ordinateur et sur téléphone (390 px de large) ; `npm run e2e` avant de publier.
5. Noter chaque changement visible dans `CHANGELOG.md` ; changer le numéro dans `package.json` et dans `appVersion` (partie 17) à chaque version.
