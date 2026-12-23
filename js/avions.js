'use strict';
/* Avions en vol autour d'un lieu : positions réelles reçues par adsb.lol (données libres, licence ODbL), lues par le relais du serveur de la fédération.
   Entre deux réponses, chaque avion avance tout droit à sa vitesse. Sans réseau ou sans relais : aucune erreur, simplement pas d'avions. */
(function (racine) {
  var RELAIS = 'https://scouthub.fsggb.workers.dev/avions', RAD = Math.PI / 180, R = 6371000, garde = {};
  function lire(j) { return (j && Array.isArray(j.avions) ? j.avions : []).filter(function (a) { return isFinite(a[2]) && isFinite(a[3]) && isFinite(a[4]); }).map(function (a) { return { nom: String(a[0] || ''), type: String(a[1] || ''), lat: +a[2], lon: +a[3], alt: +a[4], vit: +a[5] || 0, cap: +a[6] || 0, t: j.t - 1000 * (+a[7] || 0) }; }); }
  // Le lieu envoyé est arrondi à un demi-degré ; l'heure du serveur est ramenée à celle de l'appareil, qui peut être mal réglé
  function demander(lat, lon) {
    var q = '?lat=' + Math.round(lat * 2) / 2 + '&lon=' + Math.round(lon * 2) / 2, g = garde[q]; if (g && Date.now() - g.t < 8000) return g.p;
    var c = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (c) c.abort(); }, 9000);
    var p = fetch(RELAIS + q, c ? { signal: c.signal } : {}).then(function (r) { clearTimeout(tm); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then(function (j) { j.t = Date.now() - Math.min(8000, Math.max(0, Date.now() - j.t)); return lire(j); });
    garde = {}; garde[q] = { t: Date.now(), p: p }; return p;
  }
  function avancer(a, t) { var d = a.vit / 3.6 * Math.max(0, Math.min(90, (t - a.t) / 1000)), k = d / R / RAD; return { lat: a.lat + k * Math.cos(a.cap * RAD), lon: a.lon + k * Math.sin(a.cap * RAD) / Math.cos(a.lat * RAD), alt: a.alt }; }
  // Dans quelle direction le voit-on depuis « oeil » { lat, lon, alt } ? La Terre étant ronde, un avion lointain est plus bas sur l'horizon.
  function vu(p, oeil) {
    var x = ((p.lon - oeil.lon + 540) % 360 - 180) * RAD * Math.cos((p.lat + oeil.lat) / 2 * RAD) * R, y = (p.lat - oeil.lat) * RAD * R, d = Math.hypot(x, y), z = p.alt - oeil.alt - 0.87 * d * d / (2 * R);
    return { cap: (Math.atan2(x, y) / RAD + 360) % 360, haut: Math.atan2(z, d) / RAD, dist: Math.hypot(d, z) };
  }
  var api = { demander: demander, lire: lire, avancer: avancer, vu: vu };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMAvions = api;
})(typeof window !== 'undefined' ? window : this);
