'use strict';
/* Bascule 2D / 3D : met en relief le fond affiché, sur un maillage fabriqué à partir des altitudes (js/altitudes.js).
   Principe : l'interface ne change pas. Le terrain en relief (MapLibre, js/vendor) se glisse DANS la carte Leaflet, sous
   les points et les menus ; on remplace seulement les deux fonctions qui passent d'un lieu à un point de l'écran. Clics,
   points à déplacer, menus, recherche, itinéraire, azimuts, grand jeu… restent donc exactement le code de la carte 2D.
   Les tracés, eux, sont redessinés par la carte graphique pour épouser le terrain.
   Zooms : MapLibre compte en tuiles de 512 points, Leaflet en 256 : zoom MapLibre = zoom Leaflet − 1. */
(function () {
  var SM = window.SM, map = SM && SM.map; if (!map || !window.SMAlti) return;
  var LIB = 'js/vendor/maplibre-gl.min.js';
  var PENTE = 58;                       // inclinaison de départ, en degrés
  var ML = null, libP = null, gl = null, boite = null;
  var etat = 'non';                     // non → charge → oui → ferme → non
  var btn = document.getElementById('relief-btn');
  var mobile = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);

  function actif() { return etat === 'oui'; }

  // ---------- Bibliothèque (chargée au premier passage en 3D seulement) ----------
  function charger() {
    if (ML) return Promise.resolve(ML);
    if (libP) return libP;
    libP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = LIB;
      s.onload = function () { if (!window.maplibregl) { rej(new Error('fichier incomplet')); return; } ML = window.maplibregl; protocoles(); res(ML); };
      s.onerror = function () { libP = null; s.remove(); rej(new Error('fichier non chargé')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  // Vue de loin, la carte au 1:25 000 est toute blanche au-delà des frontières : on y laisse voir la Terre
  function ajourer(im) {
    var c = document.createElement('canvas'), n = c.width = im.width, h = c.height = im.height, g = c.getContext('2d', { willReadFrequently: true }), p = 16, x, y, i, j; g.drawImage(im, 0, 0); var I = g.getImageData(0, 0, n, h), d = I.data, pile = [];
    function blanc(q) { q *= 4; return d[q + 3] && d[q] + d[q + 1] + d[q + 2] > 750; }
    for (y = 0; y < h; y += p) for (x = 0; x < n; x += p) { var tout = true; for (j = y; tout && j < Math.min(h, y + p); j++) for (i = x; i < Math.min(n, x + p); i++) if (!blanc(j * n + i)) { tout = false; break; } if (tout) pile.push(y * n + x); }
    if (!pile.length) return c; while (pile.length) { var k = pile.pop(); if (!blanc(k)) continue; d[k * 4 + 3] = 0; i = k % n; if (i) pile.push(k - 1); if (i < n - 1) pile.push(k + 1); if (k >= n) pile.push(k - n); if (k < n * (h - 1)) pile.push(k + n); }   // de proche en proche, jusqu'au dessin
    g.putImageData(I, 0, 0);
    return c;
  }
  function protocoles() {
    function morceaux(u) { var m = /:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/.exec(u); return [m[1], +m[2], +m[3], +m[4]]; }
    function sert(f) {
      return function (p, ctl) {
        var m = morceaux(p.url);
        return f(m[0], m[1], m[2], m[3], ctl.signal).then(createImageBitmap).then(function (b) { return { data: b }; });
      };
    }
    ML.addProtocol('alti', sert(SMAlti.codee));
    ML.addProtocol('peint', function (p) { var m = morceaux(p.url); return SM.LAYERS[m[0]].peint(m[1], m[2], m[3]).then(createImageBitmap).then(function (b) { return { data: b }; }); });
    ML.addProtocol('scan', function (p) { var m = morceaux(p.url); return scan(m[1], m[2], m[3]).then(createImageBitmap).then(function (c) { return m[1] <= 10 ? createImageBitmap(ajourer(c)) : c; }).then(function (b) { return { data: b }; }); });
  }

  // ---------- Fond et informations affichés (les mêmes que la carte 2D) ----------
  function source(k) {
    var d = SM.LAYERS[k], t = d.peint ? ['peint://' + k + '/{z}/{x}/{y}'] : d.scan ? ['scan://s/{z}/{x}/{y}'] : null;
    if (!t) { var u = SM.srcUrl(k, '{z}', '{x}', '{y}'); t = u.indexOf('{s}') < 0 ? [u] : ['a', 'b', 'c'].map(function (s) { return u.replace('{s}', s); }); }
    // même netteté que la carte 2D (voir wantOff)
    return { type: 'raster', tiles: t, tileSize: d.lidar || !SM.wantOff() ? 256 : 128, minzoom: d.scan ? 6 : 0, maxzoom: d.n };
  }
  var OMBRE = { plan: 1, osm: 1, osmfr: 1, cyclosm: 1 };   // fonds sans ombrage dessiné : le nôtre fait ressortir le relief
  var vus = {}, terrain = '';
  function majFonds() {
    if (!gl) return;
    var veut = {}, ordre = [SM.S.base];
    Object.keys(SM.LAYERS).forEach(function (k) { var d = SM.LAYERS[k]; if (!d.base && !d.vector && k !== 'hiking' && SM.ovOn(k)) ordre.push(k); });
    ordre.forEach(function (k) { veut[k] = k + '/' + SM.wantOff(); });
    Object.keys(vus).forEach(function (k) { if (vus[k] !== veut[k]) { gl.removeLayer('f-' + k); gl.removeSource('f-' + k); delete vus[k]; } });
    ordre.forEach(function (k, i) {
      if (vus[k]) return;
      var d = SM.LAYERS[k], o = d.o || {};
      gl.addSource('f-' + k, source(k));
      gl.addLayer({ id: 'f-' + k, type: 'raster', source: 'f-' + k, minzoom: Math.max(0, (o.minZoom || 0) - 1), paint: { 'raster-opacity': o.opacity == null ? 1 : o.opacity, 'raster-fade-duration': 150 } }, i ? 'reperes' : 'ombre');
      vus[k] = veut[k];
    });
    gl.setLayoutProperty('ombre', 'visibility', OMBRE[SM.S.base] ? 'visible' : 'none'); neige();
    var t = SM.LAYERS[SM.S.base].lidar ? 'alti-surf' : 'alti-alti';   // fond LiDAR : arbres et bâtiments en relief
    if (t !== terrain) { gl.setTerrain({ source: t, exaggeration: 1 }); if (!mobile) gl.terrain.meshSize = 192; altitudeSure(gl.terrain); terrain = t; }   // maillage plus serré sur ordinateur
  }
  // En arrivant d'un bond dans une région pas encore chargée, MapLibre croit le sol au niveau de la mer : il juge les montagnes
  // hors de vue, ne les charge donc jamais, et l'écran reste vide. Tant qu'il ne sait pas (0), on lui donne l'altitude du lieu.
  function altitudeSure(T) {
    var brute = T.getElevationForLngLatZoom, der = 0;
    T.getElevationForLngLatZoom = function (ll, z) {
      var h = brute.call(T, ll, z); if (h !== 0 || z < 7) return h;
      var a = SMAlti.connue(ll.lng, ll.lat, function () { if (gl) gl.triggerRepaint(); });
      if (a != null) der = a;
      return a == null ? der : a;
    };
  }
  function altiSource(sorte, max) { return { type: 'raster-dem', tiles: ['alti://' + sorte + '/{z}/{x}/{y}'], tileSize: 256, maxzoom: max, encoding: 'terrarium' }; }
  // Neige au sol pendant la météo (js/ciel.js) : blanche au-dessus de « ligne » mètres, sur les photos seulement, pour ne pas cacher les cartes dessinées
  var blanc = null;
  function neige(ligne) {
    if (ligne !== undefined) blanc = ligne; if (!gl || !gl.getLayer('reperes')) return; var oui = blanc != null && blanc < 4800 && /^ortho/.test(SM.S.base), c = 'rgba(244,248,253,';
    if (!oui) { if (gl.getLayer('neige')) gl.removeLayer('neige'); return; }
    var couleurs = ['interpolate', ['linear'], ['elevation'], blanc - 220, c + '0)', blanc - 40, c + '.35)', blanc + 160, c + '.52)', blanc + 900, c + '.7)'];
    if (gl.getLayer('neige')) gl.setPaintProperty('neige', 'color-relief-color', couleurs); else gl.addLayer({ id: 'neige', type: 'color-relief', source: 'ombre', paint: { 'color-relief-color': couleurs } }, 'reperes');
  }
  function style() {
    return {
      version: 8, projection: { type: 'globe' },
      sources: {
        'alti-alti': altiSource('alti', 15), 'alti-surf': altiSource('surf', 18), ombre: altiSource('alti', 15),
        monde: { type: 'raster', tiles: [SM.srcUrl('ortho', '{z}', '{x}', '{y}')], tileSize: 256, maxzoom: 8 },
        traces: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, maxzoom: 18, tolerance: 0.2 }
      },
      layers: [
        { id: 'papier', type: 'background', paint: { 'background-color': '#d9d2c0' } },
        { id: 'monde', type: 'raster', source: 'monde', maxzoom: 11, paint: { 'raster-fade-duration': 0 } },   // la Terre vue de loin, là où le fond choisi n'a rien
        { id: 'ombre', type: 'hillshade', source: 'ombre', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#3c4460', 'hillshade-highlight-color': '#ffffff' } },
        { id: 'reperes', type: 'background', layout: { visibility: 'none' } }
      ],
      sky: { 'sky-color': '#8fbfe8', 'horizon-color': '#e6f0f7', 'fog-color': '#e6eef4', 'fog-ground-blend': 0.75, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 8, 0] }
    };
  }

  // ---------- Tracés : tout ce que la carte 2D dessine en lignes et surfaces, posé sur le terrain ----------
  var sale = false, tirets = {};
  function anneau(l) { return l.map(function (q) { return [q.lng, q.lat]; }); }
  function plat(a) { return !a.length || a[0].lat !== undefined; }
  function cercle(l) {
    var c = l.getLatLng(), r = l.getRadius(), k = 180 / Math.PI / 6378137, out = [];
    for (var i = 0; i <= 64; i++) { var a = i * Math.PI / 32; out.push([c.lng + r * k * Math.sin(a) / Math.cos(c.lat * Math.PI / 180), c.lat + r * k * Math.cos(a)]); }
    return out;
  }
  function figures() {
    var out = [], caches = {};
    if (parcours) parcours.caches.forEach(function cacher(g) { caches[L.stamp(g)] = 1; if (g.eachLayer) g.eachLayer(cacher); });
    map.eachLayer(function (l) {
      if (!(l instanceof L.Path) || caches[L.stamp(l)]) return;
      var o = l.options, w = o.stroke === false ? 0 : (o.weight || 0), g, surf = false;
      if (l instanceof L.Circle) { g = { type: 'Polygon', coordinates: [cercle(l)] }; surf = true; }
      else if (l instanceof L.CircleMarker) { var c = l.getLatLng(); g = { type: 'Point', coordinates: [c.lng, c.lat] }; }
      else if (l instanceof L.Polygon) {
        var p = l.getLatLngs(), ferme = function (r) { var a = anneau(r); if (a.length) a.push(a[0]); return a; }; surf = true;
        if (plat(p)) p = [p];
        g = plat(p[0]) ? { type: 'Polygon', coordinates: p.map(ferme) } : { type: 'MultiPolygon', coordinates: p.map(function (q) { return q.map(ferme); }) };
      } else if (l instanceof L.Polyline) {
        var q = l.getLatLngs(); g = plat(q) ? { type: 'LineString', coordinates: anneau(q) } : { type: 'MultiLineString', coordinates: q.map(anneau) };
      } else return;
      var fo = o.fill === false || (!o.fill && !surf && g.type !== 'Point') ? 0 : (o.fillOpacity == null ? 0.2 : o.fillOpacity), so = o.opacity == null ? 1 : o.opacity;
      if (so < 0.02) w = 0;
      if (!w && !fo) return;
      var t = o.dashArray && w ? String(o.dashArray).split(/[\s,]+/).map(function (x) { return Math.max(0.01, +x / w); }).filter(isFinite).join(' ') : '';
      out.push({ type: 'Feature', geometry: g, properties: { s: surf ? 1 : 0, c: o.color || '#3388ff', w: w, o: so, fc: o.fillColor || o.color || '#3388ff', fo: fo, r: o.radius || 0, t: t, b: o.lineCap === 'butt' ? 1 : 0 } });
    });
    return out;
  }
  function coucheLigne(id, t, b) {
    gl.addLayer({ id: id, type: 'line', source: 'traces', filter: ['all', ['!=', ['geometry-type'], 'Point'], ['>', ['get', 'w'], 0], ['==', ['get', 't'], t]].concat(t ? [['==', ['get', 'b'], b]] : []),
      layout: { 'line-cap': b ? 'butt' : 'round', 'line-join': 'round' },
      paint: Object.assign({ 'line-color': ['get', 'c'], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'o'] }, t ? { 'line-dasharray': t.split(' ').map(Number) } : {}) }, 't-point');
  }
  function couchesTraces() {
    tirets = {};
    gl.addLayer({ id: 't-surf', type: 'fill', source: 'traces', filter: ['all', ['==', ['get', 's'], 1], ['>', ['get', 'fo'], 0]], paint: { 'fill-color': ['get', 'fc'], 'fill-opacity': ['get', 'fo'], 'fill-antialias': false } });
    gl.addLayer({ id: 't-point', type: 'circle', source: 'traces', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['get', 'r'], 'circle-color': ['get', 'fc'], 'circle-opacity': ['get', 'fo'], 'circle-stroke-width': ['get', 'w'], 'circle-stroke-color': ['get', 'c'], 'circle-stroke-opacity': ['get', 'o'] } });
    coucheLigne('t-ligne', '', 0);
  }
  function majTraces() {
    sale = false; if (!gl || !gl.getSource('traces')) return;
    var f = figures();
    f.forEach(function (x) { var p = x.properties, k = p.t + '|' + p.b; if (p.t && !tirets[k]) { tirets[k] = 1; coucheLigne('t-' + k, p.t, p.b); } });
    gl.getSource('traces').setData({ type: 'FeatureCollection', features: f });
  }
  // Survol : un seul tracé, dessiné au fur et à mesure du passage. Les autres (groupes) sont cachés pendant ce temps.
  var parcours = null;
  function trace(pts, couleur, groupes) {
    if (gl && gl.getSource('parcours')) { gl.removeLayer('p-ligne'); gl.removeLayer('p-bord'); gl.removeSource('parcours'); }
    parcours = null; if (!gl) return;
    if (pts) {
      var cum = [0], m = pts.map(function (q) { return ML.MercatorCoordinate.fromLngLat([q[1], q[0]]); });
      for (var i = 1; i < m.length; i++) cum.push(cum[i - 1] + Math.hypot(m[i].x - m[i - 1].x, m[i].y - m[i - 1].y));
      parcours = { caches: groupes, cum: cum, couleur: couleur, f: -1 };
      gl.addSource('parcours', { type: 'geojson', lineMetrics: true, maxzoom: 18, tolerance: 0.1, data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts.map(function (q) { return [q[1], q[0]]; }) } } });
      [['p-bord', 10], ['p-ligne', 6]].forEach(function (x) { gl.addLayer({ id: x[0], type: 'line', source: 'parcours', layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-width': x[1], 'line-gradient': degrade('#fff', 0) } }, 't-point'); });
    }
    salir();
  }
  function degrade(c, f) { var rien = 'rgba(0,0,0,0)'; return ['step', ['line-progress'], f > 0 ? c : rien, f > 0 && f < 1 ? f : 0.5, f >= 1 ? c : rien]; }
  function tracer(i, f) {   // dessiné jusqu'au tronçon i, à la fraction f
    if (!parcours || !gl) return;
    var c = parcours.cum, t = c[c.length - 1] || 1, v = Math.min(1, (c[i] + ((c[i + 1] || c[i]) - c[i]) * f) / t); if (v > 0.99999) v = 1;
    if (v === parcours.f) return; parcours.f = v;
    gl.setPaintProperty('p-bord', 'line-gradient', degrade('#ffffff', v)); gl.setPaintProperty('p-ligne', 'line-gradient', degrade(parcours.couleur, v));
  }
  function salir() { if (sale || !gl) return; sale = true; setTimeout(majTraces, 40); }
  ['redraw', 'setStyle'].forEach(function (n) {
    var avant = L.Path.prototype[n];
    L.Path.prototype[n] = function () { var r = avant.apply(this, arguments); if (gl && this._map === map) salir(); return r; };
  });
  map.on('layeradd layerremove', function (e) { if (gl && e.layer instanceof L.Path) salir(); });

  // ---------- D'un lieu à l'écran, et retour : le seul endroit où la carte 2D « sait » qu'elle est en relief ----------
  var cam = null;
  // Où est l'œil : au-dessus de quel point, à quelle hauteur du point regardé et à quelle distance (mètres)
  function camera(c, z, pente, cap) {
    var r = Math.PI / 180, la = c.lat * r, dist = gl.transform.cameraToCenterDistance * 40075016.686 * Math.cos(la) / (512 * Math.pow(2, z)), sol = Math.sin(pente * r) * dist;
    return { dist: dist, haut: Math.cos(pente * r) * dist, ll: new ML.LngLat(c.lng - Math.sin(cap * r) * sol / (111320 * Math.cos(la)), Math.max(-85, Math.min(85, c.lat - Math.cos(cap * r) * sol / 111320))) };
  }
  // Altitude du terrain affiché. (queryTerrainElevation de MapLibre fait pareil, mais refait à chaque appel la liste des tuiles : 100 fois plus lent.)
  function altitude(ll) {
    if (!gl || !gl.terrain) return null;
    return gl.terrain.getElevationForLngLatZoom(ML.LngLat.convert(ll), Math.max(0, Math.min(gl.terrain.tileManager.maxzoom, gl.transform.tileZoom)));
  }
  // On ne passe jamais sous le terrain : si l'œil allait y entrer, on redresse la vue jusqu'à repasser au-dessus.
  // Au plus bas, on est à hauteur d'homme ; de plus loin, la marge grandit (la carte graphique coupe ce qui est trop près de l'œil).
  // On regarde aussi le terrain juste devant l'œil, pas seulement dessous.
  function auDessus(n) {
    if (libre) return {};   // tête levée : la place de la caméra est déjà réglée (voir « Lever la tête »)
    var c = n.center, pente = Math.min(n.pitch, SMGestes.penteMax(n.zoom)), z = n.zoom;
    if (gl && gl.terrain && z > 9) {
      var base = altitude(c); if (base == null) base = n.elevation || 0;
      var gene = function (o) {
        var marge = Math.max(1.7, 0.035 * o.dist);
        return [0, 0.08, 0.2].some(function (f) {
          var s = altitude([o.ll.lng + (c.lng - o.ll.lng) * f, o.ll.lat + (c.lat - o.ll.lat) * f]);
          return s != null && base + o.haut * (1 - f) < s + marge * (1 - f);
        });
      };
      for (var i = 0; i < 45 && pente > 0 && gene(camera(c, z, pente, n.bearing)); i++) pente = Math.max(0, pente - 2);
    }
    return pente === n.pitch ? {} : { pitch: pente };
  }
  function majCam() {
    var v = camera(gl.getCenter(), gl.getZoom(), gl.getPitch(), gl.getBearing()), b = gl.getBearing() * Math.PI / 180, p = gl.getPitch() * Math.PI / 180;
    var c = ML.MercatorCoordinate.fromLngLat(v.ll), u = c.meterInMercatorCoordinateUnits();
    cam = { x: c.x, y: c.y, dx: Math.sin(b) * Math.sin(p), dy: -Math.cos(b) * Math.sin(p), h: v.haut * u * Math.cos(p), min: 0.02 * v.dist * u };
    if (libre) { c = ML.MercatorCoordinate.fromLngLat([libre.lng, libre.lat]); cam.x = c.x; cam.y = c.y; cam.h = (libre.h - (altitude([libre.lng, libre.lat]) || 0)) * u * Math.cos(p); cam.min = u; }
  }
  function versEcran(ll) {
    ll = L.latLng(ll); if (!cam) majCam();
    if (gl.getZoom() > 9) {   // derrière nous : hors de l'écran (sinon le point réapparaîtrait à l'envers)
      var m = ML.MercatorCoordinate.fromLngLat([ll.lng, ll.lat]);
      if ((m.x - cam.x) * cam.dx + (m.y - cam.y) * cam.dy + cam.h < cam.min) return L.point(-9999, -9999);
    } else if (gl.transform.isLocationOccluded && gl.transform.isLocationOccluded(new ML.LngLat(ll.lng, ll.lat))) return L.point(-9999, -9999);
    var q = gl.project([ll.lng, ll.lat]);
    return L.point(Math.max(-9999, Math.min(9999, q.x)), Math.max(-9999, Math.min(9999, q.y)));
  }
  // Même chose pour les limites de la carte affichée, qui n'ont pas besoin d'être au mètre près : ce relevé arrête net la carte
  // graphique. Un appareil lent le faisait à chaque image, ce qui le ralentissait encore.
  var rapide = false;
  function vite(f) { return function () { var a = rapide; rapide = true; try { return f.apply(this, arguments); } finally { rapide = a; } }; }
  function versLieu(p) {
    // pendant un mouvement, on se passe du relevé exact sur le terrain (coûteux) : personne ne pose de point à ce moment-là
    var q = gl.isMoving() || rapide ? gl.transform.screenPointToLocation(new ML.Point(p.x, p.y)) : gl.unproject([p.x, p.y]);
    if (!isFinite(q.lat) || !isFinite(q.lng)) q = gl.getCenter();   // un point du ciel n'est nulle part sur la carte
    return L.latLng(q.lat, q.lng);
  }
  function posPane() { return L.DomUtil.getPosition(map.getPane('mapPane')) || L.point(0, 0); }
  function suivre() {   // points, bulles et étiquettes restent accrochés au terrain, image par image
    if (!actif()) return;
    majCam();
    map.eachLayer(function (l) { if ((l instanceof L.Marker && l._icon) || (l instanceof L.DivOverlay && l._container)) l.update ? (l instanceof L.Marker ? l.update() : l._updatePosition()) : 0; });
  }

  // ---------- Gestes : une intention à la fois (règles dans js/gestes.js) ----------
  var doigts = null, souris = null, depart = null, molette = new SMGestes.Molette(), apresDeux = null;
  function xy(t) { return [t.clientX, t.clientY]; }
  function touches(e) {
    var t = e.touches;
    if (e.type === 'touchstart') { if (t.length === 2) { doigts = new SMGestes.Doigts(xy(t[0]), xy(t[1])); apresDeux = null; } }
    else if (e.type === 'touchmove') { if (t.length === 2 && doigts) doigts.bouge(xy(t[0]), xy(t[1])); }
    else { if (t.length === 1 && doigts) apresDeux = xy(t[0]); else if (!t.length) apresDeux = null; if (t.length < 2) doigts = null; }
  }
  function calibrer() {
    var z = gl.touchZoomRotate._touchZoom, r = gl.touchZoomRotate._touchRotate, p = gl.touchPitch, pan = gl.dragPan._touchPan;
    z._move = function (pts, autour) {
      var avant = this._distance; this._distance = pts[0].dist(pts[1]);
      if (!doigts || !doigts.zoom) return;
      this._active = true; return { zoomDelta: Math.log(this._distance / avant) / Math.LN2, pinchAround: autour };
    };
    r._move = function (pts, autour) {
      var avant = this._vector; this._vector = pts[0].sub(pts[1]);
      if (!doigts || !doigts.cap) return;
      this._active = true; return { bearingDelta: this._vector.angleWith(avant) * 180 / Math.PI, pinchAround: autour };
    };
    p._start = function (pts) { this._lastPoints = pts; };
    p._move = function (pts) {
      var dy = (pts[0].y - this._lastPoints[0].y + pts[1].y - this._lastPoints[1].y) / 2; this._lastPoints = pts;
      if (!doigts || !doigts.pente) return;
      this._active = true; return { pitchDelta: -0.3 * dy };
    };
    // Tant que deux doigts n'ont pas montré leur intention, rien ne glisse ; et le doigt qui se lève en dernier ne déplace pas la carte.
    pan._clickTolerance = 7;
    var glisser = pan.touchmove.bind(pan);
    pan.touchmove = function (e, pts, m) {
      var x = glisser(e, pts, m);
      if (m.length === 1 && apresDeux && Math.hypot(m[0].clientX - apresDeux[0], m[0].clientY - apresDeux[1]) > 28) apresDeux = null;
      if ((m.length > 1 && !(doigts && doigts.mode)) || apresDeux) { pan._active = false; return; }
      return x;
    };
    // Souris, bouton droit : à droite / à gauche on tourne, en haut / en bas on incline.
    function axe(h, nom, f) {
      h._moveFunction = function (a, b) {
        if (!depart) { depart = a; souris = new SMGestes.Souris(); }
        souris.bouge(b.x - depart.x, b.y - depart.y);
        return souris[nom] ? f(a, b) : {};
      };
    }
    axe(gl.dragRotate._mouseRotate, 'cap', function (a, b) { return { bearingDelta: (b.x - a.x) * 0.35 }; });
    axe(gl.dragRotate._mousePitch, 'pente', function (a, b) { return { pitchDelta: (b.y - a.y) * -0.3 }; });
  }

  // ---------- Lever la tête ----------
  // Une seule caméra, du sol jusqu'au zénith. Tant qu'on regarde vers le bas, la vue tourne autour d'un point du sol. Quand elle ne peut plus
  // s'incliner davantage, l'œil reste où il est et c'est le regard qui monte, dans le même geste. Rien d'autre ne change : le doigt attrape
  // toujours ce qu'il touche (le sol se déplace, le ciel tourne), deux doigts tournent, inclinent et zooment.
  // libre : { lng, lat, h : l'œil (mètres) ; cap, p : le regard (0 : le sol, 90 : l'horizon, 180 : le zénith) ;
  //           c0, z0, cap0, p0 : la vue de la carte correspondante, celle qu'on retrouve en baissant les yeux ; zoom, champ, loupe }
  var libre = null, tete = false, HAUT = 178, DEG = Math.PI / 180, ZCIEL = 10.5;
  function portee(lat, z) { return gl.transform.cameraToCenterDistance * 40075016.686 * Math.cos(lat * DEG) / (512 * Math.pow(2, z)); }
  function poserLibre() {
    var v = libre, champ = champLibre(v); if (Math.abs(champ - gl.getVerticalFieldOfView()) > 0.02) gl.setVerticalFieldOfView(champ);
    var lat = v.lat, d, i; for (i = 0; i < 2; i++) { d = portee(lat, v.zoom); lat = v.lat + Math.cos(v.cap * DEG) * Math.sin(v.p * DEG) * d / 111320; }
    gl.jumpTo({ center: [v.lng + Math.sin(v.cap * DEG) * Math.sin(v.p * DEG) * d / (111320 * Math.cos(v.lat * DEG)), lat], elevation: v.h - Math.cos(v.p * DEG) * d, bearing: v.cap, pitch: v.p, zoom: v.zoom });
  }
  function champLibre(v) {   // vers le ciel, on voit peu à peu plus large ; la loupe (pincer, molette) ne sert que là
    var u = Math.max(0, Math.min(1, (v.p - v.p0) / 35)); u *= u * (3 - 2 * u); var large = Math.max(v.champ, innerHeight > innerWidth ? 62 : 50);
    return Math.max(1.5, (v.champ + (large - v.champ) * u) * Math.pow(v.loupe, u));
  }
  function signaler(oui) { if (tete === oui) return; tete = oui; map.fire('smtete', { on: oui }); }
  function lever() {
    if (libre) return true; if (!actif() || gl.getZoom() < ZCIEL) return false; gl.stop();
    var c = gl.getCenter(), z = gl.getZoom(), p = gl.getPitch(), v = camera(c, z, p, gl.getBearing());
    libre = { lng: v.ll.lng, lat: v.ll.lat, h: (altitude(c) || 0) + v.haut, cap: gl.getBearing(), p: p, p0: p, c0: [c.lng, c.lat], z0: z, cap0: gl.getBearing(), zoom: z, champ: gl.getVerticalFieldOfView(), loupe: 1 };
    gl.setCenterClampedToGround(false); signaler(true); return true;
  }
  // Le point du sol vu dans une direction, en suivant le regard pas à pas ; loin : rien que le ciel ou l'horizon
  function auSol(v, cap, p) {
    var mx = 111320 * Math.cos(v.lat * DEG), b = cap * DEG, sp = Math.sin(p * DEG), cp = Math.cos(p * DEG), haut = Math.max(2, v.h - (altitude([v.lng, v.lat]) || 0)), t = haut * 0.5, av = 0, fin = haut * 30 + 200, i, k;
    function dessus(t) { return v.h - t * cp - (altitude([v.lng + Math.sin(b) * t * sp / mx, v.lat + Math.cos(b) * t * sp / 111320]) || 0); }
    for (i = 0; i < 40 && t < fin && dessus(t) > 0; i++) { av = t; t *= 1.15; }
    var loin = t >= fin; for (k = 0; k < 7; k++) { var m = (av + t) / 2; if (dessus(m) > 0) av = m; else t = m; }
    return { center: [v.lng + Math.sin(b) * t * sp / mx, v.lat + Math.cos(b) * t * sp / 111320], bearing: cap, pitch: p, zoom: Math.max(1, Math.min(21.5, v.zoom + Math.log(portee(v.lat, v.zoom) / t) / Math.LN2)), loin: loin, t: t };
  }
  // Les yeux sont revenus vers le sol : la vue tourne de nouveau autour de son milieu, sans que l'image bouge
  function rendre(force) {
    if (!libre) return true; var v = libre; if (!force && v.p > v.p0 + 0.5) return false;
    var p = Math.min(v.p, v.p0), s = v.bouge || Math.abs(((v.cap - v.cap0 + 540) % 360) - 180) >= 1 ? auSol(v, v.cap, v.p0) : null;
    if (!s || s.loin || Math.abs(s.zoom - v.z0) > 1.5) s = { center: v.c0, zoom: v.z0 };   // on ne se retrouve jamais ailleurs
    libre = null; signaler(false); gl.setVerticalFieldOfView(v.champ); gl.setCenterClampedToGround(true); gl.jumpTo({ center: s.center, zoom: s.zoom, bearing: v.cap, pitch: p }); return true;
  }
  function tourner0(v, dc) {   // la vue de la carte correspondante tourne avec le regard, autour de l'œil
    var k = Math.cos(v.lat * DEG), x = (v.c0[0] - v.lng) * k, y = v.c0[1] - v.lat, s = Math.sin(dc * DEG), c = Math.cos(dc * DEG); v.c0 = [v.lng + (x * c + y * s) / k, v.lat + y * c - x * s];
  }
  function tournerTete(dc, dp) { if (dc && libre.c0) tourner0(libre, dc); libre.cap = (libre.cap + dc + 360) % 360; libre.p = Math.max(10, Math.min(HAUT, libre.p + dp)); poserLibre(); }
  function loupe(f) { libre.loupe = Math.max(0.03, Math.min(1.35, libre.loupe * f)); poserLibre(); }
  // L'œil se déplace (mètres vers l'est, vers le nord). Près du sol, il suit le terrain ; de haut, il garde son altitude. Jamais dans la montagne.
  function deplacer(dx, dy) {
    var v = libre, lng = v.lng + dx / (111320 * Math.cos(v.lat * DEG)), lat = Math.max(-80, Math.min(80, v.lat + dy / 111320)), a = altitude([v.lng, v.lat]), b = altitude([lng, lat]);
    if (a != null && b != null) { var g = v.h - a, w = Math.max(0, Math.min(1, 1 - (g - 60) / 300)); v.h = Math.max(v.h + (b - a) * w, b + Math.min(g, Math.max(1.7, 0.02 * portee(v.lat, v.z0)))); }
    v.c0 = [v.c0[0] + lng - v.lng, v.c0[1] + lat - v.lat]; v.lng = lng; v.lat = lat; v.bouge = true;
  }
  // Ce que voit un point de l'écran : cap et inclinaison du regard (90 : l'horizon)
  function rayon(x, y) {
    var b = map.getContainer().getBoundingClientRect(), f = b.height / 2 / Math.tan(gl.getVerticalFieldOfView() * DEG / 2), X = (x - b.left - b.width / 2) / f, Y = (b.top + b.height / 2 - y) / f, c = (libre ? libre.cap : gl.getBearing()) * DEG, p = (libre ? libre.p : gl.getPitch()) * DEG;
    var h = Math.sin(p) + Y * Math.cos(p), e = Math.sin(c) * h + X * Math.cos(c), n = Math.cos(c) * h - X * Math.sin(c), z = -Math.cos(p) + Y * Math.sin(p);
    return { cap: Math.atan2(e, n), a: Math.atan2(Math.hypot(e, n), -z) };   // radians
  }
  function dansLeCiel(x, y) { return gl.getZoom() >= ZCIEL && rayon(x, y).a > 89.5 * DEG; }
  var RAS = 86 * DEG;   // plus près de l'horizon, un point de l'écran vaudrait des kilomètres
  function attraper(x, y) {   // le point du sol sous le doigt, ou null si c'est le ciel
    var v = libre, r = rayon(x, y); if (r.a > 88.5 * DEG) return null; var s = auSol(v, r.cap / DEG, r.a / DEG), e = s.loin ? altitude([v.lng, v.lat]) || 0 : altitude(s.center) || 0, h = v.h - e; if (h < 0.5) { h = 0.5; e = v.h - h; }
    var d = h * Math.tan(Math.min(RAS, r.a)); return { x: v.lng + Math.sin(r.cap) * d / (111320 * Math.cos(v.lat * DEG)), y: v.lat + Math.cos(r.cap) * d / 111320, e: e };
  }
  function glisserSol(g, x, y) {   // le point attrapé reste sous le doigt
    var v = libre, r = rayon(x, y), h = Math.max(0.5, v.h - g.e), d = h * Math.tan(Math.min(RAS, r.a)), k = 111320 * Math.cos(v.lat * DEG);
    deplacer((g.x - v.lng) * k - Math.sin(r.cap) * d, (g.y - v.lat) * 111320 - Math.cos(r.cap) * d); poserLibre();
  }
  function approcher(f, g) {   // zoomer sur un point du sol : l'œil s'en approche
    var v = libre, dz = Math.max(ZCIEL, Math.min(21.5, v.z0 + Math.log(f) / Math.LN2)) - v.z0; f = Math.pow(2, dz); if (!g || Math.abs(dz) < 1e-4) return;
    function vers(a, b) { return b + (a - b) / f; }
    var x = vers(v.lng, g.x), y = vers(v.lat, g.y), a = altitude([x, y]); v.h = Math.max(vers(v.h, g.e), (a == null ? g.e : a) + 1.7);
    v.c0 = [x + (v.c0[0] - v.lng) / f, y + (v.c0[1] - v.lat) / f]; v.lng = x; v.lat = y; v.z0 += dz; v.zoom = Math.max(1, Math.min(21.5, v.zoom + dz)); v.bouge = true; poserLibre();
  }
  function zoomer(dz) {   // boutons + et − : on s'approche du sol s'il est dans l'image, sinon c'est la loupe
    var b = map.getContainer().getBoundingClientRect(), g = attraper(b.left + b.width / 2, b.top + b.height * 0.72), v = libre, fait = 0, t0 = performance.now();
    cancelAnimationFrame(glide); (function pas(t) { if (libre !== v) return; var u = Math.min(1, Math.max(0, (t - t0) / 350)), k = u * (2 - u), d = Math.pow(2, dz * (k - fait)); fait = k; if (g) approcher(d, g); else loupe(1 / d); if (u < 1) glide = requestAnimationFrame(pas); else deGLbientot(); })(t0);
  }
  // Tourne en douceur vers une direction (haut : degrés au-dessus de l'horizon) ; champ : largeur de vue facultative, pour s'approcher de la lune
  var glide = 0;
  function viser(cap, haut, champ, fin) {
    cancelAnimationFrame(glide); if (!lever()) return false;
    var v = libre, c0 = v.cap, p0 = v.p, l0 = v.loupe, l1 = champ ? champ / (innerHeight > innerWidth ? 62 : 50) : 1, dc = ((cap - c0 + 540) % 360) - 180, dp = haut + 90 - p0, D = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 500 + 4 * Math.min(180, Math.abs(dc) + Math.abs(dp)), t0 = performance.now();
    (function pas(t) {
      if (libre !== v) return; var f = Math.min(1, Math.max(0, (t - t0) / D)), k = f * f * (3 - 2 * f); v.loupe = l0 * Math.pow(l1 / l0, k); tournerTete(c0 + dc * k - v.cap, p0 + dp * k - v.p);
      if (f < 1) glide = requestAnimationFrame(pas); else if (fin) fin(); else rendre();
    })(t0); return true;
  }
  // Le téléphone tenu devant soi : r = { cap, haut }. La vue le suit sans trembler.
  function regarder(r) {
    if (!lever()) return false; var dc = ((r.cap - libre.cap + 540) % 360) - 180, dp = r.haut + 90 - libre.p, e = Math.abs(dc) + Math.abs(dp), k = e > 25 ? 0.5 : 0.18;
    if (e > 0.15) tournerTete(dc * k, dp * k); return true;
  }

  // Les gestes, tête levée, sont ceux de la carte.
  var prise = null, pousse = 0, attente = 0, penteAv = 0, gesteY = null, elan = 0, dessins = 0, dessinAv = 0;
  function milieu(p) { return p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0]; }
  function prendre(pts, d, suite) {   // suite : un des deux doigts vient de se lever ; celui qui reste ne doit rien déplacer sans le vouloir
    cancelAnimationFrame(elan); cancelAnimationFrame(glide); var m = milieu(pts);
    prise = { n: pts.length, p: pts, m: m, d: pts.length > 1 ? d || new SMGestes.Doigts(pts[0], pts[1]) : null, sol: libre ? attraper(m[0], m[1]) : null, libre: !!libre, seuil: suite ? 20 : 5, m0: m, vx: 0, vy: 0, t: 0 };
  }
  function mener(q, dx, dy) {   // un doigt : le sol suit le doigt, ou le ciel tourne avec lui
    if (q.sol) { glisserSol(q.sol, q.m[0], q.m[1]); return; }
    var k = gl.getVerticalFieldOfView() / map.getContainer().clientHeight; tournerTete(-dx * k / Math.max(0.4, Math.sin(libre.p * DEG)), dy * k);
  }
  function tirer(pts, t) {
    if (!prise || prise.n !== pts.length) { prendre(pts); return; }
    var q = prise, m = milieu(pts), dx = m[0] - q.m[0], dy = m[1] - q.m[1], av = q.p;
    if (q.n === 1) { if (!libre) return;
      if (q.seuil) { if (Math.hypot(m[0] - q.m0[0], m[1] - q.m0[1]) < q.seuil) return; q.seuil = 0; q.m = m; q.sol = attraper(m[0], m[1]); q.t = t; return; }
      q.m = m; q.p = pts; var dt = Math.max(4, t - q.t); q.t = t; q.vx = q.vx * 0.6 + dx / dt * 0.4; q.vy = q.vy * 0.6 + dy / dt * 0.4; mener(q, dx, dy); return;
    }
    q.m = m; q.p = pts; q.d.bouge(pts[0], pts[1]); var g = SMGestes.entre(av, pts);
    if (q.d.zoom) { if (!libre) gl.jumpTo({ zoom: gl.getZoom() + Math.log(g.zoom) / Math.LN2 }); else { if (!q.vise) { q.vise = true; q.sol = attraper(m[0], m[1]); } if (q.sol) approcher(g.zoom, q.sol); else loupe(1 / g.zoom); } }
    if (q.d.cap || q.d.pente) { incliner(q.d.cap ? -g.deg : 0, q.d.pente ? -dy * 0.3 : 0); q.vise = false; }
  }
  function incliner(dc, dp) {   // deux doigts ou clic droit : dès que les yeux sont revenus sur la carte, elle tourne de nouveau autour de son milieu
    if (libre) { tournerTete(dc, dp); if (dp < 0 && libre.p <= libre.p0) rendre(); return; }
    if (dp > 0 && pousser(dp)) { tournerTete(dc, dp); return; }
    gl.jumpTo({ bearing: gl.getBearing() + dc, pitch: Math.max(0, gl.getPitch() + dp) });
  }
  function lacherPrise(t) {
    var q = prise; prise = null; pousse = 0; if (!libre) return; var fin = function () { rendre(); deGLbientot(); };
    if (!q || q.n !== 1 || q.seuil || t - q.t > 60 || matchMedia('(prefers-reduced-motion:reduce)').matches) { fin(); return; }
    var a = performance.now(); (function glisser(n) { if (!libre || prise) return; var dt = Math.min(50, Math.max(0, n - a)); a = n; q.vx *= Math.exp(-dt / 220); q.vy *= Math.exp(-dt / 220); if (Math.hypot(q.vx, q.vy) < 0.03) { fin(); return; } q.m = [q.m[0] + q.vx * dt, q.m[1] + q.vy * dt]; mener(q, q.vx * dt, q.vy * dt); elan = requestAnimationFrame(glisser); })(a);
  }
  function ailleurs(e) { return e.target.closest && e.target.closest('.leaflet-popup,.leaflet-marker-draggable,button,a'); }
  function garder(e) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }
  function doigtsTete(e) {
    var t = Array.prototype.map.call(e.touches, xy);
    if (!libre && !prise) {
      if (e.type === 'touchstart' && t.length === 1 && !ailleurs(e) && dansLeCiel(t[0][0], t[0][1]) && lever()) { prendre(t); garder(e); return; }   // on attrape le ciel : c'est lui qui bouge
      leveYeux(t.length === 2 ? milieu(t).concat(Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1])) : null, function () { prendre(t, doigts); }); return;
    }
    if (e.type === 'touchstart') { if (!prise && ailleurs(e)) return; prendre(t); if (t.length === 1 && prise.sol) { e.stopPropagation(); return; } }   // une simple touche sur le sol y pose un point, comme sur la carte
    else if (e.type === 'touchmove') { if (!prise) return; tirer(t, e.timeStamp); }
    else { if (!prise) return; if (t.length) prendre(t, null, true); else { var touche = prise.n === 1 && prise.sol && prise.seuil === 5; lacherPrise(e.timeStamp); if (touche) return; } }
    garder(e);
  }
  function droit(e) { return { souris: new SMGestes.Souris(), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; }
  function sourisTete(e) {
    var droite = e.buttons === 2 || e.buttons === 1 && e.ctrlKey;
    if (!libre && !prise) {
      if (e.type === 'mousedown' && e.button === 0 && !droite && !ailleurs(e) && dansLeCiel(e.clientX, e.clientY) && lever()) { prendre([[e.clientX, e.clientY]]); e.stopPropagation(); return; }
      if (e.type === 'mousemove') leveYeux(droite ? [e.clientX, e.clientY, 0] : null, function () { prise = droit(e); if (souris) prise.souris = souris; }); return;
    }
    if (e.type === 'mousedown') { if (ailleurs(e)) return; e.stopPropagation(); if (droite) prise = droit(e); else if (e.button === 0) prendre([[e.clientX, e.clientY]]); return; }
    if (!prise) return; if (e.type === 'mouseup') { lacherPrise(e.timeStamp); return; }
    if (!prise.souris) { tirer([[e.clientX, e.clientY]], e.timeStamp); return; }
    var q = prise, dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; q.souris.bouge(e.clientX - q.x0, e.clientY - q.y0); incliner(q.souris.cap ? dx * 0.35 : 0, q.souris.pente ? -dy * 0.3 : 0);
  }
  // La carte est-elle au bout de sa course (ou retenue par la montagne) ? Si elle s'incline moins que le geste ne le demande, le regard prend la suite.
  // On compare à chaque image dessinée, car sur un appareil lent plusieurs mouvements du doigt arrivent entre deux images.
  function pousser(d) {
    var p = gl.getPitch(); if (d < 0 || p < 35) { pousse = attente = 0; penteAv = p; dessinAv = dessins; return false; }
    if (dessins !== dessinAv) { dessinAv = dessins; pousse = Math.max(0, pousse + attente - Math.max(0, p - penteAv)); attente = 0; penteAv = p; }
    attente += d; if (attente > 1) gl.triggerRepaint();   // retenue, la carte ne se redessine plus d'elle-même
    if (pousse < 3) return false; pousse = attente = 0; return lever();
  }
  function leveYeux(m, suite) {
    var g = gesteY; gesteY = m; if (!m || !g) { pousse = attente = 0; penteAv = gl.getPitch(); dessinAv = dessins; }
    if (m && g && (doigts ? doigts.pente : souris && souris.pente) && pousser((g[1] - m[1]) * 0.3)) { gesteY = null; suite(); }
  }
  function pasDeClic(e) { if (libre && !ailleurs(e) && !attraper(e.clientX, e.clientY)) { e.stopPropagation(); e.preventDefault(); } }   // on ne pose pas de point dans le ciel
  function roulette(e) {
    if (e.target.closest('.leaflet-popup')) return;
    var u = e.deltaMode === 1 ? 40 : 1;
    if (libre) { e.preventDefault(); e.stopPropagation(); var d = Math.max(-80, Math.min(80, e.deltaY * u)), g = attraper(e.clientX, e.clientY); cancelAnimationFrame(glide); if (g) approcher(Math.pow(2, -d / 300), g); else loupe(Math.exp(d * 0.002)); deGLbientot(); return; }
    if (!molette.garde(e.deltaX * u, e.deltaY * u, e.timeStamp, e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); }
  }
  // Clavier : flèches = avancer (dans le sens du regard), Maj + flèches = tourner / incliner, + et − = zoomer. Démarre et s'arrête en douceur.
  var bas = {}, vit = { x: 0, y: 0, cap: 0, pente: 0, z: 0 }, boucle = 0, tPrec = 0;
  var TOUCHES = { ArrowUp: 'h', ArrowDown: 'b', ArrowLeft: 'g', ArrowRight: 'd', '+': 'p', '=': 'p', '-': 'm' };
  function touche(e) {
    var k = TOUCHES[e.key]; if (!k) return;
    if (e.type === 'keyup') { delete bas[k]; return; }
    var a = document.activeElement;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || document.body.classList.contains('doc-open') || (a && a.closest('input,select,textarea,[contenteditable],[role=menu],[role=listbox],.dropdown'))) return;
    e.preventDefault(); bas[k] = e.shiftKey ? 2 : 1;
    if (!boucle) { gl.stop(); pousse = attente = 0; penteAv = gl.getPitch(); dessinAv = dessins; tPrec = performance.now(); boucle = requestAnimationFrame(avancer); }
  }
  function lacher() { bas = {}; }
  function avancer(t) {
    boucle = 0; if (!actif()) { bas = {}; return; }
    var dt = Math.min(0.05, (t - tPrec) / 1000), f = 1 - Math.exp(-dt * 10), v = function (k, n) { return bas[k] === n ? 1 : 0; }; tPrec = t;
    var but = { x: v('d', 1) - v('g', 1), y: v('h', 1) - v('b', 1), cap: 55 * (v('d', 2) - v('g', 2)), pente: 35 * (v('h', 2) - v('b', 2)), z: 1.3 * ((bas.p ? 1 : 0) - (bas.m ? 1 : 0)) };
    var vif = false; Object.keys(vit).forEach(function (k) { vit[k] += (but[k] - vit[k]) * f; if (Math.abs(vit[k]) > 0.02 || but[k]) vif = true; else vit[k] = 0; });
    if (!vif) { rendre(); deGLbientot(); return; }
    var c = gl.getCenter(), b = gl.getBearing() * Math.PI / 180, m = (gl.getZoom() > 18.5 ? 0.25 : 0.55) * camera(c, gl.getZoom(), 0, 0).dist * dt;   // un demi-écran par seconde ; au ras du sol, le pas d'un marcheur pressé
    if (vit.pente && !libre) pousser(vit.pente * dt);
    if (libre) {
      if (vit.x || vit.y) { b = libre.cap * DEG; m = (libre.z0 > 18.5 ? 0.25 : 0.55) * portee(libre.lat, libre.z0) * dt; deplacer((vit.x * Math.cos(b) + vit.y * Math.sin(b)) * m, (vit.y * Math.cos(b) - vit.x * Math.sin(b)) * m); poserLibre(); }
      if (vit.z) { var cr = map.getContainer().getBoundingClientRect(), gs = attraper(cr.left + cr.width / 2, cr.top + cr.height * 0.72); if (gs) approcher(Math.pow(2, vit.z * dt), gs); else loupe(Math.pow(2, -vit.z * dt)); }
      if (vit.cap || vit.pente) incliner(vit.cap * dt, vit.pente * dt); boucle = requestAnimationFrame(avancer); return;
    }
    gl.jumpTo({ center: [c.lng + (vit.x * Math.cos(b) + vit.y * Math.sin(b)) * m / (111320 * Math.cos(c.lat * Math.PI / 180)), c.lat + (vit.y * Math.cos(b) - vit.x * Math.sin(b)) * m / 111320],
      bearing: gl.getBearing() + vit.cap * dt, pitch: Math.max(0, Math.min(85, gl.getPitch() + vit.pente * dt)), zoom: gl.getZoom() + vit.z * dt });
    boucle = requestAnimationFrame(avancer);
  }

  // ---------- Même vue des deux côtés ----------
  var direct = false, interne = false, propre = {}, parent0 = null, glisse = { x: 0, y: 0, moved: false };
  var tDeGL = 0;
  function deGLbientot() { clearTimeout(tDeGL); tDeGL = setTimeout(function () { if (!actif() || boucle || gl.isMoving()) return; if (performance.now() - volT < 400) deGLbientot(); else deGL(); }, 60); }   // une fois le mouvement vraiment fini
  function deGL() {   // le relief a bougé → la carte 2D suit
    clearTimeout(tDeGL); if (!actif()) return; 
    if (gl._elevationFreeze && !gl.isMoving()) { gl._elevationFreeze = false; gl.triggerRepaint(); }   // MapLibre oublie parfois de reprendre l'altitude du sol
    var c = libre ? { lng: libre.c0[0], lat: libre.c0[1] } : gl.getCenter(), z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), (libre ? libre.z0 : gl.getZoom()) + 1));
    interne = rapide = true; try { L.Map.prototype.setView.call(map, [c.lat, c.lng], z, { reset: true }); } finally { interne = rapide = false; }
    document.body.classList.remove('relief-bouge'); suivre();
  }
  function versGL() {   // l'application a déplacé la carte (recherche, zoom +/-, ma position…) → le relief suit
    if (interne || !actif()) return;
    if (retaille() && libre) return;   // la page a seulement changé de taille (plein écran, téléphone tourné, barre d'adresse) : on regarde toujours au même endroit
    if (libre) { var dz = map.getZoom() - 1 - libre.z0; if (Math.abs(dz) > 0.02 && map.distance([libre.c0[1], libre.c0[0]], map.getCenter()) < 0.05 * portee(libre.lat, libre.z0)) { zoomer(dz); return; } rendre(true); }
    var c = map.getCenter(), a = gl.getCenter(), v = { center: [c.lng, c.lat], zoom: map.getZoom() - 1 };
    if (map.distance([a.lat, a.lng], c) > 3 * camera(a, Math.min(gl.getZoom(), v.zoom), 0, 0).dist) gl.jumpTo(v);   // loin : d'un bond
    else { v.duration = 600; gl.easeTo(v); }
  }
  function compter() { dessins++; }
  function capChange() { map.fire('smcap', { cap: gl.getBearing() }); }
  var HANDLERS = ['touchZoom', 'scrollWheelZoom', 'boxZoom', 'keyboard'];
  function appui(e) { depart = null; if (e.pointerType === 'mouse' && !e.target.closest('input,textarea,[contenteditable]')) map.getContainer().focus({ preventScroll: true }); glisse.x = e.clientX; glisse.y = e.clientY; glisse.moved = false; if (actif()) gl.doubleClickZoom[SM.RT.tool && SM.RT.tool !== 'pan' ? 'disable' : 'enable'](); }
  function bouge(e) { if (e.buttons || e.pointerType === 'touch') if (Math.hypot(e.clientX - glisse.x, e.clientY - glisse.y) > (e.pointerType === 'touch' ? 10 : 5)) glisse.moved = true; }
  // Clic droit : le menu ne s'ouvre qu'au relâchement, et seulement si la souris n'a pas bougé (Mac et Linux l'ouvrent dès l'appui).
  function menuApresRotation(e) {
    if (glisse.moved) { e.preventDefault(); e.stopPropagation(); return; }
    if (!e.isTrusted || !(e.buttons & 2)) return;
    e.preventDefault(); e.stopPropagation();
    window.addEventListener('mouseup', function (u) {
      if (glisse.moved) return;
      var but = document.elementFromPoint(u.clientX, u.clientY) || e.target;
      but.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: u.clientX, clientY: u.clientY, button: 2 }));
    }, { once: true });
  }
  function pasLesPoints(e) { if (e.target.closest('.leaflet-marker-draggable')) e.stopPropagation(); }   // déplacer un point ne déplace pas la carte

  (function (c) { c.addEventListener('pointerdown', appui, true); c.addEventListener('pointermove', bouge, true); c.addEventListener('contextmenu', menuApresRotation, true); })(map.getContainer());   // à plat comme en relief

  function brancher() {
    var pane = map.getPane('mapPane'), cont = map.getContainer(), c = map.getCenter();
    gl.jumpTo({ center: [c.lng, c.lat], zoom: map.getZoom() - 1, bearing: -(map._smRot || 0), pitch: 0 });
    etat = 'oui'; map.fire('smrelief', { on: true, cap: gl.getBearing() });
    parent0 = pane.parentNode; gl.getCanvasContainer().appendChild(pane);
    HANDLERS.forEach(function (h) { propre[h] = map[h] && map[h].enabled(); if (propre[h]) map[h].disable(); });
    var d = map.dragging; propre.drag = d.enabled(); d.disable();
    d.enable = function () { gl.dragPan.enable(); gl.touchZoomRotate.enable(); return d; };
    d.disable = function () { gl.dragPan.disable(); return d; };
    d.enabled = function () { return true; };
    d.moved = function () { return glisse.moved; };
    map.latLngToLayerPoint = function (ll) { return versEcran(ll).subtract(posPane()); };
    map.layerPointToLatLng = function (p) { return versLieu(L.point(p).add(posPane())); };
    map.setView = function (ll, z, o) { return L.Map.prototype.setView.call(map, ll, z == null ? map.getZoom() : z, { reset: true }); };
    map.flyTo = map.setView; map.getBounds = vite(L.Map.prototype.getBounds); map.getCenter = vite(L.Map.prototype.getCenter);
    retaille(); tTaille = 0; map.on('moveend', versGL); map.on('resize', tailler);
    
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (t) { cont.addEventListener(t, touches, { capture: true, passive: true }); cont.addEventListener(t, doigtsTete, { capture: true, passive: false }); }); ['mousedown', 'mousemove', 'mouseup'].forEach(function (t) { (t === 'mousedown' ? cont : window).addEventListener(t, sourisTete, true); }); cont.addEventListener('click', pasDeClic, true); cont.addEventListener('dblclick', pasDeClic, true);
    cont.addEventListener('wheel', roulette, { capture: true, passive: false }); document.addEventListener('keydown', touche); document.addEventListener('keyup', touche); window.addEventListener('blur', lacher);
    calibrer();
    ['mousedown', 'touchstart'].forEach(function (t) { map.getPane('markerPane').addEventListener(t, pasLesPoints); });
    gl.on('render', suivre); gl.on('render', compter); gl.on('render', mesurer); gl.on('moveend', nettete); gl.on('moveend', deGLbientot); gl.on('rotate', capChange);
    gl.on('movestart', function () { document.body.classList.add('relief-bouge'); });
    document.body.classList.add('relief');
    SM.applyLayers(); deGL();
    if (!direct) decollage();
  }
  // Passage en 3D : la caméra se penche et tourne autour du lieu, puis revient comme elle était. Le relief saute aux yeux,
  // même en plaine. Le moindre geste reprend la main.
  function decollage() {
    var cont = map.getContainer(), t0 = 0, fin = false, D = 2600, z0 = gl.getZoom(), b0 = gl.getBearing(), ev = ['pointerdown', 'wheel', 'keydown'];
    function stop() { fin = true; ev.forEach(function (n) { window.removeEventListener(n, stop, true); }); map.off('movestart', bougee); }
    function bougee() { if (!interne) stop(); }
    if (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches) { gl.easeTo({ pitch: PENTE, duration: 900 }); return; }
    ev.forEach(function (n) { window.addEventListener(n, stop, true); }); map.on('movestart', bougee);
    requestAnimationFrame(function pas(t) {
      if (fin || !actif() || !cont.isConnected) { stop(); return; }
      t0 = t0 || t; var x = Math.min(1, (t - t0) / D), s = function (u) { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
      gl.jumpTo({ pitch: PENTE * s(x / 0.55), bearing: b0 + 38 * Math.sin(Math.PI * s(x)), zoom: z0 + 0.35 * s(x / 0.7) });
      if (x < 1) requestAnimationFrame(pas); else stop();
    });
  }
  var taille = '', tTaille = 0;
  function retaille() { var q = map.getSize(), n = q.x + 'x' + q.y; if (n !== taille) { taille = n; tTaille = performance.now(); if (gl) gl.resize(); } return performance.now() - tTaille < 400; }
  function tailler() { retaille(); if (gl) { gl.resize(); if (libre) poserLibre(); } }
  function debrancher() {
    var pane = map.getPane('mapPane'), cont = map.getContainer(), d = map.dragging, c = gl.getCenter(), z = gl.getZoom() + 1, cap = gl.getBearing();
    map.off('moveend', versGL); map.off('resize', tailler); gl.off('render', suivre); gl.off('render', mesurer); clearTimeout(tNet); gl.off('moveend', deGLbientot);
    ['latLngToLayerPoint', 'layerPointToLatLng', 'setView', 'flyTo', 'getBounds', 'getCenter'].forEach(function (n) { delete map[n]; });
    ['enable', 'disable', 'enabled', 'moved'].forEach(function (n) { delete d[n]; });
    if (propre.drag) d.enable();
    HANDLERS.forEach(function (h) { if (propre[h]) map[h].enable(); });
    
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (t) { cont.removeEventListener(t, touches, true); cont.removeEventListener(t, doigtsTete, true); }); ['mousedown', 'mousemove', 'mouseup'].forEach(function (t) { (t === 'mousedown' ? cont : window).removeEventListener(t, sourisTete, true); }); cont.removeEventListener('click', pasDeClic, true); cont.removeEventListener('dblclick', pasDeClic, true);
    cont.removeEventListener('wheel', roulette, true); document.removeEventListener('keydown', touche); document.removeEventListener('keyup', touche); window.removeEventListener('blur', lacher); lacher();
    ['mousedown', 'touchstart'].forEach(function (t) { map.getPane('markerPane').removeEventListener(t, pasLesPoints); });
    parent0.appendChild(pane); document.body.classList.remove('relief', 'relief-bouge');
    etat = 'non'; cam = null; parcours = null;
    map.setView([c.lat, c.lng], Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), z)), { reset: true });
    SM.applyLayers(); map.fire('smrelief', { on: false, cap: cap });
    // le relief reste visible dessous, le temps que la carte 2D charge ses tuiles : pas d'écran vide
    var g = gl, b = boite; gl = null; boite = null; b.style.pointerEvents = 'none';
    setTimeout(function () { g.remove(); b.remove(); }, 1200);
  }

  // ---------- Ouvrir / fermer ----------
  function peindre() {
    if (!btn) return;
    var on = etat === 'oui' || etat === 'charge';
    btn.textContent = on ? '2D' : '3D'; btn.classList.toggle('charge', etat === 'charge');
    btn.title = on ? 'Revenir à la carte à plat' : 'Mettre la carte en relief'; btn.setAttribute('aria-label', btn.title);
  }
  function echec(m) {
    if (gl) { try { gl.remove(); } catch (e) { /* déjà arrêté */ } gl = null; } if (boite) { boite.remove(); boite = null; }
    etat = 'non'; peindre(); SM.toast(m, { kind: 'warn' });
  }
  function open(sansDecollage) {
    if (etat !== 'non') return;
    direct = sansDecollage === true; var niv = SMPuissance.niveau(); FIN = Math.min(window.devicePixelRatio || 1, mobile ? [1.25, 1.75, 2.5][niv] : [1, 2, 3][niv]);
    etat = 'charge'; peindre();
    setTimeout(function () { if (etat === 'charge') SM.toast('Mise en relief…', { kind: 'info' }); }, 500);
    charger().then(function () {
      if (etat !== 'charge') return;
      var c = map.getCenter();
      boite = document.createElement('div'); boite.className = 'relief-gl'; map.getContainer().insertBefore(boite, map.getContainer().firstChild);
      vus = {}; terrain = ''; densite = FIN; lent = 0; figee = false;
      gl = new ML.Map({
        container: boite, style: style(), center: [c.lng, c.lat], zoom: map.getZoom() - 1, attributionControl: false,
        minZoom: 1, maxZoom: 21.5, maxPitch: 180, pixelRatio: FIN,
        canvasContextAttributes: { antialias: niv === 2 || (niv === 1 && !mobile), powerPreference: 'high-performance' },
        fadeDuration: 0, keyboard: false, transformCameraUpdate: auDessus, refreshExpiredTiles: false, maxTileCacheSize: mobile ? [40, 60, 120][niv] : [80, 200, 500][niv], trackResize: false
      });
      window.SM3D.gl = gl;
      gl.on('error', function () { /* une tuile absente n'est pas une panne : le trou est comblé par le niveau au-dessus */ });
      gl.once('load', function () {
        if (etat !== 'charge') return;
        couchesTraces(); majFonds(); majTraces();
        var fait = false, go = function () { if (fait || etat !== 'charge') return; fait = true; brancher(); peindre(); };
        gl.once('idle', go); setTimeout(go, 3500);
      });
    }).catch(function (e) { echec('Relief indisponible sur cet appareil (' + ((e && e.message) || 'erreur') + ').'); });
  }
  function close(suite) {
    if (etat === 'charge') { etat = 'non'; if (gl) { gl.remove(); gl = null; } if (boite) { boite.remove(); boite = null; } peindre(); return; }
    if (etat !== 'oui') return;
    if (suite === true) { gl.stop(); rendre(true); debrancher(); peindre(); return; }   // tout de suite (export vidéo)
    if (libre) { viser(libre.cap, -25, 0, function () { rendre(true); close(); }); return; }
    gl.easeTo({ pitch: 0, duration: 900 });
    etat = 'ferme'; setTimeout(function () { if (etat === 'ferme') { etat = 'oui'; debrancher(); peindre(); } }, 930);
  }
  // ---------- Image transparente posée sur le terrain (js/lumiere.js) ----------
  function voile(id, im) {
    if (!gl || !gl.getLayer('reperes')) return;
    var k = 'v-' + id, s = gl.getSource(k);
    if (!im) { if (s) { gl.removeLayer(k); gl.removeSource(k); } return; }
    if (s) { s.updateImage(im); return; }
    gl.addSource(k, { type: 'image', url: im.url, coordinates: im.coordinates });
    gl.addLayer({ id: k, type: 'raster', source: k, paint: { 'raster-fade-duration': 0 } }, 't-surf');
  }
  // Couleur du ciel selon la hauteur du soleil (degrés) ; null : ciel de jour habituel
  // Ciel transparent : js/ciel.js dessine le vrai ciel derrière la carte. brume : 0 (air très clair) à 1 (brouillard)
  var clair = false;
  function transparent(oui, couleur, brume) {
    clair = oui; if (!gl) return; if (!oui) { ciel(null); return; }
    gl.setSky(Object.assign({}, style().sky, { 'sky-color': 'rgba(0,0,0,0)', 'horizon-color': 'rgba(0,0,0,0)', 'fog-color': couleur, 'fog-ground-blend': 0.95 - 0.9 * brume, 'horizon-fog-blend': 0.35, 'sky-horizon-blend': 0, 'atmosphere-blend': 0 }));
  }
  function ciel(h) {
    if (!gl || clair) return;
    var c = h == null || h > 12 ? ['#8fbfe8', '#e6f0f7', '#e6eef4'] : h > 0 ? ['#7fa6d4', '#ffd9a8', '#f3e2cf'] : h > -8 ? ['#2f3f73', '#d98a63', '#7d7690'] : ['#070c26', '#16204a', '#121a3c'];
    gl.setSky(Object.assign({}, style().sky, { 'sky-color': c[0], 'horizon-color': c[1], 'fog-color': c[2] }));
  }
  // ---------- Survol d'un parcours : la caméra glisse vers la vue demandée, sans à-coups ----------
  // haut : mètres au-dessus du sol. De près on regarde devant soi, de haut on plonge davantage.
  var volSol = null, volT = 0;
  // regard { cap, haut } (degrés, facultatif) : on tourne la tête sans changer la place de la caméra.
  var volB = null;
  function vol(ll, cap, haut, dt, regard) {
    if (!actif()) return; if (!regard) rendre(true); if (!regard || volB && volB.gl !== gl) volB = null;
    var B = volB || { gl: gl, c: gl.getCenter(), cap: gl.getBearing(), p: Math.min(80, gl.getPitch()), z: gl.getZoom() };
    var c = B.c, r = Math.PI / 180, t = performance.now(), k = 1 - Math.exp(-dt * 2.2), kc = 1 - Math.exp(-dt * 1.1);
    var but = { lng: c.lng + (ll[1] - c.lng) * k, lat: c.lat + (ll[0] - c.lat) * k }, pente = haut > 60 ? Math.max(48, 72 - 14 * Math.log(haut / 60) / Math.LN10) : 82 - 10 * Math.log(haut / 2) / Math.log(30);   // à hauteur d'homme : droit devant
    var p = B.p + (pente - B.p) * kc, sol = altitude([but.lng, but.lat]) || 0;
    if (volSol == null || dt > 5 || t - volT > 8000) volSol = sol; volT = t;
    volSol += (sol - volSol) * (1 - Math.exp(-dt * 0.8));   // la caméra ne tressaute pas à chaque arbre ou talus
    var h = Math.max(1.7, haut * 0.6, Math.min(haut * 1.6, haut + volSol - sol)), dist = h / Math.cos(p * r);
    var z = Math.min(21.5, Math.log(gl.transform.cameraToCenterDistance * 40075016.686 * Math.cos(but.lat * r) / (512 * dist)) / Math.LN2), kz = 1 - Math.exp(-dt * 2);
    var dc = cap == null ? 0 : ((cap - B.cap + 540) % 360) - 180, vue = { center: [but.lng, but.lat], bearing: B.cap + dc * kc, zoom: B.z + (z - B.z) * kz, pitch: p };
    if (regard) { volB = { gl: gl, c: but, cap: vue.bearing, p: p, z: vue.zoom }; 
      var o = camera({ lng: but.lng, lat: but.lat }, vue.zoom, p, vue.bearing), q = p + regard.haut; if (!libre) { gl.setCenterClampedToGround(false); libre = { champ: gl.getVerticalFieldOfView(), loupe: 1 }; }
      libre.lng = o.ll.lng; libre.lat = o.ll.lat; libre.h = sol + o.haut; libre.zoom = libre.z0 = vue.zoom; libre.c0 = vue.center; libre.cap0 = vue.bearing; libre.p0 = Math.min(82, p); libre.cap = (vue.bearing + regard.cap + 360) % 360; libre.p = Math.max(15, Math.min(HAUT, q)); signaler(q > (tete ? 74 : 80)); poserLibre(); return;
    }
    gl.jumpTo(vue);
  }

  // ---------- Fluidité : la précision ne change jamais quand la carte est arrêtée ----------
  // Si l'appareil n'arrive pas à suivre (moins de 25 images par seconde), on dessine un peu moins de points PENDANT le mouvement
  // seulement ; dès que la carte s'arrête, l'image nette revient. Un appareil rapide n'est jamais concerné.
  var FIN = 1, densite = FIN, tMes = 0, lent = 0, tNet = 0, figee = false;
  function changer(d) { if (!gl || Math.abs(d - densite) < 0.05) return; densite = d; interne = true; try { gl.setPixelRatio(d); } finally { interne = false; } gl.redraw(); }
  function mesurer() {
    var t = performance.now(), e = t - tMes; tMes = t;
    if (figee || enChange || !(gl.isMoving() || t - volT < 300) || e > 400) { return; }
    lent += (e - lent) * 0.12;
    if (lent > 40 && densite > 0.8) { lent = 25; enChange = true; setTimeout(function () { enChange = false; if (gl && !figee && (gl.isMoving() || performance.now() - volT < 300)) changer(Math.max(0.75, densite * 0.75)); }, 0); }
  }
  var enChange = false;
  function nettete() { clearTimeout(tNet); tNet = setTimeout(function () { if (!actif()) return; if (gl.isMoving() || boucle || performance.now() - volT < 350) nettete(); else changer(FIN); }, 180); }
  function figer(oui) { figee = oui; if (oui && gl) changer(FIN); }   // vidéo : toujours la pleine netteté

  // ---------- Vidéo du survol : n'attendre que ce qui se voit ----------
  // Une tuile compte si une partie assez grande tombe dans l'image. Derrière nous, hors du cadre ou minuscule à l'horizon : on n'attend pas.
  function seVoit(id) {
    var c = id.canonical, n = Math.pow(2, c.z), w = gl.transform.width, h = gl.transform.height, vus = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, dehors = 0;
    for (var j = 0; j <= 6; j++) for (var i = 0; i <= 6; i++) {
      var q = versEcran(new ML.MercatorCoordinate((c.x + i / 6) / n + id.wrap, (c.y + j / 6) / n).toLngLat());
      if (q.x < 0 || q.y < 0 || q.x > w || q.y > h) { dehors++; continue; }
      vus++; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
    return vus > 0 && ((dehors > 0 && c.z >= gl.getZoom() - 1) || (x1 - x0) * (y1 - y0) > 0.006 * w * h);
  }
  function pret() {
    if (!gl) return true;
    majCam(); var g = gl.style.tileManagers;
    return !Object.keys(g).some(function (k) {
      if (!g[k].used && !g[k].usedForTerrain) return false;
      return g[k]._inViewTiles.getAllTiles().some(function (t) { return t.state !== 'loaded' && t.state !== 'errored' && seVoit(t.tileID); });
    });
  }
  // Prépare le paysage des prochaines secondes : on demande d'avance les tuiles que la caméra verra depuis chaque vue de la liste
  var gardes = new Map(), attente = [], actifs = 0;
  function scan(z, x, y) {
    var k = 's/' + z + '/' + x + '/' + y, e = gardes.get(k);
    if (!e) { e = SM.scan25Tuile(z, x, y); gardes.set(k, e); e.catch(function () { gardes.delete(k); }); if (gardes.size > 160) gardes.delete(gardes.keys().next().value); }
    return e;
  }
  function prevoir(vues) {
    if (!gl) return;
    var g = gl.style.tileManagers, suite = [];
    vues.forEach(function (v) {
      var tr = gl.transform.clone(); tr.setCenter(new ML.LngLat(v.lng, v.lat)); if (v.cap != null) tr.setBearing(v.cap);
      Object.keys(g).forEach(function (k) {
        var m = g[k], s = m._source; if (!m.used && !m.usedForTerrain || !s.tiles) return;
        gl.coveringTiles.call({ transform: tr }, { tileSize: m.usedForTerrain ? m.tileSize : s.tileSize, minzoom: s.minzoom, maxzoom: s.maxzoom, roundZoom: !m.usedForTerrain && s.roundZoom, reparseOverscaled: s.reparseOverscaled, terrain: gl.terrain, calculateTileZoom: s.calculateTileZoom }).forEach(function (t) {
          var c = t.canonical, cle = k + '/' + c.z + '/' + c.x + '/' + c.y; if (gardes.has(cle)) return;
          suite.push({ cle: cle, src: s.tiles[(c.x + c.y) % s.tiles.length], c: c });
        });
      });
    });
    attente = suite.reverse(); pomper();
  }
  function pomper() {
    while (actifs < 10 && attente.length) {
      var a = attente.pop(), c = a.c, m = /^(\w+):\/\/(\w+)/.exec(a.src), p; if (gardes.has(a.cle)) continue;
      if (m && m[1] === 'alti') p = SMAlti.grille(m[2], c.z, c.x, c.y);
      else if (m && m[1] === 'peint') p = SM.LAYERS[m[2]].peint(c.z, c.x, c.y);
      else if (m && m[1] === 'scan') p = scan(c.z, c.x, c.y);
      else p = fetch(a.src.replace('{z}', c.z).replace('{x}', c.x).replace('{y}', c.y)).then(function (r) { return r.arrayBuffer(); });   // gardée par le navigateur
      actifs++; p = Promise.resolve(p).then(function () { }, function () { }).then(function () { actifs--; pomper(); });
      gardes.set(a.cle, p); if (gardes.size > 900) gardes.delete(gardes.keys().next().value);
    }
  }
  // Pendant qu'on filme image par image, la carte ne se redessine que sur demande : sinon une image sur deux serait dessinée pour rien.
  function manuel(oui) { if (!gl) return; if (oui) gl.triggerRepaint = function () { }; else { delete gl.triggerRepaint; gl.triggerRepaint(); } }
  function photo() { gl.redraw(); }   // dessine tout de suite, sans attendre le prochain rafraîchissement de l'écran

  function toggle() { if (etat === 'non') open(); else close(); }
  if (btn) btn.addEventListener('click', toggle);

  function fondChange() { if (actif()) majFonds(); }   // appelé à chaque changement de fond

  window.SM3D = {
    pret: pret, prevoir: prevoir, photo: photo, figer: figer, manuel: manuel,
    voile: voile, ciel: ciel, transparent: transparent, neige: neige, altitude: function (ll) { return actif() ? altitude(ll) : null; }, enCours: function () { return etat === 'charge' || etat === 'oui'; }, vol: vol, trace: trace, tracer: tracer,
    open: open, close: close, toggle: toggle, actif: actif, fondChange: fondChange,
    cap: function (deg) { if (actif()) if (libre) tournerTete(deg - libre.cap, 0); else gl.setBearing(deg); }, nord: function () { if (actif()) if (libre) viser(0, libre.p - 90); else gl.easeTo({ bearing: 0, duration: 400 }); },
    champ: function (v) { if (!gl) return; v = v || 36.87; if (libre) { libre.champ = v; poserLibre(); } else gl.setVerticalFieldOfView(v); },
    viser: viser, regarder: regarder, rendre: rendre, tete: function () { return tete; },
    gl: null
  };
  peindre(); fondChange();
})();
