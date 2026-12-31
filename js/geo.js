/* ScoutMap : géométrie, projections, GPX. Aucune dépendance au DOM de l'application. */
(function (global) {
  'use strict';
  var R = 6371008.8;
  var rad = function (d) { return d * Math.PI / 180; };
  var deg = function (r) { return r * 180 / Math.PI; };

  proj4.defs('EPSG:2154', '+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs');

  // Les points sont des paires [lat, lon].
  function haversine(a, b) {
    var p1 = rad(a[0]), p2 = rad(b[0]);
    var dp = p2 - p1, dl = rad(b[1] - a[1]);
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function bearing(a, b) {
    var p1 = rad(a[0]), p2 = rad(b[0]), dl = rad(b[1] - a[1]);
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }
  function destination(a, brg, dist) {
    var p1 = rad(a[0]), l1 = rad(a[1]), t = rad(brg), d = dist / R;
    var p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t));
    var l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [deg(p2), ((deg(l2) + 540) % 360) - 180];
  }
  function cumDist(line) {
    var out = [0];
    for (var i = 1; i < line.length; i++) out.push(out[i - 1] + haversine(line[i - 1], line[i]));
    return out;
  }
  function pathLength(line) { var c = cumDist(line); return c.length ? c[c.length - 1] : 0; }

  // Rééchantillonne une ligne en n points régulièrement espacés (distance cumulée d).
  function resample(line, n) {
    var cum = cumDist(line), total = cum[cum.length - 1];
    if (line.length < 2 || total === 0) return line.map(function (p, i) { return { lat: p[0], lon: p[1], d: cum[i] || 0 }; });
    n = Math.max(2, Math.min(n, 400));
    var out = [], j = 0;
    for (var k = 0; k < n; k++) {
      var d = total * k / (n - 1);
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      var seg = cum[j + 1] - cum[j], t = seg > 0 ? (d - cum[j]) / seg : 0;
      out.push({
        lat: line[j][0] + (line[j + 1][0] - line[j][0]) * t,
        lon: line[j][1] + (line[j + 1][1] - line[j][1]) * t,
        d: d
      });
    }
    return out;
  }

  // Surface plane en Lambert-93 (m²) ; repli sphérique hors de France.
  function areaM2(pts) {
    if (pts.length < 3) return 0;
    var xy = pts.map(function (p) { return proj4('EPSG:4326', 'EPSG:2154', [p[1], p[0]]); });
    var s = 0;
    for (var i = 0; i < xy.length; i++) {
      var a = xy[i], b = xy[(i + 1) % xy.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) / 2;
  }

  function utmZone(lon) { return Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1)); }
  function sp(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function dms(v, pos, neg) {
    var h = v >= 0 ? pos : neg; v = Math.abs(v);
    var t = Math.round(v * 36000), d = Math.floor(t / 36000), m = Math.floor(t % 36000 / 600), s = t % 600 / 10;   // arrondi d'abord : jamais « 60,0″ »
    return d + '° ' + (m < 10 ? '0' : '') + m + '′ ' + (s < 10 ? '0' : '') + s.toFixed(1) + '″ ' + h;
  }
  function formatCoord(fmt, lat, lon) {
    try {
      if (fmt === 'dms') return dms(lat, 'N', 'S') + '  ' + dms(lon, 'E', 'O');
      if (fmt === 'l93') {
        var p = proj4('EPSG:4326', 'EPSG:2154', [lon, lat]);
        return 'X ' + sp(p[0]) + ' m   Y ' + sp(p[1]) + ' m';
      }
      if (fmt === 'utm') {
        var z = utmZone(lon), south = lat < 0;
        var q = proj4('EPSG:4326', '+proj=utm +zone=' + z + (south ? ' +south' : '') + ' +datum=WGS84 +units=m +no_defs', [lon, lat]);
        return z + (lat >= 0 ? 'N' : 'S') + '  E ' + sp(q[0]) + '  N ' + sp(q[1]);
      }
    } catch (e) { /* repli ci-dessous */ }
    return lat.toFixed(5) + ', ' + lon.toFixed(5);
  }

  // ----- Azimuts : unités et références -----
  var UNITS = {
    deg: { full: 360, label: '°', dec: 1 },
    grd: { full: 400, label: ' gr', dec: 1 },
    mil: { full: 6400, label: ' mil', dec: 0 }
  };
  function trueToUnit(trueDeg, unit, ref, decl) {
    var d = ref === 'mag' ? trueDeg - decl : trueDeg;
    d = ((d % 360) + 360) % 360;
    return d / 360 * UNITS[unit].full;
  }
  function unitToTrue(value, unit, ref, decl) {
    var d = value / UNITS[unit].full * 360;
    if (ref === 'mag') d += decl;
    return ((d % 360) + 360) % 360;
  }
  /* Déclinaison magnétique estimée (degrés, positive vers l'est), pour lire les azimuts à la boussole sans réglage.
     Modèle simple ajusté sur la France métropolitaine en 2026 (environ 0° à la pointe de Bretagne, +2° à Paris, +3,5° en Alsace
     et sur la Côte d'Azur), avec la dérive annuelle (+0,17° par an). Précision de l'ordre du degré en France : c'est moins
     que l'erreur de lecture d'une boussole de randonnée. Hors de France, la valeur reste indicative. */
  function declination(lat, lon, when) {
    var y = (when instanceof Date ? when : new Date()).getFullYear() + (when instanceof Date ? when : new Date()).getMonth() / 12;
    var d = 2.0 + 0.30 * (lon - 2.35) + 0.17 * (y - 2026);
    return Math.max(-15, Math.min(15, d));
  }
  // azimut magnétique (degrés entiers, 0 à 359) d'un tronçon a → b, et son contre-azimut
  function magAz(a, b) {
    var t = bearing(a, b), dc = declination((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    var m = Math.round((t - dc + 720) % 360) % 360;
    return { az: m, back: (m + 180) % 360, dist: haversine(a, b), decl: dc };
  }
  // point atteint depuis a en suivant un azimut magnétique (degrés) sur une distance (m)
  function fromMagAz(a, az, dist) { return destination(a, (az + declination(a[0], a[1]) + 360) % 360, dist); }
  /* Lever et coucher du soleil (algorithme astronomique classique, précision de l'ordre de la minute), en heure locale de la France
     (heure d'été du dernier dimanche de mars au dernier dimanche d'octobre). Renvoie des minutes depuis minuit, ou null (soleil jamais levé / couché). */
  function sunTimes(lat, lon, date) {
    var d = date instanceof Date ? date : new Date(date || Date.now());
    var Y = d.getFullYear(), M = d.getMonth() + 1, D = d.getDate();
    var N = Math.floor(275 * M / 9) - Math.floor((M + 9) / 12) * (1 + Math.floor((Y - 4 * Math.floor(Y / 4) + 2) / 3)) + D - 30, rad = Math.PI / 180;
    function calc(rising) {
      var lng = lon / 15, t = N + ((rising ? 6 : 18) - lng) / 24, Mm = 0.9856 * t - 3.289;
      var L = Mm + 1.916 * Math.sin(Mm * rad) + 0.02 * Math.sin(2 * Mm * rad) + 282.634; L = (L % 360 + 360) % 360;
      var RA = Math.atan(0.91764 * Math.tan(L * rad)) / rad; RA = (RA % 360 + 360) % 360; RA += Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90; RA /= 15;
      var sd = 0.39782 * Math.sin(L * rad), cd = Math.cos(Math.asin(sd)), cH = (Math.cos(90.833 * rad) - sd * Math.sin(lat * rad)) / (cd * Math.cos(lat * rad));
      if (cH > 1 || cH < -1) return null;
      var H = (rising ? 360 - Math.acos(cH) / rad : Math.acos(cH) / rad) / 15, T = H + RA - 0.06571 * t - 6.622, UT = ((T - lng) % 24 + 24) % 24;
      return UT * 60;
    }
    function lastSunday(y, m) { var x = new Date(Date.UTC(y, m + 1, 0)); return x.getUTCDate() - x.getUTCDay(); }
    var dd = Date.UTC(Y, M - 1, D), ete = dd >= Date.UTC(Y, 2, lastSunday(Y, 2)) && dd < Date.UTC(Y, 9, lastSunday(Y, 9)), off = ete ? 120 : 60;
    var a = calc(true), b = calc(false);
    return { lever: a == null ? null : Math.round((a + off) % 1440), coucher: b == null ? null : Math.round((b + off) % 1440), ete: ete };
  }
  function fmtMin(m) { if (m == null) return '—'; m = ((Math.round(m) % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ' h ' + ('0' + (m % 60)).slice(-2); }
  function fmtAz(v, unit) {
    var u = UNITS[unit], x = ((v % u.full) + u.full) % u.full;
    if (+x.toFixed(u.dec) >= u.full) x = 0;   // 359,97° s'écrit 0,0°, pas 360,0°
    return x.toFixed(u.dec) + u.label;
  }
  function fmtDist(m) { return m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 1 : 2).replace('.', ',') + ' km' : Math.round(m) + ' m'; }
  function fmtDur(s) {
    s = Math.round(s / 60);
    var h = Math.floor(s / 60), m = s % 60;
    return h ? h + ' h ' + (m < 10 ? '0' : '') + m : m + ' min';
  }
  function fmtArea(m2) {
    if (m2 >= 1e6) return (m2 / 1e6).toFixed(2).replace('.', ',') + ' km²';
    if (m2 >= 1e4) return (m2 / 1e4).toFixed(2).replace('.', ',') + ' ha';
    return Math.round(m2) + ' m²';
  }

  // ----- GPX -----
  function esc(s) { return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[<>&"']/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]; }); }
  function trkXml(name, line, ele, desc) {
    var s = '  <trk><name>' + esc(name) + '</name>' + (desc ? '<desc>' + esc(desc) + '</desc>' : '') + '<trkseg>\n';
    line.forEach(function (p, i) {
      s += '    <trkpt lat="' + p[0].toFixed(6) + '" lon="' + p[1].toFixed(6) + '">' +
        (ele && ele[i] != null ? '<ele>' + ele[i].toFixed(1) + '</ele>' : '') + '</trkpt>\n';
    });
    return s + '  </trkseg></trk>\n';
  }
  function wptXml(p, name, desc) {
    return '  <wpt lat="' + p[0].toFixed(6) + '" lon="' + p[1].toFixed(6) + '"><name>' + esc(name) + '</name>' +
      (desc ? '<desc>' + esc(desc) + '</desc>' : '') + '</wpt>\n';
  }
  function gpxDoc(body, name) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="ScoutMap FSGGB" xmlns="http://www.topografix.com/GPX/1/1">\n' +
      '  <metadata><name>' + esc(name) + '</name><time>' + new Date().toISOString() + '</time></metadata>\n' + body + '</gpx>\n';
  }
  // ----- Données venues d'ailleurs (fichier, lien, partage, travail enregistré) -----
  // Point [lat, lon] utilisable, ou null.
  function pointOk(a, b) { var la = a == null || a === '' ? NaN : +a, lo = b == null || b === '' ? NaN : +b; return isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [la, lo] : null; }
  function ligneOk(l) {
    return (Array.isArray(l) ? l : []).map(function (p) { var q = Array.isArray(p) ? pointOk(p[0], p[1]) : null; return q && p.length > 2 ? q.concat(p.slice(2)) : q; }).filter(Boolean);
  }
  // Rend un travail sûr avant de l'ouvrir : seuls les vrais textes gardent leurs guillemets et chevrons (ils sont échappés à l'affichage),
  // les couleurs sont de vraies couleurs, et les points illisibles sont retirés. Sans cela, un lien piégé exécutait un script,
  // et un fichier abîmé empêchait l'application de redémarrer.
  var TEXTES = { name: 1, text: 1, enigme: 1, reponse: 1, code: 1, patrouille: 1 };
  var COULEUR = /^(#[0-9a-f]{3,8}|[a-z]{1,20}|(rgb|hsl)a?\([\d.,%\s\/]+\))$/i;
  function sansPiege(v, k, n) {
    if (typeof v === 'string') {
      if (TEXTES[k] === 1) return v;
      if (/colou?r|stroke|^fill$|^tc$/i.test(k) && v && !COULEUR.test(v)) return '#b4232c';
      return v.replace(/[<>"`]/g, '').replace(/'/g, '’');
    }
    if (!v || typeof v !== 'object' || n > 40) return typeof v === 'object' ? null : v;
    if (Array.isArray(v)) return v.map(function (x) { return sansPiege(x, k, n + 1); });
    var o = {};
    Object.keys(v).forEach(function (c) { if (c !== '__proto__' && !/[<>"'`]/.test(c)) o[c] = sansPiege(v[c], c, n + 1); });
    return o;
  }
  function objet(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : null; }
  function points(l) { return (Array.isArray(l) ? l : []).filter(function (w) { var q = objet(w) && pointOk(w.lat, w.lon); if (q) { w.lat = q[0]; w.lon = q[1]; if (w.anchor && !pointOk(w.anchor.lat, w.anchor.lon)) delete w.anchor; } return !!q; }); }
  function nettoyer(brut) {
    var o = sansPiege(brut, '', 0); if (!objet(o)) return o;
    function calcul(r) {
      if (!objet(r)) return null; var l = ligneOk(r.line); if (l.length < 2) return null;
      r.line = l; ['directs', 'nat', 'portions'].forEach(function (k) { if (!Array.isArray(r[k])) r[k] = []; }); r.dist = +r.dist || pathLength(l); r.dur = +r.dur || 0; return r;
    }
    function trace(type, d) { if (type === 'route') { d.wps = points(d.wps); if (d.spots) d.spots = points(d.spots); } else d.pts = ligneOk(d.pts); return d; }
    ['route', 'az', 'meas', 'game', 'ov', 'vis', 'grid', 'gameStyle', 'partage', 'view'].forEach(function (k) { if (o[k] !== undefined && !(k === 'view' ? o[k] && typeof o[k] === 'object' : objet(o[k]))) delete o[k]; });
    if (o.route) trace('route', o.route); if (o.az) trace('az', o.az); if (o.meas) trace('meas', o.meas);
    if (o.game) o.game.shapes = (Array.isArray(o.game.shapes) ? o.game.shapes : []).filter(function (s) { if (!objet(s)) return false; var n = Array.isArray(s.pts) ? s.pts.length : -1; s.pts = ligneOk(s.pts); return n > 0 && s.pts.length === n; });
    if (o.tracks !== undefined) o.tracks = (Array.isArray(o.tracks) ? o.tracks : []).filter(function (t) {
      if (!objet(t)) return false; var n = Array.isArray(t.coords) ? t.coords.length : 0; t.coords = ligneOk(t.coords); t.wpts = points(t.wpts);
      if (!Array.isArray(t.ele) || t.coords.length !== n || t.ele.length !== n) t.ele = null; if (t.name == null) t.name = 'Trace'; if (!t.color) t.color = '#b4232c';
      return t.coords.length > 0;
    });
    if (o.layers !== undefined) o.layers = (Array.isArray(o.layers) ? o.layers : []).filter(function (l) { return objet(l) && objet(l.data); }).map(function (l) { trace(l.type, l.data); if (l.res) l.res = calcul(l.res); return l; });
    if (o.res) o.res = calcul(o.res);
    return o;
  }

  // Lecture de KML et de GeoJSON (en plus du GPX) : renvoie { tracks: [{ name, coords, ele }], wpts: [{ lat, lon, name }] }.
  function parseKml(text, fallbackName) {
    var doc = new DOMParser().parseFromString(text, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Fichier KML illisible.');
    var tracks = [], wpts = [];
    function coordsOf(el) {
      var out = [], ele = [];
      (el.textContent || '').trim().split(/\s+/).forEach(function (s) {
        var a = s.split(',').map(parseFloat); if (pointOk(a[1], a[0])) { out.push([a[1], a[0]]); ele.push(isFinite(a[2]) ? a[2] : null); }
      });
      return { c: out, e: ele };
    }
    Array.prototype.forEach.call(doc.getElementsByTagName('Placemark'), function (pm) {
      var n = pm.getElementsByTagName('name')[0], name = n ? n.textContent.trim() : '';
      Array.prototype.forEach.call(pm.getElementsByTagName('LineString'), function (ls) {
        var r = coordsOf(ls.getElementsByTagName('coordinates')[0] || ls); if (r.c.length > 1) tracks.push({ name: name || fallbackName || 'Trace', coords: r.c, ele: r.e.every(function (v) { return v != null; }) ? r.e : null });
      });
      Array.prototype.forEach.call(pm.getElementsByTagName('LinearRing'), function (ls) {   // zones : leur contour
        var r = coordsOf(ls.getElementsByTagName('coordinates')[0] || ls); if (r.c.length > 1) tracks.push({ name: name || fallbackName || 'Zone', coords: r.c, ele: null });
      });
      Array.prototype.forEach.call(pm.getElementsByTagNameNS('*', 'Track'), function (tk) {   // traces horodatées de Google Earth : « lon lat alt »
        var c = [], el = [];
        Array.prototype.forEach.call(tk.getElementsByTagNameNS('*', 'coord'), function (n) { var a = n.textContent.trim().split(/\s+/).map(parseFloat); if (pointOk(a[1], a[0])) { c.push([a[1], a[0]]); el.push(isFinite(a[2]) ? a[2] : null); } });
        if (c.length > 1) tracks.push({ name: name || fallbackName || 'Trace', coords: c, ele: el.every(function (v) { return v != null; }) ? el : null });
      });
      Array.prototype.forEach.call(pm.getElementsByTagName('Point'), function (pt) {
        var r = coordsOf(pt.getElementsByTagName('coordinates')[0] || pt); if (r.c.length) wpts.push({ lat: r.c[0][0], lon: r.c[0][1], name: name });
      });
    });
    return { tracks: tracks, wpts: wpts };
  }
  function parseGeoJson(text, fallbackName) {
    var j; try { j = JSON.parse(text); } catch (e) { throw new Error('Fichier GeoJSON illisible.'); }
    var tracks = [], wpts = [];
    var lu = 0;
    // [lon, lat], ou mètres Lambert 93 (fichiers de l'IGN et des mairies) ; sinon le point est ignoré
    function pt(p) {
      if (!Array.isArray(p) || p.length < 2) return null; lu++;
      var q = pointOk(p[1], p[0]); if (q) return q;
      if (+p[0] > 50000 && +p[0] < 1300000 && +p[1] > 6000000 && +p[1] < 7200000) { try { var w = proj4('EPSG:2154', 'EPSG:4326', [+p[0], +p[1]]); return pointOk(w[1], w[0]); } catch (e) { return null; } }
      return null;
    }
    function line(cs, name) { var c = (Array.isArray(cs) ? cs : []).map(pt).filter(Boolean); if (c.length > 1) tracks.push({ name: name || fallbackName || 'Trace', coords: c, ele: null }); }
    function geom(g, name) {
      if (!g) return;
      if (g.type === 'LineString') line(g.coordinates, name);
      else if (g.type === 'MultiLineString') g.coordinates.forEach(function (l) { line(l, name); });
      else if (g.type === 'Polygon') g.coordinates.forEach(function (l) { line(l, name); });
      else if (g.type === 'MultiPolygon') g.coordinates.forEach(function (pl) { pl.forEach(function (l) { line(l, name); }); });
      else if (g.type === 'Point') { var q = pt(g.coordinates); if (q) wpts.push({ lat: q[0], lon: q[1], name: name || '' }); }
      else if (g.type === 'MultiPoint') g.coordinates.forEach(function (p) { var q = pt(p); if (q) wpts.push({ lat: q[0], lon: q[1], name: name || '' }); });
      else if (g.type === 'GeometryCollection') (g.geometries || []).forEach(function (x) { geom(x, name); });
    }
    if (!j || typeof j !== 'object') throw new Error('Fichier GeoJSON illisible.');
    (j.type === 'FeatureCollection' ? (j.features || []).filter(Boolean) : j.type === 'Feature' ? [j] : [{ geometry: j, properties: {} }]).forEach(function (f) {
      var pr = f.properties || {}; geom(f.geometry, String(pr.name || pr.nom || pr.title || ''));
    });
    if (lu && !tracks.length && !wpts.length) throw new Error('Les coordonnées de ce fichier sont illisibles : enregistrez-le en degrés (WGS 84).');
    return { tracks: tracks, wpts: wpts };
  }

  function parseGpx(text, fallbackName) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Fichier GPX illisible.');
    var tracks = [], wpts = [];
    function pts(root, tag) {
      var out = [], ele = [], hasEle = false;
      root.querySelectorAll(tag).forEach(function (n) {
        var la = parseFloat(n.getAttribute('lat')), lo = parseFloat(n.getAttribute('lon'));
        if (!pointOk(la, lo)) return;
        out.push([la, lo]);
        var e = n.querySelector('ele'), z = e ? parseFloat(e.textContent) : NaN;
        ele.push(isNaN(z) ? null : z); if (!isNaN(z)) hasEle = true;
      });
      return { line: out, ele: hasEle ? ele : null };
    }
    function nm(el, d) { var n = el.querySelector(':scope > name'); return n && n.textContent.trim() ? n.textContent.trim() : d; }
    doc.querySelectorAll('trk').forEach(function (t, i) {
      var p = pts(t, 'trkpt');
      if (p.line.length > 1) tracks.push({ name: nm(t, (fallbackName || 'Trace') + (i ? ' ' + (i + 1) : '')), coords: p.line, ele: p.ele });
    });
    doc.querySelectorAll('rte').forEach(function (t, i) {
      var p = pts(t, 'rtept');
      if (p.line.length > 1) tracks.push({ name: nm(t, 'Route ' + (i + 1)), coords: p.line, ele: p.ele });
    });
    doc.querySelectorAll('gpx > wpt').forEach(function (n) {
      var la = parseFloat(n.getAttribute('lat')), lo = parseFloat(n.getAttribute('lon'));
      if (pointOk(la, lo)) wpts.push({ lat: la, lon: lo, name: nm(n, '') });
    });
    return { tracks: tracks, wpts: wpts };
  }

  // ---------- zones : point dans un contour, contour allégé, parcelles réunies ----------
  function dedans(p, ring) {
    for (var c = false, i = 0, j = ring.length - 1; i < ring.length; j = i++) { var a = ring[i], b = ring[j]; if ((a[0] > p[0]) !== (b[0] > p[0]) && p[1] < (b[1] - a[1]) * (p[0] - a[0]) / (b[0] - a[0]) + a[1]) c = !c; }
    return c;
  }
  // Mètres autour d'un point de référence (assez juste pour quelques kilomètres)
  function plan(o) { var k = 111320 * Math.cos(rad(o[0])); return { m: function (p) { return [(p[1] - o[1]) * k, (p[0] - o[0]) * 110540]; }, g: function (q) { return [o[0] + q[1] / 110540, o[1] + q[0] / k]; } }; }
  function ecart(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return { d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t: t }; }
  // Enlève les points qui s'écartent de moins de « tol » mètres du tracé
  function simplifie(line, tol) {
    if (line.length < 4) return line.slice();
    var P = plan(line[0]), m = line.map(P.m), garde = {}, pile = [[0, line.length - 1]]; garde[0] = garde[line.length - 1] = 1;
    if (Math.hypot(m[0][0] - m[m.length - 1][0], m[0][1] - m[m.length - 1][1]) < 1) { var loin = 0, dl = 0; m.forEach(function (q, i) { var d = Math.hypot(q[0] - m[0][0], q[1] - m[0][1]); if (d > dl) { dl = d; loin = i; } }); garde[loin] = 1; pile = [[0, loin], [loin, line.length - 1]]; }
    while (pile.length) { var s = pile.pop(), bd = 0, bi = -1; for (var i = s[0] + 1; i < s[1]; i++) { var e = ecart(m[i], m[s[0]], m[s[1]]).d; if (e > bd) { bd = e; bi = i; } } if (bd > tol) { garde[bi] = 1; pile.push([s[0], bi], [bi, s[1]]); } }
    return line.filter(function (_, i) { return garde[i]; });
  }
  // Réunit des parcelles voisines en contours extérieurs : les limites communes disparaissent. Les trous (parcelle non choisie au milieu) sont ignorés.
  function reunir(rings) {
    rings = rings.filter(function (r) { return r.length > 3; }); if (!rings.length) return [];
    var P = plan(rings[0][0]), TOL = 0.35, S = [], cases = {};
    // sommets presque confondus : un seul (le cadastre arrondit)
    function sommet(q) { var x = Math.round(q[0] / TOL), y = Math.round(q[1] / TOL); for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var l = cases[(x + i) + ',' + (y + j)] || []; for (var k = 0; k < l.length; k++) if (Math.hypot(S[l[k]][0] - q[0], S[l[k]][1] - q[1]) < TOL) return l[k]; } S.push(q); (cases[x + ',' + y] = cases[x + ',' + y] || []).push(S.length - 1); return S.length - 1; }
    var R = rings.map(function (r) { var l = []; r.forEach(function (p) { var i = sommet(P.m(p)); if (l[l.length - 1] !== i) l.push(i); }); if (l[0] === l[l.length - 1]) l.pop(); var a = 0; l.forEach(function (i, k) { var b = S[l[(k + 1) % l.length]]; a += S[i][0] * b[1] - b[0] * S[i][1]; }); return a < 0 ? l.reverse() : l; });
    // un sommet voisin posé au milieu d'un côté coupe ce côté, puis les côtés parcourus dans les deux sens s'annulent
    var E = {};
    R.forEach(function (l) {
      l.forEach(function (i, k) {
        var j = l[(k + 1) % l.length], a = S[i], b = S[j], x0 = Math.min(a[0], b[0]) - TOL, x1 = Math.max(a[0], b[0]) + TOL, y0 = Math.min(a[1], b[1]) - TOL, y1 = Math.max(a[1], b[1]) + TOL, mil = [];
        for (var n = 0; n < S.length; n++) { var q = S[n]; if (n === i || n === j || q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1) continue; var e = ecart(q, a, b); if (e.d < TOL && e.t > 0 && e.t < 1) mil.push([e.t, n]); }
        var suite = [i].concat(mil.sort(function (u, v) { return u[0] - v[0]; }).map(function (u) { return u[1]; }), [j]);
        for (var z = 1; z < suite.length; z++) { var u = suite[z - 1], v = suite[z]; if (u === v) continue; if (E[v + '>' + u]) E[v + '>' + u]--; else E[u + '>' + v] = 1; }
      });
    });
    var sorties = {}; Object.keys(E).forEach(function (k) { if (!E[k]) return; var u = k.split('>'); (sorties[u[0]] = sorties[u[0]] || []).push(+u[1]); });
    var out = [];
    Object.keys(sorties).forEach(function (d0) {
      while (sorties[d0] && sorties[d0].length) {
        var l = [+d0], c = +d0, prec = null, garde = 0;
        do {
          var o = sorties[c]; if (!o || !o.length) { l = null; break; }
          var bi = 0; if (o.length > 1 && prec != null) { var a0 = Math.atan2(S[c][1] - S[prec][1], S[c][0] - S[prec][0]), best = 9; o.forEach(function (n, i) { var t = Math.atan2(S[n][1] - S[c][1], S[n][0] - S[c][0]) - a0; while (t <= -Math.PI) t += 2 * Math.PI; while (t > Math.PI) t -= 2 * Math.PI; if (t < best) { best = t; bi = i; } }); }
          prec = c; c = o.splice(bi, 1)[0]; l.push(c);
        } while (c !== +d0 && ++garde < 20000);
        if (!l) continue; l.pop(); var a = 0; l.forEach(function (i, k) { var b = S[l[(k + 1) % l.length]]; a += S[i][0] * b[1] - b[0] * S[i][1]; });
        if (l.length > 2 && a > 2) out.push({ a: a, l: l.map(function (i) { return P.g(S[i]); }) });
      }
    });
    return out.sort(function (x, y) { return y.a - x.a; }).map(function (x) { return x.l; });
  }

  global.Geo = {
    dedans: dedans, simplifie: simplifie, reunir: reunir,
    R: R, haversine: haversine, bearing: bearing, destination: destination, cumDist: cumDist, pathLength: pathLength,
    resample: resample, areaM2: areaM2, formatCoord: formatCoord, UNITS: UNITS, trueToUnit: trueToUnit,
    unitToTrue: unitToTrue, declination: declination, sunTimes: sunTimes, fmtMin: fmtMin, magAz: magAz, fromMagAz: fromMagAz, fmtAz: fmtAz, fmtDist: fmtDist, fmtDur: fmtDur, fmtArea: fmtArea,
    esc: esc, nettoyer: nettoyer, pointOk: pointOk, trkXml: trkXml, wptXml: wptXml, gpxDoc: gpxDoc, parseGpx: parseGpx, parseKml: parseKml, parseGeoJson: parseGeoJson
  };
})(window);
