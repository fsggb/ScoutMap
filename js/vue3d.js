'use strict';
/* Vue 3D du relief (globe, IGN LiDAR HD / RGE ALTI + photo aérienne sur la France, OpenStreetMap ailleurs).
   Fonctionnalité EN LIGNE UNIQUEMENT (données demandées en direct à chaque ouverture) : contrairement au reste de
   l'application, elle n'a pas besoin de marcher hors connexion. iTowns (développé par l'IGN, avec three.js inclus)
   est donc chargé à la demande depuis un CDN, uniquement au premier clic sur « Relief 3D », plutôt que vendorisé :
   il ne sert à rien sans réseau de toute façon, et pèse plusieurs Mo. Si le chargement échoue (pas de réseau, CDN
   bloqué), un message clair s'affiche, sans jamais bloquer le reste de l'application.
   S'affiche à la place de la carte (#map), dans le même emplacement, plutôt que dans une fenêtre à part.
   Fonds multiples, comme pour la carte 2D (voir applyFond) : la position de la vue ne change jamais quand on
   change de fond, seul le dessin change. Le relief fin (LiDAR HD, à l'arbre et au bâtiment près) ne s'active que
   lorsqu'on est assez zoomé pour qu'il serve à quelque chose (voir sourceFranceDetail ci-dessous). */
