# Historique des versions de ScoutMap

Chaque version publiée est notée ici (la plus récente en haut). Les numéros suivent la règle « majeure.mineure.correctif ».
On retrouve cet historique dans l'application : **Réglages › Version et nouveautés**.

## 4.5.1 (31 décembre 2026)

- **ChatGDB et les zones de jeu** : pour chaque parcelle du cadastre, il connaît la distance à la route et à l'eau, et signale les dangers situés à moins de 150 m de la zone.
- Une zone de grand jeu tracée par ChatGDB s'affiche aussi dans la carte placée dans la conversation.

## 4.5.0 (31 décembre 2026)

- **ChatGDB prépare vraiment vos sorties** : il propose jusqu'à trois itinéraires par les chemins, mesurés (distance, dénivelé, lieux intéressants), puis contrôle les passages raides, la météo aux heures de marche et l'heure de coucher du soleil.
- **Zones de grand jeu** : il peut les tracer le long de vrais chemins ou sur les limites exactes du cadastre, puis vérifier les dangers (routes, eau, falaises, carrières, bâtiments).
- **Page exportée (HTML)** : la carte IGN s'y affiche de nouveau, même ouverte depuis un ordinateur ou envoyée par message. ScoutMap y inscrit une autorisation valable un an, pour la zone du travail seulement. Les pages exportées avant cette version sont à exporter de nouveau.
- Les lieux intéressants viennent d'abord des données de l'IGN : réponse plus rapide et plus sûre.

## 4.4.0 (31 décembre 2026)

- **Une page d'accueil** : six astuces de quelques secondes montrent les gestes, sans son, avec une phrase dessous. On les fait défiler, et « Essayer » ouvre l'outil.
- **Tous vos travaux enregistrés** y sont, avec un petit dessin du tracé et une recherche. « Reprendre » rouvre le dernier. On y revient par le logo, ou par le Menu sur téléphone.
- Elle s'affiche au démarrage sur ordinateur (une case en bas de la page l'enlève), et une seule fois sur téléphone. Un lien partagé ouvre toujours la carte directement.
- **Thème sombre** : dans Affichage ou dans Réglages, au choix clair, sombre ou automatique. La carte et les documents à imprimer gardent leurs couleurs. C'est le même dans toutes les applications de la fédération.

## 4.3.4 (30 décembre 2026)

Grande passe de vérification : des corrections, l'écran reste le même.

