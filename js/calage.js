'use strict';
/* Caler l'image de la caméra sur le relief : on repère la ligne de crête dans l'image, on calcule celle que l'on doit voir d'après les
   altitudes, et on cherche le décalage qui les superpose. La boussole d'un téléphone se trompe souvent de 5 à 20 degrés ; les montagnes, jamais.
   Tout se passe sur le téléphone, sur une image réduite qui n'est ni gardée ni envoyée. */
(function (racine) {
  var RAD = Math.PI / 180, COURBE = 0.87 / (2 * 6371000), PAS = 0.5;
  // Hauteur (degrés) de l'horizon tous les demi-degrés. en(x, y) : altitude du sol à x mètres vers l'est et y vers le nord.
  function horizon(en, alt, de) {   // de : distance où commencer (m)
    var H = new Float32Array(360 / PAS); for (var i = 0; i < H.length; i++) {
      var a = i * PAS * RAD, s = Math.sin(a), c = Math.cos(a), m = -1; for (var t = de || 120; t < 55000; t *= 1.025) { var v = (en(s * t, c * t) - t * t * COURBE - alt) / t; if (v > m) m = v; }
      H[i] = Math.atan(m) / RAD;
    } return H;
  }
  function lireH(H, az) { var p = ((az % 360 + 360) % 360) / PAS, i = Math.floor(p), f = p - i, n = H.length; return H[i % n] * (1 - f) + H[(i + 1) % n] * f; }
  // Ligne de crête dans une image : le ciel est en haut, lisse et sans détail ; on suit le bord le plus net juste sous lui.
  function crete(px, w, h) {
    var g = new Float32Array(w * h), x, y, i; for (i = 0; i < w * h; i++) g[i] = px[i * 4] * 0.25 + px[i * 4 + 1] * 0.35 + px[i * 4 + 2] * 0.4;
    var R = 3, cout = new Float32Array(w * h).fill(1e6), somme = new Float32Array(h + 1), nets = [];
    for (x = 0; x < w; x++) {
      var agite = 0; for (y = 0; y < h; y++) somme[y + 1] = somme[y] + g[y * w + x];
      for (y = R; y < h - R; y++) {
        var haut = (somme[y] - somme[y - R]) / R, bas = (somme[y + R] - somme[y]) / R, saut = Math.abs(haut - bas); if (y > R) agite += Math.max(0, Math.abs(g[(y - R) * w + x] - g[(y - R - 1) * w + x]) - 2.5);
        cout[y * w + x] = agite * 0.8 - Math.min(saut, 50) + (haut < bas ? 12 : 0);   // tout ce qui bouge déjà au-dessus compte contre ; un ciel plus clair que le sol est normal
      }
    }
    var D = new Float32Array(w * h), V = new Int16Array(w * h); for (y = 0; y < h; y++) D[y * w] = cout[y * w];
    for (x = 1; x < w; x++) for (y = 0; y < h; y++) {
      var m = 1e9, mi = y; for (var d = -5; d <= 5; d++) { var yy = y + d; if (yy < 0 || yy >= h) continue; var c = D[yy * w + x - 1] + Math.abs(d) * 1.6; if (c < m) { m = c; mi = yy; } } D[y * w + x] = m + cout[y * w + x]; V[y * w + x] = mi;
    }
    var b = 0; for (y = 1; y < h; y++) if (D[y * w + w - 1] < D[b * w + w - 1]) b = y;
    var L = new Array(w); for (x = w - 1; x >= 0; x--) { L[x] = b; b = V[b * w + x]; }
    for (x = 0; x < w; x++) { y = L[x]; var up = 0, dn = 0; for (i = 1; i <= R; i++) { up += g[Math.max(0, y - i) * w + x]; dn += g[Math.min(h - 1, y + i - 1) * w + x]; } if (y > R + 1 && y < h - R - 1 && Math.abs(up - dn) / R > 9) nets.push([x, y]); }
    return nets;
  }
  // Cherche { dc, dh, zoom } à ajouter au cap, à la hauteur et au champ supposés ; null si ce n'est pas sûr.
  // pose : { cap, haut, champ (vertical, degrés) } ; portee : écart de cap maximal
  function caler(nets, w, h, H, pose, portee, incl) {
    if (nets.length < w * 0.45) return null; var essais = [], th = pose.haut * RAD, ch = Math.cos(th), sh = Math.sin(th); portee = portee || 40; incl = incl || 8;
    [0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.16].forEach(function (z) {
      var ty = Math.tan(pose.champ * z * RAD / 2), pts = nets.map(function (n) {
        var u = (n[0] + 0.5 - w / 2) / (h / 2) * ty, v = (h / 2 - n[1]) / (h / 2) * ty, av = ch - v * sh, z = sh + v * ch; return [Math.atan2(u, av) / RAD, Math.atan2(z, Math.hypot(u, av)) / RAD]; });
      for (var dc = -portee; dc <= portee; dc += 0.5) {
        var e = pts.map(function (p) { return lireH(H, pose.cap + dc + p[0]) - p[1]; }), t = e.slice().sort(function (a, b) { return a - b; }), dh = t[t.length >> 1]; if (Math.abs(dh) > incl) continue;
        var s = 0, bon = 0; e.forEach(function (v) { var k = Math.abs(v - dh); s += Math.min(k, 3); if (k < 0.7) bon++; }); essais.push({ dc: dc, dh: dh, zoom: z, err: s / e.length + Math.abs(dh) * 0.012 + Math.abs(dc) * 0.002 + Math.abs(z - 1) * 0.6, bon: bon / e.length, pts: pts });
      }
    });
    if (!essais.length) return null; essais.sort(function (a, b) { return a.err - b.err; }); var m = essais[0], autre = essais.find(function (x) { return Math.abs(x.dc - m.dc) > 3; });
    var l = m.pts.map(function (p) { return lireH(H, pose.cap + m.dc + p[0]); }), my = l.reduce(function (a, b) { return a + b; }) / l.length, relief = Math.sqrt(l.reduce(function (a, b) { return a + (b - my) * (b - my); }, 0) / l.length);
    m.relief = relief; m.net = autre ? autre.err / m.err : 9; m.sur = relief > 0.7 && m.bon > 0.6 && m.err < Math.max(0.35, relief * 0.45) && m.net > 1.35; delete m.pts; return m;
  }
  var api = { horizon: horizon, crete: crete, caler: caler, lireH: lireH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMCalage = api;
})(typeof window !== 'undefined' ? window : this);
