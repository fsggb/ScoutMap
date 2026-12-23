'use strict';
/* « Ce qu'on voit d'ici » et « Soleil en direct ».
   1. Des calculs purs (position du soleil, ombres, zone visible), testés dans tests/unit.test.js.
   2. L'affichage : une image transparente posée sur la carte, à plat ou en relief. */
(function (racine) {
  var RAD = Math.PI / 180, TERRE = 6378137;

  // ---------- Position du soleil (formules astronomiques usuelles, précises à une fraction de degré) ----------
  // cap : depuis le nord, dans le sens des aiguilles d'une montre ; haut : au-dessus de l'horizon (radians)
  function soleil(quand, lat, lon) {
    var j = quand / 86400000 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * j) * RAD;
    var l = (280.459 + 0.98564736 * j + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * j) * RAD;
    var asc = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
    var h = (280.46061837 + 360.98564736629 * j + lon) * RAD - asc, p = lat * RAD;
    return { haut: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h)),
      cap: Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(h)) };
  }
  // Prochain lever ou coucher (à la minute près), ou null s'il n'y en a pas dans les 24 heures
  function bascule(quand, lat, lon) {
    var seuil = -0.833 * RAD, jour = soleil(quand, lat, lon).haut > seuil;
    for (var m = 1; m <= 1440; m++) if ((soleil(quand + m * 60000, lat, lon).haut > seuil) !== jour) return { jour: jour, quand: quand + m * 60000 };
    return null;
  }

  // ---------- Ombres portées ----------
  // h : altitudes (l × c), m : mètres par case, s : soleil. dehors(x, y) : altitude de l'ombre qui arrive de l'extérieur (montagne au loin).
  // On balaie la grille en s'éloignant du soleil : chaque case transmet à la suivante la hauteur de l'ombre, qui baisse avec la distance.
  // Renvoie l'ombre qui passe au-dessus de chaque case (« haut ») et sa force (« force », 0 à 1).
  function ombres(h, c, l, m, s, dehors) {
    var ux = Math.sin(s.cap), uy = -Math.cos(s.cap), enX = Math.abs(ux) >= Math.abs(uy);   // vers le soleil, dans le dessin (y vers le bas)
    var a = enX ? ux : uy, b = enX ? uy : ux, sens = a > 0 ? 1 : -1, biais = b / Math.abs(a), chute = m / Math.abs(a) * Math.tan(s.haut);
    var na = enX ? c : l, nb = enX ? l : c, haut = new Float32Array(c * l), force = new Float32Array(c * l), doux = Math.max(0.6, chute * 0.8);
    for (var i = 0; i < na; i++) {
      var p = sens > 0 ? na - 1 - i : i, q = p + sens;
      for (var k = 0; k < nb; k++) {
        var o = enX ? k * c + p : p * c + k, v = k + biais, v0 = Math.floor(v), t = v - v0, w;
        if (i && v0 >= 0 && v0 + 1 < nb) { var o0 = enX ? v0 * c + q : q * c + v0, o1 = enX ? o0 + c : o0 + 1; w = haut[o0] * (1 - t) + haut[o1] * t - chute; }
        else w = dehors ? dehors(enX ? q : v, enX ? v : q) - chute : -1e4;
        force[o] = Math.max(0, Math.min(1, (w - h[o]) / doux));
        haut[o] = Math.max(w, h[o]);
      }
    }
    return { haut: haut, force: force };
  }

  // ---------- Zone visible depuis un point ----------
  // haut(x, y) : altitude à x mètres vers l'est et y mètres vers le sud. n : côté du dessin (cases), r : portée (mètres). Renvoie 0 : hors portée, 1 : caché, 2 : visible.
  function visible(haut, oeil, r, n) {
    var out = new Uint8Array(n * n), cote = 2 * r / n, tours = 4 * n, pas = cote / 2;
    for (var i = 0; i < tours; i++) {
      var a = i / tours * 2 * Math.PI, dx = Math.sin(a), dy = -Math.cos(a), max = -1e9;
      for (var d = pas; d < r; d += pas) {
        var h = haut(dx * d, dy * d) - d * d * 0.87 / (2 * TERRE);   // rondeur de la Terre
        var o = Math.floor((dy * d + r) / cote) * n + Math.floor((dx * d + r) / cote);
        if ((h + 1.5 - oeil) / d >= max) out[o] = 2; else if (!out[o]) out[o] = 1;   // 1,5 m : on verrait quelqu'un debout à cet endroit
        if (d > 12) max = Math.max(max, (h - oeil) / d);                             // l'arbre sous lequel on se tient ne compte pas
      }
    }
    out[Math.floor(n / 2) * n + Math.floor(n / 2)] = 2;
    return out;
  }

  var calculs = { soleil: soleil, bascule: bascule, ombres: ombres, visible: visible };
  if (typeof module !== 'undefined' && module.exports) { module.exports = calculs; return; }

  // ====================== Affichage ======================
  var SM = racine.SM, map = SM && SM.map; if (!map || !racine.SMAlti) return;
  var L = racine.L, R = Math.PI * TERRE;
  function mx(lon) { return lon * RAD * TERRE; }
  function my(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) * TERRE; }
  function lonDe(x) { return x / TERRE / RAD; }
  function latDe(y) { return (2 * Math.atan(Math.exp(y / TERRE)) - Math.PI / 2) / RAD; }
  function enRelief() { return !!(racine.SM3D && racine.SM3D.actif()); }

  // Images posées sur la carte. b : [ouest, sud, est, nord] en mètres Mercator
  var voiles = {}, volet = map.createPane('voilesPane'); volet.style.zIndex = 240; volet.style.pointerEvents = 'none';
  function poser(id, dessin, b) {
    var v = voiles[id]; if (v && v.plat) map.removeLayer(v.plat);
    if (!dessin) { delete voiles[id]; if (racine.SM3D) racine.SM3D.voile(id, null); return; }
    v = voiles[id] = { url: dessin.toDataURL(), o: lonDe(b[0]), s: latDe(b[1]), e: lonDe(b[2]), n: latDe(b[3]) };
    placer(id);
  }
  function placer(id) {
    var v = voiles[id];
    if (v.plat) { map.removeLayer(v.plat); v.plat = null; }
    if (enRelief()) racine.SM3D.voile(id, { url: v.url, coordinates: [[v.o, v.n], [v.e, v.n], [v.e, v.s], [v.o, v.s]] });
    else v.plat = L.imageOverlay(v.url, [[v.s, v.o], [v.n, v.e]], { pane: 'voilesPane', interactive: false }).addTo(map);
  }
  map.on('smrelief', function () { Object.keys(voiles).forEach(placer); ciel(); soleilBientot(); });
  function toile(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // ---------- Ce qu'on voit d'ici ----------
  var PORTEE = 5000, PRES = 2000, vue = null, tourVue = 0;
  function voirDici(ll) {
    ll = L.latLng(ll);
    if (!vue) {
      vue = L.marker(ll, { draggable: true, zIndexOffset: 1500, title: 'Glissez pour regarder d’ailleurs, cliquez pour effacer',
        icon: L.divIcon({ className: 'vue-wrap', html: '<div class="vue-dot"><svg class="ic"><use href="#i-eye"/></svg></div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(map);
      vue.on('dragend', function () { voirDici(vue.getLatLng()); });
      vue.on('click', effacerVue);
    } else vue.setLatLng(ll);
    var tour = ++tourVue, el = vue.getElement(); if (el) el.classList.add('calcul');
    var k = Math.cos(ll.lat * RAD), x = mx(ll.lng), y = my(ll.lat);
    function carre(r) { r = r / k; return [x - r, y - r, x + r, y + r]; }
    return Promise.all([SMAlti.zone('surf', 14, carre(PRES)), SMAlti.zone('surf', 12, carre(PORTEE)), SMAlti.zone('alti', 15, carre(5))]).then(function (z) {
      if (tour !== tourVue || !vue) return;
      var pres = z[0], loin = z[1], n = 900;
      var haut = function (dx, dy) { return (Math.abs(dx) < PRES && Math.abs(dy) < PRES ? pres : loin).en(x + dx / k, y - dy / k); };
      var v = visible(haut, z[2].en(x, y) + 1.7, PORTEE, n), c = toile(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
      for (var i = 0; i < v.length; i++) {
        if (v[i] === 2) { d[4 * i] = 255; d[4 * i + 1] = 176; d[4 * i + 2] = 0; d[4 * i + 3] = 120; }
        else if (v[i] === 1) { d[4 * i] = 12; d[4 * i + 1] = 16; d[4 * i + 2] = 52; d[4 * i + 3] = 105; }
      }
      g.putImageData(im, 0, 0); poser('vue', c, carre(PORTEE));
      if (el) el.classList.remove('calcul');
      SM.toast(pres.lidar ? 'En orange : ce qu’on voit d’ici, debout, jusqu’à 5 km (arbres et bâtiments compris). Glissez l’œil pour regarder d’ailleurs, touchez-le pour effacer.'
        : 'En orange : ce qu’on voit d’ici, jusqu’à 5 km. Attention : les arbres et les bâtiments ne sont pas mesurés partout ici, ils peuvent cacher la vue.', { kind: pres.lidar ? 'info' : 'warn' });
    }).catch(function () {
      if (tour !== tourVue) return;
      effacerVue(); SM.toast('Impossible de calculer la vue : les altitudes n’ont pas pu être chargées. Vérifiez la connexion Internet.', { kind: 'warn' });
    });
  }
  function effacerVue() { tourVue++; if (vue) { map.removeLayer(vue); vue = null; } poser('vue', null); }

  // ---------- Soleil en direct : les ombres telles qu'elles sont en ce moment ----------
  var allume = false, tourSol = 0, fait = null, attente = 0, impose = null, bientot = 0;
  function maintenant() { return impose == null ? Date.now() : impose; }
  // Météo ouverte : les ombres d'un autre moment, sans toucher au réglage « Soleil en direct ». null : on revient à ce réglage.
  function moment(t) {
    impose = t; soleilChange(); if (!allume) return; if (t == null) { fait = null; dessinerSoleil(); return; }
    if (!bientot) bientot = setTimeout(function () { bientot = 0; dessinerSoleil(); }, 250);
  }
  function heure(t) { return new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); }
  function soleilChange() {   // appelé à chaque changement des informations affichées
    var on = SM.ovOn('soleil') || impose != null; if (on === allume) return;
    allume = on; fait = null; ciel();
    if (!on) { tourSol++; clearTimeout(attente); poser('soleil', null); return; }
    if (impose != null) { dessinerSoleil(); return; }
    var c = map.getCenter(), b = bascule(Date.now(), c.lat, c.lng);
    SM.toast(!b ? 'Soleil en direct.' : b.jour ? 'Soleil en direct : les ombres de maintenant. Le soleil se couche ici à ' + heure(b.quand) + '.' : 'Il fait nuit ici : le soleil se lève à ' + heure(b.quand) + '.', { kind: 'info' });
    dessinerSoleil();
  }
  function soleilBientot() { if (!allume) return; clearTimeout(attente); attente = setTimeout(dessinerSoleil, 350); }
  function ciel() { if (enRelief() && impose == null) { var c = map.getCenter(); racine.SM3D.ciel(allume ? soleil(Date.now(), c.lat, c.lng).haut / RAD : null); } }
  function dessinerSoleil() {
    if (!allume || document.hidden) return;
    var c = map.getCenter(), t = maintenant(), s = soleil(t, c.lat, c.lng), k = Math.cos(c.lat * RAD), zoom = map.getZoom(), taille = map.getSize();
    var demi = 0.5 * Math.max(taille.x, taille.y) * 2 * R / 256 / Math.pow(2, zoom), x = mx(c.lng), y = my(c.lat), rel = enRelief();
    var vueB = [x - demi, y - demi, x + demi, y + demi]; if (rel) demi *= 1.7;
    if (fait && Math.abs(t - fait.t) < (impose == null ? 55000 : 240000) && fait.zoom === Math.round(zoom) && fait.rel === rel && vueB[0] >= fait.b[0] && vueB[1] >= fait.b[1] && vueB[2] <= fait.b[2] && vueB[3] <= fait.b[3]) return;   // déjà dessiné
    ciel();
    demi *= 1.25; var b = [x - demi, Math.max(-R, y - demi), x + demi, Math.min(R, y + demi)], tour = ++tourSol, marque = { t: t, zoom: Math.round(zoom), rel: rel, b: b };
    if (s.haut < 0 && impose != null) { fait = marque; poser('soleil', null); return; }   // la météo assombrit elle-même toute la carte
    if (s.haut < 0) {   // nuit : un voile bleu, plus dense quand le soleil est bas sous l'horizon
      var nuit = toile(8, 8), g0 = nuit.getContext('2d'); g0.fillStyle = 'rgba(8,14,50,' + (0.3 + 0.28 * Math.min(1, -s.haut / RAD / 10)).toFixed(2) + ')'; g0.fillRect(0, 0, 8, 8);
      fait = marque; poser('soleil', nuit, b); return;
    }
    if (zoom < 10) { fait = null; poser('soleil', null); return; }   // de trop loin, une ombre ne se voit pas
    var z = Math.max(8, Math.min(17, Math.floor(Math.log(760 * 2 * R / 256 / (2 * demi)) / Math.LN2))), zl = Math.max(8, Math.min(z, 11));
    var al = 12000 / k, loinB = [b[0] - al, b[1] - al, b[2] + al, b[3] + al];
    Promise.all([SMAlti.zone(z >= 13 ? 'surf' : 'alti', z, b), zl < z ? SMAlti.zone('alti', zl, loinB) : null]).then(function (r) {
      if (tour !== tourSol || !allume) return;
      var p = r[0], f = r[1], dehors = null;
      if (f) {   // les montagnes hors de l'écran font aussi de l'ombre
        var of = ombres(f.h, f.c, f.l, f.pas * k, s, null).haut;
        dehors = function (i, j) {
          var u = Math.round((p.x0 + (i + 0.5) * p.pas - f.x0) / f.pas - 0.5), v = Math.round((f.y0 - (p.y0 - (j + 0.5) * p.pas)) / f.pas - 0.5);
          return u < 0 || v < 0 || u >= f.c || v >= f.l ? -1e4 : of[v * f.c + u];
        };
      }
      var o = ombres(p.h, p.c, p.l, p.pas * k, s, dehors).force, cv = toile(p.c, p.l), g = cv.getContext('2d'), im = g.createImageData(p.c, p.l), d = im.data;
      var dore = 0.16 * Math.max(0, 1 - s.haut / RAD / 18);   // lumière dorée quand le soleil est bas
      for (var i = 0; i < o.length; i++) {
        var a = 0.5 * o[i], e = dore * (1 - o[i]), q = a + e;
        d[4 * i] = q ? (14 * a + 255 * e) / q : 0; d[4 * i + 1] = q ? (20 * a + 170 * e) / q : 0; d[4 * i + 2] = q ? (62 * a + 60 * e) / q : 0; d[4 * i + 3] = 255 * q;
      }
      g.putImageData(im, 0, 0); fait = marque; poser('soleil', cv, [p.x0, p.y0 - p.l * p.pas, p.x0 + p.c * p.pas, p.y0]);
    }).catch(function () { /* pas d'altitudes (hors connexion) : la carte reste telle quelle */ });
  }
  map.on('moveend resize', soleilBientot);
  setInterval(dessinerSoleil, 60000); document.addEventListener('visibilitychange', soleilBientot);

  racine.SMLumiere = Object.assign(calculs, { voirDici: voirDici, effacerVue: effacerVue, vueAffichee: function () { return !!vue; }, soleilChange: soleilChange, moment: moment });
  soleilChange();
})(typeof window !== 'undefined' ? window : this);
