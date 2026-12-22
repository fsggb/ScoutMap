'use strict';
/* Altitudes du terrain : la matière première du relief (js/relief3d.js) et des fonds « LiDAR ».
   On demande à la Géoplateforme les altitudes brutes (un nombre par point, pas une image) et on fabrique nous-mêmes
   le maillage et le dessin. Trois sortes :
     alti : RGE ALTI, le sol, partout en France  → met en relief n'importe quel fond de carte
     sol  : LiDAR HD, le sol nu (sans arbres ni bâtiments)
     surf : LiDAR HD, la surface vue du ciel (arbres et bâtiments compris)
   Là où une source n'a rien (étranger, zone pas encore survolée), on complète avec la suivante. */
(function () {
  var GP = 'https://data.geopf.fr', R = 20037508.342789244;
  var T = 256, M = 2, N = T + 2 * M;   // chaque tuile déborde de deux points de chaque côté : pas de couture dans l'ombrage
  var COUCHE = {
    alti: 'ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES',
    sol: 'IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G',
    surf: 'IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G',
    monde: 'ELEVATION.ELEVATIONGRIDCOVERAGE.SRTM3'
  };
  var SECOURS = { surf: 'alti', sol: 'alti', alti: 'monde' };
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
  function lancer(t) {
    var fin = function () { enCours--; pomper(); };
    var essai = function (reste) {
      var ctl = new AbortController(), h = setTimeout(function () { ctl.abort(); }, 9000);
      return fetch(t.url, { signal: ctl.signal }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
        .then(function (b) { clearTimeout(h); return b; }, function (e) { clearTimeout(h); if (reste && t.utile()) return essai(reste - 1); throw e; });
    };
    essai(1).then(t.res, t.rej).then(fin, fin);
  }

  // ---------- Grilles d'altitudes (N × N), gardées en mémoire ----------
  var memoire = new Map(), GARDE = 110;
  function brute(sorte, z, x, y, utile) {
    var w = 2 * R / Math.pow(2, z), p = w / T * M, x0 = -R + x * w, y1 = R - y * w;
    var url = GP + '/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=' + COUCHE[sorte] + '&STYLES=&CRS=EPSG:3857&BBOX='
      + [x0 - p, y1 - w - p, x0 + w + p, y1 + p].join(',') + '&WIDTH=' + N + '&HEIGHT=' + N + '&FORMAT=image/x-bil;bits=32';
    return new Promise(function (res, rej) { file.push({ url: url, res: res, rej: rej, utile: utile }); pomper(); }).then(function (b) {
      if (b.byteLength !== N * N * 4) throw new Error('réponse inattendue');
      return new Float32Array(b);
    });
  }
  function vide(a) { return !(a > -450 && a < 9000); }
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
      if (!trou) return g;
      var suite = SECOURS[sorte];
      return (suite ? grille(suite, z, x, y).catch(function () { return null; }) : Promise.resolve(null)).then(function (s) {
        for (i = 0; i < g.length; i++) if (vide(g[i])) g[i] = s ? s[i] : 0;
        return g;
      });
    });
    e.p.catch(function () { memoire.delete(cle); });
    memoire.set(cle, e);
    if (memoire.size > GARDE) memoire.delete(memoire.keys().next().value);
    return e.p;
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

  // ---------- Dessin des fonds LiDAR : uniquement les données du LiDAR, éclairées par nos soins ----------
  // Sol nu : couleur selon l'altitude. Surface : couleur selon ce que le laser a touché (sol, végétation, bâtiment, eau).
  var RAMPE = [[0, 206, 190, 158], [250, 219, 198, 160], [700, 224, 192, 148], [1300, 208, 170, 130], [2000, 190, 165, 148], [2700, 214, 210, 208], [3600, 250, 251, 253]];
  function teinte(a, o) {
    var i = 1; while (i < RAMPE.length - 1 && a > RAMPE[i][0]) i++;
    var p = RAMPE[i - 1], q = RAMPE[i], t = Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0])));
    o[0] = p[1] + (q[1] - p[1]) * t; o[1] = p[2] + (q[2] - p[2]) * t; o[2] = p[3] + (q[3] - p[3]) * t;
  }
  var CLASSES = { sol: [214, 200, 168], herbe: [168, 186, 118], arbre: [92, 134, 74], bati: [196, 104, 82], eau: [108, 158, 196] };
  function classe(r, v, b) {   // couleurs de la couche de classification de l'IGN → les nôtres, plus douces
    // Ces couleurs sont déjà ombrées par l'IGN : seule la teinte compte, pas la clarté.
    var m = Math.max(r, v, b); if (m < 24) return CLASSES.sol;
    if (b === m && b > r * 1.25) return CLASSES.eau;
    if (r === m && v < r * 0.4) return CLASSES.bati;
    if (v === m && v > r * 1.45) return CLASSES.arbre;
    if (v === m && v > r * 1.1) return CLASSES.herbe;
    return CLASSES.sol;
  }
  function pixelsClasses(z, x, y) {
    if (z < 11) return Promise.resolve(null);
    return fetch(GP + '/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=IGNF_LIDAR-HD_CLASS&STYLE=cartes-classes-p&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX=' + z + '&TILEROW=' + y + '&TILECOL=' + x)
      .then(function (r) { if (!r.ok) throw new Error('vide'); return r.blob(); }).then(createImageBitmap).then(function (bm) {
        var c = document.createElement('canvas'); c.width = c.height = T;
        var ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bm, 0, 0, T, T);
        return ctx.getImageData(0, 0, T, T).data;
      }).catch(function () { return null; });
  }
  function dessin(sorte, z, x, y, signal) {
    return Promise.all([grille(sorte, z, x, y, signal), sorte === 'surf' ? pixelsClasses(z, x, y) : null]).then(function (r) {
      var g = lisser(r[0]), cl = r[1], im = new ImageData(T, T), d = im.data, c = [0, 0, 0], k = 0;
      var pas = 2 * 2 * R / Math.pow(2, z) / T * Math.cos(latDe(y + 0.5, z) * Math.PI / 180);
      var force = z < 12 ? 1.6 : 1;   // vu de loin, le relief paraît plat : on l'accentue un peu
      for (var j = 0; j < T; j++) for (var i = 0; i < T; i++, k += 4) {
        var o = (j + M) * N + i + M;
        var dx = (g[o + 1] - g[o - 1]) / pas * force, dy = (g[o + N] - g[o - N]) / pas * force, l = 1 / Math.sqrt(1 + dx * dx + dy * dy);
        // soleil au nord-ouest (convention des cartes), plus une lumière d'appoint pour garder du détail dans les ombres
        var soleil = Math.max(0, (0.5 * dx + 0.5 * dy + 0.707) * l), appoint = Math.max(0, (-0.6 * dx + 0.2 * dy + 0.77) * l);
        var lum = 0.3 + 0.78 * soleil + 0.22 * appoint;
        if (cl && cl[k + 3] > 100) { var q = classe(cl[k], cl[k + 1], cl[k + 2]); c[0] = q[0]; c[1] = q[1]; c[2] = q[2]; } else teinte(g[o], c);
        d[k] = c[0] * lum; d[k + 1] = c[1] * lum; d[k + 2] = c[2] * lum; d[k + 3] = 255;
      }
      return im;
    });
  }

  window.SMAlti = { codee: codee, dessin: dessin, grille: grille };
})();