- **En 3D, le menu du clic droit (ou de l'appui long) ne se referme plus tout seul.**
- **Fermer la météo** n'affiche plus de fausse alerte « mémoire pleine », et le panneau reste comme il était.
- **Téléphone tenu en largeur** : le haut de « Mes tracés » et les vidéos d'aide sont de nouveau visibles ; pendant un survol, le panneau se range.
- **En 3D**, les crédits des fonds de carte restent affichés.
- **Fichiers ouverts ou importés** (KML, GeoJSON, GPX, sauvegardes) : les points illisibles sont écartés au lieu de bloquer la carte ; les zones (polygones) et les traces Google Earth sont mieux lues.
- **Calcul d'itinéraire** : quand un service ne répond pas, l'application le dit au bout de quelques secondes au lieu de rester sur « Calcul… ».
- **Bibliothèque** : on peut garder 400 tracés (au lieu de 40).
- **Coordonnées et azimuts** : plus de « 60″ » ni de « 360,0° ».
- **Hors connexion** : une réponse en erreur n'est plus gardée à la place de l'application.

## 4.3.3 (29 décembre 2026)

- **Réseau mobile** : toute la carte est maintenant colorée, du rouge (personne ne capte) au vert (les quatre opérateurs captent bien). On voit la couverture d'un coup d'œil, sans toucher la carte, sur tous les fonds.

## 4.3.2 (29 décembre 2026)

- **Correction urgente** : quand « Réseau mobile et antennes » était resté allumé, l'application ne démarrait plus correctement (ancien écran, boutons sans effet). Une information en panne ne peut plus empêcher l'application de s'ouvrir.

## 4.3.1 (29 décembre 2026)

- **Correction** : quand on ouvrait l'application sans réseau, la carte SCAN 25 restait vide même une fois le réseau revenu. Elle s'affiche maintenant toute seule.

## 4.3.0 (29 décembre 2026)

- **Réseau mobile et antennes** : une nouvelle information à poser sur la carte, à plat comme en 3D, pour savoir si on captera sur un lieu de camp. Plus c'est coloré, moins il y a d'opérateurs ; là où les quatre captent, la carte reste nue.
- **Touchez la carte** pour savoir qui capte à cet endroit, dehors ou à l'intérieur, et où sont l'antenne et la 5G les plus proches.
- **Les antennes** apparaissent en zoomant (ondes bleues : 5G). On peut aussi n'afficher qu'un seul opérateur.
- Les données sont les cartes officielles de l'Arcep (4G et 3G), qui tiennent déjà compte du relief, des forêts et des bâtiments. Elles se mettent à jour toutes seules. Ce sont des calculs : à vérifier sur place.

## 4.2.0 (29 décembre 2026)

- **La carte ne devient plus blanche** quand on se déplace, qu'on zoome ou qu'on dézoome, à plat comme en 3D. L'ancienne image reste jusqu'à ce que la nouvelle soit prête, et une version légère du fond remplit tout de suite les bords.
- **Moins de téléchargements** : pendant un zoom à plat, on ne demande plus les niveaux qu'on ne fait que traverser. En 3D, dézoomer ne fait plus recharger tout le fond.
- **Changer de fond** se fait aussi sans blanc.
- **Regarder le paysage ou le ciel ne fait plus s'envoler.** Au ras du sol, deux doigts tournent la tête : on reste sur place. Vu d'en haut, on tourne toujours autour de l'endroit touché.

## 4.1.0 (27 décembre 2026)

- **La 3D tourne autour de l'endroit que vous touchez.** Avant, près du sol, elle tournait autour d'un autre point, parfois caché derrière une montagne ou loin de ce qu'on regardait.
- **Les mêmes gestes partout**, du globe à la rue et de la carte au ciel : un doigt pour se déplacer, deux doigts pour tourner et incliner en même temps, deux doigts qui s'écartent pour avancer.
- **Avancer, c'est vraiment s'approcher** de l'endroit visé, au lieu de grossir l'image. Pareil avec la molette, les boutons + et −, le clavier et le double appui.
- **Un doigt déplace toujours la carte**, même posé sur l'horizon. Il fait tourner la vue seulement quand le ciel remplit tout l'écran.
- **Deux doigts qui glissent de côté** font aussi tourner la carte à plat.
- **Connexion lente** : on ne passe plus sous une montagne dont le relief n'est pas encore arrivé.
- **Correction** : un point posé en regardant l'horizon pouvait tomber à plusieurs kilomètres de l'endroit touché.

## 4.0.0 (26 décembre 2026)

- **On arrive directement sur la carte**, en consultation : on se promène, en 3D, dans le ciel et la météo, sans rien modifier. Le menu d'accueil à trois choix a disparu.
- **Des ateliers** : le bouton en haut à gauche passe de « Consulter » à « Itinéraire » ou « Grand jeu ». Chacun montre ses outils ; changer d'atelier n'efface rien. Vos travaux sont dans « Consulter » (dans le Menu sur téléphone).
- **De la carte au ciel d'un seul mouvement** : deux doigts vers le haut inclinent la carte, puis lèvent les yeux jusqu'au zénith, sans palier ni saut. Le sol se déplace toujours avec un doigt, même en regardant le ciel.
- **Les constellations restent affichées** pendant qu'on se déplace.
- **Le regard ne retombe plus** quand on tourne le téléphone ou que la barre d'adresse se replie.
- **Plein écran** : un bouton laisse toute la place à la carte.
- **Annuler et Rétablir sur téléphone**, en bas à gauche. Un point ramené sur le chemin s'annule en une seule fois.
- **Réseau faible** : l'application s'ouvre sans attendre le serveur. Les cartes, le relief et la dernière météo déjà vus sont gardés sur l'appareil, et la 3D fonctionne sans réseau là où l'on est déjà passé.
- **Préparer une sortie** : « Cartes hors connexion » enregistre aussi le relief pour la 3D et la météo des 15 prochains jours.
- **Données mobiles** (Réglages) : un mode économe, automatique quand le téléphone signale un réseau lent.

## 3.1.0 (26 décembre 2026)

- **Pluie et neige dans le paysage** : les gouttes et les flocons tombent entre les nuages et le sol, plus ou moins serrés selon la météo. En prenant de la hauteur, ils disparaissent : plus de pluie devant le globe.
- **Les vrais nuages vus d'en haut** : dézoomez avec la météo activée. Leur place, leur étendue et leur altitude viennent des satellites, jusqu'au globe entier. Ils ont du volume, une ombre, et la lumière de l'heure choisie. Pour les jours à venir, ils suivent la prévision et leur forme est une illustration.
- **La nuit suit l'heure choisie** sur le globe aussi, et la carte reste lisible.
- **Consulter sans gêner le tracé** : météo, photos au sol et caméra mettent le tracé en pause. Un appui sur la carte n'ajoute plus de point, et le tracé reprend quand vous en sortez.
- **Au-delà des frontières**, la carte au 1:25 000 laisse voir la photo aérienne au lieu d'une zone blanche (en 3D, vue de loin).
- **Appareils modestes** : moins de gouttes et des nuages plus simples, allégés d'eux-mêmes si l'image ralentit.

## 3.0.2 (26 décembre 2026)

- **La navigation en 3D remarche comme avant.** Depuis la 3.0.0, incliner un peu la carte faisait basculer dans le ciel, sauter la vue et ralentir l'appareil.
- **Voir le ciel est un geste voulu** : inclinez à fond, relâchez, puis poussez encore vers le haut. Glissez sur le sol ou vers le bas pour retrouver la carte, au même endroit.
- **Ciel plus léger** : sans la météo, seuls le soleil, la lune, les planètes et les étoiles sont dessinés. Les nuages et la pluie viennent avec le bouton météo.

## 3.0.1 (24 décembre 2026)

- **LiDAR de retour**, parmi les données supplémentaires : le fond « LiDAR en relief » dans « Tous les fonds de carte… », et « Relief LiDAR HD » dans les informations à superposer. Le bouton 3D met en relief les arbres et les bâtiments.

## 3.0.0 (24 décembre 2026)

Tout a été repris pour ne faire qu'une seule application, avec les mêmes gestes et les mêmes boutons partout.

- **Les mêmes gestes partout** (carte, 3D, ciel, photos) : un doigt déplace, deux doigts zooment, tournent et inclinent. À l'ordinateur : clic droit, ou Maj + flèches.
- **La carte à plat tourne avec deux doigts**, sans passer en 3D. Le bouton Nord la remet droite.
- **En 3D, on peut toujours lever les yeux vers le ciel**, même sans la météo : continuez d'incliner. Le ciel du moment apparaît tout seul.
- **Azimut au milieu d'un itinéraire** : outil Azimut, touchez le tracé là où il doit partir, puis l'arrivée. Si l'arrivée est aussi sur le tracé, l'azimut remplace ce morceau. L'application dit toujours d'où part l'azimut.
- **Photos au sol : on voit d'abord où il y en a.** Le bouton colorie en bleu les rues photographiées ; touchez l'endroit voulu.
- **Téléphone : beaucoup plus de place pour la carte.** Une seule barre d'outils, des dessins à la place des textes, la météo sur un petit bandeau collé en bas. Les sources sont rangées dans « Fonds et informations ».
- **Plan IGN HD (essai)** : le nouveau plan de l'IGN, dessiné avec le LiDAR HD. Là où il n'existe pas encore (la Bretagne par exemple), le plan ordinaire prend le relais. Il remplace les deux fonds LiDAR.
- **Retiré** : les avions en direct (jamais mis en service, travail conservé dans `docs/avions`).

## 2.28.0 (23 décembre 2026)

- **Regarder le ciel sans bouton** : avec la météo, inclinez la carte vers le haut et continuez, vous levez les yeux vers le ciel. Regardez vers le sol, et vous revenez à la carte. Touchez un endroit du paysage pour vous y rendre.
- **Avec la caméra**, directement depuis la météo : la direction et la distance de la prochaine étape, l'azimut et la distance de ce que vous visez, les points d'eau proches, et la course du soleil heure par heure (pratique pour choisir où planter les tentes).
- **Noms posés au bon endroit** : l'application compare la ligne de crête filmée au relief 3D et corrige toute seule l'erreur de la boussole. Tout se fait sur le téléphone.
- **Bouger le téléphone** pour regarder autour de soi, aussi dans les photos au sol et pendant le survol en 3D. Pas besoin de casque.

## 2.27.0 (23 décembre 2026)

- **Avec la caméra (réalité augmentée)** : depuis la météo, « Lever les yeux vers le ciel » puis « Avec la caméra ». Le nom et la distance des sommets, votre itinéraire, ses étapes et les astres se posent sur l'image filmée par le téléphone. Si les noms sont décalés, glissez le doigt pour les remettre en place. L'image reste sur le téléphone : rien n'est enregistré ni envoyé.
- **Nom des sommets et des cols** aussi sur le paysage calculé, sur téléphone et ordinateur. Seuls ceux qu'aucune montagne ne cache sont nommés (en France, d'après l'IGN).

## 2.26.1 (23 décembre 2026)

- Corrigé : pendant un déplacement avec la météo, le ciel devenait blanc un instant. Il reste maintenant en place, et la météo affichée ne s'efface plus avant l'arrivée de la nouvelle.

## 2.26.0 (23 décembre 2026)

- **Ciel et paysages plus proches de la réalité** : couleurs, brume et nuages réglés en comparant l'image calculée à de vraies photos de webcams de montagne, à la même minute. Les montagnes portent leur ombre, et les nuages rosissent au couchant.
- **La neige au sol** suit les images des satellites de la NASA, puis ce qui est tombé depuis. Sur les photos aériennes, elle blanchit les sommets à la bonne hauteur.
- **La mer de nuages** remplit les vallées quand le satellite la voit.
- **Pluie et neige mieux visibles**, en bleu sur la barre des heures. S'il ne pleut pas, la case « Pluie » annonce la prochaine averse des deux jours à venir.
- **Webcams proches** : jusqu'à trois liens vers de vraies webcams autour du lieu, dans la météo et sous les photos au sol.
- **Panneau de la météo plus court** : les jours sur une seule ligne qui défile, le soleil et la lune côte à côte.
- Corrigé : la 3D pouvait rester allumée si on fermait la météo pendant son chargement. De faux pics en mer, le long des côtes, ont aussi disparu.
- L'application accepte déjà la future adresse de ScoutHub.

## 2.25.0 (23 décembre 2026)

- **La météo s'affiche sur la carte elle-même** : on se déplace, on zoome et on tourne comme d'habitude, avec le fond de carte de son choix. La 3D et les ombres du soleil s'allument toutes seules, à l'heure choisie. Quand on ferme la météo, elles s'éteignent si elles n'étaient pas allumées avant.
- **« Lever les yeux vers le ciel »** : pour regarder la lune, les étoiles et les planètes depuis le sol. Un clic sur leur nom y mène aussi. « Retour » ramène à la carte.
- **Photos au sol dans bien plus de villes et de villages** : les photos ordinaires sont acceptées en plus des photos à 360°, et la recherche va jusqu'à 3 km. S'il n'y a rien, un bouton ouvre Google Street View au même endroit.
- **On avance comme dans Google Street View** : flèches posées au sol, clic dans la direction voulue, ou touches haut et bas du clavier. La boussole et les boutons + et − servent aussi dans les photos.

## 2.24.0 (23 décembre 2026)

- **Météo et photos au sol dans l'interface habituelle** : deux boutons à côté de « 3D ». Un clic les active, un autre ramène à la carte. Les réglages de la météo sont dans le panneau latéral (sur téléphone : l'heure et les jours sous la vue, le reste dans les détails).
- **La lune à sa vraie taille**, avec ses mers et son quartier du moment, bien orientée. Heures de lever et de coucher du soleil et de la lune.
- **Les étoiles selon leur éclat réel** : la pleine lune et le crépuscule effacent les plus faibles.
- **Les planètes** à leur place et avec leur couleur. Un clic sur leur nom tourne la vue vers elles.
- **Couleurs du ciel calculées** d'après la hauteur du soleil et les poussières de l'air.
- **Nuages placés d'après le satellite Meteosat** (une image toutes les 10 minutes, environ 1 km de précision), du passé récent aux trois heures à venir. Leurs petits détails restent une illustration.
- **Relief LiDAR** : la photo d'une route ne se peint plus sur les arbres qui la bordent, et la route est dégagée.

