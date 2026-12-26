'use strict';
/* Réseau faible ou absent : ce qui a été vu une fois est gardé sur l'appareil, et l'application demande moins de données.
   SMReseau.econome() → vrai si l'on doit ménager le réseau (réglage, « économie de données » du téléphone, ou réseau lent annoncé par le navigateur).
   SMReseau.relief    → carrés d'altitudes : { lire, garder, a } ; ceux d'une carte préparée restent, les autres laissent la place aux plus récents.
   SMReseau.meteo     → prévisions : { garder, lire } ; sans réseau, on ressort la plus récente des environs. */
(function () {
  var CLE = 'scoutmap.donnees', VU = 'sm-relief-vu', PREPARE = 'sm-relief-garde', METEO = 'sm-meteo-v1', BASE = 'https://reserve.invalid/', MAXVU = 400, MAXMETEO = 24, H = 3600000;
  function choix() { try { var c = localStorage.getItem(CLE); return c === 'oui' || c === 'non' ? c : 'auto'; } catch (e) { return 'auto'; } }
  function econome() {
    var c = choix(), n = navigator.connection; if (c !== 'auto') return c === 'oui';
    return !!(n && (n.saveData || /2g|3g/.test(n.effectiveType || '')));
  }
  function ouvrir(nom) { return window.caches ? caches.open(nom) : Promise.reject(new Error('pas de réserve')); }
  function limiter(c, max) { return c.keys().then(function (k) { return Promise.all(k.slice(0, Math.max(0, k.length - max)).map(function (r) { return c.delete(r); })); }); }

  // ---------- Altitudes : 65 000 paliers entre le plus bas et le plus haut du carré, puis compression. Trois à dix fois plus petit que l'original. ----------
  function passer(b, F) { return new Response(new Blob([b]).stream().pipeThrough(new F('deflate'))).arrayBuffer(); }
  function coder(g) {
    var bas = Infinity, haut = -Infinity, i; for (i = 0; i < g.length; i++) if (g[i] > -450 && g[i] < 9000) { if (g[i] < bas) bas = g[i]; if (g[i] > haut) haut = g[i]; }
    if (bas === Infinity) bas = haut = 0;
    var q = Math.max((haut - bas) / 65000, 0.002), o = new ArrayBuffer(8 + g.length * 2), e = new Float32Array(o, 0, 2), d = new Uint16Array(o, 8), av = 0; e[0] = bas; e[1] = q;
    for (i = 0; i < g.length; i++) { var v = g[i] > -450 && g[i] < 9000 ? Math.round((g[i] - bas) / q) : 65535; d[i] = v - av; av = v; }   // écarts d'un point au suivant : petits, donc faciles à compresser
    return o;
  }
  function decoder(o) {
    var e = new Float32Array(o, 0, 2), d = new Uint16Array(o, 8), g = new Float32Array(d.length), v = 0;
    for (var i = 0; i < d.length; i++) { v = (v + d[i]) & 65535; g[i] = v === 65535 ? -99999 : e[0] + v * e[1]; }
    return g;
  }
  var comprime = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function', ecrits = 0;
  function lire(cle) {
    if (!window.caches) return Promise.resolve(null); var u = BASE + cle;
    return ouvrir(VU).then(function (c) { return c.match(u); }).then(function (r) { return r || ouvrir(PREPARE).then(function (c) { return c.match(u); }); })
      .then(function (r) { if (!r) return null; var z = r.headers.get('x-z'); return r.arrayBuffer().then(function (b) { return z ? passer(b, DecompressionStream) : b; }).then(decoder); }).catch(function () { return null; });
  }
  function garder(cle, g, prepare) {
    var o = coder(g);
    return (comprime ? passer(o, CompressionStream) : Promise.resolve(o)).then(function (b) {
      return ouvrir(prepare ? PREPARE : VU).then(function (c) {
        return c.put(BASE + cle, new Response(b, { headers: comprime ? { 'x-z': '1' } : {} })).then(function () { if (!prepare && ++ecrits % 60 === 1) limiter(c, MAXVU); return b.byteLength; });
      });
    });
  }
  function a(cle, prepare) { return ouvrir(PREPARE).then(function (c) { return c.match(BASE + cle); }).then(function (r) { return !!r || (prepare ? false : ouvrir(VU).then(function (c) { return c.match(BASE + cle); }).then(function (q) { return !!q; })); }).catch(function () { return false; }); }
  function oter(cles) { return ouvrir(PREPARE).then(function (c) { return Promise.all(cles.map(function (k) { return c.delete(BASE + k); })); }); }

  // ---------- Prévisions ----------
  function mGarder(genre, lat, lon, j) {
    return ouvrir(METEO).then(function (c) { var u = BASE + genre + '/' + lat.toFixed(2) + '/' + lon.toFixed(2); return c.delete(u).then(function () { return c.put(u, new Response(JSON.stringify({ t: Date.now(), j: j }))); }).then(function () { return limiter(c, MAXMETEO); }); }).catch(function () { /* pas de réserve : tant pis */ });
  }
  function mLire(genre, lat, lon, ageMax) {   // la plus proche à moins de 25 km, récente ; → { t, j } ou null
    return ouvrir(METEO).then(function (c) {
      return c.keys().then(function (k) {
        var m = null, dm = 25; k.forEach(function (r) { var p = r.url.slice(BASE.length).split('/'); if (p[0] !== genre) return; var d = Math.hypot(+p[1] - lat, (+p[2] - lon) * Math.cos(lat * Math.PI / 180)) * 111; if (d < dm) { dm = d; m = r; } });
        return m ? c.match(m).then(function (r) { return r.json(); }).then(function (o) { return Date.now() - o.t < (ageMax || 240 * H) ? o : null; }) : null;
      });
    }).catch(function () { return null; });
  }
  window.SMReseau = { choix: choix, choisir: function (c) { try { localStorage.setItem(CLE, c); } catch (e) { /* réglage non gardé */ } }, econome: econome, coder: coder, decoder: decoder,
    relief: { lire: lire, garder: garder, a: a, oter: oter }, meteo: { garder: mGarder, lire: mLire } };
})();
