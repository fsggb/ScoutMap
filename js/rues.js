'use strict';
/* Où peut-on voir des photos au sol ? Comme dans Google Street View : le bouton colorie en bleu les rues photographiées, on touche l'endroit voulu, la photo s'ouvre.
   Les rues viennent de Panoramax (photos libres), en tuiles vectorielles lues ici : une petite partie du format « Mapbox Vector Tile » suffit.
   Les vues elles-mêmes sont dans js/ciel.js. */
(function (racine) {
  // Rend les lignes de la couche « sequences » : [[x, y, x, y…]…], de 0 à 1 dans la tuile
  function lire(oct) {
    var p = 0, vue = new Uint8Array(oct), txt = new TextDecoder();
    function nombre() { var v = 0, k = 1, b; do { b = vue[p++]; v += (b & 127) * k; k *= 128; } while (b > 127); return v; }
    function champs(fin, f) { while (p < fin) { var t = nombre(), n = t >> 3, g = t & 7, l; if (g === 2) { l = nombre(); var a = p; f(n, a + l); p = a + l; } else if (g === 0) f(n, nombre()); else p += g === 1 ? 8 : 4; } }
    var out = [];
    champs(vue.length, function (n, fin) {
      if (n !== 3) return; var nom = '', taille = 4096, formes = [];
      champs(fin, function (m, x) {
        if (m === 1) nom = txt.decode(vue.subarray(p, x)); else if (m === 5) taille = x;
        else if (m === 2) champs(x, function (c, y) { if (c === 4) formes.push([p, y]); });
      });
      if (nom !== 'sequences') return;
      formes.forEach(function (f) {
        var x = 0, y = 0, l = null; p = f[0];
        while (p < f[1]) {
          var c = nombre(), ordre = c & 7, nb = c >> 3; if (ordre === 7) continue;
          while (nb-- > 0) { var a = nombre(), b = nombre(); x += a % 2 ? -(a + 1) / 2 : a / 2; y += b % 2 ? -(b + 1) / 2 : b / 2; if (ordre === 1) out.push(l = []); l.push(x / taille, y / taille); }
        }
      });
    });
    return out;
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { lire: lire }; return; }
  if (!racine.SM || !SM.map) return;

  var map = SM.map, FIN = 14, garde = new Map(), actif = false, outil = 'pan';   // au-delà de 14, le service ajoute chaque photo : dix fois plus lourd pour rien
  function lignes(z, x, y) {
    var k = z + '/' + x + '/' + y, p = garde.get(k); if (p) return p;
    p = fetch('https://api.panoramax.xyz/api/map/' + k + '.mvt').then(function (r) { if (r.status === 404 || r.status === 204) return []; if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer().then(lire); });
    p.catch(function () { garde.delete(k); }); garde.set(k, p); if (garde.size > 40) garde.delete(garde.keys().next().value); return p;
  }
  function tuile(z, x, y) {   // une tuile dessinée ; très zoomé, on agrandit celle du niveau 14 sans perdre en netteté
    var d = Math.max(0, z - FIN), n = Math.pow(2, d);
    return lignes(z - d, Math.floor(x / n), Math.floor(y / n)).then(function (l) {
      var T = 512, c = document.createElement('canvas'), g = c.getContext('2d'), k = T * n, ox = (x % n) * T, oy = (y % n) * T, trait = new Path2D(); c.width = c.height = T;
      l.forEach(function (q) { for (var i = 0; i < q.length; i += 2) trait[i ? 'lineTo' : 'moveTo'](q[i] * k - ox, q[i + 1] * k - oy); });
      g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = z < 15 ? 5.5 : z < 17 ? 9 : 14; g.stroke(trait); g.strokeStyle = '#0a84ff'; g.lineWidth = z < 15 ? 3 : z < 17 ? 5.5 : 9; g.stroke(trait); return c;
    });
  }
  function consigne() { return map.getZoom() < 12 ? 'Zoomez pour voir les rues photographiées.' : 'Touchez une rue bleue pour voir la photo.'; }
  function montrer(oui) {
    if (oui === actif) return; actif = oui;
    if (oui) { outil = SM.toolNow(); SM.setTool('pan'); var z = map.getZoom(); if (z >= 9 && z < 14) map.setView(map.getCenter(), 14); } else if (outil !== 'pan') SM.setTool(outil);   // un tracé en cours reprend ensuite
    var b = document.querySelector('#rue-btn'); if (b) { b.classList.toggle('on', oui); b.setAttribute('aria-pressed', oui); }
    document.body.classList.toggle('rues', oui); SM.applyLayers(); SM.updateHint();
  }
  map.on('zoomend', function () { if (actif) SM.updateHint(); });
  function toucher(ll) {   // la photo la plus proche du doigt, sans aller la chercher plus loin que ce qu'on a visé
    if (map.getZoom() < 12) { map.setView(ll, 14); return; }
    SMCiel.ouvrir(ll, 'rue', null, false, Math.round(Math.max(40, Math.min(400, 28 * 156543 * Math.cos(ll.lat * Math.PI / 180) / Math.pow(2, map.getZoom())))));
  }
  racine.SMRues = { actif: function () { return actif; }, montrer: montrer, tuile: tuile, consigne: consigne, toucher: toucher };
})(typeof window !== 'undefined' ? window : this);
