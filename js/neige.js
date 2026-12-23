'use strict';
/* La neige au sol, vue par deux satellites de la NASA (Aqua et NOAA-20 : une image par jour chacun, environ 400 m par point).
   Un jour de nuages ne montre rien : on remonte jusqu'à neuf jours en arrière. En comparant avec le relief, on en tire l'altitude à partir de laquelle
   le sol est blanc autour du lieu : SMNeige.demander(lat, lon, quand) → { ligne (mètres), t (jour de l'image) } ou null si l'on ne sait pas.
   Les calculs purs (limite, fraiche) sont testés dans tests/unit.test.js. */
(function (racine) {
  var RAD = Math.PI / 180, R = 6378137, JOUR = 86400000, Z = 8, N = 256, DEMI = 35000, COUCHES = ['VIIRS_NOAA20_NDSI_Snow_Cover', 'MODIS_Aqua_NDSI_Snow_Cover'], garde = {};

  // Le PNG déclare « transparents » les points sans neige comme les nuages, et le navigateur efface alors leur couleur : on retire cette déclaration.
  function opaque(b) {
    var v = new DataView(b), i = 8, morceaux = [new Uint8Array(b, 0, 8)];
    while (i + 12 <= b.byteLength) { var n = v.getUint32(i) + 12; if (v.getUint32(i + 4) !== 0x74524e53) morceaux.push(new Uint8Array(b, i, Math.min(n, b.byteLength - i))); i += n; }
    return new Blob(morceaux, { type: 'image/png' });
  }
  function tuile(couche, jour, x, y) {
    var c = new AbortController(), m = setTimeout(function () { c.abort(); }, 15000);
    return fetch('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/' + couche + '/default/' + jour + '/GoogleMapsCompatible_Level8/' + Z + '/' + y + '/' + x + '.png', { signal: c.signal })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }).then(function (b) { return createImageBitmap(opaque(b)); })
      .then(function (i) { var t = document.createElement('canvas'), g = t.getContext('2d', { willReadFrequently: true }); t.width = t.height = N; g.drawImage(i, 0, 0); return g.getImageData(0, 0, N, N).data; })
      .catch(function () { return null; }).finally(function () { clearTimeout(m); });
  }

  // points : [altitude, neige (vrai ou faux)]… → l'altitude qui sépare le mieux le sol nu du sol blanc ; Infinity : pas de neige ici
  function limite(points) {
    if (points.length < 60) return null; var pas = 50, blanc = {}, nu = {}, min = 1e9, max = -1e9, nb = 0;
    points.forEach(function (p) { var k = Math.floor(p[0] / pas); min = Math.min(min, k); max = Math.max(max, k); if (p[1]) { blanc[k] = (blanc[k] || 0) + 1; nb++; } else nu[k] = (nu[k] || 0) + 1; });
    if (nb < 0.004 * points.length) return Infinity;
    var err = nb, best = err, ligne = Infinity, k; err = 0; for (k = min; k <= max; k++) err += nu[k] || 0;   // tout blanc : les points nus sont des erreurs
    for (k = min; k <= max; k++) { if (err < best) { best = err; ligne = k * pas; } err += (blanc[k] || 0) - (nu[k] || 0); }
    return ligne === min * pas ? -1000 : ligne;
  }
  // Mer de nuages. points : [altitude, dégagé (vrai ou faux)]… → altitude du dessus si le brouillard remplit les vallées et laisse les hauteurs dégagées, sinon null
  function mer(points) {
    var pris = points.filter(function (p) { return !p[1]; }).map(function (p) { return p[0]; }).sort(function (a, b) { return a - b; }), n = points.length; if (n < 200 || pris.length < 0.05 * n) return null;
    var l = pris[Math.floor(pris.length * 0.8)], haut = 0, libre = 0; points.forEach(function (p) { if (p[0] > l + 150) { haut++; if (p[1]) libre++; } });
    return haut > 0.15 * n && libre > 0.85 * haut && pris[Math.floor(pris.length * 0.8)] - pris[0] > 60 ? l : null;
  }
  // Neige tombée depuis l'image (ou prévue) : la limite descend jusqu'où il fait assez froid. z : altitude du lieu, heures : voir js/meteo.js
  function fraiche(ligne, heures, depuis, t, z) {
    var mm = 0, bas = 1e9; heures.forEach(function (h) { if (h.t < depuis || h.t > t || h.pluie < 0.1) return; var l = z + (h.temp - 0.8) / 0.0065; if (l < z + 1500) { mm += h.pluie; bas = Math.min(bas, l); } });
    return mm < 3 ? ligne : Math.min(ligne, bas + 150);
  }

  function demander(lat, lon, quand) {
    var der = Math.min(quand, Date.now()), la = Math.round(lat * 10) / 10, lo = Math.round(lon * 10) / 10, cle = [la, lo, Math.floor(der / JOUR)].join(); if (garde[cle]) return garde[cle];
    if (Math.abs(la) > 70 || der < Date.UTC(2020, 0, 10)) return Promise.resolve(null);
    var d = DEMI / Math.cos(la * RAD), x = lo * RAD * R, y = Math.log(Math.tan(Math.PI / 4 + la * RAD / 2)) * R, w = 2 * Math.PI * R / Math.pow(2, Z), M = Math.PI * R, T = [], b = [x - d, y - d, x + d, y + d];
    for (var j = Math.floor((M - b[3]) / w); j <= Math.floor((M - b[1]) / w); j++) for (var i = Math.floor((b[0] + M) / w); i <= Math.floor((b[2] + M) / w); i++) T.push({ x: i, y: j });
    var p = SMAlti.zone('alti', 9, b).then(function (z) {
      var vus = {}, points = [], total = 0, n = 0, recent = null;
      return (function jour(k) {
        var t = der - k * JOUR, s = new Date(t).toISOString().slice(0, 10);
        return Promise.all(COUCHES.map(function (c) { return Promise.all(T.map(function (u) { return tuile(c, s, u.x, u.y); })); })).then(function (r) {
          r.forEach(function (im) { im.forEach(function (px, q) {
            if (!px) return; var u = T[q];
            for (var v = 1; v < N; v += 3) for (var h = 1; h < N; h += 3) {
              var X = (u.x + (h + 0.5) / N) * w - M, Y = M - (u.y + (v + 0.5) / N) * w; if (X < b[0] || X > b[2] || Y < b[1] || Y > b[3]) continue; if (!k && im === r[0][0]) total++;
              var o = (v * N + h) * 4, blanc = px[o] > 200 && px[o + 1] < 200 && px[o + 1] > 40, nu = px[o] < 20 && px[o + 1] > 240 && px[o + 2] < 20; if (!blanc && !nu) continue;
              var c = q + '/' + v + '/' + h; if (vus[c]) continue; vus[c] = 1; n++; if (recent == null) recent = t; points.push([z.en(X, Y), blanc]);
            }
          }); });
          return n > 1500 || k >= 8 ? null : jour(k + 1);
        });
      })(0).then(function () { var l = limite(points); return l == null ? null : { ligne: l, t: recent, n: n }; });
    });
    garde[cle] = p; p.catch(function () { delete garde[cle]; }); return p;
  }
  var api = { demander: demander, limite: limite, mer: mer, fraiche: fraiche };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMNeige = api;
})(typeof window !== 'undefined' ? window : this);
