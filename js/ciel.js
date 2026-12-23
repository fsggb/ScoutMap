'use strict';
/* « Ciel et météo » : l'écran qui montre le paysage et le ciel d'un lieu, au jour et à l'heure choisis.
   Un seul curseur (l'heure), une rangée de jours, et les chiffres. On regarde autour de soi au doigt, à la souris, au clavier
   ou en tournant son téléphone. Le dessin est dans js/ciel3d.js, les données dans js/meteo.js, le soleil dans js/lumiere.js. */
(function () {
  var SM = window.SM; if (!SM || !SM.map || !window.SMCiel3D || !window.SMMeteo || !window.SMLumiere) return;
  var J = 86400000, RAD = Math.PI / 180, ic = SM.ic, esc = SM.esc, E = null;   // E : l'écran ouvert
  function minuit(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return +d; }
  function jourPlus(t, n) { var d = new Date(t); d.setDate(d.getDate() + n); return +d; }
  function heure(t) { var d = new Date(t); return d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0'); }
  function nomJour(t) {
    var n = Math.round((minuit(t) - minuit(Date.now())) / J); if (n === 0) return 'Aujourd’hui'; if (n === 1) return 'Demain'; if (n === -1) return 'Hier';
    return new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: Math.abs(n) > 20 ? 'short' : undefined, year: Math.abs(n) > 300 ? 'numeric' : undefined });
  }
  function km(m) { return m < 1000 ? Math.round(m / 50) * 50 + ' m' : m < 10000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 1000) + ' km'; }

  function ouvrir(ll) {
    if (E) fermer();
    ll = L.latLng(ll || SM.map.getCenter()).wrap(); SM.hideCtx();
    var b = document.createElement('section'), toile; b.id = 'ciel'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Ciel et météo');
    b.innerHTML = '<canvas tabindex="0" aria-label="Paysage : glissez pour regarder autour de vous"></canvas><div class="ci-caps" aria-hidden="true"></div>' +
      '<header><button type="button" class="ci-b" data-c="fermer">' + ic('chev-left') + 'Carte</button><p><b class="ci-lieu"></b></p></header>' +
      '<div class="ci-cote"><button type="button" class="ci-b" data-c="tel" hidden aria-pressed="false">' + ic('phone') + '<span>Bouger le téléphone</span></button><button type="button" class="ci-b" data-c="photo" hidden aria-pressed="false">' + ic('eye') + '<span>Photo au sol</span></button>' +
      '</div><label class="ci-haut"><output></output><input type="range" min="0" max="100" step="1" aria-label="Hauteur au-dessus du sol"></label>' +
      '<div class="ci-pas" hidden><button type="button" class="ci-b" data-c="avancer">' + ic('chev-up') + 'Avancer</button><small></small></div><div class="ci-att" role="status"><i></i><span>Chargement du paysage…</span></div>' +
      '<div class="ci-bas"><div class="ci-etat" aria-live="polite"><b></b><span></span></div><dl></dl>' +
      '<div class="ci-temps"><button type="button" class="ci-lire" data-c="lire" aria-label="Faire défiler la journée">' + ic('play') + '</button><div class="ci-piste"><canvas width="288" height="1"></canvas><input type="range" min="0" max="1439" step="5" aria-label="Heure"></div></div>' +
      '<div class="ci-jours"></div><small class="ci-source"></small></div>';
    document.body.appendChild(b); toile = b.querySelector('canvas');
    var q = function (s) { return b.querySelector(s); };
    E = { b: b, q: q, ll: ll, t: Date.now(), met: null, tour: 0, lit: false };
    try { E.k = SMCiel3D.creer(toile, function () { if (E) q('.ci-att').hidden = true; }); } catch (e) { E.k = null; }
    if (!E.k) { fermer(); SM.toast('Cet appareil ne sait pas afficher le paysage en 3D.', { kind: 'warn' }); return; }
    document.body.classList.add('ciel-ouvert');
    E.k.perdu = function () { if (E) { fermer(); SM.toast('L’affichage du ciel s’est arrêté : la mémoire de l’appareil est pleine. Rouvrez « Ciel et météo ».', { kind: 'warn' }); } };
    var moi = E, s = SMLumiere.soleil(E.t, ll.lat, ll.lng), portrait = innerHeight > innerWidth;
    hauteur(25); E.k.vue({ cap: s.haut > 0 ? s.cap / RAD + 32 : 180, haut: portrait ? 4 : 6, champ: portrait ? 68 : 58 });
    q('.ci-lieu').textContent = SM.G.formatCoord('wgs', ll.lat, ll.lng);
    SM.placeName(ll.lat, ll.lng).then(function (n) { if (E === moi && n) q('.ci-lieu').textContent = n; });
    E.k.lieu(ll.lat, ll.lng, function (z, x, y) { return SM.srcUrl('ortho', z, x, y); }, tracer).then(function (h) { if (E === moi && h) { E.sol = h.sol; E.k.demander(); q('.ci-att span').textContent = 'Arrivée des photos…'; } }, function () {
      if (E !== moi) return; q('.ci-att').hidden = true; SM.toast('Le relief n’a pas pu être chargé : seul le ciel est affiché. Vérifiez la connexion Internet.', { kind: 'warn' });
    });
    setTimeout(function () { if (E === moi) q('.ci-att').hidden = true; }, 30000);
    chercherPhotos(ll.lat, ll.lng).then(function (l) { if (E === moi && l.length) { E.photos = l; q('[data-c=photo]').hidden = false; } }, function () { /* pas de photo : le bouton reste caché */ });
    jours(); gestes(toile); choisirJour(minuit(E.t), true);
    b.addEventListener('click', function (e) { var x = e.target.closest('[data-c]'); if (x) action(x.dataset.c, x); });
    q('.ci-piste input').addEventListener('input', function () { stop(); E.t = instant(+this.value); montrer(); });
    q('.ci-haut input').addEventListener('input', function () { hauteur(2 * Math.pow(2000, this.value / 100), true); });
    if (window.DeviceOrientationEvent && matchMedia('(pointer:coarse)').matches) q('[data-c=tel]').hidden = false;
    b.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } });
    addEventListener('resize', taille); toile.focus({ preventScroll: true });
  }
  function fermer() {
    if (!E) return; var x = E; stop(); telephone(false); E = null; removeEventListener('resize', taille);
    if (x.k) x.k.fermer(); x.b.remove(); document.body.classList.remove('ciel-ouvert');
  }
  function taille() { if (E) E.k.demander(true); }
  function tracer(g, px, echelle) {   // l'itinéraire en cours, posé sur le sol
    SM.lignes().forEach(function (l) {
      [['#fff', 5], [l.color, 3]].forEach(function (s) { g.strokeStyle = s[0]; g.lineWidth = Math.max(s[1] * 0.45, s[1] / echelle); g.lineJoin = g.lineCap = 'round'; g.beginPath(); l.line.forEach(function (p, i) { var q = px(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); });
    });
  }

  // ---------- Photos à 360° prises au sol : Panoramax, l'équivalent libre de Street View ----------
  function chercherPhotos(lat, lng) {
    return fetch('https://api.panoramax.xyz/api/search?limit=60&place_distance=0-120&place_position=' + lng.toFixed(5) + ',' + lat.toFixed(5)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      return (j.features || []).filter(function (f) { var o = f.properties['pers:interior_orientation']; return o && o.field_of_view === 360 && f.assets.sd; }).map(function (f) {
        var g = f.geometry.coordinates, dx = (g[0] - lng) * Math.cos(lat * RAD) * 111320, dy = (g[1] - lat) * 111320;
        return { id: f.id, lat: g[1], lng: g[0], d: Math.hypot(dx, dy), cap: Math.atan2(dx, dy) / RAD, az: +f.properties['view:azimuth'] || 0, tan: signe(f.properties['pers:pitch']), rou: signe(f.properties['pers:roll']), date: f.properties.datetime, par: f.properties['geovisio:producer'] || '', lic: f.properties.license || '', sd: f.assets.sd.href, hd: f.assets.hd && f.assets.hd.href };
      }).sort(function (a, b) { return a.d + Math.abs(a.tan) - b.d - Math.abs(b.tan); });   // la plus proche, de préférence prise bien droite
    });
  }
  function signe(a) { return ((+a || 0) + 540) % 360 - 180; }
  function image(u) { return new Promise(function (ok, non) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = non; i.src = u; }); }
  function photo(f) {   // f : photo à montrer, ou null pour revenir au paysage
    var moi = E, tour = E.tp = (E.tp || 0) + 1, b = E.q('[data-c=photo]'); E.b.classList.toggle('en-photo', !!f); E.q('.ci-pas').hidden = !f; b.setAttribute('aria-pressed', !!f); b.classList.toggle('on', !!f); E.photo = f; b.querySelector('span').textContent = f ? 'Revenir au ciel' : 'Photo au sol';
    if (!f) { E.k.photo(null); E.q('.ci-att').hidden = true; return; }
    stop(); E.q('.ci-att').hidden = false; E.q('.ci-att span').textContent = 'Chargement de la photo…';
    E.q('.ci-pas small').textContent = 'Photo du ' + new Date(f.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + f.par + ', Panoramax, ' + f.lic;
    function bon() { return E === moi && tour === E.tp; }
    image(f.sd).then(function (i) {
      if (!bon()) return; E.k.photo(i, f.az, f.tan, f.rou); E.q('.ci-att').hidden = true; caps();
      if (E.k.niveau && f.hd) setTimeout(function () { if (bon()) image(f.hd).then(function (h) { if (bon()) E.k.photo(h, f.az, f.tan, f.rou); }, function () { }); }, 900);   // la version fine, si l'on s'arrête ici
      E.suite = chercherPhotos(f.lat, f.lng).catch(function () { return []; });
    }, function () { if (bon()) { photo(null); SM.toast('Cette photo n’a pas pu être chargée.', { kind: 'warn' }); } });
  }
  function avancer() {   // la photo suivante, dans la direction où l'on regarde
    if (!E.photo || !E.suite) return; var moi = E, cap = E.k.lire().cap;
    E.suite.then(function (l) {
      if (E !== moi) return; var m = l.filter(function (x) { return x.id !== moi.photo.id && x.d > 2.5 && Math.abs(((x.cap - cap + 540) % 360) - 180) < 50; }).sort(function (a, b) { return Math.abs(a.d - 9) - Math.abs(b.d - 9); })[0];
      if (m) photo(m); else SM.toast('Pas de photo plus loin dans cette direction. Tournez-vous le long du chemin.', { kind: 'info' });
    });
  }

  // ---------- Regarder ----------
  function hauteur(h, main) { E.k.vue({ alt: Math.max(1.7, h) }); var o = E.q('.ci-haut output'); o.textContent = h < 3 ? 'Debout' : 'À ' + (h < 100 ? Math.round(h) : Math.round(h / 10) * 10).toLocaleString('fr-FR') + ' m'; if (!main) E.q('.ci-haut input').value = Math.log(h / 2) / Math.log(2000) * 100; caps(); }
  function regarder(d) { var v = E.k.lire(); if (d.cap != null) d.cap += v.cap; if (d.haut != null) d.haut += v.haut; E.k.vue(d); caps(); }
  function caps() {   // les points cardinaux, posés sur l'horizon ; deux chiffres du soleil et de la lune s'ils sont dans l'image
    if (!E || E.fc) return; E.fc = requestAnimationFrame(function () {
      if (!E) return; E.fc = 0; var h = '', H = E.b.clientHeight - E.q('.ci-bas').offsetHeight;
      ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].forEach(function (n, i) { var p = E.k.ecran(i * 45, 0); if (p && p[0] > 14 && p[0] < E.b.clientWidth - 14 && p[1] > 70 && p[1] < H - 14) h += '<span class="' + (n.length > 1 ? 'pt' : '') + '" style="left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px">' + n + '</span>'; });
      if (E.etoiles && !E.photo && window.SMEtoiles) {   // le nom des constellations, sans qu'ils se chevauchent
        var pris = []; [['Étoile polaire', 38, 89.3, 15]].concat(SMEtoiles.n).forEach(function (x) {
          var d = SMMeteo.etoile(x[1], x[2]), m = E.voute, z = m[2] * d[0] + m[5] * d[1] + m[8] * d[2]; if (z < 0.12) return;
          var p = E.k.ecran(Math.atan2(m[0] * d[0] + m[3] * d[1] + m[6] * d[2], m[1] * d[0] + m[4] * d[1] + m[7] * d[2]) / RAD, Math.asin(z) / RAD);
          if (!p || p[0] < 50 || p[0] > E.b.clientWidth - 50 || p[1] < 74 || p[1] > H - 20 || pris.some(function (q) { return Math.abs(q[0] - p[0]) < 105 && Math.abs(q[1] - p[1]) < 24; })) return;
          pris.push(p); h += '<span class="et" style="left:' + p[0].toFixed(0) + 'px;top:' + (p[1] - (x[3] || 0)).toFixed(0) + 'px">' + esc(x[0]) + '</span>';
        });
      }
      E.q('.ci-caps').innerHTML = h;
    });
  }
  function gestes(c) {
    var doigts = new Map(), ecart = 0, vx = 0, vy = 0, der = 0;
    function deg() { return E.k.lire().champ / c.clientHeight; }
    c.addEventListener('pointerdown', function (e) { if (E.elan) cancelAnimationFrame(E.elan); c.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); ecart = 0; vx = vy = 0; });
    c.addEventListener('pointermove', function (e) {
      var p = doigts.get(e.pointerId); if (!p) return; var dx = e.clientX - p[0], dy = e.clientY - p[1]; doigts.set(e.pointerId, [e.clientX, e.clientY]);
      if (doigts.size > 1) { var a = Array.from(doigts.values()), d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (ecart) E.k.vue({ champ: E.k.lire().champ * Math.pow(ecart / Math.max(30, d), 0.9) }); ecart = d; caps(); return; }
      if (E.tel) return; var k = deg(), t = e.timeStamp, dt = Math.max(4, t - der); der = t; vx = vx * 0.6 - dx * k / dt * 0.4; vy = vy * 0.6 + dy * k / dt * 0.4; regarder({ cap: -dx * k, haut: dy * k });
    });
    function fin(e) {
      if (!doigts.delete(e.pointerId)) return; ecart = 0; if (doigts.size || E.tel || e.timeStamp - der > 60 || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      var t0 = performance.now(); (function glisse(t) { if (!E) return; var dt = Math.min(50, Math.max(0, t - t0)); t0 = t; vx *= Math.exp(-dt / 220); vy *= Math.exp(-dt / 220); if (Math.hypot(vx, vy) < 0.003) return; regarder({ cap: vx * dt, haut: vy * dt }); E.elan = requestAnimationFrame(glisse); })(t0);
    }
    c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
    c.addEventListener('wheel', function (e) { e.preventDefault(); E.k.vue({ champ: E.k.lire().champ * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002) }); caps(); }, { passive: false });
    c.addEventListener('keydown', function (e) { var p = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key]; if (p) { e.preventDefault(); regarder({ cap: p[0], haut: p[1] }); } else if (e.key === '+' || e.key === '-') { E.k.vue({ champ: E.k.lire().champ * (e.key === '+' ? 0.9 : 1.1) }); caps(); } });
  }
  function viser(cap, haut) {   // tourne en douceur vers une direction
    var v = E.k.lire(), c0 = v.cap, h0 = v.haut, dc = ((cap - c0 + 540) % 360) - 180, t0 = performance.now(), moi = E; telephone(false); if (E.elan) cancelAnimationFrame(E.elan);
    (function pas(t) { if (E !== moi) return; var f = Math.min(1, Math.max(0, (t - t0) / 700)), k = f * f * (3 - 2 * f); E.k.vue({ cap: c0 + dc * k, haut: h0 + (haut - h0) * k }); caps(); if (f < 1) E.elan = requestAnimationFrame(pas); })(t0);
  }
  // Le téléphone devient une fenêtre : on le tourne vers un endroit, on voit le ciel de cet endroit
  function orienter(e) {
    if (!E || e.alpha == null || e.beta == null) return;
    var a = e.alpha; if (typeof e.webkitCompassHeading === 'number') a = 360 - e.webkitCompassHeading; else if (e.type === 'deviceorientation' && !e.absolute && E.absolu) return; if (e.type === 'deviceorientationabsolute') E.absolu = true;
    var r = SMMeteo.regard(a, e.beta, e.gamma), v = E.k.lire(); E.recu = true; var dc = ((r.cap - v.cap + 540) % 360) - 180, k = Math.abs(dc) + Math.abs(r.haut - v.haut) > 25 ? 0.5 : 0.18;
    if (Math.abs(dc) + Math.abs(r.haut - v.haut) < 0.15) return; E.k.vue({ cap: v.cap + dc * k, haut: v.haut + (r.haut - v.haut) * k }); caps();
  }
  function telephone(oui) {
    if (!E) return; var b = E.q('[data-c=tel]');
    function pose(v) { E.tel = v; b.setAttribute('aria-pressed', v); b.classList.toggle('on', v); ['deviceorientationabsolute', 'deviceorientation'].forEach(function (n) { (v ? addEventListener : removeEventListener)(n, orienter, true); }); }
    if (!oui) { if (E.tel) pose(false); return; }
    var D = window.DeviceOrientationEvent, moi = E; E.recu = false;
    (D.requestPermission ? D.requestPermission() : Promise.resolve('granted')).then(function (r) {
      if (E !== moi) return; if (r !== 'granted') throw 0; pose(true);
      setTimeout(function () { if (E === moi && E.tel && !E.recu) { pose(false); b.hidden = true; SM.toast('Ce téléphone ne donne pas son orientation : glissez le doigt pour regarder autour de vous.', { kind: 'info' }); } }, 2500);
    }).catch(function () { SM.toast('Accès aux capteurs refusé : glissez le doigt pour regarder autour de vous.', { kind: 'info' }); });
  }

  // ---------- Choisir le moment ----------
  function instant(m) { var d = new Date(E.jour); d.setHours(0, m, 0, 0); return +d; }
  function minutes(t) { var d = new Date(t); return d.getHours() * 60 + d.getMinutes(); }
  function jours() {
    var h = '', m = minuit(Date.now()); for (var i = 0; i <= 14; i++) { var t = jourPlus(m, i); h += '<button type="button"' + (i > 5 ? ' class="tend" title="Simple tendance"' : '') + ' data-c="jour" data-j="' + t + '">' + nomJour(t) + '</button>'; }
    E.q('.ci-jours').innerHTML = '<button type="button" data-c="mnt">Maintenant</button>' + h + '<label>Autre date<input type="date" aria-label="Autre date"></label>';
    E.q('.ci-jours input').addEventListener('change', function () { var p = this.value.split('-'); if (p.length === 3 && +p[0] > 1900) { stop(); choisirJour(+new Date(+p[0], p[1] - 1, +p[2])); } });
  }
  function choisirJour(j, garde) {
    var m = minutes(E.t), moi = E, tour = ++E.tour, bt = null; E.jour = j; if (!garde) E.t = instant(m);
    E.b.querySelectorAll('.ci-jours [data-j]').forEach(function (x) { var on = +x.dataset.j === j; x.classList.toggle('on', on); if (on) bt = x; });
    var l = E.q('.ci-jours label'); l.classList.toggle('on', !bt); l.firstChild.nodeValue = bt ? 'Autre date' : nomJour(j); (bt || l).scrollIntoView({ block: 'nearest', inline: 'center' });
    E.met = null; E.pq = 'attente'; montrer();
    SMMeteo.demander(E.ll.lat, E.ll.lng, j + J / 2).then(function (r) { if (E !== moi || tour !== E.tour) return; E.met = r; if (r) r.pret = function () { if (E === moi && tour === E.tour) montrer(); }; E.pq = r ? '' : 'loin'; montrer(); piste(); }, function () { if (E !== moi || tour !== E.tour) return; E.pq = 'panne'; montrer(); piste(); });
    piste();
  }
  function stop() { if (!E || !E.lit) return; E.lit = false; E.q('.ci-lire').innerHTML = ic('play'); }
  function lire() {   // la journée défile : 24 h en une trentaine de secondes
    if (E.lit) { stop(); return; } E.lit = true; E.q('.ci-lire').innerHTML = ic('pause'); var moi = E, t0 = performance.now(), m = minutes(E.t); if (m > 1430) m = 0;
    (function pas(t) { if (E !== moi || !E.lit) return; m += Math.min(120, Math.max(0, t - t0)) * 0.05; t0 = t; if (m >= 1439) { m = 1439; stop(); } E.t = instant(m); montrer(true); if (E.lit) requestAnimationFrame(pas); })(t0);
  }
  function action(a, x) {
    if (a === 'fermer') fermer();
    else if (a === 'lire') lire();
    else if (a === 'jour') { stop(); choisirJour(+x.dataset.j); }
    else if (a === 'mnt') { stop(); E.t = Date.now(); choisirJour(minuit(E.t), true); }
    else if (a === 'photo') photo(E.photo ? null : E.photos[0]);
    else if (a === 'avancer') avancer();
    else if (a === 'tel') telephone(!E.tel);
    else if (a === 'soleil') {
      var s = SMLumiere.soleil(E.t, E.ll.lat, E.ll.lng), l = SMMeteo.lune(E.t, E.ll.lat, E.ll.lng), n = s.haut < -0.01 && l.haut > 0; if (n) s = l;
      viser(s.cap / RAD, Math.max(3, Math.min(75, s.haut / RAD - 7))); if (s.haut < -0.01) SM.toast('Il fait nuit : le soleil est sous l’horizon, dans cette direction.', { kind: 'info' });
    }
  }

  // ---------- Montrer ----------
  function montrer(defile) {
    var ll = E.ll, s = SMLumiere.soleil(E.t, ll.lat, ll.lng), lu = SMMeteo.lune(E.t, ll.lat, ll.lng), o = E.met ? SMMeteo.a(E.met.heures, E.t) : null, q = E.q, nuit = s.haut < -0.1;
    E.voute = SMMeteo.voute(E.t, ll.lat, ll.lng); E.etoiles = s.haut < -0.14 && (!o || SMMeteo.couvert(o) < 75 && o.vis > 3000); E.k.temps(o, s, lu, E.t, E.voute); if (defile) E.k.demander(true); caps();
    var c = q('.ci-piste input'); c.value = minutes(E.t); c.setAttribute('aria-valuetext', heure(E.t));
    q('.ci-etat b').textContent = heure(E.t); q('.ci-etat span').textContent = o ? SMMeteo.mots(o, nuit) + ', ' + Math.round(o.temp) + ' °C' : E.pq === 'attente' ? 'Recherche de la météo…' : E.pq === 'panne' ? 'Météo indisponible : seul le soleil est exact' : 'Pas de prévision pour ce jour : seul le soleil est exact';
    var lum = SMMeteo.lumiere(s.haut, o), b = E.b.dataset, l = [];
    if (o) l = [['Vent', '<i style="transform:rotate(' + Math.round(o.dir + 180) + 'deg)">' + ic('north') + '</i>' + Math.round(o.vent) + ' km/h', o.raf != null && o.raf > o.vent + 5 ? 'rafales ' + Math.round(o.raf) : 'de ' + SMMeteo.vers(o.dir)], ['Visibilité', km(o.vis), o.visEstimee ? 'estimée' : ''],
      ['Nuages', Math.round(SMMeteo.couvert(o)) + ' %', o.bas > 8 ? 'dès ' + Math.round(o.base / 50) * 50 + ' m' : o.moyen + o.haut > 10 ? 'en altitude' : ''], ['Pluie', o.pluie < 0.1 ? 'aucune' : o.pluie.toFixed(1).replace('.', ',') + ' mm/h', o.temp < 1 && o.pluie >= 0.1 ? 'en neige' : '']];
    l.push(['Lumière', lum.mot, '<button type="button" data-c="soleil" title="Tourner la vue vers ' + (nuit && lu.haut > 0 ? 'la lune' : 'le soleil') + '">' + (nuit && lu.haut > 0 ? 'voir la lune' : 'voir le soleil') + '</button>']);
    var html = l.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '<small>' + x[2] + '</small></dd></div>'; }).join(''); if (b.h !== html) { b.h = html; q('dl').innerHTML = html; }
    var fi = o && !E.met.passe && SMMeteo.fiabilite(E.t, Date.now(), o, E.met.autre && SMMeteo.a(E.met.autre.heures, E.t)), li = E.met && '<a href="' + E.met.lien + '" target="_blank" rel="noopener">' + E.met.source + '</a>';
    var sr = !o ? '' : (fi ? '<b class="f' + fi.note + '">' + ['Simple tendance', 'Fiabilité moyenne', 'Prévision fiable'][fi.note] + '</b> ' + (fi.accord === true ? 'Deux services météo sont d’accord. ' : fi.accord === false ? 'Les deux services météo ne disent pas la même chose. ' : 'Un seul service météo a répondu. ') : 'Météo passée. ') + 'Source : ' + li + '. La forme des nuages est une illustration.'; if (b.s !== sr) { b.s = sr; q('.ci-source').innerHTML = sr; }
    q('[data-c=mnt]').hidden = Math.abs(E.t - Date.now()) < 420000;
  }
  function piste() {   // la couleur du ciel, heure par heure, sous le curseur
    var c = E.q('.ci-piste canvas'), g = c.getContext('2d');
    for (var i = 0; i < 288; i++) {
      var t = instant(i * 5), h = SMLumiere.soleil(t, E.ll.lat, E.ll.lng).haut / RAD, o = E.met && SMMeteo.a(E.met.heures, t), n = o ? SMMeteo.couvert(o) / 100 : 0;
      var a = h < -10 ? [22, 28, 72] : h < 0 ? [96, 78, 140] : h < 7 ? [246, 172, 104] : [96, 170, 240], k = h < -10 ? [40, 44, 74] : h < 0 ? [96, 94, 122] : [176, 186, 200]; if (o && o.pluie >= 0.1) k = h < 0 ? [38, 60, 104] : [82, 116, 168];
      g.fillStyle = 'rgb(' + a.map(function (v, j) { return Math.round(v + (k[j] - v) * (o && o.pluie >= 0.1 ? 1 : n)); }) + ')'; g.fillRect(i, 0, 1, 1);
    }
  }
  window.SMCiel = { ouvrir: ouvrir, fermer: fermer, ouvert: function () { return !!E; }, etat: function () { return E; } };
})();
