'use strict';
/* « Ciel et météo » : l'écran qui montre le paysage et le ciel d'un lieu, au jour et à l'heure choisis.
   La vue prend la place de la carte ; les réglages sont dans le panneau latéral. Un clic sur le bouton l'ouvre, un autre la ferme. On regarde autour de soi au doigt, à la souris, au clavier
   ou en tournant son téléphone. Le dessin est dans js/ciel3d.js, les données dans js/meteo.js et js/satellite.js, les astres
   dans js/astres.js et js/lumiere.js. */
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

  var $ = function (s) { return document.querySelector(s); }, mob = function () { return document.body.classList.contains('mob'); };
  function boutons() { [['#meteo-btn', 'ciel', 'la météo et le ciel'], ['#rue-btn', 'rue', 'les photos prises au sol']].forEach(function (x) { var b = $(x[0]), on = !!E && E.mode === x[1]; if (!b) return; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = (on ? 'Revenir à la carte' : 'Voir ' + x[2]); b.setAttribute('aria-label', b.title); }); }

  // mode : « ciel » (paysage, météo, astres) ou « rue » (photos à 360° prises au sol). La vue prend la place de la carte ; menus et panneau restent.
  function ouvrir(ll, mode, quand) {
    ll = L.latLng(ll || SM.map.getCenter()).wrap(); mode = mode || 'ciel'; if (E) fermer(true); SM.hideCtx(); if (SM.closePops) SM.closePops(); $('#home').hidden = true; if (mob() && SM.mobCarte) SM.mobCarte();
    var b = document.createElement('section'), toile; b.id = 'ciel'; b.className = 'en-' + mode; b.setAttribute('aria-label', mode === 'rue' ? 'Photos prises au sol' : 'Ciel et météo');
    b.innerHTML = '<canvas tabindex="0" aria-label="Glissez pour regarder autour de vous"></canvas><div class="ci-caps" aria-hidden="true"></div>' +
      '<button type="button" class="ci-b" data-c="tel" hidden aria-pressed="false">' + ic('compass') + '<span>Bouger le téléphone</span></button>' +
      '<div class="ci-pas" hidden><button type="button" class="ci-b" data-c="avancer">' + ic('chev-up') + 'Avancer</button><small></small></div><div class="ci-att" role="status"><i></i><span>' + (mode === 'rue' ? 'Recherche de photos…' : 'Chargement du paysage…') + '</span></div><div class="ci-carte"></div>';
    $('#mapwrap').appendChild(b); toile = b.querySelector('canvas');
    var q = function (s) { return b.querySelector(s) || $('#ci-panneau').querySelector(s); };
    E = { b: b, q: q, mode: mode, ll: ll, t: quand || Date.now(), met: null, tour: 0, lit: false, mc: SM.map.getCenter() };
    try { E.k = SMCiel3D.creer(toile, function () { if (E && E.b === b) q('.ci-att').hidden = true; }); } catch (e) { E.k = null; console.error(e); }
    if (!E.k) { fermer(); SM.toast('Cet appareil ne sait pas afficher cette vue.', { kind: 'warn' }); return; }
    document.body.classList.add('ciel-ouvert'); boutons();
    E.k.perdu = function () { if (E && E.b === b) { fermer(); SM.toast('L’affichage s’est arrêté : la mémoire de l’appareil est pleine. Rouvrez « Météo ».', { kind: 'warn' }); } };
    gestes(toile); b.addEventListener('click', clic); addEventListener('resize', taille); E.ro = window.ResizeObserver && new ResizeObserver(taille); if (E.ro) E.ro.observe(b);
    if (window.DeviceOrientationEvent && matchMedia('(pointer:coarse)').matches) q('[data-c=tel]').hidden = false;
    toile.focus({ preventScroll: true });
    if (mode === 'rue') rue(ll); else ciel(ll);
  }
  function ciel(ll) {
    var moi = E, q = E.q, s = SMLumiere.soleil(E.t, ll.lat, ll.lng), portrait = innerHeight > innerWidth;
    // ordinateur : tous les réglages dans le panneau ; téléphone : l'heure et les jours sous la vue, le reste dans « Détails »
    E.b.querySelector('.ci-carte').appendChild($('#ci-moment')); if (!mob()) $('#ci-panneau').prepend($('#ci-moment')); else E.b.querySelector('.ci-carte').appendChild(plusDetails()); if (!mob()) SM.showSub('meteo');
    hauteur(25); E.k.vue({ cap: s.haut > 0 ? s.cap / RAD + 32 : 180, haut: portrait ? -3 : 9, champ: portrait ? 68 : 58 });
    q('.ci-lieu').textContent = SM.G.formatCoord('wgs', ll.lat, ll.lng);
    SM.placeName(ll.lat, ll.lng).then(function (n) { if (E === moi && n) q('.ci-lieu').textContent = n; });
    E.k.lieu(ll.lat, ll.lng, function (z, x, y) { return SM.srcUrl('ortho', z, x, y); }, tracer).then(function (h) { if (E === moi && h) { E.sol = h.sol; E.k.demander(); q('.ci-att span').textContent = 'Arrivée des photos…'; } }, function () {
      if (E !== moi) return; q('.ci-att').hidden = true; SM.toast('Le relief n’a pas pu être chargé : seul le ciel est affiché. Vérifiez la connexion Internet.', { kind: 'warn' });
    });
    setTimeout(function () { if (E === moi) q('.ci-att').hidden = true; }, 30000);
    SMMeteo.air(ll.lat, ll.lng).then(function (f) { if (E === moi) { E.air = f; montrer(); } }, function () { /* air estimé d'après la visibilité */ });
    jours(); choisirJour(minuit(E.t), true);
  }
  function plusDetails() { var b = document.createElement('button'); b.type = 'button'; b.className = 'mf-b'; b.dataset.c = 'details'; b.innerHTML = ic('chev-up') + 'Vent, pluie, lune, planètes…'; return b; }
  function rue(ll) {
    var moi = E; E.k.vue({ champ: innerHeight > innerWidth ? 75 : 68, haut: 0 });
    chercherPhotos(ll.lat, ll.lng, 120).then(function (l) { return l.length ? l : chercherPhotos(ll.lat, ll.lng, 800); }).then(function (l) {
      if (E !== moi) return; if (!l.length) { fermer(); SM.toast('Pas encore de photo prise au sol à moins de 800 m d’ici. Il y en a surtout le long des routes et dans les villes.', { kind: 'info' }); return; }
      if (l[0].d > 120) SM.toast('Photo la plus proche : à ' + Math.round(l[0].d / 10) * 10 + ' m.', { kind: 'info' }); E.k.vue({ cap: l[0].az }); photo(l[0]);
    }, function () { if (E !== moi) return; fermer(); SM.toast('Les photos prises au sol ne répondent pas. Vérifiez la connexion Internet.', { kind: 'warn' }); });
  }
  function fermer(garde) {
    if (!E) return; var x = E; stop(); telephone(false); E = null; removeEventListener('resize', taille); if (x.ro) x.ro.disconnect(); clearTimeout(x.ts);
    $('#ci-panneau').prepend($('#ci-moment')); if (x.k) x.k.fermer(); x.b.remove(); document.body.classList.remove('ciel-ouvert'); boutons(); if (!garde && SM.subOpen() === 'meteo') SM.showSub(null);
  }
  function basculer(mode) { if (E && E.mode === mode) fermer(); else ouvrir(E ? (E.photo || E.ll) : null, mode, E && E.t); }
  function taille() { if (!E) return; document.body.style.setProperty('--ci', E.b.querySelector('.ci-carte').offsetHeight + 'px'); E.k.demander(true); caps(); }
  function clic(e) { var x = E && e.target.closest('[data-c]'); if (x) action(x.dataset.c, x); }
  function tracer(g, px, echelle) {   // l'itinéraire en cours, posé sur le sol
    SM.lignes().forEach(function (l) {
      [['#fff', 5], [l.color, 3]].forEach(function (s) { g.strokeStyle = s[0]; g.lineWidth = Math.max(s[1] * 0.45, s[1] / echelle); g.lineJoin = g.lineCap = 'round'; g.beginPath(); l.line.forEach(function (p, i) { var q = px(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); });
    });
  }

  // ---------- Photos à 360° prises au sol : Panoramax, l'équivalent libre de Street View ----------
  function chercherPhotos(lat, lng, rayon) {
    return fetch('https://api.panoramax.xyz/api/search?limit=60&place_distance=0-' + (rayon || 120) + '&place_position=' + lng.toFixed(5) + ',' + lat.toFixed(5)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      return (j.features || []).filter(function (f) { var o = f.properties['pers:interior_orientation']; return o && o.field_of_view === 360 && f.assets.sd; }).map(function (f) {
        var g = f.geometry.coordinates, dx = (g[0] - lng) * Math.cos(lat * RAD) * 111320, dy = (g[1] - lat) * 111320;
        return { id: f.id, lat: g[1], lng: g[0], d: Math.hypot(dx, dy), cap: Math.atan2(dx, dy) / RAD, az: +f.properties['view:azimuth'] || 0, tan: signe(f.properties['pers:pitch']), rou: signe(f.properties['pers:roll']), date: f.properties.datetime, par: f.properties['geovisio:producer'] || '', lic: f.properties.license || '', sd: f.assets.sd.href, hd: f.assets.hd && f.assets.hd.href };
      }).sort(function (a, b) { return a.d + Math.abs(a.tan) - b.d - Math.abs(b.tan); });   // la plus proche, de préférence prise bien droite
    });
  }
  function signe(a) { return ((+a || 0) + 540) % 360 - 180; }
  function image(u) { return new Promise(function (ok, non) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = non; i.src = u; }); }
  function photo(f) {
    var moi = E, tour = E.tp = (E.tp || 0) + 1; E.photo = f; E.q('.ci-pas').hidden = false;
    E.q('.ci-att').hidden = false; E.q('.ci-att span').textContent = 'Chargement de la photo…';
    E.q('.ci-pas small').textContent = 'Photo du ' + new Date(f.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + f.par + ', Panoramax, ' + f.lic;
    function bon() { return E === moi && tour === E.tp; }
    image(f.sd).then(function (i) {
      if (!bon()) return; E.k.photo(i, f.az, f.tan, f.rou); E.q('.ci-att').hidden = true; caps();
      if (E.k.niveau && f.hd) setTimeout(function () { if (bon()) image(f.hd).then(function (h) { if (bon()) E.k.photo(h, f.az, f.tan, f.rou); }, function () { }); }, 900);   // la version fine, si l'on s'arrête ici
      E.suite = chercherPhotos(f.lat, f.lng).catch(function () { return []; });
    }, function () { if (bon()) { E.q('.ci-att').hidden = true; SM.toast('Cette photo n’a pas pu être chargée.', { kind: 'warn' }); } });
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
      if (!E) return; E.fc = 0; var h = '', ca = E.b.querySelector('.ci-carte'), H = ca.offsetHeight ? ca.offsetTop : E.b.clientHeight;
      ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].forEach(function (n, i) { var p = E.k.ecran(i * 45, 0); if (p && p[0] > 14 && p[0] < E.b.clientWidth - 14 && p[1] > 40 && p[1] < H - 14) h += '<span class="' + (n.length > 1 ? 'pt' : '') + '" style="left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px">' + n + '</span>'; });
      if (E.astres && !E.photo) {   // les planètes visibles, par leur nom
        var pl = E.astres.filter(function (a) { return a.visible; }); pl.forEach(function (a) { var p = E.k.ecran(a.cap / RAD, a.haut / RAD); if (p && p[0] > 30 && p[0] < E.b.clientWidth - 30 && p[1] > 30 && p[1] < H - 20) h += '<span class="et pl" style="left:' + p[0].toFixed(0) + 'px;top:' + (p[1] + 17).toFixed(0) + 'px">' + a.nom + '</span>'; });
      }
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
  function viser(cap, haut, champ) {   // tourne en douceur vers une direction
    var v = E.k.lire(), c0 = v.cap, h0 = v.haut, dc = ((cap - c0 + 540) % 360) - 180, z0 = v.champ, z1 = champ || z0, t0 = performance.now(), moi = E; telephone(false); if (E.elan) cancelAnimationFrame(E.elan);
    (function pas(t) { if (E !== moi) return; var f = Math.min(1, Math.max(0, (t - t0) / 700)), k = f * f * (3 - 2 * f); E.k.vue({ cap: c0 + dc * k, haut: h0 + (haut - h0) * k, champ: z0 * Math.pow(z1 / z0, k) }); caps(); if (f < 1) E.elan = requestAnimationFrame(pas); })(t0);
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
    var h = '', m = minuit(Date.now()); for (var i = 0; i <= 6; i++) { var t = jourPlus(m, i); h += '<button type="button"' + (i > 5 ? ' class="tend" title="Simple tendance"' : '') + ' data-c="jour" data-j="' + t + '">' + nomJour(t) + '</button>'; }
    E.q('.ci-jours').innerHTML = h + '<label>Autre date<input type="date" aria-label="Autre date"></label>';
    E.q('.ci-jours input').addEventListener('change', function () { var p = this.value.split('-'); if (p.length === 3 && +p[0] > 1900) { stop(); choisirJour(+new Date(+p[0], p[1] - 1, +p[2])); } });
  }
  function choisirJour(j, garde) {
    var m = minutes(E.t), moi = E, tour = ++E.tour, bt = null; E.jour = j; if (!garde) E.t = instant(m);
    E.q('.ci-jours').querySelectorAll('[data-j]').forEach(function (x) { var on = +x.dataset.j === j; x.classList.toggle('on', on); if (on) bt = x; });
    var l = E.q('.ci-jours label'); l.classList.toggle('on', !bt); l.firstChild.nodeValue = bt ? 'Autre date' : nomJour(j); if (mob()) (bt || l).scrollIntoView({ block: 'nearest', inline: 'center' });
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
    if (a === 'lire') lire();
    else if (a === 'jour') { stop(); choisirJour(+x.dataset.j); }
    else if (a === 'mnt') { stop(); E.t = Date.now(); choisirJour(minuit(E.t), true); }
    else if (a === 'avancer') avancer();
    else if (a === 'tel') telephone(!E.tel);
    else if (a === 'details') SM.showSub('meteo');
    else if (a === 'astre') {
      var o = E.astres.filter(function (s) { return s.nom === x.dataset.n; })[0]; if (!o) return; if (mob()) SM.mobCarte();
      viser(o.cap / RAD, Math.max(2, Math.min(85, o.haut / RAD)), o.nom === 'Lune' ? 9 : 50); if (o.haut < -0.01) SM.toast((o.nom === 'Lune' ? 'La lune' : o.nom === 'Soleil' ? 'Le soleil' : o.nom) + ' est sous l’horizon à cette heure, dans cette direction.', { kind: 'info' });
    }
  }

  // ---------- Montrer ----------
  function court(t) { return t == null ? null : heure(t).replace(' h ', ' h '); }
  // Les nuages du satellite remplacent ceux de la prévision quand la photo date de moins de 40 minutes
  function vuDuCiel(o) { var s = E.sat; if (!o || !s || Math.abs(s.t - E.t) > 40 * 60000) return o; o = Object.assign({}, o, { moyen: s.moyen, haut: s.haut }); if (s.jour) o.bas = s.bas; return o; }
  function satellite(o) {
    clearTimeout(E.ts); if (E.lit || !window.SMSatellite) return; var moi = E, t = SMSatellite.heure(E.t); if (t === E.tsat) return;
    if (t == null || !o) { E.tsat = null; if (E.sat) { E.sat = null; E.k.satellite(null); } return; }
    E.ts = setTimeout(function () { if (E !== moi) return; E.tsat = t; SMSatellite.demander(E.ll.lat, E.ll.lng, E.t, o).then(function (s) { if (E !== moi || E.tsat !== t) return; E.sat = s; E.k.satellite(s); montrer(); }, function () { if (E === moi && E.tsat === t) { E.sat = null; E.k.satellite(null); montrer(); } }); }, 350);
  }
  function astres(s, lu) {
    var ll = E.ll, lim, cle = minuit(E.t); lim = E.k.limite();
    E.astres = [{ nom: 'Soleil', cap: s.cap, haut: s.haut }, { nom: 'Lune', cap: lu.cap, haut: lu.haut }].concat(E.pl.map(function (p) { return { nom: p.nom, cap: p.cap, haut: p.haut, visible: p.haut > 0.03 && p.mag < Math.min(4.5, lim - 0.3) }; }));
    if (E.lit) return; if (E.cleP !== cle) { E.cleP = cle; E.ps = SMAstres.passages(function (t) { return SMLumiere.soleil(t, ll.lat, ll.lng).haut; }, cle, -0.833 * RAD); E.pm = SMAstres.passages(function (t) { return SMAstres.lune(t, ll.lat, ll.lng).haut; }, cle, -0.833 * RAD); }
    function lc(p) { return [p.lever != null ? 'lever ' + court(p.lever) : '', p.coucher != null ? 'coucher ' + court(p.coucher) : ''].filter(Boolean).join(', '); }
    var vis = E.astres.filter(function (a) { return a.visible; }), h = [['Soleil', 'sun', lc(E.ps)], ['Lune', 'moon', SMAstres.phase(lu.age) + ', éclairée à ' + Math.round(lu.eclat * 100) + ' %<br>' + lc(E.pm)]].map(function (x) { return '<button type="button" data-c="astre" data-n="' + x[0] + '" title="Tourner la vue vers ' + (x[0] === 'Lune' ? 'la lune' : 'le soleil') + '">' + ic(x[1]) + '<span><b>' + x[0] + '</b><small>' + x[2] + '</small></span></button>'; }).join('') +
      '<p class="ci-pl">' + (vis.length ? 'Planètes visibles : ' + vis.map(function (a) { return '<button type="button" data-c="astre" data-n="' + a.nom + '">' + a.nom + '</button>'; }).join('') : s.haut > -0.05 ? 'Les planètes apparaissent à la tombée de la nuit.' : 'Aucune planète visible à cette heure.') + '</p>';
    var d = E.q('.ci-astres'); if (d._h !== h) { d._h = h; d.innerHTML = h; }
  }
  function montrer(defile) {
    if (!E || E.mode !== 'ciel') return;
    var ll = E.ll, s = SMLumiere.soleil(E.t, ll.lat, ll.lng), lu = SMAstres.lune(E.t, ll.lat, ll.lng), prevu = E.met ? SMMeteo.a(E.met.heures, E.t) : null, o = vuDuCiel(prevu), q = E.q, nuit = s.haut < -0.1, du = o !== prevu;
    if (o && E.air) { if (!du) o = Object.assign({}, o); o.trouble = E.air(E.t); }
    E.voute = SMMeteo.voute(E.t, ll.lat, ll.lng); E.pl = SMAstres.planetes(E.t, E.voute); E.k.temps(o, s, lu, E.t, E.voute, E.pl); E.etoiles = E.k.limite() > 3 && (!o || SMMeteo.couvert(o) < 75 && o.vis > 3000); if (defile) E.k.demander(true); else satellite(prevu); astres(s, lu); caps();
    var c = q('.ci-piste input'); c.value = minutes(E.t); c.setAttribute('aria-valuetext', heure(E.t));
    q('.ci-etat b').textContent = heure(E.t); q('.ci-etat span').textContent = o ? SMMeteo.mots(o, nuit) + ', ' + Math.round(o.temp) + ' °C' : E.pq === 'attente' ? 'Recherche de la météo…' : E.pq === 'panne' ? 'Astres seulement : la météo ne répond pas' : 'Astres seulement : pas de météo pour ce jour';
    var l = o ? [['Vent', '<i style="transform:rotate(' + Math.round(o.dir + 180) + 'deg)">' + ic('north') + '</i>' + Math.round(o.vent) + ' km/h', o.raf != null && o.raf > o.vent + 5 ? 'rafales ' + Math.round(o.raf) : 'de ' + SMMeteo.vers(o.dir)], ['Pluie', o.pluie < 0.1 ? 'aucune' : o.pluie.toFixed(1).replace('.', ',') + ' mm/h', o.temp < 1 && o.pluie >= 0.1 ? 'en neige' : ''],
      ['Nuages', Math.round(SMMeteo.couvert(o)) + ' %', du ? 'vus du satellite' : o.bas > 8 ? 'dès ' + Math.round(o.base / 50) * 50 + ' m' : o.moyen + o.haut > 10 ? 'en altitude' : ''], ['Visibilité', km(o.vis), o.visEstimee ? 'estimée' : '']] : [];
    var html = l.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '<small>' + x[2] + '</small></dd></div>'; }).join(''), dl = q('dl'); if (dl._h !== html) { dl._h = html; dl.innerHTML = html; }
    var fi = o && !E.met.passe && SMMeteo.fiabilite(E.t, Date.now(), prevu, E.met.autre && SMMeteo.a(E.met.autre.heures, E.t)), li = E.met && '<a href="' + E.met.lien + '" target="_blank" rel="noopener">' + E.met.source + '</a>';
    var sr = !o ? '' : (fi ? '<b class="f' + fi.note + '">' + ['Simple tendance', 'Fiabilité moyenne', 'Prévision fiable'][fi.note] + '</b> ' + (fi.accord === true ? 'Deux services météo sont d’accord. ' : fi.accord === false ? 'Les deux services météo ne disent pas la même chose. ' : 'Un seul service météo a répondu. ') : 'Météo passée. ') + 'Source : ' + li + '. ' +
      (E.sat ? 'Nuages placés d’après la photo satellite de ' + heure(E.sat.t) + ' (<a href="https://view.eumetsat.int/" target="_blank" rel="noopener">EUMETSAT</a>) ; leurs détails sont une illustration.' : 'La place exacte des nuages est une illustration.'); var so = q('.ci-source'); if (so._h !== sr) { so._h = sr; so.innerHTML = sr; }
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
  // ---------- Branchements (une seule fois) ----------
  var pan = $('#ci-panneau'); if (!pan) return;
  pan.addEventListener('click', function (e) { if (!E || E.b.contains(e.target)) return; clic(e); });
  pan.querySelector('.ci-lire').innerHTML = ic('play');
  pan.querySelector('.ci-piste input').addEventListener('input', function () { if (!E) return; stop(); E.t = instant(+this.value); montrer(); });
  pan.querySelector('.ci-haut input').addEventListener('input', function () { if (E) hauteur(2 * Math.pow(2000, this.value / 100), true); });
  $('#meteo-btn').addEventListener('click', function () { basculer('ciel'); }); $('#rue-btn').addEventListener('click', function () { basculer('rue'); });
  // Dans cette vue, + et − rapprochent le regard ; les autres boutons de la carte y ramènent d'abord
  $('.zoomctl').addEventListener('click', function (e) {
    var b = E && e.target.closest('button'); if (!b || b.id === 'meteo-btn' || b.id === 'rue-btn') return;
    if (b.id !== 'zoom-in' && b.id !== 'zoom-out') { fermer(); return; }
    e.stopPropagation(); var v = E.k.lire(); viser(v.cap, v.haut, v.champ * (b.id === 'zoom-in' ? 0.6 : 1.66));
  }, true);
  document.addEventListener('keydown', function (e) { if (E && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.stopImmediatePropagation(); fermer(); } }, true);
  SM.map.on('moveend', function () { if (!E) return; var c = SM.map.getCenter(), loin = E.mc && c.distanceTo(E.mc) > 500; E.mc = c; if (loin) ouvrir(c, E.mode, E.t); });   // recherche d'un lieu : la vue s'y transporte
  window.SMCiel = { ouvrir: ouvrir, fermer: fermer, basculer: basculer, ouvert: function () { return !!E; }, etat: function () { return E; } };
})();
