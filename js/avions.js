'use strict';
/* Avions en vol autour d'un lieu : positions réelles reçues par adsb.lol (données libres, licence ODbL), lues par le relais du serveur de la fédération.
   Entre deux réponses, chaque avion avance tout droit à sa vitesse. Sans réseau ou sans relais : aucune erreur, simplement pas d'avions. */
(function (racine) {
  var RELAIS = 'https://scouthub.fsggb.workers.dev/avions', RAD = Math.PI / 180, R = 6371000, garde = {};
  function lire(j) { return (j && Array.isArray(j.avions) ? j.avions : []).filter(function (a) { return isFinite(a[2]) && isFinite(a[3]) && isFinite(a[4]); }).map(function (a) { return { nom: String(a[0] || ''), type: String(a[1] || ''), lat: +a[2], lon: +a[3], alt: +a[4], vit: +a[5] || 0, cap: +a[6] || 0, t: j.t - 1000 * (+a[7] || 0) }; }); }
  // Le lieu envoyé est arrondi à un demi-degré ; l'heure du serveur est ramenée à celle de l'appareil, qui peut être mal réglé
  function demander(lat, lon, large) {   // large : 460 km à la ronde au lieu de 185
    var q = '?lat=' + Math.round(lat * 2) / 2 + '&lon=' + Math.round(lon * 2) / 2 + (large ? '&large=1' : ''), g = garde[q]; if (g && Date.now() - g.t < 8000) return g.p;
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

/* Le calque « Avions en direct » : un calque comme un autre, sur la carte à plat, en relief et dans les vues au sol. En relief et au sol, chaque avion est à sa vraie hauteur. */
(function () {
  if (typeof window === 'undefined' || !window.SM || !SM.map) return;
  var RAD = Math.PI / 180, map = SM.map, liste = null, actif = false, tCharge = 0, tBouge = 0, image = 0, echecs = 0, dernier = null, boite = document.createElement('div');
  boite.id = 'vols'; document.getElementById('mapwrap').appendChild(boite);
  var AVION = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5c1 0 1.7 1.3 1.7 3.2v4.1l8.3 5v2.1l-8.3-2.5v4.5l2.6 1.9v1.7L12 20.4l-4.3 1.1v-1.7l2.6-1.9v-4.5L2 15.9v-2.1l8.3-5V4.7c0-1.9.7-3.2 1.7-3.2z"/></svg>';
  // Ce qu'on regarde en ce moment : où poser les avions, et comment passer d'une position à un point de l'écran
  function vue() {
    var c = window.SMCiel && SMCiel.etat(), w = boite.clientWidth, h = boite.clientHeight;
    if (c && (c.mode === 'rue' || Math.abs(c.t - Date.now()) > 20 * 60000)) return null;   // photo d'un autre jour, ou autre heure que maintenant
    if (c && c.mode === 'regard') { var o = { lat: c.ll.lat, lon: c.ll.lng, alt: (c.k.etat().sol || 0) + (c.k.lire().alt || 2) }; return { hote: c.q('.ci-avions'), oeil: o, centre: o, sol: true, ecran: function (v) { return v.haut > 0.6 ? c.k.ecran(v.cap, v.haut) : null; } }; }
    if (window.SM3D && SM3D.actif()) {
      var g = SM3D.gl, tr = g.transform, p = tr.getCameraLngLat(), m = g.getCenter(), pente = g.getPitch() * RAD, cap = g.getBearing() * RAD, ty = Math.tan(g.getVerticalFieldOfView() * RAD / 2), tx = ty * w / h;
      var d = tr.cameraToCenterDistance * 40075016.686 * Math.cos(m.lat * RAD) / (512 * Math.pow(2, g.getZoom()));   // sur le globe, la bibliothèque ne donne pas l'altitude de la caméra
      var f = [Math.sin(cap) * Math.sin(pente), Math.cos(cap) * Math.sin(pente), -Math.cos(pente)], r = [Math.cos(cap), -Math.sin(cap), 0], u = [r[1] * f[2], -r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      return { hote: boite, centre: { lat: m.lat, lon: m.lng }, oeil: { lat: p.lat, lon: p.lng, alt: (SM3D.altitude(m) || 0) + d * Math.cos(pente) }, ecran: function (v) {
        var a = v.cap * RAD, b = v.haut * RAD, q = [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)], s = function (e) { return e[0] * q[0] + e[1] * q[1] + e[2] * q[2]; }, z = s(f); return z < 0.05 ? null : [(s(r) / z / tx + 1) / 2 * w, (1 - s(u) / z / ty) / 2 * h]; } };
    }
    var k = map.getCenter().wrap(); return { hote: boite, centre: { lat: k.lat, lon: k.lng }, plan: true };
  }
  function vider() { document.querySelectorAll('.vol').forEach(function (b) { b.remove(); }); }
  function placer() {
    if (!actif || image) return; image = requestAnimationFrame(function () {
      image = 0; var v = actif && liste && vue(); if (!v || !v.hote) { vider(); return; } if (dernier !== v.hote) { vider(); dernier = v.hote; }
      var t = Date.now(), W = v.hote.clientWidth, H = v.hote.clientHeight, fort = !window.SMPuissance || SMPuissance.niveau() > 0, l = [], M = { lat: v.centre.lat, lon: v.centre.lon, alt: 0 };
      liste.forEach(function (a) {
        var ici = SMAvions.avancer(a, t), p, r, d;
        if (v.plan) { p = map.latLngToContainerPoint([ici.lat, ici.lon]); p = [p.x, p.y]; r = a.cap; d = SMAvions.vu(ici, M).dist; }
        else { var x = SMAvions.vu(ici, v.oeil); d = x.dist; p = v.ecran(x); if (!p) return; if (v.sol && d > 180000) return; var s = v.ecran(SMAvions.vu(SMAvions.avancer(a, t + 15000), v.oeil)) || p; r = Math.atan2(s[0] - p[0], p[1] - s[1]) / RAD; }
        if (p[0] > 8 && p[0] < W - 8 && p[1] > 8 && p[1] < H - 8) l.push({ a: a, d: d, p: p, r: r });
      });
      l.sort(function (x, y) { return x.d - y.d; }); l = l.slice(0, fort ? 150 : 40); var b = v.hote.children, pris = [];
      while (b.length > l.length) v.hote.lastChild.remove(); while (b.length < l.length) v.hote.insertAdjacentHTML('beforeend', '<button type="button" class="vol">' + AVION + '<span></span></button>');
      l.forEach(function (x, i) {
        var n = b[i], s = v.plan ? 24 : Math.round(Math.max(13, Math.min(30, 34 - x.d / 5000))), nom = x.a.nom || 'Avion', libre = pris.length < (fort ? 14 : 6) && !pris.some(function (q) { return Math.abs(q[0] - x.p[0]) < 78 && Math.abs(q[1] - x.p[1]) < 36; }); if (libre) pris.push(x.p);
        n.vol = x; n.style.transform = 'translate(' + x.p[0].toFixed(1) + 'px,' + x.p[1].toFixed(1) + 'px)'; n.firstChild.style.cssText = 'width:' + s + 'px;height:' + s + 'px;transform:rotate(' + x.r.toFixed(0) + 'deg)'; n.lastChild.textContent = libre ? nom : ''; n.setAttribute('aria-label', 'Avion ' + nom);
      });
    });
  }
  function charger() {
    clearTimeout(tCharge); if (!actif) return; var v = vue(); if (!v || document.hidden) { tCharge = setTimeout(charger, 2500); return; }
    if (!navigator.onLine) { liste = null; placer(); tCharge = setTimeout(charger, 5000); return; }
    SMAvions.demander(v.centre.lat, v.centre.lon, !v.sol && map.getZoom() < 9).then(function (l) { echecs = 0; if (!actif) return; liste = l; placer(); tCharge = setTimeout(charger, 12000); }, function () {
      if (!actif) return; if (++echecs === 2) { liste = null; placer(); SM.toast('Avions : le service ne répond pas pour le moment.', { kind: 'warn' }); } tCharge = setTimeout(charger, echecs < 2 ? 4000 : 60000); });
  }
  function change() {
    var on = SM.ovOn('avions'); if (on === actif) { placer(); return; } actif = on; clearInterval(tBouge);
    if (on) { if (!navigator.onLine) SM.toast('Les avions ont besoin d’Internet.', { kind: 'info' }); echecs = 0; tBouge = setInterval(function () { if (!document.hidden) placer(); }, 1000); charger(); } else { clearTimeout(tCharge); liste = null; vider(); }
  }
  document.getElementById('mapwrap').addEventListener('click', function (e) {
    var b = e.target.closest('.vol'); if (!b || !b.vol) return; e.stopPropagation(); var a = b.vol.a, m = function (n) { return Math.round(n).toLocaleString('fr-FR'); };
    SM.toast('Vol ' + (a.nom || 'sans numéro') + (a.type ? ' (' + a.type + ')' : '') + ' : ' + m(Math.round(a.alt / 50) * 50) + ' m d’altitude, ' + m(a.vit) + ' km/h, cap ' + SMMeteo.vers(a.cap) + '. Source : adsb.lol.', { kind: 'info' });
  }, true);
  map.on('move zoom resize', placer); var gl = null; map.on('smrelief', function () { if (window.SM3D && SM3D.gl && SM3D.gl !== gl) { gl = SM3D.gl; gl.on('move', placer); } placer(); });
  map.on('moveend', function () { if (actif && !liste) charger(); });
  window.SMVols = { change: change, placer: placer }; change();
})();
