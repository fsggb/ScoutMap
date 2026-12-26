'use strict';
/* Altitudes du terrain : la matière première du relief (js/relief3d.js) et du fond « LiDAR ».
   On demande à la Géoplateforme les altitudes brutes (un nombre par point, pas une image) et on fabrique nous-mêmes
   le maillage et le dessin. Deux sortes :
     alti : RGE ALTI, le sol, partout en France  → met en relief n'importe quel fond de carte
     surf : LiDAR HD, la surface vue du ciel (arbres et bâtiments compris)
   Là où une source n'a rien (étranger, zone pas encore survolée), on complète avec la suivante. */
(function () {
  var GP = 'https://data.geopf.fr', R = 20037508.342789244;
  var T = 256, M = 2, N = T + 2 * M;   // chaque tuile déborde de deux points de chaque côté : pas de couture dans l'ombrage
  var COUCHE = {
    alti: 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES',
    surf: 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G',
    monde: 'ELEVATION.ELEVATIONGRIDCOVERAGE.SRTM3'
  };
  var SECOURS = { surf: 'alti', alti: 'monde' };
  // France métropolitaine, puis Antilles-Guyane, La Réunion et Mayotte (ouest, sud, est, nord)
  var FRANCE = [[-5.5, 41.2, 9.8, 51.3], [-63.3, 2, -51, 18.3], [44.9, -21.5, 56, -12.5]];

  function lonDe(x, z) { return x / Math.pow(2, z) * 360 - 180; }
  function latDe(y, z) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * y / Math.pow(2, z)))) * 180 / Math.PI; }
  function enFrance(z, x, y) {
    var o = lonDe(x, z), e = lonDe(x + 1, z), n = latDe(y, z), s = latDe(y + 1, z);
    return FRANCE.some(function (b) { return o < b[2] && e > b[0] && s < b[3] && n > b[1]; });
  }

  // ---------- File d'attente : les tuiles les plus récentes d'abord, celles qui ne servent plus sont abandonnées ----------
  var file = [], enCours = 0, MAX = 14;
  function pomper() {
    while (enCours < MAX && file.length) {
      var t = file.pop();
      if (!t.utile()) { t.rej(new Error('abandonnée')); continue; }
      enCours++; lancer(t);
    }
  }
  // Une demande sur dix environ met 10 à 20 secondes, au hasard, alors que la même, refaite, répond en une seconde.
  // Au bout de 3 s sans réponse, on la refait donc en parallèle (trois fois au plus) et on garde la première arrivée.
  function lancer(t) {
    var ctls = [], minuteurs = [], fini = false, rates = 0, parties = 0;
    function finir(ok, v) {
      if (fini) return; fini = true;
      minuteurs.forEach(clearTimeout); ctls.forEach(function (c) { c.abort(); });
      (ok ? t.res : t.rej)(v); enCours--; pomper();
    }
    function partir() {
      if (fini || parties >= 3 || (parties && !t.utile())) return;
      var ctl = new AbortController(); ctls.push(ctl); parties++;
      fetch(t.url + (parties > 1 ? '&essai=' + parties : ''), { signal: ctl.signal }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then(function (b) { finir(true, b); }, function (e) { rates++; if (fini) return; if (parties < 3 && t.utile()) partir(); else if (rates === parties) finir(false, e); });
      minuteurs.push(setTimeout(partir, 3000));
    }
    minuteurs.push(setTimeout(function () { finir(false, new Error('trop long')); }, 16000));
    partir();
  }

  // ---------- Grilles d'altitudes (N × N), gardées en mémoire ----------
  var memoire = new Map(), GARDE = 110;
  function adresse(sorte, z, x, y) {
    var w = 2 * R / Math.pow(2, z), p = w / T * M, x0 = -R + x * w, y1 = R - y * w;
    return GP + '/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=' + COUCHE[sorte] + '&STYLES=&CRS=EPSG:3857&BBOX='
      + [x0 - p, y1 - w - p, x0 + w + p, y1 + p].join(',') + '&WIDTH=' + N + '&HEIGHT=' + N + '&FORMAT=image/x-bil;bits=32';
  }
  function brute(sorte, z, x, y, utile) {
    var V = window.SMReseau, cle = sorte + '/' + z + '/' + x + '/' + y;
    function reseau() {
      return demande([sorte, z, x, y], utile).then(function (g) {
        if (V) V.relief.garder(cle, g).catch(function () { /* réserve pleine */ }); return g;
      });
    }
    if (!V) return reseau();
    return V.relief.lire(cle).then(function (g) {
      if (g) return g;
      // réseau absent ou à ménager : un relief moins fin, tiré du carré d'au-dessus, plutôt que d'attendre ou de rester à plat
      if (navigator.onLine === false || (z > ECO && sorte !== 'monde' && V.econome())) return agrandir(sorte, z, x, y);
      return reseau().catch(function (e) { if (!utile()) throw e; return agrandir(sorte, z, x, y).catch(function () { throw e; }); });
    });
  }
  var ECO = 12;   // finesse du relief quand on ménage le réseau : un point tous les 25 mètres environ
  function agrandir(sorte, z, x, y) {   // le quart voulu du carré d'au-dessus, deux fois plus grand
    if (sorte === 'surf') return grille('alti', z, x, y);
    if (z <= 7) return Promise.reject(new Error('pas de relief gardé ici'));
    return grille(sorte, z - 1, x >> 1, y >> 1).then(function (p) {
      var g = new Float32Array(N * N), ox = M + (x & 1) * T / 2, oy = M + (y & 1) * T / 2;
      for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
        var u = ox + (i - M + 0.5) / 2 - 0.5, v = oy + (j - M + 0.5) / 2 - 0.5, a = Math.floor(u), b = Math.floor(v), f = u - a, h = v - b, o = b * N + a;
        g[j * N + i] = (p[o] * (1 - f) + p[o + 1] * f) * (1 - h) + (p[o + N] * (1 - f) + p[o + N + 1] * f) * h;
      }
      return g;
    });
  }
  window.addEventListener('online', function () { memoire.clear(); });   // le réseau revient : on reprendra le relief fin
  function vide(a) { return !(a > -450 && a < 9000); }
  // Points sans mesure : remplacés par le secours s. Autour d'eux, le service de l'IGN invente des pics (en mer, au bord des côtes) : on les écarte aussi.
  function reparer(g, s, n) {
    var i, j, a, b, trous = []; for (i = 0; i < g.length; i++) if (vide(g[i])) { trous.push(i); g[i] = s ? s[i] : 0; }
    trous.forEach(function (o) {
      var x = o % n, y = o / n | 0; if (x && x < n - 1 && y && y < n - 1 && vide2(o - 1) && vide2(o + 1) && vide2(o - n) && vide2(o + n)) return;
      for (b = Math.max(0, y - 4); b <= Math.min(n - 1, y + 4); b++) for (a = Math.max(0, x - 4); a <= Math.min(n - 1, x + 4); a++) { j = b * n + a; if (Math.abs(g[j] - (s ? s[j] : 0)) > 60) g[j] = s ? s[j] : 0; }
    });
    function vide2(o) { return g[o] === (s ? s[o] : 0); }
    return g;
  }
  function grille(sorte, z, x, y, signal) {
    var n = Math.pow(2, z); x = ((x % n) + n) % n;
    if (z < 9 || (sorte !== 'monde' && !enFrance(z, x, y))) sorte = 'monde';
    var cle = sorte + '/' + z + '/' + x + '/' + y, e = memoire.get(cle);
    if (e) { memoire.delete(cle); memoire.set(cle, e); e.sig.push(signal); return e.p; }
    e = { sig: [signal] };
    var utile = function () { return e.sig.some(function (s) { return !s || !s.aborted; }); };
    e.p = brute(sorte, z, x, y, utile).then(function (g) {
      var i, trou = false;
      for (i = 0; i < g.length; i++) if (vide(g[i])) { trou = true; break; }
      if (!trou) return sorte === 'surf' ? degager(g, z, x, y) : g;
      var suite = SECOURS[sorte];
      return (suite ? grille(suite, z, x, y).catch(function () { return null; }) : Promise.resolve(null)).then(function (s) {
        g.troue = true;   // en partie complétée par une source moins précise
        reparer(g, s, N);
        return sorte === 'surf' ? degager(g, z, x, y) : g;
      });
    });
    e.p.catch(function () { memoire.delete(cle); });
    memoire.set(cle, e);
    if (memoire.size > GARDE) memoire.delete(memoire.keys().next().value);
    return e.p;
  }

  // ---------- Relief d'une carte préparée (js/offline.js) : jusqu'au niveau 13, le reste s'en déduit ----------
  function prepares(b) {   // b : sud, ouest, nord, est → carrés [sorte, z, x, y]
    var l = [];
    for (var z = 7; z <= 13; z++) {
      var n = Math.pow(2, z), tx = function (lon) { return Math.floor((lon + 180) / 360 * n); }, ty = function (lat) { var r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n); };
      var bord = z < 12 ? 1 : 0;   // de loin, on voit aussi les montagnes d'à côté
      for (var x = tx(b[1]) - bord; x <= tx(b[3]) + bord; x++) for (var y = ty(b[2]) - bord; y <= ty(b[0]) + bord; y++) l.push([z < 9 || !enFrance(z, x, y) ? 'monde' : 'alti', z, x, y]);
    }
    return l;
  }
  function preparer(c) {   // → octets gardés
    var R0 = SMReseau.relief, cle = c.join('/');
    return R0.a(cle, true).then(function (deja) { return deja ? 0 : R0.lire(cle).then(function (g) { return g || demande(c); }).then(function (g) { return R0.garder(cle, g, true); }); });
  }
  function demande(c, utile) {
    return new Promise(function (res, rej) { file.push({ url: adresse(c[0], c[1], c[2], c[3]), res: res, rej: rej, utile: utile || function () { return true; } }); pomper(); }).then(function (b) { if (b.byteLength !== N * N * 4) throw new Error('réponse inattendue'); return new Float32Array(b); });
  }

  // ---------- Routes dégagées ----------
  // Vu du ciel, le LiDAR s'arrête au sommet des arbres : une route bordée d'arbres disparaît sous leurs branches, et sa photo se
  // retrouve collée sur eux. La BD TOPO donne l'axe et la largeur de chaque route : sur cette bande, on remet l'altitude du sol.
  // Les ponts gardent la surface mesurée ; les chemins de terre aussi (en forêt, on ne les voit pas du ciel).
  var routes = new Map();
  function routesDe(x, y) {   // carreau de zoom 15 → [[largeur en mètres, points (mètres Mercator)]]
    var cle = x + '/' + y, p = routes.get(cle); if (p) return p;
    var w = 2 * R / 32768, x0 = -R + x * w, y1 = R - y * w, ctl = new AbortController(), m = setTimeout(function () { ctl.abort(); }, 5000);
    p = fetch(GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:troncon_de_route&OUTPUTFORMAT=application/json&SRSNAME=EPSG:3857&COUNT=3000&PROPERTYNAME=largeur_de_chaussee,position_par_rapport_au_sol,geometrie&BBOX='
      + [x0 - 20, y1 - w - 20, x0 + w + 20, y1 + 20].join(',') + ',EPSG:3857', { signal: ctl.signal }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then(function (j) {
      return j.features.filter(function (f) { return f.geometry && f.properties.largeur_de_chaussee > 0 && +f.properties.position_par_rapport_au_sol === 0; }).map(function (f) { return [+f.properties.largeur_de_chaussee, f.geometry.coordinates]; });
    }).finally(function () { clearTimeout(m); });
    p.catch(function () { routes.delete(cle); });
    routes.set(cle, p); if (routes.size > 60) routes.delete(routes.keys().next().value);
    return p;
  }
  function degager(g, z, x, y) {   // rend g, ou une copie dont les routes sont au niveau du sol
    var d = z - 15; if (d < 0) return Promise.resolve(g);
    return routesDe(x >> d, y >> d).then(function (l) {
      var w = 2 * R / Math.pow(2, z), pas = w / T, k = Math.cos(latDe(y + 0.5, z) * Math.PI / 180), x0 = -R + x * w - M * pas, y0 = R - y * w + M * pas, part = null;
      l.forEach(function (r) {
        var dur = (r[0] / 2 + 0.8) / k / pas, bord = dur + Math.max(1.2, 1.5 / k / pas);   // en points : chaussée dégagée, puis raccord
        for (var s = 1; s < r[1].length; s++) {
          var ax = (r[1][s - 1][0] - x0) / pas - 0.5, ay = (y0 - r[1][s - 1][1]) / pas - 0.5, bx = (r[1][s][0] - x0) / pas - 0.5, by = (y0 - r[1][s][1]) / pas - 0.5, ux = bx - ax, uy = by - ay, n = ux * ux + uy * uy || 1;
          var i0 = Math.max(0, Math.ceil(Math.min(ax, bx) - bord)), i1 = Math.min(N - 1, Math.floor(Math.max(ax, bx) + bord)), j0 = Math.max(0, Math.ceil(Math.min(ay, by) - bord)), j1 = Math.min(N - 1, Math.floor(Math.max(ay, by) + bord));
          for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) {
            var f = Math.max(0, Math.min(1, ((i - ax) * ux + (j - ay) * uy) / n)), e = Math.hypot(ax + f * ux - i, ay + f * uy - j); if (e >= bord) continue;
            var v = e <= dur ? 1 : (bord - e) / (bord - dur); if (!part) part = new Float32Array(N * N); if (v > part[j * N + i]) part[j * N + i] = v;
          }
        }
      });
      if (!part) return g;
      return grille('alti', z, x, y).then(function (s) {
        var o = new Float32Array(g); o.troue = g.troue; o.route = part;
        for (var i = 0; i < o.length; i++) if (part[i] && o[i] > s[i]) o[i] += (s[i] - o[i]) * part[i];
        return o;
      });
    }).catch(function () { return g; });   // sans les routes, le relief reste juste, seulement moins net
  }

  // Les altitudes brutes arrivent en « marches d'escalier » (points recopiés d'une ligne à l'autre) : un léger lissage les efface.
  var lisses = new WeakMap();
  function lisser(g) {
    var o = lisses.get(g); if (o) return o;
    var h = new Float32Array(g), i, j, k; o = new Float32Array(g);
    for (j = 0; j < N; j++) for (i = 1; i < N - 1; i++) { k = j * N + i; h[k] = (g[k - 1] + 2 * g[k] + g[k + 1]) / 4; }
    for (j = 1; j < N - 1; j++) for (i = 0; i < N; i++) { k = j * N + i; o[k] = (h[k - N] + 2 * h[k] + h[k + N]) / 4; }
    lisses.set(g, o); return o;
  }

  // Altitudes codées en couleurs (format « terrarium »), que la carte graphique transforme en maillage
  function codee(sorte, z, x, y, signal) {
    return grille(sorte, z, x, y, signal).then(function (g) {
      g = lisser(g);
      var im = new ImageData(T, T), d = im.data, k = 0;
      for (var j = 0; j < T; j++) for (var i = 0; i < T; i++, k += 4) {
        var v = g[(j + M) * N + i + M] + 32768, b = Math.floor(v);
        d[k] = b >> 8; d[k + 1] = b & 255; d[k + 2] = Math.floor((v - b) * 256); d[k + 3] = 255;
      }
      return im;
    });
  }

  // ---------- Dessin du fond LiDAR ----------
  // Le laser ne mesure que des distances, il ne voit pas les couleurs : on prend celles de la photo aérienne de l'IGN,
  // éclairées selon les formes mesurées par le LiDAR. Sans photo : une teinte selon l'altitude.
  var RAMPE = [[0, 206, 190, 158], [250, 219, 198, 160], [700, 224, 192, 148], [1300, 208, 170, 130], [2000, 190, 165, 148], [2700, 214, 210, 208], [3600, 250, 251, 253]];
  function teinte(a, o) {
    var i = 1; while (i < RAMPE.length - 1 && a > RAMPE[i][0]) i++;
    var p = RAMPE[i - 1], q = RAMPE[i], t = Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0])));
    o[0] = p[1] + (q[1] - p[1]) * t; o[1] = p[2] + (q[2] - p[2]) * t; o[2] = p[3] + (q[3] - p[3]) * t;
  }
  var CLAIR = new Float32Array(256).map(function (v, i) { return 255 * Math.pow(i / 255, 0.86); });   // éclaircit les sous-bois sans brûler la neige
  function photo(z, x, y, signal, encore) {
    return fetch(GP + '/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=' + z + '&TILEROW=' + y + '&TILECOL=' + x, { signal: signal }).then(function (r) {
      if (r.status === 404 || r.status === 400) return null;   // pas de photo à cet endroit
      if (!r.ok) throw new Error('http ' + r.status);
      return r.blob().then(createImageBitmap).then(function (bm) {
        var c = document.createElement('canvas'); c.width = c.height = T;
        var ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bm, 0, 0, T, T);
        return ctx.getImageData(0, 0, T, T).data;
      });
    }).catch(function (e) {   // réseau encombré : on réessaie une fois ; sinon la carte garde la tuile moins fine, sans trou
      if (encore || (signal && signal.aborted)) throw e;
      return new Promise(function (r) { setTimeout(r, 600); }).then(function () { return photo(z, x, y, signal, true); });
    });
  }
  function dessin(sorte, z, x, y, signal) {
    return Promise.all([grille(sorte, z, x, y, signal), photo(z, x, y, signal)]).then(function (r) {
      var g = lisser(r[0]), ph = r[1], im = new ImageData(T, T), d = im.data, c = [0, 0, 0], k = 0;
      var pas = 2 * 2 * R / Math.pow(2, z) / T * Math.cos(latDe(y + 0.5, z) * Math.PI / 180);
      var force = z < 12 ? 1.6 : 1;   // vu de loin, le relief paraît plat : on l'accentue un peu
      var metre = pas / 4, loin = Math.min(9, Math.ceil(5 / metre)), route = r[0].route;
      // Flancs des arbres et des bâtiments : la photo, prise d'en haut, y étale la couleur du sol d'à côté. On prend celle du sommet.
      function flanc(o, i, j) {
        var haut = o, q;
        for (var s = 0; s < loin; s++) {
          var b = haut, m = g[haut] + 0.75 * metre;
          for (var u = -1; u < 2; u++) for (var v = -1; v < 2; v++) { q = haut + u * N + v; if (g[q] > m) { m = g[q]; b = q; } }
          if (b === haut) break; var bi = b % N - M, bj = (b - b % N) / N - M; if (bi < 0 || bj < 0 || bi >= T || bj >= T) break; haut = b;
        }
        return g[haut] - g[o] > 1.5 ? ((haut - haut % N) / N - M) * T + haut % N - M : j * T + i;
      }
      for (var j = 0; j < T; j++) for (var i = 0; i < T; i++, k += 4) {
        var o = (j + M) * N + i + M, p = k;
        if (ph && sorte === 'surf' && metre < 3 && !(route && route[o] > 0.5)) p = flanc(o, i, j) * 4;
        var dx = (g[o + 1] - g[o - 1]) / pas * force, dy = (g[o + N] - g[o - N]) / pas * force, l = 1 / Math.sqrt(1 + dx * dx + dy * dy);
        // soleil au nord-ouest (convention des cartes), plus une lumière d'appoint pour garder du détail dans les ombres
        var soleil = Math.max(0, (0.5 * dx + 0.5 * dy + 0.707) * l), appoint = Math.max(0, (-0.6 * dx + 0.2 * dy + 0.77) * l);
        var lum = 0.3 + 0.78 * soleil + 0.22 * appoint;
        if (ph) { c[0] = CLAIR[ph[p]]; c[1] = CLAIR[ph[p + 1]]; c[2] = CLAIR[ph[p + 2]]; lum = 0.44 + 0.53 * lum; }   // la photo a déjà ses ombres : on n'ajoute qu'un léger modelé
        else teinte(g[o], c);
        d[k] = c[0] * lum; d[k + 1] = c[1] * lum; d[k + 2] = c[2] * lum; d[k + 3] = 255;
      }
      return im;
    });
  }

  // Altitudes d'un rectangle b = [ouest, sud, est, nord] (mètres Mercator), en un seul tableau h de c × l cases.
  // en(x, y) : altitude en un lieu ; lidar : vrai si tout vient bien du LiDAR (sorte « surf »).
  function zone(sorte, z, b) {
    var w = 2 * R / Math.pow(2, z), xa = Math.floor((b[0] + R) / w), xb = Math.floor((b[2] + R) / w), ya = Math.max(0, Math.floor((R - b[3]) / w)), yb = Math.min(Math.pow(2, z) - 1, Math.floor((R - b[1]) / w));
    var c = (xb - xa + 1) * T, l = (yb - ya + 1) * T, h = new Float32Array(c * l), lidar = sorte === 'surf', suite = [];
    for (var y = ya; y <= yb; y++) for (var x = xa; x <= xb; x++) suite.push([x, y]);
    return Promise.all(suite.map(function (t) {
      if (lidar && !enFrance(z, t[0], t[1])) lidar = false;
      return grille(sorte, z, t[0], t[1]).catch(function () { lidar = false; return grille('alti', z, t[0], t[1]); }).then(function (g) {
        if (g.troue) lidar = false;
        g = lisser(g);
        for (var j = 0; j < T; j++) h.set(g.subarray((j + M) * N + M, (j + M) * N + M + T), ((t[1] - ya) * T + j) * c + (t[0] - xa) * T);
      });
    })).then(function () {
      var pas = w / T, x0 = xa * w - R, y0 = R - ya * w;
      return { h: h, c: c, l: l, pas: pas, x0: x0, y0: y0, lidar: lidar, en: function (x, y) {
        var u = Math.max(0, Math.min(c - 1.001, (x - x0) / pas - 0.5)), v = Math.max(0, Math.min(l - 1.001, (y0 - y) / pas - 0.5)), i = Math.floor(u), j = Math.floor(v), o = j * c + i; u -= i; v -= j;
        return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + c] * (1 - u) + h[o + c + 1] * u) * v;
      } };
    });
  }

  // Altitude approchée d'un lieu, tout de suite. Si on ne la connaît pas encore : null, et on prévient (pret) quand elle est arrivée.
  var connues = {};
  function connue(lng, lat, pret) {
    var z = 12, n = Math.pow(2, z), x = (lng + 180) / 360 * n, s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
    var i = Math.floor(x), j = Math.floor(y), k = i + '/' + j, g = connues[k];
    if (g && g.length) return g[(Math.floor((y - j) * T) + M) * N + Math.floor((x - i) * T) + M];
    if (!g) { connues[k] = true; grille('alti', z, i, j).then(function (t) { connues[k] = t; pret(); }, function () { setTimeout(function () { delete connues[k]; }, 4000); }); }
    return null;
  }

  window.SMAlti = { preparer: preparer, prepares: prepares, connue: connue, zone: zone, codee: codee, dessin: dessin, grille: grille };
})();