## 2.23.0 (23 décembre 2026)

- **Nouvelle vidéo courte** : « Survol en 3D », à côté de « Itinéraire et azimuts ».
- La voix de « Itinéraire et azimuts » est refaite : elle ne prononce plus les points.

## 2.22.0 (23 décembre 2026)

- **Nouvelle vidéo courte, avec une voix** : « Itinéraire et azimuts », pour débuter. Elle s'ouvre depuis l'accueil et le menu Aide, et remplace les trois anciennes (global, itinéraire, azimuts). D'autres suivront, une par sujet.
- **Panneau Itinéraire plus simple sur ordinateur** : les réglages rarement utiles sont repliés dans « Options du parcours », et la croix qui retire un point n'est plus coupée.
- **Téléphone** : « Retour » dans « Cartes hors connexion » ferme la fenêtre sans quitter l'application.

## 2.21.0 (23 décembre 2026)

- **Ciel et météo, la nuit** : les vraies étoiles, les constellations et leur nom, à leur place exacte pour le lieu et l’heure, avec l’étoile polaire repérée.
- **Moins de boutons** : il reste l’heure, le jour et la hauteur. « Maintenant » n’apparaît que si l’on a changé l’heure, et « voir le soleil » se touche dans les chiffres.
- **Sur ordinateur**, le panneau tient en une bande basse qui laisse voir le paysage.
- Une prévision n’est dite « fiable » que si deux services météo l’ont confirmée.

## 2.20.0 (23 décembre 2026)

- **Ciel et météo**, une vue 3D du paysage à l’heure voulue : soleil, lune avec sa phase, étoiles, nuages en volume et leur ombre au sol, brume selon la visibilité, pluie ou neige. On choisit le jour et l’heure, on règle sa hauteur (de debout à 4 000 m) et on regarde autour de soi au doigt ou en tournant son téléphone. Menu › Ciel et météo, ou appui long (clic droit) sur la carte.
- **Une prévision vérifiée** : deux services météo indépendants sont comparés, et l’écran dit si la prévision est fiable, moyenne ou une simple tendance. Le vent, la visibilité, les nuages, la pluie et la lumière sont donnés en chiffres. La météo des jours passés est disponible aussi.
- **Photo au sol** : là où des photos à 360° existent (Panoramax, l’équivalent libre de Street View), on peut regarder autour de soi et avancer le long du chemin.
- **Le globe** : en dézoomant à fond la carte en relief, on voit la Terre avec son côté nuit, le soleil, la lune et les étoiles à leur place du moment.
- **Carte 3D plus fluide, aussi précise** : un calcul inutile a été supprimé. Si l’appareil peine, l’image s’allège pendant le mouvement seulement, et redevient nette à l’arrêt. Réglages › Général › Précision de la 3D : automatique, légère ou maximale.
- **Vidéo du survol** : elle n’attend plus ce qui est hors du cadre, et prépare le paysage à l’avance.
- **Invités d’un partage en direct** : sur téléphone, ils ont le même écran simplifié que les autres.

## 2.19.0 — 22 décembre 2026

- **Nouvelle interface sur téléphone.** La carte occupe tout l'écran dès l'ouverture. Une seule fiche en bas dit quoi faire (tracer, terminer, modifier, détails) et quatre onglets fixes : Carte, Mes tracés, Partage, Menu. « Carte » ramène toujours à la carte. Fonctionne aussi téléphone couché. L'interface sur ordinateur ne change pas.
- Toucher la carte ne pose plus de point par erreur : il faut d'abord toucher « Tracer un itinéraire » ou « Modifier ».
- **Aucune information ajoutée par défaut** : courbes de niveau, sentiers, eau potable… se choisissent à la main, y compris dans les travaux déjà enregistrés.
- **Messages plus discrets** : un seul à la fois sur téléphone, il s'efface seul et ne bloque plus la carte. Les alertes du tracé sont signalées dans la fiche.
- Démarrage plus rapide : l'affichage n'attend plus les polices et les scripts d'autres sites.
- **Application Android** : elle se met à jour toute seule, en arrière-plan. Pour les rares mises à jour de sa partie Android, une autorisation est demandée une seule fois (Android 12 et plus). Avant Android 12, une confirmation reste obligatoire.
- La reprise des cartes d'une autre version est retirée.

## 2.18.0 — 22 décembre 2026

- **Les vidéos sont en MP4 (H.264)**, lisibles dans WhatsApp, sur iPhone et partout ailleurs, en 2D comme en 3D. Un navigateur qui ne sait pas faire de MP4 donne encore un WebM, et le dit.
- Bouton **Partager…** quand la vidéo est prête, pour l'envoyer directement.
- La vidéo en 2D est plus nette sur téléphone, et toujours fluide.

## 2.17.1 — 22 décembre 2026

- `ScoutMap.apk` se télécharge depuis le site et accompagne chaque version publiée.

## 2.17.0 — 22 décembre 2026

- L'application s'appelle maintenant **IGR ScoutMap**, comme sur son logo.
- **Installer l'application** propose un choix : la version multi-appareils (iPhone, iPad, Android, ordinateur) ou la nouvelle application Android.
- **Application Android** (fichier `ScoutMap.apk`, à télécharger depuis **Hors connexion et application**) : ScoutMap est rangée dans le téléphone et démarre sans attendre le réseau, même la première fois. Enregistrement dans Téléchargements, partage et impression du téléphone, ouverture directe des fichiers GPX, KML et PDF ScoutMap. Elle se met à jour toute seule.
- **Emporter ses cartes et ses travaux** : un seul fichier contient les cartes hors connexion et la bibliothèque, à ouvrir dans la nouvelle application, sans rien télécharger de nouveau.

## 2.16.0 — 22 décembre 2026

- **La vidéo exportée en 3D est maintenant celle du survol** : même caméra, même hauteur, même vitesse, même tracé dessiné au passage. Elle est fabriquée image par image, donc fluide même si l'appareil est lent. « Terminer » arrête quand on veut et garde ce qui est déjà filmé.
- En 2D, la vidéo reste celle de tout le parcours vu de dessus.

