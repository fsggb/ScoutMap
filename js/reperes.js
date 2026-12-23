'use strict';
/* Sommets et cols que l'on voit d'un endroit : noms de la BD TOPO de l'IGN (libre), triés par importance.
   Un sommet n'est nommé que si aucune montagne ne le cache, d'après les altitudes déjà chargées par js/ciel3d.js. */
(function (racine) {
  var RAD = Math.PI / 180, R = 6371000, COURBE = 0.87 / (2 * R), garde = {};
  function adresse(lat, lon, dl, filtre, n) {
    var k = dl / Math.cos(lat * RAD), q = 'BBOX(geometrie,' + [lat - dl, lon - k, lat + dl, lon + k].map(function (v) { return v.toFixed(2); }).join() + ") AND nature IN ('Sommet','Pic','Col')" + filtre;
    return 'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:detail_orographique&OUTPUTFORMAT=application/json&PROPERTYNAME=geometrie,toponyme,importance,nature&SORTBY=importance&COUNT=' + n + '&CQL_FILTER=' + encodeURIComponent(q);
  }
  function lire(j) {
    return (j && j.features || []).map(function (f) { var c = f.geometry && f.geometry.coordinates, p = f.properties || {}; while (c && Array.isArray(c[0])) c = c[0]; return c && p.toponyme && { nom: String(p.toponyme), imp: +p.importance || 6, col: p.nature === 'Col', lat: c[1], lon: c[0] }; }).filter(Boolean);
  }
  // Les grands sommets jusqu'à 45 km, tous ceux des environs. Le lieu envoyé est arrondi au kilomètre.
  function demander(lat, lon) {
    lat = Math.round(lat * 100) / 100; lon = Math.round(lon * 100) / 100; var cle = lat + '/' + lon; if (garde[cle]) return garde[cle];
    function prendre(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then(lire); }
    var p = garde[cle] = Promise.all([prendre(adresse(lat, lon, 0.4, " AND importance IN ('1','2','3')", 500)), prendre(adresse(lat, lon, 0.09, '', 300)).catch(function () { return []; })]).then(function (l) {
      var vu = {}; return l[0].concat(l[1]).filter(function (s) { var c = s.nom + s.lat.toFixed(3) + s.lon.toFixed(3); return vu[c] ? false : vu[c] = true; });
    });
    p.catch(function () { delete garde[cle]; }); return p;
  }
  function versXY(o, p) { return [((p.lon - o.lon + 540) % 360 - 180) * RAD * Math.cos(o.lat * RAD) * R, (p.lat - o.lat) * RAD * R]; }
  // en(x, y) : altitude du sol à x mètres vers l'est et y vers le nord ; oeil : { lat, lon, alt }
  function visibles(liste, oeil, en) {
    return liste.map(function (s) {
      var q = versXY(oeil, s), d = Math.hypot(q[0], q[1]); if (d < 150 || d > 55000 || s.col && d > 12000) return null;
      var pas = d > 12000 ? 250 : 60, z = -1e9, i, j; for (i = -1; i <= 1; i++) for (j = -1; j <= 1; j++) z = Math.max(z, en(q[0] + i * pas, q[1] + j * pas));   // la position donnée par la carte est à quelques dizaines de mètres près
      z -= d * d * COURBE; var a = (z - oeil.alt) / d, marge = d > 12000 ? 0.006 : 0.004;
      for (var t = 60; t < d - Math.max(300, d * 0.04); t *= 1.025) if ((en(q[0] * t / d, q[1] * t / d) - t * t * COURBE - oeil.alt) / t > a + marge) return null;
      return { nom: s.nom, imp: s.imp, col: s.col, dist: d, cap: (Math.atan2(q[0], q[1]) / RAD + 360) % 360, haut: Math.atan(a) / RAD };
    }).filter(Boolean).sort(function (x, y) { return x.imp - y.imp || x.dist - y.dist; });
  }
  // Champ vertical (degrés) d'une image de caméra affichée en plein cadre ; long : champ du grand côté de l'image
  function champ(vl, vh, l, h, long) { var f = Math.max(vl, vh) / 2 / Math.tan(long * RAD / 2) * Math.max(l / vl, h / vh); return 2 * Math.atan(h / 2 / f) / RAD; }
  var api = { demander: demander, lire: lire, versXY: versXY, visibles: visibles, champ: champ };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMReperes = api;
})(typeof window !== 'undefined' ? window : this);
