# Avions en direct (mis de côté)

Calque préparé puis retiré de l'application en décembre 2026 : trop compliqué pour ce qu'il apporte. Rien ici n'est chargé par le site.
Tout est gardé pour pouvoir le remettre plus tard sans repartir de zéro.

| Fichier | Rôle |
|---|---|
| `client.js` | Le calque : demande les avions, les fait avancer entre deux réponses, les place à leur vraie hauteur en 3D |
| `style.css` | Les règles d'affichage (`#vols`, `.vol`) |
| `serveur.js` | Le relais à poser sur le serveur de ScoutHub (jamais mis en service) |
| `essai.test.js` | L'essai automatique : `node --test docs/avions/essai.test.js` |

## Comment ça marche
- Positions réelles d'[adsb.lol](https://adsb.lol) (données libres, licence ODbL : la source doit être citée). Le site ne peut pas les lire directement, d'où le relais.
- Le relais répond à `GET /avions?lat=48&lon=2` (185 km à la ronde ; `&large=1` : 460 km) par `{ t, avions: [[nom, type, lat, lon, altitude m, vitesse km/h, cap, ancienneté s], …] }`.
- Le lieu envoyé est arrondi à un demi-degré : personne ne peut savoir où se trouve l'utilisateur.

## Pour le remettre
1. Serveur (dépôt ScoutHub, `cloudflare/src/`) : copier `serveur.js` en `avions.js`, puis dans `index.js` ajouter
   `import { avions } from "./avions.js";` et `if (req.method === "GET" && url.pathname === "/avions") return avions(req, env, ctx, url);`.
   Vérifier d'abord que les conditions d'adsb.lol conviennent toujours.
2. Site : remettre `client.js` dans `js/avions.js`, sa balise dans `index.html`, les règles de `style.css` dans `css/style.css`.
3. Calque : dans `LAYERS` (`src/app/01-fonds-scan25.js`), `avions: { label: 'Avions en direct', icon: 'plane', vector: true, n: 19, o: {} }` ; dans `applyLayers`, `if (window.SMVols) SMVols.change();`.
4. À adapter : `client.js` connaît l'ancienne vue au sol (mode « regard »), remplacée depuis par la carte 3D dont on lève la tête. Seul le cas `SM3D.actif()` reste utile, avec le lieu de l'œil donné par `SM3D.tete()`.
