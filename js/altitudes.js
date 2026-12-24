'use strict';
/* Altitudes du terrain : la matière première du relief (js/relief3d.js), des ombres et de « ce qu'on voit d'ici » (js/lumiere.js).
   On demande à la Géoplateforme les altitudes brutes (un nombre par point, pas une image) et on fabrique nous-mêmes
   le maillage. Deux sortes :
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
      if (!trou) return g;
      var suite = SECOURS[sorte];
      return (suite ? grille(suite, z, x, y).catch(function () { return null; }) : Promise.resolve(null)).then(function (s) {
        g.troue = true;   // en partie complétée par une source moins précise
        reparer(g, s, N);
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

  window.SMAlti = { connue: connue, zone: zone, codee: codee, grille: grille };
})();
