'use strict';
/* Le globe vu de loin (carte en relief, dézoomée) : le côté nuit est dans l'ombre, et le soleil, la lune (avec sa vraie phase) et les étoiles
   sont dessinés dans l'espace, à leur place du moment. Rien de tout cela n'apparaît de près. */
(function () {
  var SM = window.SM, map = SM && SM.map; if (!map || !window.SMLumiere || !window.SMMeteo) return;
  var RAD = Math.PI / 180, LOIN = 4.6, toile = null, gl = null, minute = 0, astres = null, etoiles = [], impose = null;   // impose : l'heure choisie dans la météo ; la nuit se voit alors aussi à l'échelle d'un pays
  // direction dans l'espace (x : longitude 0, y : 90° est, z : pôle nord), déduite de la position dans le ciel vue de (0, 0)
  function versAstre(a) { return [Math.sin(a.haut), Math.cos(a.haut) * Math.sin(a.cap), Math.cos(a.haut) * Math.cos(a.cap)]; }
  function lieu(lng, lat) { return [Math.cos(lat * RAD) * Math.cos(lng * RAD), Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD)]; }
  function pt(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function croix(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function comb(a, x, b, y) { return [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y]; }
  function nuit(s) {   // image du monde (Mercator) : bleu nuit là où le soleil est couché, crépuscule en dégradé
    var n = 256, c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d'), im = g.createImageData(n, n);
    for (var j = 0; j < n; j++) { var lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (j + 0.5) / n))) / RAD; for (var i = 0; i < n; i++) {
      var h = Math.asin(pt(lieu((i + 0.5) / n * 360 - 180, lat), s)) / RAD, k = Math.max(0, Math.min(1, (3 - h) / 17)), o = (j * n + i) * 4; k = k * k * (3 - 2 * k);
      im.data[o] = 4; im.data[o + 1] = 7; im.data[o + 2] = 38; im.data[o + 3] = k * (impose == null ? 205 : 165);
    } }
    g.putImageData(im, 0, 0); return c.toDataURL();
  }
  function dessiner() {
    if (!gl || !toile) return;
    var z = gl.getZoom(), vu = z < LOIN && gl === SM3D.gl; toile.hidden = !vu; gl.getContainer().classList.toggle('espace', vu); if (!vu && !(impose != null && z < 9 && gl === SM3D.gl)) { if (minute) { minute = 0; SM3D.voile('nuit', null); } return; }
    var t = impose == null ? Date.now() : impose, m = Math.floor(t / 60000) + (impose == null ? 0 : 0.5);
    if (m !== minute) {
      minute = m; astres = { s: versAstre(SMLumiere.soleil(t, 0, 0)), l: versAstre(SMAstres.lune(t, 0, 0)) };
      SM3D.voile('nuit', { url: nuit(astres.s), coordinates: [[-180, 85.051], [180, 85.051], [180, -85.051], [-180, -85.051]] });
      if (gl.getLayer('v-nuit')) gl.setPaintProperty('v-nuit', 'raster-opacity', impose == null ? ['interpolate', ['linear'], ['zoom'], 3, 1, LOIN - 0.1, 0] : ['interpolate', ['linear'], ['zoom'], 6.5, 1, 9, 0]);
    }
    if (!vu) return;
    var tr = gl.transform, w = tr.width, h = tr.height, dpr = Math.min(2, window.devicePixelRatio || 1), c = toile.getContext('2d'), co = gl.getCenter();
    if (toile.width !== Math.round(w * dpr) || toile.height !== Math.round(h * dpr)) { toile.width = Math.round(w * dpr); toile.height = Math.round(h * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); c.globalAlpha = Math.min(1, (LOIN - z) * 1.5);
    // la caméra, dans le repère de la Terre
    var D = tr.cameraToCenterDistance, R = tr.worldSize / (2 * Math.PI) / Math.cos(co.lat * RAD), n = lieu(co.lng, co.lat), e = [-Math.sin(co.lng * RAD), Math.cos(co.lng * RAD), 0], no = croix(n, e), b = gl.getBearing() * RAD, p = gl.getPitch() * RAD;
    var av = comb(no, Math.cos(b), e, Math.sin(b)), f = comb(n, -Math.cos(p), av, Math.sin(p)), r = comb(e, Math.cos(b), no, -Math.sin(b)), u = croix(r, f), cam = comb(n, R, f, -D), loin2 = pt(cam, cam) - R * R;
    function ou(d) {   // point de l'écran, ou null si c'est derrière nous ou caché par la Terre
      var a = pt(d, f); if (a < 0.02) return null; var k = pt(cam, d); if (k < 0 && k * k > loin2) return null;
      var x = w / 2 + pt(d, r) / a * D, y = h / 2 - pt(d, u) / a * D; return x < -160 || y < -160 || x > w + 160 || y > h + 160 ? null : [x, y];
    }
    if (!etoiles.length && window.SMEtoiles) for (var i = 0, E = SMEtoiles.e; i < E.length; i += 4) { var lu = Math.pow(10, -0.4 * (E[i + 2] - 1)); etoiles.push([SMMeteo.etoile(E[i], E[i + 1]), Math.min(2.2, 0.55 + 0.9 * Math.pow(lu, 0.42)), Math.min(1, 0.35 + 0.8 * Math.sqrt(lu))]); }
    var V = SMMeteo.voute(t, 0, 0);   // au point (0, 0), le haut est l'axe x, l'est l'axe y, le nord l'axe z
    var al0 = c.globalAlpha; c.fillStyle = '#fff'; etoiles.forEach(function (x) { var k = x[0], q = ou([V[2] * k[0] + V[5] * k[1] + V[8] * k[2], V[0] * k[0] + V[3] * k[1] + V[6] * k[2], V[1] * k[0] + V[4] * k[1] + V[7] * k[2]]); if (!q) return; c.globalAlpha = al0 * x[2]; c.beginPath(); c.arc(q[0], q[1], x[1], 0, 7); c.fill(); }); c.globalAlpha = al0;
    var q = ou(astres.l);
    if (q) {   // la partie éclairée de la lune est tournée vers le soleil
      var ry = 13, sx = pt(astres.s, r), sy = -pt(astres.s, u), an = Math.atan2(sy, sx), ph = -pt(astres.s, astres.l);
      c.save(); c.translate(q[0], q[1]); c.fillStyle = '#2b3048'; c.beginPath(); c.arc(0, 0, ry, 0, 7); c.fill(); c.rotate(an); c.fillStyle = '#f2efe2';
      c.beginPath(); c.arc(0, 0, ry, -Math.PI / 2, Math.PI / 2); c.ellipse(0, 0, Math.abs(ph) * ry, ry, 0, Math.PI / 2, -Math.PI / 2, ph < 0); c.fill(); c.restore(); nommer('Lune', q, ry);
    }
    q = ou(astres.s);
    if (q) {
      var d = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], 150); d.addColorStop(0, '#fff'); d.addColorStop(0.1, '#fffbe6'); d.addColorStop(0.16, 'rgba(255,226,140,.6)'); d.addColorStop(1, 'rgba(255,190,80,0)');
      c.fillStyle = d; c.fillRect(q[0] - 150, q[1] - 150, 300, 300); nommer('Soleil', q, 18);
    }
    function nommer(t, q, r) { c.font = '600 13px Inter,system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(t, q[0], q[1] + r + 17); }
  }
  window.SMGlobe = { temps: function (t) { if (impose === t) return; impose = t; if (gl && gl === SM3D.gl) gl.triggerRepaint(); } };
  map.on('smrelief', function () {
    var on = window.SM3D && SM3D.actif(); if (!on) { gl = null; toile = null; minute = 0; return; } if (gl === SM3D.gl) return;
    gl = SM3D.gl; minute = 0; toile = document.createElement('canvas'); toile.className = 'espace-toile'; toile.hidden = true; toile.setAttribute('aria-hidden', 'true'); gl.getCanvas().after(toile); gl.on('render', dessiner); dessiner();
  });
})();
