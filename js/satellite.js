'use strict';
/* Les nuages vus par le satellite Meteosat (EUMETSAT, images publiques, une toutes les 10 minutes, environ 1 km par point).
   - l'infrarouge, de jour comme de nuit, donne la température du sommet des nuages ; il fait 6,5 °C de moins par kilomètre : on en tire leur altitude ;
   - la nuit, l'image « brouillard » montre les nuages bas ; au lever et au coucher du soleil aucune des deux n'est lisible : on prend la dernière bonne image ;
   - de jour, l'image « type de nuage » montre aussi les nuages bas, presque aussi doux que le sol pour l'infrarouge, et ne les confond pas avec la neige.
   Le lieu envoyé est arrondi à 5 km environ. SMSatellite.demander(lat, lon, quand, temps) → { t, n, demi, c, bas, moyen, haut } ou null. */
(function () {
  var RAD = Math.PI / 180, R = 6378137, MIN = 60000, N = 160, DEMI = 90000, garde = new Map();
  function doux(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
  function image(couche, b, t) {
    return new Promise(function (ok, non) {
      var i = new Image(), m = setTimeout(function () { i.src = ''; non(new Error('trop long')); }, 30000); i.crossOrigin = 'anonymous';
      i.onload = function () { clearTimeout(m); var c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = N; g.drawImage(i, 0, 0); try { ok(g.getImageData(0, 0, N, N).data); } catch (e) { non(e); } };
      i.onerror = function () { clearTimeout(m); non(new Error('image absente')); };
      i.src = 'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=' + couche + '&styles=&crs=EPSG:3857&bbox=' + b.map(Math.round).join(',') + '&width=' + N + '&height=' + N + '&format=image/png&time=' + new Date(t).toISOString().slice(0, 19) + 'Z';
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
    p = Promise.all([image('mtg_fd:ir105_hrfi', b, t), image(jour ? 'mtg_fd:rgb_cloudtype' : 'mtg_fd:rgb_fog', b, tb).catch(function () { return null; }), SMAlti.zone('alti', 9, b).catch(function () { return null; })]).then(function (r) {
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
  window.SMSatellite = { demander: demander, heure: heure };
})();