## 2.15.0 — 22 décembre 2026

- **Survol : vitesse réglable en km/h** (de 3 à 1 000), avec la durée du vol affichée : réglette du panneau, ou flèches gauche et droite. Elle est constante, en montée comme en descente. Tant qu'on n'y touche pas, elle s'adapte à la hauteur.
- **Survol : hauteur de 2 m à 2 000 m.** À 2 m, on suit le chemin comme à pied, le regard droit devant.

## 2.14.0 — 22 décembre 2026

- **Survol : le parcours se dessine au passage.** Une seule ligne, qui avance avec le curseur ; le tracé complet est caché pendant le survol et revient en quittant.
- **Survol : hauteur de la caméra réglable**, de 60 à 4 000 m, sans arrêter le vol : molette, deux doigts, boutons + et −, flèches, ou réglette du panneau. Le réglage est retenu.
- **Le passage en 3D se voit** : la caméra se penche et tourne autour du lieu, puis revient face au nord. Le survol commence par une descente vers le départ.
- La simulation (carte à plat et vidéo) suit exactement le tracé : elle ne coupe plus les virages.

## 2.13.0 — 22 décembre 2026

- **Survol de l'itinéraire en 3D** (menu Outils, ou clic droit sur le tracé) : la caméra suit le parcours, vue du ciel. Toucher la carte met en pause.
- **Ce qu'on voit d'ici** (clic droit, ou appui long, sur la carte) : en orange, tout ce qu'on voit debout à cet endroit, jusqu'à 5 km, arbres et bâtiments compris là où le LiDAR existe. Glissez l'œil pour regarder d'ailleurs, touchez-le pour effacer.
- **Soleil en direct** (« Fonds et infos », onglet Informations) : les ombres des montagnes, des arbres et des bâtiments, telles qu'elles sont en ce moment, avec l'heure du coucher ou du lever.
- En 3D, aller d'un coup vers un lieu de montagne (recherche, recadrage) n'affiche plus une carte vide.
- Le relief se charge plus régulièrement : quand le serveur d'altitudes tarde à répondre, la demande est refaite aussitôt.

## 2.12.1 — 22 décembre 2026

- **Fond LiDAR aux couleurs naturelles.** Le laser ne voit pas les couleurs : elles étaient jusqu'ici choisies par type d'objet (toits rouges, arbres verts). Elles viennent maintenant de la photo aérienne de l'IGN, posée sur les arbres et les bâtiments mesurés par le LiDAR.
- **Le fond « LiDAR : sol nu » est retiré.** Il ne reste qu'un fond LiDAR. L'information « Relief LiDAR HD », à superposer à une carte, est toujours là.

## 2.12.0 — 22 décembre 2026

- **Bouton 2D/3D : n'importe quel fond de carte se met en relief**, avec les vraies altitudes de l'IGN. La carte garde le même endroit, le même fond et les mêmes outils ; en repassant en 2D, on retrouve la vue de dessus au même endroit.
- **L'interface ne change plus du tout** quand on change de fond ou qu'on passe en 3D : itinéraire, azimuts, points, menus et recherche fonctionnent sur le relief comme à plat.
- **Deux fonds LiDAR** : « sol nu » (chemins creux, murets, anciens remparts, sans la végétation) et « arbres et bâtiments » (tout ce qui dépasse du sol, en couleurs). Leurs vignettes sont de vraies captures du même lieu, la cité de Carcassonne. L'ancien relief 3D est retiré.
- **Gestes calibrés pour de vraies mains** (doigts, souris, pavé tactile, clavier) : la carte reconnaît ce que vous voulez faire (zoomer, tourner ou incliner) et ignore les petits mouvements involontaires. Deux doigts : écarter pour zoomer, tourner, ou glisser ensemble vers le haut pour incliner. Souris : clic droit maintenu. Clavier : flèches pour avancer, Maj + flèches pour tourner et incliner, + et − pour zoomer.
- **On ne traverse plus le sol.** Au plus près, on est comme debout sur place, et on avance au ras du terrain.
- Une épingle d'itinéraire ne se « lâche » plus toute seule pendant qu'on la déplace.
- Le relief demande une connexion Internet.

## 2.11.12 — 21 décembre 2026

