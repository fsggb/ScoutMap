'use strict';
/* Météo heure par heure d'un lieu, et voûte étoilée. Deux services gratuits et sans compte : Open-Meteo d'abord (visibilité, rafales, jours passés),
   MET Norway si le premier ne répond pas. Le lieu envoyé est arrondi à 2 km environ. Calculs purs testés dans tests/unit.test.js. */
(function (racine) {
  var H = 3600000, RAD = Math.PI / 180;
  function borne(x, a, b) { return Math.max(a, Math.min(b, x)); }

  // Hauteur de la base des nuages bas au-dessus du sol : l'air qui monte se refroidit, le nuage naît quand il devient saturé (125 m par degré d'écart)
  function base(temp, rosee) { return borne(125 * (temp - rosee), 80, 2600); }
  // Visibilité estimée (mètres) quand le service ne la donne pas : brouillard, pluie ou neige, humidité de l'air
  function visibilite(hum, pluie, brouillard, temp) {
    var v = Math.max(8000, 60000 * Math.min(1, Math.pow(Math.max(0.5, 100 - hum) / 50, 0.7)));   // les poussières gonflent dans l'air humide
    if (pluie > 0) v = Math.min(v, (temp < 1 ? 2500 : 12000) / Math.pow(Math.max(0.3, pluie), 0.7));
    if (brouillard > 50) v = Math.min(v, 1500 - 13 * brouillard);
    return Math.max(100, v);
  }

  // Les deux réponses, ramenées à la même liste d'heures. Vent en km/h, nuages en %, base et visibilité en mètres, dir : d'où vient le vent.
  function deOpenMeteo(j) {
    var h = j.hourly, out = [];
    h.time.forEach(function (t, i) {
      if (h.temperature_2m[i] == null) return;
      var n = function (k, d) { return h[k] && h[k][i] != null ? h[k][i] : d; }, temp = h.temperature_2m[i], hum = n('relative_humidity_2m', 70), pluie = n('precipitation', 0), code = n('weather_code', 0);
      var vue = n('visibility', null);
      out.push({ t: t * 1000, temp: temp, hum: hum, pluie: pluie, bas: n('cloud_cover_low', 0), moyen: n('cloud_cover_mid', 0), haut: n('cloud_cover_high', 0),
        vis: vue == null ? visibilite(hum, pluie, code === 45 || code === 48 ? 95 : 0, temp) : Math.max(50, vue), visEstimee: vue == null, base: base(temp, n('dew_point_2m', temp - 5)),
        vent: n('wind_speed_10m', 0), raf: n('wind_gusts_10m', null), dir: n('wind_direction_10m', 0), orage: code >= 95 });
    });
    return { source: 'Open-Meteo', lien: 'https://open-meteo.com/', heures: out };
  }
  function deMet(j) {
    return { source: 'MET Norway', lien: 'https://www.met.no/', heures: j.properties.timeseries.map(function (x) {
      var d = x.data.instant.details, s1 = x.data.next_1_hours, s6 = x.data.next_6_hours, pluie = s1 ? s1.details.precipitation_amount || 0 : s6 && s6.details ? (s6.details.precipitation_amount || 0) / 6 : 0;
      var temp = d.air_temperature, hum = d.relative_humidity;
      return { t: Date.parse(x.time), temp: temp, hum: hum, pluie: pluie, bas: d.cloud_area_fraction_low || 0, moyen: d.cloud_area_fraction_medium || 0, haut: d.cloud_area_fraction_high || 0,
        vis: visibilite(hum, pluie, d.fog_area_fraction || 0, temp), visEstimee: true, base: base(temp, d.dew_point_temperature == null ? temp - 5 : d.dew_point_temperature),
        vent: d.wind_speed * 3.6, raf: d.wind_speed_of_gust == null ? null : d.wind_speed_of_gust * 3.6, dir: d.wind_from_direction || 0, orage: /thunder/.test(s1 ? s1.summary.symbol_code : '') };
    }) };
  }
  // Le temps à un instant donné, entre deux heures connues ; null en dehors de ce que l'on sait
  function a(liste, t) {
    var n = liste.length; if (!n || t < liste[0].t - H / 2 || t > liste[n - 1].t + H) return null;
    var i = 0, k = n - 1; while (k - i > 1) { var m = (i + k) >> 1; if (liste[m].t <= t) i = m; else k = m; }
    var p = liste[i], q = liste[k] || p, f = q.t > p.t ? borne((t - p.t) / (q.t - p.t), 0, 1) : 0, o = { t: t, visEstimee: p.visEstimee, orage: (f < 0.5 ? p : q).orage };
    if (q.t - p.t > 6.5 * H) return null;
    ['temp', 'hum', 'pluie', 'bas', 'moyen', 'haut', 'vent', 'base'].forEach(function (c) { o[c] = p[c] + (q[c] - p[c]) * f; });
    o.vis = Math.exp(Math.log(p.vis) + (Math.log(q.vis) - Math.log(p.vis)) * f);
    o.raf = p.raf == null || q.raf == null ? null : p.raf + (q.raf - p.raf) * f;
    var d = ((q.dir - p.dir + 540) % 360) - 180; o.dir = (p.dir + d * f + 360) % 360;
    return o;
  }
  // Confiance : 2 bonne, 1 moyenne, 0 simple tendance. Elle baisse avec l'éloignement, et quand deux services indépendants ne disent pas pareil.
  function fiabilite(t, now, p, q) {
    var d = (t - now) / (24 * H), n = d <= 2.5 ? 2 : d <= 5.5 ? 1 : 0, r = { note: n, accord: null }; if (d < -0.1 || !p) return null;
    if (q) { r.accord = Math.abs(p.temp - q.temp) < 4 && Math.abs(p.vent - q.vent) < 18 && Math.abs(couvert(p) - couvert(q)) < 50 && (p.pluie >= 0.4) === (q.pluie >= 0.4); if (!r.accord) r.note = Math.max(0, n - 1); } else r.note = Math.min(1, n);   // sans recoupement, jamais « fiable »
    return r;
  }
  // Part du ciel couverte, tous étages confondus ; les voiles d'altitude comptent moins
  function couvert(o) { return 100 * (1 - (1 - o.bas / 100) * (1 - o.moyen / 100) * (1 - 0.5 * o.haut / 100)); }
  function mots(o, nuit) {
    if (o.orage) return 'Orages';
    if (o.vis < 1000) return 'Brouillard';
    if (o.pluie >= 0.1) return o.temp < 1 ? (o.pluie > 1.5 ? 'Forte neige' : 'Neige') : o.pluie > 4 ? 'Forte pluie' : o.pluie > 0.5 ? 'Pluie' : 'Pluie faible';
    var c = couvert(o);
    return c < 12 ? (nuit ? 'Ciel étoilé' : 'Grand soleil') : c < 40 ? 'Peu nuageux' : c < 70 ? 'Nuageux' : c < 92 ? 'Très nuageux' : 'Couvert';
  }
  // Clarté du dehors : mot courant et ordre de grandeur en lux. haut : hauteur du soleil (radians)
  function lumiere(haut, o) {
    var h = haut / RAD, c = o ? couvert(o) / 100 : 0;
    if (h < -12) return { mot: 'nuit', lux: 0 }; if (h < -6) return { mot: 'presque nuit', lux: 1 }; if (h < 0) return { mot: 'pénombre', lux: 100 };
    var l = 120000 * Math.pow(Math.sin(haut), 1.15) * (1 - 0.78 * Math.pow(c, 2.5)) * (o && o.vis < 1000 ? 0.7 : 1);
    return { mot: l > 45000 ? 'très forte' : l > 15000 ? 'forte' : l > 4000 ? 'moyenne' : 'faible', lux: l };
  }
  // Où regarde le dos du téléphone, d'après ses trois angles (degrés) : cap et hauteur en degrés
  function regard(alpha, beta, gamma) {
    var a = alpha * RAD, b = beta * RAD, g = gamma * RAD, x = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g)), y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g)), z = -Math.cos(b) * Math.cos(g);
    return { cap: (Math.atan2(x, y) / RAD + 360) % 360, haut: Math.asin(borne(z, -1, 1)) / RAD };
  }
  function vers(dir) { return ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'][Math.round(dir / 45) % 8]; }

  // Voûte étoilée : matrice (en colonnes) qui passe des coordonnées fixes des étoiles au repère du lieu (est, nord, haut)
  // (l'axe de la Terre tourne lentement : 50 secondes d'arc par an depuis l'an 2000, date des positions)
  function voute(quand, lat, lon) {
    var d = quand / 86400000 + 2440587.5 - 2451545, t = (280.46061837 + 360.98564736629 * d + lon) % 360 * RAD, p = lat * RAD, c = Math.cos(t), s = Math.sin(t);
    var m = [-s, -Math.sin(p) * c, Math.cos(p) * c, c, -Math.sin(p) * s, Math.cos(p) * s, 0, Math.cos(p), Math.sin(p)], q = d / 365.25 * 50.29 / 3600 * RAD, e = 23.4393 * RAD, ce = Math.cos(e), se = Math.sin(e), cq = Math.cos(q), sq = Math.sin(q);
    var P = [cq, sq * ce, sq * se, -sq * ce, cq * ce * ce + se * se, (cq - 1) * ce * se, -sq * se, (cq - 1) * ce * se, cq * se * se + ce * ce], o = [];
    for (var k = 0; k < 3; k++) for (var i = 0; i < 3; i++) o.push(m[i] * P[3 * k] + m[3 + i] * P[3 * k + 1] + m[6 + i] * P[3 * k + 2]);
    return o;
  }
  function etoile(ra, dec) { return [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)]; }

  // ---------- Demande ----------
  var CHAMPS = 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,weather_code,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
  var garde = {};
  function jour(t) { return new Date(t).toISOString().slice(0, 10); }
  function lire(u) {
    var c = new AbortController(), m = setTimeout(function () { c.abort(); }, 9000);
    return fetch(u, { signal: c.signal }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).finally(function () { clearTimeout(m); });
  }
  // quand : un jour voulu (millisecondes). De 60 jours en arrière à 15 jours en avant : prévision ; plus loin dans le passé : archives.
  function demander(lat, lon, quand) {
    var q = 'latitude=' + (Math.round(lat * 50) / 50).toFixed(2) + '&longitude=' + (Math.round(lon * 50) / 50).toFixed(2), now = Date.now(), vieux = quand < now - 60 * 24 * H, proche = quand > now - 24 * H;
    if (quand > now + 15.5 * 24 * H) return Promise.resolve(null);
    var u = vieux ? 'https://archive-api.open-meteo.com/v1/archive?' + q + '&start_date=' + jour(quand - 24 * H) + '&end_date=' + jour(quand + 24 * H)
      : 'https://api.open-meteo.com/v1/forecast?' + q + (proche ? '&past_days=1&forecast_days=16' : '&start_date=' + jour(quand - 24 * H) + '&end_date=' + jour(quand + 24 * H));
    u += '&timeformat=unixtime&timezone=UTC&hourly=' + (vieux ? CHAMPS.replace('visibility,', '') : CHAMPS);
    var g = garde[u]; if (g && now - g.t < H) return g.p;
    var V = !vieux && proche && window.SMReseau, un = lire(u).then(function (j) { if (V) V.meteo.garder('prevision', lat, lon, j); return deOpenMeteo(j); }), deux = !proche ? null : lire('https://api.met.no/weatherapi/locationforecast/2.0/complete?' + q.replace('latitude', 'lat').replace('longitude', 'lon')).then(deMet);
    if (deux) deux.catch(function () { });
    // le second service sert de secours, et à vérifier le premier
    var p = un.then(function (r) { if (deux) deux.then(function (s) { r.autre = s; if (r.pret) r.pret(); }, function () { }); r.passe = vieux; return r; }, function (e) { if (!deux) throw e; return deux; });
    // sans réseau : la dernière prévision reçue dans les environs
    if (V) p = p.catch(function (e) { return V.meteo.lire('prevision', lat, lon).then(function (o) { if (!o) throw e; var r = deOpenMeteo(o.j); r.gardee = o.t; return r; }); });
    garde[u] = { t: now, p: p }; p.catch(function () { delete garde[u]; });
    return p;
  }

  // Poussières, brume sèche et humidité en suspension (service Copernicus, via Open-Meteo) : elles décident du bleu du ciel et du roux des couchants.
  // Rend une fonction (instant → épaisseur optique, ou null)
  function air(lat, lon) {
    var u = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + (Math.round(lat * 50) / 50).toFixed(2) + '&longitude=' + (Math.round(lon * 50) / 50).toFixed(2) + '&hourly=aerosol_optical_depth&past_days=1&forecast_days=5&timeformat=unixtime', g = garde[u]; if (g && Date.now() - g.t < H) return g.p;
    var p = lire(u).then(function (j) { var t = j.hourly.time, v = j.hourly.aerosol_optical_depth; return function (q) { var i = Math.round((q / 1000 - t[0]) / 3600); return i >= 0 && i < v.length && v[i] != null ? v[i] : null; }; });
    garde[u] = { t: Date.now(), p: p }; p.catch(function () { delete garde[u]; }); return p;
  }

  var M = { base: base, visibilite: visibilite, deOpenMeteo: deOpenMeteo, deMet: deMet, a: a, couvert: couvert, fiabilite: fiabilite, mots: mots, vers: vers, lumiere: lumiere, regard: regard, voute: voute, etoile: etoile, demander: demander, air: air };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else racine.SMMeteo = M;
})(typeof window !== 'undefined' ? window : this);
