'use strict';
/* La lune, les planètes et la couleur du ciel, calculées (aucune connexion nécessaire). Calculs purs, testés dans tests/unit.test.js.
   Lune : Meeus, « Astronomical Algorithms », principaux termes (quelques centièmes de degré). Planètes : éléments moyens du JPL (E. M. Standish).
   Couleur du ciel : la lumière du soleil diffusée par l'air (bleu), les poussières et l'humidité (blanc, aussi roux au couchant), et filtrée par l'ozone. */
(function (racine) {
  var RAD = Math.PI / 180, J2000 = 2451545;
  function jours(t) { return t / 86400000 + 2440587.5 - J2000; }
  function borne(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function mod(x) { return ((x % 360) + 360) % 360; }

  // Direction (coordonnées fixes des étoiles, époque 2000) → cap et hauteur au lieu dont m est la voûte (SMMeteo.voute)
  function place(d, m) {
    var x = m[0] * d[0] + m[3] * d[1] + m[6] * d[2], y = m[1] * d[0] + m[4] * d[1] + m[7] * d[2], z = m[2] * d[0] + m[5] * d[1] + m[8] * d[2];
    return { cap: Math.atan2(x, y), haut: Math.asin(borne(z, -1, 1)) };
  }

  // ---------- Lune ----------
  var LON = [[6.288774, 0, 0, 1, 0], [1.274027, 2, 0, -1, 0], [0.658314, 2, 0, 0, 0], [0.213618, 0, 0, 2, 0], [-0.185116, 0, 1, 0, 0], [-0.114332, 0, 0, 0, 2], [0.058793, 2, 0, -2, 0], [0.057066, 2, -1, -1, 0], [0.053322, 2, 0, 1, 0], [0.045758, 2, -1, 0, 0],
    [-0.040923, 0, 1, -1, 0], [-0.03472, 1, 0, 0, 0], [-0.030383, 0, 1, 1, 0], [0.015327, 2, 0, 0, -2], [-0.012528, 0, 0, 1, 2], [0.01098, 0, 0, 1, -2], [0.010675, 4, 0, -1, 0], [0.010034, 0, 0, 3, 0], [0.008548, 4, 0, -2, 0]];
  var LAT = [[5.128122, 0, 0, 0, 1], [0.280602, 0, 0, 1, 1], [0.277693, 0, 0, 1, -1], [0.173237, 2, 0, 0, -1], [0.055413, 2, 0, -1, 1], [0.046271, 2, 0, -1, -1], [0.032573, 2, 0, 0, 1], [0.017198, 0, 0, 2, 1], [0.009266, 2, 0, 1, -1], [0.008822, 0, 0, 2, -1]];
  var DIST = [[-20905.355, 0, 0, 1, 0], [-3699.111, 2, 0, -1, 0], [-2955.968, 2, 0, 0, 0], [-569.925, 0, 0, 2, 0], [48.888, 0, 1, 0, 0], [246.158, 2, 0, -2, 0], [-152.138, 2, -1, -1, 0], [-170.733, 2, 0, 1, 0], [-204.586, 2, -1, 0, 0], [-129.62, 0, 1, -1, 0], [108.743, 1, 0, 0, 0], [104.755, 0, 1, 1, 0]];
  // cap et hauteur (radians) vus du lieu ; eclat : part éclairée ; age : 0 nouvelle, 90 premier quartier, 180 pleine ; rayon : taille apparente (radians)
  function lune(quand, lat, lon) {
    var d = jours(quand), T = d / 36525, D = (297.8501921 + 445267.1114034 * T) * RAD, M = (357.5291092 + 35999.0502909 * T) * RAD, A = (134.9633964 + 477198.8675055 * T) * RAD, F = (93.272095 + 483202.0175233 * T) * RAD;
    function somme(l, f) { return l.reduce(function (s, x) { return s + x[0] * f(x[1] * D + x[2] * M + x[3] * A + x[4] * F); }, 0); }
    var l = (218.3164477 + 481267.88123421 * T + somme(LON, Math.sin)) * RAD, b = somme(LAT, Math.sin) * RAD, km = 385000.56 + somme(DIST, Math.cos), e = (23.4393 - 0.013 * T) * RAD;
    var asc = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)), dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
    var h = (280.46061837 + 360.98564736629 * d + lon) * RAD - asc, p = lat * RAD, haut = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h));
    var ls = (280.46646 + 36000.76983 * T + 1.914602 * Math.sin(M) + 0.019993 * Math.sin(2 * M)) * RAD, c = Math.cos(b) * Math.cos(l - ls);
    return { haut: haut - Math.asin(6371 / km) * Math.cos(haut), cap: Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(h)), eclat: (1 - c) / 2, age: mod((l - ls) / RAD), km: km, rayon: Math.asin(1737.4 / km) };
  }
  function phase(age) {
    return age < 6 || age > 354 ? 'nouvelle lune' : age < 84 ? 'premier croissant' : age < 96 ? 'premier quartier' : age < 174 ? 'gibbeuse croissante' : age < 186 ? 'pleine lune' : age < 264 ? 'gibbeuse décroissante' : age < 276 ? 'dernier quartier' : 'dernier croissant';
  }

  // ---------- Planètes : demi-grand axe, excentricité, inclinaison, longitude moyenne, périhélie, nœud (et leur variation par siècle) ----------
  var TERRE = [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0];
  var PLANETES = [
    { nom: 'Mercure', teinte: [0.93, 0.88, 0.82], mag: [-0.42, 0.038, -0.000273, 0.000002], e: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.2503235, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081] },
    { nom: 'Vénus', teinte: [1, 0.97, 0.87], mag: [-4.4, 0.0009, 0.000239, -0.00000065], e: [0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418] },
    { nom: 'Mars', teinte: [1, 0.58, 0.36], mag: [-1.52, 0.016, 0, 0], e: [1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343] },
    { nom: 'Jupiter', teinte: [1, 0.93, 0.8], mag: [-9.4, 0.005, 0, 0], e: [5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106] },
    { nom: 'Saturne', teinte: [1, 0.87, 0.62], mag: [-9.1, 0.01, 0, 0], e: [9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794] },
    { nom: 'Uranus', teinte: [0.66, 0.93, 0.96], mag: [-7.19, 0, 0, 0], e: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.9542763, 0.40805281, 74.01692503, 0.04240589] },
    { nom: 'Neptune', teinte: [0.45, 0.62, 1], mag: [-6.87, 0, 0, 0], e: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664] }];
  function autour(e, T) {   // position autour du soleil, plan de l'écliptique
    var v = []; for (var i = 0; i < 12; i += 2) v.push(e[i] + e[i + 1] * T);
    var w = (v[4] - v[5]) * RAD, n = v[5] * RAD, inc = v[2] * RAD, M = (mod(v[3] - v[4] + 180) - 180) * RAD, E = M; for (i = 0; i < 7; i++) E -= (E - v[1] * Math.sin(E) - M) / (1 - v[1] * Math.cos(E));
    var x = v[0] * (Math.cos(E) - v[1]), y = v[0] * Math.sqrt(1 - v[1] * v[1]) * Math.sin(E), a = x * Math.cos(w) - y * Math.sin(w), b = x * Math.sin(w) + y * Math.cos(w);
    return [a * Math.cos(n) - b * Math.sin(n) * Math.cos(inc), a * Math.sin(n) + b * Math.cos(n) * Math.cos(inc), b * Math.sin(inc)];
  }
  // m : voûte du lieu. Rend [{ nom, teinte, dir (repère des étoiles), mag, cap, haut }]
  function planetes(quand, m) {
    var T = jours(quand) / 36525, t = autour(TERRE, T), e = 23.43928 * RAD, R = Math.hypot(t[0], t[1], t[2]);
    return PLANETES.map(function (p) {
      var h = autour(p.e, T), r = Math.hypot(h[0], h[1], h[2]), g = h.map(function (v, i) { return v - t[i]; }), D = Math.hypot(g[0], g[1], g[2]);
      h = autour(p.e, T - D * 0.0057755 / 36525); g = h.map(function (v, i) { return v - t[i]; }); D = Math.hypot(g[0], g[1], g[2]);   // la lumière met un moment à venir
      var i = Math.acos(borne((r * r + D * D - R * R) / (2 * r * D), -1, 1)) / RAD, k = p.mag, d = [g[0] / D, (g[1] * Math.cos(e) - g[2] * Math.sin(e)) / D, (g[1] * Math.sin(e) + g[2] * Math.cos(e)) / D], o = place(d, m);
      return { nom: p.nom, teinte: p.teinte, dir: d, mag: k[0] + i * (k[1] + i * (k[2] + i * k[3])) + 5 * Math.log10(r * D), cap: o.cap, haut: o.haut };
    });
  }
  // Pôle nord de la lune (à 1,5° près, celui de l'écliptique) : il oriente ses taches
  var POLE = [0, -Math.sin(23.43928 * RAD), Math.cos(23.43928 * RAD)];

  // Lever et coucher dans la journée qui commence à t0 : f(t) rend la hauteur en radians ; null si l'astre ne se lève ou ne se couche pas ce jour-là
  function passages(f, t0, seuil) {
    var pas = 600000, r = { lever: null, coucher: null }, a = f(t0) - seuil; seuil = seuil || 0;
    for (var t = t0 + pas; t <= t0 + 86400000; t += pas) { var b = f(t) - seuil; if (a < 0 && b >= 0 && r.lever == null) r.lever = t - pas * b / (b - a); if (a >= 0 && b < 0 && r.coucher == null) r.coucher = t - pas * b / (b - a); a = b; }
    return r;
  }

  // ---------- Couleur du ciel ----------
  // Unités : kilomètres. trouble : épaisseur optique des poussières (0,05 air très pur, 0,1 à 0,2 courant, 0,5 brume sèche ou sable du Sahara)
  var RT = 6371, RA = 6451, AIR = [0.005802, 0.013558, 0.0331], OZ = [0.00065, 0.001881, 0.000085], COUL = [0.78, 1, 1.31], NH = 24, NM = 64;
  function matiere(h, tr) { return [Math.exp(-h / 8), Math.exp(-h / 1.2) * tr / 1.2, Math.max(0, 1 - Math.abs(h - 25) / 15)]; }
  function sortie(r, mu, rayon) { var b = r * mu, q = b * b - r * r + rayon * rayon; return q < 0 ? -1 : -b + Math.sqrt(q); }
  var prepare = {};
  function table(tr) {   // ce qui reste de la lumière du soleil à chaque altitude, selon sa hauteur
    var c = tr.toFixed(3); if (prepare[c]) return prepare[c];
    var t = new Float32Array((NH + 1) * (NM + 1) * 3);
    for (var i = 0; i <= NH; i++) for (var j = 0; j <= NM; j++) {
      var h = 80 * Math.pow(i / NH, 2), mu = -0.25 + 1.25 * Math.pow(j / NM, 1.6), r = RT + h + 0.001, bas = r * r * (1 - mu * mu), o = (i * (NM + 1) + j) * 3, p = [0, 0, 0];
      if (mu < 0 && bas < RT * RT) continue;   // derrière la Terre : nuit
      var L = sortie(r, mu, RA), n = 40; for (var k = 0; k < n; k++) { var s = L * Math.pow((k + 0.5) / n, 2), ds = L * (2 * k + 1) / (n * n), m = matiere(Math.sqrt(r * r + s * s + 2 * r * s * mu) - RT, tr); p[0] += m[0] * ds; p[1] += m[1] * ds; p[2] += m[2] * ds; }
      for (k = 0; k < 3; k++) t[o + k] = Math.exp(-(p[0] * AIR[k] + p[1] * COUL[k] * 1.08 + p[2] * OZ[k]));
    }
    var cles = Object.keys(prepare); if (cles.length > 6) delete prepare[cles[0]];
    return prepare[c] = t;
  }
  function reste(t, h, mu, k) {
    var u = Math.sqrt(borne(h, 0, 80) / 80) * NH, v = mu <= -0.25 ? 0 : Math.pow(borne((mu + 0.25) / 1.25, 0, 1), 0.625) * NM, i = Math.min(NH - 1, Math.floor(u)), j = Math.min(NM - 1, Math.floor(v)), o = (i * (NM + 1) + j) * 3 + k; u -= i; v -= j;
    return (t[o] * (1 - v) + t[o + 3] * v) * (1 - u) + (t[o + (NM + 1) * 3] * (1 - v) + t[o + (NM + 2) * 3] * v) * u;
  }
  // Lumière venue d'une direction : haut (radians) au-dessus de l'horizon, az : écart au soleil, hs : hauteur du soleil
  function rayon(t, tr, haut, az, hs, out) {
    var mu = Math.max(0.002, Math.sin(haut)), r = RT + 0.3, L = sortie(r, mu, RA), n = 20, sm = Math.sin(hs), c = Math.cos(haut) * Math.cos(hs) * Math.cos(az) + Math.sin(haut) * sm, tau = [0, 0, 0], g = 0.76, k;
    var fr = 0.0597 * (1 + c * c), fm = 0.1194 * (1 - g * g) * (1 + c * c) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)); out[0] = out[1] = out[2] = 0;
    for (var i = 0; i < n; i++) {
      var s = L * Math.pow((i + 0.5) / n, 2), ds = L * (2 * i + 1) / (n * n), q = Math.sqrt(r * r + s * s + 2 * r * s * mu), h = q - RT, m = matiere(h, tr);
      // hauteur du soleil vue de ce point (la Terre est ronde : loin vers le couchant, il est encore levé)
      var ms = (r * sm + s * c) / q;
      for (k = 0; k < 3; k++) {
        var ext = m[0] * AIR[k] + m[1] * COUL[k] * 1.08 + m[2] * OZ[k], att = Math.exp(-(tau[k] + ext * ds / 2)); tau[k] += ext * ds;
        var dif = m[0] * AIR[k], pou = m[1] * COUL[k];
        // second terme : la lumière qui a déjà rebondi plusieurs fois, sans direction
        out[k] += att * ds * ((dif * fr + pou * fm) * reste(t, h, ms, k) + (dif + pou * 0.4) * 0.026 * reste(t, h + 14, ms + 0.1, k));
      }
    }
    return out;
  }
  var LX = 40, LY = 28;
  // Image du ciel (LX × LY, rouge-vert-bleu-1 en nombres) : en largeur l'écart au soleil (0 à 180°, serré près de lui), en hauteur le carré de la
  // hauteur sur l'horizon. cible : clarté moyenne voulue (l'œil s'adapte : le crépuscule n'est pas mille fois plus sombre à nos yeux).
  function ciel(hs, trouble, cible) {
    var tr = Math.round(borne(trouble, 0.03, 1.2) * 50) / 50, t = table(tr), im = new Float32Array(LX * LY * 4), v = [0, 0, 0], som = 0, i, j, k, o = 0;
    for (j = 0; j < LY; j++) for (i = 0; i < LX; i++) {
      rayon(t, tr, Math.pow(j / (LY - 1), 2) * Math.PI / 2, Math.pow(i / (LX - 1), 1.5) * Math.PI, hs, v);
      im[o++] = v[0]; im[o++] = v[1]; im[o++] = v[2]; im[o++] = 1; if (i > 12) som += 0.25 * v[0] + 0.6 * v[1] + 0.15 * v[2];
    }
    som /= LY * (LX - 13); var ex = -(0.62 + 0.3 * (1 - borne(Math.abs(hs / RAD) / 6, 0, 1))) * Math.log(1 - borne(cible, 0.001, 0.9)) / Math.max(som, 1e-9), moy = function (j) { var s = [0, 0, 0]; for (var i = 0; i < LX; i++) for (var k = 0; k < 3; k++) s[k] += im[(j * LX + i) * 4 + k] / LX; return s; };
    // Rendu réglé sur de vraies photos (caméras de montagne, matin, midi et couchant) : teinte de la lumière du jour, couleurs un peu ravivées, pellicule
    var ras = 1 - borne(Math.abs(hs / RAD) / 6, 0, 1);   // soleil au ras de l'horizon : la bande du bas tire vers l'orangé, tout autour
    for (o = 0; o < im.length; o += 4) { var ch = ras * Math.exp(-6 * Math.pow(Math.floor(o / 4 / LX) / (LY - 1), 2) * Math.PI / 2), rv = [im[o] * 0.743 * (1 + 0.12 * ch), im[o + 1], im[o + 2] * 1.503 * (1 - 0.4 * ch)], gr = 0.25 * rv[0] + 0.6 * rv[1] + 0.15 * rv[2]; // tout près du soleil, la pellicule sature en douceur, vers un blanc doré
      var f = gr * ex, vive = borne((f - 1.1) / 3, 0, 1), sat = 1.34 - 0.75 * vive, red = f > 1.1 ? (1.1 + (f - 1.1) / (1 + (f - 1.1) / 1.3)) / f : 1, dore = [1 + 0.1 * ras * vive, 1 - 0.12 * ras, 1];
      for (k = 0; k < 3; k++) { var q = Math.pow(1 - Math.exp(-Math.max(gr * 0.04, gr + (rv[k] - gr) * sat) * ex * red * dore[k]), 1 / 1.904), sable = borne((tr - 0.35) / 0.5, 0, 1) * 0.6 * borne(hs / RAD / 10, 0, 1); im[o + k] = q; if (sable) { var l = Math.pow(1 - Math.exp(-f * red), 1 / 1.904) * 0.96; im[o + k] = q + (l * [1.04, 0.95, 0.8][k] - q) * sable; } } }
    return { im: im, l: LX, h: LY, zenith: moy(LY - 1), horizon: moy(1), soleil: [0, 1, 2].map(function (k) { return reste(t, 0.3, Math.sin(hs), k); }),
      // au couchant, les nuages d'altitude voient encore le soleil quand le sol ne le voit plus
      nues: [[1.5, 1.2], [4, 2], [9, 3]].map(function (n) { return [0, 1, 2].map(function (k) { return hs / RAD + n[1] < -0.5 ? 0 : reste(t, n[0], Math.sin(hs + n[1] * RAD), k); }); }) };
  }

  var A = { lune: lune, phase: phase, planetes: planetes, place: place, passages: passages, POLE: POLE, ciel: ciel };
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else racine.SMAstres = A;
})(typeof window !== 'undefined' ? window : this);
