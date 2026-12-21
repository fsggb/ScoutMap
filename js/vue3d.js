'use strict';
/* Vue 3D du relief (globe, IGN LiDAR HD / RGE ALTI + photo aérienne sur la France, OpenStreetMap ailleurs).
   Fonctionnalité EN LIGNE UNIQUEMENT (données demandées en direct à chaque ouverture) : contrairement au reste de
   l'application, elle n'a pas besoin de marcher hors connexion. iTowns (développé par l'IGN, avec three.js inclus)
   est donc chargé à la demande depuis un CDN, uniquement au premier clic sur « Relief 3D », plutôt que vendorisé :
   il ne sert à rien sans réseau de toute façon, et pèse plusieurs Mo. Si le chargement échoue (pas de réseau, CDN
   bloqué), un message clair s'affiche, sans jamais bloquer le reste de l'application.
   S'affiche à la place de la carte (#map), dans le même emplacement, plutôt que dans une fenêtre à part. */
(function () {
  var GP = 'https://data.geopf.fr';
  var ITOWNS_URL = 'https://cdn.jsdelivr.net/npm/itowns@2.47.0/dist/itowns.umd.js';
  var LAMBERT93 = '+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
  // Emprise large de la France métropolitaine (+ marge), en degrés : au-delà, le relief IGN n'existe pas.
  var FRANCE = [-5.3, 42.2, 8.3, 51.2]; // ouest, sud, est, nord

  var itownsLib = null, itownsLoading = null, view = null;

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

  function construire(centre) {
    var it = itownsLib;
    var div = document.getElementById('v3d-layer');

    var v = new it.GlobeView(div, { coord: new it.Coordinates('EPSG:4326', centre.lng, centre.lat), range: 25000, tilt: 50 });

    // Relief : SRTM dans le monde entier, puis IGN (LiDAR HD / RGE ALTI) par-dessus sur la France, plus précis.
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

    // Photo : OpenStreetMap dans le monde entier (déjà utilisé comme fond 2D dans ScoutMap), photo aérienne IGN par-dessus sur la France.
    var sourceOSM = new it.TMSSource({
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', crs: 'EPSG:3857', format: 'image/png',
      attribution: { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
    });
    v.addLayer(new it.ColorLayer('fond_monde', { source: sourceOSM }));

    var sourceOrtho = new it.WMTSSource({
      url: GP + '/wmts', crs: 'EPSG:3857', format: 'image/jpeg',
      name: 'ORTHOIMAGERY.ORTHOPHOTOS', tileMatrixSet: 'PM_0_19', zoom: { min: 0, max: 19 },
      extent: new it.Extent('EPSG:4326', FRANCE[0], FRANCE[2], FRANCE[1], FRANCE[3]),
    });
    v.addLayer(new it.ColorLayer('photo_france', { source: sourceOrtho }));

    etat(null);
    return v;
  }

  function open() {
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
        overlay.innerHTML = '<div class="v3d-status" id="v3d-status"></div>'
          + '<button type="button" class="v3d-quit" id="v3d-quit" title="Revenir à la carte 2D" aria-label="Revenir à la carte 2D">2D</button>'
          + '<i class="v3d-badge">en ligne uniquement</i>';
        document.getElementById('v3d-quit').addEventListener('click', close);
        view = construire(centre);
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
    if (view) { try { view.dispose(); } catch (e) { /* ignoré */ } view = null; }
  }

  function toggle() { if (document.body.classList.contains('v3d-open')) close(); else open(); }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('v3d-open');
    if (btn) btn.addEventListener('click', open);
  });

  window.SM3D = { open: open, close: close, toggle: toggle, get view() { return view; } };
})();