(function () {
  var GP = 'https://data.geopf.fr';
  var ITOWNS_URL = 'https://cdn.jsdelivr.net/npm/itowns@2.47.0/dist/itowns.umd.js';
  var LAMBERT93 = '+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
  // Emprise large de la France métropolitaine (+ marge), en degrés : au-delà, le relief IGN n'existe pas.
  var FRANCE = [-5.3, 42.2, 8.3, 51.2]; // ouest, sud, est, nord
  // Couleurs des points, identiques aux épingles de la carte 2D (style Google Maps).
  var COULEURS = { start: '#1e8e3e', end: '#d93025', via: '#1a56c4', spot: '#8e44ad' };

  var itownsLib = null, itownsLoading = null, view = null;
  var fondActuel = 'photo'; // conservé d'une ouverture à l'autre, dans cette session
  var nadir = false, tiltAvantNadir = 50; // vue « à plat » : on reste dans la même vue 3D, juste la caméra qui change
  var FONDS = {
    photo: { label: 'Photo aérienne (France) / plan (ailleurs du monde)', icon: 'i-layers' },
    plan: { label: 'Plan (OpenStreetMap, partout)', icon: 'i-map' },
    relief: { label: 'Relief ombré (France, sans photo : plus net que l’ortho une fois zoomé)', icon: 'i-shade' },
  };

  function chargerItowns() {
    if (itownsLib) return Promise.resolve(itownsLib);
    if (itownsLoading) return itownsLoading;
    itownsLoading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = ITOWNS_URL;
      s.onload = function () {
        if (!window.itowns) { reject(new Error('Bibliothèque 3D invalide')); return; }
        itownsLib = window.itowns;
        try { itownsLib.CRS.defs('EPSG:2154', LAMBERT93); } catch (e) { /* déjà définie */ }
        resolve(itownsLib);
      };
      s.onerror = function () { reject(new Error('Impossible de charger la bibliothèque 3D (pas de réseau ?)')); };
      document.head.appendChild(s);
    });
    return itownsLoading;
  }

  function etat(msg, bad) {
    var el = document.getElementById('v3d-status');
    if (!el) return;
    if (msg == null) { el.hidden = true; return; }
    el.hidden = false; el.textContent = msg; el.classList.toggle('bad', !!bad);
  }

  // ---------- Fond (photo aérienne / plan), comme pour la carte 2D : ne touche jamais la position de la vue ----------
  function sourceOSM() {
    return new itownsLib.TMSSource({
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', crs: 'EPSG:3857', format: 'image/png',
      attribution: { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
    });
  }
  function sourceOrtho() {
    return new itownsLib.WMTSSource({
      url: GP + '/wmts', crs: 'EPSG:3857', format: 'image/jpeg',
      name: 'ORTHOIMAGERY.ORTHOPHOTOS', tileMatrixSet: 'PM_0_19', zoom: { min: 0, max: 19 },
      extent: new itownsLib.Extent('EPSG:4326', FRANCE[0], FRANCE[2], FRANCE[1], FRANCE[3]),
    });
  }
  // Ombrage du relief (pas de photo, pas de végétation dessinée : juste la forme du terrain) : le même calque que
  // l'overlay « Ombrage du relief » de la carte 2D. Donne un rendu plus net et plus lisible qu'une photo aérienne
  // une fois bien zoomé, sans dépendre d'un format de maillage 3D que l'IGN ne publie pas.
  function sourceShade() {
    return new itownsLib.WMTSSource({
      url: GP + '/wmts', crs: 'EPSG:3857', format: 'image/png',
      name: 'ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW', tileMatrixSet: 'PM_0_19', zoom: { min: 0, max: 16 },
      extent: new itownsLib.Extent('EPSG:4326', FRANCE[0], FRANCE[2], FRANCE[1], FRANCE[3]),
    });
  }
  function appliquerFond(f) {
    if (!view || !FONDS[f]) return;
    fondActuel = f;
    ['fond_monde', 'photo_france', 'relief_france'].forEach(function (id) {
      try { view.getLayerById(id); view.removeLayer(id); } catch (e) { /* absent */ }
    });
    view.addLayer(new itownsLib.ColorLayer('fond_monde', { source: sourceOSM() }));
    if (f === 'photo') view.addLayer(new itownsLib.ColorLayer('photo_france', { source: sourceOrtho() }));
    if (f === 'relief') view.addLayer(new itownsLib.ColorLayer('relief_france', { source: sourceShade() }));
    view.notifyChange();
    majBoutonsFond();
  }
  function majBoutonsFond() {
    Array.prototype.forEach.call(document.querySelectorAll('.zoomctl [data-v3d-fond]'), function (b) {
      b.classList.toggle('on', b.dataset.v3dFond === fondActuel);
    });
  }

  // ---------- Vue « à plat » (caméra au-dessus, parfaitement tangente au sol), sans quitter la vue 3D ----------
  // Contrairement à une vraie bascule vers la carte 2D (qui changerait de fond et d'outils), on reste dans le
  // même globe, à la même position et avec le même fond : seule l'inclinaison de la caméra change.
  function basculerNadir() {
    if (!view || !view.controls || !itownsLib) return;
    var cam = itownsLib.CameraUtils.getTransformCameraLookingAtTarget(view, view.camera.camera3D);
    if (!nadir) { tiltAvantNadir = cam.tilt; }
    var cible = nadir ? tiltAvantNadir : 90;
    view.controls.lookAtCoordinate({ coord: cam.coord, range: cam.range, heading: cam.heading, tilt: cible }, true);
    nadir = !nadir;
    majBoutonNadir();
  }
  function majBoutonNadir() {
    var b = document.getElementById('v3d-nadir'); if (!b) return;
    b.innerHTML = '<svg class="ic"><use href="#' + (nadir ? 'i-mountain' : 'i-target') + '"/></svg>';
    b.title = nadir ? 'Revenir à la vue inclinée (relief)' : 'Vue de dessus (à plat)';
    b.setAttribute('aria-label', b.title);
  }

  // ---------- Boutons ajoutés dans le vrai bloc de zoom (.zoomctl) pendant que la vue 3D est ouverte ----------
  // Le relief 3D est un fond de carte comme un autre : pas de panneau flottant séparé pour ses réglages, on
  // rallonge juste la même colonne de boutons que la carte 2D (zoom, recadrer, ma position…), et on la remet
  // comme avant en quittant.
  var boutons3D = null;
  function bouton3D(id, icone, titre, onClick) {
    var b = document.createElement('button');
    b.type = 'button'; b.id = id; b.title = titre; b.setAttribute('aria-label', titre);
    b.innerHTML = '<svg class="ic"><use href="#' + icone + '"/></svg>';
    b.addEventListener('click', onClick);
    return b;
  }
  function ajouterBoutonsZoomctl() {
    var bar = document.querySelector('.zoomctl'); if (!bar) return;
    retirerBoutonsZoomctl();
    boutons3D = Object.keys(FONDS).map(function (f) {
      var b = bouton3D('v3d-fond-' + f, FONDS[f].icon, FONDS[f].label, function () { appliquerFond(f); });
      b.dataset.v3dFond = f; return b;
    });
    boutons3D.push(bouton3D('v3d-nadir', 'i-target', 'Vue de dessus (à plat)', basculerNadir));
    boutons3D.push(bouton3D('v3d-quit', 'i-x', 'Quitter le relief 3D (revenir au fond précédent)', close));
    boutons3D.forEach(function (b) { bar.appendChild(b); });
    majBoutonsFond();
  }
  function retirerBoutonsZoomctl() {
    if (!boutons3D) return;
    boutons3D.forEach(function (b) { if (b.parentNode) b.parentNode.removeChild(b); });
    boutons3D = null;
  }

  // ---------- Zoom et déplacement : les mêmes boutons que la carte 2D (voir 04-interface.js), le relief 3D est un
  // fond de carte comme un autre, pas un mode à part avec ses propres outils. ----------
  // Plancher de zoom vérifié : en dessous, les tuiles (ortho/ombrage) n'ont plus la résolution pour suivre et
  // l'écran devient flou/uni avant même de toucher le relief — la détection de collision d'iTowns protège les
  // gestes (pincer/molette) mais pas ce déplacement programmé, donc on se protège nous-mêmes ici.
  var PORTEE_MIN = 20;
  function zoom(sens) {
    if (!view || !view.controls || !itownsLib) return;
    var cam = itownsLib.CameraUtils.getTransformCameraLookingAtTarget(view, view.camera.camera3D);
    var range = Math.max(PORTEE_MIN, cam.range * (sens > 0 ? 0.6 : 1 / 0.6));
    view.controls.lookAtCoordinate({ coord: cam.coord, range: range, heading: cam.heading, tilt: cam.tilt }, true);
  }
  // sc : échelle approximative façon carte 2D (1 : sc) — correspondance approximative, le relief 3D n'a pas la même notion d'échelle qu'un plan.
  function goTo(lat, lon, sc) {
    if (!view || !view.controls || !itownsLib) return;
    var cam = itownsLib.CameraUtils.getTransformCameraLookingAtTarget(view, view.camera.camera3D);
    var range = sc ? Math.max(300, sc * 0.4) : cam.range;
    view.controls.lookAtCoordinate({ coord: new itownsLib.Coordinates('EPSG:4326', lon, lat), range: range, heading: cam.heading, tilt: cam.tilt }, true);
  }

  // ---------- Points et itinéraire du projet en cours, drapés sur le relief ----------
  // iTowns ne pose pas les points/lignes sur le relief tout seul (sans altitude, ils restent au niveau de la mer,
  // donc enfoncés dans la montagne) : on lit l'altitude réelle à chaque point avec DEMUtils et on l'ajoute aux
  // coordonnées GeoJSON (3e valeur), le temps que le relief soit chargé.
  var coucheItin = []; // ids des calques ajoutés, pour pouvoir les retirer proprement
  function fc(features) { return { type: 'FeatureCollection', features: features }; }
  function altitudeA(it, v, lon, lat) {
    try {
      var a = it.DEMUtils.getElevationValueAt(v.tileLayer, new it.Coordinates('EPSG:4326', lon, lat));
      return (typeof a === 'number' && isFinite(a)) ? a : null;
    } catch (e) { return null; }
  }
  // attend que le relief soit chargé à cet endroit (jusqu'à ~5 s), pour que la première altitude lue soit la bonne
  function attendreRelief(it, v, lon, lat, cb) {
    var essais = 0;
    (function essai() {
      var a = altitudeA(it, v, lon, lat);
      if (a != null || ++essais > 15) { cb(); return; }
      setTimeout(essai, 350);
    })();
  }
  function ptAlt(it, v, lon, lat, surelevation) {
    var a = altitudeA(it, v, lon, lat);
    return { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lon, lat, (a == null ? 0 : a) + (surelevation || 0)] } };
  }
  function coucheVecteur(it, v, id, geojson, style) {
    var source = new it.FileSource({
      url: 'data:application/json,' + encodeURIComponent(JSON.stringify(geojson)),
      format: 'application/json', crs: 'EPSG:4326',
    });
    var couche = new it.FeatureGeometryLayer(id, { source: source, style: style, accurate: true });
    v.addLayer(couche);
    coucheItin.push(id);
  }
  function retirerCoucheItin(v) {
    coucheItin.forEach(function (id) { try { v.removeLayer(id); } catch (e) { /* déjà absent */ } });
    coucheItin = [];
  }
  function dessinerItineraire(it, v) {
    retirerCoucheItin(v);
    var SM = window.SM; if (!SM || !SM.S || !SM.S.route) return;
    var route = SM.S.route, wps = route.wps || [], spots = route.spots || [];
    var ligne = SM.routeLineCoords ? SM.routeLineCoords() : null; // [[lat,lon], ...], déjà au sol (routage réel ou vol d'oiseau)
    var centre = (ligne && ligne[0]) || (wps[0] && [wps[0].lat, wps[0].lon]);
    if (!centre) return; // rien à dessiner
    attendreRelief(it, v, centre[1], centre[0], function () {
      if (view !== v) return; // la vue a changé entre-temps (fermée ou reconstruite)
      if (ligne && ligne.length >= 2) {
        coucheVecteur(it, v, 'itin_ligne', fc([{
          type: 'Feature', properties: {},
          geometry: { type: 'LineString', coordinates: ligne.map(function (p) { var a = altitudeA(it, v, p[1], p[0]); return [p[1], p[0], a == null ? 0 : a]; }) },
        }]), { stroke: { color: route.color || '#1a56c4', width: 4 } });
      }
      var parRole = { start: [], via: [], end: [] };
      wps.forEach(function (w, i) {
        var role = SM.clsOf ? SM.clsOf(route, i) : (i === 0 ? 'start' : 'via');
        (parRole[role] || parRole.via).push(ptAlt(it, v, w.lon, w.lat, 1.5));
      });
      Object.keys(parRole).forEach(function (role) {
        if (parRole[role].length) coucheVecteur(it, v, 'itin_' + role, fc(parRole[role]), { point: { color: COULEURS[role], radius: 7, width: 2 } });
      });
      if (spots.length) coucheVecteur(it, v, 'itin_spot', fc(spots.map(function (w) { return ptAlt(it, v, w.lon, w.lat, 1.5); })), { point: { color: COULEURS.spot, radius: 6, width: 2 } });
    });
  }

  function construire(centre, fond, precis) {
    var it = itownsLib;
    var div = document.getElementById('v3d-layer');

    // « Ultra précis » : on arrive déjà zoomé (portée réduite), pour que le relief fin (MNS, zoom 14-17) et
    // l'ombrage soient actifs dès l'ouverture, au lieu d'avoir à zoomer soi-même pour les voir apparaître.
    var v = new it.GlobeView(div, {
      coord: new it.Coordinates('EPSG:4326', centre.lng, centre.lat),
      range: precis ? 1500 : 25000, tilt: precis ? 38 : 50,
    });
    view = v; // affecté tout de suite : appliquerFond() et les boutons de fond s'appuient sur cette variable de module

    // Sur téléphone, limiter la résolution de rendu : la fluidité du geste (pincer/tourner) compte plus que la netteté.
    try {
      var mobile = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
      if (mobile && v.mainLoop && v.mainLoop.gfxEngine && v.mainLoop.gfxEngine.renderer) {
        v.mainLoop.gfxEngine.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      }
    } catch (e) { /* ignoré : seulement un confort de performance */ }


    // Relief : SRTM dans le monde entier, puis IGN par-dessus sur la France (RGE ALTI, 1 m), plus précis.
    var sourceSRTM = new it.WMTSSource({
      url: GP + '/wmts', crs: 'EPSG:4326', format: 'image/x-bil;bits=32',
      name: 'ELEVATION.ELEVATIONGRIDCOVERAGE.SRTM3', tileMatrixSet: 'WGS84G_1_10', zoom: { min: 1, max: 10 },
    });
    v.addLayer(new it.ElevationLayer('relief_monde', { source: sourceSRTM }));

    var sourceFrance = new it.WMTSSource({
      url: GP + '/wmts', crs: 'EPSG:4326', format: 'image/x-bil;bits=32',
      name: 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', tileMatrixSet: 'WGS84G_6_14', zoom: { min: 6, max: 14 },
      extent: new it.Extent('EPSG:4326', FRANCE[0], FRANCE[2], FRANCE[1], FRANCE[3]),
    });
    v.addLayer(new it.ElevationLayer('relief_france', { source: sourceFrance }));

    // Relief fin (modèle de surface LiDAR HD : arbres et bâtiments compris, pas seulement le sol) : seulement quand
    // on est assez zoomé pour que cette précision serve à quelque chose, sinon ça ne change rien à l'écran.
    var sourceFranceDetail = new it.WMTSSource({
      url: GP + '/wmts', crs: 'EPSG:4326', format: 'image/x-bil;bits=32',
      name: 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS', tileMatrixSet: 'WGS84G_4_17', zoom: { min: 14, max: 17 },
      extent: new it.Extent('EPSG:4326', FRANCE[0], FRANCE[2], FRANCE[1], FRANCE[3]),
    });
    v.addLayer(new it.ElevationLayer('relief_france_detail', { source: sourceFranceDetail }));

    appliquerFond(fond);
    dessinerItineraire(it, v);

    etat(null);
    return v;
  }

  // opts.fond : fond à utiliser pour cette ouverture (sinon celui de la dernière fois). opts.precis : arrive zoomé,
  // pour l'entrée « ultra précis » du choix de fonds.
  function open(opts) {
    opts = opts || {};
    if (opts.fond && FONDS[opts.fond]) fondActuel = opts.fond;
    var precis = !!opts.precis;
    var overlay = document.getElementById('v3d-layer');
    if (!overlay) return;
    if (!navigator.onLine) {
      if (window.SM && SM.toast) SM.toast('Relief 3D : connectez-vous à internet pour l’utiliser.', { kind: 'warn' });
      return;
    }
    document.getElementById('layer-pop') && (document.getElementById('layer-pop').hidden = true);
    overlay.hidden = false;
    document.body.classList.add('v3d-open');
    etat('Chargement du relief…');
    var centre = (window.SM && SM.map) ? SM.map.getCenter() : { lat: 46.6, lng: 2.5 };

    chargerItowns().then(function () {
      try {
        if (view) { try { view.dispose(); } catch (e) { /* ignoré */ } }
        nadir = false;
        overlay.innerHTML = '<div class="v3d-status" id="v3d-status"></div><i class="v3d-badge">en ligne uniquement</i>';
        ajouterBoutonsZoomctl();
        construire(centre, fondActuel, precis);
      } catch (e) {
        etat('La vue 3D n’a pas pu s’afficher (' + e.message + ').', true);
      }
    }).catch(function (e) {
      etat(e.message || 'Vue 3D indisponible.', true);
    });
  }

  function close() {
    var overlay = document.getElementById('v3d-layer');
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('v3d-open');
    retirerBoutonsZoomctl();
    coucheItin = [];
    if (view) { try { view.dispose(); } catch (e) { /* ignoré */ } view = null; }
  }

  function toggle() { if (document.body.classList.contains('v3d-open')) close(); else open(); }

  // ---------- Entrées « Relief 3D » dans le choix de fond (comme les autres fonds, avec un aperçu) ----------
  // Deux aperçus dessinés (pas de vraie vignette : une vue 3D ne se capture pas à peu de frais), pour montrer au
  // premier coup d'œil la différence : vue d'ensemble (photo) contre relief ombré zoomé (plus précis, plus lisible).
  function miniature(svg) { return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg); }
  var V3D_ENTREES = [
    {
      mode: 'globe', titre: 'Relief 3D (globe)',
      img: miniature('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150">'
        + '<rect width="200" height="150" fill="#eef0fb"/>'
        + '<path d="M-10 72a110 58 0 0 1 220 0" fill="none" stroke="#9aa3d9" stroke-width="2"/>'
        + '<path d="M0 98C40 78 70 112 110 92S170 78 200 98V150H0Z" fill="#cfe3b3"/>'
        + '<path d="M28 8C54 55 38 80 72 150" stroke="#e2a24a" stroke-width="4" fill="none" opacity=".55"/>'
        + '<circle cx="150" cy="34" r="9" fill="#1a2080" opacity=".18"/>'
        + '<text x="8" y="140" font-family="sans-serif" font-size="13" font-weight="700" fill="#000761">GLOBE 3D</text></svg>'),
    },
    {
      mode: 'precis', titre: 'Relief 3D ultra précis',
      img: miniature('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150">'
        + '<rect width="200" height="150" fill="#1f2a4d"/>'
        + '<path d="M0 112L40 62 70 97 100 42 130 92 160 57 200 102V150H0Z" fill="#3a4a7a"/>'
        + '<path d="M0 132L50 87 90 117 140 72 200 122V150H0Z" fill="#53659c" opacity=".85"/>'
        + '<g stroke="#c6a24e" stroke-width="1" opacity=".55" fill="none">'
        + '<path d="M20 100q30-15 60 0t60 0t60-10"/><path d="M10 122q30-12 60 2t60-2t60-8"/></g>'
        + '<text x="8" y="140" font-family="sans-serif" font-size="11.5" font-weight="700" fill="#fff">ULTRA PRÉCIS</text></svg>'),
    },
  ];
  document.addEventListener('DOMContentLoaded', function () {
    var grid = document.getElementById('v3d-grid');
    if (!grid) return;
    grid.innerHTML = '<h4 class="bg-h">Relief 3D (en ligne uniquement)</h4>' + V3D_ENTREES.map(function (e) {
      return '<button type="button" data-v3d-open="' + e.mode + '" title="' + e.titre + '"><img alt="" src="' + e.img + '"><span>' + e.titre + '</span></button>';
    }).join('');
    grid.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-v3d-open]'); if (!b) return;
      open(b.dataset.v3dOpen === 'precis' ? { fond: 'relief', precis: true } : {});
    });
  });

  window.SM3D = { open: open, close: close, toggle: toggle, zoom: zoom, goTo: goTo, get view() { return view; } };
})();