- **Le relief 3D est maintenant un fond de carte comme un autre, pas un mode à part.** Avant, l'ouvrir masquait toute la barre d'outils (recherche, itinéraire/azimut, zoom, « Fonds et infos »…) ; ce n'est plus le cas, elle reste affichée et utilisable par-dessus. Le zoom +/- et la recherche de lieu agissent maintenant sur la caméra du globe quand le relief 3D est affiché, au lieu de ne rien faire. Le bouton « 3D » séparé de la barre d'itinéraire/azimut a été retiré (plus besoin : le relief 3D s'ouvre depuis « Fonds et infos », comme les autres fonds) ; le choix du fond 3D (photo/plan/relief) et le retour à la 2D se font maintenant depuis les mêmes boutons de zoom que la carte 2D, repliés quand on quitte le relief.
- **Vue de dessus, sans changer d'endroit.** Nouveau bouton pour passer la caméra du relief 3D à la verticale (vue de dessus, à plat), sans quitter la vue 3D ni changer de fond ni de position — pour avoir l'équivalent d'une carte 2D plate sans perdre son point de vue en 3D.
- **Sécurité de zoom.** Le relief 3D ne descend plus sous un plancher de distance au sol testé (les tuiles de texture n'ont pas la résolution pour suivre en dessous, l'écran devenait flou/uni) ; la détection de collision avec le terrain d'iTowns reste active par ailleurs.

## 2.11.11 — 21 décembre 2026

- **Relief 3D : vraies vignettes d'aperçu au lieu d'un simple bouton.** L'entrée « Relief 3D » du choix de fond de carte montrait un bouton texte en pointillés, contrairement aux autres fonds (qui ont tous un aperçu dessiné). Deux entrées illustrées sont maintenant proposées côte à côte, comme demandé : « Relief 3D (globe) » (vue d'ensemble, comme avant) et « Relief 3D ultra précis » (arrive déjà bien zoomé, avec le relief fin LiDAR HD actif dès l'ouverture).
- **Nouveau fond 3D : relief ombré.** En plus de la photo aérienne et du plan, la vue 3D propose maintenant un fond « Relief ombré » (le même ombrage du relief IGN que la carte 2D, sans photo ni végétation dessinée) — plus net et plus lisible qu'une photo aérienne une fois bien zoomé. C'est le fond utilisé par l'entrée « ultra précis ». Recherche faite sur un vrai maillage 3D de terrain (hors photo/LiDAR) : l'IGN n'en publie pas et iTowns n'en gère pas (seulement des modèles numériques par quadrillage, comme déjà utilisés) ; la piste retenue est donc d'améliorer le rendu existant plutôt que de chercher une source de données qui n'existe pas.

## 2.11.10 — 21 décembre 2026

- **Durée de marche tenant compte du relief, mise en avant partout.** Le panneau d'itinéraire affiche désormais en premier « Marche (relief compris) » (vitesse de Tobler selon la pente réelle), avant la durée brute du service de calcul d'itinéraire de l'IGN (qui ne tient pas compte du relief, bien identifiée comme telle). La feuille de route imprimée (page simple) affiche maintenant elle aussi cette durée corrigée par le dénivelé, comme le faisait déjà la feuille détaillée.

## 2.11.9 — 21 décembre 2026

- **Cartes hors connexion : l'avertissement « à mettre à jour » se basait sur l'ancienneté du téléchargement**, pas sur une vraie nouvelle édition des données. Une carte enregistrée il y a longtemps mais dont la source n'avait pas changé depuis était signalée à tort ; une carte enregistrée récemment mais déjà dépassée par une nouvelle édition IGN ne l'était pas. Corrigé : l'avertissement compare maintenant la date du téléchargement à la date réelle de dernière édition de chaque fond, chez l'IGN.

## 2.11.8 — 21 décembre 2026

- **Relief 3D : fonds multiples, relief fin et tracé affiché.** Comme pour la carte 2D, on choisit maintenant le fond du relief 3D (photo aérienne ou plan OpenStreetMap), sans jamais changer d'endroit en changeant de fond. Sur la France, le relief inclut désormais aussi le modèle de surface LiDAR HD (arbres, bâtiments), mais seulement une fois assez zoomé pour que cette précision serve à quelque chose. Le tracé en cours (itinéraire et points posés) apparaît maintenant sur le globe, posé sur le relief réel. Les boutons (retour à la 2D, choix du fond) reprennent le style des boutons de zoom et de localisation.
- **Relief 3D sur téléphone : limite de résolution pendant les gestes** (pincer/tourner), pour une meilleure fluidité.

## 2.11.7 — 21 décembre 2026

- **Relief 3D (globe).** Nouveau fond, dans Fonds et informations : un globe 3D avec le relief réel (IGN LiDAR HD / RGE ALTI sur la France, SRTM dans le reste du monde) et la photographie aérienne IGN sur la France (OpenStreetMap ailleurs). Prend la place de la carte le temps de la consultation, sans fenêtre à part ; nécessite une connexion internet (contrairement au reste de l’application) et n’est pas conçu pour fonctionner hors connexion.
- **Outils d'itinéraire simplifiés.** La barre flottante au-dessus de la carte n'a plus que l'essentiel : **Itinéraire** (par les routes et sentiers) et **Azimut** (ligne droite avec azimut et distance), qui remplace l'ancien outil « Droite ». Plus besoin de choisir « Déplacer » pour faire glisser la carte : cliquer l'outil déjà actif (ou la touche Échap) suffit à revenir au déplacement, et le curseur change selon l'action en cours. « Point seul » (repère isolé) reste disponible par un clic droit sur la carte. Un 3ᵉ bouton **3D** ouvre directement la vue Relief 3D (et redevient **2D** pour revenir à la carte), comme sur Google Maps.
- **Téléphone : la barre d'outils de l'itinéraire s'étalait sur toute la largeur de l'écran** au lieu de rester une petite barre compacte comme sur ordinateur. Corrigé.
- **Points de la carte (départ, étapes, azimuts…) harmonisés avec le style des épingles Google Maps**, y compris le repère de recherche qui gardait l'ancien style rond.

## 2.11.6 — 21 décembre 2026

- **Hors connexion : l'application pouvait rester bloquée malgré des cartes bien téléchargées.** Leaflet et proj4js (le moteur de carte) n'étaient chargés que depuis un service externe (cdnjs) : si ce fichier n'était pas déjà en mémoire (premier lancement hors connexion, stockage effacé par le téléphone, mode privé…), toute l'application restait bloquée, sans rapport avec les cartes elles-mêmes. Corrigé : ces fichiers font maintenant partie de l'application (comme les cartes déjà téléchargées), avec un message clair si jamais le tout premier chargement était incomplet.

## 2.11.5 — 19 décembre 2026

- **Partage en direct : le lien et le QR code ouvraient l'accueil au lieu du partage.** Une personne invitée restait sur « Que voulez-vous faire ? » : le volet « Partage » s'ouvrait bien par-dessus (demande du prénom), mais l'accueil n'était jamais refermé. Corrigé : l'accueil ne s'affiche plus quand le lien contient un partage en direct.

## 2.11.4 — 13 décembre 2026

- **Logo** : abaissé de 2 px et écarté de la croix scout (14 px au lieu de 8) pour un rendu visuel équilibré.

## 2.11.3 — 13 décembre 2026

- **Logo** : plus d'espace entre la croix scout et le logo (même écart que dans SoLeadWorks).

## 2.11.2 — 13 décembre 2026

- **Logo** : même hauteur que la croix scout (30 px).

## 2.11.1 — 13 décembre 2026

- **Logo** : le logo « IGR · ScoutMap » (fond transparent, version blanche pour la barre bleue) remplace le texte « ScoutMap » en haut à gauche.

## 2.11.0 — 10 décembre 2026

Refonte du **grand jeu**, plus simple et utilisable sur téléphone.

- **Téléphone** : la carte reprenait seulement 72 px de large dans le grand jeu (une règle d'affichage l'écrasait). Elle prend maintenant tout l'écran ; les outils de dessin forment une barre horizontale en haut, le panneau est plus bas, ses onglets sont en ligne et l'aide « Pour démarrer » est masquée.
- **Outils de dessin** : icônes seules, boutons serrés, sans gros contour (le nom s'affiche au survol).
- **Indication « Cliquez une forme… »** : petite pastille discrète en bas de la carte, qui ne cache plus ni les outils ni le panneau.
- **Barre de style en bas** : un pictogramme à la place de chaque intitulé (épaisseur, taille, opacité, rotation, motif, légende).
- **Assistant de création** : le fond de carte se choisit avec les mêmes vignettes que le bouton « Fonds et infos » ; les échelles sont des pastilles compactes avec une **échelle personnalisée** (de 1 : 200 à 1 : 100 000), aussi dans l'onglet Effets.
- **Sentiers balisés (GR)** : ne sont plus affichés par défaut (à activer dans « Fonds et infos »).

## 2.10.0 — 10 décembre 2026

- **Grand jeu : galerie de thèmes classée et cherchable.** Les thèmes sont rangés par catégorie (Moyen Âge et Antiquité, Histoire de France, Guerres du XXe siècle, Aventure, Libre) avec un champ de recherche.
- **Thèmes modulaires** : un nouveau thème s'ajoute avec une simple fiche (`SM_registerTheme`, voir `docs/ajouter-un-theme.md`), sans modifier le moteur.

## 2.9.0 — 10 décembre 2026

- **Impression : toutes les pages ont la même orientation.** Certains navigateurs (surtout Firefox) ignorent une page pivotée et rognaient les feuilles. Désormais le document n'a qu'une orientation de page ; une feuille de carte qui serait dans l'autre sens est tournée de 90° à l'intérieur de sa page (tournez la feuille imprimée pour la lire).
- **Grand jeu : on peut imprimer même si rien n'est dessiné** : la carte est alors imprimée telle qu'elle est affichée à l'écran. Plus de blocage « aucun tracé ».
- **Grand jeu : choix de la zone à imprimer** (« Selon le dessin » ou « Zone affichée à l'écran »). Cadrez la carte comme vous voulez, puis imprimez. L'ajustement automatique reste pour les itinéraires.
- Une zone affichée trop vaste pour l'échelle choisie est signalée au lieu de bloquer la page.

## 2.8.3 — 29 novembre 2026

- **Mise à jour visible tout de suite** : quand une nouvelle version s'installe pendant que ScoutMap est ouvert (service d'accès hors connexion), un message propose d'actualiser. Avant, l'ancienne version (avec l'ancienne impression) pouvait rester affichée jusqu'à la fermeture de l'onglet.

## 2.8.2 — 29 novembre 2026

- **Impression : la « Carte générale » sortait sur une page portrait et était rognée** : la feuille paysage était imprimée sur une page A4 portrait, donc coupée ou réduite par le navigateur, et l'échelle de 1 : 25 000 n'était plus respectée. Elle est maintenant imprimée sur une page de son format (paysage), comme les feuilles de carte.
- **Plus de page blanche à la fin du document** quand le chargement des feuilles n'était pas tout à fait terminé.
- Vérification faite sur le PDF produit : une feuille de carte au 1 : 25 000 mesure bien 40 mm par kilomètre du carroyage, sur la « Carte générale » comme sur les feuilles détaillées (A4 et A3).

## 2.8.1 — 27 novembre 2026

- **Connexion de nouveau facultative** : l'obligation de se connecter (2.8.0) est suspendue le temps que l'accès membre de ScoutHub (compte Google quelconque, pas seulement @fsggb.fr) soit vraiment disponible. Le code reste en place, prêt à être réactivé dès que possible.

## 2.8.0 — 27 novembre 2026

- **Connexion obligatoire** : ScoutMap demande maintenant de se connecter avec un compte ScoutHub (n'importe lequel ; pas besoin d'être une adresse @fsggb.fr). C'est la même connexion que ChatGDB et les autres applications de la fédération : si vous êtes déjà connecté sur l'une d'elles, ScoutMap le sait tout de suite, sans redemander. Un lien de partage en direct (`?direct=`) reste utilisable sans compte, en lecture seule, comme avant.

## 2.7.1 — 24 novembre 2026

- **Gel possible du navigateur** : le calcul « combien de tuiles sont déjà enregistrées » (nouveau en 2.6.0) n'était pas plafonné et pouvait, avec beaucoup de grandes zones hors connexion, bloquer longtemps la page (« cette page ne répond pas »). Il est maintenant limité à 60 000 tuiles ; au-delà, l'estimation se contente du nombre de tuiles, sans dédoublonnage. Je n'ai pas pu reproduire le blocage complet signalé : si ça se reproduit, dites-moi ce qui était ouvert au même moment (fenêtre « Cartes hors connexion », grand jeu avec beaucoup d'éléments…).

## 2.7.0 — 24 novembre 2026

**Correction** : un défaut introduit dans la 2.6.2 faisait erreur dans l'outil Grand jeu (étiquettes des éléments et sélection) ; il est corrigé.

Version de clôture de la série 2.6 : tutoriels vidéo « Azimuts » et « Grand jeu » refaits avec l'interface actuelle (outil Azimuts dans l'itinéraire, épreuve sans carte, thème libre, épingles). Récapitulatif de la série 2.6 : zones hors connexion en un seul contour sans tuiles en double, masque d'azimuts plus large, accueil lisible sur téléphone, épingles à la place de la croix et du pointeur, commandes de ChatGDB pour les GR, les lieux touristiques et la préparation d'un jeu.

## 2.6.2 — 24 novembre 2026

- **Préparer un jeu avec ChatGDB** : nouvelles commandes `game.add` (texte, croix, ligne, zone, cercle, flèche, rectangle, éventuellement comme étape numérotée avec énigme, système de codage et solution), `game.steps` (étapes dans l'ordre ; avec `chef=true`, énigmes et solutions pour le document des chefs), `game.reveal` (ne montrer le parcours que jusqu'à une étape, pour imprimer la carte d'une étape ou la révéler progressivement) et `game.remove`.
- Attention : les solutions saisies sur une étape sont enregistrées dans le travail (et donc dans le fichier ou le lien de partage) ; elles ne s'impriment pas sur les cartes.

## 2.6.1 — 24 novembre 2026

- **Nouveaux points : les épingles.** Les points posés sur la carte sont des épingles en forme de goutte (contour blanc, ombre douce, numéro lisible), la pointe posée exactement sur le lieu : départ vert, arrivée rouge, étapes bleues, azimuts dorés, repères violets. C'est la forme par défaut ; la pastille numérotée et le point simple restent au choix dans Réglages. La croix et l'ancien pointeur sont supprimés.

## 2.6.0 — 24 novembre 2026

- **Cartes hors connexion** : toutes les zones enregistrées sont maintenant dessinées par **un seul contour** (les chevauchements disparaissent), avec un léger remplissage vert. Les tuiles communes à plusieurs cartes ne sont ni retéléchargées ni enregistrées deux fois (le stockage est indexé par adresse de tuile) ; l'estimation avant enregistrement indique combien de tuiles sont déjà sur l'appareil.
- **Azimuts sans carte** : le masque est plus large (au moins 450 m autour de la zone) pour qu'aucune route proche ne guide à vue ; il reste sous le tracé, les points et les flèches, qui restent toujours lisibles.
- **Accueil sur téléphone** : les cartes d'accueil s'empilent sur une colonne (icône à gauche, texte entier) au lieu de se serrer sur trois colonnes.
- **ChatGDB** : nouvelles commandes `info.gr` (GR, GR de Pays et PR proches d'un lieu, avec longueur et points le long du tracé), `route.add_gr` (poser un tronçon de GR dans l'itinéraire) et `info.poi` (points de vue, patrimoine, eau, camping, refuge proches). Données OpenStreetMap (ODbL).

## 2.5.0 — 25 novembre 2026

### Vitesse
- **Itinéraire** : le tracé apparaît dès que le point est posé (moins d'une seconde au lieu de quatre) ; la recherche du village ou de l'église, qui faisait une trentaine de requêtes avant le calcul, passe après le tracé et en demande beaucoup moins.
- **Cartes d'impression** : le chargement des cartes IGN est mesuré (4 feuilles : 245 tuiles en 22 s en netteté « Rapide », 701 tuiles en 78 s en « Maximale »). **Réglages › Impression › Netteté des cartes imprimées** : Automatique (maximale jusqu'à 3 feuilles A4 ou 2 feuilles A3, rapide au-delà), Rapide ou Maximale. Aucune limitation « anti-abus » ne ralentit les cartes : seule la quantité de tuiles compte.
- **SCAN 25** : une tuile sans données (hors de la carte) ne déclenche plus la fausse alerte « SCAN 25 momentanément indisponible » ni le secours lent ; l'alerte n'apparaît qu'après plusieurs échecs sans aucune réussite.

### Azimuts
- **Épreuve sans carte** : sous le choix du mode, « Carte (épreuve à la boussole, sans carte) » : carte visible, **masquée sous la zone des azimuts**, ou **toute la carte masquée**. Le masque s'imprime aussi sur les cartes.
- Le bouton « Créer des azimuts » de l'accueil est retiré : les azimuts se font dans l'itinéraire (outil Azimut).
- Menus : doublons retirés (Enregistrer en PDF, Retirer le dernier point, Installer l'application dans Aide, échelles 1 : 2 000 et 1 : 1 000, lien vers la Géoplateforme).

### Recherche
- Les **liens courts Google Maps** (maps.app.goo.gl…) s'ouvrent : le serveur ScoutHub lit l'adresse complète (un navigateur ne peut pas la lire lui-même depuis un autre site). Seules les adresses de Google Maps sont suivies.

### Grand jeu
- Le thème **« Thème libre »** est nommé clairement ; le nom du jeu est un titre comme « Choisissez le thème du jeu » ; double-clic sur un thème pour continuer.
- **Le fond de carte choisi à l'assistant est bien appliqué** (avant, il était perdu avec le thème libre ou quand il différait de celui du thème).
- **Palette** : les éléments du thème d'abord, puis **tous les autres thèmes en dessous, fermés**. Le panneau des fonds de carte montre **tous les fonds** directement.
- Le panneau latéral du grand jeu **garde la même largeur** (il ne s'élargit plus).
- **Les éléments suivent le terrain** : tracés, croix, flèches et textes rétrécissent quand on dézoome et grossissent quand on zoome, comme les icônes. Les contours (bordures des lignes illustrées, routes, murs…) sont **moins épais** et le trait par défaut passe de 3 à 2.

### Notifications
- Notifications et bulles d'aide du grand jeu **toutes en clair** (carte blanche, filet or), plus de bleu foncé.

### Pour ChatGDB
- Nouvelles commandes : `route.analyse` (distance, dénivelé, durée de marche, heure d'arrivée comparée au coucher du soleil, alertes) et `info.sun` (lever et coucher du soleil, heure de France).

## 2.4.0 — 24 novembre 2026

Une seule version pour tout ce lot (partage, pilotage, points, grand jeu).

### Partage en direct
- **Verrouillage** : en préparation à plusieurs, la personne qui dirige peut **verrouiller la modification** (Partage › Réglages). Les co-administrateurs suivent alors la carte sans pouvoir la modifier ; le serveur refuse leurs envois, pas seulement l'interface. Réversible à tout moment.
- **Données minimales** : les cartes partagées sont **compressées** avant d'être chiffrées (3 à 10 fois moins de données), les tracés calculés sont allégés (précision d'un mètre, sans les consignes détaillées), et rien n'est envoyé tant que rien ne change.
- **Historique** : un travail partagé (qu'on dirige, qu'on suit ou qu'on modifie à plusieurs) est rangé dans la **bibliothèque du navigateur avec la mention « Partage »** (« Partage terminé » une fois fini). Une seule ligne par partage, sans doublon.
- **Téléphone** : tous les menus de la barre du haut (Fichier, Édition, Outils, Affichage, Aide) et les trois onglets du partage restent visibles ; le texte de l'invitation dit si la personne modifie ou suit en lecture seule.

### Pilotage par ChatGDB
- Comme pour les applications Craft, **plus aucun paramètre d'adresse** : ChatGDB ouvre ScoutMap puis lui envoie des commandes natives. La vue partielle d'un artefact (carte seule, tracés de couleurs différentes, légende) s'obtient par la commande `embed.show`, avec ses données dans l'artefact et non dans le lien.
- Nouvelles commandes : `route.add_spot` (point seul), `app.point_style` (apparence des points).

### Points
- **Point seul** : nouvel outil de la barre (Déplacer, Chemin, Droite, Point, Azimut) pour poser un repère isolé, non relié au chemin. Il se nomme, se déplace, se supprime, s'imprime sur les cartes et s'enregistre avec le tracé.
- **Apparence des points** (Réglages › Général) : pastille numérotée, croix, pointeur ou point simple, à l'écran comme à l'impression.

### Grand jeu
- Le thème **Libre** (ex-« Personnalisé ») donne accès à toute la **bibliothèque complète** (323 éléments de tous les thèmes), classée par thème.
- **Une seule recherche par mot-clé dans tous les thèmes à la fois** (nom, catégorie ou thème) ; un jeu avec thème garde ses éléments en premier, avec un bouton « Toute la bibliothèque (tous les thèmes) ».

### Corrections
- Le travail partagé ne se duplique plus dans la bibliothèque à chaque mise à jour.

### Tutoriels
- Les quatre **tutoriels vidéo** (global, itinéraire, azimuts, grand jeu) sont refaits à jour, sous-titrés, et générés par script (`docs/tutoriel/video.js`) : ils se refont en une commande après un changement d'interface. Ils pèsent 8 Mo au lieu de 29 Mo. Une **présentation Google** (« ScoutMap – Tutoriel de prise en main (FSGGB) ») reprend les mêmes sujets pour une formation en groupe.

## 2.3.0 — 23 novembre 2026

### Préparation à plusieurs en direct
- Le partage en direct propose deux façons de partager : **Sur le terrain** (je dirige, les autres suivent en lecture seule, comme avant) ou **Préparer à plusieurs** (tout le monde modifie la carte).
- En préparation à plusieurs, les personnes invitées ouvrent **l'application complète** avec tous les outils ; leur travail en cours est d'abord rangé dans leur bibliothèque.
- Les modifications faites **en même temps** sont **fusionnées** au lieu de s'écraser : chacun garde ses ajouts (insérés à leur place), les suppressions et déplacements de chacun s'appliquent, et pour une même valeur changée par deux personnes, la plus récente l'emporte. Elles arrivent chez les autres en une à deux secondes, sans interrompre ce qu'on est en train de dessiner. Une notification discrète indique qui a modifié la carte.
- Ce qui est partagé : le tracé ouvert (itinéraire, azimuts ou grand jeu) et, pour un itinéraire, les tracés de la bibliothèque affichés avec lui.
- Le chef peut reprendre la main seul en révoquant le lien co-administrateur (Partage › Réglages).

## 2.2.0 — 23 novembre 2026

### Pilotage par ChatGDB
- ScoutMap offre maintenant à ChatGDB le **même canal de commandes que les applications de la suite Craft** (Word, Excel…) : ChatGDB peut créer un itinéraire, ajouter des points par nom de lieu, coordonnées ou azimut, choisir chemin, ligne droite ou azimut, lire la distance et la durée, ouvrir et afficher des tracés de la bibliothèque, changer le fond, la grille ou l'échelle, ouvrir l'impression. 27 commandes, décrites dans la fiche ChatGDB.
- **Vue partielle** (`?vue=carte`) : la carte seule, avec les tracés choisis chacun de sa couleur et une légende (nom et distance), en lecture seule, sans rien enregistrer. ChatGDB s'en sert pour montrer une carte dans un artefact.

## 2.1.0 — 23 novembre 2026

### Itinéraire et azimuts réunis
- **Barre d'outils flottante** dans l'itinéraire, comme celle du grand jeu : **Déplacer** (la carte bouge sans poser de point), puis la façon de rejoindre le point suivant : **Chemin** (par les routes et sentiers), **Droite** (à vol d'oiseau) ou **Azimut**.
- On peut **mélanger** les trois dans un même itinéraire : un morceau en azimut au milieu d'un itinéraire, par exemple. Clic droit sur un point pour changer la façon de le rejoindre.
- **Azimut** : ligne droite avec l'azimut à la boussole, **en degrés et par rapport au nord magnétique** (la déclinaison est estimée automatiquement, sans réglage), le contre-azimut et la distance. Affichés sur la carte, dans la liste des points et sur la feuille de route imprimée.
- **Placer le point suivant par azimut et distance** (outil Azimut) : le point est posé depuis le dernier, en tenant compte de la déclinaison.
- « Créer des azimuts » à l'accueil ouvre un itinéraire avec l'outil Azimut. Les anciens travaux d'azimuts s'ouvrent comme avant.
- **Plus de bouton Édition / Verrouillé** : l'outil Déplacer le remplace. Un nouvel itinéraire commence directement en pose de points ; un itinéraire rouvert s'ouvre en Déplacer, pour ne pas ajouter de point par mégarde. Échap termine la pose de points.

## 2.0.1 — 23 novembre 2026

### Corrections
- **Boucle à deux points** : avec seulement un départ et une arrivée, l'itinéraire est toujours un aller simple (avant, une boucle refaisait le même chemin au retour et doublait la distance). Une boucle demande au moins trois points.
- **Profil d'altitude** : il n'apparaît qu'une fois au moins deux points placés et le tracé calculé.
- **Boussole** : le cap tient compte de l'inclinaison du téléphone. Tenu incliné ou presque droit (comme pour lire la carte en marchant), il ne dérive plus et ne s'inverse plus. Le lissage réagit plus vite aux vrais demi-tours et filtre mieux les petits tremblements. Sur iPhone, un message propose de recalibrer quand la boussole est imprécise.
- **Aperçu d'impression** : toutes les feuilles (feuilles de route et cartes) s'affichent tout de suite ; les noms des lieux, le profil d'altitude et les fonds de carte se remplissent ensuite sans bloquer les feuilles suivantes.

### Nouveautés
- **Recherche** : on peut coller des coordonnées dans tous les formats (degrés décimaux avec point ou virgule, degrés minutes secondes, lettres N/S/E/O, Lambert 93, UTM) et des liens de carte (Google Maps, OpenStreetMap, Géoportail, « geo: »). Un lien Google Maps sans position cherche le lieu nommé ; un lien court (maps.app.goo.gl) affiche comment obtenir le lien complet.

## 2.0.0 — 20 novembre 2026

### Nouveautés
- **Bouton Retour** : il ne fait plus quitter ScoutMap. Il ferme l'aperçu d'impression, la page Réglages, la fenêtre ou le menu ouvert, sinon il ramène à l'accueil.
- **Notifications** : les messages apparaissent en cartes sous la barre du haut, puis se rétrécissent et rentrent dans le bouton **Notifications**, où on les retrouve (liste « Récentes »). On les fait disparaître en les **glissant** de côté, comme sur un téléphone. Trois niveaux : **« À vérifier »** (point sans chemin, tunnel, passage à vol d'oiseau, route nationale, distance dépassée) reste affiché jusqu'à ce qu'on le ferme ; les simples informations (point posé sur l'église, position trouvée) passent vite. L'avis de nouvelle version y passe aussi, avec son bouton « Mettre à jour ».
- **Boussole** toujours visible avec les boutons de la carte : un appui oriente la carte dans la direction du téléphone (et démarre la position), un autre remet le nord en haut ; l'aiguille montre toujours le nord. Plus de saccade quand le téléphone passe par le nord. Si les capteurs de mouvement sont désactivés pour le site, une notification explique comment les autoriser.
- La barre latérale n'a plus de bouton Itinéraire / Azimuts / Grand jeu : on choisit le type de travail à l'accueil, et le bouton Panneau ramène aux outils.
- **Ma position** : un cône montre la direction du téléphone (boussole, sinon le sens de la marche). Un 2e appui fait tourner la carte dans votre direction, comme l'application Cartes IGN ; le bouton **N** remet le nord en haut. Si la boussole ne répond pas, ScoutMap dit pourquoi (capteurs bloqués, accord refusé sur iPhone, ordinateur sans boussole) ; **Réglages › Général › Tester la boussole** permet de vérifier un appareil.
- **Carroyage kilométrique bleu**, comme sur les cartes IGN papier (1 km, soit des carreaux de 4 cm au 1 : 25 000).
- **Page Réglages** en pleine page, rangée par catégories (Général, Itinéraire, Azimuts, Grand jeu, Impression, Hors connexion, Version et nouveautés), avec les **valeurs par défaut** des nouveaux tracés : boucle ou aller simple, distance maximale, optimisation, allure, options de calcul, unités d'azimut, choix d'impression.
- **Bibliothèque** : sélection de plusieurs tracés (Ctrl + clic, Maj + clic), **Tout sélectionner**, puis Afficher, Imprimer ou Masquer la sélection.
- L'accueil garde la barre latérale.

### Hors connexion et application installée
- La carte IGN **SCAN 25** est enregistrée par défaut, sur la surface d'une feuille **A0 au 1 : 25 000** (21 × 30 km) avec la meilleure netteté. Un cadre doré sur la carte montre la zone ; on déplace la carte pour recadrer. Formats A1 à A4, paysage, ou « ce qui est à l'écran ».
- Pendant le téléchargement : avancement dans une notification, écran maintenu allumé, bouton Arrêter ; « Compléter » reprend là où on s'est arrêté.
- Cartes enregistrées : vérifier qu'une carte est complète, la mettre à jour, la renommer ; rappel au-delà de 6 mois ; contour vert sur la carte quand on est sans réseau.
- Espace de stockage utilisé et protection des cartes contre l'effacement automatique par le navigateur.
- Installation guidée selon l'appareil (iPhone, Android, ordinateur) ; état « prête à démarrer sans réseau ».
- Application installée : raccourcis sur l'icône (nouvel itinéraire, azimuts, grand jeu, cartes hors connexion) et ouverture directe des fichiers GPX, KML et PDF ScoutMap.

### Impression
- **Impression simple** (bouton Imprimer) : le tracé ouvert seulement. **Impression groupée** : depuis la bibliothèque (sélection puis Imprimer), chaque tracé comme un document à part, avec **un onglet par tracé** dans l'aperçu pour le relire, le renommer, l'imprimer ou en faire le PDF seul.
- L'aperçu pose **toutes les feuilles d'un coup** (cadres, textes, tracés), puis les fonds de carte se chargent au fur et à mesure.
- Sur les cartes de l'itinéraire, seuls les **points** sont dessinés par défaut (le tracé reste disponible : « Tracé sur les cartes : Affiché »).
- Marges plus étroites : la carte occupe une plus grande partie de la feuille.
- L'en-tête de chaque feuille se place dans le coin où il ne cache aucune étape.

### Grand jeu plus simple
- Les consignes s'affichent pendant le dessin (comment terminer une zone, poser un élément…) ; Retour arrière retire le dernier point posé.
- L'élément qu'on vient de poser est sélectionné (on règle sa couleur sans toucher aux autres) ; choisir un outil désélectionne l'élément précédent.
- La barre de style du bas ne déborde plus : tous les réglages sont visibles, aussi sur téléphone.
- Sur téléphone, le volet se referme quand on prend un outil pour dessiner sur la carte.
- Un seul nom pour le jeu (celui de l'assistant devient le nom du travail) ; l'assistant n'a plus de bouton en double, et « Annuler » sur un jeu vide ramène à l'accueil.
- Libellés plus clairs : « Plusieurs » (poser plusieurs fois le même élément), « Couleurs des prochains dessins », couleurs sans code hexadécimal.
- Les fonds historiques choisis (Cassini, carte de 1950…) sont conservés à la réouverture.
- Impression d'un jeu : plus de choix propres à l'itinéraire, et l'échelle de la carte générale est indiquée exactement.

### Corrections
- Bibliothèque : un tracé n'apparaît plus en double (ou plus) à l'impression ; une copie ancienne d'un tracé modifié ou renommé n'est plus imprimée en plus.
- Bibliothèque : le nom affiché est celui donné à l'itinéraire, et non « Itinéraire du (date) ».
- Les cartes SCAN 25 enregistrées sont bien servies sans réseau.
- Le numéro de version de l'application est de nouveau lisible dans les réglages.

### Qualité
- Le moteur de l'application (`js/app.js`, 3 700 lignes) est découpé en 18 parties par domaine dans `src/app/`, réassemblées par `npm run build`.
- Tests automatiques (`npm test`) lancés sur chaque pull request et avant chaque mise en ligne : une erreur bloque la publication. Essai complet dans un vrai navigateur : `npm run e2e`.
- Versions publiées sur GitHub automatiquement dès qu'un nouveau numéro arrive sur `main`, avec les notes de ce fichier ; documentation (README, guide d'utilisation, architecture, notes de reprise).
- Une ancienne carte de jeu contenant des données privées a été effacée de l'historique du dépôt.

## 1.x — 2 au 20 novembre 2026

Versions publiées avant la mise en place de cet historique (pull requests n° 1 à 111 du dépôt) : cartes IGN, itinéraire, azimuts, grand jeu (thèmes, calques réalistes, effets), impression multi-feuilles avec feuille de route, hors connexion, SCAN 25 par le serveur ScoutHub, partage en direct chiffré (positions, discussion, appel vocal de groupe), bibliothèque des tracés.
