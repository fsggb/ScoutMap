/* FICHIER ASSEMBLÉ par scripts/build.js à partir de src/app/ : ne pas le modifier ici (les changements seraient perdus). */
/* ScoutMap : application cartographique FSGGB (Géoplateforme IGN). */
(function () {
  'use strict';
  /* ==== src/app/00-etat.js : ouverture de l'application, état (S), palettes, tracés neufs (valeurs par défaut), historique ==== */
  var G = Geo;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = G.esc;
  var GP = 'https://data.geopf.fr';
  var KEY = 'scoutmap.v3';
  var NOSAVE = false;                // vue partielle d'un artefact : rien ne s'enregistre dans le navigateur
  var EDITLOCK = false;              // modification verrouillée par la personne qui dirige un partage en direct
  var VIEWER = !!window.SM_VIEWER;   // page web exportée : lecture seule, sans panneau ni menus
  function ic(n, c) { return '<svg class="ic' + (c ? ' ' + c : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function sp(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function arr(v) { return Array.isArray(v) ? v : (v == null ? [] : [v]); }

  // ---------- État ----------
  /* Chaque tracé est un calque. S.route / S.az / S.meas sont les calques en cours d'édition ;
     S.layers contient les autres calques (itinéraires, azimuts, mesures déjà tracés). */
  var ROUTE_PAL = ['#000761', '#0e7490', '#7a3db8', '#d97706', '#1a7f37', '#2563eb'];
  var AZ_PAL = ['#c6a24e', '#d97706', '#7a3db8', '#0e7490', '#b4232c'];
  var MEAS_PAL = ['#2563eb', '#0e7490', '#7a3db8', '#d97706'];
  var LSEL = [], LSELLAST = null;   // identifiants sélectionnés (Ctrl ou Maj pour en choisir plusieurs)
  var LIBT = { route: { one: 'itinéraire', many: 'Itinéraires', neu: 'Nouvel itinéraire' }, az: { one: 'parcours', many: 'Azimuts', neu: 'Nouveau parcours' } };
  var uidc = 0;
  function nid() { return Date.now() * 100 + (uidc++ % 100); }
  /* Valeurs par défaut des nouveaux tracés, réglables dans Réglages (enregistrées sur l'appareil). */
  var DEF_BASE = {
    route: { loop: true, opt: 'fastest', freeOrder: true, maxOn: false, maxKm: 10, avoidMotorway: true, noBack: true, snapChurch: true, flagNat: true, speed: 5 },
    az: { unit: 'deg', ref: 'true', decl: 0 },
    points: { style: 'epingle' },
    print: { sharp: 'auto', paper: 'A4', tscale: 25000, line: false, roadmap: true, maps: true, onesheet: false }
  };
  var DEF = (function () {
    var d = JSON.parse(JSON.stringify(DEF_BASE));
    try { var s = JSON.parse(localStorage.getItem('scoutmap.defaults') || 'null'); if (s) Object.keys(d).forEach(function (k) { if (s[k] && typeof s[k] === 'object') Object.keys(d[k]).forEach(function (f) { if (s[k][f] !== undefined && typeof s[k][f] === typeof d[k][f]) d[k][f] = s[k][f]; }); }); } catch (e) { /* valeurs d'usine */ }
    return d;
  })();
  function saveDefaults() { try { localStorage.setItem('scoutmap.defaults', JSON.stringify(DEF)); } catch (e) { /* ignoré */ } }
  function freshRoute(prev, n) {
    var r = DEF.route;
    return { id: nid(), name: 'Itinéraire ' + n, color: ROUTE_PAL[(n - 1) % ROUTE_PAL.length], opt: r.opt, loop: r.loop, freeOrder: r.freeOrder,
      maxOn: r.maxOn, maxKm: r.maxKm, avoidMotorway: r.avoidMotorway, noBack: r.noBack, snapChurch: r.snapChurch, flagNat: r.flagNat, wps: [] };
  }
  function freshAz(prev, n) {
    return { id: nid(), name: 'Azimuts ' + n, color: AZ_PAL[(n - 1) % AZ_PAL.length], pts: [], unit: prev ? prev.unit : DEF.az.unit, ref: prev ? prev.ref : DEF.az.ref, decl: prev ? prev.decl : DEF.az.decl };
  }
  function freshMeas(prev, n) {
    return { id: nid(), name: 'Mesure ' + n, color: MEAS_PAL[(n - 1) % MEAS_PAL.length], mode: prev ? prev.mode : 'dist', pts: [] };
  }
  var GAME_PAL = ['#c0262d', '#2563eb', '#1a7f37', '#d97706', '#7a3db8'];
  function freshGame(prev, n) { return { id: nid(), name: 'Grand jeu ' + n, color: GAME_PAL[(n - 1) % GAME_PAL.length], shapes: [], images: [], teams: [] }; }
  var FRESH = { route: freshRoute, az: freshAz, meas: freshMeas, game: freshGame };
  var TYPES = ['route', 'az', 'game'];
  var MODE_INFO = { route: { label: 'Itinéraire', icon: 'route' }, az: { label: 'Azimuts', icon: 'compass' }, meas: { label: 'Mesure', icon: 'ruler' }, game: { label: 'Grand jeu', icon: 'flag' } };
  var S = {
    name: '', pid: 0, mode: null, rail: 'route', panelOpen: true,
    ver: 8, base: 'scan25', ov: { contour: false, shade: false, slope: false, cadastre: false, hiking: false, lidar: false },
    detail: 'auto', speed: DEF.route.speed, profileSrc: 'route', dockOpen: true, dockH: 230,
    vis: { route: true, az: true, meas: true, game: true }, grid: { type: 'none' },
    route: freshRoute(null, 1), az: freshAz(null, 1), meas: freshMeas(null, 1), game: freshGame(null, 1), layers: [],
    gameStyle: { fill: '#c0262d', alpha: 0.35, stroke: '#c0262d', linked: true, weight: 2, size: 18, fontColor: '#12142b', dash: false },
    tracks: [], view: { c: [46.6, 2.5], z: 5.6 }
  };
  try {
    var raw = localStorage.getItem(KEY), old = false;
    if (!raw) { raw = localStorage.getItem('scoutmap.v2') || localStorage.getItem('scoutmap.v1'); old = true; }
    var saved = G.nettoyer(JSON.parse(raw || 'null'));
    if (saved) {
      if (old) { delete saved.detail; delete saved.snap; if (saved.speed === 4) delete saved.speed; }
      ['route', 'az', 'meas', 'game', 'vis', 'ov', 'gameStyle', 'grid'].forEach(function (k) { if (saved[k]) Object.assign(S[k], saved[k]); });
      ['name', 'pid', 'mode', 'rail', 'panelOpen', 'base', 'detail', 'speed', 'profileSrc', 'dockOpen', 'dockH', 'tracks', 'view'].forEach(function (k) { if (saved[k] !== undefined) S[k] = saved[k]; });
      if (Array.isArray(saved.layers)) S.layers = saved.layers.filter(function (l) { return l && l.data && l.type && FRESH[l.type]; });
      if (['route', 'az', 'game'].indexOf(S.rail) < 0) S.rail = 'route';
      if ((saved.ver || 0) < 4) { S.base = 'otm'; S.ov.hiking = true; }   // nouveaux réglages par défaut
      if ((saved.ver || 0) < 5) S.base = 'scan25';                        // le SCAN 25 devient le fond par défaut
      if ((saved.ver || 0) < 7) S.ov.hiking = false;                        // les sentiers balisés (GR) ne sont plus affichés par défaut
      if ((saved.ver || 0) < 8) {   // aucune information ajoutée par défaut : courbes, sentiers, eau… se choisissent à la main
        Object.keys(S.ov).forEach(function (k) { S.ov[k] = false; });
        try { var pl = JSON.parse(localStorage.getItem('scoutmap.projects') || '[]'); pl.forEach(function (e) { if (e.data) e.data.ov = {}; }); localStorage.setItem('scoutmap.projects', JSON.stringify(pl)); } catch (e) { /* ignoré */ }
      }
      S.ver = 8; if ((saved.ver || 0) < 5) S.layers = [];
      if (!S.view || !S.view.c) S.view = { c: [46.6, 2.5], z: 5.6 };
      delete S.route.profile;
    }
  } catch (e) { /* stockage indisponible */ }
  if (TYPES.indexOf(S.mode) < 0) S.mode = 'route';
  S.voir = !VIEWER;   // on arrive en consultation : la carte seule, sans rien qui la modifie (voir « Ateliers » dans 04-interface.js)
  if (!S.pid) S.pid = nid();
  // Clé SCAN 25 : celle de l'appareil (collée dans l'appli) ou, à défaut, celle injectée au déploiement par le secret GitHub SCAN25_KEY.
  var SCAN25_BUILD = '__SCAN25_KEY__';
  function scan25Src() {
    var v = '', t = ''; try { v = (localStorage.getItem('scoutmap.scan25key') || '').trim(); t = localStorage.getItem('scouthub.token') || ''; } catch (e) { /* ignoré */ }
    return v || (/^[0-9a-f]{32}$/i.test(SCAN25_BUILD) ? SCAN25_BUILD : '') || 'hub';   // « hub » : tuiles demandées au serveur ScoutHub (clé IGN gardée côté serveur), sans connexion nécessaire
  }
  function baseActuelle(b) { return b === 'lidarsol' ? 'lidarsurf' : b; }   // ancien fond « sol nu », retiré en 2.12.1
  var SCAN25_OK = /^(hub|[0-9a-f]{32}|https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)$/i;
  S.base = baseActuelle(S.base);
  if (['plan', 'planhd', 'lidarsurf', 'ortho', 'otm', 'osm', 'osmfr', 'cyclosm', 'etat', 'esri', 'cassini', 'cassiniroi', 'carte1950', 'photo1950'].indexOf(S.base) < 0 && !(S.base === 'scan25' && SCAN25_OK.test(scan25Src()))) S.base = 'otm';
  if (TYPES.indexOf(S.rail) >= 0 && S.mode && S.rail !== S.mode) S.rail = S.mode;
  ['shapes', 'images', 'teams'].forEach(function (k) { if (!S.game[k]) S.game[k] = []; });
  S.layers.forEach(function (l) { if (l.type === 'game' && !l.data.shapes) l.data.shapes = []; });
  var MQ_TEL = '(max-width:860px),(max-height:520px) and (pointer:coarse)';   // téléphone, debout ou couché (mêmes règles dans css/style.css)
  function isMobile() { return !!(window.matchMedia && window.matchMedia(MQ_TEL).matches); }
  if (isMobile() && !saved) { S.panelOpen = false; S.dockOpen = false; }
  ['route', 'az', 'meas', 'game'].forEach(function (k) { if (!S[k].id) S[k].id = nid(); });
  S.layers.forEach(function (l) { if (!l.data.id) l.data.id = nid(); });
  // ---------- Historique (annuler / rétablir) ----------
  var H = { undo: [], redo: [], lastKey: null, lastSnap: null, lastT: 0, ready: false };
  function hKey() {
    return JSON.stringify([S.route, S.az, S.meas, S.game, S.layers.map(function (l) { return { t: l.type, v: l.vis, d: l.data }; }), S.vis, S.tracks],
      function (k, v) { return k === 'place' ? undefined : v; });
  }
  function hSnap() { return JSON.stringify({ route: S.route, az: S.az, meas: S.meas, game: S.game, layers: S.layers, vis: S.vis, tracks: S.tracks, res: RT.route }); }
  function hButtons() {
    var u = document.getElementById('btn-undo'), r = document.getElementById('btn-redo');
    if (u) u.disabled = !H.undo.length; if (r) r.disabled = !H.redo.length;
    $$('[data-defaire]').forEach(function (b) { b.disabled = !H[b.dataset.defaire].length; });
  }
  // Appelée après chaque modification : les modifications rapprochées (frappe, glissement) forment une seule étape.
  function hTrack() {
    if (!H.ready) return;
    var k = hKey(); if (k === H.lastKey) return;
    var now = Date.now();
    if (H.lastSnap && now - H.lastT > 500) { H.undo.push(H.lastSnap); if (H.undo.length > 60) H.undo.shift(); }
    H.redo = []; H.lastT = now; H.lastKey = k; H.lastSnap = hSnap(); hButtons();
  }
  function hVide() { H.undo = []; H.redo = []; H.lastKey = hKey(); H.lastSnap = hSnap(); H.lastT = 0; hButtons(); }
  function hSuite() { H.lastT = Date.now(); }   // ce qui suit complète l'étape précédente (un point ramené sur le chemin s'annule en une fois)
  var saveTimer;
  function persist() {
    updateHint(); hTrack();
    clearTimeout(saveTimer);
    if (VIEWER) return;
    saveTimer = setTimeout(function () {
      if (NOSAVE) return;
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* quota */ }
      projAutosave();
    }, 250);
  }

  var RT = { route: null, elevCache: {}, routeCtl: null, tool: 'pan' };

  /* ==== src/app/01-fonds-scan25.js : fonds de carte et couches (LAYERS), SCAN 25 (serveur ScoutHub), vérification de nouvelle version ==== */
  // ---------- Fonds et couches ----------
  var ATTR = '© <a href="https://geoservices.ign.fr/" target="_blank" rel="noopener">IGN</a> – Géoplateforme';
  var OSMA = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  /* Fonds (base:true) et couches. ign:true = données ouvertes de la Géoplateforme (impression multi-feuilles autorisée) ;
     les autres sont des serveurs de tuiles libres (OpenStreetMap…) réservés à la consultation. */
  var LAYERS = {
    plan: { base: true, ign: true, label: 'Plan IGN', l: 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', f: 'png', n: 19 },
    // Nouveau plan de l'IGN, dessiné avec le LiDAR HD. Encore à l'essai chez eux : sans noms de lieux et sans la Bretagne, complétés par planHD().
    planhd: { base: true, ign: true, peint: planHD, label: 'Plan IGN HD (essai)', n: 18, vignette: 'https://data.geopf.fr/tms/1.0.0/IGNF_PLAN-IGN-HD/12/2126/1458.jpeg' },
    ortho: { base: true, ign: true, label: 'Photographies', l: 'ORTHOIMAGERY.ORTHOPHOTOS', f: 'jpeg', n: 19 },
    otm: { base: true, label: 'Topo (OpenTopoMap)', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', n: 17,
      attr: OSMA + ' contributors · © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC-BY-SA)' },
    scan25: { base: true, hidden: true, label: 'SCAN 25 (Occitanie)', scan: true, n: 16,
      attr: '© IGN – SCAN 25® Topographique, diffusé par <a href="https://www.openig.org" target="_blank" rel="noopener">OPenIG</a> (Occitanie seulement)' },
    esri: { base: true, label: 'Satellite (Esri)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', n: 19,
      attr: 'Tiles © Esri — Source : Esri, Maxar, Earthstar Geographics et la communauté SIG' },
    osm: { base: true, label: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', n: 19, attr: OSMA + ' contributors' },
    osmfr: { base: true, label: 'OSM France', url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', n: 20, attr: OSMA + ' contributors · © OpenStreetMap France' },
    cyclosm: { base: true, label: 'CyclOSM', url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', n: 20,
      attr: OSMA + ' contributors · © <a href="https://www.cyclosm.org" target="_blank" rel="noopener">CyclOSM</a>' },
    etat: { base: true, ign: true, label: 'État-major (1820-66)', l: 'GEOGRAPHICALGRIDSYSTEMS.ETATMAJOR40', f: 'jpeg', n: 15 },
    cassini: { base: true, ign: true, label: 'Cassini (XVIIIe)', l: 'BNF-IGNF_GEOGRAPHICALGRIDSYSTEMS.CASSINI', f: 'png', n: 14 },
    cassiniroi: { base: true, ign: true, label: 'Cassini, exemplaire du roi', l: 'AN-IGNF_GEOGRAPHICALGRIDSYSTEMS.CASSINI', f: 'jpeg', n: 14 },
    carte1950: { base: true, ign: true, label: 'Carte de 1950', l: 'GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN50.1950', f: 'jpeg', n: 15 },
    photo1950: { base: true, ign: true, label: 'Photos aériennes 1950-65', l: 'ORTHOIMAGERY.ORTHOPHOTOS.1950-1965', f: 'png', n: 18 },
    // LiDAR : formes mesurées au laser (arbres et bâtiments compris), couleurs de la photo aérienne (js/altitudes.js). « l » : image de secours de l'IGN.
    lidarsurf: { base: true, ign: true, lidar: true, peint: lidar, label: 'LiDAR en relief', l: 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW', f: 'png', n: 18, vignette: 'assets/fond-lidar.jpg' },
    contour: { ign: true, label: 'Courbes de niveau', icon: 'contour', l: 'ELEVATION.CONTOUR.LINE', f: 'png', n: 18, o: { minZoom: 12, opacity: 0.9 } },
    shade: { ign: true, label: 'Ombrage du relief', icon: 'shade', l: 'ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW', f: 'png', n: 15, o: { opacity: 0.55 } },
    lidar: { ign: true, label: 'Relief LiDAR HD', icon: 'mountain', l: 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.SHADOW', f: 'png', n: 18, o: { opacity: 0.55 } },
    slope: { ign: true, label: 'Pentes', icon: 'slope', l: 'ELEVATION.SLOPES', f: 'jpeg', n: 14, o: { minZoom: 6, opacity: 0.5 } },
    cadastre: { ign: true, label: 'Cadastre', icon: 'parcel', l: 'CADASTRALPARCELS.PARCELLAIRE_EXPRESS', f: 'png', n: 19, o: { minZoom: 12, opacity: 0.85 } },
    soleil: { label: 'Soleil en direct', icon: 'sun', vector: true, n: 19, o: {} },
    // rues où l'on peut voir une photo au sol : affichées par le bouton des photos (js/rues.js), pas dans la liste des informations
    rues: { interne: true, label: 'Photos au sol', peint: function (z, x, y) { return SMRues.tuile(z, x, y); }, n: 19, attr: 'Photos : <a href="https://panoramax.fr" target="_blank" rel="noopener">Panoramax</a>', o: { minZoom: 12, opacity: 0.85 } },
    mobile: { label: 'Réseau mobile et antennes', icon: 'signal', peint: function (z, x, y) { return SMCouverture.tuile(z, x, y); }, n: 18, attr: 'Réseau mobile : <a href="https://www.arcep.fr" target="_blank" rel="noopener">Arcep</a>', o: { minZoom: 5, opacity: 1 } },
    water: { label: 'Eau potable', icon: 'drop', vector: true, n: 19, o: {} },
    hiking: { label: 'Sentiers balisés (GR…)', icon: 'route', url: 'https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png', n: 18,
      attr: '© <a href="https://hiking.waymarkedtrails.org" target="_blank" rel="noopener">Waymarked Trails</a> / ' + OSMA + ' contributors', o: { opacity: 0.9, minZoom: 10 } }
  };
  var BASES = Object.keys(LAYERS).filter(function (k) { return LAYERS[k].base; });
  var OVERS = Object.keys(LAYERS).filter(function (k) { return !LAYERS[k].base && !LAYERS[k].interne; });
  function srcUrl(key, z, x, y) {
    var d = LAYERS[key];
    if (d.scan) return s25ProxyUrl(z, x, y);   // SCAN 25 : serveur de tuiles ScoutHub (utilisé pour l'enregistrement hors connexion)
    if (d.interne) return '';
    if (d.peint && !d.l) return srcUrl('plan', z, x, y);   // hors connexion, le plan ordinaire prend le relais
    if (d.url) return d.url.replace('{z}', z).replace('{x}', x).replace('{y}', y);
    return GP + '/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=' + d.l + '&STYLE=normal&FORMAT=image/' + d.f +
      '&TILEMATRIXSET=PM&TILEMATRIX=' + z + '&TILEROW=' + y + '&TILECOL=' + x;
  }
  var wmtsUrl = srcUrl;
  /* « Netteté » : on demande des tuiles du niveau (z + off), affichées 2^off fois plus petites.
     Le fond affiché à une échelle donnée est donc celui du niveau juste au-dessus, au lieu d'un niveau dézoomé.
     Les serveurs libres (hors IGN) sont limités à un niveau de plus, pour rester raisonnables. */
  // ---------- SCAN 25 (Occitanie), flux d'OPenIG : on cherche automatiquement l'adresse de tuiles qui répond depuis cet appareil ----------
  var SCAN25 = { cfg: null, busy: null, tried: 0 };
  // SCAN 25 IGN : nécessite une clé personnelle (gratuite, cartes.gouv.fr), conservée sur CET appareil seulement : jamais dans le site ni dans les projets partagés.
  SCAN25.cfg = null;
  try {
    var k25 = scan25Src();
    if (k25 === 'hub') {   // membre ScoutHub : tuiles demandées au serveur ScoutHub (clé IGN dans ses propriétés)
      SCAN25.cfg = { t: 'gas', hub: true };
      LAYERS.scan25.hidden = false; LAYERS.scan25.label = 'SCAN 25 (IGN)'; LAYERS.scan25.attr = '© IGN – SCAN 25® (licence IGN, via ScoutHub)';
    } else if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(k25)) {   // relais Apps Script : la clé reste dans les propriétés du script
      SCAN25.key = k25; SCAN25.cfg = { t: 'gas', url: k25 };
      LAYERS.scan25.hidden = false; LAYERS.scan25.label = 'SCAN 25 (IGN)'; LAYERS.scan25.attr = '© IGN – SCAN 25® (licence IGN)';
    } else if (/^[0-9a-f]{32}$/i.test(k25)) {
      SCAN25.key = k25;
      SCAN25.cfg = { t: 'xyz', url: 'https://data.geopf.fr/private/wmts?apikey=' + k25 + '&SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN25TOUR&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}' };
      LAYERS.scan25.hidden = false; LAYERS.scan25.label = 'SCAN 25 (IGN)'; LAYERS.scan25.attr = '© IGN – SCAN 25® (licence IGN, clé personnelle)';
    }
  } catch (e) { /* ignoré */ }
  var OPG = 'https://mapserver.openig.org';
  var OPG_DEPTS = ['d09_8f5762d', 'd11_71de4eb', 'd12_8c2053d', 'd30_ac5415a', 'd31_21bcd34', 'd32_a7b79f5', 'd34_a0e34f8', 'd46_45ac667', 'd48_567dec6', 'd65_635bbbc', 'd66_c19e31f', 'd81_3388d52', 'd82_c843727'].map(function (x) { return 'sc25_topo_jp2-e100_lamb93_' + x; });
  function scan25Candidates() {
    var c = [], B = OPG + '/mapcache', ly = ['scan25topo'];
    ['GoogleMapsCompatible', 'g'].forEach(function (g) {
      ['png', 'jpg'].forEach(function (f) { c.push({ t: 'xyz', url: B + '/wmts/1.0.0/scan25topo/default/' + g + '/{z}/{y}/{x}.' + f }); });
      ['image/png', 'image/jpeg'].forEach(function (f) { c.push({ t: 'xyz', url: B + '/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=scan25topo&STYLE=default&TILEMATRIXSET=' + g + '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=' + f }); });
      c.push({ t: 'xyz', url: B + '/tms/1.0.0/scan25topo@' + g + '/{z}/{x}/{y}.png', tms: true });
      c.push({ t: 'xyz', url: B + '/tms/1.0.0/scan25topo@' + g + '/{z}/{x}/{y}.jpg', tms: true });
    });
    ['image/png', 'image/jpeg'].forEach(function (f) { c.push({ t: 'wms', url: B + '/', layers: 'scan25topo', fmt: f }); });
    ['image/jpeg', 'image/png'].forEach(function (f) { c.push({ t: 'wms', url: OPG + '/maps/openig', layers: OPG_DEPTS.join(','), fmt: f }); });
    return c;
  }
  function scan25TestUrl(c, z, x, y) {
    if (c.t === 'wms') {
      var n = Math.pow(2, z), R = 20037508.34, w = 2 * R / n, x0 = -R + x * w, y1 = R - y * w;
      return c.url + (c.url.indexOf('?') < 0 ? '?' : '&') + 'SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=' + encodeURIComponent(c.layers) + '&STYLES=&SRS=EPSG:3857&BBOX=' + [x0, y1 - w, x0 + w, y1].join(',') + '&WIDTH=256&HEIGHT=256&FORMAT=' + encodeURIComponent(c.fmt);
    }
    return c.url.replace('{z}', z).replace('{x}', x).replace('{y}', c.tms ? Math.pow(2, z) - 1 - y : y);
  }
  function scan25Probe() {
    var z = 12, lat = 43.6, lon = 1.44, n = Math.pow(2, z), x = Math.floor((lon + 180) / 360 * n), r = lat * Math.PI / 180, y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
    var cands = scan25Candidates();
    return Promise.all(cands.map(function (c) {
      return new Promise(function (res) {
        var im = new Image(), done = false, t = setTimeout(function () { if (!done) { done = true; res(false); } }, 9000);
        im.onload = function () { if (!done) { done = true; clearTimeout(t); res(im.naturalWidth >= 200); } };
        im.onerror = function () { if (!done) { done = true; clearTimeout(t); res(false); } };
        im.src = scan25TestUrl(c, z, x, y);
      });
    })).then(function (oks) { var k = oks.indexOf(true); return k < 0 ? null : cands[k]; });
  }
  function ensureScan25() {
    if (SCAN25.cfg) return Promise.resolve(SCAN25.cfg);
    if (SCAN25.busy) return SCAN25.busy;
    toast('Recherche du service SCAN 25 d’OPenIG…');
    return (SCAN25.busy = scan25Probe().then(function (c) {
      SCAN25.busy = null;
      if (c) { SCAN25.cfg = c; try { localStorage.setItem('scoutmap.scan25', JSON.stringify(c)); } catch (e) { /* ignoré */ } return c; }
      SCAN25.tried++; return null;
    }));
  }
  // Nouvelle version du site publiée ? On compare l'identifiant de version avec celui de la page d'accueil du serveur ; le bandeau propose de recharger.
  (function () {
    if (SITE_V === 'locale') return;
    var shown = false;
    function check() {
      if (shown || document.visibilityState === 'hidden') return;
      fetch(location.pathname + '?_=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        var m = /js\/app\.js\?v=([0-9a-f]{6,})/.exec(t); if (!m || m[1] === SITE_V || shown) return; shown = true;
        var act = { label: 'Mettre à jour', fn: forceUpdate };
        setNote('update', 'Une nouvelle version de ScoutMap est disponible.', 'info', act);
        toast('Une nouvelle version de ScoutMap est disponible.', { kind: 'info', action: act });
      }).catch(function () { /* hors ligne : on réessaiera */ });
    }
    setTimeout(check, 8000); setInterval(check, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') setTimeout(check, 1500); });
  })();
  // Adresse du serveur ScoutHub : lue dans config.js de ScoutHub (même site), chargée à la demande.
  var HUB_P = null;
  function hubApi() {
    if (window.SCOUTHUB_API) return Promise.resolve(window.SCOUTHUB_API);
    if (HUB_P) return HUB_P;
    function load(src) { return new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = src; sc.onload = function () { window.SCOUTHUB_API ? res(window.SCOUTHUB_API) : rej(new Error('adresse du serveur absente')); }; sc.onerror = function () { rej(new Error('config ScoutHub introuvable')); }; document.head.appendChild(sc); }); }
    HUB_P = ['/ScoutHub/config.js', 'https://fsggb.github.io/intranet/config.js', 'https://fsggb.github.io/ScoutHub/config.js'].reduce(function (p, u) { return p.catch(function () { return load(u); }); }, load('/intranet/config.js')).catch(function (e) { HUB_P = null; throw new Error('ScoutHub injoignable (' + (e && e.message) + ')'); });
    return HUB_P;
  }
  // ---- Tuiles SCAN 25 par lots : une seule requête au serveur pour jusqu'à 16 tuiles (le serveur les demande à l'IGN en parallèle) + mémoire durable sur l'appareil.
  var S25 = { q: [], timer: null, busy: 0, mem: {}, nmem: 0, store: null, batchOk: true };
  function s25Store() { return S25.store || (S25.store = window.caches ? caches.open('sm-s25').catch(function () { return null; }) : Promise.resolve(null)); }
  function s25Url(z, x, y) { return 'https://s25.local/' + z + '/' + x + '/' + y; }
  function s25Get(z, x, y) {
    var k = z + '/' + x + '/' + y; if (S25.mem[k]) return Promise.resolve(S25.mem[k]);
    return s25Store().then(function (c) { return c ? c.match(s25Url(z, x, y)) : null; }).then(function (r) { return r ? r.text() : null; }).then(function (t) { if (t) { S25.mem[k] = t; S25.nmem++; } return t; }, function () { return null; });
  }
  function s25Put(z, x, y, d) {
    if (S25.nmem > 250) { S25.mem = {}; S25.nmem = 0; }
    S25.mem[z + '/' + x + '/' + y] = d; S25.nmem++;
    s25Store().then(function (c) { if (c) return c.put(s25Url(z, x, y), new Response(d)); }).catch(function () { /* stockage plein : ignoré */ });
  }
  function s25Fetch(z, x, y) {
    if (VIEWER && !/^https?:$/.test(location.protocol)) return Promise.reject(new Error("tuile indisponible"));   // page exportée : pas de serveur de secours
    return s25Get(z, x, y).then(function (hit) { return hit || new Promise(function (res, rej) { S25.q.push({ z: z, x: x, y: y, res: res, rej: rej, n: 0 }); s25Kick(); }); });
  }
  function s25Kick() { if (S25.q.length >= 16) { s25Pump(); return; } if (!S25.timer) S25.timer = setTimeout(function () { S25.timer = null; s25Pump(); }, 30); }
  function s25Pump() {
    while (S25.busy < 3 && S25.q.length) s25Send(S25.q.splice(Math.max(0, S25.q.length - 16)));   // les tuiles les plus récentes d'abord (la vue actuelle)
  }
  function s25Retry(it, msg) {
    if (/non configur|Limite|Action inconnue|invalide/.test(msg || '') || ++it.n >= 3) { it.rej(new Error(msg || 'échec')); return; }
    setTimeout(function () { S25.q.push(it); s25Kick(); }, 600 * it.n);
  }
  function s25One(it) {   // ancien serveur sans lots : une tuile par requête
    return hubApi().then(function (api) { return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'scan25', z: it.z, x: it.x, y: it.y }) }); })
      .then(function (r) { return r.json(); }).then(function (j) { if (j.d) { s25Put(it.z, it.x, it.y, j.d); it.res(j.d); } else s25Retry(it, j.error || j.err); }, function (e) { s25Retry(it, e && e.message); });
  }
  function s25Send(items) {
    S25.busy++;
    var done = function () { S25.busy--; s25Pump(); };
    if (!S25.batchOk) { Promise.all(items.map(s25One)).then(done, done); return; }
    hubApi().then(function (api) { return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'scan25b', t: items.map(function (i) { return [i.z, i.x, i.y]; }) }) }); })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok && j.error === 'Action inconnue.') { S25.batchOk = false; return Promise.all(items.map(s25One)); }
        if (!j.ok) throw new Error(j.error || 'erreur du serveur');
        items.forEach(function (it, k) { var d = j.t && j.t[k]; if (d) { s25Put(it.z, it.x, it.y, d); it.res(d); } else s25Retry(it, j.e || 'tuile absente'); });
      }).catch(function (e) { items.forEach(function (it) { s25Retry(it, e && e.message); }); }).then(done, done);
  }
  // Service de tuiles SCAN 25 (Cloudflare Workers, gratuit) : la clé IGN reste dans le coffre du service, les tuiles sont servies en binaire et mises en cache :
  // aussi rapide que les autres fonds. Sans adresse configurée (ou si le service tombe), on retombe sur les lots du serveur ScoutHub.
  // Service SCAN 25 : le serveur Cloudflare de ScoutHub (clé IGN dans le magasin de secrets du compte, cache 30 jours)
  var S25P = { url: 'https://scouthub.fsggb.workers.dev/scan25/{z}/{x}/{y}.jpg', ok: true, fails: 0, seen: false };
  try { var u25 = localStorage.getItem('scoutmap.s25url'); if (u25 && /^https:\/\/[\w.-]+\/scan25\/\{z\}\/\{x\}\/\{y\}\.jpg$/.test(u25)) { S25P.url = u25; S25P.ok = true; } } catch (e) { /* ignoré */ }
  function s25ProxyUrl(z, x, y) { return S25P.url.replace('{z}', z).replace('{x}', x).replace('{y}', y) + (window.SM_CARTES ? '?j=' + encodeURIComponent(window.SM_CARTES) : ''); }   // SM_CARTES : jeton d'une page exportée
  // Aperçu réel du SCAN 25 (vraie tuile, comme les autres fonds) pour les vignettes
  function s25Thumb(img) {
    if (!img) return;
    var n = 1 << 10, lat = 45.19 * Math.PI / 180, x = Math.floor((5.72 + 180) / 360 * n), y = Math.floor((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n);
    if (S25P.ok) { img.onerror = function () { img.onerror = null; s25Fetch(10, x, y).then(function (d) { img.src = 'data:image/jpeg;base64,' + d; }, function () { /* garde le dessin de remplacement */ }); }; img.src = s25ProxyUrl(10, x, y); return; }
    s25Fetch(10, x, y).then(function (d) { img.src = 'data:image/jpeg;base64,' + d; }, function () { /* garde le dessin de remplacement */ });
  }
  // Une tuile qui manque n'est pas une panne : le message « indisponible » n'apparaît que si plusieurs tuiles échouent et qu'aucune n'a jamais réussi.
  function warnS25() {
    SCAN25.nfail = (SCAN25.nfail || 0) + 1;
    if (!SCAN25.warned && !S25P.seen && SCAN25.nfail >= 6) { SCAN25.warned = true; toast('Carte IGN SCAN 25 momentanément indisponible : choisissez un autre fond dans « Fonds et infos ».', { kind: 'warn' }); }
  }
  var GIF0 = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function scan25Layer(off, extra) {
    var c = SCAN25.cfg; if (!c) return L.featureGroup();
    var so = Math.max(-ASSISE, Math.min(2, off | 0));   // 2 : tuiles du niveau 16 (la meilleure définition de l'IGN) affichées en 64 px, soit environ 380 ppp à l'impression
    var o = Object.assign({ maxZoom: 19, maxNativeZoom: 16 - so, tileSize: 256 / Math.pow(2, so), attribution: LAYERS.scan25.attr, keepBuffer: 2 }, extra || {});
    if (c.t === 'gas') {
      // Tuiles demandées au serveur Apps Script : 6 à la fois au plus (Google refuse les rafales), 3 essais, cause de l'échec signalée une fois.
      if (c.hub) {
        var H = L.GridLayer.extend({ createTile: function (co, done) {
          var im = document.createElement('img'); im.alt = '';
          var viaRelay = function () {   // secours : lots demandés au serveur ScoutHub
            // « pas de données » (404/400 : hors de la carte) = tuile vide, sans alerte ni secours ; une vraie panne (5xx, réseau) passe au secours
            fetch(s25ProxyUrl(co.z + so, co.x, co.y)).then(function (r) { if (r.status === 404 || r.status === 400) { im.onload = function () { done(null, im); }; im.src = GIF0; return true; }
              if (r.ok) return r.blob().then(function (b) { S25P.ok = true; S25P.fails = 0; var u = URL.createObjectURL(b); im.onload = im.onerror = function () { URL.revokeObjectURL(u); done(null, im); }; im.src = u; return true; });   // le serveur répond de nouveau : on y revient
              throw new Error('http ' + r.status); }).catch(function () { return false; }).then(function (vide) { if (!vide) relay2(); });
          };
          var relay2 = function () {
            s25Fetch(co.z + so, co.x, co.y).then(function (d) { im.onload = function () { done(null, im); }; im.onerror = function () { done(new Error('image illisible'), im); }; im.src = 'data:image/jpeg;base64,' + d; }, function (e) {
              var m = (e && e.message) || 'échec'; if (window.console) console.warn('SCAN 25 :', m);
              warnS25(); done(new Error(m), im);
            });
          };
          if (!S25P.ok) { viaRelay(); return im; }
          var plain = false;
          im.crossOrigin = 'anonymous';
          im.onload = function () { S25P.seen = true; S25P.fails = 0; done(null, im); };
          im.onerror = function () {
            if (!plain) { plain = true; im.removeAttribute('crossorigin'); im.src = s25ProxyUrl(co.z + so, co.x, co.y); return; }   // sans CORS : l'affichage marche quand même
            if (!S25P.seen && ++S25P.fails >= 4) S25P.ok = false;
            viaRelay();
          };
          im.src = s25ProxyUrl(co.z + so, co.x, co.y);
          return im;
        } });
        return new H(Object.assign({ minNativeZoom: Math.max(0, 6 - so) }, o));
      }
      var running = 0, queue = [];
      var pump = function () { while (running < 6 && queue.length) { running++; queue.shift()(); } };
      var G = L.GridLayer.extend({ createTile: function (co, done) {
        var im = document.createElement('img'), n = 0; im.alt = '';
        var fail = function (msg) { warnS25(); if (window.console) console.warn('SCAN 25 :', msg); done(new Error(msg), im); };
        var go = function () {
          var req = c.hub
            ? hubApi().then(function (api) {
                return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'scan25', token: localStorage.getItem('scouthub.token') || '', z: co.z + so, x: co.x, y: co.y }) });
              })
            : fetch(c.url + '?z=' + (co.z + so) + '&x=' + co.x + '&y=' + co.y);
          req.then(function (r) { return r.json(); }).then(function (j) {
            running--; pump();
            if (!j.d) { var m = j.err || j.error || 'réponse vide'; if (window.console) console.warn('SCAN 25 :', m); if (/HTTP 40[134]|Session|session|non configur|invalide|inconnue|redéployer/.test(m) || ++n >= 3) return fail(m); queue.push(go); pump(); return; }
            im.onload = function () { done(null, im); }; im.onerror = function () { fail('image illisible'); }; im.src = 'data:image/jpeg;base64,' + j.d;
          }).catch(function (e) { running--; pump(); if (++n < 3) setTimeout(function () { queue.push(go); pump(); }, 700 * n); else fail((e && e.message) || 'serveur injoignable'); });
        };
        queue.push(go); pump();
        return im;
      } });
      return new G(Object.assign({ minNativeZoom: Math.max(0, 6 - so) }, o));
    }
    if (c.t === 'wms') return L.tileLayer.wms(c.url, Object.assign({ layers: c.layers, format: c.fmt, version: '1.1.1', transparent: false }, o));
    return L.tileLayer(c.url, Object.assign({ tms: !!c.tms }, o));
  }
  // Une tuile SCAN 25 pour le relief (js/relief3d.js) : mêmes serveurs que la carte à plat, avec le même secours
  function scan25Tuile(z, x, y) {
    var c = SCAN25.cfg || {}, u = c.hub ? s25ProxyUrl(z, x, y) : c.t === 'gas' ? null : scan25TestUrl(c, z, x, y);
    if (!u) return Promise.reject(new Error('SCAN 25 indisponible en relief avec cette clé'));
    return fetch(u).then(function (r) { if (r.ok) return r.blob(); var e = new Error('http ' + r.status); e.vide = r.status === 404 || r.status === 400; throw e; }).catch(function (e) {
      if (e.vide || !c.hub) throw e;
      return s25Fetch(z, x, y).then(function (d) { return fetch('data:image/jpeg;base64,' + d); }).then(function (r) { return r.blob(); });
    });
  }
  // Une tuile du Plan IGN HD : le dessin (ou le plan ordinaire là où il manque) et les noms de lieux par-dessus
  function imageDe(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); }).then(createImageBitmap); }
  function lidar(z, x, y) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
    return SMAlti.dessin('surf', z, x, y).then(function (im) { g.putImageData(im, 0, 0); return c; }, function () { return imageDe(srcUrl('lidarsurf', z, x, y)).then(function (i) { g.drawImage(i, 0, 0, 256, 256); return c; }); });
  }
  function planHD(z, x, y) {
    var img = imageDe;
    var hd = img('https://data.geopf.fr/tms/1.0.0/IGNF_PLAN-IGN-HD/' + z + '/' + x + '/' + y + '.jpeg').then(function (a) {
      return img(GP + '/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALNAMES.NAMES&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM_6_18&TILEMATRIX=' + z + '&TILEROW=' + y + '&TILECOL=' + x).catch(function () { return null; }).then(function (n) { return [a, n]; });
    });
    return hd.catch(function () { return img(srcUrl('plan', z, x, y)).then(function (p) { return [p]; }); }).then(function (l) {
      var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
      l.forEach(function (i) { if (i) g.drawImage(i, 0, 0, 256, 256); }); return c;
    });
  }
  // Couche dont chaque tuile est dessinée sur l'appareil par « peint »
  var CouchePeinte = L.TileLayer.extend({ createTile: function (co, done) {
    var cv = document.createElement('canvas'), z = this._getZoomForUrl();
    var peint = this.options.peint;   // dans une promesse : une couche en panne laisse un carré vide, sans arrêter l'application
    Promise.resolve().then(function () { return peint(z, co.x, co.y); }).then(function (c) { cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); done(null, cv); }, function (e) { done(e, cv); });
    return cv;
  } });
  /* Un fond ne s'efface jamais avant que le suivant soit là :
     1. Leaflet vidait tout à chaque changement de vue sans animation (viewprereset) : inutile, il sait replacer les images déjà là.
     2. Pendant un pincement, les niveaux traversés ne sont pas téléchargés : seulement celui où l'on s'arrête.
     3. Sous chaque fond, « l'assise » : la même carte, 2 niveaux plus haut, en 4 à 9 images. Elle remplit l'écran tout de suite, bords compris. */
  var ASSISE = 2, evts = L.GridLayer.prototype.getEvents, finMouv = L.GridLayer.prototype._onMoveEnd;
  L.GridLayer.include({
    getEvents: function () { var t = evts.call(this); delete t.viewprereset; return t; },
    _onMoveEnd: function () { var z = this._map && this._map.touchZoom; if (z && z._zooming && !this.options.assise) return; finMouv.call(this); }
  });
  L.GridLayer.mergeOptions({ updateWhenIdle: false, updateWhenZooming: false });
  function assise(key) {
    var d = LAYERS[key]; if (!d.base || d.scan && !(SCAN25.cfg && SCAN25.cfg.hub)) return null;
    var c = tile(key, -ASSISE, { assise: true, updateWhenZooming: true, minZoom: d.scan ? 8 : 4 });
    c._getTiledPixelBounds = function (centre) { var b = L.GridLayer.prototype._getTiledPixelBounds.call(this, centre), m = b.getSize().multiplyBy(0.5); return L.bounds(b.min.subtract(m), b.max.add(m)); };   // de quoi dézoomer deux fois sans voir le bord
    return c;
  }
  // « vieux » reste dessous, sans plus rien télécharger, jusqu'à ce que « neuf » soit affiché
  function relayer(vieux, neuf) {
    if (relayer.fin) relayer.fin(); vieux._update = vieux._pruneTiles = function () {}; vieux._abortLoading = function () {};
    var t = setTimeout(fin, 8000); relayer.fin = fin; neuf.once('load', fin);
    function fin() { clearTimeout(t); neuf.off('load', fin); if (relayer.fin === fin) relayer.fin = null; delete vieux._update; delete vieux._pruneTiles; delete vieux._abortLoading; map.removeLayer(vieux); }
  }
  function tile(key, off, extra) {
    var d = LAYERS[key]; off = d.ign || d.scan ? off : Math.min(off, extra && extra.hires ? 2 : 1);
    if (d.scan) return scan25Layer(off, extra);
    var layer = new (d.peint ? CouchePeinte : L.TileLayer)(srcUrl(key, '{z}', '{x}', '{y}'), Object.assign({
      maxZoom: 19, maxNativeZoom: d.n - off, tileSize: 256 / Math.pow(2, off), zoomOffset: off, attribution: d.attr || ATTR, keepBuffer: 2, crossOrigin: 'anonymous', peint: d.peint,
      subdomains: 'abc'
    }, d.o || {}, extra || {}));
    // Une tuile en erreur (panne ponctuelle du serveur) est redemandée jusqu'à 3 fois : pas de trou sur une carte imprimée.
    if (!d.peint) layer.on('tileerror', function (e) {
      var t = e.tile; t._retry = (t._retry || 0) + 1;
      if (t._retry <= 3) setTimeout(function () { var u = t.src; t.src = ''; t.src = u; }, 500 * t._retry);
    });
    return layer;
  }
  var tiles = {}, curOff = 1;

  /* ==== src/app/02-carte-dates.js : création de la carte Leaflet, netteté, dates de mise à jour des données IGN ==== */
  // ---------- Carte ----------
  // Leaflet est vendorisé (js/vendor/leaflet.min.js) justement pour ne jamais manquer hors connexion ; ce message
  // ne devrait donc apparaître que si le tout premier chargement de l'appli a échoué (page jamais mise en cache).
  if (typeof L === 'undefined') {
    document.getElementById('map').innerHTML = '<p style="padding:2em;text-align:center">L’application n’a pas pu charger ses fichiers. '
      + 'Connectez-vous une première fois à internet, puis réessayez.</p>';
    throw new Error('Leaflet absent : premier chargement incomplet');
  }
  var map = L.map('map', { zoomControl: false, zoomSnap: 0, zoomDelta: 1, wheelPxPerZoomLevel: 90, maxZoom: 19, minZoom: 4,
    doubleClickZoom: false, attributionControl: false }).setView(S.view.c, S.view.z);
  var attrCtl = L.control.attribution({ prefix: false, position: 'bottomright' }).addTo(map);
  L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);
  var gStored = L.layerGroup().addTo(map), gSearch = L.layerGroup().addTo(map), gTracks = L.layerGroup().addTo(map), gMeas = L.layerGroup().addTo(map),
    gAz = L.layerGroup().addTo(map), gRoute = L.layerGroup().addTo(map), gCursor = L.layerGroup().addTo(map);
  var gGame = L.layerGroup().addTo(map);
  var GROUPS = { route: gRoute, az: gAz, meas: gMeas, game: gGame };

  // Netteté : automatique = fond standard quand on voit une grande étendue, détaillé quand on s'approche.
  // Netteté toujours automatique : fond détaillé dès qu'on s'approche, sauf sur un écran à faible densité de pixels où cela ne changerait rien à l'œil.
  function wantOff() { var dpr = window.devicePixelRatio || 1; return curScale() >= 200000 || dpr < 1.25 || (window.SMReseau && SMReseau.econome()) ? 0 : 1; }
  function buildTiles() {
    var avant = fondVu; Object.keys(tiles).forEach(function (k) { if (tiles[k] !== avant) map.removeLayer(tiles[k]); });
    tiles = {};
    Object.keys(LAYERS).forEach(function (k) { tiles[k] = LAYERS[k].vector ? L.layerGroup() : tile(k, curOff); });
    applyLayers();
  }
  // ---------- Date de mise à jour des données (catalogue IGN, CSW de la Géoplateforme) ----------
  var DSET = { scan25: 'IGNF_SCAN-25', plan: 'IGNF_PLAN-IGN', ortho: 'IGNF_BD-ORTHO', etat: 'IGNF_SCAN-EM-40K', contour: 'IGNF_COURBES-DE-NIVEAU', shade: 'IGNF_BD-ALTI',
    lidar: 'IGNF_MNT-LIDAR-HD', lidarsurf: 'IGNF_MNS-LIDAR-HD', slope: 'IGNF_BD-ALTI', cadastre: 'IGNF_PARCELLAIRE-EXPRESS-PCI' };
  var DDATE = {};   // identifiant de jeu de données -> 'AAAA-MM-JJ' (dernière date connue, affichée tout de suite puis revérifiée à chaque ouverture)
  try { var dc = JSON.parse(localStorage.getItem('scoutmap.dates') || '{}'); if (dc && dc.d) DDATE = dc.d; } catch (e) { /* ignore */ }
  function fmtDate(iso) { var d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function ageDays(iso) { return Math.round((Date.now() - new Date(iso + 'T12:00:00').getTime()) / 864e5); }
  function fetchDate(id) {
    return fetch(GP + '/csw?REQUEST=GetRecordById&SERVICE=CSW&VERSION=2.0.2&OUTPUTSCHEMA=http://standards.iso.org/iso/19115/-3/mdb/2.0&elementSetName=full&ID=' + encodeURIComponent(id))
      .then(function (r) { return r.ok ? r.text() : ''; }).then(function (x) {
        var best = '', re = /<cit:CI_Date>([\s\S]*?)<\/cit:CI_Date>/g, m;
        while ((m = re.exec(x))) {
          var d = /<gco:Date(?:Time)?>([^<]+)/.exec(m[1]), ty = /codeListValue="([^"]+)"/.exec(m[1]);
          if (d && ty && ty[1] === 'revision' && d[1].slice(0, 4) >= '2000' && d[1].slice(0, 10) > best) best = d[1].slice(0, 10);
        }
        if (best) { DDATE[id] = best; try { localStorage.setItem('scoutmap.dates', JSON.stringify({ t: Date.now(), d: DDATE })); } catch (e) { /* ignore */ } }
        return best;
      }).catch(function () { return ''; });
  }
  // Texte d'état d'une couche : { txt, old } (utilisable aussi par les documents imprimés).
  function layerDate(k) {
    var d = LAYERS[k]; if (!d) return null;
    if (!DSET[k]) return { txt: 'mise à jour continue (OpenStreetMap)', old: false };
    var iso = DDATE[DSET[k]];
    if (k === 'etat') return { txt: 'carte historique de 1820-1866 (ne change pas)', old: false };
    if (!iso) return { txt: 'date en cours de lecture…', old: false, pending: true };
    var a = ageDays(iso);
    return { txt: 'données IGN mises à jour le ' + fmtDate(iso) + ' (il y a ' + (a < 60 ? a + ' j' : Math.round(a / 30) + ' mois') + ')', iso: iso, old: a > 400 };
  }
  var attrDate = '';
  function renderDates() {
    var el = $('#data-dates'), i = layerDate(S.base), txt = '';
    if (i) txt = i.iso ? 'Mise à jour : ' + fmtDate(i.iso) : (i.pending || ['etat', 'carte1950', 'cassini', 'cassiniroi', 'photo1950'].indexOf(S.base) >= 0) ? '' : 'Mise à jour continue';
    if (el) el.innerHTML = txt ? '<p>' + esc(txt) + '</p>' : '';
    // ligne discrète en bas de la carte : date du fond
    var bi = layerDate(S.base);
    if (attrCtl) {
      if (attrDate) attrCtl.removeAttribution(attrDate);
      attrDate = bi && bi.iso ? 'données du ' + new Date(bi.iso + 'T12:00:00').toLocaleDateString('fr-FR') : '';
      if (attrDate) attrCtl.addAttribution(attrDate);
    }
  }
  // Les dates sont relues auprès du catalogue de l'IGN à chaque ouverture, puis toutes les 20 minutes et au retour sur l'onglet : une nouvelle édition s'affiche d'elle-même.
  var datesT = 0;
  function loadDates() {
    var ids = {}; Object.keys(DSET).forEach(function (k) { ids[DSET[k]] = 1; }); datesT = Date.now();
    Promise.all(Object.keys(ids).map(fetchDate)).then(renderDates);
  }
  setInterval(function () { if (document.visibilityState === 'visible') loadDates(); }, 20 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && Date.now() - datesT > 5 * 60 * 1000) loadDates(); });
  /* ==== src/app/03-sentiers-eau.js : sentiers balisés (GR, PR) et points d'eau ==== */
  // ---------- Sentiers GR / GRP / PR, dessinés en rose : PR et circuits = BD TOPO (IGN) ; GR et GR de Pays = OpenStreetMap (via Waymarked Trails) ----------
  // GR : trait plein ; GR de Pays : tirets longs ; PR : pointillés. Le nom du GR est écrit de temps en temps sur le tracé.
  // Si le service est indisponible, on bascule sur les tuiles de secours (Waymarked Trails).
  var HK = { cells: {}, pend: {}, group: L.layerGroup(), colour: '#e0368a', ends: ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'] };
  var HK_CELL = 0.2, HK_MINZ = 12;
  function hkClass(tags) {
    var ref = String(tags.ref || ''), name = String(tags.name || ''), sym = String(tags['osmc:symbol'] || '').toLowerCase(), net = tags.network || '';
    if (/GRP|GR\s*®?\s*de\s*Pays/i.test(ref + ' ' + name)) return 'GRP';
    if (/^GR\s*\d/i.test(ref) || ((net === 'nwn' || net === 'iwn') && sym.indexOf('red') >= 0)) return 'GR';
    if (/^PR/i.test(ref) || (sym.indexOf('yellow') >= 0 && sym.indexOf('red') < 0)) return 'PR';
    return null;
  }
  function hkQuery(s, w, n, e) {
    var bb = '(' + s + ',' + w + ',' + n + ',' + e + ')';
    return '[out:json][timeout:30];(rel["route"="hiking"]["ref"~"^(GR|PR)"]' + bb + ';rel["route"="hiking"]["osmc:symbol"~"red|yellow"]' + bb + ';);out tags geom' + bb + ';';
  }
  function hkParse(j) {
    var out = [];
    (j.elements || []).forEach(function (el) {
      var cls = hkClass(el.tags || {}); if (!cls) return;
      var ways = (el.members || []).filter(function (m) { return m.type === 'way' && m.geometry && m.geometry.length > 1; }).map(function (m) { return m.geometry.map(function (q) { return [q.lat, q.lon]; }); });
      if (ways.length) out.push({ id: el.id, cls: cls, ref: String((el.tags || {}).ref || '').replace(/\s+/g, ' ').trim(), ways: ways });
    });
    return out;
  }
  // Itinéraires de randonnée pédestre de la BD TOPO (IGN, WFS de la Géoplateforme) : circuits et sentiers locaux (PR…) ; quelques GR y figurent aussi.
  function hkIgnParse(j) {
    var out = [];
    (j.features || []).forEach(function (f) {
      var pr = f.properties || {}, g = f.geometry; if (!g || !/pédestre/i.test(pr.nature || '')) return;
      var top = String(pr.toponyme || ''), cls = /GRP|GR\s*®?\s*de\s*Pays/i.test(top) ? 'GRP' : /(^|\s)GR\s?\d/i.test(top) ? 'GR' : 'PR';
      var lines = g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
      var ways = lines.filter(function (l) { return l.length > 1; }).map(function (l) { return l.map(function (q) { return [q[1], q[0]]; }); });
      var m = /GR\s?\d+\w*/i.exec(top);
      if (ways.length) out.push({ id: 'i' + (pr.cleabs || out.length), cls: cls, ref: cls === 'GR' && m ? m[0].replace(/\s+/g, ' ').toUpperCase() : '', ways: ways });
    });
    return out;
  }
  // GR et GR de Pays : itinéraires OpenStreetMap listés puis téléchargés une seule fois (service Waymarked Trails, accessible depuis le navigateur).
  var WMT = 'https://hiking.waymarkedtrails.org/api/v1';
  function hkMercFrom(lat, lon) { return [lon * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) * 20037508.34 / Math.PI]; }
  function hkLatLon(x, y) { return [(2 * Math.atan(Math.exp(y / 20037508.34 * Math.PI)) - Math.PI / 2) * 180 / Math.PI, x / 20037508.34 * 180]; }
  HK.routes = {};
  function hkRoute(r) {
    if (HK.routes[r.id]) return HK.routes[r.id];
    var cls = r.group === 'NAT' ? 'GR' : 'GRP';
    return (HK.routes[r.id] = fetch(WMT + '/details/relation/' + r.id).then(function (x) { if (!x.ok) throw new Error('HTTP ' + x.status); return x.json(); }).then(function (j) {
      var ways = [];
      (function walk(o) {
        if (Array.isArray(o)) { o.forEach(walk); return; }
        if (!o || typeof o !== 'object') return;
        if (o.geometry && o.geometry.type === 'LineString' && o.geometry.coordinates.length > 1) ways.push(o.geometry.coordinates.map(function (c) { return hkLatLon(c[0], c[1]); }));
        Object.keys(o).forEach(function (k) { if (k !== 'geometry') walk(o[k]); });
      })(j);
      return ways.length ? { id: r.id, cls: cls, ref: String(r.ref || '').replace(/\s+/g, ' ').trim(), ways: ways } : null;
    }).catch(function () { delete HK.routes[r.id]; return null; }));
  }
  function hkWmt(s, w, n, e) {
    var a = hkMercFrom(s, w), b = hkMercFrom(n, e);
    return fetch(WMT + '/list/by_area?limit=200&bbox=' + [a[0], a[1], b[0], b[1]].map(Math.round).join(',')).then(function (x) { if (!x.ok) throw new Error('HTTP ' + x.status); return x.json(); }).then(function (j) {
      var sel = (j.results || []).filter(function (r) { return (r.group === 'NAT' && /^GR/i.test(r.ref || '')) || (r.group === 'REG' && /GRP|de Pays/i.test((r.name || '') + ' ' + (r.ref || ''))); });
      return Promise.all(sel.map(hkRoute)).then(function (arr) { return arr.filter(Boolean); });
    });
  }
  // Une cellule contient deux jeux de données chargés séparément : osm (GR et GR de Pays, dès le zoom 12) et ign (PR et circuits, à partir du zoom 14 pour ne pas surcharger la carte).
  var HK_IGNZ = 14;
  function hkFetchCell(ci, cj, needIgn) {
    var key = ci + ',' + cj, cell = HK.cells[key] || (HK.cells[key] = { osm: null, ign: null, osmT: 0, ignT: 0 }), now = Date.now(), jobs = [];
    var s = ci * HK_CELL, w = cj * HK_CELL, n = s + HK_CELL, e = w + HK_CELL;
    if (!cell.osm && now - cell.osmT > 60000 && !HK.pend[key + 'o']) {
      HK.pend[key + 'o'] = hkWmt(s, w, n, e).then(function (arr) { cell.osm = arr; }, function () { cell.osmT = Date.now(); }).then(function () { delete HK.pend[key + 'o']; });
      jobs.push(HK.pend[key + 'o']);
    } else if (HK.pend[key + 'o']) jobs.push(HK.pend[key + 'o']);
    if (needIgn && !cell.ign && now - cell.ignT > 60000 && !HK.pend[key + 'i']) {
      var ignUrl = GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:itineraire_autre&OUTPUTFORMAT=application/json&COUNT=2500&SRSNAME=EPSG:4326&PROPERTYNAME=nature,toponyme,cleabs,geometrie&BBOX=' +
        s.toFixed(4) + ',' + w.toFixed(4) + ',' + n.toFixed(4) + ',' + e.toFixed(4) + ',urn:ogc:def:crs:EPSG::4326';
      HK.pend[key + 'i'] = fetch(ignUrl).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) { cell.ign = hkIgnParse(j); }, function () { cell.ignT = Date.now(); }).then(function () { delete HK.pend[key + 'i']; });
      jobs.push(HK.pend[key + 'i']);
    } else if (needIgn && HK.pend[key + 'i']) jobs.push(HK.pend[key + 'i']);
    return Promise.all(jobs);
  }
  function hkCells(b) {
    var out = [];
    for (var i = Math.floor(b.getSouth() / HK_CELL); i <= Math.floor(b.getNorth() / HK_CELL); i++) for (var j = Math.floor(b.getWest() / HK_CELL); j <= Math.floor(b.getEast() / HK_CELL); j++) out.push([i, j]);
    return out.length > 12 ? [] : out;
  }
  // Dessine les sentiers déjà chargés : un seul tracé par itinéraire (léger), rose ; GR plein, GR de Pays en tirets longs, PR en pointillés. Aucune icône : seulement le nom des GR, de temps en temps.
  function hkDraw(target, bounds, zoom, lbl) {
    // épaisseur proportionnelle au zoom, comme les petites routes orange : très fine de loin, plus marquée de près
    var seen = {}, nl = 0, wt = zoom < 12.5 ? 1.2 : zoom < 14 ? 1.6 : zoom < 15 ? 2.1 : zoom < 16 ? 2.6 : 3.2;
    hkCells(bounds).forEach(function (c) {
      var cell = HK.cells[c[0] + ',' + c[1]]; if (!cell) return;
      (cell.osm || []).concat(zoom >= HK_IGNZ ? (cell.ign || []) : []).forEach(function (r) {
        var dash = r.cls === 'PR' ? '1 5' : r.cls === 'GRP' ? '9 4' : null, w1 = r.cls === 'PR' ? Math.max(1.2, wt * 0.85) : wt;
        L.polyline(r.ways, { color: '#fff', weight: w1 + 1.4, opacity: 0.6, lineCap: 'butt', interactive: false }).addTo(target);
        L.polyline(r.ways, { color: HK.colour, weight: w1, opacity: 0.95, dashArray: dash, lineCap: r.cls === 'PR' ? 'round' : 'butt', interactive: false }).addTo(target);
        if (lbl && r.ref && r.cls !== 'PR' && zoom >= 13 && !seen[r.id] && nl < 8) {
          var best = null, bl = 0;
          r.ways.forEach(function (w2) { var mid = w2[Math.floor(w2.length / 2)]; if (w2.length > bl && bounds.contains(mid)) { bl = w2.length; best = mid; } });
          if (best) { seen[r.id] = 1; nl++; L.marker(best, { interactive: false, icon: L.divIcon({ className: 'hk-lbl', html: '<span>' + esc(r.ref) + '</span>', iconSize: [0, 0] }) }).addTo(target); }
        }
      });
    });
  }
  // ---------- Points d'eau : fontaines, sources, lavoirs, points d'eau (BD TOPO, IGN) et eau potable signalée sur OpenStreetMap ----------
  var WT = { cells: {}, pend: {}, group: L.layerGroup(), ends: ['https://overpass-api.de/api/interpreter', 'https://lz4.overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'] }, WT_CELL = 0.1, WT_MINZ = 12;
  var WT_NAT_UNUSED = { 'Fontaine': ['Fontaine', 'ign'], 'Source': ['Source', 'ign'], 'Source captée': ['Source captée', 'ign'], 'Lavoir': ['Lavoir', 'ign'], 'Point d\'eau': ['Point d’eau', 'ign'], 'Point d’eau': ['Point d’eau', 'ign'], 'Abreuvoir': ['Abreuvoir', 'ign'], 'Citerne': ['Citerne', 'ign'] };
  function wtIcon(pot) {
    var c = pot ? '#1565c0' : '#6f9bc9';
    return L.divIcon({ className: 'wt-ic', iconSize: [22, 22], iconAnchor: [11, 20], html: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2.2C9 6.4 5.8 9.8 5.8 14a6.2 6.2 0 0 0 12.4 0C18.2 9.8 15 6.4 12 2.2Z" fill="' + c + '" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" paint-order="stroke"/><path d="M9.2 14.4a3 3 0 0 0 2.2 2.8" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".85"/></svg>' });
  }
  function wtCells(b) { var out = []; for (var i = Math.floor(b.getSouth() / WT_CELL); i <= Math.floor(b.getNorth() / WT_CELL); i++) for (var j = Math.floor(b.getWest() / WT_CELL); j <= Math.floor(b.getEast() / WT_CELL); j++) out.push([i, j]); return out.length > 12 ? [] : out; }
  // Une seule requête à la fois vers Overpass (les serveurs publics refusent les rafales).
  // Points d'eau potable demandés d'abord au serveur ScoutHub (il interroge OpenStreetMap et garde le résultat en mémoire) ; en secours, directement à Overpass.
  function hubEau(s, w, n, e) {
    return hubApi().then(function (api) { return fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'eau', b: [s, w, n, e] }) }); })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok || !j.el) throw new Error((j && j.error) || 'réponse vide'); return { elements: j.el }; });
  }
  var wtQ = Promise.resolve();
  function wtQueue(fn) { var r = wtQ.then(fn); wtQ = r.then(function () {}, function () {}); return r; }
  function wtFetchTimeout(url, ms, body) { var c = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (c) c.abort(); }, ms), o = { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body }; if (c) o.signal = c.signal; return fetch(url, o).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; }); }
  var wtWarned = false;
  function wtFetchCell(ci, cj) {
    var key = ci + ',' + cj, cell = WT.cells[key] || (WT.cells[key] = { pts: null, t: 0 }), now = Date.now();
    if (cell.pts || now - cell.t < 60000) return Promise.resolve();
    if (WT.pend[key]) return WT.pend[key];
    var s = ci * WT_CELL, w = cj * WT_CELL, n = s + WT_CELL, e = w + WT_CELL;
    var bb = '(' + s.toFixed(5) + ',' + w.toFixed(5) + ',' + n.toFixed(5) + ',' + e.toFixed(5) + ')';
    // eau potable seulement : fontaines à boire, robinets, sources et puits signalés potables (OpenStreetMap)
    var q = '[out:json][timeout:25];(node["amenity"="drinking_water"]' + bb + ';node["man_made"="water_tap"]["drinking_water"!="no"]' + bb + ';node["amenity"="fountain"]["drinking_water"="yes"]' + bb + ';node["natural"="spring"]["drinking_water"="yes"]' + bb + ';node["man_made"="water_well"]["drinking_water"="yes"]' + bb + ';node["amenity"="water_point"]["drinking_water"!="no"]' + bb + ';);out;';
    var lastErr = '';
    function tryEnd(k) {
      if (k >= WT.ends.length) return Promise.reject(new Error(lastErr || 'indisponible'));
      return wtFetchTimeout(WT.ends[k], 20000, 'data=' + encodeURIComponent(q)).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { if (!j || !j.elements) throw new Error('réponse vide'); return j; }).catch(function (er) { lastErr = (WT.ends[k].split('/')[2] || '') + ' : ' + (er && er.name === 'AbortError' ? 'délai dépassé' : (er && er.message) || 'erreur'); return tryEnd(k + 1); });
    }
    return (WT.pend[key] = wtQueue(function () { return hubEau(s, w, n, e).catch(function () { return tryEnd(0); }); }).then(function (j) {
      var out = [];
      (j.elements || []).forEach(function (el) {
        if (el.lat == null) return; var t = el.tags || {};
        out.push({ lat: el.lat, lon: el.lon, kind: t.amenity === 'drinking_water' ? 'Eau potable' : t.man_made === 'water_tap' ? 'Robinet d’eau' : t.amenity === 'water_point' ? 'Point d’eau' : t.natural === 'spring' ? 'Source potable' : t.man_made === 'water_well' ? 'Puits potable' : 'Fontaine', name: t.name || '', pot: true, src: 'OpenStreetMap' });
      });
      cell.pts = out;
    }).catch(function (er) {
      cell.t = Date.now();
      if (window.console) console.warn('Points d’eau :', er && er.message);
      if (!wtWarned && ovOn('water')) { wtWarned = true; toast('Points d’eau potable indisponibles pour le moment (OpenStreetMap). Nouvel essai en déplaçant la carte.'); }
    }).then(function () { delete WT.pend[key]; }));
  }
  function wtDraw(target, bounds, zoom) {
    wtCells(bounds).forEach(function (c) {
      var cell = WT.cells[c[0] + ',' + c[1]]; if (!cell || !cell.pts) return;
      cell.pts.forEach(function (p) {
        if (!bounds.contains([p.lat, p.lon])) return;
        var m = L.marker([p.lat, p.lon], { icon: wtIcon(p.pot), interactive: !target._wtPrint, keyboard: false, zIndexOffset: 700 });
        if (!target._wtPrint) m.bindTooltip('<b>' + esc(p.kind) + '</b>' + (p.name ? ' · ' + esc(p.name) : '') + '<br>' + 'Eau potable signalée sur OpenStreetMap : à vérifier sur place (panneau « eau non potable », fontaine tarie…)' + '<br><small>Source : ' + p.src + '</small>', { direction: 'top', offset: [0, -16] });
        m.addTo(target);
      });
    });
  }
  function wtRefresh() {
    WT.group.clearLayers();
    if (!S.ov.water) { if (map.hasLayer(WT.group)) map.removeLayer(WT.group); setNote('water', '', ''); return; }
    if (!map.hasLayer(WT.group)) WT.group.addTo(map);
    var z = map.getZoom(); if (z < WT_MINZ) { setNote('water', 'Zoomez un peu pour voir les points d’eau potable.', ''); return; }
    setNote('water', '', '');
    var b = map.getBounds(); wtDraw(WT.group, b, z);
    var todo = wtCells(b).filter(function (c) { var cl = WT.cells[c[0] + ',' + c[1]]; return !cl || (!cl.pts && Date.now() - cl.t > 60000); });
    if (todo.length) Promise.all(todo.map(function (c) { return wtFetchCell(c[0], c[1]); })).then(function () { if (S.ov.water && map.getZoom() >= WT_MINZ) { WT.group.clearLayers(); wtDraw(WT.group, map.getBounds(), map.getZoom()); } });
  }
  var wtTimer; map.on('moveend zoomend', function () { clearTimeout(wtTimer); wtTimer = setTimeout(wtRefresh, 350); });
  // Points d'eau potable à moins de 3 km, pour la vue avec la caméra
  function eauAutour(lat, lon) {
    var k = 0.027 / Math.cos(lat * Math.PI / 180), c = wtCells(L.latLngBounds([lat - 0.027, lon - k], [lat + 0.027, lon + k]));
    return Promise.all(c.map(function (x) { return wtFetchCell(x[0], x[1]); })).then(function () { return c.reduce(function (l, x) { var q = WT.cells[x[0] + ',' + x[1]]; return l.concat(q && q.pts || []); }, []); });
  }
  function waterDraw(m) {
    if (!S.ov.water) return Promise.resolve();
    var b = m.getBounds(), z = m.getZoom();
    return Promise.all(wtCells(b).map(function (c) { return wtFetchCell(c[0], c[1]); })).then(function () { var g = L.layerGroup(); g._wtPrint = true; wtDraw(g, b, z); g.addTo(m); });
  }
  function hkNeeds(b, z) { return hkCells(b).filter(function (c) { var cell = HK.cells[c[0] + ',' + c[1]]; return !cell || (!cell.osm && Date.now() - cell.osmT > 60000) || (z >= HK_IGNZ && !cell.ign && Date.now() - cell.ignT > 60000); }); }
  function hkRefresh() {
    HK.group.clearLayers();
    if (!ovOn('hiking')) { if (map.hasLayer(HK.group)) map.removeLayer(HK.group); return; }
    if (!map.hasLayer(HK.group)) HK.group.addTo(map);
    var z = map.getZoom(); if (z < HK_MINZ) return;
    var b = map.getBounds();
    hkDraw(HK.group, b, z, true);
    var todo = hkNeeds(b, z);
    if (todo.length) Promise.all(todo.map(function (c) { return hkFetchCell(c[0], c[1], z >= HK_IGNZ); })).then(function () { if (ovOn('hiking') && map.getZoom() >= HK_MINZ) { HK.group.clearLayers(); hkDraw(HK.group, map.getBounds(), map.getZoom(), true); } });
  }
  var hkTimer; map.on('moveend zoomend', function () { clearTimeout(hkTimer); hkTimer = setTimeout(hkRefresh, 350); });
  // Pour les documents imprimés : charge les cellules nécessaires puis dessine dans la carte du document.
  function hikeDraw(m) {
    if (!ovOn('hiking')) return Promise.resolve();
    var b = m.getBounds(), z = m.getZoom();
    return Promise.all(hkCells(b).map(function (c) { return hkFetchCell(c[0], c[1], z >= HK_IGNZ); })).then(function () { hkDraw(m, b, z, true); });
  }
  // Ce que le SCAN 25 dessine déjà : inutile (et gênant) de le superposer.
  var SCAN_HAS = { hiking: true, contour: true };
  function ovOn(k) { if (k === 'rues') return !!window.SMRues && SMRues.actif(); return !!S.ov[k] && !!LAYERS[k] && !(S.base === 'scan25' && SCAN_HAS[k]); }
  // Le fond affiché, avec son assise dessous. L'ancien fond ne part qu'une fois le nouveau dessiné.
  var fondVu = null, sousFond = null, sousCle = '';
  function poserFond(f) {
    var vieux = fondVu !== f ? fondVu : null, cle = f ? S.base + (LAYERS[S.base].scan ? JSON.stringify(SCAN25.cfg) : '') : ''; fondVu = f;
    if (f) f.bringToBack();
    if (vieux) { if (f && map.hasLayer(vieux)) { relayer(vieux, f); vieux.bringToBack(); } else { if (relayer.fin) relayer.fin(); map.removeLayer(vieux); } }
    if (cle !== sousCle) { if (sousFond) map.removeLayer(sousFond); sousCle = cle; sousFond = f ? assise(S.base) : null; if (sousFond) sousFond.addTo(map); }
    if (sousFond) sousFond.bringToBack();
  }
  var tirage = {};   // une couche dessinée sur l'appareil dont les couleurs changent : à plat comme en 3D
  function redessiner(k) { tirage[k] = (tirage[k] || 0) + 1; if (map.hasLayer(tiles[k])) tiles[k].redraw(); if (window.SM3D) SM3D.fondChange(); }
  // Le réseau revient : on redemande les fonds qui ont des carrés vides (application ouverte sans réseau), sans toucher aux autres
  window.addEventListener('online', function () {
    S25P.ok = true; S25P.fails = 0;
    setTimeout(function () {
      map.eachLayer(function (l) { if (l instanceof L.GridLayer && Object.keys(l._tiles || {}).some(function (k) { var e = l._tiles[k].el; return e.tagName === 'IMG' && e.complete && e.naturalWidth <= 1; })) l.redraw(); });
      if (window.SM3D && SM3D.actif()) redessiner(S.base);
    }, 1500);
  });
  var credits3d = [];
  function applyLayers() {
    if (S.base === 'scan25' && !SCAN25.cfg) S.base = 'plan';
    var relief = window.SM3D && SM3D.actif();
    Object.keys(LAYERS).forEach(function (k) {
      var on = LAYERS[k].base ? k === S.base : ovOn(k);
      if (k === 'hiking' || LAYERS[k].vector) on = false;   // sentiers et points d'eau sont dessinés en vectoriel
      if (relief) on = false;   // en relief, les fonds sont posés sur le terrain (js/relief3d.js)
      if (on) { if (!map.hasLayer(tiles[k])) tiles[k].addTo(map); } else if (map.hasLayer(tiles[k]) && tiles[k] !== fondVu) map.removeLayer(tiles[k]);
    });
    poserFond(relief ? null : tiles[S.base]);
    // en relief les couches Leaflet sont retirées : leurs crédits (obligatoires) restent affichés
    credits3d.forEach(function (a) { attrCtl.removeAttribution(a); });
    credits3d = !relief ? [] : Object.keys(LAYERS).filter(function (k) { return LAYERS[k].base ? k === S.base : ovOn(k); }).map(function (k) { return tiles[k] && tiles[k].options.attribution; }).filter(Boolean);
    credits3d.forEach(function (a) { attrCtl.addAttribution(a); });
    $$('#base-grid button').forEach(function (b) { b.classList.toggle('on', b.dataset.base === S.base); });
    $$('#ov-grid button').forEach(function (b) { b.classList.toggle('on', ovOn(b.dataset.ov)); b.hidden = S.base === 'scan25' && !!SCAN_HAS[b.dataset.ov]; });
    $('#ov-scan-note').hidden = S.base !== 'scan25';
    $('#layer-thumb').src = thumbUrl(S.base); if (S.base === 'scan25' && SCAN25.cfg && SCAN25.cfg.hub) s25Thumb($('#layer-thumb'));
    renderDates(); hkRefresh(); wtRefresh();
    if (window.SMCouverture) SMCouverture.panneau(ovOn('mobile'));
    if (window.SM3D) SM3D.fondChange();
    if (window.SMLumiere) SMLumiere.soleilChange();
    var nOv = OVERS.filter(ovOn).length;
    [$('#tab-badge'), $('#lb-badge')].forEach(function (b) { b.hidden = !nOv; b.textContent = '+' + nOv; });
  }
  // Panneau « Fonds et informations » : trois onglets (fond de carte / informations affichées / netteté).
  function popTab(tab) {
    $$('#pop-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === tab); });
    $$('#layer-pop .pop-sec').forEach(function (sec) { sec.hidden = sec.dataset.tab !== tab; });
    $('#data-dates').hidden = tab === 'sharp';
  }
  function thumbUrl(key) {
    if (LAYERS[key].vignette) return LAYERS[key].vignette;
    if (LAYERS[key].scan) return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150"><rect width="200" height="150" fill="#f4efdf"/><path d="M0 110C40 90 70 125 110 100S170 90 200 105V150H0Z" fill="#cfe3b3"/><path d="M20 0C40 60 20 90 60 150" stroke="#e2a24a" stroke-width="5" fill="none"/><path d="M0 40C60 30 120 70 200 40" stroke="#6fa8dc" stroke-width="3" fill="none"/><g fill="none" stroke="#b5651d" stroke-width=".8" opacity=".7"><ellipse cx="140" cy="60" rx="50" ry="22"/><ellipse cx="140" cy="60" rx="34" ry="14"/><ellipse cx="140" cy="60" rx="18" ry="7"/></g><text x="8" y="140" font-family="sans-serif" font-size="13" font-weight="700" fill="#1b2a6b">SCAN 25</text></svg>');
    var z = 10, n = 1 << z, lon = 5.72, lat = 45.19, r = lat * Math.PI / 180;
    return srcUrl(key, z, Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)).replace('{s}', 'a');
  }
  // Un seul type de travail est visible à la fois : les autres calques sont masqués.
  function applyVis() {
    Object.keys(GROUPS).forEach(function (k) {
      var on = (k === 'route' || k === 'az' ? (S.mode === 'route' || S.mode === 'az') : S.mode === k) && S.vis[k] !== false, g = GROUPS[k];
      if (on && !map.hasLayer(g)) g.addTo(map); else if (!on && map.hasLayer(g)) map.removeLayer(g);
    });
    var tOn = S.mode === 'route' || S.mode === 'az';
    if (tOn && !map.hasLayer(gTracks)) gTracks.addTo(map); else if (!tOn && map.hasLayer(gTracks)) map.removeLayer(gTracks);
  }
  function ensureVisible(k) { if (S.vis[k] === false) { S.vis[k] = true; applyVis(); renderLayerList(); } }

  map.on('moveend', function () { var c = map.getCenter(); S.view = { c: [c.lat, c.lng], z: map.getZoom() }; persist(); });

  /* ==== src/app/04-interface.js : échelle, notifications, sélection, outils, panneau, barre latérale, accueil ==== */
  // ---------- Échelle ----------
  var MPP0 = 156543.03392, PXM = 0.00026458333;
  var SCALES = [25000, 50000];                       // échelles prédéfinies de l'itinéraire et des azimuts
  var GAME_SCALES = [1000, 2000, 5000, 10000, 25000, 50000];   // le grand jeu travaille à des échelles bien plus grandes
  function scalesNow() { return S.mode === 'game' ? GAME_SCALES : SCALES; }
  function scaleAt(z, lat) { return MPP0 * Math.cos(lat * Math.PI / 180) / Math.pow(2, z) / PXM; }
  function zoomFor(sc, lat) { return Math.log(MPP0 * Math.cos(lat * Math.PI / 180) / (sc * PXM)) / Math.LN2; }
  function curScale() { var c = map.getCenter(); return scaleAt(map.getZoom(), c.lat); }
  function fit(bounds, opts) {
    if (MOB()) {   // la recherche et la fiche recouvrent la carte : on cadre entre les deux
      var p = Math.min(30, (opts && opts.padding && opts.padding[0]) || 30), bas = S.panelOpen ? $('#panel').offsetHeight : Math.min(230, ($('#mfiche') || {}).offsetHeight || 110);
      opts = Object.assign({}, opts, window.innerHeight <= 520 ? { paddingTopLeft: [S.panelOpen ? 440 : 380, 24], paddingBottomRight: [80, 24] } : { paddingTopLeft: [p, p + 60], paddingBottomRight: [p + 34, p + bas] }); delete opts.padding;
    }
    map.fitBounds(bounds, opts);
  }
  function setScale(sc, center) {
    var c = center ? L.latLng(center[0], center[1]) : map.getCenter();
    map.setView(c, Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), zoomFor(sc, c.lat))), { animate: true });
  }
  function niceScale(sc) {
    for (var i = 0; i < SCALES.length; i++) if (Math.abs(sc / SCALES[i] - 1) < 0.004) return SCALES[i];
    var step = sc < 3000 ? 10 : sc < 30000 ? 100 : sc < 300000 ? 1000 : 10000;
    return Math.round(sc / step) * step;
  }
  function updateScaleUI() {
    var sc = niceScale(curScale());
    $('#scale-val').textContent = '1 : ' + sp(sc);
    $$('#scale-list button').forEach(function (b) { b.classList.toggle('on', +b.dataset.s === sc); });
  }
  map.on('zoom move', updateScaleUI);
  map.on('zoomend', function () {
    updateScaleUI();
    { var o = wantOff(); if (o !== curOff) { curOff = o; buildTiles(); } }
  });
  $('#zoom-in').addEventListener('click', function () { map.zoomIn(); });
  $('#zoom-out').addEventListener('click', function () { map.zoomOut(); });
  var SCALE_DESC = { 1000: 'Terrain de camp, bâtiment', 2000: 'Grand terrain, domaine', 5000: 'Village, grand domaine', 10000: 'Commune', 25000: 'Secteur, vallée', 50000: 'Grande zone, massif' };
  function sizeIdea(sc) {   // ordre de grandeur : 1 cm sur la carte et surface d'une feuille A4 (zone imprimable 19 × 27,7 cm)
    var cm = sc / 100, w = sc * 0.19, h = sc * 0.277, f = function (m) { return m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km'; };
    return '1 cm = ' + f(cm) + ' · une feuille A4 ≈ ' + f(w) + ' × ' + f(h);
  }
  window.SM_sizeIdea = sizeIdea;
  function renderScaleList() { $('#scale-list').innerHTML = scalesNow().map(function (s) { return '<button data-s="' + s + '"><b>1 : ' + sp(s) + '</b>' + (SCALE_DESC[s] ? '<em>' + esc(SCALE_DESC[s]) + '</em>' : '') + '<small>' + esc(sizeIdea(s)) + '</small></button>'; }).join(''); updateScaleUI(); }
  renderScaleList(); window.SM_renderScaleList = renderScaleList;
  $('#scale-list').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setScale(+b.dataset.s); });
  $('#scale-custom').addEventListener('input', function () { var v = +this.value, n = $('#scale-idea'); if (v >= 200) { n.textContent = sizeIdea(v); n.hidden = false; } else n.hidden = true; });
  $('#scale-custom').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var v = +this.value; if (v >= 200) { setScale(v); this.value = ''; } }
  });

  // ---------- Utilitaires UI ----------
  /* Notifications : une carte apparaît (comme sur un téléphone), puis se rétrécit et rentre dans le bouton Notifications,
     où elle reste consultable (liste « Récentes »). opt : { kind: 'info'|'ok'|'warn'|'bad', action: { label, fn }, sticky: true } */
  var NHIST = NHIST || [], NUNREAD = NUNREAD || 0;   // (déclarées ainsi : une notification peut arriver avant cette ligne)
  function ntfHost() {
    var h = document.getElementById('ntf-host');
    if (!h) { h = document.createElement('div'); h.id = 'ntf-host'; h.setAttribute('aria-live', 'polite'); document.body.appendChild(h); }
    return h;
  }
  function ntfKind(msg) { return /impossible|erreur|échec|indisponible|injoignable|refus/i.test(msg) ? 'bad' : /attention|trop |manque|hors connexion/i.test(msg) ? 'warn' : /enregistr|terminé|copié|prêt|installée|de retour/i.test(msg) ? 'ok' : 'info'; }
  function ntfStow(card) {
    if (!card || card._gone) return; card._gone = true; clearTimeout(card._t);
    var bell = document.getElementById('rail-notif'), r = card.getBoundingClientRect(), b = bell && bell.getBoundingClientRect();
    var done = function () { if (card.parentNode) card.parentNode.removeChild(card); if (bell) { bell.classList.remove('ntf-pulse'); void bell.offsetWidth; bell.classList.add('ntf-pulse'); } };
    if (!b || !b.width || !card.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { card.classList.add('out'); setTimeout(done, 250); return; }
    var dx = b.left + b.width / 2 - (r.left + r.width / 2), dy = b.top + b.height / 2 - (r.top + r.height / 2);
    var a = card.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1, borderRadius: '14px' },
      { transform: 'translate(' + dx * 0.35 + 'px,' + dy * 0.35 + 'px) scale(.55)', opacity: 0.9, borderRadius: '22px', offset: 0.45 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.06)', opacity: 0.15, borderRadius: '50%' }
    ], { duration: 650, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' });
    a.onfinish = done;
  }
  function toast(msg, opt) {
    msg = String(msg == null ? '' : msg); if (!msg) return;
    opt = opt || {};
    var kind = opt.kind || ntfKind(msg), host = ntfHost();
    /* Trois niveaux : « important » (ce qui change le tracé ou demande une vérification : point sans chemin, tunnel, vol d'oiseau,
       distance dépassée…) reste affiché jusqu'à ce qu'on le ferme ; « discret » (simple information : point posé sur l'église…)
       passe vite ; le niveau normal entre les deux. */
    var level = opt.level || (opt.sticky ? 'normal' : kind === 'bad' ? 'important' : 'normal');
    if (level === 'important' && kind === 'info') kind = 'warn';
    // le même message déjà affiché : on relance simplement son minuteur
    var same = Array.prototype.filter.call(host.children, function (c) { return c._msg === msg && !c._gone; })[0];
    if (same) { clearTimeout(same._t); if (!same._sticky) same._t = setTimeout(function () { ntfStow(same); }, 4200); return; }
    NHIST.unshift({ text: msg, kind: kind, t: Date.now(), level: level }); if (NHIST.length > 40) NHIST.length = 40;
    NUNREAD++; renderNotes();
    var tel = MOB();
    if (tel && level === 'discret') return;   // sur téléphone, une simple information reste dans « Messages et alertes »
    var card = document.createElement('div'); card.className = 'ntf ntf-' + kind + ' ntf-' + level; card.setAttribute('role', level === 'important' ? 'alert' : 'status'); card._msg = msg; card._sticky = !tel && (!!opt.sticky || level === 'important');
    card.innerHTML = '<span class="ntf-ic">' + ic(kind === 'ok' ? 'check' : kind === 'info' ? 'bell' : 'alert') + '</span><span class="ntf-t">' + (level === 'important' ? '<b class="ntf-lv">À vérifier</b>' : '') + '<span></span></span>' +
      (opt.action ? '<button type="button" class="ntf-a"></button>' : '') + '<button type="button" class="ntf-x" aria-label="Ranger dans les notifications">' + ic('x') + '</button>';
    card.querySelector('.ntf-t > span').textContent = msg;
    // glisser la carte vers la droite (ou la gauche) la fait disparaître, comme sur un téléphone ; elle reste dans la liste
    (function swipe() {
      var x0 = null, y0 = 0, dx = 0, pid = null;
      card.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; pid = e.pointerId; card.style.transition = 'none'; clearTimeout(card._t); });
      card.addEventListener('pointermove', function (e) {
        if (x0 === null || e.pointerId !== pid) return; dx = e.clientX - x0;
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - y0)) { try { card.setPointerCapture(pid); } catch (er) { /* ignoré */ } e.preventDefault(); }
        card.style.transform = 'translateX(' + dx + 'px)'; card.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / 260));
      });
      function end() {
        if (x0 === null) return; x0 = null; card.style.transition = '';
        if (Math.abs(dx) > 70) { card._gone = true; clearTimeout(card._t); card.style.transform = 'translateX(' + (dx > 0 ? 420 : -420) + 'px)'; card.style.opacity = '0'; setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); }, 220); return; }
        card.style.transform = ''; card.style.opacity = '';
        if (!card._sticky) card._t = setTimeout(function () { ntfStow(card); }, 2500);
      }
      card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
    })();
    if (opt.action) { var ab = card.querySelector('.ntf-a'); ab.textContent = opt.action.label; ab.addEventListener('click', function () { ntfStow(card); opt.action.fn(); }); }
    card.querySelector('.ntf-x').addEventListener('click', function () { ntfStow(card); });
    card.addEventListener('mouseenter', function () { clearTimeout(card._t); });
    card.addEventListener('mouseleave', function () { if (!card._sticky) card._t = setTimeout(function () { ntfStow(card); }, 2000); });
    host.appendChild(card);
    requestAnimationFrame(function () { card.classList.add('in'); });
    // deux cartes au plus à l'écran, une seule sur téléphone : les plus anciennes se rangent
    var live = Array.prototype.filter.call(host.children, function (c) { return !c._gone; });
    if (live.length > (tel ? 1 : 2)) live.slice(0, live.length - (tel ? 1 : 2)).forEach(ntfStow);
    if (!card._sticky) card._t = setTimeout(function () { ntfStow(card); }, level === 'discret' ? 2200 : opt.action ? 8000 : Math.min(tel ? 5000 : 9000, 3200 + msg.length * 25));
    return card;
  }
  // Apparence des points (Réglages › Général) : épingle (par défaut), pastille numérotée ou simple point
  function applyPointStyle() { var v = DEF.points && DEF.points.style; document.body.setAttribute('data-pt', v === 'pastille' || v === 'point' ? v : 'epingle'); }
  applyPointStyle();
  function pin(label, cls, wrap) {
    return L.divIcon({ className: 'pin-wrap' + (wrap ? ' ' + wrap : ''), html: '<div class="pin ' + (cls || '') + '" data-l="' + esc(label) + '">' + esc(label) + '</div>', iconSize: [28, 28], iconAnchor: [14, 14] });
  }
  function ll(p) { return L.latLng(p[0], p[1]); }
  function fmtP(p) { return G.formatCoord('wgs', p[0], p[1]); }
  function lastPoint() { var a = S.az.pts; return a.length ? a[a.length - 1] : null; }
  function openDlg(id) { var d = $('#' + id); if (!d.open) d.showModal(); }
  $$('[data-close-dlg]').forEach(function (b) { b.addEventListener('click', function () { b.closest('dialog').close(); }); });

  // ---------- Sélection de points (carte ↔ panneau) ----------
  var SEL = null;                                    // { k: 'route'|'az'|'meas', i }
  var routeMarkers = [], azMarkers = [], measMarkers = [];
  function select(k, i, scrollRow) {
    SEL = k ? { k: k, i: i } : null;
    // Sélection depuis la carte : on quitte tout champ de saisie, pour que Suppr retire le point et non du texte.
    if (k && scrollRow) { var a = document.activeElement; if (a && /^(input|select|textarea)$/i.test(a.tagName)) a.blur(); }
    applySel(scrollRow);
  }
  function applySel(scrollRow) {
    function mark(list, k) { list.forEach(function (m, i) { var el = m.getElement && m.getElement(); if (el) el.classList.toggle('sel', !!SEL && SEL.k === k && SEL.i === i); }); }
    mark(routeMarkers, 'route'); mark(azMarkers, 'az'); mark(measMarkers, 'meas');
    var row = null;
    $$('#wps li[data-i]').forEach(function (li) { var on = !!SEL && SEL.k === 'route' && +li.dataset.i === SEL.i; li.classList.toggle('sel', on); if (on) row = li; });
    $$('#az-table tr[data-i]').forEach(function (tr) {
      var want = SEL && SEL.k === 'az' ? Math.max(1, SEL.i) : -1, on = +tr.dataset.i === want; tr.classList.toggle('sel', on); if (on) row = tr;
    });
    if (row && scrollRow && row.scrollIntoView) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function deleteSelected() {
    if (!SEL || EDITLOCK) return false;
    var k = SEL.k, i = SEL.i;
    if (k === 'route') { removeWp(i); select(S.route.wps.length ? 'route' : null, Math.min(i, S.route.wps.length - 1)); }
    else if (k === 'az') {
      var n = S.az.pts.length, closed = azClosed();
      if (closed && (i === 0 || i === n - 1)) { S.az.pts.splice(n - 1, 1); S.az.pts.splice(0, 1); } else S.az.pts.splice(i, 1);
      renderAz(); persist(); select(S.az.pts.length ? 'az' : null, Math.min(i, S.az.pts.length - 1));
    } else if (k === 'meas') { S.meas.pts.splice(i, 1); renderMeas(); persist(); select(S.meas.pts.length ? 'meas' : null, Math.min(i, S.meas.pts.length - 1)); }
    return true;
  }
  function panToIfHidden(latlng) { if (!map.getBounds().pad(-0.1).contains(latlng)) map.panTo(latlng); }

  // ---------- Outils, panneau, rail ----------
  function setTool(t) {
    if (EDITLOCK && t !== 'pan') t = 'pan';
    if (t !== 'pan') { if (window.SMRues && SMRues.actif()) SMRues.montrer(false); if (window.SMCiel && SMCiel.ouvert()) SMCiel.fermer(); }   // reprendre le tracé, c'est quitter la météo ou les photos
    RT.tool = t; AZD = ''; if (t !== 'pan' && S.voir) { S.voir = false; montrerPane(); updateRailMode(); }   // tracer, c'est entrer dans l'atelier
    var c = map.getContainer();
    c.classList.toggle('tool-draw', t !== 'pan' && t !== 'game'); c.classList.toggle('tool-pan', t === 'pan'); c.classList.toggle('tool-game', t === 'game');
    renderRouteMarkers(); renderAz(); updateHint(); updateEditUi(); syncRbar();
    if (window.SM && SM.game && SM.game.onTool) SM.game.onTool(t);
  }
  // Verrou : en mode Édition (stylo) un clic sur la carte pose un point ; verrouillé (cadenas), la carte ne fait que se déplacer.
  function updateEditUi() {
    var on = RT.tool !== 'pan';
    $$('[data-edit]').forEach(function (b) {
      b.classList.toggle('on', on);
      b.innerHTML = ic(on ? 'edit' : 'lock') + '<span>' + (on ? 'Édition' : 'Verrouillé') + '</span>';
      b.title = on ? 'Édition : un clic sur la carte pose un point. Cliquez ici pour verrouiller (la carte ne fait alors que se déplacer).' : 'Verrouillé : cliquer sur la carte ne pose rien. Cliquez ici pour modifier.';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  $$('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { setTool(RT.tool === 'pan' ? S.rail : 'pan'); }); });
  /* Barre d'outils flottante de l'itinéraire (comme celle du grand jeu) : seulement deux outils, Itinéraire (par les
     sentiers) et Azimut (ligne droite à vol d'oiseau avec azimut/distance ; remplace l'ancien outil « Droite »).
     Cliquer l'outil déjà actif (ou Échap) repasse en déplacement : pas de bouton « Déplacer » séparé, car glisser la
     carte la déplace de toute façon quel que soit l'outil actif. « Point seul » n'est plus ici (clic droit sur la
     carte, ou commande IA) pour ne garder que l'essentiel. Un 3e bouton ouvre la vue Relief 3D. */
  function segOf() { return S.route.seg === 'direct' || S.route.seg === 'az' || S.route.seg === 'spot' ? S.route.seg : 'route'; }
  function syncRbar() {
    var bar = $('#rbar'); if (!bar) return;
    var on = S.mode === 'route' && S.rail === 'route' && !VIEWER && !S.voir && !SUB;
    bar.hidden = !on; if (!on) return;
    var cur = RT.tool === 'pan' ? null : segOf() === 'az' ? 'az' : 'route';
    $$('#rbar [data-rt]').forEach(function (b) { b.classList.toggle('on', b.dataset.rt === cur); b.setAttribute('aria-pressed', b.dataset.rt === cur ? 'true' : 'false'); });
    var aim = $('#raim'); if (aim) aim.hidden = segOf() !== 'az' || RT.tool === 'pan';
    var sp = $('#spots-box'); if (sp) sp.hidden = !(S.route.spots && S.route.spots.length);
    var dn = $('#raim-decl'); if (dn) { var c = map.getCenter(), dc = G.declination(c.lat, c.lng); dn.textContent = 'Azimuts en degrés, pour une boussole (nord magnétique). Déclinaison estimée ici : ' + (dc >= 0 ? '+' : '−') + Math.abs(dc).toFixed(1).replace('.', ',') + '°, déjà comptée.'; }
  }
  $$('#rbar [data-rt]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.rt;
      var curOn = RT.tool === 'route' && (segOf() === 'az' ? 'az' : 'route') === t;
      if (curOn) { setTool('pan'); return; }
      S.route.seg = t; AZD = ''; persist();
      if (RT.tool !== 'route') setTool('route'); else { syncRbar(); updateHint(); }
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || S.mode !== 'route' || RT.tool !== 'route' || e.defaultPrevented) return;
    var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open]') || document.body.classList.contains('doc-open')) return;
    setTool('pan');
  });
  /* Ateliers : on arrive en consultation (se promener, 3D, ciel, météo, photos), et l'on change d'atelier pour tracer un itinéraire ou
     préparer un grand jeu. Le bouton est en haut à gauche : en haut du rail sur ordinateur, au début de la recherche sur téléphone.
     S.voir : consultation ; sinon l'atelier est celui du travail en cours (S.mode). Changer d'atelier n'efface rien. */
  var ATELIERS = {
    voir: { nom: 'Consulter', icone: 'eye', panneau: 'Travaux', ip: 'file', dit: 'Se promener sur la carte, en 3D, dans le ciel et la météo' },
    route: { nom: 'Itinéraire', icone: 'route', panneau: 'Parcours', ip: 'route', dit: 'Tracer par les chemins ou à la boussole' },
    game: { nom: 'Grand jeu', icone: 'flag', panneau: 'Éléments', ip: 'flag', dit: 'Placer les équipes, les bases et les zones' }
  };
  function atelier() { return S.voir ? 'voir' : S.mode === 'game' ? 'game' : 'route'; }
  function setAtelier(a) {
    showHome(false);
    fermerAteliers(); if (a === atelier()) { if (SUB) showSub(null); return; }
    if (a === 'voir') {
      if (SIM.open) simClose(true); if (window.SM && SM.game && SM.game.closeWizard) SM.game.closeWizard();
      S.voir = true; SUB = null; select(null); setTool('pan'); showSub(null); persist(); return;
    }
    if (window.SMCiel && SMCiel.ouvert()) SMCiel.fermer();
    setRail(a === 'route' && S.mode === 'az' ? 'az' : a);
    if (a === 'game' && !S.game.shapes.length && window.SM && SM.game && SM.game.wizard) SM.game.wizard();
  }
  function fermerAteliers() { var m = $('#ateliers'); if (m.hidden) return false; m.hidden = true; $$('[data-atelier-menu]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); }); return true; }
  function ouvrirAteliers(b) {
    var m = $('#ateliers'), r = b.getBoundingClientRect(), cur = atelier(); hideCtx(); closePops();
    m.innerHTML = Object.keys(ATELIERS).map(function (k) { var x = ATELIERS[k]; return '<button type="button" role="menuitemradio" aria-checked="' + (k === cur) + '" data-atelier="' + k + '"><i>' + ic(x.icone) + '</i><span><b>' + x.nom + '</b><small>' + x.dit + '</small></span></button>'; }).join('');
    m.hidden = false; b.setAttribute('aria-expanded', 'true');
    if (MOB()) { m.style.left = '12px'; m.style.top = r.bottom + 10 + 'px'; } else { m.style.left = r.right + 8 + 'px'; m.style.top = r.top + 'px'; }
    $('[aria-checked=true]', m).focus({ preventScroll: true });
  }
  $$('[data-atelier-menu]').forEach(function (b) { b.addEventListener('click', function (e) { e.stopPropagation(); if (!fermerAteliers()) ouvrirAteliers(b); }); });
  $('#ateliers').addEventListener('click', function (e) { var b = e.target.closest('[data-atelier]'); if (b) setAtelier(b.dataset.atelier); });
  $('#ateliers').addEventListener('keydown', function (e) {
    var l = $$('button', this), i = l.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); l[(i + d + l.length) % l.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermerAteliers(); $$('[data-atelier-menu]').filter(function (b) { return b.offsetParent; }).slice(0, 1).forEach(function (b) { b.focus(); }); }
  });
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('#ateliers,[data-atelier-menu]')) fermerAteliers(); }, true);
  function updateRailMode() {
    syncRbar();
    var a = ATELIERS[atelier()]; document.body.classList.toggle('voir', !!S.voir); document.body.dataset.atelier = atelier();
    $$('[data-atelier-menu]').forEach(function (b) { $('use', b).setAttribute('href', '#i-' + a.icone); var t = $('span', b); if (t) t.textContent = a.nom; b.setAttribute('aria-label', 'Atelier ' + a.nom + ' : changer d’atelier'); });
    $('#rail-mode-l').textContent = a.panneau; $('#rail-mode use').setAttribute('href', '#i-' + a.ip);
  }
  // ---------- Plein écran : la carte seule, avec ses boutons ----------
  function plein() { return document.body.classList.contains('plein'); }
  function setPlein(on) {
    var d = document, e = d.documentElement; if (on !== plein()) {
      d.body.classList.toggle('plein', on); var b = $('#plein-btn'); b.setAttribute('aria-pressed', on); b.title = on ? 'Quitter le plein écran' : 'Plein écran : la carte seule'; b.setAttribute('aria-label', on ? 'Quitter le plein écran' : 'Plein écran'); $('use', b).setAttribute('href', on ? '#i-reduire' : '#i-plein');
      if (on) { fermerAteliers(); closePops(); hideCtx(); if (MOB() && MB) mobCarte(); }
    }
    // là où le navigateur ne sait pas prendre tout l'écran (iPhone), la carte occupe au moins toute la page
    try { var p = on ? !d.fullscreenElement && e.requestFullscreen && e.requestFullscreen() : d.fullscreenElement && d.exitFullscreen(); if (p && p.catch) p.catch(function () { /* refusé : la page suffit */ }); } catch (x) { /* idem */ }
    [60, 350].forEach(function (t) { setTimeout(function () { map.invalidateSize(); }, t); });
  }
  $('#plein-btn').addEventListener('click', function () { setPlein(!plein()); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && plein()) setPlein(false); });
  $$('[data-defaire]').forEach(function (b) { b.addEventListener('click', function () { if (b.dataset.defaire === 'undo') undoAction(); else redoAction(); }); });
  var SUB = null;   // sous-panneau affiché à la place des outils : 'notif' (alertes) ou 'settings' (paramètres)
  function montrerPane() { var n = SUB || (S.voir ? 'voir' : S.rail); $$('.pane').forEach(function (p) { p.hidden = p.dataset.pane !== n; }); }
  function showSub(name) {
    SUB = name || null; if (SUB) S.panelOpen = true;
    montrerPane(); if (!SUB && S.voir) renderHome();
    $$('.rail-btn[data-rail]').forEach(function (b) { b.classList.toggle('on', b.dataset.rail === 'mode' ? !SUB : b.dataset.rail === SUB); });
    $$('[data-set]').forEach(function (d) { d.hidden = d.dataset.set !== S.mode; });
    if (SUB === 'notif') renderNotes();
    if (SUB === 'library') renderMyLayers();
    updateRailMode(); applyPanel(); updateHint();
  }
  // ----- Alertes : une liste unique (au lieu de bandeaux dans le panneau), avec un compteur sur le bouton
  var NOTES = NOTES || {};
  // Une alerte sur le tracé (tunnel, route nationale, vol d'oiseau…) qui apparaît ou change est aussi montrée tout de suite, en notification importante.
  var NOTE_LOUD = { nat: 1, off: 1, tunnel: 1 };
  function setNote(key, text, kind, action) {
    var prev = NOTES[key] && NOTES[key].text;
    if (text) NOTES[key] = { text: text, kind: kind || 'warn', action: action || null }; else delete NOTES[key];
    renderNotes();
    if (text && !prev && NOTE_LOUD[key] && !MOB()) toast(text, { kind: kind || 'warn', level: 'important' });
  }
  function hhmm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function renderNotes() {
    var ks = Object.keys(NOTES || {}), ul = $('#notes-list'), b = $('#notif-badge');
    if (SUB === 'notif' && S.panelOpen) NUNREAD = 0;
    mobFiche();   // sur téléphone, les alertes du tracé sont annoncées dans la fiche
    var n = ks.length + NUNREAD;
    if (b) { b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n); }
    if (!ul) return;
    ul.innerHTML = ks.map(function (k) { var n = NOTES[k]; return '<li class="note-' + n.kind + '">' + ic(n.kind === 'info' ? 'bell' : 'alert') + '<span>' + esc(n.text) + '</span>' + (n.action ? '<button type="button" class="btn-primary sm" data-note-act="' + esc(k) + '">' + esc(n.action.label) + '</button>' : '') + '</li>'; }).join('');
    $('#notes-empty').hidden = !!ks.length;
    var rl = $('#ntf-recent');
    if (rl) {
      rl.innerHTML = NHIST.map(function (h) { return '<li class="ntf-row ntf-' + h.kind + '"><time>' + hhmm(h.t) + '</time><span>' + esc(h.text) + '</span></li>'; }).join('');
      $('#ntf-recent-box').hidden = !NHIST.length;
    }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-note-act]'); if (a) { var n = NOTES[a.dataset.noteAct]; if (n && n.action) n.action.fn(); return; }
    if (e.target.closest('#ntf-clear')) { NHIST = []; NUNREAD = 0; renderNotes(); }
  });
  function setMode(m) {
    S.voir = false; if (m === S.mode) { updateRailMode(); return; }
    if (SIM.open) simClose(true);
    select(null);
    if (window.SM && SM.game && SM.game.leave) SM.game.leave();
    S.mode = m; renderScaleList();
    applyVis(); renderStored(); renderLayerList(); refreshProfile(); updateRailMode(); applyDock();
    if (window.SM && SM.game) SM.game.render();
    persist();
  }
  function setRail(r) {
    if (r !== 'sim' && SIM.open) simClose(true);
    if (TYPES.indexOf(r) >= 0) setMode(r);
    S.voir = false; S.rail = r; S.panelOpen = !MOB() || TYPES.indexOf(r) < 0; SUB = null;   // téléphone : on reste sur la carte, les détails s'ouvrent depuis la fiche
    montrerPane();
    $$('.rail-btn[data-rail]').forEach(function (b) { b.classList.toggle('on', b.dataset.rail === 'mode'); });
    $$('[data-set]').forEach(function (d) { d.hidden = d.dataset.set !== S.mode; });
    updateRailMode();
    applyPanel();
    setTool(TYPES.indexOf(r) >= 0 ? r : 'pan');
    if (r === 'layers') renderLayerList();
    persist();
  }
  function applyPanel() {
    $('#app').classList.toggle('nopanel', !S.panelOpen);
    mobFiche();
    setTimeout(function () { map.invalidateSize(); drawProfile(); }, 220);
  }
  function togglePanel() { S.panelOpen = !S.panelOpen; applyPanel(); persist(); }
  $$('.rail-btn[data-rail]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = b.dataset.rail;
      if (r === 'notif' || r === 'settings' || r === 'share' || r === 'library') { if (SUB === r && !S.panelOpen) { S.panelOpen = true; applyPanel(); persist(); return; } showSub(SUB === r ? null : r); return; }
      // bouton de l'application en cours : revient aux outils (ou rouvre le panneau)
      if (SUB) { showSub(null); return; }
      if (!S.panelOpen) { S.panelOpen = true; applyPanel(); persist(); return; }
      togglePanel();
    });
  });
  $('#panel-close').addEventListener('click', function () { if (MOB()) { mobCarte(); return; } S.panelOpen = false; applyPanel(); persist(); });

  // Accueil (15-accueil.js) : showHome(true) l'ouvre, showHome(false) revient à la carte
  function showHome(show) {
    if (show && VIEWER) return;
    if (show) { if (plein()) setPlein(false); closePops(); hideCtx(); map.closePopup(); if (MOB()) mobCarte(); if (window.SM && SM.settings && SM.settings.isOpen()) SM.settings.close(); }
    accMontrer(!!show);
  }
  function startType(t) { setAtelier(t); }

  function azConsigne(verbe) {
    var n = S.route.wps.length, de = azDepart(), nom = lblOf(S.route, de);
    if (n > 1 && !AZD) return 'Azimut depuis ' + nom + ' : ' + verbe + ' l’arrivée. Pour partir d’ailleurs, ' + verbe + ' d’abord le tracé.';
    return 'Azimut depuis ' + nom + ' : ' + verbe + ' l’arrivée, sur la carte ou sur le tracé.';
  }
  function hintText() {
    var r = S.rail, n = S.route.wps.length;
    if (r === 'route') {
      var sg = segOf();
      if (sg === 'spot') return 'Point seul : cliquez pour poser un repère isolé (il n’est relié à aucun chemin) · Échap : terminer.';
      if (n >= 1 && sg === 'az') return azConsigne('cliquez');
      if (n >= 1 && sg === 'direct') return 'Ligne droite : cliquez le point suivant (à vol d’oiseau) · Échap : terminer.';
      if (S.route.loop) return n === 0 ? 'Boucle : cliquez sur la carte pour poser le départ.' : 'Ajoutez des points de passage : le retour au départ est automatique.';
      if (n === 0) return 'Cliquez sur la carte pour poser le départ (A).';
      if (n === 1) return 'Cliquez pour poser l’arrivée.';
      return 'Cliquez pour prolonger (ou sur le tracé pour insérer) · clic sur A : boucle · Suppr : retirer le point choisi.';
    }
    if (r === 'az') return S.az.pts.length < 1 ? 'Cliquez pour poser le premier point.' : S.az.pts.length > 2 ? 'Cliquez pour ajouter un point · clic sur le point 1 : fermer · Suppr : retirer le point choisi.' : 'Cliquez pour ajouter un point.';
    return 'Cliquez pour poser les sommets · Suppr : retirer le point choisi.';
  }
  function updateHint() {
    var el = $('#toolhint'), r = S.rail; mobFiche();
    if (S.voir && !(window.SMRues && SMRues.actif()) || VIEWER) { el.hidden = true; return; }
    var rues = !!window.SMRues && SMRues.actif(), az = r === 'route' && RT.tool === 'route' && segOf() === 'az' && S.route.wps.length > 0;
    el.classList.toggle('is-game', r === 'game' || rues || az);   // sur ordinateur, la consigne n'apparaît que lorsqu'elle est utile
    if (rues) { el.hidden = false; $('#hint-ic').innerHTML = '<use href="#i-bonhomme"/>'; $('#hint-txt').textContent = SMRues.consigne().replace('Touchez', 'Cliquez'); $('#hint-btn').textContent = 'Terminer'; $('#hint-btn').hidden = false; return; }
    if (r === 'game' && window.SM && SM.game) {
      el.hidden = false; $('#hint-ic').innerHTML = '<use href="#i-flag"/>';
      $('#hint-txt').textContent = SM.game.hint(); $('#hint-btn').textContent = SM.game.hintBtn(); $('#hint-btn').hidden = !SM.game.hintBtn();
      return;
    }
    if (r !== 'route' && r !== 'az' && r !== 'meas') { el.hidden = true; return; }
    el.hidden = false; $('#hint-btn').hidden = false;
    $('#hint-ic').innerHTML = '<use href="#i-' + { route: 'route', az: 'compass', meas: 'ruler' }[r] + '"/>';
    if (RT.tool === 'pan') { $('#hint-txt').textContent = 'Mode déplacement : la carte se déplace sans poser de point.'; $('#hint-btn').textContent = 'Reprendre le tracé'; }
    else { $('#hint-txt').textContent = hintText(); $('#hint-btn').textContent = 'Terminer'; }
  }
  // « Créer des azimuts » : un itinéraire dont l'outil Azimut est choisi (azimuts, lignes droites et chemins se mélangent)
  $$('[data-start]').forEach(function (b) { b.addEventListener('click', function () {
    var t = b.dataset.start;
    if (t === 'az') { newProject('route'); S.route.seg = 'az'; S.route.loop = false; syncRouteUi(); setTool('route'); persist(); toast('Azimuts : cliquez le point de départ, puis chaque point suivant. Chaque tronçon affiche son azimut (degrés, boussole), son contre-azimut et sa distance.', { level: 'discret' }); return; }
    projAutosave(); newProject(t);
  }); });
  $('#home-open').addEventListener('click', function () { $('#file-gpx').click(); });
  $('.brand').addEventListener('click', function (e) { if (VIEWER) return; e.preventDefault(); showHome(true); });
  $('#proj-rows').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-a]'), li = e.target.closest('li[data-id]'); if (!b || !li) return;
    travailClic(b.dataset.a, +li.dataset.id);
  });
  function travailClic(a, id) {   // liste des travaux : la même dans le panneau et sur la page d'accueil
    var ent = projList().filter(function (x) { return x.id === id; })[0]; if (!ent) return;
    if (a === 'open') { loadProject(ent.data, ent.id); }
    else if (a === 'dl') { exportHtml(ent.data, ent.name); }
    else if (a === 'del') { if (confirm('Supprimer « ' + ent.name + ' » de ce navigateur ?')) { projStore(projList().filter(function (x) { return x.id !== id; })); renderHome(); } }
  }
  $('#wps-toggle').addEventListener('click', function () { S.wpsCollapsed = !S.wpsCollapsed; applyWpsCollapse(); persist(); });
  function applyWpsCollapse() {
    var c = !!S.wpsCollapsed;
    ['#wps', '#wps-empty', '#wps-help'].forEach(function (s) { $(s).classList.toggle('collapsed', c); });
    $('#wps-toggle').innerHTML = ic(c ? 'chev-down' : 'chev-up'); $('#wps-toggle').title = c ? 'Afficher la liste des points' : 'Réduire la liste des points';
  }
  $('#hint-btn').addEventListener('click', function () { if (window.SMRues && SMRues.actif()) { SMRues.montrer(false); return; } if (S.rail === 'game' && window.SM && SM.game) { SM.game.hintAction(); return; } setTool(RT.tool === 'pan' ? S.rail : 'pan'); });

  /* ==== src/app/05-calques.js : modèle des calques (tracé ouvert + tracés stockés), empreinte d'un tracé ==== */
  // ---------- Calques : modèle ----------
  function inGroup(t) { return S.mode === 'game' || S.mode === 'meas' ? t === S.mode : (t === 'route' || t === 'az'); }
  // empreinte d'un tracé (ses points) : sert à reconnaître deux copies du même itinéraire
  function traceSig(t, d) {
    if (!d) return '';
    var pts = t === 'route' ? (d.wps || []).map(function (w) { return [w.lat, w.lon]; }) : t === 'az' ? (d.pts || []) : null;
    if (!pts || !pts.length) return '';
    return t + ':' + pts.map(function (p) { return (+p[0]).toFixed(5) + ',' + (+p[1]).toFixed(5); }).join(';');
  }
  function isEmpty(t, d) { return t === 'route' ? !d.wps.length && !(d.spots && d.spots.length) : t === 'game' ? !d.shapes.length : !d.pts.length; }
  // Liste unifiée des calques de tracé (en cours d'édition + stockés), regroupés par type.
  function layersList(all) {
    var out = [];
    ['route', 'az', 'meas', 'game'].forEach(function (t) {
      var d = S[t];
      out.push({ type: t, id: d.id, key: t, active: true, name: d.name, color: d.color, vis: S.vis[t] !== false, data: d, res: t === 'route' ? RT.route : null, empty: isEmpty(t, d) });
    });
    S.layers.forEach(function (l) {
      out.push({ type: l.type, id: l.data.id, key: 'L' + l.data.id, active: false, name: l.data.name, color: l.data.color, vis: l.vis !== false, data: l.data, res: l.res || null, empty: false, item: l });
    });
    var order = { route: 0, az: 1, meas: 2, game: 3 };
    out.sort(function (a, b) { return order[a.type] - order[b.type] || a.id - b.id; });
    return all ? out : out.filter(function (l) { return inGroup(l.type); });   // seul le type en cours est visible
  }
  function archiveActive(t) {
    if (isEmpty(t, S[t])) return false;
    S.layers.push({ type: t, vis: S.vis[t] !== false, data: S[t], res: t === 'route' ? RT.route : null });
    return true;
  }
  function newLayer(t, opts) {
    var archived = archiveActive(t);
    if (archived || !S[t].id) {
      var n = S.layers.filter(function (l) { return l.type === t; }).length + 1;
      var prev = S[t]; S[t] = FRESH[t](prev, n);
      if (t === 'route') RT.route = null;
    }
    S.vis[t] = true; applyVis();
    if (t === 'route' && opts && opts.loop !== undefined) S.route.loop = opts.loop;
    renderType(t); setRail(t); persist();
  }
  function activate(id) {
    var l0 = S.layers.filter(function (l) { return l.data.id === id; })[0];
    if (l0 && l0.pid) { openProj(l0.pid); return; }   // un tracé de la bibliothèque affiché : on l'ouvre
    var i = -1;
    S.layers.forEach(function (l, k) { if (l.data.id === id) i = k; });
    if (i < 0) return;
    var it = S.layers.splice(i, 1)[0], t = it.type;
    archiveActive(t);
    S[t] = it.data; S.vis[t] = true; applyVis();
    RT.route = t === 'route' ? (it.res || null) : RT.route;
    if (t !== 'route') { /* rien : azimuts et mesures se redessinent depuis leurs points */ }
    select(null);
    renderType(t); setRail(t); setTool('pan'); persist();
    var b = layerBounds(t); if (b) fit(b, { padding: [70, 70], maxZoom: 17 });
  }
  function renderType(t) {
    if (t === 'route') refreshRouteView(); else if (t === 'az') renderAz(); else if (t === 'meas') renderMeas(); else if (window.SM && SM.game) SM.game.render();
    syncNames(); renderStored(); renderLayerList(); refreshProfile();
  }
  function removeLayer(key) {
    if (key === 'route') { S.route.wps = []; S.route.loop = false; RT.route = null; select(null); refreshRouteView(); }
    else if (key === 'az') { S.az.pts = []; select(null); renderAz(); }
    else if (key === 'meas') { S.meas.pts = []; select(null); renderMeas(); }
    else if (key === 'game') { S.game.shapes = []; if (window.SM && SM.game) SM.game.render(); renderLayerList(); }
    else if (key[0] === 'L') { S.layers = S.layers.filter(function (l) { return 'L' + l.data.id !== key; }); renderStored(); renderLayerList(); refreshProfile(); }
    persist();
  }
  function renameLayer(key, name) {
    name = (name || '').trim(); if (!name) return;
    var L0 = layersList().filter(function (l) { return l.key === key; })[0];
    if (L0) { L0.data.name = name; syncNames(); renderLayerList(); refreshProfile(); renderStored(); persist(); }
  }
  function syncNames() {
    $('#route-name').value = S.route.name; $('#az-name').value = S.az.name; $('#game-name').value = S.game.name;
  }
  [['route-name', 'route'], ['az-name', 'az'], ['game-name', 'game']].forEach(function (p) {
    $('#' + p[0]).addEventListener('input', function () { S[p[1]].name = this.value || ''; renderLayerList(); persist(); });
    $('#' + p[0]).addEventListener('change', function () { if (!this.value.trim()) { this.value = S[p[1]].name = 'Sans nom'; renderLayerList(); } });
  });
  $('#game-pdf').addEventListener('click', function () { openPdf(); });
  $('#az-print').addEventListener('click', function () { openPdf(); });

  // Calques stockés : dessin statique, clic = reprendre l'édition
  function renderStored() {
    gStored.clearLayers();
    S.layers.forEach(function (l) {
      if (l.vis === false || !inGroup(l.type)) return;
      var d = l.data, col = d.color, id = d.id;
      function click(e) { if (RT.tool === 'pan') { L.DomEvent.stopPropagation(e); activate(id); } }
      function ctxs(e) { L.DomEvent.stop(e); showCtx(e.originalEvent.clientX, e.originalEvent.clientY, storedMenu(id)); }
      function tip(layer) { layer.bindTooltip(esc(d.name) + ' – cliquer pour modifier', { sticky: true }); return layer; }
      if (l.type === 'route' && l.res) {
        L.polyline(l.res.line, { color: '#fff', weight: 8, opacity: 0.85, interactive: false, lineCap: 'round' }).addTo(gStored);
        tip(L.polyline(l.res.line, { color: col, weight: 4.5, opacity: 0.95, lineCap: 'round', lineJoin: 'round', className: 'stored-line' }).on('click', click).on('contextmenu', ctxs)).addTo(gStored);
        drawDirects(gStored, l.res, col, 0.9);
      }
      if (l.type === 'route') {
        d.wps.forEach(function (p, i) { L.marker([p.lat, p.lon], { icon: pin(lblOf(d, i), clsOf(d, i)), zIndexOffset: 500 }).on('click', click).on('contextmenu', ctxs).addTo(gStored); });
      } else if (l.type === 'az') {
        if (d.pts.length > 1) tip(L.polyline(d.pts, { color: col, weight: 4, dashArray: '10 6', opacity: 0.95, className: 'stored-line' }).on('click', click).on('contextmenu', ctxs)).addTo(gStored);
        d.pts.forEach(function (p, i) { L.marker(p, { icon: pin(String(i + 1), 'az'), zIndexOffset: 400 }).on('click', click).on('contextmenu', ctxs).addTo(gStored); });
      } else if (l.type === 'game') {
        if (window.SM && SM.game) SM.game.build(d, gStored, { stored: true, click: click, ctx: ctxs, tip: esc(d.name) + ' – cliquer pour modifier' });
      } else if (l.type === 'meas') {
        if (d.pts.length > 1) tip((d.mode === 'area' && d.pts.length > 2 ? L.polygon(d.pts, { color: col, weight: 3, fillColor: col, fillOpacity: 0.2, dashArray: '2 6', className: 'stored-line' }) : L.polyline(d.pts, { color: col, weight: 3, dashArray: '2 6', className: 'stored-line' })).on('click', click).on('contextmenu', ctxs)).addTo(gStored);
        d.pts.forEach(function (p) { L.circleMarker(p, { radius: 5, color: '#fff', weight: 2, fillColor: col, fillOpacity: 1, interactive: false }).addTo(gStored); });
      }
    });
  }

  /* ==== src/app/06-profil-lieux.js : altitudes, profil, noms de lieux ==== */
  // ---------- Altimétrie & profil ----------
  function lineKey(line) {
    var h = 5381, i, p; for (i = 0; i < line.length; i++) { p = line[i]; h = (h * 33 + Math.round(p[0] * 1e6)) | 0; h = (h * 33 + Math.round(p[1] * 1e6)) | 0; }   // tous les points comptent : en déplacer un seul change le profil
    return line.length + ':' + line[0].join(',') + ':' + line[line.length - 1].join(',') + ':' + h;
  }
  function fetchElev(points) {
    var chunks = [], i;
    for (i = 0; i < points.length; i += 150) chunks.push(points.slice(i, i + 150));
    return Promise.all(chunks.map(function (c) {
      var url = GP + '/altimetrie/1.0/calcul/alti/rest/elevation.json?resource=ign_rge_alti_wld&zonly=true&lon=' +
        encodeURIComponent(c.map(function (p) { return p.lon.toFixed(5); }).join('|')) + '&lat=' +
        encodeURIComponent(c.map(function (p) { return p.lat.toFixed(5); }).join('|'));
      return fetchD(url).then(function (r) { if (!r.ok) throw new Error('altitude'); return r.json(); })
        .then(function (j) { if (!j || !Array.isArray(j.elevations)) throw new Error('altitude'); return j.elevations; })
        .catch(function () { throw new Error('Altitude indisponible pour l’instant : le service de l’IGN ne répond pas.'); });
    })).then(function (parts) { return [].concat.apply([], parts); });
  }
  // Temps de marche indicatif : vitesse de Tobler selon la pente, ramenée à l'allure choisie (5 km/h à plat par défaut).
  function walkSecs(p, dist) {
    var sp = Math.max(1, S.speed || 5);
    if (!p || !p.pts || p.pts.length < 3) return dist / 1000 / sp * 3600;
    var z = p.pts.map(function (q) { return q.z; }), s = z.map(function (v, i) { return (z[Math.max(0, i - 1)] + v + z[Math.min(z.length - 1, i + 1)]) / 3; }), k = sp / 5.04, t = 0, last = 0;
    for (var i = 1; i < p.pts.length; i++) {
      var ds = Math.max(0.1, p.pts[i].d - p.pts[i - 1].d), sl = Math.max(-0.45, Math.min(0.45, (s[i] - s[i - 1]) / ds)), v = 6 * Math.exp(-3.5 * Math.abs(sl + 0.05)) * k;
      t += ds / 1000 / v * 3600; last = p.pts[i].d;
    }
    return t + Math.max(0, dist - last) / 1000 / sp * 3600;
  }
  function analyse(pts) {
    var z = pts.map(function (p) { return p.z; });
    var s = z.map(function (v, i) { var a = z[Math.max(0, i - 1)], b = z[Math.min(z.length - 1, i + 1)]; return (a + v + b) / 3; });
    var asc = 0, desc = 0, ref = s[0];
    for (var i = 1; i < s.length; i++) {
      var d = s[i] - ref;
      if (d >= 2) { asc += d; ref = s[i]; } else if (d <= -2) { desc -= d; ref = s[i]; }
    }
    var up = 0, down = 0;
    for (var j = 1; j < s.length; j++) { var dd = Math.max(1, pts[j].d - pts[j - 1].d), g = (s[j] - s[j - 1]) / dd * 100; if (g > up) up = g; if (-g > down) down = -g; }
    return { asc: asc, desc: desc, min: Math.min.apply(null, z), max: Math.max.apply(null, z), up: up, down: down };
  }
  function profileFor(line, knownEle) {
    var key = lineKey(line) + (knownEle ? 'e' : '');
    if (RT.elevCache[key]) return Promise.resolve(RT.elevCache[key]);
    var len = G.pathLength(line), n = Math.max(30, Math.min(300, Math.round(len / 40)));
    var pts = G.resample(line, n), p;
    if (knownEle && knownEle.length === line.length) {
      var cum = G.cumDist(line);
      p = Promise.resolve(pts.map(function (q) {
        var j = 0; while (j < cum.length - 1 && cum[j] < q.d) j++;
        return knownEle[j];
      }));
    } else p = fetchElev(pts);
    return p.then(function (zs) {
      // altitude manquante (hors zone, balise absente) : reliée en pente régulière entre les deux voisines connues, jamais mise à 0
      var su = []; pts.forEach(function (q, i) { var v = zs[i]; if (v != null && isFinite(v) && v > -500) { q.z = +v; su.push(i); } else q.z = null; });
      if (!su.length) throw new Error('Altitude inconnue à cet endroit.');
      pts.forEach(function (q, i) {
        if (q.z != null) return; var a = -1, b = -1; su.forEach(function (k) { if (k < i) a = k; else if (b < 0) b = k; });
        q.z = a < 0 ? pts[b].z : b < 0 ? pts[a].z : pts[a].z + (pts[b].z - pts[a].z) * (q.d - pts[a].d) / Math.max(1e-6, pts[b].d - pts[a].d);
      });
      var res = Object.assign({ pts: pts }, analyse(pts));
      RT.elevCache[key] = res; return res;
    });
  }

  var currentProfile = null;
  function sources() {
    var out = [];
    layersList().forEach(function (l) {
      if (!l.vis || l.empty) return;
      var line = l.type === 'route' ? (l.res && l.res.line) : l.type === 'az' ? l.data.pts : (l.data.mode === 'dist' ? l.data.pts : null);
      if (line && line.length > 1) out.push({ id: l.key, label: l.name, line: line, color: l.type === 'route' && l.key === 'route' ? routeColor() : l.color });
    });
    if (S.mode === 'route') S.tracks.forEach(function (t) { if (t.show !== false) out.push({ id: 't' + t.id, label: t.name, line: t.coords, ele: t.ele, color: t.color }); });
    return out;
  }
  var profToken = 0, profHas = false;
  function chip(label, val, cls) { return '<span class="chip' + (cls ? ' ' + cls : '') + '">' + label + ' <b>' + val + '</b></span>'; }
  function refreshProfile() {
    var src = sources(), sel = $('#profile-src');
    sel.innerHTML = src.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.label) + '</option>'; }).join('');
    var cur = src.filter(function (s) { return s.id === S.profileSrc; })[0] || src[0];
    $('#pempty').hidden = !!cur; $('#profile').style.display = cur ? '' : 'none';
    if (profHas !== !!cur) { profHas = !!cur; applyDock(); }   // le profil n'apparaît qu'avec un tracé d'au moins deux points
    sel.style.display = src.length > 1 ? '' : 'none';
    if (!cur) { currentProfile = null; $('#pstats').innerHTML = ''; simSync(); return; }
    sel.value = cur.id;
    var tok = ++profToken;
    $('#pstats').innerHTML = chip('', 'Calcul du profil…');
    profileFor(cur.line, cur.ele).then(function (p) {
      if (tok !== profToken) return;
      currentProfile = p; currentProfile.src = cur.id; simSync();
      var over = cur.id === 'route' && overMax();
      $('#pstats').innerHTML = chip('Distance', G.fmtDist(p.pts[p.pts.length - 1].d), over ? 'bad' : '') + chip('D+', Math.round(p.asc) + ' m') + chip('D−', Math.round(p.desc) + ' m') +
        chip('Altitude', Math.round(p.min) + ' – ' + Math.round(p.max) + ' m');
      drawProfile();
      if (cur.id === 'route') renderRouteStats();
      mobFiche();
    }).catch(function (e) {
      if (tok !== profToken) return;
      currentProfile = null; $('#pstats').innerHTML = chip('', esc(e.message || 'Profil indisponible.'), 'bad');
      $('#profile').innerHTML = '';
    });
  }
  $('#profile-src').addEventListener('change', function () { S.profileSrc = this.value; persist(); refreshProfile(); });
  $('#dock-head').addEventListener('click', function (e) { if (!e.target.closest('select')) toggleDock(); });
  function toggleDock() { S.dockOpen = !S.dockOpen; applyDock(); persist(); }
  function applyDock() {
    var d = $('#dock');
    d.hidden = !(S.mode === 'route' || S.mode === 'az' || S.mode === 'meas') || !profHas;
    $('#app').classList.toggle('wide', S.mode === 'game');          // grand jeu : panneau plus large (le profil d'altitude est masqué)
    d.classList.toggle('closed', !S.dockOpen);
    d.style.height = S.dockH + 'px';
    $('#dock-toggle').setAttribute('aria-expanded', S.dockOpen);
    setTimeout(function () { map.invalidateSize(); drawProfile(); }, 60);
  }
  (function dockResize() {
    var g = $('#dock-grip');
    g.addEventListener('pointerdown', function (e) {
      e.preventDefault(); g.setPointerCapture(e.pointerId);
      var y0 = e.clientY, h0 = $('#dock').offsetHeight;
      function mv(ev) {
        S.dockH = Math.round(Math.max(130, Math.min(window.innerHeight * 0.6, h0 + (y0 - ev.clientY))));
        $('#dock').style.height = S.dockH + 'px'; map.invalidateSize(); drawProfile();
      }
      function up() { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); persist(); }
      g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up);
    });
  })();

  function niceStep(range, n) {
    var raw = range / n, mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
  }
  // Dessine un profil dans un <svg> ; uid distingue les dégradés quand plusieurs profils coexistent.
  function renderProfileSvg(svg, p, w, h, uid, marks) {
    uid = uid || 'pg';
    var m = { l: 46, r: 14, t: 12, b: 24 }, iw = w - m.l - m.r, ih = h - m.t - m.b;
    var total = p.pts[p.pts.length - 1].d || 1;
    var lo = p.min, hi = p.max, pad = Math.max(5, (hi - lo) * 0.1);
    lo = Math.floor((lo - pad) / 10) * 10; hi = Math.ceil((hi + pad) / 10) * 10;
    var X = function (d) { return m.l + d / total * iw; }, Y = function (z) { return m.t + ih - (z - lo) / (hi - lo) * ih; };
    var ys = niceStep(hi - lo, Math.max(2, Math.floor(ih / 34))), xs = niceStep(total, Math.max(2, Math.floor(iw / 90)));
    var s = '<defs><linearGradient id="' + uid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c6a24e" stop-opacity=".6"/><stop offset="1" stop-color="#c6a24e" stop-opacity=".08"/></linearGradient></defs>';
    for (var z = Math.ceil(lo / ys) * ys; z <= hi; z += ys)
      s += '<line class="grid" x1="' + m.l + '" x2="' + (w - m.r) + '" y1="' + Y(z) + '" y2="' + Y(z) + '"/><text class="ax" x="' + (m.l - 6) + '" y="' + (Y(z) + 4) + '" text-anchor="end">' + Math.round(z) + ' m</text>';
    for (var d = 0; d <= total + 1; d += xs)
      s += '<line class="grid v" x1="' + X(d) + '" x2="' + X(d) + '" y1="' + m.t + '" y2="' + (h - m.b) + '"/><text class="ax" x="' + X(d) + '" y="' + (h - 7) + '" text-anchor="middle">' + (total >= 2000 ? (d / 1000).toFixed(xs < 1000 ? 1 : 0).replace('.', ',') + ' km' : Math.round(d) + ' m') + '</text>';
    var line = p.pts.map(function (q, i) { return (i ? 'L' : 'M') + X(q.d).toFixed(1) + ' ' + Y(q.z).toFixed(1); }).join('');
    s += '<path d="' + line + 'L' + X(total).toFixed(1) + ' ' + (m.t + ih) + 'L' + m.l + ' ' + (m.t + ih) + 'Z" fill="url(#' + uid + ')"/>';
    s += '<path d="' + line + '" fill="none" stroke="#000761" stroke-width="2" stroke-linejoin="round"/>';
    (marks || []).forEach(function (mk) {
      var x = X(Math.min(total, mk.d)), y = Y(mk.z);
      s += '<line x1="' + x + '" x2="' + x + '" y1="' + y + '" y2="' + (m.t + ih) + '" stroke="#000761" stroke-opacity=".35" stroke-dasharray="3 3"/><circle cx="' + x + '" cy="' + y + '" r="8.5" fill="' + mk.c + '" stroke="#fff" stroke-width="2"/><text x="' + x + '" y="' + (y + 3.8) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">' + esc(mk.t) + '</text>';
    });
    s += '<g class="cur" visibility="hidden"><line y1="' + m.t + '" y2="' + (h - m.b) + '"/><circle r="4.5"/></g>';
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h); svg.innerHTML = s;
    svg._geom = { m: m, iw: iw, total: total, X: X, Y: Y };
  }
  function drawProfile() {
    if (!currentProfile || !S.dockOpen) return;
    var body = $('#dock-body'), w = Math.max(280, body.clientWidth), h = Math.max(90, body.clientHeight);
    var svg = $('#profile'); svg.setAttribute('width', w); svg.setAttribute('height', h);
    renderProfileSvg(svg, currentProfile, w, h, 'pg');
  }
  window.addEventListener('resize', function () { map.invalidateSize(); drawProfile(); });
  (function bindProfileHover() {
    var svg = $('#profile'), tip = $('#ptip');
    function leave() {
      var c = svg.querySelector('.cur'); if (c) c.setAttribute('visibility', 'hidden'); tip.hidden = true; gCursor.clearLayers();
    }
    function move(ev) {
      var g = svg._geom; if (!g || !currentProfile) return;
      var rect = svg.getBoundingClientRect(), cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) - rect.left;
      var d = Math.max(0, Math.min(g.total, (cx - g.m.l) / g.iw * g.total)), pts = currentProfile.pts, i = 0;
      while (i < pts.length - 1 && pts[i + 1].d < d) i++;
      var a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
      var q = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0, z = a.z + (b.z - a.z) * q;
      var slope = b.d > a.d ? (b.z - a.z) / (b.d - a.d) * 100 : 0;
      var c = svg.querySelector('.cur'); c.setAttribute('visibility', 'visible');
      c.querySelector('line').setAttribute('x1', g.X(d)); c.querySelector('line').setAttribute('x2', g.X(d));
      c.querySelector('circle').setAttribute('cx', g.X(d)); c.querySelector('circle').setAttribute('cy', g.Y(z));
      tip.hidden = false; tip.textContent = G.fmtDist(d) + ' · ' + Math.round(z) + ' m · pente ' + slope.toFixed(0) + ' %';
      tip.style.left = Math.min(rect.width - 200, Math.max(0, cx + 10)) + 'px';
      gCursor.clearLayers();
      L.circleMarker([a.lat + (b.lat - a.lat) * q, a.lon + (b.lon - a.lon) * q], { radius: 7, color: '#fff', weight: 2, fillColor: '#c6a24e', fillOpacity: 1, interactive: false }).addTo(gCursor);
    }
    svg.addEventListener('mousemove', move); svg.addEventListener('touchmove', move, { passive: true });
    svg.addEventListener('mouseleave', leave); svg.addEventListener('touchend', leave);
  })();

  // ---------- Noms de lieux (village ou hameau) ----------
  var PLACE = {};
  function placeFor(lat, lon) {
    var key = lat.toFixed(3) + ',' + lon.toFixed(3);
    if (PLACE[key] !== undefined) return Promise.resolve(PLACE[key]);
    function q(cat) {
      return fetch(GP + '/geocodage/reverse?index=poi&limit=1&lon=' + lon.toFixed(5) + '&lat=' + lat.toFixed(5) + '&category=' + encodeURIComponent(cat))
        .then(function (r) { return r.ok ? r.json() : { features: [] }; })
        .then(function (j) { var f = (j.features || [])[0]; return f ? (arr(f.properties.toponym || f.properties.name)[0] || '') : ''; })
        .catch(function () { return ''; });
    }
    // Le hameau (lieu-dit habité) s'il est tout proche, sinon la commune.
    return Promise.all([q('lieu-dit habité'), q('commune')]).then(function (r) { PLACE[key] = r[0] || r[1] || ''; return PLACE[key]; });
  }
  function fillPlaces(d) {
    return Promise.all(d.wps.map(function (w) {
      if (w.place !== undefined) return Promise.resolve();
      return placeFor(w.lat, w.lon).then(function (n) { w.place = n; });
    })).then(function () { if (d === S.route) { renderWpList(); renderSteps(); renderRouteMarkers(); } persist(); });
  }

  /* ==== src/app/07-itineraire.js : itinéraire : points, ordre de passage, liste des étapes ==== */
  // ---------- Itinéraire : fonctions par calque ----------
  var STEP_FR = {
    depart: 'Départ', arrive: 'Arrivée', turn: 'Tourner', 'new name': 'Continuer', continue: 'Continuer', merge: 'Rejoindre',
    'on ramp': 'Prendre la bretelle', 'off ramp': 'Quitter par la bretelle', fork: 'Bifurquer', 'end of road': 'Au bout de la route',
    roundabout: 'Rond-point', rotary: 'Rond-point', 'roundabout turn': 'Au rond-point', notification: 'Continuer', 'exit roundabout': 'Sortir du rond-point', 'use lane': 'Voie'
  };
  var MOD_FR = { 'sharp left': 'franchement à gauche', left: 'à gauche', 'slight left': 'légèrement à gauche', straight: 'tout droit', 'slight right': 'légèrement à droite', right: 'à droite', 'sharp right': 'franchement à droite', uturn: 'demi-tour' };
  function stepText(st) {
    var i = st.instruction || {}, t = STEP_FR[i.type] || 'Continuer', m = MOD_FR[i.modifier] || '';
    return t + (m && i.type !== 'depart' && i.type !== 'arrive' ? ' ' + m : '');
  }
  /* L'attribut « name » de la Géoplateforme est une chaîne JSON (parfois tronquée) : on en extrait les champs par motif. */
  function stepMeta(st) {
    var n = st.attributes && st.attributes.name, o = { name: '', num: '', cls: '' };
    if (!n) return o;
    if (typeof n === 'object') { o.name = n.cpx_toponyme || n.nom_1_droite || n.nom_1_gauche || ''; o.num = n.cpx_numero || ''; o.cls = n.cpx_classement_administratif || ''; return o; }
    var s = String(n);
    function g(k) { var m = new RegExp('"' + k + '"\\s*:\\s*"([^"]*)"').exec(s); return m ? m[1].trim() : ''; }
    o.name = g('cpx_toponyme') || g('nom_1_droite') || g('nom_1_gauche');
    o.num = g('cpx_numero'); o.cls = g('cpx_classement_administratif');
    if (!o.name && s.charAt(0) !== '{' && s.indexOf('"') < 0 && s.length < 60) o.name = s;
    return o;
  }
  function stepName(st) { var m = stepMeta(st); return m.name || m.num || ''; }
  function natOf(m) { return /^N\s?\d/i.test(m.num) ? m.num.replace(/\s/g, '').toUpperCase() : /nationale/i.test(m.cls) ? 'nationale' : ''; }

  // d = données d'un calque itinéraire ; les points sont numérotés dans l'ordre de passage.
  function loopOf(d) { return !!d.loop && d.wps.length >= 3; }   // deux points ne font jamais une boucle (sinon le retour double la distance)
  function effOf(d) { return loopOf(d) ? d.wps.concat([d.wps[0]]) : d.wps; }
  function lblOf(d, i) { return i === 0 ? 'A' : (i === d.wps.length - 1 && !loopOf(d)) ? 'B' : String(i); }
  function clsOf(d, i) { return i === 0 ? 'start' : (i === d.wps.length - 1 && !loopOf(d)) ? 'end' : 'via'; }
  function titleOf(d, i) { return i === 0 ? 'Départ' : (i === d.wps.length - 1 && !loopOf(d)) ? 'Arrivée' : 'Étape ' + i; }
  function nameOf(d, i) { var w = d.wps[i]; return (w && (w.name || w.place)) || titleOf(d, i); }
  function effWps() { return effOf(S.route); }
  function overMax() { return !!(RT.route && S.route.maxOn && S.route.maxKm > 0 && RT.route.dist > S.route.maxKm * 1000); }

  var routeLine = null, routeCasing = null;
  // mode : true ou 'direct' (ligne droite), 'az' (ligne droite avec azimut), sinon par les chemins
  function addWp(p, name, idx, direct) {
    ensureVisible('route');
    var o = { lat: p[0], lon: p[1] }; if (name) o.name = name;
    var at = idx == null ? S.route.wps.length : idx;
    if (at > 0 && (direct === true || direct === 'direct' || direct === 'az')) { o.direct = true; if (direct === 'az') o.az = true; }
    S.route.wps.splice(at, 0, o);
    renderRouteMarkers(); computeRoute(); persist(); select('route', at, true);
    fillPlaces(S.route);
  }
  // Quand le pointeur est à peu près de la taille d'un village (carte assez dézoomée), le point se place au centre du village :
  // l'église la plus importante ; à défaut la mairie ; dans une ville (beaucoup d'églises), l'édifice le plus important, vers le centre.
  function poiAround(cat, lat, lon, R) {
    var centers = [[lat, lon, Math.min(500, R)]];
    if (R > 500) for (var k = 0; k < 6; k++) {
      var a = k * Math.PI / 3, dd = R - 500;
      centers.push([lat + Math.cos(a) * dd / 110540, lon + Math.sin(a) * dd / (111320 * Math.cos(lat * Math.PI / 180)), 500]);
    }
    function ask(c) {
      var circle = JSON.stringify({ type: 'Circle', coordinates: [+c[1].toFixed(6), +c[0].toFixed(6)], radius: Math.round(c[2]) });
      return fetch(GP + '/geocodage/reverse?index=poi&limit=15&category=' + encodeURIComponent(cat) + '&lon=' + c[1].toFixed(6) + '&lat=' + c[0].toFixed(6) + '&searchgeom=' + encodeURIComponent(circle))
        .then(function (x) { return x.ok ? x.json() : { features: [] }; }).then(function (j) { return j.features || []; }).catch(function () { return []; });
    }
    // d'abord le cercle central (une seule requête) ; la couronne (6 requêtes) seulement si rien n'y est trouvé : bien moins de requêtes qu'avant
    return ask(centers[0]).then(function (f0) {
      return f0.length || centers.length < 2 ? [f0] : Promise.all(centers.slice(1).map(ask)).then(function (rest) { return [f0].concat(rest); });
    }).then(function (all) {
      var seen = {}, out = [];
      all.forEach(function (fs) { fs.forEach(function (f) {
        var g = f.geometry && f.geometry.coordinates; if (!g) return;
        var key = g[0].toFixed(5) + ',' + g[1].toFixed(5); if (seen[key]) return; seen[key] = 1;
        var d = L.latLng(lat, lon).distanceTo(L.latLng(g[1], g[0])); if (d > R) return;
        out.push({ lat: g[1], lon: g[0], d: d, name: arr(f.properties.toponym || f.properties.name)[0] || '', imp: +f.properties.importance || 0 });
      }); });
      return out;
    });
  }
  function churchScore(c) {
    var n = c.name || '', s = c.imp;
    if (/cath[ée]drale|basilique|coll[ée]giale|abbatiale|abbaye|prieur/i.test(n)) s += 0.3;
    if (/chapelle|oratoire|calvaire|croix|temple|synagogue|mosqu|lourdes|grotte/i.test(n)) s -= 0.3;
    if (/[ée]glise/i.test(n)) s += 0.1;
    return s;
  }
  function villageCenter(lat, lon, R) {
    return poiAround('culte chrétien', lat, lon, R).then(function (ch) {
      ch = ch.filter(function (c) { return !/clocher/i.test(c.name); });
      if (ch.length) {
        var cx = ch.reduce(function (s, c) { return s + c.lat; }, 0) / ch.length, cy = ch.reduce(function (s, c) { return s + c.lon; }, 0) / ch.length;
        var town = ch.length >= 4;
        ch.forEach(function (c) { c.sc = churchScore(c); c.dc = L.latLng(cx, cy).distanceTo(L.latLng(c.lat, c.lon)); });
        // village : la plus importante, à égalité la plus proche du clic ; ville : la plus importante, à égalité la plus centrale.
        ch.sort(function (a, b) { return (b.sc - a.sc) || (town ? a.dc - b.dc : a.d - b.d); });
        return { p: ch[0], what: town ? 'l’édifice le plus important de la ville' : 'l’église du village' };
      }
      return poiAround('mairie', lat, lon, R).then(function (m) {
        m = m.filter(function (c) { return !/annexe/i.test(c.name); }).sort(function (a, b) { return a.d - b.d; });
        return m.length ? { p: m[0], what: 'la mairie' } : null;
      });
    });
  }
  // Placement d'un point : village / hameau / col / sommet proche, sinon chemin le plus proche ; très zoomé, le point reste où l'on clique.
  // le point se place d'abord où l'on clique et le tracé s'affiche ; la recherche du village (plusieurs requêtes) vient ensuite
  function afterRoute(fn) {
    return new Promise(function (res) { var t0 = Date.now(); (function w() { if (RT.route || S.route.wps.length < 2 || Date.now() - t0 > 5000) res(fn()); else setTimeout(w, 150); })(); });
  }
  function snapToChurch(w) {
    if (!w || S.route.snapChurch === false || w.noSnap || w.direct) return Promise.resolve();
    var mpp = 156543.03392 * Math.cos(w.lat * Math.PI / 180) / Math.pow(2, map.getZoom());
    if (mpp < 0.55) return ensureAnchor(w);                         // très zoomé : on respecte le clic, mais un point loin de tout chemin est relié en pointillés
    var R = Math.min(1250, Math.max(100, 24 * mpp)), o = { lat: w.lat, lon: w.lon };
    return villageCenter(w.lat, w.lon, R).then(function (res) {
      if (res) return { lat: res.p.lat, lon: res.p.lon, what: res.what };
      return poiAround('lieu-dit habité', w.lat, w.lon, R).then(function (h) {
        h.sort(function (x, y) { return x.d - y.d; });
        if (h.length) return { lat: h[0].lat, lon: h[0].lon, what: 'le hameau' };
        return Promise.all([poiAround('col', w.lat, w.lon, Math.min(R, 400)), poiAround('sommet', w.lat, w.lon, Math.min(R, 300))]).then(function (r) {
          var all = r[0].map(function (x) { x.k = 'le col'; return x; }).concat(r[1].map(function (x) { x.k = 'le sommet'; return x; })).sort(function (x, y) { return x.d - y.d; });
          if (all.length) return { lat: all[0].lat, lon: all[0].lon, what: all[0].k, offtrail: true };
          return nearestRoadPoint(w.lat, w.lon, Math.max(R, 150)).then(function (rd) { return rd ? { lat: rd.lat, lon: rd.lon, what: 'le chemin le plus proche' } : null; });
        });
      });
    }).then(function (res) {
      var i = S.route.wps.indexOf(w); if (i < 0) return;
      if (!res) return ensureAnchor(w);                          // rien à proximité : on vérifie au moins la distance au chemin
      if (L.latLng(w.lat, w.lon).distanceTo(L.latLng(res.lat, res.lon)) < 8) return ensureAnchor(w);
      w.orig = o; w.moved = true; w.lat = res.lat; w.lon = res.lon; w.place = undefined;
      renderRouteMarkers(); renderWpList(); computeRoute(); hSuite(); persist(); fillPlaces(S.route);
      toast('Point placé sur ' + res.what + '. Clic droit sur le point pour le remettre où vous avez cliqué.', { kind: 'info', level: 'discret' });
      if (res.offtrail) ensureAnchor(w);
    }).catch(function () {});
  }
  function restoreWp(i) {
    var w = S.route.wps[i]; if (!w || !w.orig) return;
    w.lat = w.orig.lat; w.lon = w.orig.lon; w.moved = false; w.noSnap = true; w.rescued = false; w.place = undefined; delete w.orig;
    renderRouteMarkers(); renderWpList(); computeRoute(); persist(); fillPlaces(S.route);
  }
  // ----- Ordre de passage libre : pour une boucle, on cherche l'ordre le plus court (distance à vol d'oiseau) en gardant le départ.
  function bestOrder(w, loop) {
    var n = w.length, kx = Math.cos(w[0].lat * Math.PI / 180);
    function D(a, b) { return Math.hypot((w[a].lat - w[b].lat) * 110540, (w[a].lon - w[b].lon) * 111320 * kx); }
    function len(o) { var s = 0; for (var i = 0; i + 1 < o.length; i++) s += D(o[i], o[i + 1]); if (loop) s += D(o[o.length - 1], o[0]); return s; }
    var mid = []; for (var i = 1; i < (loop ? n : n - 1); i++) mid.push(i);
    var mk = function (m) { return loop ? [0].concat(m) : [0].concat(m, [n - 1]); };
    var cur = len(mk(mid)), best = mid.slice(), bl = cur;
    if (mid.length <= 8) {
      (function perm(a, k) {
        if (k === a.length) { var l = len(mk(a)); if (l < bl - 1e-6) { bl = l; best = a.slice(); } return; }
        for (var j = k; j < a.length; j++) { var x = a[k]; a[k] = a[j]; a[j] = x; perm(a, k + 1); x = a[k]; a[k] = a[j]; a[j] = x; }
      })(mid.slice(), 0);
    } else {
      // plus proche voisin puis 2-opt jusqu'à stabilisation
      var left = mid.slice(), o = [], last = 0;
      while (left.length) { var bi = 0, bd = Infinity; left.forEach(function (c, k) { var d = D(last, c); if (d < bd) { bd = d; bi = k; } }); last = left.splice(bi, 1)[0]; o.push(last); }
      var imp = true, it = 0;
      while (imp && it++ < 50) {
        imp = false;
        for (var a = 0; a < o.length - 1; a++) for (var b = a + 1; b < o.length; b++) {
          var t2 = o.slice(0, a).concat(o.slice(a, b + 1).reverse(), o.slice(b + 1));
          if (len(mk(t2)) < len(mk(o)) - 1e-6) { o = t2; imp = true; }
        }
      }
      if (len(mk(o)) < bl) { bl = len(mk(o)); best = o; }
    }
    return { order: mk(best), gain: cur > 0 ? 1 - bl / cur : 0 };
  }
  // Points reliés entre eux en ligne droite = un seul « bloc » : l'ordre interne est figé, le bloc se place comme un seul point
  // (dans un sens ou dans l'autre), et le calcul automatique de l'ordre de passage se fait normalement pour le reste.
  function blocksOf(w, loop) {
    var bl = [], i = 0, n = w.length;
    while (i < n) { var b = [i]; while (i + 1 < n && w[i + 1].direct) { i++; b.push(i); } bl.push(b); i++; }
    return bl;
  }
  function bestBlockOrder(w, loop) {
    var bl = blocksOf(w, loop), nb = bl.length, kx = Math.cos(w[0].lat * Math.PI / 180);
    function D(a, b) { return Math.hypot((w[a].lat - w[b].lat) * 110540, (w[a].lon - w[b].lon) * 111320 * kx); }
    var fixedEnd = !loop && nb > 1;
    var mid = []; for (var i = 1; i < (fixedEnd ? nb - 1 : nb); i++) mid.push(i);
    // longueur d'une suite de blocs, orientation de chaque bloc choisie au mieux (programmation dynamique)
    function evalOrder(ord) {
      var seq = [0].concat(ord, fixedEnd ? [nb - 1] : []), INF = 1e18, prev = null, res = [];
      seq.forEach(function (bi, k) {
        var b = bl[bi], opts = (k === 0 || (fixedEnd && k === seq.length - 1)) ? [0] : [0, 1], cur = [];
        opts.forEach(function (o) {
          var entry = o ? b[b.length - 1] : b[0], exit = o ? b[0] : b[b.length - 1], inner = 0;
          for (var q = 0; q + 1 < b.length; q++) inner += D(b[q], b[q + 1]);
          var best = INF, from = -1;
          if (!prev) best = inner; else prev.forEach(function (p, pi) { var c = p.cost + D(p.exit, entry) + inner; if (c < best) { best = c; from = pi; } });
          cur.push({ o: o, cost: best, exit: exit, entry: entry, from: from });
        });
        res.push(cur); prev = cur;
      });
      var bi2 = 0, bc = INF;
      prev.forEach(function (p, i2) { var c = p.cost + (loop ? D(p.exit, bl[0][0]) : 0); if (c < bc) { bc = c; bi2 = i2; } });
      var oris = new Array(seq.length), idx = bi2;
      for (var k = seq.length - 1; k >= 0; k--) { var st = res[k][idx]; oris[k] = st.o; idx = st.from; }
      return { len: bc, seq: seq, oris: oris };
    }
    var cur = evalOrder(mid), best = cur;
    if (mid.length <= 7) {
      (function perm(a, k) {
        if (k === a.length) { var e = evalOrder(a); if (e.len < best.len - 1e-6) best = e; return; }
        for (var j = k; j < a.length; j++) { var x = a[k]; a[k] = a[j]; a[j] = x; perm(a, k + 1); x = a[k]; a[k] = a[j]; a[j] = x; }
      })(mid.slice(), 0);
    } else {
      var left = mid.slice(), o = [], last = 0;
      while (left.length) { var bi = 0, bd = Infinity; left.forEach(function (c, k) { var d = D(bl[last][bl[last].length - 1], bl[c][0]); if (d < bd) { bd = d; bi = k; } }); last = left.splice(bi, 1)[0]; o.push(last); }
      var imp = true, it = 0;
      while (imp && it++ < 40) {
        imp = false;
        for (var a = 0; a < o.length - 1; a++) for (var b2 = a + 1; b2 < o.length; b2++) {
          var t2 = o.slice(0, a).concat(o.slice(a, b2 + 1).reverse(), o.slice(b2 + 1));
          if (evalOrder(t2).len < evalOrder(o).len - 1e-6) { o = t2; imp = true; }
        }
      }
      var e2 = evalOrder(o); if (e2.len < best.len) best = e2;
    }
    var order = [], flags = [];
    best.seq.forEach(function (bi, k) { var b = bl[bi].slice(); if (best.oris[k]) b.reverse(); b.forEach(function (x, q) { order.push(x); flags.push(q > 0); }); });
    return { order: order, flags: flags, gain: cur.len > 0 ? 1 - best.len / cur.len : 0 };
  }
  function reorderFree(focus) {
    var d = S.route;
    if (d.freeOrder === false || d.wps.length < 3) return;
    var hasDirect = d.wps.some(function (x) { return x.direct; });
    var r = hasDirect ? bestBlockOrder(d.wps, loopOf(d)) : bestOrder(d.wps, loopOf(d));
    if (r.gain < 0.002) return;
    var ws = d.wps, azs = ws.map(function (x) { return !!x.az; }); d.wps = r.order.map(function (k) { return ws[k]; });
    if (r.flags) d.wps.forEach(function (x, k) {   // l'azimut suit le tronçon (porté par le plus lointain des deux points), pas le point
      if (r.flags[k]) x.direct = true; else delete x.direct;
      if (r.flags[k] && azs[Math.max(r.order[k - 1], r.order[k])]) x.az = true; else delete x.az;
    });
    renderRouteMarkers(); renderWpList(); computeRoute(); persist();
    var at = focus ? d.wps.indexOf(focus) : -1; if (at >= 0) select('route', at, true);
    toast(hasDirect ? 'Ordre de passage optimisé : les points reliés en ligne droite restent groupés.' : 'Ordre de passage optimisé : boucle la plus courte par les points choisis.');
  }
  function closeLoop() {
    if (S.route.wps.length < 3) { toast('Il faut au moins trois points pour faire une boucle : avec deux points, c’est un aller simple.', { kind: 'info' }); return; }
    if (S.route.loop) return;
    S.route.loop = true; syncRouteUi(); renderRouteMarkers(); computeRoute(); persist();
    toast('Boucle fermée : le tracé revient au point de départ.');
  }
  var routeLinks = [], spotMarkers = [];
  // Points seuls : des repères isolés (poste de secours, point de rendez-vous…), non reliés au chemin
  function addSpot(p, name) {
    ensureVisible('route'); S.route.spots = S.route.spots || [];
    if (S.route.spots.length >= 200) { toast('Deux cents points seuls au plus.', { kind: 'warn' }); return null; }
    var o = { id: nid(), lat: p[0], lon: p[1] }; if (name) o.name = String(name).slice(0, 60);
    S.route.spots.push(o); renderRouteMarkers(); persist(); return o;
  }
  function removeSpot(id) { S.route.spots = (S.route.spots || []).filter(function (x) { return x.id !== id; }); renderRouteMarkers(); persist(); }
  function renderSpots() {
    spotMarkers.forEach(function (m) { gRoute.removeLayer(m); }); spotMarkers = [];
    var sp = S.route.spots || [];
    sp.forEach(function (q, i) {
      var m = L.marker([q.lat, q.lon], { draggable: !VIEWER && !EDITLOCK, icon: pin('P' + (i + 1), 'spot'), zIndexOffset: 950 }).addTo(gRoute);
      m.bindTooltip(esc(q.name || 'Point ' + (i + 1)), { direction: 'top', offset: [0, -14] });
      m.on('dragend', function () { var c = m.getLatLng(); q.lat = c.lat; q.lng = undefined; delete q.lng; q.lon = c.lng; renderRouteMarkers(); persist(); });
      m.on('contextmenu', function (e) { L.DomEvent.stop(e); showCtx(e.originalEvent.clientX, e.originalEvent.clientY, [
        { t: 'Renommer…', i: 'edit', a: function () { var inp = $('#spots input[data-id="' + esc(q.id) + '"]'); if (inp) { showSub(null); inp.focus(); inp.select(); } } },
        { t: 'Copier les coordonnées', i: 'copy', a: function () { copyCoords([q.lat, q.lon]); } },
        { t: 'Supprimer ce point', i: 'trash', danger: true, a: function () { removeSpot(q.id); } }]); });
      spotMarkers.push(m);
    });
    var box = $('#spots-box'); if (!box) return; box.hidden = !sp.length; $('#spot-count').textContent = sp.length ? '(' + sp.length + ')' : '';
    $('#spots').innerHTML = sp.map(function (q, i) {
      return '<li><span class="badge via spot">P' + (i + 1) + '</span><div class="wp-main"><input class="wp-name" data-id="' + q.id + '" value="' + esc(q.name || '') + '" placeholder="Point ' + (i + 1) + '" aria-label="Nom du point seul"><small>' + esc(fmtP([q.lat, q.lon])) + '</small></div><button class="ibtn danger" data-del="' + esc(q.id) + '" title="Retirer ce point" aria-label="Retirer">' + ic('x') + '</button></li>';
    }).join('');
  }
  (function spotEvents() {
    var ul = $('#spots'); if (!ul) return;
    ul.addEventListener('input', function (e) { var i = e.target.closest('.wp-name'); if (!i) return; var q = (S.route.spots || []).filter(function (x) { return String(x.id) === i.dataset.id; })[0]; if (q) { if (i.value.trim()) q.name = i.value.trim().slice(0, 60); else delete q.name; persist(); } });
    ul.addEventListener('click', function (e) { var d = e.target.closest('[data-del]'); if (d) removeSpot(+d.dataset.del); });
  })();
  var rendreApres = false;
  function renderRouteMarkers() {
    // un point est tenu (doigt ou souris) : redessiner maintenant le ferait lâcher. On attend qu'il soit posé.
    if (routeMarkers.some(function (m) { return m.dragging && m.dragging._draggable && m.dragging._draggable === L.Draggable._dragging; })) {
      if (!rendreApres) { rendreApres = true; window.addEventListener('pointerup', function () { setTimeout(function () { rendreApres = false; renderRouteMarkers(); }, 30); }, { once: true, capture: true }); }
      return;
    }
    renderSpots(); renderMask();
    routeMarkers.forEach(function (m) { gRoute.removeLayer(m); }); routeMarkers = [];
    routeLinks.forEach(function (l) { gRoute.removeLayer(l); }); routeLinks = [];
    // tronçons en azimut : azimut magnétique et distance au milieu du tronçon
    var ew0 = RT.route ? [] : effWps();
    ew0.forEach(function (q, k) {
      if (!k || !q.az || (k === ew0.length - 1 && loopOf(S.route) && q === S.route.wps[0])) return;
      var a = [ew0[k - 1].lat, ew0[k - 1].lon], b = [q.lat, q.lon], m = G.magAz(a, b);
      routeLinks.push(L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { interactive: false, icon: L.divIcon({ className: 'az-label', html: '<span>' + m.az + '° · ' + G.fmtDist(m.dist) + '</span>', iconSize: [0, 0] }) }).addTo(gRoute));
    });
    S.route.wps.forEach(function (q) { if (q.anchor) { var ln = L.polyline([[q.lat, q.lon], [q.anchor.lat, q.anchor.lon]], { color: S.route.color, weight: 3, opacity: 0.95, dashArray: '2 7', lineCap: 'round', interactive: false }).addTo(gRoute); routeLinks.push(ln); } });
    var d = S.route, w = d.wps, closable = RT.tool === 'route' && segOf() !== 'az' && w.length >= 3 && !d.loop;
    w.forEach(function (p, i) {
      var m = L.marker([p.lat, p.lon], { draggable: !VIEWER && !EDITLOCK, icon: pin(lblOf(d, i), clsOf(d, i), i === 0 && closable ? 'closable' : ''), zIndexOffset: 1000 }).addTo(gRoute);
      m.bindTooltip(i === 0 && closable ? 'Cliquer pour fermer la boucle' : esc(nameOf(d, i)), { direction: 'top', offset: [0, -14] });
      m.on('dragstart', function () { select('route', i, true); });
      m.on('dragend', function () {
        var q = m.getLatLng(), old = S.route.wps[i]; S.route.wps[i] = { lat: q.lat, lon: q.lng, name: old.name };
        if (old.direct) S.route.wps[i].direct = true;                      // un point déplacé reste en ligne droite (ou en azimut)
        if (old.az) S.route.wps[i].az = true;
        renderWpList(); computeRoute(); persist(); fillPlaces(S.route); ensureAnchor(S.route.wps[i]); reorderFree(S.route.wps[i]);
      });
      m.on('click', function () { if (RT.tool === 'route' && segOf() === 'az') { azTouche([p.lat, p.lon], i, true); return; } if (i === 0 && closable) closeLoop(); select('route', i, true); });
      m.on('contextmenu', function (e) { L.DomEvent.stop(e); select('route', i, true); showCtx(e.originalEvent.clientX, e.originalEvent.clientY, routePtMenu(i)); });
      routeMarkers.push(m);
    });
    renderWpList(); applySel();
  }
  // façon de rejoindre le point i depuis le précédent, telle qu'affichée dans la liste
  function legNote(w, i) {
    var p = w[i], q = w[i - 1]; if (!p || !q) return '';
    if (p.az) { var m = G.magAz([q.lat, q.lon], [p.lat, p.lon]); return ' · azimut ' + m.az + '° (contre ' + m.back + '°) · ' + G.fmtDist(m.dist); }
    return p.direct ? ' · en ligne droite' : '';
  }
  function renderWpList() {
    var d = S.route, w = d.wps, loop = loopOf(d);
    $('#wps-empty').hidden = w.length > 0;
    $('#wp-count').textContent = w.length ? '(' + w.length + ')' : '';
    $('#wps').innerHTML = w.map(function (p, i) {
      return '<li data-i="' + i + '"><span class="grip" draggable="true" title="Glisser pour changer l’ordre de passage">' + ic('grip') + '</span><span class="badge ' + clsOf(d, i) + '">' + lblOf(d, i) + '</span><div class="wp-main"><input class="wp-name" data-i="' + i + '" value="' + esc(p.name || p.place || '') + '" placeholder="' + esc(titleOf(d, i)) + '" aria-label="Nom du point (village ou hameau par défaut)">' +
        '<small>' + esc(titleOf(d, i)) + (p.place && p.name && p.name !== p.place ? ' · près de ' + esc(p.place) : '') + (i > 0 ? legNote(w, i) : '') + ' · ' + esc(fmtP([p.lat, p.lon])) + '</small></div><button class="ibtn danger" data-del="' + i + '" title="Retirer ce point (Suppr)" aria-label="Retirer">' + ic('x') + '</button></li>';
    }).join('') + (loop ? '<li class="ret"><span class="badge start">A</span><span>Arrivée : retour au départ</span></li>' : '');
    applySel();
  }
  (function wpListEvents() {
    var ul = $('#wps'), dragFrom = -1;
    ul.addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (del) { removeWp(+del.dataset.del); return; }
      var li = e.target.closest('li[data-i]'); if (!li) return;
      var i = +li.dataset.i; select('route', i); var w = S.route.wps[i]; if (w) panToIfHidden(L.latLng(w.lat, w.lon));
    });
    ul.addEventListener('input', function (e) {
      var inp = e.target.closest('.wp-name'); if (!inp) return;
      var o = S.route.wps[+inp.dataset.i]; if (!o) return;
      if (inp.value.trim() && inp.value.trim() !== o.place) o.name = inp.value.trim(); else delete o.name;
      persist();
    });
    ul.addEventListener('focusin', function (e) { var li = e.target.closest('li[data-i]'); if (li && e.target.matches('.wp-name')) select('route', +li.dataset.i); });
    ul.addEventListener('dragstart', function (e) {
      var g = e.target.closest('.grip'); if (!g) { e.preventDefault(); return; }
      var li = g.closest('li'); dragFrom = +li.dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFrom));
      if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(li, 12, 12);
      li.classList.add('dragging');
    });
    ul.addEventListener('dragover', function (e) {
      var li = e.target.closest('li[data-i]'); if (!li || dragFrom < 0) return;
      e.preventDefault(); $$('#wps li').forEach(function (x) { x.classList.toggle('drop', x === li); });
    });
    ul.addEventListener('drop', function (e) {
      var li = e.target.closest('li[data-i]'); if (!li || dragFrom < 0) return;
      e.preventDefault(); var to = +li.dataset.i, from = dragFrom; dragFrom = -1;
      if (from !== to) moveWp(from, to);
    });
    ul.addEventListener('dragend', function () { dragFrom = -1; $$('#wps li').forEach(function (x) { x.classList.remove('dragging', 'drop'); }); });
  })();
  function moveWp(from, to) {
    var w = S.route.wps, x = w.splice(from, 1)[0]; w.splice(to, 0, x); normDirect();
    renderRouteMarkers(); computeRoute(); persist(); select('route', to, true);
    toast('Ordre de passage modifié : les points sont renumérotés.');
  }
  function normDirect() { var w = S.route.wps; if (w[0]) { delete w[0].direct; delete w[0].az; } }
  function removeWp(i) { S.route.wps.splice(i, 1); normDirect(); if (SEL && SEL.k === 'route') SEL = null; renderRouteMarkers(); computeRoute(); persist(); }
  function reverseRoute() {
    var w = S.route.wps; if (w.length < 2) { toast('Posez au moins deux points pour inverser le sens.'); return; }
    var n0 = w.length, fl = w.map(function (x) { return x.direct ? (x.az ? 'az' : 'direct') : ''; }), lp = loopOf(S.route);
    S.route.wps = lp ? [w[0]].concat(w.slice(1).reverse()) : w.reverse();
    S.route.wps.forEach(function (x, k) { var f = k < 1 ? '' : lp ? (k >= 2 && fl[n0 - k + 1]) : fl[n0 - k]; if (f) x.direct = true; else delete x.direct; if (f === 'az') x.az = true; else delete x.az; });
    select(null); renderRouteMarkers(); computeRoute(); persist();
    toast('Sens du parcours inversé.');
  }
  $('#route-undo').addEventListener('click', function () { if (S.route.wps.length) removeWp(S.route.wps.length - 1); });
  $('#route-clear').addEventListener('click', function () { S.route.wps = []; select(null); renderRouteMarkers(); computeRoute(); persist(); });
  $('#route-reverse').addEventListener('click', reverseRoute);
  $$('#route-mode button').forEach(function (b) {
    b.addEventListener('click', function () { S.route.loop = b.dataset.v === 'loop'; syncRouteUi(); renderRouteMarkers(); computeRoute(); persist(); });
  });
  $('#route-opt').addEventListener('change', function () { S.route.opt = this.value; computeRoute(); persist(); });
  $('#speed').addEventListener('input', function () { S.speed = Math.max(1, +this.value || 5); renderRouteStats(); persist(); });
  $('#opt-motorway').addEventListener('change', function () { S.route.avoidMotorway = this.checked; computeRoute(); persist(); });
  $('#opt-free').addEventListener('change', function () { S.route.freeOrder = this.checked; if (this.checked) reorderFree(null); persist(); });
  $('#opt-church').addEventListener('change', function () { S.route.snapChurch = this.checked; persist(); });
  $('#opt-noback').addEventListener('change', function () { S.route.noBack = this.checked; computeRoute(); persist(); });
  $('#opt-national').addEventListener('change', function () { S.route.flagNat = this.checked; renderNatWarn(); persist(); });
  $('#max-on').addEventListener('change', function () { S.route.maxOn = this.checked; syncRouteUi(); onMaxChange(); persist(); });
  $('#max-km').addEventListener('input', function () { S.route.maxKm = Math.max(0, +this.value || 0); onMaxChange(); persist(); });
  $('#route-pdf').addEventListener('click', function () { openPdf(); });
  function onMaxChange() { restyleRoute(); renderRouteStats(); renderGauge(); refreshProfile(); }
  /* Épreuve « sans carte » : la carte est masquée sous la zone des azimuts (ou entièrement) pour qu'on se guide à la boussole
     et non en suivant les routes. Le masque se voit à l'écran et se dessine aussi sur les cartes imprimées. */
  function maskBounds(d) {
    var w = d.wps || [], pts = [];
    w.forEach(function (p, i) { if (p.az && i > 0) { pts.push([w[i - 1].lat, w[i - 1].lon]); pts.push([p.lat, p.lon]); } });
    if (!pts.length) pts = w.map(function (p) { return [p.lat, p.lon]; });
    if (!pts.length) return null;
    // marge large (au moins ~450 m tout autour) : aucune route ni aucun chemin proche de la zone ne doit rester visible pour guider à vue
    var b = L.latLngBounds(pts).pad(0.4);
    return L.latLngBounds([b.getSouth() - 0.004, b.getWest() - 0.006], [b.getNorth() + 0.004, b.getEast() + 0.006]);
  }
  function maskFor(d, m) {
    var mode = d && d.mask; if (mode !== 'zone' && mode !== 'all') return null;
    var b = mode === 'all' ? L.latLngBounds([-85, -180], [85, 180]) : maskBounds(d); if (!b) return null;
    if (!m.getPane('maskPane')) { var pn = m.createPane('maskPane'); pn.style.zIndex = 250; pn.style.pointerEvents = 'none'; }
    var g = L.layerGroup();
    L.rectangle(b, { pane: 'maskPane', stroke: true, color: '#8a7a4a', weight: 2, dashArray: '8 6', fillColor: '#efe9d6', fillOpacity: 1, interactive: false }).addTo(g);
    if (mode === 'zone') { var c = b.getCenter(); L.marker([b.getNorth(), c.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'mask-lbl', html: '<span>Zone sans carte : à la boussole</span>', iconSize: [0, 0] }) }).addTo(g); }
    return g;
  }
  var maskLayer = null;
  function renderMask() {
    if (maskLayer) { gRoute.removeLayer(maskLayer); maskLayer = null; }
    maskLayer = maskFor(S.route, map); if (maskLayer) maskLayer.addTo(gRoute);
  }
  $('#route-mask').addEventListener('change', function () { S.route.mask = this.value; renderMask(); persist(); });
  function syncRouteUi() {
    $('#route-mask').value = S.route.mask === 'zone' || S.route.mask === 'all' ? S.route.mask : 'off';
    $$('#route-mode button').forEach(function (b) { b.classList.toggle('on', (b.dataset.v === 'loop') === !!S.route.loop); });
    $('#route-opt').value = S.route.opt; $('#speed').value = S.speed;
    $('#opt-motorway').checked = !!S.route.avoidMotorway; $('#opt-national').checked = !!S.route.flagNat; $('#opt-noback').checked = S.route.noBack !== false; $('#opt-church').checked = S.route.snapChurch !== false; $('#opt-free').checked = S.route.freeOrder !== false;
    $('#max-on').checked = !!S.route.maxOn; $('#max-km').value = S.route.maxKm; $('#max-km').disabled = !S.route.maxOn;
    syncNames();
  }
  function setRouteStatus(msg, err) { var el = $('#route-status'); el.textContent = msg || ''; el.className = 'status' + (err ? ' error' : ''); setNote('err', err ? msg : '', 'bad'); }
  function routeColor() { return overMax() ? '#c0262d' : S.route.color; }
  function restyleRoute() { if (routeLine) routeLine.setStyle({ color: routeColor() }); }
  // Tronçons à vol d'oiseau : le tracé plein est recouvert de blanc puis redessiné en pointillés, avec l'azimut et la distance au milieu.
  function drawDirects(group, res, col, scale) {
    var out = []; scale = scale || 1;
    (res && res.directs || []).forEach(function (u) {
      var a = res.line[u.from], b = res.line[u.to]; if (!a || !b) return;
      var seg = res.line.slice(u.from, u.to + 1), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = G.haversine(a, b), brg = G.bearing(a, b);
      out.push(L.polyline(seg, { color: '#fff', weight: 10 * scale, opacity: 1, lineCap: 'butt', interactive: false }).addTo(group));
      out.push(L.polyline(seg, { color: '#fff', weight: 8 * scale, opacity: .9, lineCap: 'round', interactive: false }).addTo(group));
      out.push(L.polyline(seg, { color: col, weight: 5 * scale, opacity: 1, dashArray: (1 * scale) + ' ' + (7 * scale), lineCap: 'round', interactive: false }).addTo(group));
      out.push(L.marker(mid, { interactive: false, keyboard: false, zIndexOffset: 900, icon: L.divIcon({ className: 'direct-lbl', iconSize: [0, 0], html: u.az ? (function (m) { return '<span class="is-az" style="--c:' + col + '" title="Azimut à la boussole ' + m.az + '° (contre-azimut ' + m.back + '°), ' + G.fmtDist(m.dist) + '">' + m.az + '° · ' + G.fmtDist(m.dist) + '</span>'; })(G.magAz(a, b))
        : '<span style="--c:' + col + '" title="En ligne droite : ' + G.fmtDist(d) + '">' + Math.round(((brg % 360) + 360) % 360) + '°</span>' }) }).addTo(group));
    });
    return out;
  }
  var directLayers = [];
  function clearRouteLines() {
    directLayers.forEach(function (l) { gRoute.removeLayer(l); }); directLayers = [];
    if (routeLine) { gRoute.removeLayer(routeLine); routeLine = null; }
    if (routeCasing) { gRoute.removeLayer(routeCasing); routeCasing = null; }
    if (backLine) { gRoute.removeLayer(backLine); backLine = null; }
  }
  // Redessine le calque itinéraire en cours d'édition (après activation d'un calque, par exemple).
  function refreshRouteView() {
    clearTimeout(routeTimer); if (RT.routeCtl) RT.routeCtl.abort();
    clearRouteLines(); syncRouteUi(); renderRouteMarkers();
    if (RT.route && RT.route.line) { drawRoute(); renderSteps(); renderRouteStats(); renderGauge(); renderNatWarn(); setRouteStatus(''); refreshProfile(); loadNature(); }
    else computeRoute();
    fillPlaces(S.route);
  }

  var routeTimer, backLine = null, legCache = {}, legQueue = [], legBusy = 0;
  function computeRoute() {
    clearTimeout(routeTimer);
    clearRouteLines();
    RT.route = null; if ($('#nature-box')) $('#nature-box').hidden = true; renderRouteStats(); renderGauge(); renderNatWarn(); $('#steps-box').hidden = true; renderLayerList(); renderStored();
    if (RT.routeCtl) RT.routeCtl.abort();
    var w = effWps();
    if (w.length < 2) {
      setRouteStatus(S.route.wps.length === 1 ? (S.route.loop ? 'Posez au moins deux autres points pour former la boucle.' : 'Posez l’arrivée sur la carte.') : (S.route.wps.length === 2 && S.route.loop ? 'Boucle : posez un troisième point. Avec deux points, l’itinéraire est un aller simple.' : ''));
      refreshProfile(); return;
    }
    setRouteStatus('Calcul de l’itinéraire…');
    var tag = S.route.id, tok = RT.rtTok = (RT.rtTok || 0) + 1;
    routeTimer = setTimeout(function () {
      var jobs = []; w.forEach(function (_, i) { if (i + 1 < w.length) jobs.push((isDir(w, i + 1) || navigator.onLine === false ? Promise.resolve(directLeg(w[i], w[i + 1])) : legFrom(w[i], w[i + 1])).catch(function (e) { e.leg = i; throw e; })); });
      Promise.all(jobs).then(function (legs) {
        if (tag !== S.route.id || tok !== RT.rtTok) return;
        RT.offlineRoute = navigator.onLine === false;
        var first = !RT.route;
        showRoute(assemble(legs), first);
        if (S.route.noBack) improveBack(legs, w, tok, tag);
      }).catch(function (e) {
        if (tok !== RT.rtTok) return;
        if (e && e.leg != null && /no path|Erreur 4|introuvable|impossible/i.test(e.message || '') && rescueLeg(e.leg, w, tok)) return;
        var loin = /no path|Erreur 4|introuvable|impossible/i.test((e && e.message) || '');
        var emsg = loin ? 'Itinéraire impossible : aucun chemin ne relie ces points. Rapprochez-les d’une route ou d’un chemin.' : 'Itinéraire impossible pour l’instant : le service de calcul de l’IGN ne répond pas. Réessayez dans un moment, ou reliez les points en ligne droite.';
        setRouteStatus(emsg, true); toast(emsg);
        refreshProfile();
      });
    }, 250);
  }
  // Placer le point suivant par azimut (degrés, boussole) et distance, depuis le point choisi (sinon le dernier)
  $('#raim-add').addEventListener('click', function () {
    var w = S.route.wps, az = parseFloat(String($('#raim-az').value).replace(',', '.')), d = parseFloat(String($('#raim-d').value).replace(',', '.'));
    if (!w.length) { toast('Posez d’abord le point de départ sur la carte.', { kind: 'warn' }); return; }
    if (!isFinite(az) || az < 0 || az > 360) { toast('Azimut : un nombre de degrés entre 0 et 360.', { kind: 'warn' }); return; }
    if (!isFinite(d) || d <= 0 || d > 50000) { toast('Distance : un nombre de mètres (jusqu’à 50 km).', { kind: 'warn' }); return; }
    var de = azDepart(), p = G.fromMagAz([w[de].lat, w[de].lon], az % 360, d);
    addWp(p, null, de + 1, 'az'); AZD = 'suite'; updateHint(); $('#raim-d').value = ''; $('#raim-d').focus();
    panToIfHidden(L.latLng(p[0], p[1]));
  });
  $('#raim-d').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); $('#raim-add').click(); } });

  /* ==== src/app/08-calcul-itineraire.js : calcul de l'itinéraire par tronçons (Géoplateforme), secours, alertes ==== */
  // ----- Calcul par tronçons (un appel par couple de repères) : aucun nombre maximal d'étapes, et un seul tronçon à recalculer quand on déplace un point.
  // ----- Secours : un point tombé au milieu d'un champ (ou loin de tout chemin) est ramené sur le village ou hameau à moins de 100 m, sinon sur le chemin le plus proche.
  // Demande avec un délai : un service qui ne répond plus ne doit jamais bloquer les demandes suivantes
  function fetchD(url, ms) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 15000);
    return fetch(url, { signal: ctl.signal }).then(function (r) { return r.text().then(function (x) { clearTimeout(t); return { ok: r.ok, status: r.status, json: function () { return Promise.resolve().then(function () { return JSON.parse(x); }); } }; }); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }
  function nearestRoadPoint(lat, lon, radius) {
    radius = radius || 400;
    var url = GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:troncon_de_route&OUTPUTFORMAT=application/json&COUNT=' + (radius > 600 ? 250 : 60) + '&CQL_FILTER=' +
      encodeURIComponent('DWITHIN(geometrie,POINT(' + lat.toFixed(6) + ' ' + lon.toFixed(6) + '),' + radius + ',meters)');
    return fetchD(url).then(function (r) { return r.ok ? r.json() : { features: [] }; }).then(function (j) {
      var best = null, bd = Infinity, here = L.latLng(lat, lon);
      (j.features || []).forEach(function (f) {
        var g = f.geometry; if (!g) return;
        var lines = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates];
        lines.forEach(function (ln) { for (var i = 0; i < ln.length; i++) {
          var a = ln[i], b = ln[Math.min(i + 1, ln.length - 1)];
          for (var s = 0; s <= 4; s++) {   // points intermédiaires sur chaque segment
            var q = [a[0] + (b[0] - a[0]) * s / 4, a[1] + (b[1] - a[1]) * s / 4], d = here.distanceTo(L.latLng(q[1], q[0]));
            if (d < bd) { bd = d; best = q; }
          }
        } });
      });
      return best ? { lat: best[1], lon: best[0], d: bd } : null;
    }).catch(function () { return null; });
  }
  // Chemin le plus proche, en élargissant la recherche (150 m, 600 m, 2,5 km) : utile en montagne, pour un pic ou un col loin de tout sentier.
  function nearestRoadLadder(lat, lon) {
    return nearestRoadPoint(lat, lon, 150).then(function (r) { return r || nearestRoadPoint(lat, lon, 600); }).then(function (r) { return r || nearestRoadPoint(lat, lon, 2500); });
  }
  // Un point hors sentier (pic, col…) reste exactement où il est ; il est relié en pointillés au chemin le plus proche, qui sert au calcul de l'itinéraire.
  function ensureAnchor(w) {
    if (!w || w.noAnchor || w.direct) return Promise.resolve();
    return nearestRoadLadder(w.lat, w.lon).then(function (r) {
      var i = S.route.wps.indexOf(w); if (i < 0) return;
      if (!r) { setRouteStatus('Aucun chemin trouvé à moins de 2,5 km de « ' + nameOf(S.route, i) + ' » : impossible de le relier à l’itinéraire.', true); toast('Je n’arrive pas à trouver de chemin proche de ce point.'); return; }
      if (r.d <= 40) { if (w.anchor) { delete w.anchor; renderRouteMarkers(); computeRoute(); persist(); } return; }
      w.anchor = { lat: r.lat, lon: r.lon, d: Math.round(r.d) };
      renderRouteMarkers(); renderWpList(); computeRoute(); persist();
      toast('Point hors sentier : il est relié à vol d’oiseau (pointillés) au chemin le plus proche, à ' + G.fmtDist(r.d) + '.', { kind: 'warn', level: 'important' });
    });
  }
  function snapPoint(w) {
    return villageCenter(w.lat, w.lon, 100).then(function (v) {
      if (v) return { lat: v.p.lat, lon: v.p.lon, what: v.what === 'la mairie' ? 'la mairie du village' : 'l’église du village' };
      return poiAround('lieu-dit habité', w.lat, w.lon, 100).then(function (h) {
        h.sort(function (a, b) { return a.d - b.d; });
        if (h.length) return { lat: h[0].lat, lon: h[0].lon, what: 'le hameau' };
        return nearestRoadLadder(w.lat, w.lon).then(function (r) { return r ? (r.d <= 150 ? { lat: r.lat, lon: r.lon, what: 'le chemin le plus proche' } : { anchor: { lat: r.lat, lon: r.lon, d: Math.round(r.d) }, what: 'le chemin le plus proche (relié en pointillés)' }) : null; });
      });
    });
  }
  function rescueLeg(i, w, tok) {
    var cands = [w[i], w[i + 1]].filter(function (x, k, a) { return x && !x.rescued && a.indexOf(x) === k; });
    cands = cands.filter(function (x) { return !x.direct; });
    if (!cands.length) return false;
    cands.forEach(function (x) { x.rescued = true; });
    setRouteStatus('Aucun chemin trouvé : recherche du village ou du chemin le plus proche…'); toast('Je n’arrive pas à relier ce point : je cherche le chemin le plus proche.');
    Promise.all(cands.map(snapPoint)).then(function (rs) {
      if (tok !== RT.rtTok) return;
      var moved = [];
      rs.forEach(function (r, k) { if (r) { var x = cands[k]; if (r.anchor) { x.anchor = r.anchor; moved.push(r.what); } else { if (!x.orig) x.orig = { lat: x.lat, lon: x.lon }; x.lat = r.lat; x.lon = r.lon; x.place = undefined; x.moved = true; moved.push(r.what); } } });
      if (!moved.length) { var msg = 'Je n’arrive pas à trouver de chemin proche de ces points (à moins de 2,5 km) : rapprochez-les d’une route ou d’un chemin.'; setRouteStatus(msg, true); toast(msg); return; }
      toast('Aucun chemin trouvé depuis le point cliqué : il a été déplacé sur ' + moved[0] + '.', { kind: 'warn', level: 'important' });
      renderRouteMarkers(); renderWpList(); persist(); fillPlaces(S.route); computeRoute();
    });
    return true;
  }
  window.addEventListener('online', function () { if (RT.offlineRoute && S.route.wps.length > 1) { RT.offlineRoute = false; computeRoute(); } });
  function rp(x) { return x && x.anchor ? { lat: x.anchor.lat, lon: x.anchor.lon } : x; }   // point utilisé pour le calcul : le chemin le plus proche d'un point hors sentier
  function pf(p) { return p.lon.toFixed(6) + ',' + p.lat.toFixed(6); }
  function runLeg(task) {
    legQueue.push(task); pumpLegs();
  }
  function pumpLegs() {
    while (legBusy < 4 && legQueue.length) {
      (function (task) {
        legBusy++;
        // une demande qui traîne laisse sa place au bout de 4 s : les tronçons suivants n'attendent pas derrière elle
        var rendue = false, rendre = function () { if (rendue) return; rendue = true; clearTimeout(t); legBusy--; pumpLegs(); }, t = setTimeout(rendre, 4000);
        task().then(rendre, rendre);
      })(legQueue.shift());
    }
  }
  var CST_AUTO = '{"constraintType":"banned","key":"wayType","operator":"=","value":"autoroute"}', CST_TUN = '{"constraintType":"banned","key":"wayType","operator":"=","value":"tunnel"}';
  // Tronçon « à vol d'oiseau » : ligne droite entre deux repères, sans chercher de chemin (sentier absent de la carte, raccourci…).
  function isDir(w, k) { return !!(w[k] && w[k].direct && k > 0 && !(k === w.length - 1 && loopOf(S.route))); }
  // Tronçon normal ; si le départ est un point en ligne droite posé loin de tout chemin, on le relie en pointillés au chemin le plus proche.
  function legFrom(a, b) {
    return fetchLeg(rp(a), rp(b), null).catch(function (e) {
      if (!a.direct) throw e;
      return nearestRoadLadder(a.lat, a.lon).then(function (r) {
        if (!r) throw e;
        return fetchLeg({ lat: r.lat, lon: r.lon }, rp(b), null).then(function (l) {
          var dl = directLeg(a, { lat: r.lat, lon: r.lon });
          return { line: dl.line.concat(l.line), dist: dl.dist + l.dist, dur: dl.dur + l.dur, directIn: dl.line.length - 1, relaxed: l.relaxed,
            portion: { start: pf(a), end: l.portion.end, distance: dl.dist + (l.portion.distance || l.dist), duration: dl.dur + (l.portion.duration || l.dur), steps: l.portion.steps || [] } };
        });
      });
    });
  }
  function directLeg(a, b) {
    var A = [a.lat, a.lon], B = [b.lat, b.lon], d = G.haversine(A, B), n = Math.max(1, Math.min(80, Math.round(d / 40))), line = [];
    for (var k = 0; k <= n; k++) line.push([A[0] + (B[0] - A[0]) * k / n, A[1] + (B[1] - A[1]) * k / n]);
    var dur = d / (5 / 3.6);
    return { line: line, dist: d, dur: dur, direct: true, az: !!b.az, portion: { start: pf(a), end: pf(b), distance: d, duration: dur, steps: [] }, relaxed: false };
  }
  function fetchLeg(a, b, via, relaxed) {
    var key = [S.route.opt, S.route.avoidMotorway ? 1 : 0, relaxed ? 'r' : 't', pf(a), via ? pf(via) : '', pf(b)].join('|');
    if (legCache[key]) return legCache[key];
    var url = GP + '/navigation/itineraire?resource=bdtopo-valhalla&profile=pedestrian&optimization=' + S.route.opt +
      '&start=' + pf(a) + '&end=' + pf(b) + (via ? '&intermediates=' + encodeURIComponent(pf(via)) : '') +
      (function () { var c = []; if (S.route.avoidMotorway) c.push(CST_AUTO); if (!relaxed) c.push(CST_TUN); return c.length ? '&constraints=' + encodeURIComponent(c.join('|')) : ''; })() +
      '&geometryFormat=geojson&getSteps=true&getBbox=false&crs=EPSG:4326&timeUnit=second&distanceUnit=meter&waysAttributes=name';
    var pr = new Promise(function (resolve, reject) {
      runLeg(function () {
        var tries = 0;
        function go() {
          return fetchD(url).then(function (r) {
            return r.json().then(function (j) { if (!r.ok || j.error) throw new Error((j.error && j.error.message) || j.message || 'Erreur ' + r.status); return j; });
          }).then(function (j) {
            var ps = j.portions || [], m = ps.length < 2 ? ps[0] : { start: ps[0].start, end: ps[ps.length - 1].end, distance: 0, duration: 0, steps: [] };
            if (ps.length >= 2) ps.forEach(function (q) { m.distance += q.distance || 0; m.duration += q.duration || 0; m.steps = m.steps.concat(q.steps || []); });
            if (!m) m = { start: pf(a), end: pf(b), distance: j.distance, duration: j.duration, steps: [] };
            resolve({ line: j.geometry.coordinates.map(function (q) { return [q[1], q[0]]; }), dist: j.distance, dur: j.duration, portion: m, relaxed: !!relaxed });
          }).catch(function (e) { if (e && e.name === 'AbortError') throw new Error('impossible : délai dépassé'); if (++tries < 5 && !/Erreur 4|introuvable|impossible|no path/i.test(e.message || '')) return new Promise(function (r) { setTimeout(r, 700 * tries); }).then(go); throw e; });
        }
        return go().catch(function (e) {
          delete legCache[key];
          // aucun chemin sans tunnel (passage souterrain obligatoire) : on réessaie en les autorisant
          if (!relaxed && /no path|Erreur 4/i.test(e.message || '')) return fetchLeg(a, b, via, true).then(resolve, reject);
          reject(e);
        });
      });
    });
    legCache[key] = pr; return pr;
  }
  function assemble(legs) {
    var line = [], bounds = [0], dist = 0, dur = 0, portions = [], directs = [];
    legs.forEach(function (l, i) {
      var ln = l.line, st = 0;
      if (line.length && ln.length && line[line.length - 1][0] === ln[0][0] && line[line.length - 1][1] === ln[0][1]) st = 1;
      var i0 = line.length - st;
      if (l.directIn) directs.push({ from: i0, to: i0 + l.directIn });
      for (var k = st; k < ln.length; k++) line.push(ln[k]);
      bounds.push(line.length - 1); dist += l.dist; dur += l.dur; portions.push(l.portion);
      if (l.direct) directs.push({ from: bounds[bounds.length - 2], to: bounds[bounds.length - 1], az: !!l.az });
    });
    return { line: line, dist: dist, dur: dur, portions: portions, bounds: bounds, directs: directs, tunnel: legs.some(function (l) { return l.relaxed; }) };
  }
  function showRoute(res, first) {
    var nat = {};
    res.portions.forEach(function (p) { (p.steps || []).forEach(function (s) { var k = natOf(stepMeta(s)); if (k) nat[k] = (nat[k] || 0) + (s.distance || 0); }); });
    // distance hors sentier : aller simple pour le départ et l'arrivée, aller-retour pour les étapes intermédiaires
    var ew = effWps(), n = ew.length, off = 0, ps = res.portions.map(function (q) { return Object.assign({}, q); });
    function dl(x) { return x && x.anchor ? x.anchor.d : 0; }
    ps.forEach(function (q, i) {
      var extra = (i === 0 ? dl(ew[0]) : 0), k = i + 1, last = k === n - 1;
      extra += last ? dl(ew[k]) : 2 * dl(ew[k]);
      q.distance = (q.distance || 0) + extra; off += extra;
    });
    if (off) { res.portions = ps; res.dist += off; res.off = off; }
    var wasOver = overMax();
    res.nat = Object.keys(nat).map(function (k) { return { label: k, dist: nat[k] }; });
    res.back = S.route.noBack ? retrace(res.line) : { runs: [], total: 0 };
    clearRouteLines(); RT.route = res;
    drawRoute(); setRouteStatus('');
    renderSteps(); renderRouteStats(); renderGauge(); renderNatWarn(); renderBackWarn(); renderLayerList(); loadNature();
    if (first && overMax() && !wasOver) toast('Distance maximale dépassée (' + G.fmtDist(res.dist) + ' pour ' + G.fmtDist(S.route.maxKm * 1000) + ') : le tracé reste modifiable.', { kind: 'warn', level: 'important' });
    S.profileSrc = 'route'; refreshProfile(); persist();
  }
  // Repère les passages repris (même chemin parcouru deux fois) : échantillons tous les ~10 m, voisins à moins de 15 m, séparés par au moins 120 m de parcours.
  function retrace(line) {
    var out = { runs: [], total: 0 };
    if (line.length < 3) return out;
    var kx = 111320 * Math.cos(line[0][0] * Math.PI / 180), ky = 110540, S10 = [], i, j;
    for (i = 0; i + 1 < line.length; i++) {
      var ax = line[i][1] * kx, ay = line[i][0] * ky, bx = line[i + 1][1] * kx, by = line[i + 1][0] * ky, L0 = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L0 / 10));
      for (j = 0; j < n; j++) S10.push({ x: ax + (bx - ax) * j / n, y: ay + (by - ay) * j / n, v: i, la: line[i][0] + (line[i + 1][0] - line[i][0]) * j / n, lo: line[i][1] + (line[i + 1][1] - line[i][1]) * j / n });
    }
    var grid = {}, hit = new Array(S10.length), c = 20;
    S10.forEach(function (s, k) {
      var cx = Math.floor(s.x / c), cy = Math.floor(s.y / c), h = false, dx, dy, arr, m;
      for (dx = -1; dx <= 1 && !h; dx++) for (dy = -1; dy <= 1 && !h; dy++) {
        arr = grid[(cx + dx) + ',' + (cy + dy)]; if (!arr) continue;
        for (m = 0; m < arr.length; m++) if (k - arr[m] > 12 && Math.hypot(S10[arr[m]].x - s.x, S10[arr[m]].y - s.y) <= 15) { h = true; break; }
      }
      hit[k] = h; (grid[cx + ',' + cy] = grid[cx + ',' + cy] || []).push(k);
    });
    var k = 0;
    while (k < S10.length) {
      if (!hit[k]) { k++; continue; }
      var e = k, gap = 0, last = k;
      while (e + 1 < S10.length && gap <= 3) { e++; if (hit[e]) { last = e; gap = 0; } else gap++; }
      if (last - k + 1 >= 15) {
        out.runs.push({ s: k, e: last, len: (last - k + 1) * 10, v0: S10[k].v, v1: S10[last].v, pts: S10.slice(k, last + 1).map(function (q) { return [q.la, q.lo]; }) });
        out.total += (last - k + 1) * 10;
      }
      k = last + 1;
    }
    return out;
  }
  function renderBackWarn() {
    var r = RT.route;
    if (backLine) { gRoute.removeLayer(backLine); backLine = null; }
    if (!r || !S.route.noBack || !r.back || !r.back.runs.length) { setNote('back', ''); return; }
    backLine = L.layerGroup(r.back.runs.map(function (u) { return L.polyline(u.pts, { color: '#e07b00', weight: 7, opacity: 0.85, dashArray: '2 9', lineCap: 'round', interactive: false }); })).addTo(gRoute);
    setNote('back', 'Le tracé repasse par le même chemin sur ≈ ' + G.fmtDist(r.back.total) + ' (pointillés orange)' + (r.backTried ? ', faute d’alternative proche.' : '.') + ' Déplacez un repère pour changer de chemin.', 'warn');
  }
  // Cherche, pour les tronçons qui reprennent un chemin déjà parcouru, un passage décalé qui évite l'aller-retour.
  function improveBack(legs0, w, tok, tag) {
    var res = RT.route; if (!res || !res.back.runs.length) return;
    var legs = legs0.slice(), runs = res.back.runs.slice().sort(function (a, b) { return b.len - a.len; }).slice(0, 4), improved = 0, extra = 0;
    var todo = runs.filter(function (u) { return u.len >= 150; });
    if (!todo.length) return;
    setRouteStatus('Recherche d’un chemin de retour différent…');
    var seen = {};
    function step(idx) {
      if (tok !== RT.rtTok || tag !== S.route.id) return;
      if (idx >= todo.length) { finish(); return; }
      var u = todo[idx], cur = assemble(legs), leg = 0;
      // les indices ont pu changer après un remplacement : on retrouve le tronçon par le milieu de la zone reprise.
      var mid = u.pts[Math.floor(u.pts.length / 2)], best = Infinity, bi = 0;
      cur.line.forEach(function (q, k) { var d = Math.pow(q[0] - mid[0], 2) + Math.pow((q[1] - mid[1]) * Math.cos(mid[0] * Math.PI / 180), 2); if (d < best) { best = d; bi = k; } });
      for (leg = 0; leg < legs.length - 1 && cur.bounds[leg + 1] < bi; leg++);
      if (legs[leg].direct || legs[leg].directIn) { step(idx + 1); return; }   // le choix de l'utilisateur (ligne droite) n'est jamais remplacé
      var lk = leg + ':' + legs[leg].dist.toFixed(0); if (seen[lk]) { step(idx + 1); return; } seen[lk] = 1;
      var a = rp(w[leg]), b = rp(w[leg + 1]), p0 = u.pts[0], p1 = u.pts[u.pts.length - 1], kx = Math.cos(mid[0] * Math.PI / 180);
      var dx = (p1[1] - p0[1]) * kx * 111320, dy = (p1[0] - p0[0]) * 110540, nrm = Math.hypot(dx, dy) || 1, ux = -dy / nrm, uy = dx / nrm;
      var offs = [250, 500, 900], cands = [];
      offs.forEach(function (o) { [1, -1].forEach(function (sd) {
        cands.push({ lat: mid[0] + uy * o * sd / 110540, lon: mid[1] + ux * o * sd / (111320 * kx) });
      }); });
      var oldTot = retrace(cur.line).total, oldDist = legs[leg].dist;
      Promise.all(cands.map(function (cd) { return fetchLeg(a, b, cd).then(function (r) { return r; }, function () { return null; }); })).then(function (rs) {
        if (tok !== RT.rtTok || tag !== S.route.id) return;
        var pick = null, score = oldTot - 0.5 * u.len;
        rs.forEach(function (r) {
          if (!r || r.dist > oldDist + 200) return;
          var test = legs.slice(); test[leg] = r;
          var tot = retrace(assemble(test).line).total, sc = tot + 0.5 * (r.dist - oldDist);
          if (tot <= oldTot - 0.5 * u.len && sc < (pick ? pick.sc : Infinity)) pick = { r: r, sc: sc };
        });
        if (pick) { extra += pick.r.dist - oldDist; legs[leg] = pick.r; improved++; }
        step(idx + 1);
      });
    }
    function finish() {
      if (tok !== RT.rtTok || tag !== S.route.id) return;
      if (improved) {
        var out = assemble(legs), before = res.dist;
        showRoute(out, false);
        toast('Tracé modifié pour éviter de repasser par le même chemin (' + (extra >= 0 ? '+' : '') + G.fmtDist(Math.abs(extra)) + ').');
      } else { setRouteStatus(''); RT.route.backTried = true; renderBackWarn(); }
      setRouteStatus('');
    }
    step(0);
  }
  function drawRoute() {
    var r = RT.route; if (!r) return;
    routeCasing = L.polyline(r.line, { color: '#fff', weight: 9, opacity: 0.9, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(gRoute);
    routeLine = L.polyline(r.line, { color: routeColor(), weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round', className: 'route-line' }).addTo(gRoute);
    routeLine.on('click', function (e) {
      if (RT.tool !== 'route') return;
      L.DomEvent.stopPropagation(e);
      if (segOf() === 'az') { azTouche([e.latlng.lat, e.latlng.lng], null, true); return; }
      insertOnRoute([e.latlng.lat, e.latlng.lng]);
    });
    routeLine.on('contextmenu', function (e) { L.DomEvent.stop(e); showCtx(e.originalEvent.clientX, e.originalEvent.clientY, routeLineMenu(e.latlng)); });
    directLayers = drawDirects(gRoute, r, routeColor());
    routeLine.on('mouseover', function () { if (RT.tool === 'route') routeLine.setStyle({ color: '#c6a24e' }); });
    routeLine.on('mouseout', restyleRoute);
    routeLine.bringToFront(); directLayers.forEach(function (l) { if (l.bringToFront) l.bringToFront(); });
    routeMarkers.forEach(function (m) { m.setZIndexOffset(1000); });
  }
  // Insère un point dans le tronçon du tracé le plus proche : la numérotation suit l'ordre de passage.
  function insertOnRoute(p, simple) {
    var r = RT.route, s = nearestSegment(r.line, p), leg = legOfSeg(r, s);
    var dir = (r.directs || []).some(function (u) { return s >= u.from && s < u.to; });   // le point cliqué sur un tronçon en ligne droite est lui aussi en ligne droite
    var at = Math.min(leg + 1, S.route.wps.length), nx = S.route.wps[at];
    addWp(p, null, at, dir ? (nx && nx.az ? 'az' : 'direct') : (simple || segOf() === 'route' ? null : segOf()));
  }
  /* À la boussole. L'azimut part du point choisi (sinon du dernier). Toucher le tracé, ou un de ses points, choisit d'où il part ;
     toucher ensuite la carte pose son arrivée. Si l'arrivée est elle aussi sur le tracé, l'azimut remplace ce morceau.
     AZD : '' (rien de choisi), 'pose' (départ choisi du doigt), 'suite' (on enchaîne depuis l'azimut qu'on vient de poser). */
  var AZD = '';
  function azDepart() { var n = S.route.wps.length; return SEL && SEL.k === 'route' && SEL.i < n ? SEL.i : n - 1; }
  function azTouche(p, i, dessus) {
    var w = S.route.wps, de = azDepart(), leg = 0;
    if (!w.length) { addWp(p); updateHint(); return; }
    if (i == null && !(dessus && RT.route)) { addWp(p, null, de + 1, 'az'); AZD = 'suite'; updateHint(); return; }
    if (i == null) leg = legOfSeg(RT.route, nearestSegment(RT.route.line, p));
    var apres = i == null ? leg >= de : i > de;
    if (!AZD || (AZD === 'suite' && !apres)) {   // départ
      if (i == null) insertOnRoute(p, true); else select('route', i, true);
      AZD = 'pose'; updateHint(); return;
    }
    if (i === de) return;
    if (i === 0 && de === w.length - 1 && w.length > 2 && !S.route.loop) { AZD = ''; closeLoop(); return; }
    // arrivée sur le tracé : les étapes sautées sont retirées
    var but = w[i], fin = i, q = null;
    if (i == null) { var nx = w[leg + 1]; q = { lat: p[0], lon: p[1] }; if (!apres && nx && nx.direct) { q.direct = true; if (nx.az) q.az = true; } fin = leg + 1; w.splice(fin, 0, q); if (!apres) de++; but = q; }
    var vers = apres ? but : w[de], ot = apres ? w.splice(de + 1, fin - de - 1) : w.splice(fin + 1, de - fin - 1);
    vers.direct = true; vers.az = true; AZD = '';
    renderRouteMarkers(); computeRoute(); persist(); fillPlaces(S.route); select('route', w.indexOf(but), true); updateHint();
    if (ot.length) toast(ot.length > 1 ? ot.length + ' étapes remplacées par l’azimut.' : 'Une étape remplacée par l’azimut.', { action: { label: 'Annuler', fn: undoAction } });
  }
  // Segment du tracé le plus proche d'un point (distance au segment, pas au sommet : un clic près d'une jonction ne change pas de tronçon).
  function nearestSegment(line, p) {
    var kx = Math.cos(p[0] * Math.PI / 180), best = 0, bd = Infinity;
    for (var i = 0; i + 1 < line.length; i++) {
      var ax = line[i][1] * kx, ay = line[i][0], bx = line[i + 1][1] * kx, by = line[i + 1][0], px = p[1] * kx, py = p[0];
      var dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0;
      var d = Math.pow(ax + t * dx - px, 2) + Math.pow(ay + t * dy - py, 2);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function legOfSeg(r, s) {
    if (r.bounds) { for (var q = 0; q < r.bounds.length - 1; q++) if (s >= r.bounds[q] && s < r.bounds[q + 1]) return q; return Math.max(0, r.bounds.length - 2); }
    return legOf(s);
  }
  // Distance (en pixels écran) du point de clic au tracé calculé.
  function pixelDistToRoute(latlng) {
    var r = RT.route; if (!r || r.line.length < 2) return Infinity;
    var P = map.latLngToLayerPoint(latlng), best = Infinity, prev = map.latLngToLayerPoint(ll(r.line[0]));
    for (var i = 1; i < r.line.length; i++) {
      var q = map.latLngToLayerPoint(ll(r.line[i]));
      var d = L.LineUtil.pointToSegmentDistance(P, prev, q); if (d < best) best = d; prev = q;
    }
    return best;
  }
  function nearestIndex(line, p, from) {
    var best = from || 0, bd = Infinity;
    for (var i = from || 0; i < line.length; i++) {
      var d = (line[i][0] - p[0]) * (line[i][0] - p[0]) + (line[i][1] - p[1]) * (line[i][1] - p[1]) * Math.pow(Math.cos(p[0] * Math.PI / 180), 2);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  // Indice du tronçon (entre deux repères) qui contient le sommet idx.
  function legOf(idx) {
    var r = RT.route, from = 0, leg = 0;
    if (r.bounds) { for (var q = 0; q < r.bounds.length - 2; q++) if (idx <= r.bounds[q + 1]) return q; return Math.max(0, r.bounds.length - 2); }
    for (var i = 0; i < r.portions.length - 1; i++) {
      var en = r.portions[i].end.split(',').map(Number), k = nearestIndex(r.line, [en[1], en[0]], from);
      if (idx <= k) return i; from = k; leg = i + 1;
    }
    return Math.min(leg, effWps().length - 2);
  }
  function renderSteps() {
    var r = RT.route; if (!r) return;
    var items = [], d = S.route, n = d.wps.length;
    r.portions.forEach(function (p, pi) {
      items.push('<li class="leg"><span>' + esc(nameOf(d, pi)) + ' → ' + esc(nameOf(d, (pi + 1) % n)) + '</span><span>' + G.fmtDist(p.distance) + '</span></li>');
      (p.steps || []).forEach(function (s) {
        var nm = stepName(s);
        items.push('<li><span>' + esc(stepText(s)) + (nm ? ' <i>' + esc(nm) + '</i>' : '') + '</span><b>' + (s.distance > 0 ? G.fmtDist(s.distance) : '') + '</b></li>');
      });
    });
    $('#steps').innerHTML = items.join(''); $('#steps-box').hidden = !items.length;
  }
  function renderRouteStats() {
    var el = $('#route-stats'), r = RT.route; mobFiche();
    if (!r) { el.hidden = true; return; }
    var p = (currentProfile && currentProfile.src === 'route') ? currentProfile : (RT.elevCache[lineKey(r.line)] || null);
    var html = '<div class="' + (overMax() ? 'over' : '') + '"><span>Distance</span><b>' + G.fmtDist(r.dist) + '</b></div>';
    if (p) html += '<div title="Estimation selon la pente réelle (formule de Tobler) et votre allure de marche"><span>Marche (relief compris)</span><b>' + G.fmtDur(walkSecs(p, r.dist)) + '</b></div>';
    html += '<div title="Estimation du service de calcul d’itinéraire de l’IGN, sans tenir compte du relief"><span>Durée IGN (à pied)</span><b>' + G.fmtDur(r.dur) + '</b></div>';
    if (p) html += '<div><span>Dénivelé</span><b>+' + Math.round(p.asc) + ' / −' + Math.round(p.desc) + ' m</b></div><div title="Pente maximale mesurée sur des tronçons d’environ 40 m"><span>Pente max</span><b>+' + Math.round(p.up || 0) + ' % / −' + Math.round(p.down || 0) + ' %</b></div>';
    el.innerHTML = html; el.hidden = false;
  }
  /* ==== src/app/09-azimuts-mesures-traces.js : nature du parcours, azimuts, mesures, traces importées ==== */
  // ---------- Nature du parcours : part de route, de chemin et de sentier (BD TOPO de l'IGN, interrogée par tronçons de carte) ----------
  var NATGRP = [['Route', '#5b6b8c'], ['Route empierrée', '#b08d57'], ['Chemin', '#c6a24e'], ['Sentier', '#2f7d32'], ['Escalier', '#8a5a2b'], ['Autre voie', '#9a9db4'], ['Ligne droite (hors voie)', '#c0262d']];
  function natGroup(n) {
    n = String(n || '');
    if (/^Route à|Rond-point|Bretelle|autoroutier|Piste cyclable/i.test(n)) return 'Route';
    if (/empierrée/i.test(n)) return 'Route empierrée';
    if (/^Chemin/i.test(n)) return 'Chemin';
    if (/Sentier/i.test(n)) return 'Sentier';
    if (/Escalier/i.test(n)) return 'Escalier';
    return 'Autre voie';
  }
  RT.natCache = RT.natCache || {};
  function loadNature() {
    var box = $('#nature-box'), r = RT.route; if (!box) return;
    if (!r || !r.line || r.line.length < 2) { box.hidden = true; return; }
    var key = lineKey(r.line);
    if (RT.natCache[key]) { drawNature(RT.natCache[key]); return; }
    box.hidden = false; box.innerHTML = '<h4>Nature du parcours</h4><small>Analyse des types de voies…</small>';
    var pts = G.resample(r.line, Math.max(20, Math.min(1600, Math.round(G.pathLength(r.line) / 30)))), kx = Math.cos(pts[0].lat * Math.PI / 180) || 1;
    var CELL = 0.03, cells = {};
    pts.forEach(function (q, i) { var k = Math.floor(q.lat / CELL) + '|' + Math.floor(q.lon / CELL); (cells[k] = cells[k] || []).push(i); });
    var keys = Object.keys(cells); if (keys.length > 14) { box.hidden = true; return; }     // parcours trop long : pas d'analyse (limite le nombre de requêtes)
    var cat = new Array(pts.length), dirs = (r.directs || []).map(function (u) { return r.line.slice(u.from, u.to + 1); });
    function mdist(px, py, ax, ay, bx, by) { var dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))) : 0; return Math.hypot(ax + t * dx - px, ay + t * dy - py); }
    Promise.all(keys.map(function (k) {
      var a = k.split('|').map(Number), la0 = a[0] * CELL - 0.0006, lo0 = a[1] * CELL - 0.0006, la1 = (a[0] + 1) * CELL + 0.0006, lo1 = (a[1] + 1) * CELL + 0.0006;
      var url = GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:troncon_de_route&OUTPUTFORMAT=application/json&COUNT=3000&PROPERTYNAME=nature,geometrie&BBOX=' + [lo0, la0, lo1, la1].join(',') + ',EPSG:4326';
      return fetch(url).then(function (x) { if (!x.ok) throw new Error('WFS'); return x.json(); }).then(function (j) {
        var segs = [];
        (j.features || []).forEach(function (f) {
          var g = f.geometry; if (!g) return; var grp = natGroup(f.properties && f.properties.nature), lines = g.type === 'MultiLineString' ? g.coordinates : [g.coordinates];
          lines.forEach(function (ln) { for (var i = 0; i + 1 < ln.length; i++) segs.push([ln[i][0] * 111320 * kx, ln[i][1] * 110540, ln[i + 1][0] * 111320 * kx, ln[i + 1][1] * 110540, grp]); });
        });
        cells[k].forEach(function (pi) {
          var q = pts[pi], px = q.lon * 111320 * kx, py = q.lat * 110540, best = 28, g2 = 'Autre voie';
          var inDirect = dirs.some(function (d) { for (var m = 0; m + 1 < d.length; m++) if (mdist(px, py, d[m][1] * 111320 * kx, d[m][0] * 110540, d[m + 1][1] * 111320 * kx, d[m + 1][0] * 110540) < 4) return true; return false; });
          if (inDirect) { cat[pi] = 'Ligne droite (hors voie)'; return; }
          segs.forEach(function (sg) { var d = mdist(px, py, sg[0], sg[1], sg[2], sg[3]); if (d < best) { best = d; g2 = sg[4]; } });
          cat[pi] = g2;
        });
      });
    })).then(function () {
      var tot = {}, len = 0;
      for (var i = 1; i < pts.length; i++) { var dd = pts[i].d - pts[i - 1].d, c = cat[i] || cat[i - 1] || 'Autre voie'; tot[c] = (tot[c] || 0) + dd; len += dd; }
      RT.natCache[key] = { tot: tot, len: len }; if (RT.route && lineKey(RT.route.line) === key) drawNature(RT.natCache[key]);
    }).catch(function () { var b = $('#nature-box'); if (b) b.hidden = true; });
  }
  function drawNature(n) {
    var box = $('#nature-box'); if (!box) return;
    var items = NATGRP.filter(function (g) { return n.tot[g[0]] > 0; });
    if (!items.length || !n.len) { box.hidden = true; return; }
    box.innerHTML = '<h4>Nature du parcours</h4><div class="natbar" role="img" aria-label="Répartition des types de voies">' + items.map(function (g) { return '<i style="width:' + (n.tot[g[0]] / n.len * 100).toFixed(1) + '%;background:' + g[1] + '" title="' + esc(g[0]) + '"></i>'; }).join('') + '</div><ul class="natleg">' +
      items.map(function (g) { return '<li><i style="background:' + g[1] + '"></i>' + esc(g[0]) + '<b>' + G.fmtDist(n.tot[g[0]]) + ' · ' + Math.round(n.tot[g[0]] / n.len * 100) + ' %</b></li>'; }).join('') + '</ul><small>Source : BD TOPO de l’IGN, au plus près du tracé (indicatif).</small>';
    box.hidden = false;
  }
  function renderGauge() {
    var g = $('#gauge'), on = S.route.maxOn && S.route.maxKm > 0;
    g.hidden = !on; if (!on) { setNote('max', ''); return; }
    var mx = S.route.maxKm * 1000, r = RT.route, d = r ? r.dist : 0, over = d > mx;
    g.classList.toggle('over', over);
    setNote('max', over ? 'Distance maximale dépassée de ' + G.fmtDist(d - mx) + ' (' + G.fmtDist(d) + ' pour ' + G.fmtDist(mx) + ') : le tracé reste modifiable.' : '', 'bad');
    $('#gauge-fill').style.width = Math.min(100, d / mx * 100) + '%';
    $('#gauge-txt').innerHTML = r
      ? 'Distance réelle <b>' + G.fmtDist(d) + '</b> sur ' + G.fmtDist(mx) + ' maximum · ' + (over ? '<b>dépassement de ' + G.fmtDist(d - mx) + '</b>' : 'il reste ' + G.fmtDist(mx - d))
      : 'Distance maximale : ' + G.fmtDist(mx) + '. Tracez l’itinéraire pour voir la distance réelle.';
  }
  function renderNatWarn() {
    var r = RT.route;
    setNote('nat', r && S.route.flagNat && r.nat && r.nat.length ? 'Le tracé semble emprunter ' + r.nat.map(function (n) { return (n.label === 'nationale' ? 'une route nationale' : 'la ' + n.label) + ' (≈ ' + G.fmtDist(n.dist) + ')'; }).join(', ') + '. Déplacez un repère pour l’éviter si besoin.' : '', 'warn');
    setNote('off', r && r.off ? 'Dont ' + G.fmtDist(r.off) + ' à vol d’oiseau (en pointillés) entre des points hors sentier et le chemin le plus proche.' : '', 'warn');
    setNote('tunnel', r && r.tunnel ? 'Un passage en tunnel est inévitable sur ce tracé (aucun autre chemin trouvé) : à vérifier sur place.' : '', 'warn');
  }

  // ---------- Azimuts ----------
  var azLines = [], azLabels = [];
  function azParams(d) { d = d || S.az; return { unit: d.unit, ref: d.ref, decl: +d.decl || 0 }; }
  function azClosedOf(d) { var p = d.pts; return p.length > 2 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]; }
  function azClosed() { return azClosedOf(S.az); }
  function addAz(p, idx) {
    ensureVisible('az');
    var at;
    if (idx != null) at = idx; else if (azClosed()) at = S.az.pts.length - 1; else at = S.az.pts.length;
    S.az.pts.splice(at, 0, p);
    renderAz(); persist(); select('az', at, true);
  }
  function renderAz() {
    azMarkers.concat(azLines, azLabels).forEach(function (l) { gAz.removeLayer(l); }); azMarkers = []; azLines = []; azLabels = [];
    var pts = S.az.pts, a = azParams(), closed = azClosed(), closable = RT.tool === 'az' && pts.length > 2 && !closed, col = S.az.color;
    $('#az-unit').value = a.unit; $('#az-ref').value = a.ref; $('#az-decl').value = a.decl; syncNames();
    $('#decl-row').hidden = a.ref !== 'mag'; $('#decl-note').hidden = a.ref !== 'mag';
    var rows = '', cum = 0;
    pts.forEach(function (p, i) {
      var m = L.marker(p, { draggable: !EDITLOCK, icon: pin(String(i + 1), 'az', i === 0 && closable ? 'closable' : ''), zIndexOffset: 900 }).addTo(gAz);
      if (i === 0 && closable) m.bindTooltip('Cliquer pour fermer le circuit', { direction: 'top', offset: [0, -14] });
      m.on('dragstart', function () { select('az', i, true); });
      m.on('dragend', function () {
        var q = m.getLatLng(), wasClosed = azClosed();
        S.az.pts[i] = [q.lat, q.lng];
        if (wasClosed && i === 0) S.az.pts[S.az.pts.length - 1] = [q.lat, q.lng];
        renderAz(); persist();
      });
      m.on('click', function () { if (i === 0 && closable) closeAz(); select('az', i, true); });
      m.on('contextmenu', function (e) { L.DomEvent.stop(e); select('az', i, true); showCtx(e.originalEvent.clientX, e.originalEvent.clientY, azPtMenu(i)); });
      azMarkers.push(m);
      if (i > 0) {
        var q = pts[i - 1], t = G.bearing(q, p), d = G.haversine(q, p); cum += d;
        var v = G.trueToUnit(t, a.unit, a.ref, a.decl), back = G.trueToUnit((t + 180) % 360, a.unit, a.ref, a.decl);
        azLines.push(L.polyline([q, p], { color: col, weight: 4, dashArray: '10 6', opacity: 0.95, interactive: false }).addTo(gAz));
        var mid = [(q[0] + p[0]) / 2, (q[1] + p[1]) / 2];
        azLabels.push(L.marker(mid, { interactive: false, icon: L.divIcon({ className: 'az-label', html: '<span>' + G.fmtAz(v, a.unit) + ' · ' + G.fmtDist(d) + '</span>', iconSize: [0, 0] }) }).addTo(gAz));
        rows += '<tr data-i="' + i + '"><td>' + i + '→' + (i + 1) + '</td><td><b>' + G.fmtAz(v, a.unit) + '</b></td><td>' + G.fmtAz(back, a.unit) + '</td><td>' + G.fmtDist(d) + '</td><td>' + G.fmtDist(cum) + '</td><td><button class="ibtn danger" data-del="' + i + '" title="Retirer le point ' + (i + 1) + '">' + ic('x') + '</button></td></tr>';
      }
    });
    $('#az-table tbody').innerHTML = rows || '<tr><td colspan="6" class="muted">Posez au moins deux points.</td></tr>';
    var st = $('#az-stats');
    if (pts.length > 1) {
      var gap = G.haversine(pts[0], pts[pts.length - 1]);
      st.innerHTML = '<div><span>Points</span><b>' + pts.length + '</b></div><div><span>Parcours</span><b>' + G.fmtDist(cum) + '</b></div><div><span>Écart départ–arrivée</span><b>' + (closed ? 'Circuit fermé' : G.fmtDist(gap)) + '</b></div>';
      st.hidden = false;
    } else st.hidden = true;
    $('#aim-az').placeholder = a.unit === 'deg' ? '0–360' : a.unit === 'grd' ? '0–400' : '0–6400';
    renderLayerList(); refreshProfile(); applySel();
  }
  $('#az-table').addEventListener('click', function (e) {
    var del = e.target.closest('[data-del]');
    if (del) { S.az.pts.splice(+del.dataset.del, 1); select(null); renderAz(); persist(); return; }
    var tr = e.target.closest('tr[data-i]'); if (!tr) return;
    var i = +tr.dataset.i; select('az', i); panToIfHidden(ll(S.az.pts[i]));
  });
  function closeAz() {
    if (S.az.pts.length > 2 && !azClosed()) { S.az.pts.push(S.az.pts[0].slice()); renderAz(); persist(); toast('Circuit fermé.'); } else if (S.az.pts.length <= 2) toast('Posez au moins trois points.');
  }
  ['az-unit', 'az-ref'].forEach(function (id) {
    $('#' + id).addEventListener('change', function () { S.az.unit = $('#az-unit').value; S.az.ref = $('#az-ref').value; renderAz(); persist(); });
  });
  $('#az-decl').addEventListener('input', function () { S.az.decl = +this.value || 0; renderAz(); persist(); });
  $('#az-undo').addEventListener('click', function () { S.az.pts.pop(); select(null); renderAz(); persist(); });
  $('#az-clear').addEventListener('click', function () { S.az.pts = []; select(null); renderAz(); persist(); });
  $('#az-close').addEventListener('click', closeAz);
  $('#aim-add').addEventListener('click', function () {
    var last = lastPoint(), v = parseFloat($('#aim-az').value), d = parseFloat($('#aim-d').value);
    if (!last) { toast('Posez d’abord un point de départ sur la carte.'); return; }
    if (isNaN(v) || isNaN(d) || d <= 0) { toast('Saisissez un azimut et une distance.'); return; }
    var a = azParams(), t = G.unitToTrue(v, a.unit, a.ref, a.decl);
    ensureVisible('az'); S.az.pts.push(G.destination(last, t, d)); renderAz(); persist();
    map.panTo(ll(lastPoint())); $('#aim-az').value = ''; $('#aim-d').value = '';
  });

  // ---------- Mesure ----------
  var measLayers = [];
  function renderMeas() {
    return;   // la fonction Mesures a été retirée de l'interface
    measLayers.forEach(function (l) { gMeas.removeLayer(l); }); measLayers = []; measMarkers = [];
    var pts = S.meas.pts, area = S.meas.mode === 'area', col = S.meas.color;
    $$('#meas-mode button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === S.meas.mode); });
    syncNames();
    if (pts.length > 1) {
      var shape = area && pts.length > 2
        ? L.polygon(pts, { color: col, weight: 3, fillColor: '#c6a24e', fillOpacity: 0.25, dashArray: '2 6', interactive: false })
        : L.polyline(pts, { color: col, weight: 3, dashArray: '2 6', interactive: false });
      measLayers.push(shape.addTo(gMeas));
    }
    pts.forEach(function (p, i) {
      var m = L.marker(p, { draggable: true, icon: L.divIcon({ className: 'pin-wrap', html: '<div class="dot"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) }).addTo(gMeas);
      m.on('dragstart', function () { select('meas', i); });
      m.on('drag', function () { var q = m.getLatLng(); S.meas.pts[i] = [q.lat, q.lng]; });
      m.on('dragend', function () { renderMeas(); persist(); });
      m.on('click', function () { select('meas', i); });
      m.on('contextmenu', function (e) { L.DomEvent.stop(e); select('meas', i); showCtx(e.originalEvent.clientX, e.originalEvent.clientY, measPtMenu(i)); });
      measLayers.push(m); measMarkers.push(m);
    });
    var len = G.pathLength(pts), el = $('#meas-stats');
    if (area) {
      var ring = pts.length > 2 ? pts.concat([pts[0]]) : pts;
      el.innerHTML = '<div><span>Surface</span><b>' + (pts.length > 2 ? G.fmtArea(G.areaM2(pts)) : '—') + '</b></div><div><span>Périmètre</span><b>' + G.fmtDist(G.pathLength(ring)) + '</b></div>';
    } else el.innerHTML = '<div><span>Distance</span><b>' + G.fmtDist(len) + '</b></div><div><span>Points</span><b>' + pts.length + '</b></div>';
    renderLayerList(); refreshProfile(); applySel();
  }

  // ---------- Traces importées ----------
  var trackLayers = {};
  var palette = ['#b4232c', '#1a7f37', '#7a3db8', '#d97706', '#0e7490'];
  function renderTracks() {
    Object.keys(trackLayers).forEach(function (k) { trackLayers[k].forEach(function (l) { gTracks.removeLayer(l); }); }); trackLayers = {};
    S.tracks.forEach(function (t) {
      var ls = [];
      if (t.show !== false) {
        ls.push(L.polyline(t.coords, { color: '#fff', weight: 7, opacity: 0.85, interactive: false }).addTo(gTracks));
        ls.push(L.polyline(t.coords, { color: t.color, weight: 4, opacity: 0.95 }).addTo(gTracks).bindTooltip(esc(t.name), { sticky: true }));
        (t.wpts || []).forEach(function (w) {
          ls.push(L.circleMarker([w.lat, w.lon], { radius: 6, color: '#fff', weight: 2, fillColor: t.color, fillOpacity: 1 }).addTo(gTracks).bindTooltip(esc(w.name || 'Point')));
        });
      }
      trackLayers[t.id] = ls;
    });
    renderLayerList(); refreshProfile();
  }
  function findTrack(id) { return S.tracks.filter(function (t) { return String(t.id) === String(id); })[0]; }
  function importGpx(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var base = file.name.replace(/\.(gpx|kml|geojson|json)$/i, ''), res = /\.(geojson|json)$/i.test(file.name) ? G.parseGeoJson(fr.result, base) : /\.kml$/i.test(file.name) ? G.parseKml(fr.result, base) : G.parseGpx(fr.result, base);
        if (!res.tracks.length && !res.wpts.length) { toast('Aucune trace ni point dans ce fichier.'); return; }
        var added = [];
        res.tracks.forEach(function (t, i) {
          var tr = { id: Date.now() + i, name: t.name, coords: t.coords, ele: t.ele, color: palette[(S.tracks.length + i) % palette.length], show: true, wpts: i === 0 ? res.wpts : [] };
          S.tracks.push(tr); added.push(tr);
        });
        if (!res.tracks.length) S.tracks.push({ id: Date.now(), name: base + ' (points)', coords: res.wpts.map(function (w) { return [w.lat, w.lon]; }), color: palette[0], show: true, wpts: res.wpts });
        renderTracks();
        var b = L.latLngBounds([]); (added.length ? added : S.tracks.slice(-1)).forEach(function (t) { t.coords.forEach(function (c) { b.extend(c); }); });
        if (b.isValid()) fit(b, { padding: [60, 60] });
        if (added[0]) { S.profileSrc = 't' + added[0].id; refreshProfile(); }
        toast((res.tracks.length || 1) + ' trace(s) importée(s) (affichée(s) sur l’onglet Itinéraire).'); persist();
      } catch (e) { toast(e.message || 'Import impossible.'); }
    };
    fr.readAsText(file);
  }
  $('#file-gpx').addEventListener('change', function () { openFiles(this.files); this.value = ''; });
  (function dropGpx() {
    var dz = document.body;
    window.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); dz.classList.add('over'); } });
    window.addEventListener('dragleave', function (e) { if (!e.relatedTarget) dz.classList.remove('over'); });
    window.addEventListener('drop', function (e) {
      if (!e.dataTransfer || !e.dataTransfer.files.length) return;
      e.preventDefault(); dz.classList.remove('over');
      openFiles(e.dataTransfer.files);
    });
  })();

  /* ==== src/app/10-bibliotheque.js : panneau des calques, bibliothèque des tracés (sélection, impression groupée) ==== */
  // ---------- Panneau des calques ----------
  function layerMeta(l) {
    if (l.empty) return 'Vide';
    var d = l.data;
    if (l.type === 'route') return (loopOf(d) ? 'Boucle · ' : '') + (l.res ? G.fmtDist(l.res.dist) : d.wps.length + ' point(s)');
    if (l.type === 'az') return d.pts.length + ' points · ' + G.fmtDist(G.pathLength(d.pts));
    if (l.type === 'game') return d.shapes.length + (d.shapes.length > 1 ? ' éléments' : ' élément');
    return d.mode === 'area' ? G.fmtArea(G.areaM2(d.pts)) : G.fmtDist(G.pathLength(d.pts));
  }
  var TYPE_LABEL = { route: 'Itinéraire', az: 'Azimuts', meas: 'Mesure', game: 'Grand jeu' };
  function renderLayerList() {
    renderMyLayers();
    var el = $('#layer-list'); if (!el) return;
    var box = $('#tracks-box'); if (box) box.hidden = !S.tracks.length;
    el.innerHTML = S.tracks.map(function (t) {
      var v = t.show !== false;
      return '<li class="lrow' + (v ? '' : ' off') + '" data-k="t' + t.id + '"><button class="ibtn" data-a="vis" title="' + (v ? 'Masquer' : 'Afficher') + '" aria-label="Basculer">' + ic(v ? 'eye' : 'eye-off') + '</button><span class="lsw" style="background:' + esc(t.color) + '"></span>' +
        '<div class="lmeta"><b class="lname" data-a="rename" title="Double-clic pour renommer">' + esc(t.name) + '</b><small>Trace importée · ' + G.fmtDist(G.pathLength(t.coords)) + '</small></div>' +
        '<button class="ibtn" data-a="zoom" title="Centrer la carte" aria-label="Centrer">' + ic('target') + '</button><button class="ibtn danger" data-a="del" title="Supprimer" aria-label="Supprimer">' + ic('trash') + '</button></li>';
    }).join('');
  }
  function layerBounds(key) {
    var pts = [];
    if (key === 'route' || key === 'game' || key[0] === 'L') {
      var L0 = layersList(true).filter(function (l) { return l.key === key; })[0];
      if (L0 && L0.type === 'route') pts = L0.res ? L0.res.line : L0.data.wps.map(function (w) { return [w.lat, w.lon]; });
      else if (L0 && L0.type === 'game') pts = window.SM && SM.game ? SM.game.points(L0.data) : [];
      else if (L0) pts = L0.data.pts;
    } else if (key === 'az') pts = S.az.pts; else if (key === 'meas') pts = S.meas.pts;
    else { var t = findTrack(key.slice(1)); pts = t ? t.coords : []; }
    return pts.length ? L.latLngBounds(pts.map(ll)) : null;
  }
  $('#layer-list').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-a]'); if (!b) return;
    var k = b.closest('li').dataset.k, a = b.dataset.a;
    var L0 = layersList().filter(function (l) { return l.key === k; })[0];
    if (a === 'vis') {
      if (L0 && L0.active) { S.vis[L0.type] = !L0.vis; applyVis(); }
      else if (L0) { L0.item.vis = !L0.vis; renderStored(); }
      else { var t = findTrack(k.slice(1)); t.show = t.show === false; renderTracks(); }
      renderLayerList(); refreshProfile(); persist();
    } else if (a === 'zoom') {
      var bd = layerBounds(k); if (bd) fit(bd, bd.getNorthEast().equals(bd.getSouthWest()) ? { maxZoom: 16 } : { padding: [60, 60], maxZoom: 17 });
      S.profileSrc = k; refreshProfile();
    } else if (a === 'edit') { activate(L0.id); }
    else if (a === 'inv') { if (!L0.active) activate(L0.id); reverseRoute(); }
    else if (a === 'del') {
      if (k[0] === 't') { S.tracks = S.tracks.filter(function (t) { return 't' + t.id !== k; }); renderTracks(); persist(); }
      else removeLayer(k);
    }
  });
  $('#layer-list').addEventListener('dblclick', function (e) {
    var n = e.target.closest('.lname'); if (!n) return;
    var li = n.closest('li'), k = li.dataset.k, old = n.textContent;
    var inp = document.createElement('input'); inp.className = 'lname-in'; inp.value = old; inp.maxLength = 60;
    n.replaceWith(inp); inp.focus(); inp.select();
    var done = false;
    function commit(save) {
      if (done) return; done = true;
      var v = inp.value.trim();
      if (save && v) {
        if (k[0] === 't' && k !== 'route') { var t = findTrack(k.slice(1)); if (t) { t.name = v; renderTracks(); persist(); } } else renderLayerList(), renameLayer(k, v);
      } else renderLayerList();
    }
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') commit(true); else if (ev.key === 'Escape') commit(false); });
    inp.addEventListener('blur', function () { commit(true); });
  });

  // ---------- Bibliothèque : tous les tracés enregistrés dans ce navigateur ----------
  // Un clic ouvre un tracé ; l'œil l'affiche en plus sur la carte (et à l'impression) ; « Nouveau tracé » = retour à l'accueil + nouveau tracé.
  function libEntries() {
    var game = S.mode === 'game';
    return projList().filter(function (e) {
      var d = e.data || {};
      return game ? !!(d.game && d.game.shapes && d.game.shapes.length) : !!((d.route && !isEmpty('route', d.route)) || (d.az && !isEmpty('az', d.az)));
    }).sort(function (a, b) { return b.updated - a.updated; });
  }
  function libName(e) {
    var d = e.data || {}, n = e.name || '';
    if (d.name) return d.name;
    if (/ du \d{1,2}\/\d{1,2}\/\d{4}$/.test(n)) {   // ancien nom automatique : on préfère le nom donné au tracé
      var own = ['route', 'az', 'game'].filter(function (t) { return d[t] && d[t].name && !DEFAULT_NAME.test(d[t].name.trim()) && !isEmpty(t, Object.assign({ wps: [], pts: [], shapes: [] }, d[t])); })[0];
      if (own) return d[own].name.trim();
    }
    return n;
  }
  function libShown(pid) { return S.layers.some(function (l) { return l.pid === pid; }); }
  function libColor(t, taken) {
    var pal = t === 'route' ? ROUTE_PAL : AZ_PAL, i;
    for (i = 0; i < pal.length; i++) if (taken.indexOf(pal[i]) < 0) return pal[i];
    return pal[taken.length % pal.length];
  }
  function renderMyLayers() {
    var el = document.getElementById('lib-body'); if (!el) return;
    var game = S.mode === 'game';
    if (!VIEWER && SUB === 'library') projAutosave();
    var list = libEntries();
    var h = '<button type="button" class="btn-primary block" data-a="new">' + ic('plus') + 'Nouveau tracé</button>' +
      '<p class="help">' + (game ? 'Vos grands jeux enregistrés dans ce navigateur. Cliquez pour en ouvrir un.' : 'Vos tracés enregistrés dans ce navigateur. Cliquez sur un tracé pour l’ouvrir ; l’œil l’affiche aussi sur la carte, avec le tracé en cours (ils s’impriment alors tous).') + '</p>';
    var nsel = list.filter(function (e) { return LIBSEL[e.id]; }).length;
    if (list.length > 1 && !game) h += '<div class="lib-selbar' + (nsel ? ' on' : '') + '">' + (nsel
      ? '<b>' + nsel + ' sélectionné' + (nsel > 1 ? 's' : '') + '</b><button type="button" class="btn-ghost sm" data-a="sel-show">' + ic('eye') + 'Afficher</button><button type="button" class="btn-ghost sm" data-a="sel-print">' + ic('printer') + 'Imprimer</button><button type="button" class="btn-ghost sm" data-a="sel-hide">' + ic('eye-off') + 'Masquer</button><button type="button" class="linkbtn" data-a="sel-none">Aucun</button>'
      : '<small>Ctrl + clic ou Maj + clic pour en choisir plusieurs</small>') + '<button type="button" class="linkbtn" data-a="sel-all">Tout sélectionner</button></div>';
    h += '<ul class="layers lib-list">' + (list.length ? list.map(function (e) {
      var cur = e.id === S.pid, on = libShown(e.id), l0 = S.layers.filter(function (l) { return l.pid === e.id; })[0];
      var col = cur ? (S[S.mode === 'az' ? 'az' : 'route'].color) : (l0 ? l0.data.color : '#c9ccdc');
      return '<li class="lrow lib-row' + (cur ? ' active' : '') + (on ? ' on' : '') + (LIBSEL[e.id] ? ' picked' : '') + '" data-pid="' + e.id + '">' +
        (cur || game ? '<span class="lib-cur">' + (cur ? 'En cours' : '') + '</span>' : '<button class="ibtn" data-a="vis" title="' + (on ? 'Retirer de la carte' : 'Afficher aussi sur la carte') + '" aria-label="Afficher sur la carte">' + ic(on ? 'eye' : 'eye-off') + '</button>') +
        (game ? '' : '<span class="lsw" style="background:' + esc(col) + '"></span>') +
        '<div class="lmeta" data-a="open" title="' + (cur ? 'Tracé en cours' : 'Ouvrir ce tracé') + ' · double-clic : renommer"><b class="lname">' + esc(libName(e)) + '</b>' + (e.partage ? '<span class="lib-share" title="' + (e.partage.fin ? 'Ancien partage en direct (terminé)' : 'Partage en direct en cours (' + esc(e.partage.role) + ')') + '">' + (e.partage.fin ? 'Partage terminé' : 'Partage') + '</span>' : '') + '<small>' + esc((e.kinds || []).join(' · ')) + ' · ' + fmtWhen(e.updated) + '</small></div>' +
        (cur ? '' : '<button class="ibtn danger" data-a="del" title="Supprimer ce tracé" aria-label="Supprimer">' + ic('trash') + '</button>') + '</li>';
    }).join('') : '<li class="pr-none">Aucun tracé enregistré pour le moment : tracez sur la carte, il apparaîtra ici tout seul.</li>') + '</ul>';
    h += '<button type="button" class="btn-ghost block" data-a="file">' + ic('upload') + 'Importer un PDF, GPX ou KML…</button>';
    el.innerHTML = h;
  }
  // affiche à côté du tracé en cours les itinéraires et azimuts d'un tracé enregistré
  function addFromData(o, pid) {
    o = G.nettoyer(o); var src = [], n = 0, b = null;
    if (pid) { if (pid === S.pid) return 0; S.layers = S.layers.filter(function (l) { return l.pid !== pid; }); }   // jamais deux fois le même travail
    var have = {}; ['route', 'az'].forEach(function (t) { have[traceSig(t, S[t])] = 1; }); S.layers.forEach(function (l) { have[traceSig(l.type, l.data)] = 1; });
    ['route', 'az'].forEach(function (t) { if (o && o[t] && !isEmpty(t, o[t])) src.push({ t: t, data: o[t], res: t === 'route' ? (o.res || null) : null }); });
    // les tracés propres à ce travail seulement : pas les copies d'autres travaux qu'il affichait lui-même (source des doublons)
    ((o && o.layers) || []).forEach(function (l) { if (l && l.data && !l.pid && (l.type === 'route' || l.type === 'az')) src.push({ t: l.type, data: l.data, res: l.res || null }); });
    src = src.filter(function (x) { var k = traceSig(x.t, x.data); if (!k || have[k]) return false; have[k] = 1; return true; });
    src.forEach(function (x) {
      var t = x.t; if (isEmpty(t, x.data)) return;
      var taken = [S[t].color].concat(S.layers.filter(function (l) { return l.type === t; }).map(function (l) { return l.data.color; }));
      var d = Object.assign(FRESH[t](null, S.layers.length + 2), x.data); d.id = nid(); d.color = libColor(t, taken);
      if (t === 'route') d.wps = x.data.wps || []; else d.pts = x.data.pts || [];
      var res = x.res && x.res.line ? { line: x.res.line, dist: x.res.dist, dur: x.res.dur, bounds: x.res.bounds, directs: x.res.directs || [], nat: x.res.nat || [], portions: x.res.portions || [] } : null;
      S.layers.push({ type: t, vis: true, data: d, res: res, pid: pid || null }); n++;
      var pts = res ? res.line : (t === 'route' ? d.wps.map(function (w) { return [w.lat, w.lon]; }) : d.pts);
      if (pts.length) { var bb = L.latLngBounds(pts.map(ll)); b = b ? b.extend(bb) : bb; }
    });
    if (!n) { toast('Aucun itinéraire ni parcours dans ce tracé.'); return 0; }
    applyVis(); renderStored(); renderLayerList(); refreshProfile(); persist();
    if (b && b.isValid()) fit(b, { padding: [70, 70], maxZoom: 16 });
    return n;
  }
  function projLinkFor(items) {
    var o = { app: 'ScoutMap', v: 1, name: '', rail: 'route', base: S.base, ov: S.ov, grid: S.grid, layers: [] };
    var main = items.filter(function (x) { return x.type === 'route'; })[0] || items[0]; if (!main) return Promise.reject(new Error('rien'));
    items.forEach(function (it) {
      var rec = { type: it.type, vis: true, data: it.data, res: it.res || null };
      if (it === main) { o.rail = it.type; o.name = it.name || ''; o[it.type] = it.data; if (it.type === 'route' && it.res) o.res = it.res; }
      else o.layers.push(rec);
    });
    return projEncode(o).then(function (t) { return APP_URL + '#projet=' + t; });
  }
  function openProj(pid) {
    var e = projList().filter(function (x) { return x.id === pid; })[0]; if (!e) return;
    projAutosave(); loadProject(e.data, e.id); showSub(null);
  }
  function newTrace(t) {
    projAutosave();
    newProject(t || (S.mode === 'az' ? 'az' : S.mode === 'game' ? 'game' : 'route'));
  }
  // sélection de plusieurs tracés (Ctrl / Cmd + clic, Maj + clic pour une plage), puis Afficher, Imprimer ou Masquer d'un coup
  var LIBSEL = {}, libAnchor = 0;
  function libSelected() { return libEntries().filter(function (x) { return LIBSEL[x.id]; }); }
  function libShowSel() {
    var n = 0; libSelected().forEach(function (x) { if (x.id !== S.pid && !libShown(x.id)) n += addFromData(x.data, x.id) ? 1 : 0; });
    return n;
  }
  function libClick(e) {
    var host = e.target.closest('#lib-body'); if (!host) return;
    var b = e.target.closest('[data-a]'); if (!b) return;
    var a = b.dataset.a, li = b.closest('li'), pid = li ? +li.dataset.pid : 0;
    if (a === 'new') { newTrace(); return; }
    if (a === 'sel-all') { libEntries().forEach(function (x) { LIBSEL[x.id] = 1; }); renderMyLayers(); return; }
    if (a === 'sel-none') { LIBSEL = {}; renderMyLayers(); return; }
    if (a === 'sel-show') { libShowSel(); renderMyLayers(); return; }
    if (a === 'sel-hide') { var ids = libSelected().map(function (x) { return x.id; }); S.layers = S.layers.filter(function (l) { return ids.indexOf(l.pid) < 0; }); applyVis(); renderStored(); renderLayerList(); refreshProfile(); persist(); renderMyLayers(); return; }
    if (a === 'sel-print') {
      // n'imprime que la sélection : les autres tracés affichés sont retirés de la carte, la sélection y est ajoutée
      var keep = libSelected().map(function (x) { return x.id; });
      S.layers = S.layers.filter(function (l) { return !l.pid || keep.indexOf(l.pid) >= 0; });
      libShowSel(); applyVis(); renderStored(); renderLayerList(); persist(); renderMyLayers(); if (SM.openPdf) SM.openPdf({ group: true, pids: keep }); return;
    }
    if (a === 'open' && pid && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      e.preventDefault();
      if (e.shiftKey && libAnchor) {
        var ls = libEntries().map(function (x) { return x.id; }), i0 = ls.indexOf(libAnchor), i1 = ls.indexOf(pid);
        if (i0 >= 0 && i1 >= 0) { if (!(e.ctrlKey || e.metaKey)) LIBSEL = {}; ls.slice(Math.min(i0, i1), Math.max(i0, i1) + 1).forEach(function (id) { LIBSEL[id] = 1; }); }
      } else { if (LIBSEL[pid]) delete LIBSEL[pid]; else LIBSEL[pid] = 1; libAnchor = pid; }
      renderMyLayers(); return;
    }
    if (a === 'open' && pid) libAnchor = pid;
    if (a === 'file') { $('#file-layer').click(); return; }
    var ent = pid ? projList().filter(function (x) { return x.id === pid; })[0] : null; if (!ent) return;
    if (a === 'open') { if (pid !== S.pid) openProj(pid); else showSub(null); }
    else if (a === 'vis') {
      if (libShown(pid)) { S.layers = S.layers.filter(function (l) { return l.pid !== pid; }); applyVis(); renderStored(); renderLayerList(); refreshProfile(); persist(); }
      else addFromData(ent.data, pid);
    } else if (a === 'del') {
      if (!confirm('Supprimer « ' + ent.name + ' » de ce navigateur ?')) return;
      projStore(projList().filter(function (x) { return x.id !== pid; }));
      S.layers = S.layers.filter(function (l) { return l.pid !== pid; });
      renderStored(); renderLayerList(); refreshProfile(); persist();
    }
  }
  document.addEventListener('click', libClick);
  // renommer (double-clic sur le nom)
  document.addEventListener('dblclick', function (e) {
    var n = e.target.closest && e.target.closest('#lib-body .lib-row .lname'); if (!n) return;
    var li = n.closest('li'), pid = +li.dataset.pid, ent = projList().filter(function (x) { return x.id === pid; })[0]; if (!ent) return;
    var inp = document.createElement('input'); inp.className = 'lname-in'; inp.value = libName(ent); inp.maxLength = 60; n.replaceWith(inp); inp.focus(); inp.select();
    var done = false;
    function commit(save) {
      if (done) return; done = true; var v = inp.value.trim();
      if (save && v) {
        if (pid === S.pid) { S.name = v; $('#proj-name').value = v; persist(); projAutosave(); }
        else { var l = projList(); l.forEach(function (x) { if (x.id === pid) { x.name = v; if (x.data) x.data.name = v; } }); projStore(l); }
        // le tracé affiché sur la carte prend aussi le nouveau nom (pas de copie avec l'ancien nom à l'impression)
        S.layers.forEach(function (ly) { if (ly.pid === pid) ly.data.name = v; }); renderLayerList(); persist();
      }
      renderMyLayers();
    }
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') commit(true); else if (ev.key === 'Escape') commit(false); });
    inp.addEventListener('blur', function () { commit(true); });
  });
  ['route', 'az'].forEach(function (t) {
    var nb = document.getElementById(t + '-new'); if (nb) nb.addEventListener('click', function () { newTrace(t); });
    var lb = document.getElementById(t + '-lib'); if (lb) lb.addEventListener('click', function () { showSub('library'); });
  });
  // import : un PDF imprimé par ScoutMap devient un tracé de la bibliothèque ; un GPX / KML s'ajoute au tracé en cours
  $('#file-layer').addEventListener('change', function () {
    var files = Array.prototype.slice.call(this.files); this.value = '';
    files.forEach(function (f) {
      if (/\.(gpx|kml|geojson)$/i.test(f.name)) { if (S.mode !== 'route' && S.mode !== 'az') setRail('route'); importGpx(f); return; }
      fileToProject(f).then(function (o) {
        if (!o) throw new Error('Ce fichier ne contient pas de travail ScoutMap.');
        var kinds = []; if (o.route && !isEmpty('route', o.route)) kinds.push('Itinéraire' + (o.res && o.res.dist ? ' ' + G.fmtDist(o.res.dist) : '')); if (o.az && !isEmpty('az', o.az)) kinds.push('Azimuts'); if (o.game && o.game.shapes && o.game.shapes.length) kinds.push('Grand jeu');
        if (!kinds.length) throw new Error('Aucun tracé dans ce fichier.');
        var name = o.name || (o.route && o.route.name) || f.name.replace(/\.[^.]+$/, '');
        var list = projList(); list.push({ id: nid(), name: name, updated: Date.now(), kinds: kinds, data: o }); projStore(list.slice(-60));
        renderMyLayers(); toast('« ' + name + ' » ajouté à la bibliothèque.');
      }).catch(function (er) { toast(er.message || 'Ouverture impossible.'); });
    });
  });
  $('#pop-tabs').addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (b) popTab(b.dataset.tab); });
  $('#ov-none').addEventListener('click', function () { OVERS.forEach(function (k) { S.ov[k] = false; }); applyLayers(); persist(); });
  /* ==== src/app/11-projets-fichiers.js : travaux enregistrés dans le navigateur, ouverture et enregistrement de fichiers, page web ==== */
  // ---------- Travaux enregistrés dans le navigateur, fichiers .json / .html, ouverture ----------
  var PKEY = 'scoutmap.projects', APP_URL = 'https://fsggb.github.io/ScoutMap/';
  function projList() { try { var a = JSON.parse(localStorage.getItem(PKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function projStore(list) { try { localStorage.setItem(PKEY, JSON.stringify(list)); return true; } catch (e) { toast('Le stockage du navigateur est plein : téléchargez vos travaux pour les garder.'); return false; } }
  function projData(withRes) {
    var o = { app: 'ScoutMap', v: 1, partage: S.partage || undefined, name: S.name || '', rail: S.rail, base: S.base, ov: S.ov, route: S.route, az: S.az, game: S.game, gameStyle: S.gameStyle, grid: S.grid, tracks: S.tracks,
      layers: S.layers.filter(function (l) { return l.type === 'route' || l.type === 'az'; }).map(function (l) { return { type: l.type, vis: l.vis !== false, data: l.data, res: l.res || null, pid: l.pid || null }; }) };
    if (withRes && RT.route && RT.route.line) {
      o.res = { line: RT.route.line, dist: RT.route.dist, dur: RT.route.dur, bounds: RT.route.bounds, directs: RT.route.directs || [], nat: RT.route.nat || [],
        portions: (RT.route.portions || []).map(function (q) { return { start: q.start, end: q.end, distance: q.distance, duration: q.duration, steps: [] }; }) };
    }
    return o;
  }
  function projKinds() {
    var k = [];
    if (S.route.wps.length) k.push('Itinéraire' + (RT.route ? ' ' + G.fmtDist(RT.route.dist) : ''));
    if (S.az.pts.length) k.push('Azimuts');
    if (S.game.shapes.length) k.push('Grand jeu');
    if (S.tracks.length) k.push('Trace importée');
    return k;
  }
  var DEFAULT_NAME = /^(Itinéraire|Azimuts|Grand jeu|Mesure) \d+$|^Sans nom$/;
  function projName() {
    if (S.name) return S.name;
    // pas de nom de travail : le nom donné à l'itinéraire (ou aux azimuts) s'il a été changé
    var own = ['route', 'az', 'game'].filter(function (t) { return !isEmpty(t, S[t]) && S[t].name && !DEFAULT_NAME.test(S[t].name.trim()); })[0];
    if (own) return S[own].name.trim();
    var k = projKinds()[0] || 'Travail';
    return k.split(' ')[0] + ' du ' + new Date().toLocaleDateString('fr-FR');
  }
  function projAutosave() {
    var kinds = projKinds(); if (NOSAVE || !kinds.length || (VIEWER && !S.partage)) return;
    var eid = (S.partage && S.partage.pid) || S.pid;     // un travail partagé garde un identifiant stable : une seule ligne dans la bibliothèque
    var list = projList().filter(function (e) { return e.id !== eid; });
    var pd = projData(true);
    if (pd.res && pd.res.line) { var ln = pd.res.line.map(function (p) { return [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5]; }); pd.res = Object.assign({}, pd.res, { line: ln.length > 4000 ? ln.filter(function (p, i) { return i % Math.ceil(ln.length / 4000) === 0 || i === ln.length - 1; }) : ln }); }
    list.push({ id: eid, name: projName(), updated: Date.now(), kinds: kinds, data: pd, partage: S.partage || undefined });
    list.sort(function (a, b) { return b.updated - a.updated; });
    projStore(list.slice(0, 400));   // la place du navigateur prévient bien avant (projStore) : aucun travail ne disparaît en silence
  }
  function safeName(s) { return (s || 'scoutmap').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'scoutmap'; }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  function loadProject(o, id, opts) {
    if (!o || o.app !== 'ScoutMap') throw new Error('Ce fichier n’est pas un travail ScoutMap.');
    o = G.nettoyer(o);
    S.pid = id || nid(); S.name = o.name || ''; S.partage = o.partage || undefined; $('#proj-name').value = S.name;
    S.route = Object.assign(freshRoute(null, 1), o.route || {}); S.route.wps = (o.route && o.route.wps) || [];
    S.az = Object.assign(freshAz(null, 1), o.az || {}); S.az.pts = (o.az && o.az.pts) || [];
    S.game = Object.assign(freshGame(null, 1), o.game || {}); S.game.shapes = (o.game && o.game.shapes) || [];
    if (o.gameStyle) Object.assign(S.gameStyle, o.gameStyle);
    S.tracks = o.tracks || [];
    S.layers = (Array.isArray(o.layers) ? o.layers : []).filter(function (l) { return l && l.data && (l.type === 'route' || l.type === 'az'); }).map(function (l) {
      var d = Object.assign(FRESH[l.type](null, 1), l.data); if (l.type === 'route') d.wps = l.data.wps || []; else d.pts = l.data.pts || []; if (!d.id) d.id = nid();
      return { type: l.type, vis: l.vis !== false, data: d, res: l.res || null, pid: l.pid || null };
    });
    // tracés d'autres travaux affichés à côté : on reprend leur dernière version (sinon une copie ancienne s'imprimait en plus)
    (function () {
      var refs = {}, lib = {}; projList().forEach(function (e) { if (e && e.data) lib[e.id] = e; });
      var keep = S.layers.filter(function (l) { return !l.pid; });
      S.layers.forEach(function (l) { if (l.pid && l.pid !== S.pid && lib[l.pid]) refs[l.pid] = 1; });
      S.layers = keep;
      Object.keys(refs).forEach(function (k) { var e = lib[k], d = G.nettoyer(e.data) || {}; ['route', 'az'].forEach(function (t) {
        if (!d[t] || isEmpty(t, Object.assign({ wps: [], pts: [] }, d[t]))) return;
        var x = Object.assign(FRESH[t](null, 1), d[t]); if (t === 'route') x.wps = d[t].wps || []; else x.pts = d[t].pts || []; x.id = nid();
        S.layers.push({ type: t, vis: true, data: x, res: t === 'route' && d.res && d.res.line ? d.res : null, pid: +k });
      }); });
      var seen = {}; ['route', 'az'].forEach(function (t) { seen[traceSig(t, S[t])] = 1; });
      S.layers = S.layers.filter(function (l) { var k = traceSig(l.type, l.data); if (!k) return true; if (seen[k]) return false; seen[k] = 1; return true; });
    })();
    if (o.base) o.base = baseActuelle(o.base);
    if (o.base && LAYERS[o.base] && LAYERS[o.base].base && !LAYERS[o.base].hidden) S.base = o.base;
    S.grid = o.grid && o.grid.type ? { type: o.grid.type } : { type: 'none' }; if (window.SM && SM.grid) SM.grid.apply();
    sansInfos(); if (o.ov) Object.assign(S.ov, o.ov);
    RT.route = o.res && o.res.line ? { line: o.res.line, dist: o.res.dist, dur: o.res.dur, bounds: o.res.bounds, directs: o.res.directs || [], nat: o.res.nat || [], portions: o.res.portions || [], back: { runs: [], total: 0 } } : null;
    var rail = ['route', 'az', 'game'].indexOf(o.rail) >= 0 ? o.rail : (S.route.wps.length ? 'route' : S.az.pts.length ? 'az' : S.game.shapes.length ? 'game' : 'route');
    select(null); applyVis(); applyLayers(); syncRouteUi(); refreshRouteView(); renderAz(); renderTracks(); renderLayerList(); if (window.SM && SM.game) SM.game.render();
    showHome(false); setRail(rail); setTool(rail === 'game' ? 'game' : 'pan'); persist();
    syncNames();
    var first = (rail === 'route' || rail === 'az') && isEmpty(rail, S[rail]) ? S.layers.filter(function (l) { return l.type === rail; })[0] : null;
    if (!(opts && opts.keepView)) hVide();   // « Annuler » ne doit pas ramener le tracé d'un autre travail dans celui-ci
    if (first) { activate(first.data.id); return; }
    var b = layerBounds(rail === 'route' ? 'route' : rail); if (!(opts && opts.keepView) && b && b.isValid && b.isValid()) fit(b, { padding: [70, 70], maxZoom: 16 });
  }
  function downloadText(name, text, mime) { download(name, text, mime); }
  // Jeton des cartes IGN pour une page exportée : hors de nos sites, le serveur ne sait plus d'où vient la page. Il le signe pour la zone du travail seulement (environ 20 km de marge).
  function jetonCartes(data) {
    var b = L.latLngBounds([]);
    (function voir(v, n) {
      if (!v || typeof v !== 'object' || n > 9) return;
      if (Array.isArray(v) && v.length >= 2 && v.length <= 3 && typeof v[0] === 'number' && typeof v[1] === 'number') { if (Math.abs(v[0]) <= 72 && Math.abs(v[0]) > 1 && Math.abs(v[1]) <= 180) b.extend([v[0], v[1]]); return; }
      var lo = typeof v.lon === 'number' ? v.lon : v.lng; if (typeof v.lat === 'number' && typeof lo === 'number') b.extend([v.lat, lo]);
      Object.keys(v).forEach(function (k) { voir(v[k], n + 1); });
    })([data.route, data.az, data.game, data.layers, data.tracks, data.res && data.res.line], 0);
    if (!b.isValid()) b = L.latLngBounds(map.getBounds().getSouthWest(), map.getBounds().getNorthEast());
    var zone = [b.getSouth() - 0.18, b.getWest() - 0.26, b.getNorth() + 0.18, b.getEast() + 0.26];
    return fetch('https://scouthub.fsggb.workers.dev/ign/jeton', { method: 'POST', body: JSON.stringify({ zone: zone }) }).then(function (r) { return r.json(); }).then(function (j) { return /^[\w-]+\.[0-9a-f]+$/.test(j.jeton || '') ? j.jeton : ''; }).catch(function () { return ''; });
  }
  function exportHtml(dataOverride, nameOverride) {
    var data = dataOverride && dataOverride.app ? dataOverride : projData(true), fname = (nameOverride || projName());
    var dir = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, ''), page = location.href.split('#')[0].split('?')[0];
    toast('Préparation de la page web…');
    function get(u, bin) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('Fichier introuvable : ' + u); return bin ? r.blob() : r.text(); }); }
    function dataUri(blob) { return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.readAsDataURL(blob); }); }
    Promise.all([get(/\.html?$/.test(page) ? page : dir + 'index.html'), jetonCartes(data)]).then(function (deb) {
      var html = deb[0], cartes = deb[1], jobs = [];
      html = html.replace(/<link rel="stylesheet" href="((?:css|js)\/[^"?]+\.css)(\?[^"]*)?">/g, function (m, u) { var k = jobs.length; jobs.push(get(dir + u)); return '@@CSS' + k + '@@'; });
      html = html.replace(/<script src="(js\/[^"?]+)(\?[^"]*)?"><\/script>/g, function (m, u) { var k = jobs.length; jobs.push(get(dir + u)); return '@@JS' + k + '@@'; });
      html = html.replace(/<script[^>]* src="\/(?:ScoutHub|intranet)\/[^>]*><\/script>/g, '');
      var IMAGES = ['assets/fsggb.png', 'assets/scoutmap-logo-blanc.png', 'assets/scoutmap-logo.png'], logo = Promise.all(IMAGES.map(function (u) { return get(dir + u, true).then(dataUri).catch(function () { return ''; }); }));
      // un grand jeu emporte sa bibliothèque d'icônes (sinon les éléments ne s'afficheraient pas dans la page seule)
      var needLib = !!(data.game && data.game.shapes && data.game.shapes.length), lib = needLib ? [get(dir + 'js/themes.js'), get(dir + 'js/themes-art.js').catch(function () { return ''; })] : [];
      return Promise.all(jobs.concat([logo]).concat(lib)).then(function (res) {
        var lg = res[jobs.length], first = true, libTxt = needLib ? '<script>' + res[jobs.length + 1].replace(/<\/script/g, '<\\/script') + '</script>\n' + (res[jobs.length + 2] ? '<script>' + res[jobs.length + 2].replace(/<\/script/g, '<\\/script') + '</script>\n' : '') : '';
        html = html.replace(/@@(CSS|JS)(\d+)@@/g, function (m, kind, k) {
          var txt = res[+k].replace(/<\/script/g, '<\\/script');
          if (kind === 'CSS') return '<style>' + res[+k] + '</style>';
          var pre = '';
          if (first) { first = false; pre = libTxt + '<script id="scoutmap-data" type="application/json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>\n<script>window.SM_VIEWER=true;window.SM_CARTES="' + cartes + '";</script>\n'; }
          return pre + '<script>' + txt + '</script>';
        });
        IMAGES.forEach(function (u, i) { if (lg[i]) html = html.split(u).join(lg[i]); });
        html = html.replace('<head>', '<head>\n<!-- Page ScoutMap (FSGGB) : tous les éléments du raid sont dans <script id="scoutmap-data"> (JSON). Ouvrez ce fichier dans ScoutMap (Fichier > Ouvrir) pour le modifier. -->');
        download(safeName(fname) + '.html', html, 'text/html');
        var secret = data.game && (data.game.shapes || []).some(function (x) { return x.reponse || x.code; });
        if (!cartes) toast('La carte IGN SCAN 25 ne s’affichera pas dans cette page : le serveur n’a pas donné son jeton. Recommencez l’export avec une connexion.', { kind: 'warn', level: 'important' });
        toast(secret ? 'Page web enregistrée. Attention : elle contient les réponses et les codes du jeu, gardez-la pour les chefs.' : 'Page web enregistrée : elle s’ouvre dans n’importe quel navigateur, sans outils d’édition.', secret ? { kind: 'warn', level: 'important' } : undefined);
      });
    }).catch(function (e) { toast('Export impossible : ' + (e.message || 'erreur')); });
  }

  // ---------- Travail <-> texte (liens #projet= et données cachées dans les PDF) ----------
  function bytesB64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64Bytes(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var bin = atob(t), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function pipeBytes(u8, stream) { return new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function projEncode(o) {
    var json = JSON.stringify(o);
    if (typeof CompressionStream === 'undefined') return Promise.resolve(b64e(json));
    return pipeBytes(new TextEncoder().encode(json), new CompressionStream('deflate-raw')).then(function (z) { return 'z' + bytesB64(z); }, function () { return b64e(json); });
  }
  function projDecode(t) {
    if (t.charAt(0) !== 'z') { try { return Promise.resolve(JSON.parse(b64d(t))); } catch (e) { return Promise.reject(e); } }
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Ce navigateur ne sait pas relire ce fichier : essayez avec un navigateur récent.'));
    return pipeBytes(b64Bytes(t.slice(1)), new DecompressionStream('deflate-raw')).then(function (u) { return JSON.parse(new TextDecoder().decode(u)); });
  }
  // lien « ouvrir ce travail dans ScoutMap » (mis, invisible, dans les PDF imprimés)
  function projLink() {
    var o = projData(true);
    return projEncode(o).then(function (t) {
      if (t.length > 1500000) { o = projData(false); return projEncode(o).then(function (t2) { return APP_URL + '#projet=' + t2; }); }
      return APP_URL + '#projet=' + t;
    });
  }
  // cherche le travail caché dans un PDF imprimé par ScoutMap (le lien est écrit en clair dans le fichier)
  function pdfProject(buf) {
    var u = new Uint8Array(buf), txt = '';
    for (var i = 0; i < u.length; i += 16384) txt += String.fromCharCode.apply(null, u.subarray(i, i + 16384));
    var re = /#projet=([A-Za-z0-9_\-]+)/g, m, best = null;
    while ((m = re.exec(txt))) { if (!best || m[1].length > best.length) best = m[1]; }
    if (!best) return Promise.resolve(null);
    return projDecode(best);
  }
  function fileToProject(f) {
    return new Promise(function (ok, ko) {
      var fr = new FileReader(), pdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
      fr.onerror = function () { ko(new Error('Lecture impossible.')); };
      fr.onload = function () {
        try {
          if (pdf) { pdfProject(fr.result).then(function (o) { if (!o) throw new Error('Ce PDF ne contient pas de travail ScoutMap (seuls les PDF imprimés par ScoutMap se relisent).'); ok(o); }).catch(ko); return; }
          var txt = String(fr.result), o = null;
          if (/\.html?$/i.test(f.name)) { var m = /<script id="scoutmap-data" type="application\/json">([\s\S]*?)<\/script>/.exec(txt); if (!m) throw new Error('Cette page ne contient pas de travail ScoutMap.'); o = JSON.parse(m[1]); }
          else o = JSON.parse(txt);
          ok(o && o.app === 'ScoutMap' ? o : null);
        } catch (e) { ko(e); }
      };
      if (pdf) fr.readAsArrayBuffer(f); else fr.readAsText(f);
    });
  }
  function openFiles(files) {
    Array.prototype.forEach.call(files, function (f) {
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { fileToProject(f).then(function (o) { loadProject(o); toast('Travail retrouvé dans le PDF : ' + (o.name || f.name)); }).catch(function (e) { toast(e.message || 'Ouverture impossible.'); }); return; }
      if (/\.(gpx|kml)$/i.test(f.name)) { if (S.mode !== 'route') setRail('route'); showHome(false); importGpx(f); return; }
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var txt = String(fr.result), o = null;
          if (/\.html?$/i.test(f.name)) { var m = /<script id="scoutmap-data" type="application\/json">([\s\S]*?)<\/script>/.exec(txt); if (!m) throw new Error('Cette page ne contient pas de travail ScoutMap.'); o = JSON.parse(m[1]); }
          else { o = JSON.parse(txt); }
          if (o && o.app === 'ScoutMap') { loadProject(o); toast('Travail ouvert : ' + (o.name || f.name)); }
          else if (/\.(geo)?json$/i.test(f.name)) { if (S.mode !== 'route') setRail('route'); showHome(false); importGpx(f); }
          else throw new Error('Format non reconnu.');
        } catch (e) { toast(e.message || 'Ouverture impossible.'); }
      };
      fr.readAsText(f);
    });
  }
  function sansInfos() { OVERS.forEach(function (k) { S.ov[k] = false; }); }
  function newProject(t) {
    sansInfos(); applyLayers(); resetAll(false); S.pid = nid(); showHome(false); setRail(t); hVide();
    if (t === 'game' && window.SM && SM.game && SM.game.wizard) SM.game.wizard();
    if (isMobile()) { S.panelOpen = false; applyPanel(); persist(); }
  }
  function fmtWhen(ts) { return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  function renderHome() {
    var list = projList().sort(function (a, b) { return b.updated - a.updated; });
    $('#proj-rows').innerHTML = list.length ? list.map(function (e) {
      return '<li data-id="' + e.id + '"><button class="pr-open" data-a="open"><b>' + esc(e.name) + '</b><small>' + esc((e.kinds || []).join(' · ')) + ' · ' + fmtWhen(e.updated) + '</small></button>' +
        '<button class="ibtn" data-a="dl" title="Enregistrer ce travail (page web .html)" aria-label="Télécharger">' + ic('download') + '</button><button class="ibtn danger" data-a="del" title="Supprimer" aria-label="Supprimer">' + ic('trash') + '</button></li>';
    }).join('') : '<li class="pr-none">Aucun travail enregistré pour le moment : ils apparaîtront ici automatiquement.</li>';
    if (accOuvert()) accTravaux();
  }
  function resetAll(ask) {
    if (ask && !confirm('Effacer le travail en cours ? (il reste dans la liste de l’accueil tant que vous ne le supprimez pas)')) return;
    S.route = freshRoute(null, 1); S.az = freshAz(null, 1); S.meas = freshMeas(null, 1); S.game = freshGame(null, 1); S.layers = []; S.tracks = []; S.name = '';
    S.vis = { route: true, az: true, meas: true, game: true }; RT.route = null; select(null); applyVis();
    $('#proj-name').value = ''; S.pid = nid();
    syncRouteUi(); refreshRouteView(); renderAz(); renderMeas(); renderTracks(); renderStored(); renderLayerList(); if (window.SM && SM.game) SM.game.render(); persist();
    if (ask) showHome(true);
  }
  $('#proj-name').addEventListener('input', function () { S.name = this.value; persist(); });

  /* ==== src/app/12-fenetres-export.js : liens #projet=, fenêtres Fonds et Échelle, export GPX, clic sur la carte ==== */
  // ---------- Fonds, couches, netteté (fenêtres flottantes) ----------
  // Les vignettes des fonds ne sont chargées qu'à la première ouverture du panneau.
  function loadThumbs() { $$('#base-grid img[data-src]').forEach(function (i) { if (i.dataset.src) { i.src = i.dataset.src; i.dataset.src = ''; var b = i.closest('button'); if (b && b.dataset.base === 'scan25' && SCAN25.cfg && SCAN25.cfg.hub) s25Thumb(i); } }); }
  // Version du site (identifiant du déploiement, lu dans l'adresse du script) et mise à jour forcée : efface le cache hors connexion et recharge.
  var SITE_V = (function () { var s = document.querySelector('script[src*="js/app.js"]'), m = s && /[?&]v=([0-9a-f]{6,})/.exec(s.src); return m ? m[1] : 'locale'; })();
  function forceUpdate() {
    var jobs = [];
    if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }));
    if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('sm-shell-') === 0; }).map(function (k) { return caches.delete(k); })); }));
    Promise.all(jobs).catch(function () {}).then(function () { toast('Mise à jour… rechargement'); setTimeout(function () { location.reload(); }, 400); });
  }
  function togglePop(id, force) {
    if (id === 'layer-pop') { loadThumbs(); $('#lp-sources').innerHTML = 'Sources : ' + attrCtl.getContainer().innerHTML; }
    if (id === 'off-pop' && window.SM && SM.offRender) SM.offRender();
    ['layer-pop', 'scale-pop', 'off-pop'].forEach(function (p) { $('#' + p).hidden = p !== id ? true : (force ? false : !$('#' + p).hidden); });
  }
  function closePops() { $('#layer-pop').hidden = true; $('#scale-pop').hidden = true; $('#off-pop').hidden = true; }
  $('#layer-btn').addEventListener('click', function () { togglePop('layer-pop'); });
  $('#scale-btn').addEventListener('click', function () { togglePop('scale-pop'); });
  $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { $('#' + b.dataset.close).hidden = true; }); });
  document.addEventListener('mousedown', function (e) {
    if (!e.target.closest('.pop,.layerbtn,.scalebtn,#open-basemaps')) closePops();
  });
  $('#base-grid').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.more) { baseMore = !baseMore; renderBaseGrid(); return; }
    if (!b.dataset.base) return;
    S.base = b.dataset.base; if (BASE_MAIN.indexOf(S.base) >= 0) baseMore = false;
    applyLayers(); renderBaseGrid(); persist();
  });
  $('#ov-grid').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { S.ov[b.dataset.ov] = !S.ov[b.dataset.ov]; applyLayers(); persist(); } });
  // Groupes de fonds : cartes actuelles, photographies, cartes anciennes (du plus récent au plus ancien)
  var BASEGROUPS = [['Cartes actuelles', ['plan', 'planhd', 'scan25', 'otm', 'osm', 'osmfr', 'cyclosm']], ['Photographies aériennes', ['ortho', 'esri', 'photo1950']], ['Relief LiDAR', ['lidarsurf']], ['Cartes anciennes', ['carte1950', 'etat', 'cassiniroi', 'cassini']]];
  var BASEYEAR = { carte1950: '≈ 1950', etat: '1820-1866', cassiniroi: 'XVIIIe siècle', cassini: 'XVIIIe siècle', photo1950: '1950-1965' };
  // Un fond est déconseillé quand l'échelle demandée oblige à l'agrandir bien au-delà de sa finesse d'origine
  function baseFit(k, scale, lat) {
    var d = LAYERS[k]; if (!d || !scale) return { ok: true };
    var z = zoomFor(scale, lat == null ? 45 : lat), over = z - d.n;
    if (over > 1.6) return { ok: false, text: 'Trop flou à 1 : ' + Number(scale).toLocaleString('fr-FR') + ' (données prévues pour des échelles plus petites)' };
    return { ok: true };
  }
  function baseOrdered() { var out = []; BASEGROUPS.forEach(function (g) { g[1].forEach(function (k) { if (LAYERS[k] && !LAYERS[k].hidden && out.indexOf(k) < 0) out.push(k); }); }); BASES.forEach(function (k) { if (!LAYERS[k].hidden && out.indexOf(k) < 0) out.push(k); }); return out; }
  function groupOf(k) { for (var i = 0; i < BASEGROUPS.length; i++) if (BASEGROUPS[i][1].indexOf(k) >= 0) return BASEGROUPS[i][0]; return 'Autres'; }
  window.SM_baseMeta = { groups: BASEGROUPS, year: BASEYEAR, fit: baseFit, ordered: baseOrdered, groupOf: groupOf };
  // Choix par défaut : SCAN 25, photos aériennes récentes, puis le Plan IGN HD ; tous les autres fonds sont dans « Tous les fonds de carte… ».
  var BASE_MAIN = ['scan25', 'ortho', 'planhd'], BASE_MAIN_LBL = { scan25: 'SCAN 25 (carte IGN)', ortho: 'Photos aériennes récentes' }, baseMore = false;
  function baseBtn(k, sc, lat, lbl) {
    var f = baseFit(k, sc, lat), name = lbl || LAYERS[k].label;
    return '<button type="button" data-base="' + k + '" class="' + (f.ok ? '' : 'poor') + '" title="' + esc(LAYERS[k].label + (BASEYEAR[k] ? ' (' + BASEYEAR[k] + ')' : '') + (f.ok ? '' : ' : ' + f.text)) + '"><img alt="" data-src="' + thumbUrl(k) + '"><span>' + esc(name) + '</span>' + (f.ok ? '' : '<i class="bg-w">Déconseillé à cette échelle</i>') + '</button>';
  }
  function renderBaseGrid() {
    var sc = curScale(), lat = map.getCenter().lat, h = '<div class="base-main">', viewer = document.body.classList.contains('viewer');
    var main = BASE_MAIN.filter(function (k) { return LAYERS[k] && !LAYERS[k].hidden; });
    if (main.indexOf(S.base) < 0 && LAYERS[S.base]) main.push(S.base);   // fond choisi dans la bibliothèque : reste visible ici
    main.forEach(function (k) { h += baseBtn(k, sc, lat, BASE_MAIN_LBL[k]); });
    h += '</div>';
    var tous = baseMore || S.mode === 'game';   // dans le grand jeu, tous les fonds sont montrés directement
    if (!viewer && S.mode !== 'game') h += '<button type="button" class="base-more" data-more="1">' + (baseMore ? 'Masquer les autres fonds' : 'Tous les fonds de carte…') + '</button>';
    if (tous && !viewer) {
      BASEGROUPS.forEach(function (g) {
        var ks = g[1].filter(function (k) { return LAYERS[k] && !LAYERS[k].hidden && BASE_MAIN.indexOf(k) < 0; });
        if (!ks.length) return;
        h += '<h4 class="bg-h">' + esc(g[0]) + '</h4>';
        ks.forEach(function (k) { h += baseBtn(k, sc, lat); });
      });
    }
    $('#base-grid').innerHTML = h;
    $$('#base-grid button').forEach(function (b) { b.classList.toggle('on', b.dataset.base === S.base); });
    if (typeof loadThumbs === 'function' && !$('#layer-pop').hidden) loadThumbs();
  }
  (function () {
    var inp = $('#scan-key'), ok = $('#scan-key-ok'), del = $('#scan-key-del'); if (!inp) return;
    var box = inp.closest('.scan-key');
    if (SCAN25.cfg && SCAN25.cfg.hub) { box.innerHTML = '<b>SCAN 25 IGN</b><p>Activé pour tout le monde : la clé IGN est gardée par le serveur de la fédération, aucune saisie nécessaire.</p>'; return; }
    var own = ''; try { own = localStorage.getItem('scoutmap.scan25key') || ''; } catch (e) { /* ignoré */ }
    if (own) { inp.value = own; del.hidden = false; } else if (SCAN25.key) { inp.placeholder = 'Une clé est déjà intégrée au site'; }
    ok.addEventListener('click', function () {
      var v = inp.value.trim(); if (!/^[0-9a-f]{32}$/i.test(v) && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(v)) { toast('Collez la clé de 32 caractères, ou l’adresse du relais Apps Script (…/exec).'); return; }
      try { localStorage.setItem('scoutmap.scan25key', v); } catch (e) { toast('Impossible d’enregistrer la clé sur cet appareil.'); return; }
      S.base = 'scan25'; persist(); location.reload();
    });
    del.addEventListener('click', function () { try { localStorage.removeItem('scoutmap.scan25key'); } catch (e) { /* ignoré */ } if (S.base === 'scan25') S.base = 'plan'; persist(); location.reload(); });
  })();
  renderBaseGrid(); map.on('zoomend', function () { if (!$('#layer-pop').hidden) renderBaseGrid(); });
  var lb0 = $('#layer-btn'); if (lb0) lb0.addEventListener('click', function () { setTimeout(renderBaseGrid, 0); });
  $('#ov-grid').innerHTML = OVERS.map(function (k) { return '<button data-ov="' + k + '" title="' + esc(LAYERS[k].label) + '"><span class="ov-ic">' + ic(LAYERS[k].icon) + '</span><span>' + esc(LAYERS[k].label) + '</span></button>'; }).join('');

  // ---------- Export GPX ----------
  function gpxParts() {
    var parts = [];
    layersList().forEach(function (l) {
      if (l.empty || l.type === 'game') return;
      if (l.type === 'route') parts.push({ id: l.key, label: l.name + ' (' + l.data.wps.length + ' repères' + (l.res ? ', ' + G.fmtDist(l.res.dist) : '') + ')' });
      else if (l.type === 'az') parts.push({ id: l.key, label: l.name + ' (' + l.data.pts.length + ' points)' });
      else if (l.data.pts.length > 1) parts.push({ id: l.key, label: l.name });
    });
    if (S.mode === 'route') S.tracks.forEach(function (t) { parts.push({ id: 't' + t.id, label: 'Trace : ' + t.name }); });
    return parts;
  }
  function buildGpx(ids) {
    var body = '';
    layersList().forEach(function (l) {
      if (ids.indexOf(l.key) < 0 || l.empty) return;
      var d = l.data;
      if (l.type === 'route') {
        d.wps.forEach(function (p, i) { body += G.wptXml([p.lat, p.lon], nameOf(d, i)); });
        if (l.res) {
          var pr = RT.elevCache[lineKey(l.res.line)], ele = null;
          if (pr) { var cum = G.cumDist(l.res.line); ele = l.res.line.map(function (_, i) { var j = 0; while (j < pr.pts.length - 1 && pr.pts[j].d < cum[i]) j++; return pr.pts[j].z; }); }
          body += G.trkXml(d.name, l.res.line, ele, G.fmtDist(l.res.dist) + ' – à pied' + (loopOf(d) ? ' – boucle' : ''));
        }
      } else if (l.type === 'az') {
        var a = azParams(d);
        d.pts.forEach(function (p, i, pts) {
          var t = '';
          if (i > 0) t = 'Azimut ' + G.fmtAz(G.trueToUnit(G.bearing(pts[i - 1], p), a.unit, a.ref, a.decl), a.unit) + ' (' + (a.ref === 'mag' ? 'magnétique' : 'géographique') + '), ' + G.fmtDist(G.haversine(pts[i - 1], p));
          body += G.wptXml(p, 'Balise ' + (i + 1), t);
        });
        if (d.pts.length > 1) body += G.trkXml(d.name, d.pts, null);
      } else if (d.pts.length > 1) body += G.trkXml(d.name, d.pts, null);
    });
    S.tracks.forEach(function (t) { if (ids.indexOf('t' + t.id) >= 0) { body += G.trkXml(t.name, t.coords, t.ele); (t.wpts || []).forEach(function (w) { body += G.wptXml([w.lat, w.lon], w.name || 'Point'); }); } });
    return G.gpxDoc(body, S.name || 'ScoutMap ' + new Date().toLocaleDateString('fr-FR'));
  }
  function fileName() {
    var base = (S.name || 'scoutmap').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scoutmap';
    return base + '-' + new Date().toISOString().slice(0, 10) + '.gpx';
  }
  function download(name, text, mime) {
    var a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: mime }));
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
  }
  function openExport() {
    var parts = gpxParts();
    if (!parts.length) { toast(S.mode === 'game' ? 'Le GPX concerne les itinéraires, azimuts et mesures. Pour un grand jeu, utilisez l’export PDF.' : 'Rien à exporter dans ce type de travail : tracez d’abord quelque chose.'); return; }
    $('#export-opts').innerHTML = parts.map(function (p) { return '<label><input type="checkbox" value="' + esc(p.id) + '" checked> ' + esc(p.label) + '</label>'; }).join('');
    openDlg('dlg-export');
  }
  $('#export-cancel').addEventListener('click', function () { $('#dlg-export').close(); });
  $('#export-ok').addEventListener('click', function () {
    var ids = $$('#export-opts input:checked').map(function (i) { return i.value; });
    if (!ids.length) { toast('Cochez au moins un élément.'); return; }
    var gpx = buildGpx(ids); $('#dlg-export').close();
    download(fileName(), gpx, 'application/gpx+xml');
  });
  window.ScoutMap = { exportGpx: function () { return buildGpx(gpxParts().map(function (p) { return p.id; })); }, state: S, fileName: fileName };
  function openPdf(type) { if (window.SM && SM.openPdf) SM.openPdf(type); }
  $('#btn-pdf').addEventListener('click', function () { openPdf(); });

  // ---------- Coordonnées au curseur ----------
  var lastLL = null;
  map.on('mousemove', function (e) { lastLL = e.latlng; showCoords(); });
  map.on('moveend', function () { lastLL = null; showCoords(); });   // après une recherche, un lien ou un zoom : le centre, pas l'ancien point
  function showCoords() { var p = lastLL || map.getCenter(); $('#coords').textContent = G.formatCoord('wgs', p.lat, p.lng); }
  $('#coords').addEventListener('click', function () {
    var t = this.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Coordonnées copiées.'); }, function () { toast(t); });
  });

  // ---------- Clic carte & menu du point ----------
  map.on('click', function (e) {
    var p = [e.latlng.lat, e.latlng.lng];
    closePops();
    if (window.SMRues && SMRues.actif()) { SMRues.toucher(e.latlng); return; }
    if (RT.tool === 'route') {
      // Un clic tout près du tracé insère le point dans le tronçon concerné (ordre de passage respecté).
      if (e.originalEvent && e.originalEvent.shiftKey && S.route.wps.length) { placeAs('direct', p); return; }
      var sg = segOf();
      if (sg === 'spot') { addSpot(p); return; }
      var pres = RT.route && pixelDistToRoute(e.latlng) <= (isMobile() ? 20 : 14);
      if (sg === 'az') azTouche(p, null, pres);
      else if (pres) insertOnRoute(p);
      else if (sg !== 'route' && S.route.wps.length) addWp(p, null, null, sg);   // ligne droite : le point reste là où on a cliqué
      else { addWp(p); var nw = S.route.wps[S.route.wps.length - 1]; afterRoute(function () { return snapToChurch(nw); }).then(function () { reorderFree(nw); }); }
    }
    else if (RT.tool === 'az') addAz(p);
    else if (RT.tool === 'meas') { ensureVisible('meas'); S.meas.pts.push(p); renderMeas(); persist(); select('meas', S.meas.pts.length - 1); }
    else if (RT.tool === 'game') { /* géré par game.js */ }
    else { select(null); if (S.mode !== 'game' && ovOn('mobile')) SMCouverture.toucher(e.latlng); }
  });
  function actionPopup(latlng, title, name) {
    var html = '<div class="pp"><b>' + esc(title) + '</b><small>' + esc(G.formatCoord('wgs', latlng.lat, latlng.lng)) + '</small><div class="pp-btns">' +
      (S.mode === 'az' ? '<button data-a="az">Point d’azimut</button>' : S.mode === 'meas' ? '<button data-a="meas">Point de mesure</button>' : S.mode === 'game' ? '<button data-a="gtext">Texte ici</button><button data-a="gcross">Croix ici</button>' : '<button data-a="start">Départ</button><button data-a="via">Étape</button><button data-a="end">Arrivée</button>') + '<button data-a="copy">Copier</button></div></div>';
    L.popup({ closeButton: true, offset: [0, -4] }).setLatLng(latlng).setContent(html).openOn(map);
    var el = document.querySelector('.leaflet-popup-content .pp');
    if (!el) return;
    el.addEventListener('click', function (ev) {
      var a = ev.target.dataset && ev.target.dataset.a; if (!a) return;
      var p = [latlng.lat, latlng.lng];
      map.closePopup();
      if (a === 'copy') copyCoords(p); else if (a === 'gtext' || a === 'gcross') { if (window.SM && SM.game) SM.game.addAt(a === 'gtext' ? 'text' : 'cross', p); } else placeAs(a, p, name);
    });
  }
  function copyCoords(p) { var t = G.formatCoord('wgs', p[0], p[1]); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Coordonnées copiées : ' + t); }, function () { toast(t); }); }
  // Pose un point à partir d'un menu : départ, étape, arrivée, azimut, mesure.
  function placeAs(a, p, name) {
    if (a === 'az') { addAz(p); setRail('az'); setTool('pan'); return; }
    if (a === 'meas') { ensureVisible('meas'); S.meas.pts.push(p); renderMeas(); persist(); setRail('meas'); setTool('pan'); return; }
    if (a === 'spot') { setRail('route'); setTool('pan'); addSpot(p); return; }
    var w = S.route.wps, o = { lat: p[0], lon: p[1] }; if (name) o.name = name;
    ensureVisible('route');
    if (a === 'direct') { if (w.length) o.direct = true; w.push(o); }
    else if (a === 'start') w.unshift(o); else if (a === 'end') w.push(o);
    else if (w.length < 2) w.push(o); else w.splice(w.length - 1, 0, o);
    setRail('route'); setTool(a === 'direct' ? 'route' : 'pan'); renderRouteMarkers(); computeRoute(); persist(); fillPlaces(S.route);
    if (a === 'direct') toast('Point ajouté en ligne droite depuis le précédent (pointillés). Clic droit sur un point pour changer ce choix.');
  }

  /* ==== src/app/13-menus-recherche.js : menus contextuels (clic droit) et recherche de lieux ==== */
  // ---------- Menus contextuels (clic droit) ----------
  var ctxEl = document.createElement('div'); ctxEl.className = 'dropdown ctx'; ctxEl.id = 'ctxmenu'; ctxEl.hidden = true; ctxEl.setAttribute('role', 'menu'); document.body.appendChild(ctxEl);
  function hideCtx() { ctxEl.hidden = true; }
  function showCtx(x, y, items) {
    if (VIEWER) return;
    hideMenu();
    ctxEl.innerHTML = items.map(function (it, i) {
      if (it === '-') return '<div class="mi-sep"></div>';
      return '<button class="mi' + (it.danger ? ' danger' : '') + '" role="menuitem" data-i="' + i + '"' + (it.dis && it.dis() ? ' disabled' : '') + '>' + ic(it.i || 'chev-right') + '<span>' + esc(it.t) + '</span>' + (it.k ? '<kbd>' + esc(it.k) + '</kbd>' : '') + '</button>';
    }).join('');
    ctxEl._items = items; ctxEl.hidden = false;
    var r = ctxEl.getBoundingClientRect();
    ctxEl.style.left = Math.max(6, Math.min(x, window.innerWidth - r.width - 6)) + 'px'; ctxEl.style.top = Math.max(6, Math.min(y, window.innerHeight - r.height - 6)) + 'px';
  }
  ctxEl.addEventListener('click', function (e) { var b = e.target.closest('.mi'); if (!b || b.disabled) return; var it = ctxEl._items[+b.dataset.i]; hideCtx(); it.a(); });
  ctxEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('mousedown', function (e) { if (!e.target.closest('#ctxmenu')) hideCtx(); });
  window.addEventListener('blur', hideCtx); window.addEventListener('resize', hideCtx); window.addEventListener('wheel', hideCtx, { passive: true });
  map.on('movestart zoomstart', hideCtx);
  var CSEP = '-';
  function commonPt(p) { return [CSEP, { t: 'Copier les coordonnées', i: 'copy', a: function () { copyCoords(p); } }, { t: 'Centrer la carte ici', i: 'target', a: function () { map.panTo(L.latLng(p[0], p[1])); } }]; }
  function renameWp(i) {
    setRail('route'); setTool('pan'); select('route', i);
    var inp = $('#wps .wp-name[data-i="' + i + '"]'); if (inp) { inp.focus(); inp.select(); }
  }
  function setDirect(i, on) {
    var w = S.route.wps[i]; if (!w) return; if (on) w.direct = true; else delete w.direct;
    if (on === 'az') w.az = true; else delete w.az;
    renderRouteMarkers(); renderWpList(); computeRoute(); persist();
  }
  function routePtMenu(i) {
    var d = S.route, n = d.wps.length, p = [d.wps[i].lat, d.wps[i].lon], loop = loopOf(d);
    var m = [
      { t: 'Renommer…', i: 'edit', a: function () { renameWp(i); } },
      { t: 'Supprimer ce point', i: 'trash', k: 'Suppr', danger: true, a: function () { removeWp(i); } }
    ];
    if (i > 0) {
      var wi = d.wps[i], cur = wi.az ? 'az' : wi.direct ? 'direct' : 'route';
      if (cur !== 'az') m.unshift({ t: 'Rejoindre en azimut (boussole) depuis le point précédent', i: 'compass', a: function () { setDirect(i, 'az'); } });
      if (cur !== 'direct') m.unshift({ t: 'Rejoindre en ligne droite depuis le point précédent', i: 'route', a: function () { setDirect(i, true); } });
      if (cur !== 'route') m.unshift({ t: 'Rejoindre par le chemin le plus court', i: 'route', a: function () { setDirect(i, false); } });
    }
    if (d.wps[i].orig) m.unshift({ t: 'Remettre à l’endroit où j’ai cliqué', i: 'undo', a: function () { restoreWp(i); } });
    if (i === 0 && n >= 3 && !d.loop) m.push({ t: 'Fermer la boucle', i: 'loop', a: closeLoop });
    if (i > 0) m.push({ t: 'En faire le départ', i: 'pin', a: function () { moveWp(i, 0); } });
    if (i < n - 1 && !loop) m.push({ t: 'En faire l’arrivée', i: 'pin', a: function () { moveWp(i, n - 1); } });
    m.push({ t: 'Inverser le sens', i: 'swap', dis: function () { return n < 2; }, a: reverseRoute });
    return m.concat(commonPt(p));
  }
  function azPtMenu(i) {
    var p = S.az.pts[i], n = S.az.pts.length;
    var m = [{ t: 'Supprimer ce point', i: 'trash', k: 'Suppr', danger: true, a: function () { select('az', i); deleteSelected(); } }];
    if (i === 0 && n > 2 && !azClosed()) m.push({ t: 'Fermer le circuit', i: 'loop', a: closeAz });
    return m.concat(commonPt(p));
  }
  function measPtMenu(i) {
    var p = S.meas.pts[i];
    return [{ t: 'Supprimer ce point', i: 'trash', k: 'Suppr', danger: true, a: function () { select('meas', i); deleteSelected(); } }].concat(commonPt(p));
  }
  function routeLineMenu(latlng) {
    var p = [latlng.lat, latlng.lng];
    var lg = RT.route ? legOfSeg(RT.route, nearestSegment(RT.route.line, p)) : -1, fin = S.route.wps[lg + 1];
    return [
      { t: 'Ajouter une étape ici', i: 'pin', a: function () { insertOnRoute(p, true); } },
      { t: 'Partir d’ici à la boussole', i: 'compass', a: function () { insertOnRoute(p, true); var s = SEL; S.route.seg = 'az'; setTool('route'); SEL = s; applySel(); AZD = 'pose'; updateHint(); } }
    ].concat(fin ? [fin.az ? { t: 'Refaire ce tronçon par les chemins', i: 'route', a: function () { setDirect(lg + 1, false); } } : { t: 'Refaire ce tronçon à la boussole', i: 'compass', a: function () { setDirect(lg + 1, 'az'); } }] : [], [
      { t: 'Inverser le sens', i: 'swap', a: reverseRoute },
      { t: 'Simulation du parcours…', i: 'play', a: simOpen },
      { t: 'Survol en 3D', i: 'mountain', a: survol },
      { t: 'Feuille de route en PDF…', i: 'printer', a: function () { openPdf('simple'); } }
    ], commonPt(p));
  }
  function storedMenu(id) {
    var key = 'L' + id;
    return [
      { t: 'Modifier ce calque', i: 'edit', a: function () { activate(id); } },
      { t: 'Masquer', i: 'eye-off', a: function () { var l = S.layers.filter(function (x) { return x.data.id === id; })[0]; if (l) { l.vis = false; renderStored(); renderLayerList(); refreshProfile(); persist(); } } },
      { t: 'Centrer la carte dessus', i: 'target', a: function () { var b = layerBounds(key); if (b) fit(b, { padding: [60, 60], maxZoom: 17 }); } },
      { t: 'Supprimer ce calque', i: 'trash', danger: true, a: function () { removeLayer(key); } }
    ];
  }
  function mapMenu(latlng) {
    var p = [latlng.lat, latlng.lng], m = [];
    if (S.mode === 'route') m = [
      { t: 'Placer un point en ligne droite (vol d’oiseau)', i: 'route', a: function () { placeAs('direct', p); } },
      { t: 'Poser un point seul ici (repère isolé, non relié au chemin)', i: 'pin', a: function () { placeAs('spot', p); } },
      CSEP,
      { t: 'Départ ici', i: 'pin', a: function () { placeAs('start', p); } },
      { t: 'Étape ici', i: 'pin', a: function () { placeAs('via', p); } },
      { t: 'Arrivée ici', i: 'pin', a: function () { placeAs('end', p); } }];
    else if (S.mode === 'az') m = [{ t: 'Point d’azimut ici', i: 'compass', a: function () { placeAs('az', p); } }];
    else if (S.mode === 'meas') m = [{ t: 'Point de mesure ici', i: 'ruler', a: function () { placeAs('meas', p); } }];
    else if (S.mode === 'game' && window.SM && SM.game) m = [
      { t: 'Texte ici', i: 'g-text', a: function () { SM.game.addAt('text', p); } },
      { t: 'Croix ici', i: 'g-cross', a: function () { SM.game.addAt('cross', p); } }];
    var vue = window.SMLumiere ? [{ t: 'Ce qu’on voit d’ici', i: 'eye', a: function () { SMLumiere.voirDici(p); } }] : [];
    if (vue.length && SMLumiere.vueAffichee()) vue.push({ t: 'Effacer « ce qu’on voit d’ici »', i: 'x', a: SMLumiere.effacerVue });
    if (window.SMCiel) vue.unshift({ t: 'Ciel et météo ici', i: 'cloud', a: function () { SMCiel.ouvrir(p); } }, { t: 'Photos au sol ici', i: 'bonhomme', a: function () { SMCiel.ouvrir(p, 'rue'); } });
    return m.concat(m.length ? [CSEP] : []).concat(vue).concat(commonPt(p).slice(1)).concat([CSEP,
      { t: 'Annuler', i: 'undo', k: 'Ctrl+Z', dis: function () { return !H.undo.length; }, a: undoAction },
      { t: 'Rétablir', i: 'redo', k: 'Ctrl+Y', dis: function () { return !H.redo.length; }, a: redoAction }
    ]);
  }
  // Diagramme d'altitude : clic droit
  (function profileCtx() {
    var svg = $('#profile');
    svg.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      var g = svg._geom; if (!g || !currentProfile) return;
      var rect = svg.getBoundingClientRect(), d = Math.max(0, Math.min(g.total, (e.clientX - rect.left - g.m.l) / g.iw * g.total)), pts = currentProfile.pts, i = 0;
      while (i < pts.length - 1 && pts[i + 1].d < d) i++;
      var a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)], q = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0;
      var lat = a.lat + (b.lat - a.lat) * q, lon = a.lon + (b.lon - a.lon) * q, z = a.z + (b.z - a.z) * q, p = [lat, lon], label = G.fmtDist(d) + ' · ' + Math.round(z) + ' m';
      var m = [
        { t: 'Centrer la carte sur ce point (' + label + ')', i: 'target', a: function () { map.panTo(L.latLng(lat, lon)); L.circleMarker([lat, lon], { radius: 10, color: '#fff', weight: 3, fillColor: '#c6a24e', fillOpacity: 1, interactive: false }).addTo(gCursor); setTimeout(function () { gCursor.clearLayers(); if (SIM.open) { SIM.marker = null; SIM.trail = null; simRender(false); } }, 1800); } }
      ];
      if (currentProfile.src === 'route' && RT.route) m.push({ t: 'Ajouter une étape ici', i: 'pin', a: function () { insertOnRoute(p); } });
      m.push({ t: 'Lancer la simulation depuis ici', i: 'play', a: function () { simOpen(); if (SIM.open) { var j = 0; while (j < pts.length - 2 && pts[j + 1].d < d) j++; SIM.pos = SIM.t[j] + (SIM.t[j + 1] - SIM.t[j]) * q; simRender(true); simPlay(); } } });
      m.push(CSEP, { t: 'Copier : ' + label, i: 'copy', a: function () { var t = label + ' · ' + G.formatCoord('wgs', lat, lon); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('Copié : ' + t); }, function () { toast(t); }); } });
      m.push({ t: S.dockOpen ? 'Réduire le profil' : 'Afficher le profil', i: 'mountain', a: toggleDock });
      showCtx(e.clientX, e.clientY, m);
    });
    $('#dock-head').addEventListener('contextmenu', function (e) { e.preventDefault(); showCtx(e.clientX, e.clientY, [{ t: S.dockOpen ? 'Réduire le profil' : 'Afficher le profil', i: 'mountain', a: toggleDock }, { t: 'Simulation du parcours…', i: 'play', a: simOpen }]); });
  })();
  // Liste des calques : clic droit sur une ligne
  $('#layer-list').addEventListener('contextmenu', function (e) {
    var li = e.target.closest('.lrow'); if (!li) return;
    e.preventDefault();
    var k = li.dataset.k;
    function act(a) { return function () { var b = li.querySelector('[data-a="' + a + '"]'); if (b) b.click(); }; }
    var items = [];
    if (li.querySelector('[data-a=edit]')) items.push({ t: 'Modifier ce calque', i: 'edit', a: act('edit') });
    if (li.querySelector('[data-a=vis]')) items.push({ t: 'Afficher / masquer', i: 'eye', a: act('vis') });
    items.push({ t: 'Renommer…', i: 'edit', a: function () { var n = li.querySelector('.lname'); if (n) n.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); } });
    if (li.querySelector('[data-a=inv]')) items.push({ t: 'Inverser le sens', i: 'swap', a: act('inv') });
    if (li.querySelector('[data-a=zoom]')) items.push({ t: 'Centrer la carte dessus', i: 'target', a: act('zoom') });
    if (li.querySelector('[data-a=del]')) items.push(CSEP, { t: 'Supprimer', i: 'trash', danger: true, a: act('del') });
    if (items.length) showCtx(e.clientX, e.clientY, items);
  });
  map.on('contextmenu', function (e) { if (window.SM && SM.game && SM.game.rightClick && SM.game.rightClick()) return; showCtx(e.originalEvent.clientX, e.originalEvent.clientY, mapMenu(e.latlng)); });

  // ---------- Recherche ----------
  var qTimer, qCtl, qItems = [], qAct = -1;
  function itemOf(f) {
    var p = f.properties || {}, poi = p._type === 'poi';
    if (poi) {
      var city = arr(p.city)[0] || '', pc = arr(p.postcode)[0] || '', cat = arr(p.category)[0] || '';
      return { t: arr(p.toponym || p.name)[0] || 'Lieu', s: [cat, (pc + ' ' + city).trim()].filter(Boolean).join(' · '), k: 'pin', poi: true, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], cat: arr(p.category).join(' ') };
    }
    return { t: p.name || p.label || 'Adresse', s: ((p.postcode || '') + ' ' + (p.city || '')).trim(), k: 'home', poi: false, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], cat: '' };
  }
  // Coordonnées de tous formats et liens de carte (Google Maps, OpenStreetMap, Géoportail…) : voir js/coords.js
  function parseCoord(v) {
    if (window.SMCoords) return SMCoords.parse(v);
    var m = /^\s*(-?\d{1,3}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/.exec(v);
    if (!m) return null;
    var a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.'));
    if (Math.abs(a) > 90 && Math.abs(b) <= 90) { var t = a; a = b; b = t; }
    return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lon: b } : null;
  }
  // nom de lieu contenu dans un lien de carte sans coordonnées (ex. google.com/maps/place/Chamonix)
  function linkText(v) {
    var s = v; try { s = decodeURIComponent(v); } catch (e) { /* garde le texte */ }
    var m = /\/place\/([^/@?]+)/.exec(s) || /\/search\/([^/@?]+)/.exec(s) || /[?&](?:q|query|destination|daddr)=([^&]+)/.exec(s);
    return m ? m[1].replace(/\+/g, ' ').trim() : '';
  }
  function closeSuggest() { $('#suggest').hidden = true; qAct = -1; }
  function renderSuggest() {
    var ul = $('#suggest');
    ul.innerHTML = qItems.length ? qItems.map(function (it, i) {
      return '<li role="option" data-i="' + i + '"' + (i === qAct ? ' class="act"' : '') + '><span class="sg-ic">' + ic(it.k) + '</span><span class="sg-body"><span class="sg-t">' + esc(it.t) + '</span>' + (it.s ? '<span class="sg-s">' + esc(it.s) + '</span>' : '') + '</span></li>';
    }).join('') : '<li class="none">' + (geoSearch.panne ? 'La recherche ne répond pas pour l’instant : réessayez dans un moment.' : 'Aucun résultat') + '</li>';
    ul.hidden = false;
  }
  // Recherche : les index « lieux » et « adresses » sont interrogés séparément (l'index combiné de la Géoplateforme est parfois très lent), avec délai maximal.
  function geoSearch(q, limit, signal) {
    function one(ix) {
      var ctl = new AbortController(), to = setTimeout(function () { ctl.abort(); }, 9000);
      if (signal) signal.addEventListener('abort', function () { ctl.abort(); });
      return fetch(GP + '/geocodage/search?q=' + encodeURIComponent(q) + '&index=' + ix + '&limit=' + limit, { signal: ctl.signal })
        .then(function (r) { if (!r.ok) throw new Error('recherche'); return r.json(); }).then(function (j) { clearTimeout(to); return j.features || []; })
        .catch(function (e) { clearTimeout(to); if (signal && signal.aborted) throw e; return null; });
    }
    return Promise.all([one('poi'), one('address')]).then(function (r) { geoSearch.panne = !r[0] && !r[1]; return (r[0] || []).concat(r[1] || []).slice(0, limit); });
  }
  $('#q').addEventListener('input', function () {
    var v = this.value.trim(); clearTimeout(qTimer);
    $('#q-clear').hidden = !this.value;
    if (v.length < 2) { closeSuggest(); return; }
    var c = parseCoord(v);
    if (c) { qItems = [{ t: 'Aller à ce point', s: c.lat.toFixed(5) + ', ' + c.lon.toFixed(5) + (c.fmt && window.SMCoords ? ' · ' + SMCoords.label(c.fmt) : ''), k: 'target', coord: true, lat: c.lat, lon: c.lon }]; qAct = 0; renderSuggest(); return; }
    if (window.SMCoords && SMCoords.isShortLink(v)) {   // lien court Google Maps : le serveur ScoutHub lit l'adresse complète (un navigateur ne peut pas la lire lui-même)
      qItems = []; $('#suggest').innerHTML = '<li class="none">Lecture du lien Google Maps…</li>'; $('#suggest').hidden = false;
      var raw = v, lk = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
      fetch('https://scouthub.fsggb.workers.dev/lien?u=' + encodeURIComponent(lk)).then(function (r) { return r.json(); }).then(function (j) {
        if ($('#q').value.trim() !== raw) return;
        var full = j && j.url, c2 = full && SMCoords.parse(full);
        if (c2) { qItems = [{ t: 'Aller à ce lieu (lien Google Maps)', s: c2.lat.toFixed(5) + ', ' + c2.lon.toFixed(5), k: 'target', coord: true, lat: c2.lat, lon: c2.lon }]; qAct = 0; renderSuggest(); return; }
        var nm = full && linkText(full);
        if (nm) { $('#q').value = nm; $('#q').dispatchEvent(new Event('input')); return; }
        $('#suggest').innerHTML = '<li class="none">Ce lien ne donne pas de position lisible.</li>';
      }).catch(function () { $('#suggest').innerHTML = '<li class="none">Lien Google Maps illisible pour le moment : réessayez ou collez les coordonnées.</li>'; });
      return;
    }
    if (window.SMCoords && SMCoords.isLink(v)) { var lt = linkText(v); if (!lt) { qItems = []; $('#suggest').innerHTML = '<li class="none">Ce lien ne contient pas de position lisible.</li>'; $('#suggest').hidden = false; return; } v = lt; }
    if (v.length < 3) { closeSuggest(); return; }
    qTimer = setTimeout(function () {
      if (qCtl) qCtl.abort(); qCtl = new AbortController();
      geoSearch(v, 7, qCtl.signal)
        .then(function (fs) {
          qItems = fs.map(itemOf); qAct = qItems.length ? 0 : -1; renderSuggest();
        }).catch(function (e) { if (e.name !== 'AbortError') { qItems = []; $('#suggest').innerHTML = '<li class="none">Recherche indisponible</li>'; $('#suggest').hidden = false; } });
    }, 220);
  });
  function pick(i) {
    var it = qItems[i]; if (!it) return;
    closeSuggest(); $('#q').value = it.t; $('#q-clear').hidden = false; $('#q').blur();
    setScale(it.coord ? 25000 : it.poi ? (/sommet|montagne|col/i.test(it.cat) ? 50000 : 25000) : 10000, [it.lat, it.lon]);
    gSearch.clearLayers();
    L.marker([it.lat, it.lon], { icon: pin('⌖', 'search') }).addTo(gSearch);
    actionPopup(L.latLng(it.lat, it.lon), it.t, it.coord ? undefined : it.t);
  }
  $('#suggest').addEventListener('mousedown', function (e) { var li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
  $('#q').addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!qItems.length) return; e.preventDefault();
      qAct = (qAct + (e.key === 'ArrowDown' ? 1 : -1) + qItems.length) % qItems.length; renderSuggest();
    } else if (e.key === 'Enter') { e.preventDefault(); if (qItems.length) pick(Math.max(0, qAct)); }
    else if (e.key === 'Escape') { if (!$('#suggest').hidden) closeSuggest(); else this.blur(); }
  });
  $('#q').addEventListener('focus', function () { if (qItems.length && this.value.trim().length >= 2) renderSuggest(); });
  $('#q-clear').addEventListener('click', function () { $('#q').value = ''; this.hidden = true; closeSuggest(); qItems = []; gSearch.clearLayers(); map.closePopup(); $('#q').focus(); });
  document.addEventListener('mousedown', function (e) { if (!e.target.closest('.searchcard')) closeSuggest(); });


  /* ==== src/app/14-simulation-video.js : simulation du parcours et export vidéo ==== */
  // ---------- Simulation du parcours : un curseur parcourt le tracé en suivant le relief ----------
  var SIM = { open: false, prof: null, t: [], tot: 1, pos: 0, playing: false, dur: 6, follow: true, raf: 0, last: 0, marker: null, trail: null, rec: false, label: 'Parcours' };
  function simPrepare(p) {
    var z = p.pts.map(function (q) { return q.z; }), s = z.map(function (v, i) { return (z[Math.max(0, i - 1)] + v + z[Math.min(z.length - 1, i + 1)]) / 3; });
    var t = [0], kk = Math.max(1, S.speed || 5) / 5.04;
    for (var i = 1; i < p.pts.length; i++) { var ds = Math.max(0.1, p.pts[i].d - p.pts[i - 1].d), sl = Math.max(-0.45, Math.min(0.45, (s[i] - s[i - 1]) / ds)); t.push(t[i - 1] + ds / 1000 / (6 * Math.exp(-3.5 * Math.abs(sl + 0.05)) * kk) * 3600); }
    SIM.prof = p; SIM.t = t; SIM.tot = t[t.length - 1] || 1;
    // Le profil n'a qu'un point de loin en loin : pour se placer, on suit le vrai tracé, virage par virage.
    var src = sources().filter(function (s) { return s.id === p.src; })[0];
    SIM.line = src ? src.line.map(function (q) { return [q[0], q[1]]; }) : p.pts.map(function (q) { return [q.lat, q.lon]; });
    SIM.cum = G.cumDist(SIM.line); SIM.color = (src && src.color) || '#1f4fd8'; volTemps();
  }
  function surTrace(d) {   // d mètres après le départ : lieu, tronçon, avancement dans le tronçon
    var c = SIM.cum, p = SIM.line, a = 0, b = c.length - 1; d = Math.max(0, Math.min(c[b], d));
    while (b - a > 1) { var m = (a + b) >> 1; if (c[m] <= d) a = m; else b = m; }
    var f = c[b] > c[a] ? (d - c[a]) / (c[b] - c[a]) : 0;
    return { i: a, f: f, lat: p[a][0] + (p[b][0] - p[a][0]) * f, lon: p[a][1] + (p[b][1] - p[a][1]) * f };
  }
  function dejaFait(r) { return SIM.line.slice(0, r.k.i + 1).concat([[r.lat, r.lon]]); }
  function simAt(tt) {
    var p = SIM.prof.pts, t = SIM.t, i = 0; tt = Math.max(0, Math.min(SIM.tot, tt));
    while (i < p.length - 2 && t[i + 1] < tt) i++;
    var a = p[i], b = p[i + 1] || a, f = t[i + 1] > t[i] ? (tt - t[i]) / (t[i + 1] - t[i]) : 0;
    var d = a.d + (b.d - a.d) * f, k = surTrace(d);
    return { i: i, k: k, d: d, lat: k.lat, lon: k.lon, z: a.z + (b.z - a.z) * f,
      slope: b.d > a.d ? (b.z - a.z) / (b.d - a.d) * 100 : 0 };
  }
  // follow : recentre la carte sur le curseur (lecture, ou déplacement de la barre de position)
  function simRender(follow) {
    var r = simAt(SIM.pos), ll0 = L.latLng(r.lat, r.lon);
    if (!SIM.marker) SIM.marker = L.marker(ll0, { interactive: false, zIndexOffset: 3000, icon: L.divIcon({ className: 'sim-wrap', html: '<div class="sim-dot"></div>', iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(gCursor);
    SIM.marker.setLatLng(ll0);
    if (SIM.trace) { var tt = performance.now(); if (!SIM.playing || SIM.pos >= SIM.tot || tt - (SIM.tTrace || 0) > 50) { SIM.tTrace = tt; SM3D.tracer(r.k.i, r.k.f); } }   // survol : le parcours se dessine au passage
    else if (!SIM.trail) SIM.trail = L.polyline(dejaFait(r), { color: '#c6a24e', weight: 6, opacity: 0.95, interactive: false, lineCap: 'round' }).addTo(gCursor); else SIM.trail.setLatLngs(dejaFait(r));
    var svg = $('#profile'), g = svg._geom;
    if (g && S.dockOpen) {
      var c = svg.querySelector('.cur');
      if (c) { c.setAttribute('visibility', 'visible'); c.querySelector('line').setAttribute('x1', g.X(r.d)); c.querySelector('line').setAttribute('x2', g.X(r.d)); c.querySelector('circle').setAttribute('cx', g.X(r.d)); c.querySelector('circle').setAttribute('cy', g.Y(r.z)); }
    }
    $('#sim-slider').value = Math.round(SIM.pos / SIM.tot * 1000);
    $('#ss-d').textContent = G.fmtDist(r.d); $('#ss-z').textContent = Math.round(r.z) + ' m';
    $('#ss-s').textContent = (r.slope >= 0 ? '+' : '') + r.slope.toFixed(0) + ' %'; $('#ss-t').textContent = G.fmtDur(SIM.pos);
    if (follow && SIM.follow && !SIM.rec && !SIM.vol) map.panTo(ll0, { animate: false });
  }
  function simFrame(ts) {
    if (!SIM.playing) return;
    var dt = Math.min(SIM.vol ? 1 : 0.1, (ts - SIM.last) / 1000); SIM.last = ts;
    if (SIM.vol && !(window.SM3D && SM3D.actif())) SIM.vol = false;
    SIM.pos = SIM.vol ? volAvance(dt) : Math.min(SIM.tot, SIM.pos + dt * SIM.tot / SIM.dur); if (SIM.vol) volCamera(dt); simRender(true);
    if (SIM.pos >= SIM.tot) { SIM.playing = false; simBtn(); if (SIM.vol) toast('Survol terminé.', { kind: 'info', action: { label: 'Revoir', fn: survol } }); return; }
    SIM.raf = requestAnimationFrame(simFrame);
  }
  function simBtn() { $('#sim-play').innerHTML = ic(SIM.playing ? 'pause' : 'play'); $('#sim-play').title = SIM.playing ? 'Pause' : 'Lecture'; }
  function simPlay() {
    if (SIM.playing) { SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn(); return; }
    if (SIM.pos >= SIM.tot) SIM.pos = 0;
    SIM.vol = !!(window.SM3D && SM3D.actif());   // en relief, la caméra survole le parcours
    if (SIM.vol) traceDebut();
    SIM.playing = true; SIM.last = performance.now(); simBtn(); SIM.raf = requestAnimationFrame(simFrame);
  }
  function simOpen() {
    if (!currentProfile) { toast('Tracez d’abord un itinéraire (ou des azimuts) pour lancer la simulation.'); return; }
    setRail('sim');
    SIM.open = true; simPrepare(currentProfile); SIM.pos = 0; SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn();
    var o = $('#profile-src').selectedOptions[0]; SIM.label = o ? o.textContent : 'Parcours'; $('#sim-src').textContent = SIM.label;
    var b = L.latLngBounds(currentProfile.pts.map(function (q) { return [q.lat, q.lon]; })); if (!map.getBounds().contains(b)) fit(b, { padding: [90, 90], maxZoom: 16 });
    simRender(false);
  }
  // ---------- Survol en 3D : la simulation, vue du ciel, caméra tournée vers la suite du parcours ----------
  function volAvance(dt) {   // avance à vitesse constante, en km/h, quelle que soit la pente
    var p = SIM.prof.pts, t = SIM.t, d = simAt(SIM.pos).d + VOL.vit / 3.6 * dt, i = 0;
    if (d >= p[p.length - 1].d) return SIM.tot;
    while (i < p.length - 2 && p[i + 1].d < d) i++;
    return t[i] + (t[i + 1] - t[i]) * Math.max(0, d - p[i].d) / Math.max(0.01, p[i + 1].d - p[i].d);
  }
  // Pendant le survol, le tracé complet et ses étiquettes sont cachés : une seule ligne, qui avance avec le curseur.
  function traceDebut() {
    if (SIM.trace) return;
    SIM.trace = true; if (SIM.trail) { gCursor.removeLayer(SIM.trail); SIM.trail = null; }
    document.body.classList.add('survol'); SM3D.trace(SIM.line, SIM.color, [gRoute, gAz, gTracks, gMeas, gStored]);
    bTel.hidden = !SMTelephone.possible();
  }
  function traceFin() {
    if (!SIM.trace) return;
    volTelephone(false); SIM.trace = false; document.body.classList.remove('survol'); SM3D.trace(null);
  }
  // Hauteur de la caméra (mètres au-dessus du parcours) : réglette, molette, deux doigts, + et −, flèches haut et bas.
  // Vitesse (km/h) : réglette, flèches gauche et droite. Tant qu'on n'y a pas touché, elle suit la hauteur (marche au ras du sol).
  var VOL = { min: 2, max: 2000, vmin: 3, vmax: 1000, haut: 400, vit: 480, libre: true };
  function borne(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function rond(x) { var u = x < 20 ? 1 : x < 100 ? 5 : x < 300 ? 10 : 50; return Math.round(x / u) * u; }
  function glissiere(x, a, b) { return Math.round(Math.log(x / a) / Math.log(b / a) * 100); }
  function volGarde() {
    clearTimeout(VOL.t); VOL.t = setTimeout(function () { try { localStorage.setItem('scoutmap.survol', JSON.stringify({ haut: VOL.haut, vit: VOL.libre ? 0 : VOL.vit })); } catch (e) { /* ignoré */ } }, 500);
  }
  function volVitesse(v, choisie) {
    VOL.vit = borne(v, VOL.vmin, VOL.vmax); if (choisie) VOL.libre = false;
    $('#sim-vit').value = glissiere(VOL.vit, VOL.vmin, VOL.vmax);
    $('#sim-vit-v').textContent = rond(VOL.vit) + ' km/h'; volTemps(); volGarde();
  }
  function duree(t) { return t < 90 ? Math.round(t) + ' s' : G.fmtDur(t); }
  function volTemps() { $('#sim-vit-t').textContent = SIM.cum && SIM.open ? ' (' + duree(SIM.cum[SIM.cum.length - 1] / (VOL.vit / 3.6)) + ' de vol)' : ''; }
  function volHauteur(h) {
    VOL.haut = borne(h, VOL.min, VOL.max);
    $('#sim-haut').value = glissiere(VOL.haut, VOL.min, VOL.max);
    $('#sim-haut-v').textContent = rond(VOL.haut) + ' m';
    if (VOL.libre) volVitesse(Math.max(5, VOL.haut * 1.2)); else volGarde();
    if (SIM.open && SIM.trace && !SIM.playing && !VOL.boucle) volGlisse(900);   // en pause : on voit tout de suite le résultat
  }
  // Amène la caméra en douceur à sa place, pendant ms millisecondes.
  function volGlisse(ms, fin) {
    var t0 = performance.now(), avant = t0; VOL.boucle = true;
    (function pas(t) {
      if (!SIM.open || !SM3D.actif() || SIM.playing || VOL.stop) { VOL.boucle = VOL.stop = false; if (fin) fin(); return; }
      volCamera(Math.max(0, Math.min(0.05, (t - avant) / 1000))); avant = t;
      if (t - t0 < ms) requestAnimationFrame(pas); else { VOL.boucle = false; if (fin) fin(); }
    })(t0);
  }
  function volCamera(dt) {
    // de près on colle au chemin, de haut on lisse les lacets ; plus on va vite, plus on regarde loin
    var v = VOL.vit / 3.6, d = simAt(SIM.pos).d, tot = SIM.cum[SIM.cum.length - 1], large = Math.max(3, VOL.haut / 4, v * 0.4), loin = Math.max(12, VOL.haut, v * 2), lat = 0, lon = 0, k;
    for (k = -3; k <= 3; k++) { var q = surTrace(d + k * large / 3); lat += q.lat / 7; lon += q.lon / 7; }
    var a = surTrace(Math.min(d, tot - loin) - large), b = surTrace(d + loin), dx = (b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), dy = b.lat - a.lat;
    SM3D.vol([lat, lon], Math.abs(dx) + Math.abs(dy) < 1e-7 ? null : Math.atan2(dx, dy) * 180 / Math.PI, VOL.haut, dt, SIM.rec ? null : VOL.regard);
  }
  // Tourner le téléphone pour regarder autour de soi pendant le survol ; la position du téléphone au départ correspond à « droit devant ».
  var bTel = $('#tel-btn');
  function volTelephone(oui) {
    function pose(v) { bTel.classList.toggle('on', v); bTel.setAttribute('aria-pressed', v); }
    if (!oui) { VOL.regard = null; if (VOL.sansTel) VOL.sansTel(); VOL.sansTel = null; pose(false); return; }
    var zero = null, prevu = false;
    SMTelephone.suivre(function (r) {
      if (!SIM.trace) return; if (!zero) { zero = r; VOL.regard = { cap: 0, haut: 0 }; }
      var g = VOL.regard; if (!g) return; g.cap += (((r.cap - zero.cap - g.cap) % 360 + 540) % 360 - 180) * 0.3; g.haut += (r.haut - zero.haut - g.haut) * 0.3;
      if (SIM.playing || VOL.boucle || SIM.rec || prevu) return; prevu = true;   // en pause aussi, on peut regarder autour de soi
      requestAnimationFrame(function () { prevu = false; if (SIM.trace && !SIM.playing && !VOL.boucle && VOL.regard) volCamera(0); });
    }, function () { volTelephone(false); bTel.hidden = true; toast('Ce téléphone ne donne pas son orientation.', { kind: 'info' }); }).then(function (f) { if (!SIM.trace || VOL.sansTel) { f(); return; } VOL.sansTel = f; pose(true); }).catch(function () { toast('Accès aux capteurs refusé.', { kind: 'info' }); });
  }
  function survol() {
    if (!currentProfile) { toast('Tracez d’abord un itinéraire (ou des azimuts) pour le survoler.'); return; }
    if (!window.SM3D) return;
    var partir = function () {
      showHome(false); if (!SIM.open) simOpen(); if (!SIM.open || SIM.playing) return;
      if (window.innerWidth <= 760 && S.panelOpen) togglePanel();   // sur téléphone, toute la place pour la vue
      var prof = SIM.prof, gl = SM3D.gl, fait = false;
      SIM.pos = 0; traceDebut(); simRender(false);
      var go = function () {
        if (fait) return; fait = true;
        if (!SIM.open || SIM.playing || SIM.prof !== prof || !SM3D.actif()) return;
        simPlay(); toast(matchMedia('(pointer:coarse)').matches ? 'Écartez ou pincez deux doigts pour descendre ou monter. Touchez pour mettre en pause.' : 'Molette : descendre ou monter. Clic sur la carte : pause.', { kind: 'info' });
      };
      // on descend vers le départ, puis on attend que le paysage soit là
      volGlisse(2600, function () { if (gl !== SM3D.gl || !SM3D.actif()) return; gl.once('idle', go); gl.triggerRepaint(); setTimeout(go, 5000); });
    };
    if (SM3D.actif()) { partir(); return; }
    var essais = 0; SM3D.open(true);
    (function attendre() { if (SM3D.actif()) setTimeout(partir, 100); else if (essais++ < 150) setTimeout(attendre, 200); })();
  }
  // Un doigt (ou un clic) met en pause ; deux doigts qui s'écartent ou se rapprochent changent la hauteur sans arrêter le survol.
  var doigtsVol = {}, pinceVol = 0, pauseVol = false;
  function glisseVol() { return Math.min.apply(null, Object.keys(doigtsVol).map(function (i) { return Math.hypot(doigtsVol[i][0] - pauseVol[0], doigtsVol[i][1] - pauseVol[1]); })); }
  function ecart() { var k = Object.keys(doigtsVol); return k.length < 2 ? 0 : Math.hypot(doigtsVol[k[0]][0] - doigtsVol[k[1]][0], doigtsVol[k[0]][1] - doigtsVol[k[1]][1]); }
  map.getContainer().addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('button,a,input,.toast')) return;
    if (VOL.boucle) VOL.stop = true;
    if (SIM.playing && SIM.vol) { doigtsVol = {}; doigtsVol[e.pointerId] = [e.clientX, e.clientY]; pinceVol = 0; pauseVol = [e.clientX, e.clientY]; simPlay(); return; }
    if (!pauseVol || e.pointerType !== 'touch') return;
    doigtsVol[e.pointerId] = [e.clientX, e.clientY];
    if (Object.keys(doigtsVol).length === 2 && glisseVol() < 14) {   // le premier doigt n'a pas glissé : c'est un geste à deux doigts
      pinceVol = ecart(); simPlay(); }
  }, true);
  window.addEventListener('pointermove', function (e) {
    if (!pauseVol || !doigtsVol[e.pointerId]) return;
    if (VOL.sansTel && !SIM.playing && Object.keys(doigtsVol).length === 1 && Math.hypot(e.clientX - pauseVol[0], e.clientY - pauseVol[1]) > 20) volTelephone(false);   // on déplace la carte au doigt
    doigtsVol[e.pointerId] = [e.clientX, e.clientY];
    var d = pinceVol && ecart(); if (d) { volHauteur(VOL.haut * pinceVol / d); pinceVol = d; }
  }, true);
  function leverVol(e) {
    if (!pauseVol || !doigtsVol[e.pointerId]) return;
    delete doigtsVol[e.pointerId]; if (Object.keys(doigtsVol).length) return;
    pauseVol = false; if (pinceVol || !SIM.open || SIM.playing) return;
    toast('Survol en pause : regardez autour de vous.', { kind: 'info', action: { label: 'Reprendre', fn: function () { if (SIM.open && !SIM.playing) simPlay(); } } });
  }
  window.addEventListener('pointerup', leverVol, true); window.addEventListener('pointercancel', leverVol, true);
  function enVol() { return SIM.playing && SIM.vol; }
  map.getContainer().addEventListener('wheel', function (e) {
    if (VOL.boucle) VOL.stop = true;
    if (!enVol()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var dy = e.deltaY * (e.deltaMode === 1 ? 40 : 1); if (Math.abs(e.deltaX) > Math.abs(dy)) return;
    volHauteur(VOL.haut * Math.exp(Math.max(-120, Math.min(120, dy)) * (e.ctrlKey ? 0.01 : 0.0018)));
  }, { capture: true, passive: false });
  document.addEventListener('keydown', function (e) {
    if (SIM.rec && !e.target.closest('.recbar')) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // on ne bouge pas la caméra pendant qu'on filme
    var k = { ArrowUp: 1.12, '-': 1.12, ArrowDown: 1 / 1.12, '+': 1 / 1.12, '=': 1 / 1.12 }[e.key], kv = { ArrowRight: 1.12, ArrowLeft: 1 / 1.12 }[e.key];
    if (!(k || kv) || !enVol() || e.ctrlKey || e.metaKey || e.altKey || (document.activeElement && document.activeElement.closest('input,select,textarea,[contenteditable]'))) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (k) volHauteur(VOL.haut * k); else volVitesse(VOL.vit * kv, true);
  }, true);
  [['#zoom-in', 1 / 1.4], ['#zoom-out', 1.4]].forEach(function (x) {
    $(x[0]).addEventListener('click', function (e) { if (enVol()) { e.stopImmediatePropagation(); volHauteur(VOL.haut * x[1]); } }, true);
  });
  $('#sim-haut').addEventListener('input', function () { volHauteur(VOL.min * Math.pow(VOL.max / VOL.min, this.value / 100)); });
  $('#sim-vit').addEventListener('input', function () { volVitesse(VOL.vmin * Math.pow(VOL.vmax / VOL.vmin, this.value / 100), true); });
  function simRelief() { var on = !!(window.SM3D && SM3D.actif()); $('#sim-haut-f').hidden = $('#sim-vit-f').hidden = !on; $('#sim-dur').closest('label').hidden = on; $('#sim-follow').closest('label').hidden = on; }
  map.on('smrelief', function (e) {
    simRelief(); if (e.on) return;
    SIM.vol = false; traceFin(); if (SIM.open && !SIM.rec) simRender(false);
  });
  try {
    var vg = JSON.parse(localStorage.getItem('scoutmap.survol') || 'null'); if (vg && vg.haut > 0) VOL.haut = +vg.haut;
    if (vg && vg.vit > 0) volVitesse(+vg.vit, true);
  } catch (e) { /* ignoré */ }
  volHauteur(VOL.haut); simRelief();
  function simClose(keepRail) {
    SIM.open = false; SIM.playing = false; cancelAnimationFrame(SIM.raf); traceFin();
    if (SIM.marker) { gCursor.removeLayer(SIM.marker); SIM.marker = null; } if (SIM.trail) { gCursor.removeLayer(SIM.trail); SIM.trail = null; }
    var c = $('#profile').querySelector('.cur'); if (c) c.setAttribute('visibility', 'hidden');
    if (!keepRail) { if (S.voir) showSub(null); else setRail(S.mode || 'route'); }
  }
  // Le tracé affiché dans le profil a changé : on repart du début (ou on ferme s'il n'y a plus de tracé).
  function simSync() {
    if (!SIM.open || SIM.rec) return;
    if (!currentProfile) { simClose(); return; }
    if (currentProfile !== SIM.prof) { SIM.playing = false; cancelAnimationFrame(SIM.raf); traceFin(); simPrepare(currentProfile); SIM.pos = 0; simBtn(); simRender(false); }
  }
  $('#sim-play').addEventListener('click', function () {
    if (!SIM.playing && window.SM3D && SM3D.actif() && window.innerWidth <= 760 && S.panelOpen) togglePanel();   // sur téléphone, toute la place pour le survol
    simPlay();
  });
  $('#sim-restart').addEventListener('click', function () { SIM.pos = 0; simRender(true); });
  $('#sim-close').addEventListener('click', function () { simClose(); });
  $('#sim-slider').addEventListener('input', function () { SIM.pos = this.value / 1000 * SIM.tot; simRender(true); });
  $('#sim-dur').addEventListener('input', function () { SIM.dur = +this.value; $('#sim-dur-v').textContent = SIM.dur + ' s'; });
  $('#sim-follow').addEventListener('change', function () { SIM.follow = this.checked; });

  // ---------- Export vidéo de la simulation ----------
  var REC = { cancel: false, url: null, name: '' };
  function waitTiles(ms) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function chk() {
        var pending = map.getContainer().querySelectorAll('.leaflet-tile:not(.leaflet-tile-loaded)').length;
        if (!pending || Date.now() - t0 > ms) setTimeout(res, 250); else setTimeout(chk, 150);
      })();
    });
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  var FONT = '"Inter","Segoe UI",system-ui,sans-serif';
  // Compose une image de la carte (tuiles déjà chargées par Leaflet + tracés) dans un canvas.
  function drawSimFrame(ctx, W, H, pos, strip) {
    var mapEl = map.getContainer(), mr = mapEl.getBoundingClientRect();
    ctx.fillStyle = '#e6e3d9'; ctx.fillRect(0, 0, W, H);
    var lays = [].slice.call(map.getPane('tilePane').querySelectorAll('.leaflet-layer'));
    lays.sort(function (a, b) { return (parseInt(a.style.zIndex, 10) || 0) - (parseInt(b.style.zIndex, 10) || 0); });
    lays.forEach(function (lay) {
      var op = parseFloat(getComputedStyle(lay).opacity); ctx.globalAlpha = isNaN(op) ? 1 : op;
      [].forEach.call(lay.querySelectorAll('.leaflet-tile'), function (img) {   // image, ou dessin fait sur l'appareil (Plan IGN HD)
        if (img.tagName === 'IMG' && (!img.complete || !img.naturalWidth)) return;
        var r = img.getBoundingClientRect();
        ctx.drawImage(img, Math.floor(r.left - mr.left), Math.floor(r.top - mr.top), Math.ceil(r.width) + 1, Math.ceil(r.height) + 1);
      });
    });
    ctx.globalAlpha = 1;
    function P(la, lo) { return map.latLngToContainerPoint([la, lo]); }
    function path(pts) { ctx.beginPath(); pts.forEach(function (c, i) { var q = P(c[0], c[1]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var items = layersList().filter(function (l) { return l.vis && !l.empty; });
    S.tracks.forEach(function (t) { if (t.show !== false) { path(t.coords); ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = t.color; ctx.lineWidth = 4; ctx.stroke(); } });
    items.forEach(function (l) {
      if (l.type === 'route' && l.res) { path(l.res.line); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = l.color; ctx.lineWidth = 5; ctx.stroke(); }
      else if (l.type === 'az' && l.data.pts.length > 1) { path(l.data.pts); ctx.setLineDash([10, 6]); ctx.strokeStyle = l.color; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]); }
      else if (l.type === 'meas' && l.data.pts.length > 1) { path(l.data.pts); ctx.setLineDash([2, 6]); ctx.strokeStyle = l.color; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]); }
    });
    // trace parcourue
    var r = simAt(pos), pts = SIM.prof.pts;
    path(dejaFait(r));
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = '#c6a24e'; ctx.lineWidth = 7; ctx.stroke();
    function dot(q, rad, fill, label, txt) {
      ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
      if (label) { ctx.fillStyle = txt || '#fff'; ctx.font = '700 ' + Math.round(rad) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, q.x, q.y + 1); }
    }
    items.forEach(function (l) {
      if (l.type === 'route') l.data.wps.forEach(function (w, i) { dot(P(w.lat, w.lon), 12, { start: '#1a7f37', end: '#b4232c', via: '#000761' }[clsOf(l.data, i)], lblOf(l.data, i)); });
      else if (l.type === 'az') l.data.pts.forEach(function (w, i) { dot(P(w[0], w[1]), 11, '#c6a24e', String(i + 1), '#000761'); });
    });
    habillage(ctx, W, H, pos, strip, P(r.lat, r.lon));
  }
  // Par-dessus la carte, à plat ou en relief : curseur (au point q), titre, chiffres, profil d'altitude, mentions.
  function habillage(ctx, W, H, pos, strip, q) {
    var r = simAt(pos), pts = SIM.prof.pts;
    ctx.beginPath(); ctx.arc(q.x, q.y, 15, 0, 6.2832); ctx.fillStyle = '#000761'; ctx.fill();
    ctx.beginPath(); ctx.arc(q.x, q.y, 12.5, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, 6.2832); ctx.fillStyle = '#c6a24e'; ctx.fill();
    // carte d'information
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var title = SIM.label, info = G.fmtDist(r.d) + '  ·  alt. ' + Math.round(r.z) + ' m  ·  pente ' + (r.slope >= 0 ? '+' : '') + r.slope.toFixed(0) + ' %  ·  ' + G.fmtDur(pos);
    ctx.font = '700 18px ' + FONT; var w1 = ctx.measureText(title).width; ctx.font = '500 14px ' + FONT; var w2 = ctx.measureText(info).width;
    var cw = Math.max(w1, w2) + 28;
    ctx.fillStyle = 'rgba(255,255,255,.94)'; rr(ctx, 14, 14, cw, 62, 12); ctx.fill();
    ctx.fillStyle = '#000761'; ctx.font = '700 18px ' + FONT; ctx.fillText(title, 28, 40);
    ctx.fillStyle = '#4d5069'; ctx.font = '500 14px ' + FONT; ctx.fillText(info, 28, 63);
    // profil d'altitude
    if (strip) {
      var sh = Math.round(H * 0.2), sx = 14, sy = H - sh - 14, sw = W - 28, pad = 12;
      ctx.fillStyle = 'rgba(255,255,255,.94)'; rr(ctx, sx, sy, sw, sh, 12); ctx.fill();
      var tot = pts[pts.length - 1].d || 1, zs = pts.map(function (a) { return a.z; }), lo = Math.min.apply(null, zs), hi = Math.max.apply(null, zs), span = Math.max(10, hi - lo);
      var X = function (d) { return sx + pad + d / tot * (sw - 2 * pad); }, Y = function (z) { return sy + sh - pad - 8 - (z - lo) / span * (sh - 2 * pad - 14); };
      ctx.beginPath(); pts.forEach(function (a, i) { if (i) ctx.lineTo(X(a.d), Y(a.z)); else ctx.moveTo(X(a.d), Y(a.z)); });
      ctx.lineTo(X(tot), sy + sh - pad - 8); ctx.lineTo(X(0), sy + sh - pad - 8); ctx.closePath(); ctx.fillStyle = 'rgba(198,162,78,.45)'; ctx.fill();
      ctx.beginPath(); pts.forEach(function (a, i) { if (i) ctx.lineTo(X(a.d), Y(a.z)); else ctx.moveTo(X(a.d), Y(a.z)); }); ctx.strokeStyle = '#000761'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(r.d), sy + 6); ctx.lineTo(X(r.d), sy + sh - 6); ctx.strokeStyle = '#c6a24e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(X(r.d), Y(r.z), 6, 0, 6.2832); ctx.fillStyle = '#c6a24e'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#000761'; ctx.stroke();
      ctx.fillStyle = '#6b6f85'; ctx.font = '500 12px ' + FONT; ctx.textAlign = 'left'; ctx.fillText(Math.round(lo) + ' – ' + Math.round(hi) + ' m', sx + pad, sy + 16);
    }
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '500 11px ' + FONT; ctx.textAlign = 'right';
    var at = '© IGN – Géoplateforme · ScoutMap FSGGB', aw = ctx.measureText(at).width + 12;
    ctx.fillRect(W - aw - 4, strip ? H - 12 - Math.round(H * 0.2) - 30 : H - 24, aw, 18); ctx.fillStyle = '#4d5069'; ctx.fillText(at, W - 10, strip ? H - 12 - Math.round(H * 0.2) - 17 : H - 11);
  }
  function recBar(msg) { var b = $('#recbar'); b.hidden = !msg; if (msg) $('#rec-txt').textContent = msg; }
  // Recadre la carte sur le parcours, attend les tuiles, puis enregistre la simulation.
  function exportVideo(strip) {
    if (!SIM.open || !SIM.prof) { toast('Ouvrez d’abord la simulation d’un parcours.'); return; }
    if ((!window.MediaRecorder && !window.VideoEncoder) || !HTMLCanvasElement.prototype.captureStream) { toast('Ce navigateur ne sait pas enregistrer de vidéo : essayez Chrome, Edge ou Firefox récent.'); return; }
    if (window.SM3D && SM3D.actif()) { filmerVol(strip); return; }   // en relief, on filme le survol
    var mapEl = map.getContainer(), W = mapEl.clientWidth - (mapEl.clientWidth % 2), H = mapEl.clientHeight - (mapEl.clientHeight % 2);
    var saveC = map.getCenter(), saveZ = map.getZoom();
    REC.cancel = false; SIM.rec = true; SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn(); closePops(); map.closePopup();
    recBar('Recadrage de la carte…');
    var b = L.latLngBounds(SIM.prof.pts.map(function (q) { return [q.lat, q.lon]; }));
    map.fitBounds(b, { paddingTopLeft: [70, 100], paddingBottomRight: [70, strip ? Math.round(H * 0.2) + 50 : 60], animate: false, maxZoom: 17 });
    function restore() { SIM.rec = false; map.setView(saveC, saveZ, { animate: false }); SIM.pos = 0; simRender(false); recBar(''); }
    waitTiles(10000).then(function () {
      if (REC.cancel) { restore(); return; }
      var k = Math.max(1, Math.min(window.devicePixelRatio || 1, 1920 / Math.max(W, H))), canvas = document.createElement('canvas');
      canvas.width = Math.round(W * k / 2) * 2; canvas.height = Math.round(H * k / 2) * 2;
      var ctx = canvas.getContext('2d'), HOLD0 = 700, RUN = SIM.dur * 1000, FIN = HOLD0 + RUN + 1000, cam = null, t0 = 0;
      function dessin(e) {
        ctx.setTransform(k, 0, 0, k, 0, 0); drawSimFrame(ctx, W, H, Math.max(0, Math.min(1, (e - HOLD0) / RUN)) * SIM.tot, strip);
        recBar('Enregistrement… ' + Math.min(100, Math.round(e / FIN * 100)) + ' %');
      }
      function filmer(n) {   // image par image ; sans compresseur, au rythme de la montre
        var e = cam.direct ? performance.now() - t0 : n * 1000 / IPS;
        if (REC.cancel || e >= FIN) return Promise.resolve();
        dessin(e);
        return cam.image().then(cam.direct || n % 5 === 0 ? function () { return new Promise(requestAnimationFrame); } : null).then(function () { return filmer(n + 1); });
      }
      dessin(0);
      camescope(canvas).then(function (c) { cam = c; t0 = performance.now(); return filmer(0); })
        .then(function () { if (REC.cancel) { cam.jeter(); return null; } recBar('Assemblage de la vidéo…'); return cam.fin(); })
        .then(function (b) { restore(); if (b) showVideo(b, b.type); else toast('Enregistrement annulé.'); })
        .catch(function (e) { if (cam) cam.jeter(); restore(); toast('Enregistrement impossible : ' + ((e && e.message) || e), { kind: 'warn' }); });
    });
  }
  // ---------- Vidéo du survol ----------
  // Le vol est refait image par image : la caméra avance de 1/30 s, on laisse un instant au paysage pour arriver, on prend l'image.
  // La vidéo est donc fluide même si l'appareil est lent. Sans VideoEncoder (vieux navigateurs), on enregistre en direct.
  // Même caméscope pour la vidéo de la carte à plat.
  var IPS = 30;
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function camescope(canvas) {
    var w = canvas.width, h = canvas.height, debit = Math.round(Math.max(4e6, Math.min(14e6, w * h * IPS * 0.12)));
    // Un compresseur est retenu après un vrai essai de deux images : certains téléphones annoncent des formats qu'ils ne savent pas faire
    var essai = function (liste) {
      if (!window.VideoEncoder || !liste.length) return Promise.resolve(null);
      var c = { codec: liste[0], width: w, height: h, bitrate: debit, framerate: IPS, latencyMode: 'quality' }, h264 = /^avc1/.test(c.codec), suite = function () { return essai(liste.slice(1)); };
      if (h264) c.avc = { format: 'avc' };
      return VideoEncoder.isConfigSupported(c).then(function (r) {
        if (!r.supported) return suite();
        return new Promise(function (ok) {
          var vues = 0, desc = false, e = new VideoEncoder({ error: function () { ok(false); }, output: function (x, m) { vues++; if (m && m.decoderConfig && m.decoderConfig.description) desc = true; } });
          e.configure(c);
          for (var i = 0; i < 2; i++) { var f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / IPS) }); e.encode(f, { keyFrame: !i }); f.close(); }
          e.flush().then(function () { e.close(); ok(vues === 2 && (desc || !h264)); }, function () { ok(false); });
          setTimeout(function () { ok(false); }, 6000);
        }).then(function (bon) { return bon ? c : suite(); });
      }).catch(suite);
    };
    // H.264 en MP4 d'abord : c'est ce que lisent WhatsApp et l'iPhone
    return essai(['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f', 'vp09.00.41.08', 'vp8']).then(function (cfg) {
      if (cfg) {
        var images = [], panne = null, n = 0, deco = null;
        var enc = new VideoEncoder({ error: function (e) { panne = e; }, output: function (c, m) { if (m && m.decoderConfig && !deco) deco = m.decoderConfig; var d = new Uint8Array(c.byteLength); c.copyTo(d); images.push({ data: d, t: c.timestamp / 1000, cle: c.type === 'key' }); } });
        enc.configure(cfg);
        return {
          image: function () {
            if (panne) throw panne;
            var f = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / IPS), duration: Math.round(1e6 / IPS) }); enc.encode(f, { keyFrame: n % (2 * IPS) === 0 }); f.close(); n++;
            return (function attendre() { return enc.encodeQueueSize > 5 && !panne ? pause(10).then(attendre) : Promise.resolve(); })();
          },
          fin: function () { return enc.flush().then(function () { enc.close(); if (panne) throw panne; if (cfg.avc) { var q = deco.description; return new Blob(SMMp4.fichier({ w: w, h: h, images: images, duree: n * 1000 / IPS, couleurs: deco.colorSpace, avcc: q.buffer ? new Uint8Array(q.buffer, q.byteOffset, q.byteLength) : new Uint8Array(q) }), { type: 'video/mp4' }); } return new Blob(SMWebm.fichier({ w: w, h: h, codec: cfg.codec === 'vp8' ? 'V_VP8' : 'V_VP9', images: images, duree: n * 1000 / IPS }), { type: 'video/webm' }); }); },
          jeter: function () { if (enc.state !== 'closed') enc.close(); }
        };
      }
      var mime = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || '', bouts = [];
      var rec = new MediaRecorder(canvas.captureStream(IPS), mime ? { mimeType: mime, videoBitsPerSecond: debit } : {});
      rec.ondataavailable = function (e) { if (e.data && e.data.size) bouts.push(e.data); }; rec.start(500);
      return {
        direct: true, image: function () { return Promise.resolve(); }, jeter: function () { if (rec.state !== 'inactive') rec.stop(); },
        fin: function () { return new Promise(function (ok) { rec.onstop = function () { ok(new Blob(bouts, { type: rec.mimeType || mime || 'video/webm' })); }; rec.stop(); }); }
      };
    });
  }
  function reperesVus() {   // épingles visibles à l'écran : ce qui est loin d'abord
    var out = [];
    map.eachLayer(function (l) {
      var e = l instanceof L.Marker && l._icon && l._icon.querySelector('.pin'); if (!e) return;
      var q = map.latLngToContainerPoint(l.getLatLng()); if (q.x < -900 || q.y < -900) return;
      var c = getComputedStyle(e); out.push({ x: q.x, y: q.y, t: e.getAttribute('data-l') || '', fond: (c.getPropertyValue('--pc') || '').trim() || c.backgroundColor, encre: c.color });
    });
    return out.sort(function (a, b) { return a.y - b.y; });
  }
  var EPINGLE = new Path2D('M16 41C16 41 3 26.5 3 15.5 3 8 8.8 2 16 2s13 6 13 13.5C29 26.5 16 41 16 41z');
  function dessinerVol(ctx, k, W, H, strip) {
    var g = document.body.getAttribute('data-pt') === 'epingle', r = simAt(SIM.pos);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#cfe0ee'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(SM3D.gl.getCanvas(), 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    reperesVus().forEach(function (p) {
      var cy = g ? p.y - 26.5 : p.y;
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.fillStyle = p.fond;
      if (g) { ctx.save(); ctx.translate(p.x - 16, p.y - 42); ctx.stroke(EPINGLE); ctx.fill(EPINGLE); ctx.restore(); }   // même forme qu'à l'écran (css/style.css)
      else { ctx.beginPath(); ctx.arc(p.x, cy, 13, 0, 6.2832); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = p.encre; ctx.font = '700 12px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.t, p.x, cy + 0.5);
    });
    habillage(ctx, W, H, SIM.pos, strip, map.latLngToContainerPoint([r.lat, r.lon]));
  }
  function filmerVol(strip) {
    SM3D.figer(true);
    var gl = SM3D.gl, boite = map.getContainer(), W = boite.clientWidth, H = boite.clientHeight, cv = gl.getCanvas();
    var k = Math.min(cv.width / W, 1920 / Math.max(W, H)), canvas = document.createElement('canvas');
    canvas.width = Math.round(W * k / 2) * 2; canvas.height = Math.round(H * k / 2) * 2;
    var ctx = canvas.getContext('2d'), cam = null, avant = 0, verrou = null, n = 0;
    REC.cancel = REC.fin = false; SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn(); if (VOL.boucle) VOL.stop = true;
    closePops(); map.closePopup(); hideCtx(); SIM.rec = true; document.body.classList.add('en-rec'); $('#rec-fin').hidden = false;
    recBar('Préparation du survol…');
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (v) { verrou = v; if (!SIM.rec) v.release(); }, function () { /* refusé */ });
    function photo() {   // l'image se prend pendant l'affichage : après, le navigateur l'efface
      return new Promise(function (ok, non) { gl.once('render', function () { try { dessinerVol(ctx, k, W, H, strip); ok(); } catch (e) { non(e); } }); if (cam && cam.direct) gl.triggerRepaint(); else SM3D.photo(); });
    }
    // Le paysage des trois prochaines secondes de film se charge pendant qu'on dessine les images d'avant.
    function prevoir() {
      var d = simAt(SIM.pos).d, c = gl.getCenter(), ici = surTrace(d), v = VOL.vit / 3.6;
      SM3D.prevoir([0.5, 1.2, 2, 3].map(function (s) {
        var q = surTrace(d + v * s), a = surTrace(d + v * s - 20), b = surTrace(d + v * s + Math.max(12, VOL.haut, v * 2));
        return { lng: c.lng + q.lon - ici.lon, lat: c.lat + q.lat - ici.lat, cap: Math.atan2((b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI };
      }));
    }
    function paysage(ms) { var t0 = performance.now(); return (function voir() { return REC.cancel || performance.now() - t0 > ms || SM3D.pret() ? Promise.resolve() : pause(25).then(voir); })(); }
    function placer() { volCamera(99); simRender(false); }
    function fixe(n) { return n <= 0 || REC.cancel ? Promise.resolve() : photo().then(cam.image).then(cam.direct ? function () { return pause(1000 / IPS); } : null).then(function () { return fixe(n - 1); }); }
    var canal = new MessageChannel();   // entre deux images, on laisse la main au navigateur (tuiles qui arrivent, bouton Annuler), sans perdre de temps
    function souffle() { return new Promise(function (ok) { canal.port1.onmessage = ok; canal.port2.postMessage(0); }); }
    function voler() {
      if (REC.cancel || REC.fin || SIM.pos >= SIM.tot) return Promise.resolve();
      var t = performance.now(), dt = cam.direct ? Math.min(1, (t - avant) / 1000) : 1 / IPS; avant = t;
      SIM.pos = volAvance(dt); volCamera(dt); simRender(false);
      recBar('Vidéo du survol… ' + Math.floor(simAt(SIM.pos).d / SIM.cum[SIM.cum.length - 1] * 100) + ' %');
      return Promise.resolve(cam.direct || n++ % 12 ? null : prevoir()).then(function () { return paysage(150); }).then(photo).then(cam.image).then(souffle).then(voler);
    }
    function ranger() {
      SIM.rec = false; SM3D.manuel(false); SM3D.figer(false); document.body.classList.remove('en-rec'); $('#rec-fin').hidden = true; recBar(''); if (verrou) verrou.release();
      if (SIM.open && SM3D.actif()) { SIM.pos = 0; simRender(false); }
    }
    SIM.pos = 0; traceDebut(); placer(); prevoir();
    pause(150).then(function () { return paysage(6000); }).then(function () { placer(); return paysage(2500); })
      .then(function () { return camescope(canvas); }).then(function (c) { cam = c; if (!c.direct) SM3D.manuel(true); return fixe(20); })
      .then(function () { avant = performance.now(); return voler(); }).then(function () { return fixe(IPS); })
      .then(function () { if (REC.cancel) { cam.jeter(); return null; } recBar('Assemblage de la vidéo…'); return cam.fin(); })
      .then(function (b) { ranger(); if (b) showVideo(b, b.type); else toast('Enregistrement annulé.'); })
      .catch(function (e) { if (cam) cam.jeter(); ranger(); toast('Enregistrement impossible : ' + ((e && e.message) || e), { kind: 'warn' }); });
  }
  function showVideo(blob, mime) {
    if (REC.url) URL.revokeObjectURL(REC.url);
    REC.url = URL.createObjectURL(blob);
    var ext = /mp4/.test(mime) ? 'mp4' : 'webm', base = safeName(S.name || SIM.label);
    REC.name = base + '-simulation-' + new Date().toISOString().slice(0, 10) + '.' + ext;
    $('#vid-preview').src = REC.url;
    $('#vid-info').textContent = REC.name + ' · ' + (blob.size / 1048576).toFixed(1).replace('.', ',') + ' Mo · format ' + ext.toUpperCase() + (ext === 'webm' ? ' : ce navigateur ne sait pas faire de MP4. WhatsApp et l’iPhone peuvent refuser ce fichier : refaites la vidéo avec Chrome, Edge, Safari ou l’application Android.' : ' (WhatsApp, iPhone, ordinateur)');
    var fic = new File([blob], REC.name, { type: 'video/' + ext }); REC.fichier = fic;
    $('#vid-share').hidden = !(navigator.canShare && navigator.canShare({ files: [fic] }));
    openDlg('dlg-video-done');
    var v = $('#vid-preview'); v.play && v.play().catch(function () { /* lecture automatique refusée */ });
  }
  function closeVideo() { var d = $('#dlg-video-done'); if (d.open) d.close(); $('#vid-preview').removeAttribute('src'); if (REC.url) { URL.revokeObjectURL(REC.url); REC.url = null; REC.fichier = null; } }
  $('#sim-video').addEventListener('click', function () { 
    var vol = !!(window.SM3D && SM3D.actif());
    $('#vid-plat').hidden = vol; $('#vid-vol').hidden = !vol; $('#vid-dur').textContent = SIM.dur + ' s';
    $('#vid-haut').textContent = $('#sim-haut-v').textContent; $('#vid-vit').textContent = $('#sim-vit-v').textContent; $('#vid-temps').textContent = duree(SIM.cum[SIM.cum.length - 1] / (VOL.vit / 3.6));
    openDlg('dlg-video'); });
  $('#vid-cancel').addEventListener('click', function () { $('#dlg-video').close(); });
  $('#vid-go').addEventListener('click', function () { $('#dlg-video').close(); exportVideo($('#vid-profile').checked); });
  $('#rec-fin').addEventListener('click', function () { REC.fin = true; });
  $('#rec-cancel').addEventListener('click', function () { REC.cancel = true; });
  $('#vid-save').addEventListener('click', function () {
    var a = document.createElement('a'); a.href = REC.url; a.download = REC.name; document.body.appendChild(a); a.click(); a.remove();
    toast('Vidéo enregistrée : ' + REC.name);
    $('#dlg-video-done').close(); setTimeout(closeVideo, 3000);
  });
  $('#vid-share').addEventListener('click', function () { navigator.share({ files: [REC.fichier], title: REC.name }).catch(function (e) { if (e.name !== 'AbortError') toast('Partage impossible : enregistrez la vidéo, puis envoyez-la.', { kind: 'warn' }); }); });
  $('#vid-discard').addEventListener('click', function () { closeVideo(); toast('Vidéo non enregistrée.'); });
  $('#dlg-video-done').addEventListener('close', function () { $('#vid-preview').pause && $('#vid-preview').pause(); });

  /* ==== src/app/15-accueil.js : page d'accueil (mini-tutoriels, tous les travaux enregistrés, astuces) ==== */
  // Elle s'ouvre au démarrage sur ordinateur (réglable en bas de la page) et par le logo, « Fichier › Accueil » ou le Menu du téléphone.
  // Jamais pour un invité, un lien partagé, un lien d'action ni une page intégrée : ces personnes viennent voir une carte.
  // Les images animées sont tournées dans la vraie application : docs/tutoriel/astuces.js. Le texte est ici, hors de l'image.
  var ACC = { el: $('#accueil'), i: 0, fini: false, choisi: false, CLE: 'scoutmap.accueil' };
  var ASTUCES = [
    { f: 'itineraire', t: 'Tracer un itinéraire', s: 'Cliquez le départ, puis chaque étape : le chemin suit les sentiers, avec la distance et le dénivelé.', a: function () { projAutosave(); newProject('route'); } },
    { f: 'azimut', t: 'Marcher à la boussole', s: 'Choisissez « Azimut » et cliquez l’arrivée : l’angle à suivre et la distance s’affichent.', a: function () { projAutosave(); newProject('route'); S.route.seg = 'az'; S.route.loop = false; syncRouteUi(); setTool('route'); persist(); } },
    { f: 'fonds', t: 'Changer de carte', s: 'Le bouton « Fonds et infos », en bas à gauche, passe de la carte IGN aux photos aériennes.', a: function () { showHome(false); togglePop('layer-pop', true); popTab('base'); } },
    { f: 'relief', t: 'Voir le terrain en relief', s: 'Le bouton « 3D » soulève la carte. Clic droit et glisser, ou deux doigts, pour tourner autour.', a: function () { showHome(false); if (window.SM3D && !SM3D.actif()) SM3D.toggle(); } },
    { f: 'jeu', t: 'Préparer un grand jeu', s: 'Choisissez un élément à gauche, cliquez la carte pour le poser : bases, camps, limites, équipes.', a: function () { projAutosave(); newProject('game'); } },
    { f: 'imprimer', t: 'Imprimer pour le terrain', s: 'La feuille de route et les cartes à l’échelle sortent prêtes à imprimer, une feuille par page.', a: function () { showHome(false); openPdf(); } }
  ];
  function accOuvert() { return !ACC.el.hidden; }
  function accPref() { try { return localStorage.getItem(ACC.CLE) !== 'non'; } catch (e) { return true; } }
  function accFixe() { return window.SMReseau && SMReseau.econome() || !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }   // image fixe : réseau à ménager, ou animations refusées

  // Petit dessin du travail : le tracé, les azimuts ou les éléments du jeu, à la bonne forme (aucune carte téléchargée)
  function croquis(d) {
    d = d || {}; var L = [], P = [], num = function (a, b) { return typeof a === 'number' && typeof b === 'number' && isFinite(a) && isFinite(b); };
    var pts = function (l) { return (Array.isArray(l) ? l : []).map(function (p) { return Array.isArray(p) ? [p[0], p[1]] : p ? [p.lat, p.lon == null ? p.lng : p.lon] : []; }).filter(function (p) { return num(p[0], p[1]); }); };
    var r = pts(d.route && d.route.wps), l = pts(d.res && d.res.line); if (l.length > 1) L.push(l); else if (r.length > 1) L.push(r); P = P.concat(r.map(function (p) { return [p, 'e']; }));
    var a = pts(d.az && d.az.pts); if (a.length > 1) L.push(a); P = P.concat(a.map(function (p) { return [p, 'z']; }));
    ((d.game && Array.isArray(d.game.shapes) && d.game.shapes) || []).slice(0, 120).forEach(function (s) { var q = pts(s && s.pts); if (q.length > 1) L.push(q); else if (q[0]) P.push([q[0], 'j']); });
    var T = [].concat.apply(P.map(function (p) { return p[0]; }), L); if (!T.length) return '';
    var la = T.map(function (p) { return p[0]; }), lo = T.map(function (p) { return p[1]; }), mm = function (x, f) { return x.reduce(function (m, v) { return f(m, v); }); };
    var y0 = mm(la, Math.min), y1 = mm(la, Math.max), x0 = mm(lo, Math.min), x1 = mm(lo, Math.max), k = Math.cos((y0 + y1) / 2 * Math.PI / 180), w = Math.max((x1 - x0) * k, 1e-5), h = Math.max(y1 - y0, 1e-5), z = Math.min(132 / w, 62 / h);
    var X = function (p) { return (80 + ((p[1] - (x0 + x1) / 2) * k) * z).toFixed(1) + ' ' + (45 - (p[0] - (y0 + y1) / 2) * z).toFixed(1); };
    var chemin = function (q) { var pas = Math.max(1, Math.ceil(q.length / 160)); return 'M' + q.filter(function (p, i) { return i % pas === 0 || i === q.length - 1; }).map(X).join('L'); };
    return L.map(function (q) { return '<path d="' + chemin(q) + '"/>'; }).join('') + P.slice(0, 60).map(function (p) { var c = X(p[0]).split(' '); return '<circle class="' + p[1] + '" cx="' + c[0] + '" cy="' + c[1] + '" r="' + (p[1] === 'j' ? 2.6 : 3.2) + '"/>'; }).join('');
  }
  function accTravaux() {
    var list = projList().sort(function (a, b) { return b.updated - a.updated; }), q = ($('#ac-q').value || '').trim().toLowerCase(), n = list.length;
    $('#ac-nb').textContent = n ? n + (n > 1 ? ' travaux' : ' travail') : ''; $('#ac-cherche').hidden = n < 7;
    var vus = q ? list.filter(function (e) { return (e.name + ' ' + (e.kinds || []).join(' ')).toLowerCase().indexOf(q) >= 0; }) : list;
    $('#ac-travaux').innerHTML = vus.length ? vus.map(function (e) {
      var c = ''; try { c = croquis(e.data); } catch (x) { /* travail abîmé : pas de dessin */ }
      return '<li data-id="' + (+e.id) + '"><button type="button" class="ac-ouvre" data-a="open"><svg viewBox="0 0 160 90" aria-hidden="true">' + c + '</svg><b>' + esc(e.name) + '</b><small>' + esc((e.kinds || []).join(' · ')) + '</small><small>' + fmtWhen(e.updated) + '</small></button>' +
        '<span class="ac-act"><button type="button" class="ibtn" data-a="dl" title="Télécharger ce travail" aria-label="Télécharger ' + esc(e.name) + '">' + ic('download') + '</button><button type="button" class="ibtn danger" data-a="del" title="Supprimer" aria-label="Supprimer ' + esc(e.name) + '">' + ic('trash') + '</button></span></li>';
    }).join('') : '<li class="ac-vide">' + (n ? 'Aucun travail ne porte ce nom.' : 'Vos itinéraires et vos jeux apparaîtront ici dès que vous commencerez à dessiner. L’enregistrement est automatique.') + '</li>';
    var der = list[0]; $('#ac-reprendre').hidden = !der; if (der) $('#ac-reprendre span').textContent = 'Reprendre « ' + der.name + ' »';
    $('#ac-neuf').className = der ? '' : 'p';
  }
  function accAstuce(i, choisi) {
    var n = ASTUCES.length, v = $('#ac-video'), a = ASTUCES[ACC.i = (i % n + n) % n], fixe = accFixe(); if (choisi) ACC.choisi = true;
    v.pause(); v.removeAttribute('src'); v.poster = 'assets/astuces/' + a.f + '.webp'; v.setAttribute('aria-label', a.t); v.loop = ACC.choisi;
    if (fixe) v.load(); else { v.src = 'assets/astuces/' + a.f + '.mp4'; accJouer(); }
    $('#ac-titre').textContent = a.t; $('#ac-texte').textContent = a.s; $('#ac-num').textContent = 'Astuce ' + (ACC.i + 1) + ' sur ' + n;
    $$('#ac-points button').forEach(function (b, k) { b.classList.toggle('on', k === ACC.i); if (k === ACC.i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }
  function accJouer() { var p = $('#ac-video').play(); if (p && p.catch) p.catch(function () { /* lecture refusée ou sans réseau : l'image fixe reste */ }); }
  function accMontrer(oui) {
    if (oui === accOuvert()) { if (oui) accTravaux(); return; }
    ACC.el.hidden = !oui; document.body.classList.toggle('sur-accueil', oui);
    if (!oui) { var v = $('#ac-video'); v.pause(); v.removeAttribute('src'); v.load(); return; }
    ACC.choisi = false; accTravaux(); ACC.el.scrollTop = 0; accAstuce(ACC.vu ? ACC.i + 1 : ACC.i); ACC.vu = true;
  }
  $('#ac-points').innerHTML = ASTUCES.map(function (a, i) { return '<button type="button" data-i="' + i + '" aria-label="' + esc(a.t) + '"></button>'; }).join('');
  $('#ac-video').addEventListener('ended', function () { if (accOuvert() && !ACC.choisi) accAstuce(ACC.i + 1); });
  $('#ac-video').addEventListener('error', function () { this.removeAttribute('src'); });
  ACC.el.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var li = b.closest('li[data-id]');
    if (li) { travailClic(b.dataset.a, +li.dataset.id); return; }
    if (b.dataset.i) { accAstuce(+b.dataset.i, true); return; }
    var x = b.dataset.ac;
    if (x === 'avant' || x === 'apres') accAstuce(ACC.i + (x === 'apres' ? 1 : -1), true);
    else if (x === 'essayer') ASTUCES[ACC.i].a();
    else if (x === 'reprendre') { var d = projList().sort(function (p, q) { return q.updated - p.updated; })[0]; if (d) travailClic('open', d.id); }
    else if (x === 'ouvrir') $('#file-gpx').click();
    else if (x === 'carte') showHome(false);
    else if (x === 'videos') openTuto('route');
    else if (x === 'horsligne') { showHome(false); if (window.SM && SM.settings) SM.settings.open('offline'); }
    else if (x === 'installer') SM.install();
  });
  $('#ac-q').addEventListener('input', accTravaux);
  $('#ac-video').addEventListener('click', function () { if (!this.src) { this.src = 'assets/astuces/' + ASTUCES[ACC.i].f + '.mp4'; accJouer(); } else if (this.paused) accJouer(); else this.pause(); });
  $('#ac-pref').checked = accPref(); $('#ac-pref').addEventListener('change', function () { try { localStorage.setItem(ACC.CLE, this.checked ? 'oui' : 'non'); } catch (e) { /* réglage non gardé */ } });
  document.addEventListener('visibilitychange', function () { if (!accOuvert()) return; if (document.hidden) $('#ac-video').pause(); else if ($('#ac-video').src) accJouer(); });
  // Au démarrage : sur ordinateur, si l'adresse est nue et que personne ne l'a désactivée ; sur téléphone, seulement la toute première fois
  function accDemarrage() {
    if (VIEWER || S.partage || !accPref() || location.hash.length > 1 || location.search.length > 1) return;
    try { if (window.top !== window.self) return; } catch (e) { return; }
    if (isMobile()) { var vu; try { vu = localStorage.getItem('scoutmap.accueil.vu'); } catch (e) { vu = '1'; } if (vu || projList().length) return; }
    try { localStorage.setItem('scoutmap.accueil.vu', '1'); } catch (e) { /* rien */ }
    accMontrer(true);
  }

  /* ==== src/app/15-commandes-demarrage.js : annuler / rétablir, menus du haut, raccourcis clavier, démarrage ==== */
  // ---------- Annuler / rétablir ----------
  function hRestore(json) {
    var o = JSON.parse(json);
    S.route = o.route; S.az = o.az; S.meas = o.meas; S.game = o.game || freshGame(null, 1); S.layers = o.layers; S.vis = o.vis; S.tracks = o.tracks; RT.route = o.res || null;
    select(null); applyVis(); syncRouteUi(); refreshRouteView(); renderAz(); renderMeas(); renderTracks(); renderStored(); renderLayerList(); if (window.SM && SM.game) SM.game.render();
    H.lastKey = hKey(); H.lastSnap = json; H.lastT = Date.now() - 1000; persist(); hButtons();
  }
  function undoAction() {
    if (!H.undo.length) { toast('Rien à annuler.'); return; }
    H.redo.push(hSnap()); hRestore(H.undo.pop()); hButtons(); toast('Annulé.', { level: 'discret' });
  }
  function redoAction() {
    if (!H.redo.length) { toast('Rien à rétablir.'); return; }
    H.undo.push(hSnap()); hRestore(H.redo.pop()); hButtons(); toast('Rétabli.', { level: 'discret' });
  }
  $('#btn-undo').addEventListener('click', undoAction);
  $('#btn-redo').addEventListener('click', redoAction);

  // ---------- Menus ----------
  function canUndo() { return S.rail === 'game' ? false : S.rail === 'route' ? S.route.wps.length > 0 : S.rail === 'az' ? S.az.pts.length > 0 : S.rail === 'meas' ? S.meas.pts.length > 0 : false; }
  function removeLast() {
    if (S.rail === 'route') $('#route-undo').click(); else if (S.rail === 'az') $('#az-undo').click(); else if (S.rail === 'meas') $('#meas-undo').click();
  }
  function openTuto(key) {
    if (typeof key !== 'string') key = atelier() === 'game' ? 'game' : 'route';
    var v = $('#tuto-video'); v.pause();
    v.setAttribute('poster', 'assets/tuto-poster-' + key + '.png'); v.setAttribute('src', 'assets/tuto-' + key + '.mp4'); v.load();
    $('#tuto-newtab').href = 'assets/tuto-' + key + '.mp4';
    $$('#tuto-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === key); });
    openDlg('dlg-tuto');
  }
  $$('#tuto-tabs button').forEach(function (b) { b.addEventListener('click', function () { openTuto(b.dataset.t); }); });
  $$('[data-tuto]').forEach(function (b) { b.addEventListener('click', function () { openTuto(b.dataset.tuto); }); });
  $('#btn-tuto').addEventListener('click', function () { openTuto(); });
  $('#tuto-close').addEventListener('click', function () { var v = $('#tuto-video'); v.pause(); $('#dlg-tuto').close(); });
  $('#dlg-tuto').addEventListener('close', function () { $('#tuto-video').pause(); });
  var MENUS = {
    file: [
      { t: 'Accueil et travaux enregistrés', i: 'home', a: function () { showHome(true); } },
      { t: 'Nouvel itinéraire', i: 'route', a: function () { projAutosave(); newProject('route'); } },
      { t: 'Nouveau grand jeu', i: 'flag', a: function () { projAutosave(); newProject('game'); } },
      { t: 'Ouvrir un fichier (PDF ScoutMap, GPX, KML, GeoJSON)…', i: 'upload', k: 'Ctrl+O', a: function () { $('#file-gpx').click(); } },
      '-',
      { t: 'Enregistrer (page web .html : se rouvre ici, se partage)', i: 'download', k: 'Ctrl+S', a: function () { exportHtml(); } },
      { t: 'Exporter la trace en GPX (autres applications)', i: 'export', a: openExport },
      '-',
      { t: 'Imprimer ou enregistrer en PDF…', i: 'printer', k: 'Ctrl+P', a: function () { openPdf(); } }
    ],
    edit: [
      { t: 'Annuler', i: 'undo', k: 'Ctrl+Z', a: undoAction, dis: function () { return !H.undo.length; } },
      { t: 'Rétablir', i: 'redo', k: 'Ctrl+Y', a: redoAction, dis: function () { return !H.redo.length; } },
      '-',
      { t: 'Supprimer le point sélectionné', i: 'trash', k: 'Suppr', a: deleteSelected, dis: function () { return !SEL; } },
      { t: 'Inverser le sens de l’itinéraire', i: 'swap', a: reverseRoute, dis: function () { return S.route.wps.length < 2; } },
      '-',
      { t: 'Tout effacer…', i: 'trash', a: function () { resetAll(true); } }
    ],
    create: [
      { t: 'Simulation du parcours…', i: 'play', a: simOpen, dis: function () { return !currentProfile; } },
      { t: 'Survol de l’itinéraire en 3D', i: 'mountain', a: survol, dis: function () { return !currentProfile; } },
      { t: 'Hors connexion et application…', i: 'download', a: function () { togglePop('off-pop', true); } }
    ],
    view: [
      { t: 'Fond de carte et informations…', i: 'map', a: function () { togglePop('layer-pop', true); popTab('base'); } },
      { t: 'Recadrer sur le tracé', i: 'target', a: function () { $('#fit-all').click(); } },
      '-',
      { t: 'Plein écran', i: 'plein', a: function () { setPlein(true); } },
      { t: 'Thème sombre', chk: function () { return !!window.FSGGB_THEME && FSGGB_THEME.sombre(); }, a: function () { if (window.FSGGB_THEME) FSGGB_THEME.basculer(); } },
      { t: 'Panneau latéral', chk: function () { return S.panelOpen; }, a: togglePanel },
      { t: 'Profil d’altitude', chk: function () { return S.dockOpen; }, a: toggleDock },
      '-',
      { t: 'Échelle 1 : 25 000', a: function () { setScale(25000); } },
      { t: 'Échelle 1 : 10 000', g: 1, a: function () { setScale(10000); } },
      { t: 'Échelle 1 : 5 000', g: 1, a: function () { setScale(5000); } },
      { t: 'Échelle 1 : 50 000', a: function () { setScale(50000); } },
      { t: 'Voir toute la France', a: function () { map.setView([46.6, 2.5], 5.6); } },
      '-',
      { t: 'Ciel et météo au centre de la carte', i: 'cloud', a: function () { if (window.SMCiel) SMCiel.ouvrir(); } },
      { t: 'Carte en relief (3D)', i: 'mountain', chk: function () { return !!(window.SM3D && SM3D.actif()); }, a: function () { if (window.SM3D) SM3D.toggle(); } }
    ],
    help: [
      { t: 'Mettre à jour le site (version ' + SITE_V + ')', i: 'download', a: forceUpdate },
      '-',
      { t: 'Tutoriel itinéraire et azimuts', i: 'route', a: function () { openTuto('route'); } },
      { t: 'Tutoriel survol en 3D', i: 'play', a: function () { openTuto('vol'); } },
      { t: 'Tutoriel grand jeu', i: 'flag', a: function () { openTuto('game'); } },
      '-',
      { t: 'Contacter le service informatique : service-informatique@fsggb.fr', i: 'file', a: function () { window.location.href = 'mailto:service-informatique@fsggb.fr?subject=' + encodeURIComponent('ScoutMap'); } },
      { t: 'Raccourcis clavier', i: 'help', a: function () { openDlg('dlg-help'); } }
    ]
  };
  var openMenu = null;
  function showMenu(btn) {
    var items = (MENUS[btn.dataset.menu] || []).filter(function (it) { return it === '-' || !it.g || S.mode === 'game'; }), dd = $('#dropdown');
    $$('.menu-btn').forEach(function (b) { b.classList.toggle('on', b === btn); });
    dd.innerHTML = items.map(function (it, i) {
      if (it === '-') return '<div class="mi-sep"></div>';
      var dis = it.dis && it.dis();
      return '<button class="mi" role="menuitem" data-i="' + i + '"' + (dis ? ' disabled' : '') + '>' + (it.chk ? '<span class="mi-chk">' + (it.chk() ? ic('check') : '') + '</span>' : ic(it.i || 'chev-right')) + '<span>' + esc(it.t) + '</span>' + (it.k ? '<kbd>' + esc(it.k) + '</kbd>' : '') + '</button>';
    }).join('');
    var r = btn.getBoundingClientRect(); dd.style.left = Math.max(6, r.left) + 'px'; dd.style.top = (r.bottom + 4) + 'px'; dd.hidden = false;
    openMenu = btn; dd._items = items;
  }
  function hideMenu() { $('#dropdown').hidden = true; openMenu = null; $$('.menu-btn').forEach(function (b) { b.classList.remove('on'); }); }
  $$('.menu-btn').forEach(function (b) {
    b.addEventListener('click', function (e) { e.stopPropagation(); if (openMenu === b) hideMenu(); else showMenu(b); });
    b.addEventListener('mouseenter', function () { if (openMenu && openMenu !== b) showMenu(b); });
  });
  $('#dropdown').addEventListener('click', function (e) {
    var b = e.target.closest('.mi'); if (!b || b.disabled) return;
    var it = this._items[+b.dataset.i], m = openMenu && openMenu.dataset.menu; hideMenu(); if (accOuvert() && (m === 'create' || m === 'view') && !/Thème/.test(it.t)) showHome(false); it.a();
  });
  document.addEventListener('click', function (e) { if (openMenu && !e.target.closest('.dropdown')) hideMenu(); });

  // ---------- Clavier ----------
  document.addEventListener('keydown', function (e) {
    var tag = document.activeElement && document.activeElement.tagName, typing = /input|select|textarea/i.test(tag) || (document.activeElement && document.activeElement.isContentEditable);
    var mod = e.ctrlKey || e.metaKey;
    if (VIEWER && !(mod && e.key.toLowerCase() === 'p')) return;
    if (document.body.classList.contains('doc-open') || document.querySelector('dialog[open]')) return;
    if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); openPdf(); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); exportHtml(); return; }
    if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); $('#file-gpx').click(); return; }
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) redoAction(); else undoAction(); return; }
    if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redoAction(); return; }
    if (typing || mod || e.altKey) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && window.SM && SM.game && S.mode === 'game' && SM.game.hasSel()) { e.preventDefault(); SM.game.deleteSel(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && SEL) { e.preventDefault(); deleteSelected(); return; }
    var k = e.key.toLowerCase();
    if (k === 'escape') { hideMenu(); hideCtx(); closePops(); if (plein() && RT.tool === 'pan') { setPlein(false); return; } if (window.SM && SM.game && S.mode === 'game' && SM.game.escape()) return; if (SEL) select(null); else if (RT.tool !== 'pan') setTool('pan'); map.closePopup(); }

  });
  window.addEventListener('beforeunload', function () { if (VIEWER) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignoré */ } });

  // ---------- Démarrage ----------
  applyWpsCollapse(); curOff = wantOff(); buildTiles(); applyVis(); syncRouteUi(); $('#proj-name').value = S.name || ''; applyDock();
  renderRouteMarkers(); renderAz(); renderMeas(); renderTracks(); renderStored(); showCoords(); updateScaleUI();
  if (S.voir) S.panelOpen = false; montrerPane(); if (S.voir) renderHome();
  $$('[data-set]').forEach(function (d) { d.hidden = d.dataset.set !== S.mode; }); updateRailMode();
  $('#app').classList.toggle('nopanel', !S.panelOpen);
  updateRailMode(); applyDock();
  setTool(S.voir ? 'pan' : S.rail);
  if (S.route.wps.length > 1) computeRoute(); else refreshProfile();
  fillPlaces(S.route);
  H.ready = true; H.lastKey = hKey(); H.lastSnap = hSnap(); hButtons();
  (function bootMode() {
    var hash = location.hash || '';
    if (VIEWER) {
      document.body.classList.add('viewer'); showHome(false);
      if (!window.SM_LIVE_ROOM) { try { loadProject(JSON.parse($('#scoutmap-data').textContent)); } catch (e) { toast('Données du raid illisibles.'); } }
      S.panelOpen = false; $('#app').classList.add('nopanel'); setTool('pan');
      if (window.SM_LIVE_ROOM) { document.body.classList.add('live-guest'); showSub('share'); S.panelOpen = window.innerWidth > 860; applyPanel(); }   // invité : le volet latéral « Partage » (seul onglet) à la place de la page en lecture seule
      // la page seule s'ouvre cadrée sur le jeu (la mise en page est terminée après un court délai)
      if (!window.SM_LIVE_ROOM) setTimeout(function () { map.invalidateSize(); var b0 = layerBounds(S.rail === 'route' ? 'route' : S.rail); if (b0 && b0.isValid && b0.isValid()) fit(b0, { padding: [50, 50], maxZoom: 18 }); }, 500);
      $$('#base-grid button').forEach(function (b) { if (['otm', 'ortho', 'scan25'].indexOf(b.dataset.base) < 0) b.hidden = true; });
      $$('#pop-tabs [data-tab=sharp]').forEach(function (b) { b.hidden = true; });
      $('#btn-edit').hidden = !!window.SM_LIVE_ROOM;
      $('#btn-edit').addEventListener('click', function () { window.open(APP_URL + '#projet=' + b64e(JSON.stringify(projData(false))), '_blank'); });
      return;
    }
    if (/^#projet=/.test(hash)) {
      projDecode(hash.slice(8)).then(function (o) { loadProject(o); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ } }).catch(function (er) { if (window.console) console.warn('Lien illisible :', er); showHome(true); toast('Lien illisible : le travail n’a pas pu être ouvert.'); });
      return;
    }
    // Lien de partage en direct (?direct=<salle>#k=<clé>) : on laisse js/live.js rejoindre et ouvrir le volet
    // « Partage », sans afficher l'accueil (sinon l'invité y resterait, le volet s'ouvrant par-dessus sans le fermer).
    var directRoom; try { directRoom = new URLSearchParams(location.search).get('direct'); } catch (e) { directRoom = null; }
    if (directRoom && /[#&]k=/.test(hash)) S.voir = false;
    updateRailMode(); updateHint(); accDemarrage();
  })();

  /* ==== src/app/15-outils-carte.js : outils de ChatGDB sur la carte (relief, météo, cadastre, zones, propositions d'itinéraires) ==== */
  /* Chaque commande fait en un seul appel ce qui demanderait dix clics, et rend des valeurs mesurées. « o » : fonctions du pilotage (16-pilotage-chatgdb.js). */
  function outilsCarte(o) {
    var num = o.num, where = o.where, OPTIONS = [];
    var LIEU = 'lieu (ou coords, ou lat+lon ; sinon le départ de l’itinéraire ou le centre de la carte)';
    function r5(x) { return +(+x).toFixed(5); }
    function ha(m2) { return +(m2 / 1e4).toFixed(2); }
    function ici(p) {
      if (p.lat != null || p.coords || p.query) return where(p);
      var w = S.mode === 'route' && S.route.wps[0], c = map.getCenter(); return Promise.resolve(w ? { lat: w.lat, lon: w.lon, name: w.name || '' } : { lat: c.lat, lon: c.lng, name: '' });
    }
    function listePoints(v, mini) {
      var a = (Array.isArray(v) ? v : []).slice(0, 60); if (a.length < mini) throw new Error('points : au moins ' + mini + ' ([[lat, lon], …] ou noms de lieux)');
      return Promise.all(a.map(function (q) { return typeof q === 'string' ? where({ query: q }) : Array.isArray(q) ? where({ lat: q[0], lon: q[1] }) : where(q || {}); }));
    }
    function jourDe(p) { var d = p.date ? new Date(String(p.date) + 'T12:00:00') : new Date(); if (isNaN(d)) throw new Error('date : AAAA-MM-JJ'); return d; }
    function heureDe(v, def) { if (v == null || v === '') return def; var m = /^(\d{1,2})[:h ]?(\d{2})?$/.exec(String(v).trim()); if (!m || +m[1] > 23 || +(m[2] || 0) > 59) throw new Error('heure : comme 09:00'); return +m[1] + (+(m[2] || 0)) / 60; }

    // ---------- météo ----------
    function meteo(la, lo, d, de, a) {
      if (!window.SMMeteo) return Promise.reject(new Error('météo indisponible'));
      var t0 = new Date(d); t0.setHours(0, 0, 0, 0);
      return SMMeteo.demander(la, lo, +d).then(function (r) {
        if (!r) return { disponible: false, note: 'Pas de prévision au-delà de 15 jours : regarder de nouveau à l’approche de la date.' };
        return new Promise(function (ok) { if (r.autre || r.passe) ok(r); else { r.pret = function () { ok(r); }; setTimeout(function () { ok(r); }, 2500); } });   // second service : sert à dire si la prévision est sûre
      }).then(function (r) {
        if (!r.heures) return r;
        var h = [], pluie = 0, raf = 0, tmin = 99, tmax = -99, orage = false, brouillard = false, note = 2;
        for (var i = Math.floor(de); i <= Math.ceil(a); i++) {
          var t = +t0 + i * 3600000, x = SMMeteo.a(r.heures, t); if (!x) continue;
          var f = SMMeteo.fiabilite(t, Date.now(), x, r.autre && SMMeteo.a(r.autre.heures, t)); if (f) note = Math.min(note, f.note);
          pluie += x.pluie; raf = Math.max(raf, x.raf == null ? x.vent * 1.5 : x.raf); tmin = Math.min(tmin, x.temp); tmax = Math.max(tmax, x.temp); orage = orage || x.orage; brouillard = brouillard || x.vis < 1000;
          h.push({ heure: i % 24 + ' h', ciel: SMMeteo.mots(x, false), temp: Math.round(x.temp), pluie_mm: +x.pluie.toFixed(1), vent_kmh: Math.round(x.vent) });
        }
        if (!h.length) return { disponible: false, note: 'Pas de prévision pour ce jour.' };
        var al = [];
        if (orage) al.push('Orages annoncés : pas de crête, de point haut ni d’arbre isolé ; prévoir un repli.');
        if (raf >= 60) al.push('Rafales à ' + Math.round(raf) + ' km/h : pas de camp ni de jeu en forêt.');
        if (pluie >= 8) al.push('Pluie abondante (' + Math.round(pluie) + ' mm) : sentiers glissants, ruisseaux gonflés, vêtements de rechange.');
        if (tmax >= 30) al.push('Forte chaleur (' + Math.round(tmax) + ' °C) : partir tôt, au moins 2 litres d’eau par personne, ombre à midi.');
        if (tmin <= 0) al.push('Gel (' + Math.round(tmin) + ' °C) : verglas possible, vêtements chauds.');
        if (brouillard) al.push('Brouillard : orientation difficile, garder le groupe serré.');
        return { disponible: true, source: r.source, fiabilite: r.passe ? 'mesures passées' : ['simple tendance', 'moyenne', 'bonne'][note], temp_min: Math.round(tmin), temp_max: Math.round(tmax), pluie_totale_mm: +pluie.toFixed(1), rafales_max_kmh: Math.round(raf),
          heures: h.filter(function (x, i) { return h.length <= 8 || i % 2 === 0; }), alertes: al };
      });
    }

    // ---------- cadastre (Parcellaire Express de l'IGN) ----------
    function wfsParcelles(filtre) {
      return fetchD(GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle&SRSNAME=CRS:84&OUTPUTFORMAT=application/json&COUNT=400&' + filtre)
        .then(function (r) { if (!r.ok) throw new Error('le cadastre de l’IGN ne répond pas (' + r.status + ') : réessayez dans un moment'); return r.json(); })
        .then(function (j) {
          return (j.features || []).filter(function (f) { return f.geometry; }).map(function (f) {
            var q = f.properties, polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
            var rings = polys.map(function (y) { return y[0].map(function (c) { return [c[1], c[0]]; }); }), g = rings.slice().sort(function (a, b) { return G.areaM2(b) - G.areaM2(a); })[0], la = 0, lo = 0;
            g.forEach(function (c) { la += c[0]; lo += c[1]; });
            return { id: q.idu, section: String(q.section || '').replace(/^0/, ''), numero: String(+q.numero || q.numero), commune: q.nom_com, m2: q.contenance || G.areaM2(g), centre: [la / g.length, lo / g.length], rings: rings };
          });
        });
    }
    function autour(la, lo, m) { var a = Math.max(2, m) / 110540, b = Math.max(2, m) / (111320 * Math.cos(la * Math.PI / 180)); return 'BBOX=' + [lo - b, la - a, lo + b, la + a].map(function (x) { return x.toFixed(6); }).join(',') + ',CRS:84'; }
    function parcelles(p, g) {
      var R = Math.max(0, Math.min(1500, +p.rayon_m || 0));
      return wfsParcelles(autour(g.lat, g.lon, R)).then(function (l) {
        return l.filter(function (x) {
          if (x.rings.some(function (r) { return G.dedans([g.lat, g.lon], r); })) return true;
          return R > 0 && G.haversine([g.lat, g.lon], x.centre) <= R;
        });
      });
    }
    function fiche(x) { return { id: x.id, section: x.section, numero: x.numero, commune: x.commune, surface_ha: ha(x.m2), lat: r5(x.centre[0]), lon: r5(x.centre[1]) }; }

    // ---------- lieux et obstacles : BD TOPO de l'IGN (rapide et complète en France) ; OpenStreetMap en complément s'il répond vite ----------
    function topo(couche, b, filtre) {
      var box = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (x) { return x.toFixed(5); });
      return fetchD(GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:' + couche + '&SRSNAME=CRS:84&OUTPUTFORMAT=application/json&COUNT=1000&' +
        (filtre ? 'CQL_FILTER=' + encodeURIComponent('BBOX(' + 'geometrie' + ',' + box.join(',') + ",'CRS:84') AND " + filtre) : 'BBOX=' + box.join(',') + ',CRS:84'))
        .then(function (q) { if (!q.ok) throw new Error('BD TOPO ' + q.status); return q.json(); }).then(function (j) { j.features = j.features || []; return j; });
    }
    function lignesDe(g) { var c = g.coordinates, t = g.type, l = t === 'Point' ? [[c]] : t === 'MultiPoint' || t === 'LineString' ? [c] : t === 'Polygon' || t === 'MultiLineString' ? c : t === 'MultiPolygon' ? [].concat.apply([], c) : []; return l.map(function (a) { return a.map(function (q) { return [q[1], q[0]]; }); }); }
    var SORTES = [[/^(point de vue|panorama|table d.orientation)/i, 'point de vue', 'point_de_vue'], [/^(sommet|pic|col|crête|cirque|rochers?|escarpement|gorge)$/i, '', 'point_de_vue'], [/^(grotte|gouffre)/i, '', 'patrimoine'],
      [/^(monument|vestige|mus[ée]e|[ée]comus|ch[âa]teau|chapelle|tour, donjon|moulin|abbaye|fort|croix|calvaire|dolmen|menhir|ruines)/i, '', 'patrimoine'], [/^([ée]glise|culte chr)/i, 'église ou chapelle', 'patrimoine'], [/^(source|fontaine|lavoir|cascade|point d.eau)/i, '', 'eau'], [/^camping/i, '', 'camping'], [/^(refuge|abri|g[îi]te|aire de détente)/i, '', 'refuge']];
    function lieuxDe(b) {
      var c = [['zone_d_activite_ou_d_interet'], ['detail_orographique'], ['detail_hydrographique'], ['construction_ponctuelle'], ['batiment', "nature IN ('Château','Eglise','Chapelle','Tour, donjon','Moulin à vent')"]], pannes = 0;
      return Promise.all(c.map(function (x) { return topo(x[0], b, x[1]).then(function (j) { return j.features; }, function () { pannes++; return []; }); })).then(function (r) {
        if (pannes === c.length) return null; var out = [];
        [].concat.apply([], r).forEach(function (f) {
          var q = f.properties || {}, nat = String(q.nature || ''), k = SORTES.filter(function (x) { return x[0].test(nat); })[0]; if (!k || !f.geometry || /ruine|détruit/i.test(q.etat_de_l_objet || '') && !/Ch[âa]teau|Chapelle/.test(nat)) return;
          var a = lignesDe(f.geometry)[0]; if (!a) return; var la = 0, lo = 0; a.forEach(function (z) { la += z[0]; lo += z[1]; });
          out.push({ nom: q.toponyme || q.nature_detaillee || '', genre: k[1] || nat.toLowerCase(), type: k[2], lat: r5(la / a.length), lon: r5(lo / a.length) });
        });
        // même lieu décrit deux fois (le bâtiment et la zone) : on garde celui qui a un nom
        return out.sort(function (x, y) { return (y.nom ? 1 : 0) - (x.nom ? 1 : 0); }).filter(function (x, i) { return !out.slice(0, i).some(function (y) { return y.type === x.type && G.haversine([x.lat, x.lon], [y.lat, y.lon]) < 60; }); });
      });
    }
    function presse(pr, ms) { return Promise.race([pr, new Promise(function (ok) { setTimeout(function () { ok(null); }, ms); })]).catch(function () { return null; }); }
    // Obstacles et dangers dans un contour
    function dangersDe(ring) {
      var b = L.latLngBounds(ring), d = {}, pannes = 0, bat = null;
      function sur(f) { return lignesDe(f.geometry).some(function (l) { return l.some(function (q) { return G.dedans(q, ring); }) || G.resample(l, Math.min(60, l.length * 3)).some(function (q) { return G.dedans([q.lat, q.lon], ring); }); }); }
      function noter(genre, f, nom) { var x = d[genre] = d[genre] || { danger: genre, noms: [], lat: 0, lon: 0 }, l = lignesDe(f.geometry)[0]; if (!x.lat) { var m = l.filter(function (q) { return G.dedans(q, ring); })[0] || l[0]; x.lat = r5(m[0]); x.lon = r5(m[1]); } if (nom && x.noms.indexOf(nom) < 0 && x.noms.length < 6) x.noms.push(nom); }
      var L1 = [['troncon_de_route', "importance IN ('1','2','3','4')", function (q) { return (+q.importance <= 2 ? 'grande route' : +q.importance === 3 ? 'route départementale fréquentée' : 'route locale'); }, function (q) { return q.cpx_numero || q.nom_voie_ban_gauche; }],
        ['troncon_de_voie_ferree', null, function () { return 'voie ferrée'; }], ['surface_hydrographique', null, function (q) { return /écoulement/i.test(q.nature) || /Ecoulement/.test(q.nature) ? 'cours d’eau large' : 'plan d’eau (' + String(q.nature).toLowerCase() + ')'; }, function (q) { return q.cpx_toponyme_de_plan_d_eau || q.cpx_toponyme || q.toponyme; }],
        ['ligne_electrique', null, function () { return 'ligne électrique'; }], ['ligne_orographique', null, function (q) { return String(q.nature).toLowerCase(); }], ['detail_orographique', "nature IN ('Grotte','Gouffre','Escarpement','Rochers')", function (q) { return String(q.nature).toLowerCase(); }, function (q) { return q.toponyme; }],
        ['zone_d_activite_ou_d_interet', "nature IN ('Carrière','Mine','Champ de tir','Enceinte militaire','Zone industrielle','Déchèterie')", function (q) { return String(q.nature).toLowerCase(); }, function (q) { return q.toponyme; }]];
      // à côté de la zone : le danger le plus proche de chaque genre, à moins de 150 m (la clôture d'un jeu se franchit vite)
      var large = L.latLngBounds([b.getSouth() - 0.0014, b.getWest() - 0.0021], [b.getNorth() + 0.0014, b.getEast() + 0.0021]), tour = G.resample(ring.concat([ring[0]]), 160).map(function (q) { return [q.lat, q.lon]; }), pres = {};
      function autour(genre, f, nom) { var m = ecart(f.geometry, tour); if (m <= 150 && (!pres[genre] || m < pres[genre].distance_m)) pres[genre] = { danger: genre, nom: nom || undefined, distance_m: Math.round(m) }; }
      return Promise.all(L1.map(function (x) { return topo(x[0], large, x[1]).then(function (j) { j.features.forEach(function (f) { if (!f.geometry) return; var q = f.properties || {}, n = x[3] && x[3](q); if (sur(f)) noter(x[2](q), f, n); else autour(x[2](q), f, n); }); }, function () { pannes++; }); })
        .concat(topo('batiment', large).then(function (j) { bat = 0; j.features.forEach(function (f) { if (!f.geometry) return; if (G.dedans(lignesDe(f.geometry)[0][0], ring)) bat++; else autour('bâtiment', f, ''); }); }, function () { pannes++; }))).then(function () {
        return { liste: Object.keys(d).map(function (k) { return d[k]; }), pres: Object.keys(pres).filter(function (k) { return !d[k]; }).map(function (k) { return pres[k]; }).sort(function (x, y) { return x.distance_m - y.distance_m; }), batiments: bat, pannes: pannes };
      });
    }
    // Plus petite distance (m) entre un objet et une suite de points serrés
    function ecart(geom, pts) {
      var best = Infinity; lignesDe(geom).forEach(function (l) {
        for (var i = 1; i < l.length; i++) { var k = Math.cos(l[i][0] * Math.PI / 180) * 111320, ax = l[i - 1][1] * k, ay = l[i - 1][0] * 110540, dx = l[i][1] * k - ax, dy = l[i][0] * 110540 - ay, n = dx * dx + dy * dy || 1;
          for (var j = 0; j < pts.length; j++) { var px = pts[j][1] * k - ax, py = pts[j][0] * 110540 - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / n)), e = Math.hypot(px - t * dx, py - t * dy); if (e < best) best = e; } }
      }); return best;
    }
    // Distance de chaque parcelle à la route ouverte aux voitures et à l'eau les plus proches
    function situer(l) {
      if (!l.length) return Promise.resolve(l);
      var b = L.latLngBounds([].concat.apply([], l.map(function (x) { return [].concat.apply([], x.rings); }))), large = L.latLngBounds([b.getSouth() - 0.0027, b.getWest() - 0.004], [b.getNorth() + 0.0027, b.getEast() + 0.004]);
      return Promise.all([topo('troncon_de_route', large, "importance IN ('1','2','3','4')").catch(function () { return null; }), topo('surface_hydrographique', large).catch(function () { return null; })]).then(function (r) {
        l.forEach(function (x) { var t = G.resample(x.rings[0], 50).map(function (q) { return [q.lat, q.lon]; });
          ['route_m', 'eau_m'].forEach(function (c, i) { if (!r[i]) return; var m = Infinity; r[i].features.forEach(function (f) { if (f.geometry) m = Math.min(m, lignesDe(f.geometry)[0].some(function (q) { return G.dedans(q, x.rings[0]); }) ? 0 : ecart(f.geometry, t)); }); x[c] = m > 250 ? 'plus de 250' : Math.round(m); }); });
        return l; });
    }

    // ---------- zones ----------
    function poserZone(ring, p, nom) {
      if (!SM.game || !SM.game.addProg) throw new Error('grand jeu indisponible');
      var l = ring.slice(); if (l.length > 1 && G.haversine(l[0], l[l.length - 1]) < 0.5) l.pop();
      for (var tol = 1.5; l.length > 180; tol *= 1.6) l = G.simplifie(l, tol);
      var z = SM.game.addProg({ type: 'zone', points: l, nom: p.nom || nom, couleur: p.couleur || '#c9a227' });
      if (p.cadrer !== false) map.fitBounds(L.latLngBounds(l), { padding: [40, 40], maxZoom: 17, animate: false });
      return { id: z.id, nom: p.nom || nom, surface_ha: ha(G.areaM2(l)), perimetre_km: +(G.pathLength(l.concat([l[0]])) / 1000).toFixed(2), sommets: l.length };
    }
    function forme(id) {
      var a = (S.game && S.game.shapes || []).filter(function (x) { return x.kind === 'polygon' || x.kind === 'rect' || x.kind === 'circle'; });
      if (/^(last|derni[eè]re?|undefined|null)$/i.test(String(id))) id = null;
      var s = id ? a.filter(function (x) { return String(x.id) === String(id); })[0] : a[a.length - 1]; if (!s) throw new Error(id ? 'zone introuvable : ' + id : 'aucune zone tracée : game.zone_chemins, game.zone_cadastre ou game.add d’abord');
      if (s.kind === 'polygon') return { nom: s.name || '', ring: s.pts };
      if (s.kind === 'rect') return { nom: s.name || '', ring: [s.pts[0], [s.pts[0][0], s.pts[1][1]], s.pts[1], [s.pts[1][0], s.pts[0][1]]] };
      var r = []; for (var k = 0; k < 36; k++) { var q = G.destination(s.pts[0], k * 10, s.r); r.push(Array.isArray(q) ? q : [q.lat, q.lon]); } return { nom: s.name || '', ring: r };
    }
    function examiner(z) {
      var b = L.latLngBounds(z.ring), pts = [], n = 9;
      for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) { var q = [b.getSouth() + (b.getNorth() - b.getSouth()) * i / n, b.getWest() + (b.getEast() - b.getWest()) * j / n]; if (G.dedans(q, z.ring)) pts.push({ lat: q[0], lon: q[1] }); }
      z.ring.forEach(function (q, i) { if (i % Math.ceil(z.ring.length / 20) === 0) pts.push({ lat: q[0], lon: q[1] }); });
      return Promise.all([fetchElev(pts).catch(function () { return null; }), dangersDe(z.ring)]).then(function (r) {
        var z0 = (r[0] || []).filter(function (v) { return v != null && v > -500; });
        var per = G.pathLength(z.ring.concat([z.ring[0]]));
        return { nom: z.nom, surface_ha: ha(G.areaM2(z.ring)), perimetre_km: +(per / 1000).toFixed(2), tour_a_pied_min: Math.round(per / 70), largeur_max_m: Math.round(G.haversine([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()])),
          altitude_min_m: z0.length ? Math.round(Math.min.apply(null, z0)) : null, altitude_max_m: z0.length ? Math.round(Math.max.apply(null, z0)) : null,
          dangers: r[1].liste, a_moins_de_150_m: r[1].pres, batiments: r[1].batiments, controle: r[1].pannes ? 'INCOMPLET : ' + r[1].pannes + ' contrôle(s) sur 8 sans réponse, recommencez' : 'complet (BD TOPO de l’IGN)',
          a_verifier: 'Accord des propriétaires et de la mairie, jours de chasse, limites visibles sur le terrain. La carte ne montre pas tout : reconnaissance à pied obligatoire.' };
      });
    }

    // ---------- propositions d'itinéraires ----------
    function calculer(pts) {   // un seul appel au service pour tout le parcours
      var f = function (q) { return q[1].toFixed(6) + ',' + q[0].toFixed(6); };
      var url = GP + '/navigation/itineraire?resource=bdtopo-valhalla&profile=pedestrian&optimization=shortest&start=' + f(pts[0]) + '&end=' + f(pts[pts.length - 1]) + (pts.length > 2 ? '&intermediates=' + encodeURIComponent(pts.slice(1, -1).map(f).join('|')) : '') +
        '&constraints=' + encodeURIComponent(CST_TUN) + '&geometryFormat=geojson&getSteps=false&getBbox=false&crs=EPSG:4326&timeUnit=second&distanceUnit=meter';
      return new Promise(function (ok) {
        runLeg(function () {
          return fetchD(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { ok(j && j.geometry ? { pts: pts, dist: j.distance, line: j.geometry.coordinates.map(function (q) { return [q[1], q[0]]; }) } : null); }).catch(function () { ok(null); });
        });
      });
    }
    function sansEpines(line) {   // enlève les petits allers-retours vers un point posé à côté du chemin
      var p = []; line.forEach(function (q) { while (p.length > 1 && G.haversine(p[p.length - 2], q) < 1) p.pop(); if (!p.length || G.haversine(p[p.length - 1], q) > 0.3) p.push(q); });
      while (p.length > 4 && G.haversine(p[0], p[p.length - 1]) < 1 && G.haversine(p[1], p[p.length - 2]) < 1) { p.shift(); p.pop(); }
      return p;
    }
    function redite(line) {   // part du parcours faite deux fois (aller-retour sur le même chemin)
      var a = G.resample(line, 160), n = a.length, k = 0;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (Math.abs(a[i].d - a[j].d) > 250 && Math.min(i, n - 1 - j) + Math.min(j, n - 1 - i) > 4 && G.haversine([a[i].lat, a[i].lon], [a[j].lat, a[j].lon]) < 18) { k++; break; }
      return k / n;
    }
    function dest(a, cap, d) { var q = G.destination(a, (cap + 360) % 360, d); return Array.isArray(q) ? q : [q.lat, q.lon]; }
    function proposer(p) {
      var L0 = p.distance_km == null ? null : Math.max(1, Math.min(45, num(p.distance_km, 'distance_km'))) * 1000, dmax = p.denivele_max_m == null ? Infinity : num(p.denivele_max_m, 'denivele_max_m');
      var par = Array.isArray(p.passer_par) ? p.passer_par.slice(0, 6) : [];
      return Promise.all([ici({ query: p.depart, lat: p.lat, lon: p.lon, coords: p.coords }), p.arrivee ? where({ query: p.arrivee }) : null, par.length ? listePoints(par, 1) : []]).then(function (r) {
        var A = [r[0].lat, r[0].lon], B = r[1] ? [r[1].lat, r[1].lon] : A, V = r[2].map(function (q) { return [q.lat, q.lon]; }), boucle = !r[1], essais;
        if (V.length) essais = [[A].concat(V, [B])];
        else if (boucle) {
          if (!L0) throw new Error('distance_km : la longueur voulue pour la boucle');
          essais = [0, 60, 120, 180, 240, 300].map(function (c) { return cercle(A, c + 20, L0 / 1.3); });
        } else {
          var D = G.haversine(A, B), cap = G.bearing(A, B), m = dest(A, cap, D / 2), h = L0 && L0 > D * 1.25 ? Math.sqrt(Math.pow(L0 / 1.25, 2) - D * D) / 2 : D * 0.22;
          essais = [[A, B], [A, dest(m, cap + 90, h), B], [A, dest(m, cap - 90, h), B]];
        }
        return Promise.all(essais.map(calculer)).then(function (res) {
          var ok = res.map(function (x, i) { if (x) x.cap = i * 60 + 20; return x; }).filter(Boolean); if (!ok.length) throw new Error('aucun chemin trouvé autour de ce départ : essayez un lieu plus proche des sentiers');
          if (!boucle || V.length) return ok;
          // seconde passe : les boucles trop longues ou trop courtes sont redessinées à la bonne taille
          return Promise.all(ok.map(function (x) { return Math.abs(x.dist - L0) / L0 < 0.07 ? x : calculer(cercle(A, x.cap, L0 / 1.3 * Math.max(0.45, Math.min(1.9, L0 / x.dist)))).then(function (y) { return y && Math.abs(y.dist - L0) < Math.abs(x.dist - L0) ? y : x; }); }));
        });
      }).then(function (l) {
        return Promise.all(l.map(function (x) { return profileFor(x.line).then(function (pr) { x.pr = pr; return x; }, function () { return x; }); }));
      }).then(function (l) {
        l.forEach(function (x) { x.redite = redite(x.line); x.note = (L0 ? Math.abs(x.dist - L0) / L0 * 3 : 0) + x.redite * 2 + (x.pr && x.pr.asc > dmax ? 2 + (x.pr.asc - dmax) / 200 : 0); });
        OPTIONS = l.sort(function (a, b) { return a.note - b.note; }).slice(0, 3); OPTIONS.boucle = !p.arrivee;
        var bb = L.latLngBounds([]); OPTIONS.forEach(function (x) { bb.extend(L.latLngBounds(x.line)); });
        return Promise.all([lieuxDe(bb.pad(0.02)), presse(o.grAsk('[out:json][timeout:8];nwr["tourism"="viewpoint"](' + [bb.getSouth(), bb.getWest(), bb.getNorth(), bb.getEast()].map(r5).join(',') + ');out center 60;'), 5000)]);
      }).then(function (r) {
        var j = r[0], tous = (j || []).concat(((r[1] && r[1].elements) || []).map(function (e) { var c = e.center || e; return { nom: (e.tags || {}).name || '', genre: 'point de vue', lat: c.lat, lon: c.lon }; }));
        var out = OPTIONS.map(function (x, i) {
          var pr = x.pr, vu = {}, a = G.resample(x.line, 200), poi = tous.map(function (e) {
            var bd = 1e9, km = 0; a.forEach(function (q) { var d = G.haversine([q.lat, q.lon], [e.lat, e.lon]); if (d < bd) { bd = d; km = q.d; } });
            var k = (e.nom || e.genre) + Math.round(km / 500); if (bd > 260 || vu[k]) return null; vu[k] = 1;
            return { km: +(km / 1000).toFixed(1), nom: e.nom, genre: e.genre, ecart_m: Math.round(bd), lat: r5(e.lat), lon: r5(e.lon) };
          }).filter(Boolean).sort(function (u, v) { return u.km - v.km; }).slice(0, 18);
          return { choix: i + 1, distance_km: +(x.dist / 1000).toFixed(1), denivele_positif_m: pr ? Math.round(pr.asc) : null, denivele_negatif_m: pr ? Math.round(pr.desc) : null, altitude_max_m: pr ? Math.round(pr.max) : null, duree_marche: G.fmtDur(walkSecs(pr, x.dist)),
            chemin_fait_deux_fois_pct: Math.round(x.redite * 100), respecte_denivele: !pr || pr.asc <= dmax, lieux: poi };
        });
        var fin = { options: out, lieux_verifies: !!j, suite: 'route.choose {choix} pose une option. Compare distance, dénivelé et lieux avant de conclure.' };
        return p.poser === false || p.poser === 'false' ? fin : poser(1).then(function (q) { fin.pose = q; return fin; });
      });
    }
    function cercle(A, cap, tour) { var r = tour / (2 * Math.PI), c = dest(A, cap, r); return [A, dest(c, cap + 180 + 90, r), dest(c, cap, r), dest(c, cap + 180 - 90, r), A]; }
    function poser(n) {
      var x = OPTIONS[n - 1]; if (!x) throw new Error('choix : un numéro donné par route.propose');
      o.needRoute(); ensureVisible('route'); select(null);
      var w = x.pts.map(function (q) { return { lat: q[0], lon: q[1] }; }); if (OPTIONS.boucle) w.pop();
      S.route.loop = OPTIONS.boucle; S.route.wps = w; syncRouteUi(); renderRouteMarkers(); computeRoute(); persist(); fillPlaces(S.route);
      map.fitBounds(L.latLngBounds(x.line), { padding: [40, 40], animate: false });
      return o.settle().then(function (i) { return { choix: n, distance_km: i.calcul ? +(i.calcul.distance_m / 1000).toFixed(2) : null, points: i.points.length, etat: i.etat }; });
    }
    // Passages les plus raides, mesurés sur 100 m
    function raides(pr) {
      var a = pr && pr.pts || [], l = [];
      for (var i = 0, j = 0; i < a.length; i++) { while (j < a.length - 1 && a[j].d - a[i].d < 100) j++; var d = a[j].d - a[i].d; if (d < 60) break; var s = (a[j].z - a[i].z) / d * 100; if (Math.abs(s) >= 15) { var u = l[l.length - 1], km = +(a[i].d / 1000).toFixed(1); if (u && km - u.jusqua_km <= 0.2 && (u.pente_pct > 0) === (s > 0)) { u.jusqua_km = km; if (Math.abs(s) > Math.abs(u.pente_pct)) u.pente_pct = Math.round(s); } else l.push({ de_km: km, jusqua_km: km, pente_pct: Math.round(s) }); } }
      return l.sort(function (x, y) { return Math.abs(y.pente_pct) - Math.abs(x.pente_pct); }).slice(0, 5);
    }
    return { meteo: meteo, raides: raides, lieuxDe: lieuxDe, presse: presse, cmds: [
      { id: 'route.propose', label: 'Proposer jusqu’à 3 itinéraires mesurés (boucle ou aller) selon la distance et le dénivelé voulus, avec les lieux intéressants sur le parcours ; pose le meilleur', location: 'Itinéraire',
        params: { depart: LIEU, arrivee: 'lieu (absent : boucle)', distance_km: 'longueur voulue (obligatoire pour une boucle)', denivele_max_m: 'montée totale à ne pas dépasser (facultatif)', passer_par: '[lieux ou [lat, lon]] à relier dans cet ordre (facultatif)', poser: 'true (défaut) | false' }, run: proposer },
      { id: 'route.choose', label: 'Poser une autre des options données par route.propose', location: 'Itinéraire', params: { choix: '1 à 3' }, run: function (p) { return poser(Math.round(num(p.choix, 'choix'))); } },
      { id: 'info.weather', label: 'Météo d’un lieu et d’un jour, heure par heure, avec fiabilité et alertes (orage, vent, chaleur, gel)', location: 'Jeu', params: { query: LIEU, date: 'AAAA-MM-JJ (aujourd’hui par défaut)', de: 'heure (défaut 08:00)', a: 'heure (défaut 20:00)' },
        run: function (p) { var d = jourDe(p), de = heureDe(p.de, 8), a = heureDe(p.a, 20); return ici(p).then(function (g) { return meteo(g.lat, g.lon, d, de, a).then(function (m) { m.lieu = g.name || r5(g.lat) + ', ' + r5(g.lon); return m; }); }); } },
      { id: 'info.elevation', label: 'Altitude d’un ou plusieurs points (IGN)', location: 'Jeu', params: { points: '[[lat, lon] ou lieux] (sinon query)', query: LIEU },
        run: function (p) { return (p.points ? listePoints(p.points, 1) : ici(p).then(function (g) { return [g]; })).then(function (l) { return fetchElev(l).then(function (z) { return l.map(function (q, i) { return { nom: q.name || '', lat: r5(q.lat), lon: r5(q.lon), altitude_m: z[i] == null || z[i] < -500 ? null : Math.round(z[i]) }; }); }); }); } },
      { id: 'info.cadastre', label: 'Parcelles du cadastre à un endroit ou autour : commune, section, numéro, surface', location: 'Jeu', params: { query: LIEU, rayon_m: '0 (la parcelle du point, défaut) à 1500', surface_min_ha: 'facultatif', surface_max_ha: 'facultatif' },
        run: function (p) { return ici(p).then(function (g) { return parcelles(p, g).then(function (l) { var m = (+p.surface_min_ha || 0) * 1e4, k = l.filter(function (x) { return x.m2 >= m && (!+p.surface_max_ha || x.m2 <= p.surface_max_ha * 1e4); }).sort(function (a, b) { return b.m2 - a.m2; }); if (!S.ov.cadastre) PILOT.execute('map.layers', { afficher: 'cadastre' });
          return situer(k.slice(0, 25)).then(function () { return { nombre: k.length, surface_totale_ha: ha(k.reduce(function (s, x) { return s + x.m2; }, 0)), parcelles: k.slice(0, 25).map(function (x) { return Object.assign(fiche(x), { route_m: x.route_m, eau_m: x.eau_m }); }), note: 'route_m et eau_m : distance à la route ouverte aux voitures et à l’étendue d’eau ou au cours d’eau large les plus proches (petits ruisseaux non comptés). Le cadastre public ne donne pas le nom du propriétaire : le demander à la mairie avec la commune, la section et le numéro.' }; }); }); }); } },
      { id: 'game.zone_cadastre', label: 'Tracer une zone de grand jeu sur les limites exactes de parcelles du cadastre, réunies en un seul contour', location: 'Jeu', params: { parcelles: '[identifiants donnés par info.cadastre]', nom: 'texte', couleur: '#rrggbb (facultatif)' },
        run: function (p) {
          var ids = [].concat(p.parcelles || []).map(String).filter(function (x) { return /^[0-9A-Z]{14}$/.test(x); }).slice(0, 60); if (!ids.length) throw new Error('parcelles : les « id » donnés par info.cadastre');
          return wfsParcelles('CQL_FILTER=' + encodeURIComponent("idu IN ('" + ids.join("','") + "')")).then(function (l) {
            if (!l.length) throw new Error('parcelles introuvables');
            var rings = []; l.forEach(function (x) { rings = rings.concat(x.rings); });
            var c = G.reunir(rings), z = c.map(function (r, i) { return poserZone(r, Object.assign({}, p, { cadrer: false }), (p.nom || 'Zone de jeu') + (c.length > 1 ? ' ' + (i + 1) : '')); });
            map.fitBounds(L.latLngBounds([].concat.apply([], rings)), { padding: [40, 40], maxZoom: 17, animate: false });
            return { zones: z, parcelles: l.length, surface_cadastrale_ha: ha(l.reduce(function (s, x) { return s + x.m2; }, 0)), note: c.length > 1 ? 'Ces parcelles ne se touchent pas toutes : ' + c.length + ' zones séparées, à contrôler une par une (id).' : 'Parcelles réunies en un seul contour.', suite: 'game.zone_check mesure la zone et cherche les dangers.' };
          });
        } },
      { id: 'game.zone_chemins', label: 'Tracer une zone de grand jeu délimitée par les vrais chemins entre les points donnés (limites visibles sur le terrain)', location: 'Jeu', params: { points: '[[lat, lon] ou lieux], 3 ou plus, dans l’ordre du tour', nom: 'texte', couleur: '#rrggbb (facultatif)' },
        run: function (p) {
          return listePoints(p.points, 3).then(function (l) {
            var q = l.map(function (x) { return [x.lat, x.lon]; }); return calculer(q.concat([q[0]])).then(function (r) { if (!r) throw new Error('pas de chemin entre ces points : rapprochez-les des sentiers, ou tracez la zone avec game.add (type zone)');
              var l2 = sansEpines(r.line), t = l2.length > 4 ? redite(l2) : 1; if (t > 0.5) throw new Error('pas de vrai tour par les chemins entre ces points : écartez-les ou posez-les sur des carrefours (map.base plan ou scan25 pour les voir), sinon game.add type zone'); var z = poserZone(G.simplifie(l2, 1.5), p, 'Zone de jeu'); z.note = t > 0.15 ? 'Le tour passe deux fois au même endroit (' + Math.round(t * 100) + ' %) : déplacez un point vers un carrefour.' : 'Limites posées sur des chemins existants.'; z.suite = 'game.zone_check mesure la zone et cherche les dangers.'; return z; });
          });
        } },
      { id: 'game.zone_check', label: 'Contrôler une zone de jeu : surface, périmètre, relief, dangers (routes, voies ferrées, eau, falaises, carrières), bâtiments', location: 'Jeu', params: { id: 'identifiant de la zone (sinon la dernière tracée)', points: '[[lat, lon], …] (facultatif, à la place de id)' },
        run: function (p) { return Array.isArray(p.points) && p.points.length > 2 ? listePoints(p.points, 3).then(function (l) { return examiner({ nom: '', ring: l.map(function (q) { return [q.lat, q.lon]; }) }); }) : examiner(forme(p.id)); } }
    ] };
  }
  /* ==== src/app/16-pilotage-chatgdb.js : pilotage par ChatGDB (même canal que les applications Craft) et vue partielle ?vue=carte ==== */
  /* window.scoutmap : le canal de commandes que ChatGDB utilise pour les applications de ScoutHub (actions api_commandes, api_inspecter,
     api_executer, api_lot, api_requete). Mêmes méthodes que la suite Craft : commands(), execute(id, params), docInspect(), request(méthode, params).
     Chaque commande agit comme la personne le ferait (le travail est enregistré dans le navigateur, Ctrl+Z annule). */
  var PILOT = (function () {
    var MODES = { chemin: 'route', route: 'route', droite: 'direct', direct: 'direct', azimut: 'az', az: 'az' };
    function num(v, nom) { var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.')); if (!isFinite(n)) throw new Error('« ' + nom + ' » doit être un nombre'); return n; }
    function lieu(la, lo, nom) { var q = G.pointOk(num(la, 'lat'), num(lo, 'lon')); if (!q) throw new Error('coordonnées hors du monde : lat entre -90 et 90, lon entre -180 et 180'); return { lat: q[0], lon: q[1], name: nom || '' }; }
    function zoomOk(v, def) { return v == null ? def : Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), num(v, 'zoom'))); }
    function couches(v) {
      return [].concat(v == null ? [] : v).join(',').split(/[\s,;]+/).filter(Boolean).map(function (k) { if (OVERS.indexOf(k) < 0) throw new Error('couche inconnue : ' + k + ' (choix : ' + OVERS.join(', ') + ')'); return k; });
    }
    function needRoute() { if (S.mode !== 'route') { showHome(false); setRail('route'); } }
    function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    // position à partir de {lat, lon}, {coords: « texte »} (tous formats, liens Google Maps…) ou {query: « lieu »}
    function where(p) {
      if (p && p.lat != null && p.lon != null) { try { return Promise.resolve(lieu(p.lat, p.lon, p.name)); } catch (e) { return Promise.reject(e); } }
      var txt = String((p && (p.coords || p.query || p.lieu)) || '').trim(); if (!txt) return Promise.reject(new Error('indiquez lat et lon, coords ou query'));
      var c = window.SMCoords && SMCoords.parse(txt); if (c) return Promise.resolve({ lat: c.lat, lon: c.lon, name: p.name || '' });
      return geoSearch(txt.slice(0, 120), 1).then(function (fs) {
        var f = fs[0]; if (!f || !f.geometry) throw new Error(geoSearch.panne ? 'la recherche de lieux ne répond pas : réessayez dans un moment' : 'lieu introuvable : ' + txt);
        var pr = f.properties || {}; return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: p.name || String(pr.toponym || pr.name || pr.label || txt).slice(0, 80) };
      });
    }
    // Overpass avec secours entre serveurs (délai 25 s chacun)
    function grAsk(q) {
      var ends = HK.ends.slice(), last = null;
      function tryOne(i) {
        if (i >= ends.length) return Promise.reject(last || new Error('le service des sentiers (OpenStreetMap) ne répond pas : réessayez dans un moment'));
        var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 25000);
        return fetch(ends[i], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl ? ctl.signal : undefined })
          .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .catch(function (e) { clearTimeout(t); last = e; return tryOne(i + 1); });
      }
      return tryOne(0);
    }
    // Met bout à bout les tronçons d'un sentier (ils arrivent en désordre) en partant de celui qui passe le plus près du centre
    function grChain(ways, c0) {
      var segs = ways.filter(function (w) { return w.length > 1; }).map(function (w) { return w.slice(); }), used = segs.map(function () { return false; });
      if (!segs.length) return [];
      var best = -1, bd = Infinity;
      segs.forEach(function (w, i) { w.forEach(function (pt) { var d = c0.distanceTo(L.latLng(pt[0], pt[1])); if (d < bd) { bd = d; best = i; } }); });
      var chain = segs[best].slice(); used[best] = true;
      function d2(a, b) { return L.latLng(a[0], a[1]).distanceTo(L.latLng(b[0], b[1])); }
      function grow(atEnd) {
        for (;;) {
          var tip = atEnd ? chain[chain.length - 1] : chain[0], pick = -1, rev = false, bdd = 60;
          segs.forEach(function (w, i) { if (used[i]) return; var a = d2(tip, w[0]), b = d2(tip, w[w.length - 1]); if (a < bdd) { bdd = a; pick = i; rev = false; } if (b < bdd) { bdd = b; pick = i; rev = true; } });
          if (pick < 0) return; used[pick] = true;
          var w = rev ? segs[pick].slice().reverse() : segs[pick];
          if (atEnd) chain = chain.concat(w); else chain = w.slice().reverse().concat(chain);
        }
      }
      grow(true); grow(false); return chain;
    }
    function legMode(w) { return w.az ? 'azimut' : w.direct ? 'droite' : 'chemin'; }
    function routeInfo() {
      var d = S.route, w = d.wps;
      return {
        nom: d.name, boucle: loopOf(d), outil: segOf() === 'az' ? 'azimut' : segOf() === 'direct' ? 'droite' : 'chemin',
        points_seuls: (d.spots || []).map(function (q, i) { return { id: q.id, nom: q.name || 'P' + (i + 1), lat: +q.lat.toFixed(6), lon: +q.lon.toFixed(6) }; }),
        points: w.map(function (p, i) {
          var o = { index: i, repere: lblOf(d, i), nom: nameOf(d, i), lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6) };
          if (i > 0) { o.rejoint = legMode(p); if (p.az) { var m = G.magAz([w[i - 1].lat, w[i - 1].lon], [p.lat, p.lon]); o.azimut = m.az; o.contre_azimut = m.back; o.distance_m = Math.round(m.dist); } }
          return o;
        }),
        calcul: RT.route ? { distance_m: Math.round(RT.route.dist), duree_s: Math.round(RT.route.dur || 0) } : null,
        etat: ($('#route-status') && $('#route-status').textContent) || ''
      };
    }
    function libList() { return projList().sort(function (a, b) { return b.updated - a.updated; }).map(function (e) { return { id: e.id, nom: e.name, contenu: e.kinds || [], modifie: new Date(e.updated).toISOString(), en_cours: e.id === S.pid, affiche: libShown(e.id) }; }); }
    function inspect() {
      var c = map.getCenter();
      return {
        application: 'ScoutMap', version: SM.appVersion, travail: S.name || '', type: S.mode || 'accueil', fond: S.base,
        couches: OVERS.filter(function (k) { return S.ov[k]; }), grille: S.grid && S.grid.type,
        vue: { lat: +c.lat.toFixed(5), lon: +c.lng.toFixed(5), zoom: +map.getZoom().toFixed(2), echelle: '1 : ' + sp(curScale()) },
        itineraire: S.mode === 'route' || S.route.wps.length ? routeInfo() : null,
        grand_jeu: S.game && S.game.shapes && S.game.shapes.length ? { nom: S.game.name, elements: S.game.shapes.length } : null,
        bibliotheque: libList().slice(0, 40)
      };
    }
    // attend la fin du calcul de l'itinéraire (30 s au plus)
    function settle() {
      var t0 = Date.now();
      return (function loop() {
        var st = ($('#route-status') && $('#route-status').textContent) || '';
        if (S.route.wps.length < 2 || RT.route || /impossible|introuvable|erreur/i.test(st) || Date.now() - t0 > 30000) return Promise.resolve(routeInfo());
        return wait(300).then(loop);
      })();
    }
    function addPoint(p, mode) {
      needRoute();
      return where(p).then(function (g) {
        var m = MODES[String(mode || p.mode || segOf()).toLowerCase()] || 'route', at = p.at == null ? null : Math.max(0, Math.min(S.route.wps.length, Math.round(num(p.at, 'at'))));
        addWp([g.lat, g.lon], g.name || null, at, m === 'route' ? null : m);
        return { ajoute: S.route.wps.length, point: { lat: g.lat, lon: g.lon, nom: g.name || '' } };
      });
    }
    var OC = outilsCarte({ num: num, where: where, grAsk: grAsk, needRoute: needRoute, settle: settle });
    var CMDS = OC.cmds.concat([
      { id: 'app.inspect', label: 'État complet du travail (comme api_inspecter)', location: 'Application', run: function () { return inspect(); } },
      { id: 'project.new', label: 'Nouveau tracé (itinéraire, azimuts ou grand jeu)', location: 'Fichier', params: { type: 'itineraire | azimuts | grandjeu', nom: 'texte (facultatif)' },
        run: function (p) {
          var t = String(p.type || 'itineraire').toLowerCase();
          if (/jeu|game/.test(t)) newProject('game'); else { newProject('route'); if (/az/.test(t)) { S.route.seg = 'az'; S.route.loop = false; syncRouteUi(); setTool('route'); } }
          if (p.nom) { S.name = String(p.nom).slice(0, 80); $('#proj-name').value = S.name; S.route.name = S.name; syncNames(); }
          persist(); return inspect();
        } },
      { id: 'project.rename', label: 'Renommer le travail en cours', location: 'Fichier', params: { nom: 'texte' }, run: function (p) { var n = String(p.nom || '').trim().slice(0, 80); if (!n) throw new Error('« nom » vide'); S.name = n; $('#proj-name').value = n; if (S.mode === 'route') { S.route.name = n; syncNames(); } persist(); return { nom: n }; } },
      { id: 'library.list', label: 'Tracés enregistrés dans le navigateur (bibliothèque)', location: 'Bibliothèque', run: function () { return libList(); } },
      { id: 'library.open', label: 'Ouvrir un tracé de la bibliothèque', location: 'Bibliothèque', params: { id: 'identifiant (library.list)' }, run: function (p) { var id = +p.id; if (!projList().some(function (x) { return x.id === id; })) throw new Error('tracé introuvable : ' + p.id); openProj(id); return inspect(); } },
      { id: 'library.show', label: 'Afficher (ou masquer) un tracé de la bibliothèque sur la carte, avec le tracé en cours', location: 'Bibliothèque', params: { id: 'identifiant', visible: 'true | false' },
        run: function (p) {
          var id = +p.id, e = projList().filter(function (x) { return x.id === id; })[0]; if (!e) throw new Error('tracé introuvable : ' + p.id);
          var on = p.visible !== false && p.visible !== 'false';
          if (!on) { S.layers = S.layers.filter(function (l) { return l.pid !== id; }); applyVis(); renderStored(); renderLayerList(); refreshProfile(); persist(); }
          else if (!libShown(id)) addFromData(e.data, id);
          return { id: id, affiche: libShown(id) };
        } },
      { id: 'view.place', label: 'Centrer la carte sur un lieu, une adresse, des coordonnées ou un lien Google Maps', location: 'Affichage', params: { query: 'texte', zoom: 'nombre (facultatif, 14 par défaut)' },
        run: function (p) { return where(p).then(function (g) { showHome(false); map.setView([g.lat, g.lon], zoomOk(p.zoom, 14), { animate: false }); return { lat: g.lat, lon: g.lon, nom: g.name }; }); } },
      { id: 'view.center', label: 'Centrer la carte sur des coordonnées', location: 'Affichage', params: { lat: 'nombre', lon: 'nombre', zoom: 'nombre (facultatif)' },
        run: function (p) { var q = lieu(p.lat, p.lon), z = zoomOk(p.zoom, map.getZoom()); showHome(false); map.setView([q.lat, q.lon], z, { animate: false }); return inspect().vue; } },
      { id: 'view.scale', label: 'Régler l’échelle de la carte (ex. 25000 pour 1 : 25 000)', location: 'Affichage', params: { echelle: 'nombre' }, run: function (p) { var n = num(p.echelle, 'echelle'); if (n < 100 || n > 1e9) throw new Error('echelle : par exemple 25000 pour 1 : 25 000'); setScale(n); return inspect().vue; } },
      { id: 'view.fit', label: 'Cadrer la carte sur tout ce qui est tracé', location: 'Affichage', run: function () { $('#fit-all').click(); return inspect().vue; } },
      { id: 'map.base', label: 'Changer le fond de carte', location: 'Affichage', params: { fond: Object.keys(LAYERS).filter(function (k) { return LAYERS[k].base && !LAYERS[k].hidden; }).join(' | ') + ' | scan25' },
        run: function (p) { var b = String(p.fond || ''); if (!LAYERS[b] || !LAYERS[b].base) throw new Error('fond inconnu : ' + b); S.base = b; buildTiles(); applyLayers(); persist(); return { fond: b }; } },
      { id: 'map.layers', label: 'Afficher ou masquer des couches (courbes de niveau, ombrage, sentiers…)', location: 'Affichage', params: { afficher: OVERS.join(', '), masquer: 'idem' },
        run: function (p) { var oui = couches(p.afficher), non = couches(p.masquer); oui.forEach(function (k) { S.ov[k] = true; }); non.forEach(function (k) { S.ov[k] = false; }); applyLayers(); persist(); return { couches: OVERS.filter(function (k) { return S.ov[k]; }) }; } },
      { id: 'app.point_style', label: 'Apparence des points posés sur la carte', location: 'Réglages', params: { forme: 'epingle | pastille | point' },
        run: function (p) { var f = String(p.forme || ''); if (['epingle', 'pastille', 'point'].indexOf(f) < 0) throw new Error('forme : epingle, pastille ou point'); DEF.points.style = f; saveDefaults(); applyPointStyle(); return { forme: f }; } },
      { id: 'map.grid', label: 'Grille sur la carte (aucune, kilométrique, carroyage bleu, UTM, lat/long, jeu)', location: 'Affichage', params: { type: 'none | l93 | km | utm | ll | game' },
        run: function (p) { var t = String(p.type || 'none'); if (['none', 'l93', 'km', 'utm', 'll', 'game'].indexOf(t) < 0) throw new Error('grille inconnue : ' + t); S.grid = { type: t }; if (SM.grid) SM.grid.apply(); persist(); return { grille: t }; } },
      { id: 'route.add', label: 'Ajouter un point à l’itinéraire (lieu, coordonnées ou lien), relié par chemin, en ligne droite ou en azimut', location: 'Itinéraire',
        params: { query: 'lieu (ou coords, ou lat+lon)', mode: 'chemin | droite | azimut', nom: 'texte (facultatif)', at: 'position (facultatif, à la fin par défaut)' },
        run: function (p) { return addPoint({ lat: p.lat, lon: p.lon, coords: p.coords, query: p.query, name: p.nom, at: p.at }, p.mode); } },
      { id: 'info.sun', label: 'Heures de lever et de coucher du soleil (heure de France) pour un lieu et un jour', location: 'Jeu', params: { query: 'lieu (ou coords, ou lat+lon ; sinon le centre de la carte)', date: 'AAAA-MM-JJ (aujourd’hui par défaut)' },
        run: function (p) {
          var go = function (la, lo) { var d = p.date ? new Date(String(p.date) + 'T12:00:00') : new Date(); if (isNaN(d)) throw new Error('date : AAAA-MM-JJ'); var t = G.sunTimes(la, lo, d);
            return { lat: +la.toFixed(4), lon: +lo.toFixed(4), date: d.toISOString().slice(0, 10), heure_ete: t.ete, lever: G.fmtMin(t.lever), coucher: G.fmtMin(t.coucher), minutes_de_jour: t.lever != null && t.coucher != null ? t.coucher - t.lever : null }; };
          if (p.lat != null || p.coords || p.query) return where(p).then(function (g) { return go(g.lat, g.lon); });
          var c = map.getCenter(); return go(c.lat, c.lng);
        } },
      { id: 'route.analyse', label: 'Analyse d’un itinéraire pour un jeu ou un raid : distance, dénivelé, durée de marche, passages raides, météo du jour, heure d’arrivée comparée au coucher du soleil, alertes', location: 'Jeu',
        params: { depart: 'heure de départ HH:MM (défaut 09:00)', date: 'AAAA-MM-JJ (aujourd’hui par défaut)', allure_kmh: 'allure sur le plat (défaut : réglage de l’application)', pauses_min: 'minutes de pauses et d’épreuves (défaut 0)' },
        run: function (p) {
          needRoute(); var r = RT.route; if (!r || !r.line || r.line.length < 2) throw new Error('aucun itinéraire calculé : posez au moins deux points (route.result attend le calcul)');
          if (p.allure_kmh != null) S.speed = Math.max(1, Math.min(8, num(p.allure_kmh, 'allure_kmh')));
          return profileFor(r.line).then(function (pr) {
            var dist = r.dist, km = dist / 1000, asc = pr ? Math.round(pr.asc) : null, desc = pr ? Math.round(pr.desc) : null, sec = walkSecs(pr, dist), pause = Math.max(0, +p.pauses_min || 0) * 60;
            var m0 = /^(\d{1,2})[:h ]?(\d{2})?$/.exec(String(p.depart || '09:00').trim()); if (!m0 || +m0[1] > 23 || +(m0[2] || 0) > 59) throw new Error('depart : une heure comme 09:00'); var dep = (+m0[1]) * 60 + (+(m0[2] || 0));
            var d = p.date ? new Date(String(p.date) + 'T12:00:00') : new Date(), a0 = r.line[0], sun = G.sunTimes(a0[0], a0[1], isNaN(d) ? new Date() : d);
            var arr = dep + Math.round((sec + pause) / 60), alertes = [];
            if (km > 40) alertes.push('Plus de 40 km en une journée : c’est très long pour des jeunes (même à vélo, à voir), à proposer à la réflexion du chef.');
            else if (km > 25) alertes.push('Plus de 25 km : une longue journée de marche, à adapter à l’âge et à l’entraînement.');
            if (asc != null && asc >= 500 && km > 15) alertes.push('Dénivelé positif de ' + asc + ' m sur ' + km.toFixed(1).replace('.', ',') + ' km : l’effort est supérieur à la distance seule, prévoir du temps en plus.');
            if (asc != null && km > 0 && asc / km > 60) alertes.push('Terrain raide (' + Math.round(asc / km) + ' m de montée par km).');
            if (sun.coucher != null && arr > sun.coucher - 45) alertes.push('Arrivée estimée à ' + G.fmtMin(arr) + ', trop près du coucher du soleil (' + G.fmtMin(sun.coucher) + ') : prévoir de partir plus tôt, de raccourcir, ou des lampes.');
            if (sun.coucher != null && arr > sun.coucher) alertes.push('Une partie du parcours se fera de nuit : jeu nocturne à préparer exprès (encadrement, lampes, sécurité).');
            var pentes = OC.raides(pr); if (pentes.length && Math.abs(pentes[0].pente_pct) >= 25) alertes.push('Passage très raide : ' + Math.abs(pentes[0].pente_pct) + ' % au kilomètre ' + String(pentes[0].de_km).replace('.', ',') + '.');
            return OC.meteo(a0[0], a0[1], isNaN(d) ? new Date() : d, dep / 60, Math.min(27, arr / 60)).catch(function () { return { disponible: false, note: 'La météo ne répond pas.' }; }).then(function (mt) { return { distance_km: +km.toFixed(2), denivele_positif_m: asc, denivele_negatif_m: desc, altitude_min_m: pr ? Math.round(pr.min) : null, altitude_max_m: pr ? Math.round(pr.max) : null, allure_kmh: S.speed,
              duree_marche: G.fmtDur(sec), pauses_min: pause / 60, depart: G.fmtMin(dep), arrivee_estimee: G.fmtMin(arr), lever_soleil: G.fmtMin(sun.lever), coucher_soleil: G.fmtMin(sun.coucher),
              marge_avant_coucher_min: sun.coucher != null ? sun.coucher - arr : null, passages_raides: pentes, meteo: mt, alertes: alertes.concat(mt.alertes || []) }; });
          });
        } },
      /* GR, GR de Pays et PR proches d'un lieu (données OpenStreetMap, comme la couche « Sentiers » de la carte) : nom, longueur dans la zone, et des points
         régulièrement espacés le long du tracé, que route.add_gr (ou route.add) peut poser comme points d'un itinéraire qui suit le sentier. */
      { id: 'info.gr', label: 'Sentiers de grande randonnée (GR, GR de Pays, PR) proches d’un lieu : référence, distance au lieu, longueur dans la zone, points le long du tracé', location: 'Jeu',
        params: { query: 'lieu (ou coords, ou lat+lon ; sinon le centre de la carte)', rayon_km: '1 à 15 (défaut 8)', pas_km: 'espacement des points rendus, 0,5 à 5 (défaut 2)' },
        run: function (p) {
          var R = Math.max(1, Math.min(15, +p.rayon_km || 8)), step = Math.max(0.5, Math.min(5, +p.pas_km || 2));
          var go = function (la, lo) {
            var dl = R / 110.54, dn = R / (111.32 * Math.cos(la * Math.PI / 180)), q = hkQuery(la - dl, lo - dn, la + dl, lo + dn), c0 = L.latLng(la, lo);
            return grAsk(q).then(function (j) {
              var rs = hkParse(j), byRef = {};
              rs.forEach(function (r) { var k = (r.ref || r.cls) + '|' + r.cls; (byRef[k] = byRef[k] || { ref: r.ref, cls: r.cls, ways: [] }).ways = byRef[k].ways.concat(r.ways); });
              var out = Object.keys(byRef).map(function (k) {
                var r = byRef[k], chain = grChain(r.ways, c0), near = Infinity, len = 0;
                chain.forEach(function (pt, i) { var d = c0.distanceTo(L.latLng(pt[0], pt[1])); if (d < near) near = d; if (i) len += L.latLng(chain[i - 1][0], chain[i - 1][1]).distanceTo(L.latLng(pt[0], pt[1])); });
                var pts = [], acc = 0, nextAt = 0;
                chain.forEach(function (pt, i) { if (i) acc += L.latLng(chain[i - 1][0], chain[i - 1][1]).distanceTo(L.latLng(pt[0], pt[1])); if (!i || acc >= nextAt) { pts.push({ km: +(acc / 1000).toFixed(2), lat: +pt[0].toFixed(5), lon: +pt[1].toFixed(5) }); nextAt = acc + step * 1000; } });
                return { ref: r.ref || '(sans numéro)', type: r.cls === 'GR' ? 'GR' : r.cls === 'GRP' ? 'GR de Pays' : 'PR (promenade et randonnée)', distance_au_lieu_km: +(near / 1000).toFixed(1), longueur_dans_la_zone_km: +(len / 1000).toFixed(1), points: pts.slice(0, 60) };
              }).filter(function (r) { return r.longueur_dans_la_zone_km > 0.3; }).sort(function (a, b) { return a.distance_au_lieu_km - b.distance_au_lieu_km; }).slice(0, 10);
              return { centre: [+la.toFixed(5), +lo.toFixed(5)], rayon_km: R, sentiers: out, source: 'OpenStreetMap (ODbL)', note: out.length ? 'Les points suivent le tracé dans l’ordre ; route.add_gr les pose en itinéraire.' : 'Aucun GR/PR trouvé dans ce rayon (essayez un rayon plus grand ou un autre lieu).' };
            });
          };
          if (p.lat != null || p.coords || p.query) return where(p).then(function (g) { return go(g.lat, g.lon); });
          var c = map.getCenter(); return go(c.lat, c.lng);
        } },
      { id: 'route.add_gr', label: 'Ajouter à l’itinéraire un tronçon de GR (ou GR de Pays, PR) : ses points sont posés le long du sentier, reliés par chemin', location: 'Itinéraire',
        params: { ref: 'référence (ex. GR 65, GR 13 ; sinon le plus proche)', query: 'lieu proche du tronçon (ou coords, ou lat+lon)', depuis_km: 'début du tronçon sur le tracé de info.gr (défaut 0)', jusqua_km: 'fin du tronçon (défaut : tout ce qui est dans la zone)', rayon_km: '1 à 15 (défaut 8)', pas_km: 'espacement des points posés, 0,5 à 5 (défaut 1,5)' },
        run: function (p) {
          needRoute();
          var ref = String(p.ref || '').replace(/\s+/g, '').toUpperCase(), from = Math.max(0, +p.depuis_km || 0), to = p.jusqua_km == null ? Infinity : +p.jusqua_km, pas = Math.max(0.5, Math.min(5, +p.pas_km || 1.5));
          var cmd = null; for (var i = 0; i < CMDS.length; i++) if (CMDS[i].id === 'info.gr') cmd = CMDS[i];
          return cmd.run({ lat: p.lat, lon: p.lon, coords: p.coords, query: p.query, rayon_km: p.rayon_km, pas_km: pas }).then(function (r) {
            var cand = r.sentiers.filter(function (x) { return !ref || String(x.ref).replace(/\s+/g, '').toUpperCase() === ref; })[0];
            if (!cand) throw new Error(ref ? 'aucun ' + p.ref + ' dans ce rayon autour du lieu : essayez rayon_km plus grand ou un lieu plus proche' : 'aucun sentier trouvé');
            var pts = cand.points.filter(function (x) { return x.km >= from && x.km <= to; }); if (pts.length < 2) throw new Error('tronçon trop court : élargissez depuis_km / jusqua_km');
            ensureVisible('route');
            pts.forEach(function (x, k) { var w = { lat: x.lat, lon: x.lon }; if (k === 0) w.name = cand.ref + ' (début)'; else if (k === pts.length - 1) w.name = cand.ref + ' (fin)'; S.route.wps.push(w); });
            renderRouteMarkers(); computeRoute(); persist(); fillPlaces(S.route);
            return { ref: cand.ref, points_poses: pts.length, de_km: pts[0].km, a_km: pts[pts.length - 1].km, suite: 'Utilisez route.result puis route.analyse pour vérifier la distance, le dénivelé et le coucher du soleil.' };
          });
        } },
      { id: 'info.poi', label: 'Lieux touristiques, points de vue, châteaux, églises, sources… proches d’un lieu (IGN), avec distance', location: 'Jeu',
        params: { query: 'lieu (ou coords, ou lat+lon ; sinon le centre de la carte)', rayon_km: '0,5 à 15 (défaut 5)', type: 'tout | point_de_vue | patrimoine | eau | camping | refuge (défaut tout)' },
        run: function (p) {
          var R = Math.max(0.5, Math.min(15, +p.rayon_km || 5)), t = String(p.type || 'tout');
          var sel = { point_de_vue: ['["tourism"="viewpoint"]'], patrimoine: ['["historic"~"castle|monument|ruins|archaeological_site|memorial|fort|manor|wayside_cross"]', '["tourism"~"attraction|museum"]', '["amenity"="place_of_worship"]["name"]'], eau: ['["natural"="spring"]', '["amenity"="drinking_water"]', '["natural"="waterfall"]'], camping: ['["tourism"~"camp_site|caravan_site"]'], refuge: ['["tourism"~"alpine_hut|wilderness_hut"]', '["amenity"="shelter"]'], tout: ['["tourism"~"viewpoint|attraction|museum|alpine_hut|camp_site"]', '["historic"~"castle|monument|ruins|archaeological_site|fort|manor|wayside_cross"]', '["natural"~"waterfall|spring|peak"]["name"]'] }[t] || null;
          if (!sel) throw new Error('type : tout, point_de_vue, patrimoine, eau, camping ou refuge');
          var parIgn = function (la, lo) {   // BD TOPO d'abord ; OpenStreetMap seulement hors de France ou si l'IGN n'a rien
            var dl = R / 110.54, dn = R / (111.32 * Math.cos(la * Math.PI / 180));
            return Promise.all([OC.lieuxDe(L.latLngBounds([la - dl, lo - dn], [la + dl, lo + dn])), t === 'tout' || t === 'point_de_vue' ? OC.presse(go(la, lo), 5000) : null]).then(function (r) {
              var c0 = L.latLng(la, lo), l = (r[0] || []).filter(function (x) { return (t === 'tout' ? x.nom : x.type === t); }).map(function (x) { return { nom: x.nom || '(sans nom)', genre: x.genre, lat: x.lat, lon: x.lon, distance_km: +(c0.distanceTo(L.latLng(x.lat, x.lon)) / 1000).toFixed(2) }; }).filter(function (x) { return x.distance_km <= R; });
              if (!l.length) return r[1] || go(la, lo);
              ((r[1] && r[1].lieux) || []).forEach(function (x) { if (!l.some(function (y) { return L.latLng(x.lat, x.lon).distanceTo(L.latLng(y.lat, y.lon)) < 80; })) l.push(x); });
              l.sort(function (a, b) { return a.distance_km - b.distance_km; }); return { centre: [+la.toFixed(5), +lo.toFixed(5)], rayon_km: R, lieux: l.slice(0, 40), source: 'BD TOPO (IGN)' + (r[1] ? ' et OpenStreetMap' : '') };
            });
          };
          var go = function (la, lo) {
            var ar = '(around:' + Math.round(R * 1000) + ',' + la + ',' + lo + ')', q = '[out:json][timeout:25];(' + sel.map(function (f) { return 'nwr' + f + ar + ';'; }).join('') + ');out center 80;';
            return grAsk(q).then(function (j) {
              var c0 = L.latLng(la, lo), seen = {}, out = [];
              (j.elements || []).forEach(function (e) {
                var tg = e.tags || {}, y = e.lat != null ? e.lat : e.center && e.center.lat, x = e.lon != null ? e.lon : e.center && e.center.lon; if (y == null || x == null) return;
                var nom = tg.name || ''; if (!nom && t === 'tout') return; var key = nom + (+y).toFixed(3); if (seen[key]) return; seen[key] = 1;
                out.push({ nom: nom || '(sans nom)', genre: tg.tourism || tg.historic || tg.natural || tg.amenity || '', lat: +(+y).toFixed(5), lon: +(+x).toFixed(5), distance_km: +(c0.distanceTo(L.latLng(y, x)) / 1000).toFixed(2), altitude_m: tg.ele ? Math.round(+tg.ele) : undefined });
              });
              out.sort(function (a, b) { return a.distance_km - b.distance_km; });
              return { centre: [+la.toFixed(5), +lo.toFixed(5)], rayon_km: R, lieux: out.slice(0, 30), source: 'OpenStreetMap (ODbL)' };
            });
          };
          if (p.lat != null || p.coords || p.query) return where(p).then(function (g) { return parIgn(g.lat, g.lon); });
          var c = map.getCenter(); return parIgn(c.lat, c.lng);
        } },
      { id: 'route.add_spot', label: 'Poser un point seul (repère isolé, non relié au chemin)', location: 'Itinéraire', params: { query: 'lieu (ou coords, ou lat+lon)', nom: 'texte (facultatif)' },
        run: function (p) { needRoute(); return where(p).then(function (g) { var o = addSpot([g.lat, g.lon], p.nom || g.name); return o ? { id: o.id, lat: g.lat, lon: g.lon, nom: o.name || '' } : null; }); } },
      { id: 'route.add_azimuth', label: 'Ajouter le point suivant par azimut (degrés, boussole) et distance depuis le dernier point', location: 'Itinéraire', params: { azimut: '0 à 360', distance: 'mètres', nom: 'texte (facultatif)' },
        run: function (p) {
          needRoute(); var w = S.route.wps; if (!w.length) throw new Error('posez d’abord le point de départ (route.add)');
          var az = num(p.azimut, 'azimut'), d = num(p.distance, 'distance'); if (az < 0 || az > 360 || d <= 0 || d > 50000) throw new Error('azimut entre 0 et 360, distance entre 1 m et 50 km');
          var last = w[w.length - 1], q = G.fromMagAz([last.lat, last.lon], az % 360, d); addWp(q, p.nom || null, null, 'az'); return routeInfo().points.slice(-1)[0];
        } },
      { id: 'route.mode', label: 'Changer la façon de rejoindre un point (chemin, droite, azimut)', location: 'Itinéraire', params: { index: 'numéro du point (1 = première étape)', mode: 'chemin | droite | azimut' },
        run: function (p) { var i = Math.round(num(p.index, 'index')), m = MODES[String(p.mode || '').toLowerCase()]; if (!S.route.wps[i] || i < 1) throw new Error('point inconnu : ' + p.index); if (!m) throw new Error('mode : chemin, droite ou azimut'); setDirect(i, m === 'az' ? 'az' : m === 'direct'); return routeInfo().points[i]; } },
      { id: 'route.tool', label: 'Choisir l’outil de pose (chemin, droite, azimut) pour les prochains points', location: 'Itinéraire', params: { mode: 'chemin | droite | azimut' },
        run: function (p) { var m = MODES[String(p.mode || '').toLowerCase()]; if (!m) throw new Error('mode : chemin, droite ou azimut'); needRoute(); S.route.seg = m; setTool('route'); persist(); return { outil: p.mode }; } },
      { id: 'route.remove', label: 'Retirer un point de l’itinéraire', location: 'Itinéraire', params: { index: 'numéro du point (0 = départ)' }, run: function (p) { var i = Math.round(num(p.index, 'index')); if (!S.route.wps[i]) throw new Error('point inconnu : ' + p.index); removeWp(i); return routeInfo(); } },
      { id: 'route.rename_point', label: 'Nommer un point de l’itinéraire', location: 'Itinéraire', params: { index: 'numéro', nom: 'texte' }, run: function (p) { var w = S.route.wps[Math.round(num(p.index, 'index'))]; if (!w) throw new Error('point inconnu'); w.name = String(p.nom || '').slice(0, 80); renderRouteMarkers(); persist(); return routeInfo(); } },
      { id: 'route.clear', label: 'Effacer tous les points de l’itinéraire', location: 'Itinéraire', run: function () { S.route.wps = []; select(null); renderRouteMarkers(); computeRoute(); persist(); return routeInfo(); } },
      { id: 'route.loop', label: 'Boucle (retour au départ) ou aller simple', location: 'Itinéraire', params: { boucle: 'true | false' }, run: function (p) { S.route.loop = p.boucle === true || p.boucle === 'true'; syncRouteUi(); renderRouteMarkers(); computeRoute(); persist(); return routeInfo(); } },
      { id: 'route.reverse', label: 'Inverser le sens de l’itinéraire', location: 'Itinéraire', run: function () { reverseRoute(); return routeInfo(); } },
      { id: 'route.options', label: 'Options de calcul : le plus rapide ou le plus court, distance maximale', location: 'Itinéraire', params: { optimisation: 'rapide | court', distance_max_km: 'nombre ou 0 pour aucune' },
        run: function (p) {
          if (p.optimisation) S.route.opt = /court|short/.test(p.optimisation) ? 'shortest' : 'fastest';
          if (p.distance_max_km != null) { var k = num(p.distance_max_km, 'distance_max_km'); S.route.maxOn = k > 0; if (k > 0) S.route.maxKm = k; }
          syncRouteUi(); computeRoute(); persist(); return routeInfo();
        } },
      { id: 'route.result', label: 'Attendre le calcul et donner le résultat (distance, durée, points, azimuts)', location: 'Itinéraire', run: function () { return settle(); } },
      { id: 'print.open', label: 'Ouvrir la fenêtre d’impression (la personne choisit et imprime)', location: 'Fichier', run: function () { if (!SM.openPdf) throw new Error('impression indisponible'); SM.openPdf(); return 'fenêtre d’impression ouverte'; } },
      { id: 'share.link', label: 'Lien qui ouvre ce travail complet dans ScoutMap', location: 'Fichier', run: function () { return projLink().then(function (u) { return { lien: u }; }); } },
      /* Grand jeu préparé par ChatGDB : éléments de jeu, étapes avec énigme (réponses et codes réservés aux chefs), parcours révélé étape par étape */
      { id: 'game.add', label: 'Poser un élément de jeu sur la carte (texte, croix, ligne, zone, cercle, flèche, rectangle), éventuellement comme étape numérotée avec énigme, code et réponse', location: 'Jeu',
        params: { type: 'texte | croix | ligne | zone | cercle | fleche | rectangle', points: '[[lat, lon], …] (1 point pour texte, croix, cercle ; 2 pour ligne, flèche, rectangle ; 3 ou plus pour zone)', texte: 'texte affiché (facultatif)', nom: 'nom (facultatif)', couleur: '#rrggbb (facultatif)', rayon_m: 'cercle : rayon en mètres', taille: 'texte : 8 à 72', etape: 'numéro d’étape (facultatif)', enigme: 'énigme donnée aux jeunes', code: 'système de codage employé (chef)', reponse: 'solution (chef)', patrouille: 'patrouille concernée (facultatif)' },
        run: function (p) { if (!SM.game || !SM.game.addProg) throw new Error('grand jeu indisponible'); return SM.game.addProg(p); } },
      { id: 'game.steps', label: 'Étapes du jeu dans l’ordre ; avec chef=true : énigmes, codes et solutions (document réservé aux chefs)', location: 'Jeu', params: { chef: 'true | false (défaut false : sans les réponses)' },
        run: function (p) { return { etapes: SM.game.stepsInfo(p.chef === true || p.chef === 'true') }; } },
      { id: 'game.reveal', label: 'Ne montrer le parcours que jusqu’à une étape (pour imprimer la carte d’une étape ou la révéler progressivement) ; sans paramètre, tout montrer', location: 'Jeu', params: { jusqua: 'numéro d’étape (facultatif)' },
        run: function (p) { return SM.game.reveal(p.jusqua); } },
      { id: 'game.remove', label: 'Retirer un élément de jeu', location: 'Jeu', params: { id: 'identifiant donné par game.add ou game.steps' }, run: function (p) { return SM.game.removeProg(String(p.id || '')); } },
      { id: 'embed.show', label: 'Passer cette page en vue partielle : la carte seule avec les tracés donnés, chacun de sa couleur (lecture seule, rien n’est enregistré)', location: 'Artefact',
        params: { donnees: 'travail ScoutMap (objet, produit par embed.spec)', titre: 'texte', legende: 'true | false', profil: 'true | false' }, run: function (p) { return embedShow(p); } },
      { id: 'embed.spec', label: 'Vue partielle pour un artefact ChatGDB : seulement la carte et les tracés choisis, chacun de sa couleur, avec une légende',
        location: 'Artefact', params: { ids: 'identifiants de la bibliothèque (facultatif ; sinon le travail en cours)', titre: 'texte (facultatif)', legende: 'true | false', profil: 'true | false' },
        run: function (p) { return embedSpec(p); } }
    ]);
    function commands() { return CMDS.map(function (c) { return { id: c.id, label: c.label, location: c.location, params: c.params || {} }; }); }
    function execute(id, params) {
      var c = CMDS.filter(function (x) { return x.id === id; })[0];
      if (!c) return Promise.reject(new Error('commande inconnue « ' + id + ' » : voir la liste (commands)'));
      // la page d'accueil ne doit pas cacher ce que ChatGDB dessine
      if (S.voir && /^(route|game|view|map|print)\.|^info\.cadastre|^library\.(open|show)/.test(id)) showHome(false);
      try { return Promise.resolve(c.run(params && typeof params === 'object' ? params : {})); } catch (e) { return Promise.reject(e); }
    }
    function request(m, p) {
      p = p || {};
      if (m === 'engine.commands') return Promise.resolve(commands());
      if (m === 'engine.execute') return execute(p.command || p.commande, p.params || p.parametres);
      if (m === 'document.inspect' || m === 'engine.inspect') return Promise.resolve(inspect());
      if (m === 'ui.inspect') return Promise.resolve({ accueil: !!S.voir, atelier: atelier(), panneau: S.panelOpen, onglet: SUB || S.rail, outil: RT.tool, outil_itineraire: segOf(), apercu_impression: document.body.classList.contains('doc-open') });
      if (m === 'render.embed') return embedSpec(p);
      return Promise.reject(new Error('méthode inconnue « ' + m + ' » (engine.commands, engine.execute, document.inspect, ui.inspect, render.embed)'));
    }
    // ---------- vue partielle : données compactes dans l'adresse (artefact « app » de ChatGDB) ----------
    function embedSpec(p) {
      var ids = [].concat(p.ids || []).map(Number).filter(isFinite), list = projList(), objs = [];
      if (ids.length) ids.forEach(function (id) { var e = list.filter(function (x) { return x.id === id; })[0]; if (!e) throw new Error('tracé introuvable : ' + id); objs.push(e.data); });
      else objs.push(projData(true));
      // un seul paquet : le premier tracé, les autres en « calques » (chacun garde sa couleur à l'affichage)
      var main = JSON.parse(JSON.stringify(objs[0])), extra = [];
      objs.slice(1).forEach(function (o) {
        ['route', 'az'].forEach(function (t) { if (o[t] && !isEmpty(t, o[t])) extra.push({ type: t, vis: true, data: o[t], res: t === 'route' ? o.res || null : null }); });
        (o.layers || []).forEach(function (l) { extra.push(l); });
      });
      main.layers = (main.layers || []).concat(extra);
      // allège : lignes calculées arrondies à 5 décimales (environ 1 m)
      function slim(r) { return r && r.line ? Object.assign({}, r, { line: r.line.map(function (q) { return [Math.round(q[0] * 1e5) / 1e5, Math.round(q[1] * 1e5) / 1e5]; }), portions: [] }) : r; }
      if (main.res) main.res = slim(main.res); main.layers = main.layers.map(function (l) { return Object.assign({}, l, { res: slim(l.res) }); });
      if (!(main.game && main.game.shapes && main.game.shapes.length)) delete main.game; delete main.tracks;
      var args = { donnees: main, titre: p.titre ? String(p.titre).slice(0, 80) : '', legende: !(p.legende === false || p.legende === 'false'), profil: p.profil === true || p.profil === 'true' };
      var spec = { app: 'Cartes IGN', commandes: [{ commande: 'embed.show', parametres: args }] }, txt = JSON.stringify(spec);
      return Promise.resolve({ artefact: '<artifact id="carte" type="app" title="' + esc(p.titre || 'Carte') + '">' + txt + '</artifact>', taille: txt.length });
    }
    return { commands: commands, execute: execute, request: request, inspect: inspect };
  })();
  window.scoutmap = {
    commands: function () { return Promise.resolve(PILOT.commands()); },
    execute: function (id, params) { return PILOT.execute(id, params); },
    docInspect: function () { return Promise.resolve(PILOT.inspect()); },
    inspect: function () { return Promise.resolve(PILOT.inspect()); },
    request: function (m, p) { return PILOT.request(m, p); },
    version: function () { return SM.appVersion; }
  };
  // Vue partielle (commande embed.show, utilisée par les artefacts de ChatGDB) : la carte seule, en lecture, avec les tracés reçus.
  // Comme pour la suite Craft, rien ne passe par l'adresse ; la page ne touche jamais au travail enregistré dans le navigateur.
  function embedShow(P) {
    VIEWER = true; NOSAVE = true; clearTimeout(saveTimer);   // plus aucun enregistrement dans cette page (ni l'enregistrement déjà en attente)
    if (SIM.open) simClose(true);
    document.body.classList.add('viewer', 'embed'); showHome(false); S.panelOpen = false; $('#app').classList.add('nopanel'); setTool('pan');
    var dk = $('#dock'); if (dk) dk.classList.toggle('embed-off', !P.profil);
    var old = document.querySelector('.embed-legend'); if (old) old.parentNode.removeChild(old);
    var ready = P.donnees && P.donnees.app === 'ScoutMap' ? Promise.resolve(P.donnees) : Promise.resolve(null);
    return ready.then(function (o) {
      if (o) loadProject(o, null, { keepView: true });
      if (S.mode !== 'route' && S.mode !== 'az') setRail('route');
      setTool('pan'); S.panelOpen = false; $('#app').classList.add('nopanel');
      // couleurs différentes pour chaque tracé (l'impression, elle, garde une couleur unique)
      var used = [S.route.color]; S.layers.forEach(function (l) { if (l.type === 'route') { if (used.indexOf(l.data.color) >= 0) l.data.color = libColor('route', used); used.push(l.data.color); } });
      renderStored(); renderLayerList();
      // la zone de grand jeu se dessine ici à part : la carte de la conversation reste en mode itinéraire, sans les outils de jeu
      if (S.mode !== 'game' && S.game.shapes.length && window.SM && SM.game) SM.game.build(S.game, L.layerGroup().addTo(map), { stored: true, tip: esc(S.game.name) });
      var items = layersList(true).filter(function (l) { return !l.empty && (l.type === 'route' || l.type === 'az' || l.type === 'game'); });
      var titre = String(P.titre || '').trim();
      if (P.legende !== false && (items.length > 1 || titre)) {
        var lg = document.createElement('div'); lg.className = 'embed-legend';
        lg.innerHTML = (titre ? '<b class="el-t">' + esc(titre) + '</b>' : '') + items.map(function (l) { return '<span><i style="background:' + esc(l.color) + '"></i>' + esc(l.name) + (l.res && l.res.dist ? ' · ' + G.fmtDist(l.res.dist) : '') + '</span>'; }).join('');
        $('#mapwrap').appendChild(lg);
      }
      setTimeout(function () {
        map.invalidateSize(); var b = null;
        items.forEach(function (l) { var x = layerBounds(l.key); if (x && x.isValid()) b = b ? b.extend(x) : L.latLngBounds(x.getSouthWest(), x.getNorthEast()); });
        if (b) fit(b, { padding: [40, 40], maxZoom: 16 });
      }, 400);
      return { tracés: items.length, titre: titre };
    });
  }
  // Préparation à plusieurs (js/live.js) : applique la carte fusionnée sans changer d'outil, de vue ni de panneau
  function applyShared(o) {
    if (!o || o.app !== 'ScoutMap') return;
    o = G.nettoyer(o);
    var rail = ['route', 'az', 'game'].indexOf(o.rail) >= 0 ? o.rail : 'route';
    if (rail !== S.mode) { var keepP = S.partage; loadProject(o, null, { keepView: true }); S.partage = keepP; if (keepP && keepP.pid) S.pid = keepP.pid; return; }
    if (typeof o.name === 'string' && o.name !== S.name) { S.name = o.name; $('#proj-name').value = S.name; }
    if (rail === 'route' && o.route) {
      var seg = S.route.seg; S.route = Object.assign(FRESH.route(null, 1), o.route); S.route.wps = o.route.wps || []; if (seg) S.route.seg = seg; else delete S.route.seg;
      if (SEL && SEL.k === 'route' && SEL.i >= S.route.wps.length) select(null);
      syncNames(); syncRouteUi(); renderRouteMarkers(); computeRoute();
    } else if (rail === 'az' && o.az) {
      S.az = Object.assign(FRESH.az(null, 1), o.az); S.az.pts = o.az.pts || []; if (SEL && SEL.k === 'az') select(null); renderAz();
    } else if (rail === 'game' && o.game) {
      S.game = Object.assign(FRESH.game(null, 1), o.game); S.game.shapes = o.game.shapes || []; if (window.SM && SM.game) SM.game.render();
    }
    if (Array.isArray(o.layers)) {
      S.layers = o.layers.filter(function (l) { return l && l.data && (l.type === 'route' || l.type === 'az'); }).map(function (l) {
        var d = Object.assign(FRESH[l.type](null, 1), l.data); if (l.type === 'route') d.wps = l.data.wps || []; else d.pts = l.data.pts || [];
        return { type: l.type, vis: l.vis !== false, data: d, res: l.res || null, pid: l.pid || null };
      });
      renderStored();
    }
    renderLayerList(); persist();
  }
  /* ==== src/app/16-position-boussole.js : ma position, direction (boussole) et carte orientée ==== */
  // ---------- Ma position (utile sur téléphone) ----------
  (function locate() {
    var gLoc = L.layerGroup().addTo(map);
    // Recadrer : la carte ne bouge jamais d'elle-même quand on pose un point ; ce bouton ajuste la vue sur le tracé.
    $('#fit-all').addEventListener('click', function () {
      var b = null;
      layersList().forEach(function (l) { var x = layerBounds(l.key); if (x && x.isValid()) b = b ? b.extend(x) : L.latLngBounds(x.getSouthWest(), x.getNorthEast()); });
      if (b) fit(b, b.getNorthEast().equals(b.getSouthWest()) ? { maxZoom: 16 } : { padding: [70, 70], maxZoom: 17 }); else toast('Rien à cadrer : posez d’abord des points.');
    });
    // Ma position en continu : un 1er clic démarre le suivi (la carte suit les déplacements), un clic quand la carte suit l'arrête ;
    // si on déplace la carte à la main, le suivi continue mais la carte ne bouge plus : un clic la recentre.
    var watchId = null, follow = false, circ = null, dot = null, firstFix = true, lastHeading = null;
    var btn = $('#locate');
    function paint() {
      btn.classList.toggle('on', watchId !== null); btn.classList.toggle('free', watchId !== null && !follow);
      btn.title = watchId === null ? 'Ma position : afficher et suivre mes déplacements' : follow ? 'Arrêter le suivi de ma position' : 'Recentrer la carte sur ma position';
      btn.setAttribute('aria-pressed', watchId !== null ? 'true' : 'false');
      btn.classList.toggle('orient', !!(typeof CMP !== 'undefined' && CMP.orient));
      if (watchId !== null && follow && typeof CMP !== 'undefined') btn.title = CMP.orient ? 'Arrêter le suivi de ma position' : (CMP.live ? 'Orienter la carte dans ma direction' : 'Arrêter le suivi de ma position');
    }
    function stop() { if (watchId !== null) { try { watchId(); } catch (e) { /* déjà arrêté */ } } watchId = null; follow = false; gLoc.clearLayers(); circ = dot = null; prevFix = null; CMP.why = false; if (CMP.orient) setOrient(false); compassOff(); paint(); }
    /* ---- Direction (boussole du téléphone) et carte orientée, comme l'application Cartes IGN :
       1er appui : position, carte au nord ; 2e appui (téléphone avec boussole) : la carte tourne pour suivre la direction du téléphone ;
       3e appui : arrêt. Le bouton « N » remet le nord en haut ; faire glisser la carte arrête seulement de suivre le téléphone. */
    var CMP = { abs: false, h: null, live: false, src: '', orient: false, rot: 0, on: false, status: '', why: false, cone: 0 }, prevFix = null;
    function bearingOf(a, b) { var r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r), x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; }
    function screenAngle() { return (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0); }
    function onOrient(e) {
      var h = null;
      if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading) && e.webkitCompassHeading >= 0) {   // iPhone : cap magnétique déjà corrigé de l'inclinaison
        h = (e.webkitCompassHeading + screenAngle() + 360) % 360;
      } else if ((e.type === 'deviceorientationabsolute' || e.absolute === true) && typeof e.alpha === 'number') {
        // Android : orientation absolue (par rapport au nord) ; cap calculé avec l'inclinaison (sinon il s'inverse quand on tient le téléphone droit)
        if (e.type === 'deviceorientation' && CMP.abs) return;   // l'événement « absolu » est plus sûr : on le garde seul quand il existe
        if (e.type === 'deviceorientationabsolute') CMP.abs = true;
        h = SMGeo.heading(e.alpha, e.beta, e.gamma, screenAngle());
      } else return;                                                                                                       // orientation relative : inutilisable comme boussole
      if (h === null) return;
      if (typeof e.webkitCompassAccuracy === 'number' && (e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 35) && !CMP.calib) { CMP.calib = true; toast('Boussole imprécise : décrivez un grand 8 dans l’air avec le téléphone pour la recalibrer, loin des objets métalliques.', { kind: 'warn' }); }
      // lissage (moyenne circulaire) : la flèche ne tremble pas
      if (CMP.h === null || CMP.src !== 'cmp') CMP.h = h; else { var d = ((h - CMP.h + 540) % 360) - 180, k = Math.abs(d) > 30 ? 0.5 : Math.abs(d) > 8 ? 0.25 : 0.12; CMP.h = (CMP.h + d * k + 360) % 360; }
      CMP.live = true; CMP.src = 'cmp'; paintHeading();
    }
    function compassOn() {
      if (CMP.on) return Promise.resolve(true);
      if (typeof window.DeviceOrientationEvent === 'undefined') { CMP.status = 'absent'; return Promise.resolve(false); }
      // les deux événements sont écoutés : certains Android n'envoient que « deviceorientation » (avec absolute = true), d'autres que la version absolue
      var go = function () {
        CMP.on = true; CMP.status = 'attente';
        window.addEventListener('deviceorientationabsolute', onOrient, true); window.addEventListener('deviceorientation', onOrient, true);
        setTimeout(function () { if (CMP.on && !CMP.live) CMP.status = 'muet'; }, 2500);   // aucun signal : pas de boussole (ordinateur) ou capteurs bloqués
        return true;
      };
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {   // iPhone / iPad : accord demandé au toucher
        var ios = /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent) && 'ontouchend' in document;
        return DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted' || !ios) return go(); CMP.status = 'refus'; return false; }, function () { if (ios) { CMP.status = 'refus'; return false; } return go(); });
      }
      return Promise.resolve(go());
    }
    // explication quand la carte ne peut pas suivre la direction du téléphone
    function compassWhy() {
      if (CMP.status === 'refus') return 'Boussole refusée : sur iPhone, Réglages › Safari › « Mouvement et orientation », puis rechargez la page.';
      if (CMP.status === 'absent' || CMP.status === 'muet') return isMobile() ? 'Aucune boussole ne répond : vérifiez que les capteurs de mouvement sont autorisés pour ce site (Chrome : ⋮ › Paramètres › Paramètres des sites › Capteurs de mouvement).' : 'Pas de boussole sur un ordinateur : la direction apparaîtra quand vous marcherez (téléphone conseillé).';
      return 'La boussole s’initialise : réessayez dans un instant.';
    }
    window.SMCompass = { test: function () { return compassOn().then(function () { return new Promise(function (ok) { setTimeout(function () { ok(CMP.live ? 'ok' : compassWhy()); }, 1500); }); }); }, state: function () { return { live: CMP.live, status: CMP.status, heading: CMP.h }; } };
    function compassOff() { if (!CMP.on) return; CMP.on = false; CMP.live = false; CMP.h = null; window.removeEventListener('deviceorientationabsolute', onOrient, true); window.removeEventListener('deviceorientation', onOrient, true); }
    var raf = 0;
    function paintHeading() {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var el = dot && dot.getElement(), cone = el && el.querySelector('.loc-cone');
        if (cone) { cone.hidden = CMP.h === null; if (CMP.h !== null) { var dc = ((CMP.h - CMP.cone + 540) % 360) - 180; CMP.cone += dc; cone.style.transform = 'rotate(' + CMP.cone + 'deg)'; } }
        if (CMP.orient && CMP.h !== null) setRot(-CMP.h);
      });
    }
    // rotation de la carte : le calque des tuiles et des tracés tourne autour du centre ; les boutons et l'échelle restent droits
    var rotWrap = null, origC2P = map.mouseEventToContainerPoint, origTPB = L.GridLayer.prototype._getTiledPixelBounds;
    function setRot(deg) {
      if (window.SM3D && SM3D.actif()) { SM3D.cap(-deg); return; }   // en relief, c'est le terrain qui tourne (voir « smcap »)
      if (!rotWrap) {
        rotWrap = document.createElement('div'); rotWrap.className = 'map-rot';
        var mp = map.getPane('mapPane'); mp.parentNode.insertBefore(rotWrap, mp); rotWrap.appendChild(mp);
      }
      var d = ((deg - CMP.rot + 540) % 360) - 180; CMP.rot = CMP.rot + d;   // chemin le plus court (pas de tour complet à 0°/360°)
      if (Math.abs(((CMP.rot % 360) + 540) % 360 - 180) < 0.01) CMP.rot = Math.round(CMP.rot / 360) * 360;
      var droite = CMP.rot % 360 === 0; rotWrap.style.transform = CMP.rot ? 'rotate(' + CMP.rot + 'deg)' : ''; rotWrap.style.setProperty('--droit', -CMP.rot + 'deg');
      if (!map._smRot !== droite) deborder(!droite); map._smRot = droite ? 0 : CMP.rot; aiguille(CMP.rot);
    }
    function deborder(oui) { map.eachLayer(function (l) { if (l instanceof L.Renderer) { l.options.padding = oui ? 0.6 : 0.1; if (l._update && l._map) l._update(); } }); }   // carte tournée : on dessine aussi les coins
    function aiguille(rot) { var nb = $('#north-btn'); if (nb) { nb.firstElementChild.style.transform = 'rotate(' + rot + 'deg)'; nb.classList.toggle('on', CMP.orient); nb.classList.toggle('droit', !CMP.orient && Math.abs(((rot % 360) + 540) % 360 - 180) < 1); } }
    map.on('smcap', function (e) { CMP.rot = -e.cap; aiguille(CMP.rot); });
    map.on('smrelief', function (e) {
      map._smRot = 0; CMP.rot = e.on ? -(e.cap || 0) : 0; if (rotWrap) { rotWrap.style.transform = ''; rotWrap.style.setProperty('--droit', '0deg'); } aiguille(CMP.rot);
      if (!e.on && e.cap) { setRot(-e.cap); map.fire('moveend'); }   // en quittant la 3D, la carte garde son orientation
      if (CMP.orient && CMP.h !== null) setRot(-CMP.h);
    });
    // tuiles : on charge aussi les coins (la vue tournée dépasse le rectangle de la carte)
    L.GridLayer.prototype._getTiledPixelBounds = function (center) {
      var b = origTPB.call(this, center); if (!this._map || !this._map._smRot) return b;
      var sz = b.getSize(), pad = Math.ceil((Math.sqrt(sz.x * sz.x + sz.y * sz.y) - Math.min(sz.x, sz.y)) / 2) + 64;
      return L.bounds(b.min.subtract([pad, pad]), b.max.add([pad, pad]));
    };
    // un clic sur la carte tournée tombe au bon endroit
    map.mouseEventToContainerPoint = function (e) {
      var p = origC2P.call(this, e); if (!this._smRot) return p;
      var c = this.getSize().divideBy(2), a = -this._smRot * Math.PI / 180, dx = p.x - c.x, dy = p.y - c.y;
      return L.point(c.x + dx * Math.cos(a) - dy * Math.sin(a), c.y + dx * Math.sin(a) + dy * Math.cos(a));
    };
    function setOrient(on) {
      CMP.orient = !!on; if (rotWrap) rotWrap.classList.remove('vif');
      if (!on) setRot(0); else if (CMP.h !== null) setRot(-CMP.h);
      map.fire('moveend'); paint();
    }
    function lacher() { if (!CMP.orient) return; CMP.orient = false; follow = false; aiguille(CMP.rot); paint(); nbTitle(); }   // la main reprend la carte : elle garde son orientation

    // ---------- Tourner la carte à plat : deux doigts, clic droit, ou Maj + flèches. Mêmes gestes qu'en 3D (js/gestes.js) ----------
    function tourner(deg) { lacher(); if (rotWrap) rotWrap.classList.add('vif'); setRot(deg); if (rotWrap) rotWrap.classList.add('vif'); }
    function xy(t) { return [t.clientX, t.clientY]; }
    var TZ = L.Map.TouchZoom.prototype, debut = TZ._onTouchStart, D = L.Draggable.prototype, glisser = D._onMove, posDrag = D._updatePosition;
    var pince = map.touchZoom.enabled(); if (pince) map.touchZoom.disable();   // Leaflet a déjà retenu l'ancien geste : on le lui fait oublier
    TZ._onTouchStart = function (e) { debut.call(this, e); if (this._zooming && e.touches && e.touches.length === 2) { this._prec = [xy(e.touches[0]), xy(e.touches[1])]; this._deux = new SMGestes.Doigts(this._prec[0], this._prec[1]); this._cap = CMP.rot; this._ech = 1; this._mil = this._ancre = null; } };
    TZ._onTouchMove = function (e) {
      if (!e.touches || e.touches.length !== 2 || !this._zooming) return; L.DomEvent.preventDefault(e);
      var m = this._map, p = [xy(e.touches[0]), xy(e.touches[1])], d = this._deux.bouge(p[0], p[1]), g = SMGestes.entre(this._prec, p); this._prec = p; if (!d.mode) return;
      var mi = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], av = this._mil || mi; this._mil = mi; if (d.mode === 'zoom' || !this._ancre) this._ancre = mi;
      if (d.zoom) this._ech *= g.zoom; if (d.cap || d.travers) { this._cap += (d.cap ? g.deg : 0) - (d.travers ? 0.3 * (mi[0] - av[0]) : 0); tourner(this._cap); }
      var z = Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), m.getScaleZoom(this._ech, this._startZoom))), o = m.mouseEventToContainerPoint({ clientX: this._ancre[0], clientY: this._ancre[1] });
      this._zoom = z; this._center = m.unproject(m.project(this._pinchStartLatLng, z).subtract(o.subtract(this._centerPoint)), z);   // ce qui est entre les doigts y reste
      if (!this._moved) { m._moveStart(true, false); this._moved = true; } L.Util.cancelAnimFrame(this._animRequest);
      this._animRequest = L.Util.requestAnimFrame(function () { m._move(this._center, this._zoom, { pinch: true, round: false }); }, this, true);
    };
    // au lâcher, la carte est déjà à sa place : pas d'animation, sinon le geste suivant était ignoré pendant un quart de seconde
    TZ._onTouchEnd = (function (fin) { return function (e) { var m = this._map, o = m.options, z = o.zoomAnimation; o.zoomAnimation = false; m._resetView = function (c, k) { m._move(c, k); m.fire('viewreset'); m._moveEnd(true); }; try { fin.call(this, e); } finally { o.zoomAnimation = z; delete m._resetView; } }; })(TZ._onTouchEnd);
    if (pince) map.touchZoom.enable();
    // glisser la carte (ou un point) quand elle est tournée : le mouvement du doigt est remis dans le sens de la carte
    D._onMove = function (e) {
      if (!map._smRot || !rotWrap || !rotWrap.contains(this._element) || e.touches && e.touches.length > 1 || !this._startPoint) return glisser.call(this, e);
      var f = e.touches ? e.touches[0] : e, s = this._startPoint, a = -map._smRot * Math.PI / 180, dx = f.clientX - s.x, dy = f.clientY - s.y, q = { clientX: s.x + dx * Math.cos(a) - dy * Math.sin(a), clientY: s.y + dx * Math.sin(a) + dy * Math.cos(a) };
      this._parentScale = { x: 1, y: 1 }; glisser.call(this, { type: e.type, touches: e.touches ? [q] : undefined, clientX: q.clientX, clientY: q.clientY, target: e.target, preventDefault: function () { if (e.cancelable !== false) e.preventDefault(); }, stopPropagation: function () { e.stopPropagation(); } });
    };
    // points, étiquettes et bulles restent droits sur une carte tournée
    function redresser(el, origine) { if (!el) return; el.style.transformOrigin = origine; el.style.transform = el.style.transform.replace(/ rotate\(.*$/, '') + ' rotate(var(--droit,0deg))'; }
    function pied(el) { return -(parseFloat(el.style.marginLeft) || 0) + 'px ' + -(parseFloat(el.style.marginTop) || 0) + 'px'; }
    D._updatePosition = function () { posDrag.call(this); if (this._element.classList.contains('leaflet-marker-icon')) redresser(this._element, pied(this._element)); };
    var posM = L.Marker.prototype._setPos; L.Marker.prototype._setPos = function (p) { posM.call(this, p); if (this._icon) redresser(this._icon, pied(this._icon)); };
    ['_updatePosition', '_animateZoom'].forEach(function (n) { var f = L.Popup.prototype[n]; L.Popup.prototype[n] = function (e) { f.call(this, e); var c = this._container; if (c) redresser(c, -(parseFloat(c.style.left) || 0) + 'px calc(100% + ' + (parseFloat(c.style.bottom) || 0) + 'px)'); }; });
    var posT = L.Tooltip.prototype._setPosition; L.Tooltip.prototype._setPosition = function (p) { posT.call(this, p); var c = this._container, q = c && L.DomUtil.getPosition(c); if (q) redresser(c, p.x - q.x - (parseFloat(getComputedStyle(c).marginLeft) || 0) + 'px ' + (p.y - q.y - (parseFloat(getComputedStyle(c).marginTop) || 0)) + 'px'); };
    // clic droit maintenu : à droite ou à gauche, la carte tourne (le menu ne s'ouvre qu'au relâchement, voir js/relief3d.js)
    var droit = null; function enRelief() { return !!(window.SM3D && SM3D.actif()); }
    map.getContainer().addEventListener('mousedown', function (e) { droit = e.button === 2 && !enRelief() ? { x: e.clientX, rot: CMP.rot, bouge: false } : null; }, true);
    window.addEventListener('mousemove', function (e) { if (!droit) return; if (!(e.buttons & 2)) { fini(); return; } var dx = e.clientX - droit.x; if (!droit.bouge && Math.abs(dx) < 6) return; droit.bouge = true; tourner(droit.rot - dx * 0.35); }, true);
    window.addEventListener('mouseup', function () { if (droit) fini(); }, true);
    function fini() { var b = droit.bouge; droit = null; if (b) map.fire('moveend'); }
    function adoucir(deg) { lacher(); if (rotWrap) rotWrap.classList.remove('vif'); setRot(deg); clearTimeout(adoucir.t); adoucir.t = setTimeout(function () { map.fire('moveend'); }, 250); }
    document.addEventListener('keydown', function (e) {
      var s = e.shiftKey && !enRelief() && !e.ctrlKey && !e.altKey && !e.metaKey ? { ArrowLeft: 1, ArrowRight: -1 }[e.key] : 0, a = document.activeElement;
      if (!s || e.defaultPrevented || document.querySelector('dialog[open]') || document.body.classList.contains('doc-open') || document.body.classList.contains('ciel-ouvert') || a && a.closest('input,select,textarea,[contenteditable],[role=menu],[role=listbox],.dropdown')) return;
      e.preventDefault(); e.stopPropagation(); adoucir(CMP.rot + s * 15);
    }, true);
    /* Bouton boussole, toujours visible avec les boutons de la carte (comme Google Maps ou Cartes IGN) :
       carte au nord → un appui oriente la carte dans la direction du téléphone (et démarre la position si besoin) ;
       carte orientée → un appui remet le nord en haut. L'aiguille montre toujours où est le nord. */
    var nb0 = document.createElement('button'); nb0.type = 'button'; nb0.id = 'north-btn'; nb0.className = 'droit';
    nb0.innerHTML = '<span class="nb-needle"><i></i><b>N</b></span>';
    btn.parentNode.insertBefore(nb0, btn.nextSibling);
    function nbTitle() { nb0.title = CMP.orient || !nb0.classList.contains('droit') ? 'Boussole : remettre le nord en haut' : 'Boussole : orienter la carte dans ma direction'; nb0.setAttribute('aria-label', nb0.title); }
    nbTitle();
    nb0.addEventListener('click', function () {
      if (!CMP.orient && !nb0.classList.contains('droit')) { if (enRelief()) SM3D.nord(); else adoucir(0); return; }
      if (CMP.orient) { setOrient(false); toast('Carte orientée au nord.', { level: 'discret' }); nbTitle(); return; }
      if (watchId === null) { firstFix = true; follow = true; watchId = SMGeo.subscribe(onFix, onErr); }
      follow = true; CMP.why = false;
      compassOn().then(function () {
        setTimeout(function () {
          if (CMP.live) { setOrient(true); if (dot) map.panTo(dot.getLatLng(), { animate: true }); toast('Carte orientée dans votre direction.', { level: 'discret' }); }
          else toast(compassWhy(), { kind: 'warn', level: 'important' });
          nbTitle(); paint();
        }, 1200);
      });
      paint();
    });
    // glisser la carte pendant qu'elle suit la boussole : on reprend la main, sans perdre l'orientation
    map.getContainer().addEventListener('touchmove', function (e) { if (CMP.orient && e.touches) lacher(); }, { passive: true });
    map.getContainer().addEventListener('mousedown', function (e) { if (e.button === 0) lacher(); });
    // La position vient du service filtré SMGeo (js/position.js), commun avec le partage en direct : plus de saut de plusieurs kilomètres, plus de recentrage intempestif
    function onFix(pos) {
      var c = [pos.lat, pos.lon], acc = pos.acc || 0;
      if (!dot) {
        circ = L.circle(c, { radius: acc, color: '#2563eb', weight: 1, fillColor: '#2563eb', fillOpacity: 0.1, interactive: false }).addTo(gLoc);
        dot = L.marker(c, { interactive: false, zIndexOffset: 4000, icon: L.divIcon({ className: 'pin-wrap loc-wrap', html: '<div class="loc-cone" hidden></div><div class="loc-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(gLoc);
        paintHeading();
      } else { circ.setLatLng(c); circ.setRadius(acc); dot.setLatLng(c); }
      // sans boussole : la direction vient du déplacement (au moins 8 m parcourus)
      if (!CMP.live && prevFix && SMGeo.dist(prevFix[0], prevFix[1], c[0], c[1]) > Math.max(8, acc / 2)) { CMP.h = bearingOf(prevFix, c); CMP.src = 'gps'; paintHeading(); prevFix = c; }
      else if (!prevFix) prevFix = c;
      if (CMP.orient && follow) { map.panTo(c, { animate: true, duration: 0.5 }); return; }
      if (firstFix) { firstFix = false; map.setView(c, Math.max(map.getZoom(), zoomFor(Math.max(25000, acc * 12), c[0])), { animate: true }); toast(pos.coarse ? 'Position approximative (≈ ' + Math.round(acc) + ' m) : sur ordinateur, elle vient du réseau. Sur téléphone, en extérieur, elle sera bien plus précise.' : 'Position trouvée (précision ≈ ' + Math.round(acc) + ' m). Elle se met à jour quand vous bougez.', { level: 'discret' }); }
      else if (follow && !map.getBounds().pad(-0.3).contains(c)) map.panTo(c, { animate: true, duration: 0.6 });      // la carte ne bouge que si le point approche du bord
    }
    function onErr(code) {
      if (code === 'denied') { toast('Position refusée : autorisez la localisation dans votre navigateur.'); stop(); }
      else if (code === 'absent') { toast('La localisation n’est pas disponible sur cet appareil.'); stop(); }
      else if (watchId !== null && firstFix) toast('Je cherche encore votre position… (en extérieur, c’est plus rapide)');
    }
    btn.addEventListener('click', function () {
      if (!navigator.geolocation || !window.SMGeo) { toast('La localisation n’est pas disponible sur cet appareil.'); return; }
      if (watchId !== null) {
        if (follow && !CMP.orient && CMP.live) { setOrient(true); if (dot) map.panTo(dot.getLatLng(), { animate: true }); toast('Carte orientée dans votre direction. Touchez « N » pour remettre le nord en haut.'); return; }
        // 2e appui sans boussole active : on la (re)demande (le toucher permet l'accord sur iPhone) ; sinon on explique pourquoi, sans arrêter le suivi
        if (follow && !CMP.orient && !CMP.why) {
          compassOn().then(function () {
            setTimeout(function () {
              if (CMP.live) { setOrient(true); toast('Carte orientée dans votre direction. Touchez « N » pour remettre le nord en haut.'); }
              else { CMP.why = true; toast(compassWhy(), { kind: 'warn' }); paint(); }
            }, 1200);
          });
          return;
        }
        if (follow) { stop(); toast('Suivi de votre position arrêté.', { level: 'discret' }); return; }
        follow = true; paint(); if (dot) map.panTo(dot.getLatLng(), { animate: true }); return;
      }
      toast('Recherche de votre position…', { level: 'discret' }); firstFix = true; follow = true;
      watchId = SMGeo.subscribe(onFix, onErr);
      compassOn().then(function () {
        paint();
        // sur téléphone, si la boussole reste muette, on le dit tout de suite (capteurs de mouvement désactivés pour le site, accord refusé)
        setTimeout(function () { if (watchId !== null && !CMP.live && isMobile() && !CMP.warned) { CMP.warned = true; toast(compassWhy(), { kind: 'warn', level: 'important' }); } }, 3500);
      });   // (au toucher : l'iPhone demande l'accord pour la boussole)
      paint();
    });
    // un déplacement manuel de la carte (souris ou doigt) libère la carte, mais le point continue de bouger
    map.on('dragstart', function () { if (watchId !== null && follow) { follow = false; paint(); } });
  })();

  /* ==== src/app/16-telephone.js : l'interface sur téléphone ====
     Une carte plein écran, la recherche en haut, une barre d'outils à droite, une fiche en bas (toujours au même endroit, elle dit quoi faire)
     et quatre onglets fixes : Carte, Mes tracés, Partage, Menu. « Carte » ramène toujours à la carte. Sur ordinateur, rien de tout ceci. */
  var INVITE = VIEWER && !!window.SM_LIVE_ROOM;   // invité d'un partage en direct : même écran, sans ce qui modifie le tracé
  function MOB() { return isMobile() && (!VIEWER || INVITE); }
  var MB = null;   // { nav, fiche, menu, voile }, créé au premier passage en mode téléphone

  function mobChiffres() {   // « 13,4 km · 559 m de montée · 3 h 10 »
    var r = RT.route, o = [];
    if (S.mode === 'az') { if (S.az.pts.length > 1) o.push(G.fmtDist(G.pathLength(S.az.pts))); return o.join(' · '); }
    if (!r || S.route.wps.length < 2) return '';
    var p = currentProfile && currentProfile.src === 'route' ? currentProfile : null;
    o.push(G.fmtDist(r.dist)); if (p) o.push(Math.round(p.asc) + ' m de montée');
    o.push(G.fmtDur(p ? walkSecs(p, r.dist) : r.dur));
    return o.map(function (x) { return x.replace(/ /g, '\u00a0'); }).join(' · ');
  }
  function mobConsigne() {
    var n = S.mode === 'az' ? S.az.pts.length : S.route.wps.length;
    if (!n) return 'Touchez la carte pour poser le départ.';
    if (S.mode === 'route' && segOf() === 'az') return azConsigne('touchez');
    if (n === 1) return 'Touchez la carte pour poser le point suivant.';
    return '';
  }
  function mobFiche() {
    if (!MB) return;
    var f = MB.fiche, jeu = S.mode === 'game', d = S[S.mode] || S.route, n = jeu ? (d.shapes || []).length : (S.mode === 'az' ? d.pts : d.wps).length, trace = RT.tool !== 'pan' && !EDITLOCK, h;
    var al = Object.keys(NOTES).filter(function (k) { return NOTES[k].kind !== 'info' && k !== 'water'; }).length;
    var alerte = al ? '<button type="button" class="mf-al" data-m="alertes">' + ic('alert') + al + ' à vérifier</button>' : '';
    if (INVITE) {
      h = '<div class="mf-tete"><b>' + esc(n ? d.name || 'Carte partagée' : 'Partage en direct') + '</b><small>' + esc(n ? (jeu ? n + ' élément' + (n > 1 ? 's' : '') + ' sur la carte' : mobChiffres()) : 'La carte du chef apparaîtra ici.') + '</small></div><div class="mf-l">' +
        (n ? '<button type="button" class="mf-b" data-m="cadrer">' + ic('target') + 'Voir tout</button>' : '') + '<button type="button" class="mf-b fort" data-m="partage">' + ic('people') + 'Messages</button></div>';
    } else if (window.SMRues && SMRues.actif()) h = '<div class="mf-l"><p class="mf-txt">' + esc(SMRues.consigne()) + '</p><button type="button" class="mf-b fort" data-m="rues-fin">Terminer</button></div>';
    else if (S.voir) {
      h = n ? '<div class="mf-l"><button type="button" class="mf-tete" data-m="details" aria-label="Ouvrir les détails"><b>' + esc(d.name) + '</b><small>' + esc(jeu ? n + ' élément' + (n > 1 ? 's' : '') + ' sur la carte' : mobChiffres() || '1 point') + '</small></button><button type="button" class="mf-b fort mf-mod" data-m="tracer"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('edit') + 'Modifier</button></div>'
        : '<div class="mf-l"><button type="button" class="mf-b" data-m="at-route"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('route') + 'Itinéraire</button><button type="button" class="mf-b" data-m="at-game"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('flag') + 'Grand jeu</button></div>';
    } else if (jeu) {
      var g = window.SM && SM.game, b = g && g.hintBtn ? g.hintBtn() : '', sel = g && g.hasSel && g.hasSel();
      if (!sel) document.body.classList.remove('m-style');
      h = sel ? '<div class="mf-l"><button type="button" class="mf-b mf-ic" data-m="jeu-sup" aria-label="Supprimer l’élément">' + ic('trash') + '</button><button type="button" class="mf-b" data-m="jeu-style">Apparence</button><button type="button" class="mf-b fort" data-m="jeu-ok">Terminer</button></div>'
        : b ? '<p class="mf-txt">' + esc(g.hint()) + '</p><div class="mf-l"><button type="button" class="mf-b fort" data-m="jeu-fin">' + esc(b === 'Sélection' ? 'Terminer' : b) + '</button></div>'
        : '<div class="mf-tete"><b>' + esc(d.name) + '</b><small>' + (n ? n + ' élément' + (n > 1 ? 's' : '') + ' sur la carte' : 'Ajoutez les équipes, les bases, les zones…') + '</small></div><div class="mf-l"><button type="button" class="mf-b fort" data-m="details">' + ic('plus') + 'Éléments du jeu</button></div>';
    } else if (trace) {
      var seg = S.mode === 'route' ? '<div class="mf-seg" role="group" aria-label="Façon de relier les points"><button type="button" data-m="chemins" aria-pressed="' + (segOf() !== 'az') + '">' + ic('route') + 'Par les chemins</button><button type="button" data-m="azimut" aria-pressed="' + (segOf() === 'az') + '">' + ic('compass') + 'À la boussole</button></div>' : '';
      h = seg + '<div class="mf-l"><p class="mf-txt">' + esc(mobConsigne() || mobChiffres() || 'Calcul du chemin…') + '</p><button type="button" class="mf-b fort" data-m="terminer">Terminer</button></div>';
    } else if (!n) h = '<button type="button" class="mf-b fort grand" data-m="tracer"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('route') + 'Tracer un itinéraire</button>';
    else h = '<button type="button" class="mf-tete" data-m="details" aria-label="Ouvrir les détails du tracé"><b>' + esc(d.name) + '</b><small>' + esc(mobChiffres() || (n > 1 ? 'Calcul du chemin…' : '1 point')) + '</small>' + ic('chev-up') + '</button>' +
      '<div class="mf-l"><button type="button" class="mf-b" data-m="tracer"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('edit') + 'Modifier</button><button type="button" class="mf-b" data-m="details">' + ic('mountain') + 'Détails</button>' + alerte + '</div>';
    if (f._h !== h) { f._h = h; f.innerHTML = h; }
    mobEtat();
  }
  function mobEtat() {
    if (!MB) return;
    var c = document.body.classList, pop = !$('#layer-pop').hidden || !$('#scale-pop').hidden, reg = !!(window.SM && SM.settings && SM.settings.isOpen());
    c.toggle('m-volet', !!S.panelOpen); c.toggle('m-pop', pop); var off = !$('#off-pop').hidden;
    // « Hors connexion » dézoome pour montrer le cadre : en fermant, on revient où l'on était (sauf si l'on est parti voir une autre zone)
    if (off && !MB.vue) MB.vue = { c: map.getCenter(), z: map.getZoom(), b: map.getBounds() };
    else if (!off && MB.vue) { var v = MB.vue; MB.vue = null; if (v.b.contains(map.getCenter()) && map.getZoom() < v.z) map.setView(v.c, v.z, { animate: false }); }
    c.toggle('m-off', off);
    $('#app').dataset.volet = SUB || (S.voir ? 'voir' : S.rail);
    var on = !MB.menu.hidden || reg || (S.panelOpen && SUB === 'notif') ? 'menu' : S.panelOpen && (SUB === 'library' || SUB === 'share') ? SUB : 'carte';
    $$('button', MB.nav).forEach(function (b) { var x = b.dataset.n === on; b.classList.toggle('on', x); if (x) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  // Tout refermer : on se retrouve sur la carte, quel que soit l'endroit d'où l'on vient. Rend vrai si quelque chose était ouvert.
  function mobCarte() {
    var ouvert = !MB.menu.hidden || S.panelOpen || accOuvert() || fermerAteliers(); if (accOuvert()) accMontrer(false);
    MB.menu.hidden = true; closePops(); hideCtx();
    if (window.SM && SM.settings && SM.settings.isOpen()) { SM.settings.close(); ouvert = true; }
    if (SIM.open) simClose(true);
    SUB = null; S.panelOpen = false; mobHauteur('');
    montrerPane(); applyPanel(); updateHint(); syncRbar(); persist();
    return ouvert;
  }
  function mobAller(n) {
    if (n === 'carte') { if (window.SM && SM.game && SM.game.closeWizard) SM.game.closeWizard(); mobCarte(); return; }
    mobCarte(); if (INVITE && n === 'library') return;
    if (n === 'menu') { mobMenu(); return; }
    mobHauteur('haut'); showSub(n);
  }
  function mobHauteur(h) { $('#panel').classList.toggle('haut', h === 'haut'); $('#panel').style.height = ''; }

  var MENU_M = [
    ['Nouveau', [
      { t: 'Itinéraire', i: 'route', s: 'À pied, par les chemins ou à la boussole', a: function () { projAutosave(); newProject('route'); } },
      { t: 'Grand jeu', i: 'flag', s: 'Équipes, bases, zones et légende', a: function () { projAutosave(); newProject('game'); } },
      { t: 'Ouvrir un fichier', i: 'upload', s: 'GPX, KML, PDF ou page ScoutMap', a: function () { $('#file-gpx').click(); } }]],
    ['Travail en cours', [
      { t: 'Imprimer ou créer un PDF', i: 'printer', v: 1, a: function () { openPdf(); } },
      { t: 'Survoler le parcours et le filmer', i: 'play', v: 1, si: function () { return !!currentProfile && S.mode !== 'game'; }, a: mobSim },
      { t: 'Exporter la trace GPX', i: 'export', v: 1, si: function () { return S.mode !== 'game'; }, a: function () { openExport(); } },
      { t: 'Enregistrer une page à partager', i: 'download', a: function () { exportHtml(); } }]],
    ['Carte', [
      { t: 'Ciel et météo', i: 'cloud', v: 1, s: 'Le soleil, les nuages et le vent, à l’heure voulue', a: function () { SMCiel.ouvrir(); } },
      { t: 'Cartes hors connexion', i: 'download', v: 1, s: 'Garder une zone pour la marche sans réseau', a: function () { togglePop('off-pop', true); } },
      { t: 'Échelle de la carte', i: 'ruler', v: 1, a: function () { togglePop('scale-pop', true); } }]],
    ['Application', [
      { t: 'Accueil et astuces', i: 'home', s: 'Tous vos travaux et des mini-tutoriels', a: function () { showHome(true); } },
      { t: 'Messages et alertes', i: 'bell', n: function () { return Object.keys(NOTES).length; }, a: function () { showSub('notif'); } },
      { t: 'Réglages', i: 'gear', a: function () { $('#rail-settings').click(); } },
      { t: 'Tutoriels vidéo', i: 'help', a: function () { openTuto(); } },
      { t: 'Installer l’application', i: 'download', v: 1, si: function () { return !window.SCOUTMAP_ANDROID && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone; }, a: function () { SM.install(); } },
      { t: 'Écrire au service informatique', i: 'edit', v: 1, a: function () { location.href = 'mailto:service-informatique@fsggb.fr?subject=ScoutMap'; } }]]
  ];
  function mobSim() { simOpen(); if (SIM.open) mobCadrer(); }
  function mobMenu() {
    var l = [];
    MB.menu.innerHTML = '<header><img src="assets/fsggb.png" alt="" width="34" height="34"><b>IGR ScoutMap</b><small>Version ' + esc(SM.appVersion) + '</small></header>' + MENU_M.map(function (g) {
      if (INVITE && !g[1].some(function (x) { return x.v; })) return '';
      return '<section><h2>' + esc(g[0]) + '</h2>' + g[1].filter(function (x) { return (!INVITE || x.v) && (!x.si || x.si()); }).map(function (x) {
        var n = x.n ? x.n() : 0; l.push(x);
        return '<button type="button" data-k="' + (l.length - 1) + '">' + ic(x.i) + '<span>' + esc(x.t) + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span>' + (n ? '<i>' + n + '</i>' : '') + '</button>';
      }).join('') + '</section>';
    }).join('');
    MB.menu._l = l; MB.menu.hidden = false; MB.menu.scrollTop = 0; mobEtat();
  }
  function mobCadrer() { var b = S.mode !== 'game' && layerBounds(S.mode); if (b && b.isValid && b.isValid() && !b.getSouthWest().equals(b.getNorthEast())) fit(b, { padding: [30, 30], maxZoom: 17, animate: false }); }   // le tracé reste visible au-dessus du volet
  function mobAction(a) {
    if (a === 'tracer') { S.panelOpen = false; if (S.mode === 'game') setAtelier('game'); else { setTool(S.rail === 'az' ? 'az' : 'route'); applyPanel(); } }
    else if (a === 'at-route' || a === 'at-game') setAtelier(a.slice(3));
    else if (a === 'terminer') setTool('pan');
    else if (a === 'chemins' || a === 'azimut') { S.route.seg = a === 'azimut' ? 'az' : 'route'; persist(); syncRbar(); updateHint(); }
    else if (a === 'details') { SUB = null; S.voir = false; montrerPane(); updateRailMode(); S.panelOpen = true; applyPanel(); updateHint(); mobCadrer(); }
    else if (a === 'alertes') showSub('notif');
    else if (a === 'partage') mobAller('share');
    else if (a === 'cadrer') { var b = layerBounds(S.mode); if (b && b.isValid && b.isValid()) fit(b, { maxZoom: 17 }); }
    else if (a === 'rues-fin') SMRues.montrer(false);
    else if (a === 'jeu-fin') SM.game.hintAction();
    else if (a === 'jeu-sup') { SM.game.deleteSel(); mobFiche(); }
    else if (a === 'jeu-style') document.body.classList.toggle('m-style');
    else if (a === 'jeu-ok') { SM.game.escape(); mobFiche(); }
  }

  // La fiche de détails : ce qui compte d'abord (chiffres, profil, points), les réglages repliés
  function mobRanger() {
    var p = $('.pane[data-pane=route]'), tete = $('.layer-head', p), act = document.createElement('div');
    act.className = 'm-act';
    act.innerHTML = [['sim', 'play', 'Survoler'], ['pdf', 'printer', 'Imprimer'], ['gpx', 'export', 'GPX'], ['inv', 'swap', 'Inverser']].map(function (x) { return '<button type="button" data-x="' + x[0] + '">' + ic(x[1]) + x[2] + '</button>'; }).join('');
    act.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ({ sim: mobSim, pdf: function () { openPdf(); }, gpx: function () { openExport(); }, inv: reverseRoute })[b.dataset.x](); });
    var suite = [$('#route-stats'), act, $('#dock')]; suite.reverse().forEach(function (e) { tete.after(e); });
  }
  (function () {   // réglages rarement utiles : repliés sous les points, sur téléphone comme sur ordinateur
    var opt = document.createElement('details'); opt.className = 'm-opt'; opt.innerHTML = '<summary>Options du parcours</summary>';
    ['#mask-field', '#route-opt', '#max-on'].forEach(function (s) { var e = $(s); opt.appendChild(s === '#route-opt' ? e.closest('.field') : s === '#max-on' ? e.closest('.group') : e); });
    $('#wps-help').after(opt);
  })();
  function mobGlisser() {   // la poignée du volet : tirer vers le haut l'agrandit, vers le bas le ferme ; une simple touche fait pareil
    var g = $('#m-poignee'), p = $('#panel'), y0 = null, h0 = 0, t0 = 0, dy = 0;
    g.addEventListener('pointerdown', function (e) { y0 = e.clientY; h0 = p.offsetHeight; t0 = e.timeStamp; dy = 0; g.setPointerCapture(e.pointerId); p.style.transition = 'none'; });
    g.addEventListener('pointermove', function (e) { if (y0 === null) return; dy = e.clientY - y0; p.style.height = Math.max(60, h0 - dy) + 'px'; });
    function fin(e) {
      if (y0 === null) return; y0 = null; p.style.transition = '';
      var haut = p.classList.contains('haut'), v = dy / Math.max(1, e.timeStamp - t0);
      if (Math.abs(dy) < 8) mobHauteur(haut ? '' : 'haut');
      else if (dy > 0 && (dy > 110 || v > 0.5)) { if (haut && dy < h0 * 0.45 && v < 1.2 && SUB !== 'library' && SUB !== 'share') mobHauteur(''); else mobCarte(); }
      else mobHauteur(dy < -40 || haut ? 'haut' : '');
      setTimeout(drawProfile, 220);
    }
    g.addEventListener('pointerup', fin); g.addEventListener('pointercancel', fin);
  }
  function mobInit() {
    document.body.classList.toggle('mob', MOB());
    if (!MOB()) { if (MB) { $('.bl').prepend($('#layer-btn')); MB.menu.hidden = true; $('#q').placeholder = MB.ph; } return; }
    if (!MB) {
      MB = { ph: $('#q').placeholder };
      MB.nav = document.createElement('nav'); MB.nav.id = 'mnav'; MB.nav.setAttribute('aria-label', 'Navigation');
      MB.nav.innerHTML = [['carte', 'map', 'Carte'], ['library', 'route', 'Mes tracés'], ['share', 'people', 'Partage'], ['menu', 'menu', 'Menu']].filter(function (x) { return !INVITE || x[0] !== 'library'; }).map(function (x) { return '<button type="button" data-n="' + x[0] + '">' + ic(x[1]) + '<span>' + x[2] + '</span></button>'; }).join('');
      MB.fiche = document.createElement('section'); MB.fiche.id = 'mfiche'; MB.fiche.setAttribute('aria-label', 'Travail en cours');
      MB.menu = document.createElement('div'); MB.menu.id = 'mmenu'; MB.menu.hidden = true;
      MB.voile = document.createElement('div'); MB.voile.id = 'mvoile';
      [MB.fiche, MB.menu, MB.nav].forEach(function (e) { document.body.appendChild(e); }); $('#mapwrap').appendChild(MB.voile);
      $('.pane[data-pane=library] .pane-title').textContent = 'Mes tracés';
      var g = document.createElement('div'); g.id = 'm-poignee'; g.setAttribute('role', 'button'); g.setAttribute('aria-label', 'Agrandir, réduire ou fermer'); $('#panel').prepend(g);
      mobRanger(); mobGlisser();
      MB.nav.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && window.SMCiel) SMCiel.fermer(); if (b) mobAller(b.dataset.n); });
      MB.fiche.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) mobAction(b.dataset.m); });
      MB.menu.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; var x = MB.menu._l[+b.dataset.k]; mobCarte(); x.a(); mobEtat(); });
      MB.voile.addEventListener('click', function () { closePops(); });
      var vu = new MutationObserver(mobEtat); ['#layer-pop', '#scale-pop', '#off-pop'].forEach(function (s) { vu.observe($(s), { attributes: true, attributeFilter: ['hidden'] }); });
      // messages non lus et personnes connectées : mêmes compteurs que sur ordinateur
      var pb = $('[data-n=share]', MB.nav), copie = function () { var m = $('#share-badge'), c = $('#share-count'), x = m && !m.hidden ? m : c && !c.hidden ? c : null, i = $('i', pb); if (x && x.textContent) { if (!i) { i = document.createElement('i'); pb.appendChild(i); } i.textContent = x.textContent; i.className = x === c ? 'vert' : ''; } else if (i) i.remove(); };
      ['#share-badge', '#share-count'].forEach(function (s) { if ($(s)) new MutationObserver(copie).observe($(s), { attributes: true, childList: true, characterData: true, subtree: true }); });
      if (window.ResizeObserver) new ResizeObserver(function () { document.body.style.setProperty('--mf', MB.fiche.offsetHeight + 'px'); }).observe(MB.fiche);
    }
    $('.zoomctl').prepend($('#layer-btn')); $('#q').placeholder = 'Rechercher un lieu';
    S.dockOpen = true; S.panelOpen = false; SUB = null; setTool('pan'); applyDock(); applyPanel(); mobFiche();
    if (INVITE) mobAller('share');   // l'invité commence par dire qui il est
  }
  (function () { var mq = window.matchMedia && matchMedia(MQ_TEL); if (mq && mq.addEventListener) mq.addEventListener('change', mobInit); mobInit(); })();
  /* ==== src/app/17-liens-api.js : liens d'action (?lieu=, ?itineraire=…), API interne window.SM (utilisée par les autres fichiers js/), fermeture de l'application ==== */
  // ---------- Liens d'action : la carte se prépare depuis l'adresse (utilisé par ChatGDB et par n'importe quel lien) ----------
  // ?lieu=Lyon | ?centre=45.76,4.83&zoom=12 | ?fond=ortho | ?couches=contour,hiking
  // ?itineraire=Lyon|Villeurbanne|45.7,4.9&boucle=1&titre=Sortie
  // Raccourcis de l'application installée (manifest.webmanifest) : ?nouveau=route|az|game · ?ouvrir=horsconnexion|bibliotheque
  (function appShortcuts() {
    var P; try { P = new URLSearchParams(location.search); } catch (e) { return; }
    var nv = P.get('nouveau'), ov = P.get('ouvrir');
    if (!nv && !ov) return;
    setTimeout(function () {
      if (nv && TYPES.indexOf(nv) >= 0) newProject(nv);
      else if (ov === 'horsconnexion') { if (window.SM && SM.settings) SM.settings.open('offline'); }
      else if (ov === 'bibliotheque') { showHome(false); if (!S.mode) setRail('route'); showSub('library'); }
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignoré */ }
    }, 300);
  })();
  // Application installée sur ordinateur : un fichier .gpx, .kml ou un PDF ScoutMap ouvert « avec ScoutMap » arrive ici
  if ('launchQueue' in window && window.launchQueue && launchQueue.setConsumer) {
    launchQueue.setConsumer(function (params) {
      if (!params || !params.files || !params.files.length) return;
      Promise.all(params.files.map(function (h) { return h.getFile(); })).then(function (fs) { openFiles(fs); }).catch(function () { toast('Ouverture du fichier impossible.'); });
    });
  }
  (function urlActions() {
    var P; try { P = new URLSearchParams(location.search); } catch (e) { return; }
    if (!['lieu', 'centre', 'fond', 'couches', 'itineraire'].some(function (k) { return P.has(k); })) return;
    showHome(false);
    var num = function (x) { var n = parseFloat(x); return isFinite(n) ? n : null; };
    var coordOf = function (t) { var m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ;]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(t || ''); if (!m) return null; var a = +m[1], b = +m[2]; return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null; };
    var geocode = function (q) {
      var c = coordOf(q); if (c) return Promise.resolve({ lat: c[0], lon: c[1], name: '' });
      return geoSearch(q.slice(0, 120), 1).then(function (fs) {
        var f = fs[0]; if (!f || !f.geometry || !f.geometry.coordinates) return null;
        var pr = f.properties || {}; return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: String(pr.toponym || pr.name || pr.label || q).slice(0, 80) };
      }).catch(function () { return null; });
    };
    var base = P.get('fond'); if (base && BASES && BASES.indexOf && BASES.indexOf(base) >= 0) S.base = base;
    else if (base && ['plan', 'ortho', 'otm', 'osm', 'osmfr', 'cyclosm', 'etat'].indexOf(base) >= 0) S.base = base;
    if (P.has('couches')) { var on = P.get('couches').split(','); OVERS.forEach(function (k) { S.ov[k] = on.indexOf(k) >= 0; }); }
    applyLayers();
    var z = num(P.get('zoom')), c0 = coordOf(P.get('centre'));
    if (c0) map.setView(c0, Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), z == null ? 12 : z)), { animate: false });
    var lieu = (P.get('lieu') || '').trim();
    if (lieu) geocode(lieu).then(function (g) {
      if (!g) { toast('Lieu introuvable : ' + lieu); return; }
      showHome(false);
      map.setView([g.lat, g.lon], Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), z == null ? 14 : z)), { animate: false });
      gSearch.clearLayers(); L.marker([g.lat, g.lon], { icon: pin('⌖', 'search') }).addTo(gSearch);
      actionPopup(L.latLng(g.lat, g.lon), g.name || lieu, g.name ? g.name : undefined);
    });
    var it = (P.get('itineraire') || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 12);
    if (it.length >= 2) Promise.all(it.map(geocode)).then(function (gs) {
      var ok = gs.map(function (g, i) { return g ? { lat: g.lat, lon: g.lon, name: coordOf(it[i]) ? undefined : it[i].slice(0, 80) } : null; }).filter(Boolean);
      if (ok.length < 2) { toast('Itinéraire impossible : lieux introuvables.'); return; }
      startType('route');
      S.route.wps = ok.map(function (o) { if (!o.name) delete o.name; return o; });
      S.route.loop = P.get('boucle') === '1';
      var t = (P.get('titre') || '').trim().slice(0, 80); if (t) { S.name = t; $('#proj-name').value = t; }
      syncRouteUi(); renderRouteMarkers(); computeRoute(); fillPlaces(S.route); persist();
      fit(L.latLngBounds(ok.map(function (o) { return [o.lat, o.lon]; })), { padding: [70, 70], maxZoom: 15 });
    });
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
  })();

  loadDates();

  // API interne pour doc.js
  window.SM_test = { bestBlockOrder: bestBlockOrder, blocksOf: blocksOf };
  window.SM = {
    volTelephone: function () { volTelephone(!VOL.sansTel); },
    occupe: function () {   // l'application Android attend que ce soit faux pour se mettre à jour
      var a = document.activeElement;
      return !!((window.SMCiel && SMCiel.ouvert()) || (SM.live && SM.live.active()) || (SM.offBusy && SM.offBusy()) || !$('#recbar').hidden || $('#locate').classList.contains('on') || document.querySelector('dialog[open]') || document.body.classList.contains('doc-open') || document.getElementById('gwz') || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)));
    },
    traceSig: traceSig, isMobile: isMobile, mobRetour: function () { if (!MOB() || !MB) return null; if (mobCarte()) return true; if (RT.tool !== 'pan') { setTool('pan'); return true; } return false; }, closePanel: function () { S.panelOpen = false; applyPanel(); persist(); }, ntfStow: ntfStow, DEF: DEF, DEF_BASE: DEF_BASE, saveDefaults: saveDefaults, forceUpdate: forceUpdate, appVersion: '4.5.1', baseThumb: thumbUrl, build: SITE_V,
    openFiles: openFiles, renderHome: renderHome, applyLayers: applyLayers, loadProject: loadProject, ensureAnchor: ensureAnchor, renderRouteMarkers: renderRouteMarkers, hikeDraw: hikeDraw, hikeFailed: function () { return false; },
    openOffline: function () { showHome(false); togglePop('off-pop', true); },
    redessiner: redessiner, tirage: tirage, layerDate: layerDate, ovOn: ovOn, drawDirects: drawDirects, walkSecs: walkSecs, persist: persist, waterDraw: waterDraw, eauAutour: eauAutour, srcUrl: srcUrl, scan25Tuile: scan25Tuile, setTool: setTool, toolNow: function () { return RT.tool; }, updateHint: updateHint, 
    placeName: placeFor, lignes: sources,
    showSub: showSub, closePops: closePops, mobCarte: function () { if (MB) mobCarte(); }, subOpen: function () { return SUB; }, version: SITE_V,
    S: S, RT: RT, G: G, map: map, esc: esc, ic: ic, sp: sp, toast: toast, ll: ll, pin: pin, tile: tile, LAYERS: LAYERS, SCALES: SCALES,
    profileFor: profileFor, lineKey: lineKey, renderProfileSvg: renderProfileSvg, stepText: stepText, stepMeta: stepMeta, stepName: stepName,
    loopOf: loopOf, effOf: effOf, lblOf: lblOf, clsOf: clsOf, titleOf: titleOf, nameOf: nameOf, azParams: azParams, azClosedOf: azClosedOf,
    layersList: layersList, fillPlaces: fillPlaces, scaleAt: scaleAt, zoomFor: zoomFor, curScale: curScale, niceScale: niceScale, fileName: fileName,
    setEditLock: function (on) {
      EDITLOCK = !!on; document.body.classList.toggle('live-locked', EDITLOCK);
      if (EDITLOCK) { setTool('pan'); select(null); }
      renderRouteMarkers(); renderAz();
    },
    // mention « Partage » : le travail partagé reste dans la bibliothèque du navigateur ; son identifiant est stable pour ne pas se dupliquer
    markShared: function (info) {
      var h = 0; for (var i = 0; i < info.room.length; i++) h = (h * 31 + info.room.charCodeAt(i)) >>> 0;
      if (info.role !== 'chef') info.pid = 7e12 + h;
      S.partage = info; if (info.pid) S.pid = info.pid;
      projAutosave(); if (SUB === 'library') renderMyLayers();
    },
    applyPointStyle: applyPointStyle, maskFor: maskFor,
    applyShared: applyShared, saveWork: function () { if (!VIEWER) projAutosave(); },
    wantOff: wantOff, openPdf: null, projLinkFor: projLinkFor, projLink: projLink, selected: function () { return []; },
    persist: persist, gGame: gGame, select: select, renderStored: renderStored, renderLayerList: renderLayerList, showCtx: showCtx, hideCtx: hideCtx,
    copyCoords: copyCoords, openDlg: openDlg, fit: fit, undoAction: undoAction, redoAction: redoAction, nid: nid, setMode: setMode, setRail: setRail, activate: activate,
    removeLayer: removeLayer, layerBounds: layerBounds, showHome: showHome, accueil: accOuvert, atelier: atelier, setAtelier: setAtelier, plein: plein, setPlein: setPlein, fermerAteliers: fermerAteliers, ensureVisible: ensureVisible, applyVis: applyVis, BASES: BASES
  };
  if (SM.game && SM.game.render) SM.game.render();
})();
