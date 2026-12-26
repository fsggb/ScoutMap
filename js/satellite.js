'use strict';
/* Les nuages vus par le satellite Meteosat (EUMETSAT, images publiques, une toutes les 10 minutes, environ 1 km par point).
   - l'infrarouge, de jour comme de nuit, donne la température du sommet des nuages ; il fait 6,5 °C de moins par kilomètre : on en tire leur altitude ;
   - la nuit, l'image « brouillard » montre les nuages bas ; au lever et au coucher du soleil aucune des deux n'est lisible : on prend la dernière bonne image ;
   - de jour, l'image « type de nuage » montre aussi les nuages bas, presque aussi doux que le sol pour l'infrarouge, et ne les confond pas avec la neige.
   Le lieu envoyé est arrondi à 5 km environ. SMSatellite.demander(lat, lon, quand, temps) → { t, n, demi, c, bas, moyen, haut } ou null. */
(function () {
  var RAD = Math.PI / 180, R = 6378137, MIN = 60000, N = 160, DEMI = 90000, garde = new Map();
  function doux(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function image(couche, b, t, N, clair) {   // N : nombre de points de côté
    if (window.SMReseau && SMReseau.econome()) return Promise.reject(new Error('réseau à ménager'));   // les nuages viennent alors de la prévision
    return new Promise(function (ok, non) {
      var i = new Image(), m = setTimeout(function () { i.src = ''; non(new Error('trop long')); }, 40000); i.crossOrigin = 'anonymous';
      i.onload = function () { clearTimeout(m); var c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = N; g.drawImage(i, 0, 0); try { ok(g.getImageData(0, 0, N, N).data); } catch (e) { non(e); } };
      i.onerror = function () { clearTimeout(m); non(new Error('image absente')); };
      i.src = 'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=' + couche + '&styles=&crs=EPSG:3857&bbox=' + b.map(Math.round).join(',') + '&width=' + N + '&height=' + N + '&format=image/png' + (clair ? '&transparent=true' : '') + '&time=' + new Date(t).toISOString().slice(0, 19) + 'Z';
    });
  }
  // L'heure de la photo à demander : la plus proche dans le passé ; la dernière en date pour les trois heures à venir
  function heure(quand) { var der = Math.floor((Date.now() - 25 * MIN) / (10 * MIN)) * 10 * MIN; return quand > der + 180 * MIN || quand < Date.UTC(2024, 9, 1) ? null : Math.min(der, Math.round(quand / (10 * MIN)) * 10 * MIN); }

  function demander(lat, lon, quand, o) {
    var t = heure(quand); if (t == null || !o || Math.abs(lat) > 65 || Math.abs(lon) > 60) return Promise.resolve(null);
    var la = Math.round(lat * 20) / 20, lo = Math.round(lon * 20) / 20, cle = [la, lo, t].join(), p = garde.get(cle); if (p) return p;
    var k = Math.cos(la * RAD), d = DEMI / k, x = lo * RAD * R, y = Math.log(Math.tan(Math.PI / 4 + la * RAD / 2)) * R, b = [x - d, y - d, x + d, y + d], tb = t, hb = function () { return SMLumiere.soleil(tb, la, lo).haut / RAD; };
    while (hb() <= 9 && hb() >= -7 && t - tb < 200 * MIN) tb -= 10 * MIN;
    var jour = hb() > 9;
    p = Promise.all([image('mtg_fd:ir105_hrfi', b, t, N), image(jour ? 'mtg_fd:rgb_cloudtype' : 'mtg_fd:rgb_fog', b, tb, N).catch(function () { return null; }), SMAlti.zone('alti', 9, b).catch(function () { return null; })]).then(function (r) {
      var ir = r[0], ct = r[1], z = r[2], net = 0.36 + 0.14 * doux(20, 45, hb()), a0 = z ? z.en(lon * RAD * R, Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) * R) : 0, c = new Float32Array(N * N * 3), i, j, q, e, som = [0, 0, 0], ns = 0;
      // Le satellite, au-dessus de l'équateur, voit nos nuages de biais : plus ils sont hauts, plus ils paraissent décalés vers le nord. On les remet à leur place.
      var cb = Math.cos(la * RAD) * Math.cos(lo * RAD), sb = Math.sqrt(1 - cb * cb), biais = 1.05 * sb / (cb - 0.1513), an = Math.atan2(Math.sin(lo * RAD), Math.sin(la * RAD) * Math.cos(lo * RAD)), pas = 2 * DEMI / N / 1000;
      function dec(km) { return [Math.round(km * biais * Math.sin(an) / pas), -Math.round(km * biais * Math.cos(an) / pas)]; }
      var D = [dec(1.5), dec(4.5), dec(9)];
      function lire(i, j) {   // [bas, moyen, haut] apparents en ce point de l'image
        i = Math.max(0, Math.min(N - 1, i)); j = Math.max(0, Math.min(N - 1, j)); var g = (j * N + i) * 4; if (ir[g + 3] < 128) return null;
        var alt = z ? z.en(b[0] + (i + 0.5) / N * 2 * d, b[3] - (j + 0.5) / N * 2 * d) : 0, ecart = o.temp - 0.0065 * (alt - a0) - (32.9 - 0.4237 * ir[g]), h = ecart / 6.5, plein = doux(7, 19, ecart), ha = doux(5, 7, h), ba = 1 - doux(1.8, 3, h);
        var v = [plein * ba, plein * (1 - ba) * (1 - ha), plein * ha]; if (ct) v[0] = Math.max(v[0] * 0.3, (jour ? doux(0.2, net, (Math.min(ct[g + 1], ct[g + 2]) - 0.3 * ct[g]) / 255) : doux(110, 170, ct[g + 1]) * doux(100, 130, ct[g + 2])) * (1 - 0.7 * v[1])); else v[0] = Math.max(v[0], o.bas / 100);
        if (ct && jour) v[2] = Math.max(v[2], doux(0.35, 0.9, ct[g] / 255) * 0.9);   // rouge : voile fin de haute altitude, transparent pour l'infrarouge
        return v;
      }
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) { var pres = Math.hypot(i - N / 2, j - N / 2) * pas < 18; if (pres) ns++; for (e = 0; e < 3; e++) { q = lire(i + D[e][0], j + D[e][1]); if (!q) throw new Error('image incomplète'); c[(j * N + i) * 3 + e] = q[e]; if (pres) som[e] += q[e]; } }
      // Mer de nuages : si, autour d'ici, seuls les points bas sont couverts, c'est du brouillard qui remplit les vallées. Son dessus est à l'altitude qui sépare le mieux les deux.
      var mer = null, pts = [], cv = 0, tv = 0; if (ct && z && window.SMNeige) {
        for (j = 2; j < N; j += 2) for (i = 2; i < N; i += 2) { if (Math.hypot(i - N / 2, j - N / 2) * pas > 45) continue; q = (j * N + i) * 3; if (c[q + 1] + c[q + 2] > 0.4) continue; var nu = c[q] < 0.35; pts.push([z.en(b[0] + (i + 0.5) / N * 2 * d, b[3] - (j + 0.5) / N * 2 * d), nu]); }
        mer = SMNeige.mer(pts);
        // la photo a des points de 1 km : on élargit d'un point, ce sont les pentes qui arrêtent le brouillard
        if (mer != null) { var c0 = c.slice(); for (j = 1; j < N - 1; j++) for (i = 1; i < N - 1; i++) { q = (j * N + i) * 3; c[q] = Math.max(c0[q], 0.95 * Math.max(c0[q - 3], c0[q + 3], c0[q - 3 * N], c0[q + 3 * N])); } }
      }
      return { mer: mer, t: t, n: N, demi: DEMI, c: c, bas: 100 * som[0] / ns, moyen: 100 * som[1] / ns, haut: 100 * som[2] / ns, jour: !!ct };
    });
    garde.set(cle, p); p.catch(function () { garde.delete(cle); }); if (garde.size > 12) garde.delete(garde.keys().next().value);
    return p;
  }
  // ---------- Vus d'en haut (js/air.js) : images { n, b (mercator de 0 à 1), d (r : sommet / 13 km, g : couverture, b : pluie, a : épaisseur), pluie, flou } ----------
  var large = new Map(), TOUR = 2 * Math.PI * R;
  function garder(cle, f) { var p = large.get(cle); if (p) return p; p = f(); large.set(cle, p); p.catch(function () { large.delete(cle); }); if (large.size > 6) large.delete(large.keys().next().value); return p; }
  function carre(b) { return [b[0] / TOUR + 0.5, 0.5 - b[3] / TOUR, b[2] / TOUR + 0.5, 0.5 - b[1] / TOUR]; }
  // Le masque du satellite a de gros carreaux : on en arrondit les bords
  function lisser(d, n) {
    var g = new Uint8Array(n * n), i, j, k; for (i = 0; i < n * n; i++) g[i] = d[i * 4 + 1];
    for (j = 1; j < n - 1; j++) for (i = 1; i < n - 1; i++) { k = j * n + i; d[k * 4 + 1] = (g[k] * 4 + (g[k - 1] + g[k + 1] + g[k - n] + g[k + n]) * 2 + g[k - n - 1] + g[k - n + 1] + g[k + n - 1] + g[k + n + 1]) >> 4; }
  }
  // Le calcul se fait par bandes, en rendant la main entre deux : la carte reste fluide pendant ce temps
  function bandes(n, ligne) {
    return new Promise(function (ok, ko) { var j = 0; (function suite() { try { var t = performance.now(); while (j < n && performance.now() - t < 10) ligne(j++); } catch (e) { ko(e); return; } if (j < n) setTimeout(suite, 0); else ok(); })(); });
  }
  function borne(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  // Le monde entier (tous les satellites réunis, une image toutes les 3 heures) : on compare la température vue d'en haut à celle, habituelle, du sol
  function monde(quand) {
    var t = Math.floor(Math.min(quand, Date.now() - 40 * MIN) / (180 * MIN)) * 180 * MIN, n = SMPuissance.niveau() ? 1024 : 512, D = TOUR / 2; if (quand > Date.now() + 180 * MIN || quand < Date.UTC(2021, 5, 7)) return Promise.resolve(null);
    function lireM(t) { return image('mumi:worldcloudmap_ir108', [-D, -D, D, D], t, n, true); }
    return garder('m' + t + n, function () { return Promise.all([lireM(t).catch(function () { return lireM(t - 180 * MIN); }), image('msg_fes:clm', [-D, -D, D, D], t, n, true).catch(function () { return null; })]).then(function (l) {   // le masque ajoute les nuages bas, tièdes, sur l'Europe, l'Afrique et l'Atlantique
      var a = l[0], ma = l[1];
      var d = new Uint8Array(n * n * 4), sa = 11 * Math.sin((t / 86400000 - 109) / 365.25 * 2 * Math.PI);   // l'hémisphère en hiver est plus froid
      return bandes(n, function (j) { var la = Math.atan(Math.sinh(Math.PI * (1 - 2 * (j + 0.5) / n))) / RAD, e = Math.max(0, Math.abs(la - sa) - 6), ref = Math.max(-38, 27 - 0.0098 * e * e), bord = 1 - doux(62, 74, Math.abs(la)); for (var i = 0; i < n; i++) {
        var q = (j * n + i) * 4; if (a[q + 3] < 200) continue; var ec = ref - (62.6 - 0.592 * a[q]); d[q] = borne(Math.max(1.5, Math.min(13, ec / 6.5 + 0.8)) / 13 * 255); var co = doux(9, 34, ec) * bord; if (ma && ma[q + 3] > 128) co = ma[q] > 128 ? Math.max(co, 0.72) : co * 0.4; d[q + 1] = borne(co * 255); d[q + 3] = borne(doux(34, 60, ec) * 255);
      } }).then(function () {       lisser(d, n); return { n: n, b: [0, 0, 1, 1], d: d, t: t }; });
    }); });
  }
  // Autour du lieu (2 200 km) : température fine, masque des nuages (jour et nuit) et pluie qui tombe vraiment
  function region(lat, lon, quand) {
    var t = heure(quand); if (t == null || Math.abs(lat) > 62 || Math.abs(lon) > 55) return Promise.resolve(null);
    var la = Math.round(lat), lo = Math.round(lon), n = [384, 640, 1024][SMPuissance.niveau()], k = Math.cos(la * RAD), dm = 1100000 / k, x = lo * RAD * R, y = Math.log(Math.tan(Math.PI / 4 + la * RAD / 2)) * R, b = [x - dm, y - dm, x + dm, y + dm], tm = Math.floor(t / (15 * MIN)) * 15 * MIN;
    return garder(['r', la, lo, t, n].join(), function () { return Promise.all([image('mtg_fd:ir105_hrfi', b, t, n), image('msg_fes:clm', b, tm, n, true).catch(function () { return null; }), image('msg_fes:h60b', b, tm, n >> 1, true).catch(function () { return null; }),
      SMLumiere.soleil(t, la, lo).haut > 12 * RAD ? image('mtg_fd:rgb_geocolour', b, t, n).catch(function () { return null; }) : null]).then(function (r) {   // de jour, la vraie photo donne le grain des nuages
      var ir = r[0], ma = r[1], pl = r[2], ph = r[3], d = new Uint8Array(n * n * 4), i, j, q, C = 24, som = new Float32Array(C * C), nb = new Float32Array(C * C), tout = 0, nt = 0;
      function nu(q) { return !ma || ma[q + 3] < 128 || ma[q] < 128; }   // blanc : nuage ; vert ou bleu : terre ou mer dégagée
      function deg(q) { return 32.9 - 0.4237 * ir[q]; }
      for (j = 0; j < n; j += 2) for (i = 0; i < n; i += 2) { q = (j * n + i) * 4; if (!ma || !nu(q)) continue; var o = Math.floor(j * C / n) * C + Math.floor(i * C / n); som[o] += deg(q); nb[o]++; tout += deg(q); nt++; }
      var moy = nt > 200 ? tout / nt : 18 - 0.0075 * la * la + 8 * Math.sin((t / 86400000 - 109) / 365.25 * 2 * Math.PI), sol = Float32Array.from(som, function (v, o) { return nb[o] > 12 ? v / nb[o] : NaN; });
      for (var tour = 0; tour < C; tour++) { var s2 = sol.slice(); for (o = 0; o < C * C; o++) if (isNaN(sol[o])) { var a = 0, m = 0; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (v) { var X = o % C + v[0], Y = Math.floor(o / C) + v[1]; if (X < 0 || Y < 0 || X >= C || Y >= C || isNaN(sol[Y * C + X])) return; a += sol[Y * C + X]; m++; }); if (m) s2[o] = a / m; } sol = s2; }
      function ref(i, j) { var X = Math.max(0, Math.min(C - 1.001, i * C / n - 0.5)), Y = Math.max(0, Math.min(C - 1.001, j * C / n - 0.5)), a = Math.floor(X), c = Math.floor(Y), f = X - a, g = Y - c, p = c * C + a, v = (sol[p] * (1 - f) + sol[p + 1] * f) * (1 - g) + (sol[p + C] * (1 - f) + sol[p + C + 1] * f) * g; return isNaN(v) ? moy : v; }
      return bandes(n, function (j) {
        var i, q, laj = Math.atan(Math.sinh((b[3] - (j + 0.5) / n * 2 * dm) / R)), pas = 2 * dm / n * Math.cos(laj) / 1000;
        for (i = 0; i < n; i++) {
          // le satellite voit les nuages de biais : on va lire la température là où le nuage paraît être, pas au-dessus de sa vraie place
          var lor = (b[0] + (i + 0.5) / n * 2 * dm) / R, cb = Math.cos(laj) * Math.cos(lor), bi = 1.05 * Math.sqrt(Math.max(0, 1 - cb * cb)) / Math.max(0.12, cb - 0.1513), an = Math.atan2(Math.sin(lor), Math.sin(laj) * Math.cos(lor)), sx = bi * Math.sin(an) / pas, sy = -bi * Math.cos(an) / pas, h = 0, ii = i, jj = j, ec = 0, rf = ref(i, j);
          for (var e = 0; e < 3; e++) { ii = Math.max(0, Math.min(n - 1, Math.round(i + sx * h))); jj = Math.max(0, Math.min(n - 1, Math.round(j + sy * h))); ec = rf - deg((jj * n + ii) * 4); h = Math.max(0, Math.min(13, ec / 6.5)); }
          q = (j * n + i) * 4; var qq = (jj * n + ii) * 4; if (ir[qq + 3] < 128) continue; var vu = ma ? !nu(qq) : ec > 14, co = vu ? (ph ? 0.4 + 0.6 * doux(70, 205, Math.min(ph[qq], ph[qq + 1], ph[qq + 2])) : Math.max(0.66, doux(4, 30, ec))) : doux(16, 40, ec) * 0.45;
          d[q] = borne(Math.max(1.6, Math.min(13, h + 0.4)) / 13 * 255); d[q + 1] = borne(co * 255); d[q + 3] = borne(doux(28, 52, ec) * 255);
          if (pl) { var qp = ((jj >> 1) * (n >> 1) + (ii >> 1)) * 4, f0 = pl[qp + 3] / 255; if (f0 > 0.3) { d[q + 2] = borne((0.35 + 0.65 * doux(250, 90, pl[qp])) * f0 * 255); d[q + 3] = Math.max(d[q + 3], 200); d[q + 1] = Math.max(d[q + 1], 215); } }
        }
      }).then(function () { lisser(d, n); return { n: n, b: carre(b), d: d, pluie: !!pl, t: t }; });
    }); });
  }
  // Quand le satellite ne peut pas répondre (demain, après-demain) : la prévision en 36 points autour du lieu. L'étendue est bonne, la forme est une illustration.
  function prevue(lat, lon, quand) {
    if (quand < Date.now() - 80 * 86400000 || quand > Date.now() + 15 * 86400000 || Math.abs(lat) > 70) return Promise.resolve(null);
    var la = Math.round(lat), lo = Math.round(lon), C = 6, k = Math.cos(la * RAD), dm = 800000 / k, x = lo * RAD * R, y = Math.log(Math.tan(Math.PI / 4 + la * RAD / 2)) * R, b = [x - dm, y - dm, x + dm, y + dm], jour = new Date(quand).toISOString().slice(0, 10), A = [], O = [], i, j;
    for (j = 0; j < C; j++) for (i = 0; i < C; i++) { A.push((Math.atan(Math.sinh((b[3] - j / (C - 1) * 2 * dm) / R)) / RAD).toFixed(2)); O.push(((b[0] + i / (C - 1) * 2 * dm) / R / RAD).toFixed(2)); }
    return garder(['p', la, lo, jour].join(), function () { return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + A.join() + '&longitude=' + O.join() + '&hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation&timeformat=unixtime&start_date=' + jour + '&end_date=' + jour).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }); }).then(function (l) {
      var n = 96, d = new Uint8Array(n * n * 4), T = l[0].hourly.time, h = 0; while (h < T.length - 2 && T[h + 1] * 1000 <= quand) h++; var f = Math.max(0, Math.min(1, (quand / 1000 - T[h]) / 3600));
      var g = l.map(function (p) { return ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation'].map(function (c) { var v = p.hourly[c]; return (v[h] || 0) * (1 - f) + (v[h + 1] || 0) * f; }); });
      for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) { var X = i / (n - 1) * (C - 1.001), Y = j / (n - 1) * (C - 1.001), a = Math.floor(X), c = Math.floor(Y), u = doux(0, 1, X - a), w = doux(0, 1, Y - c), v = [0, 1, 2, 3].map(function (e) { return (g[c * C + a][e] * (1 - u) + g[c * C + a + 1][e] * u) * (1 - w) + (g[c * C + C + a][e] * (1 - u) + g[c * C + C + a + 1][e] * u) * w; }), q = (j * n + i) * 4, s = v[0] + v[1] + v[2] * 0.7;
        d[q] = borne((s ? (v[0] * 2.2 + v[1] * 5 + v[2] * 0.7 * 9.5) / s : 2) / 13 * 255); d[q + 1] = borne(255 * (1 - (1 - v[0] / 100) * (1 - v[1] / 100) * (1 - 0.6 * v[2] / 100))); d[q + 2] = borne(v[3] < 0.1 ? 0 : 80 + 45 * v[3]); d[q + 3] = borne(v[3] < 0.1 ? v[1] * 0.8 : 220); }
      return { n: n, b: carre(b), d: d, pluie: true, flou: true, t: quand };
    });
  }
  window.SMSatellite = { demander: demander, heure: heure, monde: monde, region: region, prevue: prevue };
})();
