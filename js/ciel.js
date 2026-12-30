'use strict';
/* Le ciel et la météo, sur la carte elle-même. Le ciel fait partie de la 3D : dès qu'on lève la tête (js/relief3d.js), il est là, à l'heure qu'il est.
   Le bouton « météo » y ajoute de quoi choisir le jour et l'heure. Les photos au sol et la caméra du téléphone prennent la place de la carte,
   avec les mêmes boutons et les mêmes gestes. Le dessin est dans js/ciel3d.js, les données dans js/meteo.js, js/satellite.js et js/neige.js,
   les astres dans js/astres.js et js/lumiere.js. */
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
  function boutons() {
    [['#meteo-btn', 'ciel', 'la météo'], ['#rue-btn', 'rue', 'les photos prises au sol'], ['#cam-btn', 'camera', 'le nom des montagnes avec la caméra']].forEach(function (x) {
      var b = $(x[0]), on = !!E && E.mode === x[1] && !E.discret || x[1] === 'rue' && SMRues.actif(); if (!b) return; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = (on ? 'Revenir à la carte' : 'Voir ' + x[2]); b.setAttribute('aria-label', b.title);
    });
  }

  /* mode : « ciel » : le ciel derrière la carte en relief ; discret : sans les réglages de la météo, parce qu'on a simplement levé la tête
            « camera » : l'image du téléphone, avec le nom des sommets et l'itinéraire
            « rue » : photos prises au sol */
  var avant = null;   // la carte telle qu'elle était avant la météo : { relief, pente }
  var outil = null;   // l'outil de tracé mis en pause : { t, r, m }
  // Le ciel derrière la carte n'est préparé qu'une fois, puis mis en pause et repris : le recréer à chaque fois faisait un à-coup en levant la tête.
  var reserve = null;   // { toile, k }
  function preparer() {
    if (reserve) return reserve; var t = document.createElement('canvas'); t.className = 'ci-fond'; reserve = { toile: t, k: null };
    try { reserve.k = SMCiel3D.creer(t); } catch (e) { console.error(e); } return reserve;
  }
  function jeter() { if (!reserve) return; if (reserve.k) reserve.k.fermer(); reserve.toile.remove(); reserve = null; }
  function ouvrir(ll, mode, quand, discret, rayon) {   // rayon : jusqu'où chercher une photo (mètres), quand on a touché une rue de la carte
    var ici = !!ll; ll = L.latLng(ll || SM.map.getCenter()).wrap(); mode = mode || 'ciel';
    if (!discret) { SM.hideCtx(); if (SM.closePops) SM.closePops(); if (mob() && SM.mobCarte) SM.mobCarte(); }
    if (E && E.mode === 'ciel' && mode === 'ciel' && !ici) { if (!discret) reveler(); return; }
    if (E) fermer(mode === 'rue' ? 'vue' : 'meteo');
    if (mode === 'ciel' && !discret) noter();
    if (mode === 'ciel' && ici && SM.map.distance(ll, SM.map.getCenter()) > 100) SM.map.setView(ll, Math.max(13, SM.map.getZoom()));
    var b = document.createElement('section'), toile, plein = mode !== 'ciel'; b.id = 'ciel'; b.className = 'en-' + mode; b.setAttribute('aria-label', { rue: 'Photos prises au sol', ciel: 'Ciel et météo', camera: 'Caméra' }[mode]);
    b.innerHTML = (plein ? '<canvas tabindex="0" aria-label="Glissez pour regarder autour de vous"></canvas><div class="ci-plate" hidden><img alt=""></div>' : '<canvas class="ci-pluie" hidden></canvas>') + '<div class="ci-caps" aria-hidden="true"></div>' +
      (mode === 'rue' ? '<div class="ci-fl"><div class="ci-anneau"></div></div><p class="ci-credit" hidden></p>' : '') + '<div class="ci-att" role="status"' + (discret ? ' hidden' : '') + '><i></i><span>' + (mode === 'rue' ? 'Recherche de photos…' : mode === 'camera' ? 'Ouverture de la caméra…' : 'Mise en relief…') + '</span></div><div class="ci-carte"></div>';
    $('#mapwrap').appendChild(b); toile = plein ? b.querySelector('canvas') : null;
    var q = function (s) { return b.querySelector(s) || $('#ci-panneau').querySelector(s); };
    E = { b: b, q: q, mode: mode, discret: !!discret, ll: ll, t: quand || Date.now(), met: null, tour: 0, lit: false, mc: SM.map.getCenter(), toile: toile };
    if (!plein) { var pr = preparer(); toile = E.toile = pr.toile; E.k = pr.k; if (E.k) E.k.pause(false); }
    else try { E.k = SMCiel3D.creer(toile); } catch (e) { E.k = null; console.error(e); }
    if (!E.k) { fermer(); if (!discret) SM.toast('Cet appareil ne sait pas afficher cette vue.', { kind: 'warn' }); return; }
    if (plein) document.body.classList.add('ciel-ouvert', mode === 'rue' ? 'en-photos' : 'en-camera'); boutons();
    E.k.perdu = function () { if (!plein) jeter(); if (E && E.b === b) { fermer(); SM.toast('L’affichage s’est arrêté : la mémoire de l’appareil est pleine.', { kind: 'warn' }); } };
    b.addEventListener('click', clic); addEventListener('resize', taille); E.ro = window.ResizeObserver && new ResizeObserver(taille); if (E.ro) E.ro.observe(b);
    if (plein) { gestes(toile); toile.focus({ preventScroll: true }); }
    if (mode === 'rue') { consulter(); rue(ll, rayon); return; }
    if (mode === 'camera') { E.k.vue({ alt: 1.7, cap: 0, haut: 0, champ: 60 }); poser(ll); filmer(true); } else { if (!discret) panneau(); surCarte(); }
    consulter(); if (discret) return;   // sans la météo : le soleil, la lune et les étoiles se calculent sur place
    jours(); lieuChange(ll, true);
  }
  // Météo, photos au sol et caméra servent à consulter la carte : le tracé en cours se met en pause et reprend à la sortie
  function consulter() {
    var oui = !!E && !E.discret;
    if (oui && !outil) { outil = { t: SM.toolNow(), r: SM.S.rail, m: SM.S.mode }; if (outil.t !== 'pan') SM.setTool('pan'); }
    else if (!oui && outil) { var o = outil; outil = null; if (o.t !== 'pan' && SM.toolNow() === 'pan' && SM.S.rail === o.r && SM.S.mode === o.m) SM.setTool(o.t); }
  }
  function noter() { if (!avant) avant = { relief: !!window.SM3D && SM3D.actif(), pente: window.SM3D && SM3D.actif() && !SM3D.tete() ? SM3D.gl.getPitch() : 0 }; }
  // Les réglages : dans le panneau sur ordinateur ; sur téléphone, un bandeau de deux lignes en bas (l'heure et la glissière), le reste derrière la flèche
  function panneau() {
    document.body.classList.add('meteo-ouverte'); if (!mob()) { if (panneauAvant === null) panneauAvant = !!SM.S.panelOpen; $('#ci-panneau').prepend($('#ci-moment')); SM.showSub('meteo'); return; }
    var c = E.b.querySelector('.ci-carte'), p = document.createElement('button'); p.type = 'button'; p.className = 'ci-plus'; p.dataset.c = 'details'; p.setAttribute('aria-label', 'Autres jours, vent, pluie, lune et planètes'); p.innerHTML = ic('chev-up');
    c.appendChild($('#ci-moment .ci-etat')); $('#ci-moment .ci-temps').appendChild(p); c.appendChild($('#ci-moment .ci-temps')); taille();
  }
  function ranger() {   // tout revient dans le panneau
    var m = $('#ci-moment'), c = E && E.b.querySelector('.ci-carte'); if (c && c.firstChild) { var p = c.querySelector('.ci-plus'); if (p) p.remove(); m.querySelector('.ci-lieu').after(c.querySelector('.ci-etat'), c.querySelector('.ci-temps')); }
    document.body.classList.remove('meteo-ouverte'); if (SM.subOpen() === 'meteo') { SM.showSub(null); if (panneauAvant === false) SM.closePanel(); }
    panneauAvant = null;
  }
  var panneauAvant = null;   // le panneau était-il ouvert avant la météo ? on le remet comme il était
  function reveler() { if (!E.discret) return; noter(); E.discret = false; panneau(); boutons(); largeur(); jours(); lieuChange(E.ll, true); }   // le ciel était déjà là : on ajoute les réglages
  function lieuChange(ll, debut) {   // un nouveau lieu : son nom, son air, sa météo
    var moi = E; E.ll = ll; E.cleP = null; E.tsat = undefined; E.tne = null; nommer(ll);
    if (E.mode !== 'rue') webcams(ll, 3, 40).then(function (w) { if (E !== moi || E.ll !== ll) return; var p = E.q('.ci-webcams'); p.hidden = !w.length; p.innerHTML = w.length ? 'Webcams proches : ' + w.join(', ') : ''; });
    SMMeteo.air(ll.lat, ll.lng).then(function (f) { if (E === moi && E.ll === ll) { E.air = f; montrer(); } }, function () { /* air estimé d'après la visibilité */ });
    choisirJour(debut ? minuit(E.t) : E.jour, true, !debut);
  }
  function nommer(ll) {
    var moi = E, p = E.q('.ci-lieu'), tour = E.tn = (E.tn || 0) + 1; E.ln = ll; p.textContent = SM.G.formatCoord('wgs', ll.lat, ll.lng);
    SM.placeName(ll.lat, ll.lng).then(function (n) { if (E === moi && tour === E.tn && n) p.textContent = n; }, function () { });
  }

  // ---------- Le ciel derrière la carte en relief ----------
  function surCarte() {
    var moi = E, t0 = Date.now(); if (!SM3D.actif()) SM3D.open(true);
    (function attendre() {
      if (E !== moi) return;
      if (SM3D.actif()) { accrocher(); return; }
      if (!SM3D.enCours() && navigator.onLine && Date.now() - t0 < 1300) { SM3D.open(true); setTimeout(attendre, 120); return; }   // la 3D d'avant finit de se poser
      if (!SM3D.enCours() || Date.now() - t0 > 25000) { fermer(); return; }   // pas de relief ici : js/relief3d.js a déjà dit pourquoi
      setTimeout(attendre, 120);
    })();
  }
  function largeur() { if (E.gl && !E.champ0) { E.champ0 = E.gl.getVerticalFieldOfView(); SM3D.champ(50); if (!SM3D.tete() && E.gl.getPitch() < 74 && SM3D.rendre(true)) E.gl.easeTo({ pitch: 78, duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1500 }); } }
  function accrocher() {
    var g = E.gl = SM3D.gl, moi = E, boite = g.getContainer(); E.k.dessine = fondCiel; boite.insertBefore(E.toile, boite.firstChild); E.q('.ci-att').hidden = true;
    E.cam = function () { if (E === moi) camera(); }; g.on('move', E.cam); g.on('remove', function () { if (E === moi) fermer(); });
    E.veille = setInterval(function () { if (E === moi && !SM3D.actif()) fermer(); }, 400);   // le relief a été quitté autrement
    if (!E.discret) largeur(); if (E.ligne != null) SM3D.neige(E.ligne); camera(); montrer();
  }
  // Les nuages en volume au-dessus de la carte : chargés seulement quand on prend de la hauteur
  function dessus() {
    if (!E || !E.gl || E.discret || !window.SMAir) return; SMGlobe.temps(E.t); var z = E.gl.getZoom(); if (E.air3) E.air3.temps(E.t); if (z > 10.8 || E.lit || Date.now() < (E.repos || 0)) return;
    if (!E.air3) { try { E.air3 = SMAir.nuages(E.gl); } catch (e) { console.error(e); E.air3 = { temps: function () { }, monde: function () { }, region: function () { }, oter: function () { } }; } E.air3.temps(E.t); }
    var moi = E, c = E.gl.getCenter().wrap(), t = E.t, cm = 'm' + Math.floor(t / 10800000), s = SMSatellite.heure(t);
    if (z < 6.5 && E.cm !== cm) { E.cm = cm; SMSatellite.monde(t).then(function (x) { if (E === moi && E.cm === cm) E.air3.monde(x); }, function () { if (E === moi && E.cm === cm) { E.cm = null; E.repos = Date.now() + 60000; } }); }
    if (z < 3.5 && E.cr) return; if (E.lr && c.distanceTo(E.lr) < 450000) c = E.lr; else E.lr = c;   // on ne recharge pas à chaque petit déplacement
    var cr = [s == null ? 'p' + Math.floor(t / 1200000) : s, Math.round(c.lat), Math.round(c.lng)].join(); if (E.cr === cr) return; E.cr = cr; clearTimeout(E.tr);
    E.tr = setTimeout(function () { (s == null ? SMSatellite.prevue(c.lat, c.lng, t) : SMSatellite.region(c.lat, c.lng, t)).then(function (x) { if (E === moi && E.cr === cr) E.air3.region(x); }, function () { if (E === moi && E.cr === cr) { E.cr = null; E.repos = Date.now() + 60000; E.air3.region(null); }   // service muet : nouvel essai dans une minute
      }); }, 300);
  }
  function pres() { var z = E.gl.getZoom(), k = Math.max(0, Math.min(1, (z - 6.5) / 2.5)); return k * k * (3 - 2 * k); }   // 1 près du sol, 0 vu de l'espace
  function camera() {   // le ciel suit la caméra de la carte ; il est dessiné vu d'en bas, sinon les nuages passeraient sous nos pieds
    var g = E.gl, tr = g.transform, p = tr.getCameraLngLat(), c = g.getCenter(), sol = SM3D.tete() ? null : SM3D.altitude(c); if (sol != null) E.sol = sol; E.k.sol(E.sol || 0);
    if (E.discret && !E.tel && g.getPitch() < HORIZON - 6) { var moi = E; setTimeout(function () { if (E === moi && E.discret && g.getPitch() < HORIZON - 6) fermer(); }, 0); return; }   // l'horizon n'est plus dans l'image
    if (E.discret) assombrir();
    E.k.vue({ libre: true, cap: g.getBearing(), haut: g.getPitch() - 90, champ: g.getVerticalFieldOfView(), alt: 60, x: (p.lng - E.ll.lng) * Math.cos(E.ll.lat * RAD) * 111320, y: (p.lat - E.ll.lat) * 111320 }); caps();
    if (!E.discret && E.pr != null && Math.abs(pres() - E.pr) > 0.04 && !E.tpr) { var m = E; E.tpr = setTimeout(function () { m.tpr = 0; if (E === m && !E.discret) montrer(true); }, 80); }
  }
  // Pendant un déplacement, le navigateur peut afficher la carte avant que le ciel soit redessiné : on met derrière un dégradé aux couleurs du moment, jamais du blanc
  var bande = null;
  function fondCiel() {
    if (!E || !E.gl || performance.now() - (E.tf || 0) < 400) return; E.tf = performance.now();
    if (!bande) { bande = document.createElement('canvas'); bande.width = 1; bande.height = 8; } var g = bande.getContext('2d', { willReadFrequently: true }); g.drawImage(E.toile, 0, 0, 1, 8);
    var d = g.getImageData(0, 0, 1, 8).data, l = []; for (var i = 0; i < 8; i++) l.push('rgb(' + d[i * 4] + ',' + d[i * 4 + 1] + ',' + d[i * 4 + 2] + ') ' + (i * 12.5 + 6) + '%');
    E.gl.getContainer().style.background = 'linear-gradient(' + l.join() + ')';
  }
  function assombrir() {   // la nuit, la carte s'assombrit peu à peu à mesure qu'on lève les yeux ; tant qu'on la regarde, elle reste claire
    var u = Math.max(0, Math.min(1, (E.gl.getPitch() - 80) / 30)), n = Math.round(50 * (E.nuit || 0) * u * u * (3 - 2 * u)) / 100, f = n ? 'brightness(' + (1 - n) + ')' : '';
    if (E.filtre !== f) E.gl.getCanvas().style.filter = E.filtre = f;
  }
  function ambiance(o, s, lu) {   // la carte prend la lumière du moment : sombre la nuit, terne sous les nuages, voilée dans la brume
    if (!E.gl) return; if (E.discret) { E.nuit = Math.max(0, Math.min(1, (6 - s.haut / RAD) / 14)); assombrir(); if (E.pluie) pleuvoir(null); SM3D.transparent(true, 'rgb(' + E.k.horizon().map(function (v) { return Math.round(255 * Math.min(1, v)); }).join() + ')', 0); return; }   // simple coup d'œil au ciel : rien de lourd
    var h = s.haut / RAD, j = Math.max(0, Math.min(1, (h + 8) / 18)), gris = o ? SMMeteo.couvert(o) / 100 : 0, vis = o ? o.vis : 40000; j = j * j * (3 - 2 * j);
    var cl = (0.4 + 0.6 * j + 0.08 * (1 - j) * lu.eclat * (lu.haut > 0 ? 1 : 0)) * (1 - 0.2 * gris * j), sa = 0.55 + 0.45 * j - 0.25 * gris * j, pr = E.pr = pres(); cl = 1 + (cl - 1) * pr; sa = 1 + (sa - 1) * pr; var f = 'brightness(' + cl.toFixed(2) + ') saturate(' + sa.toFixed(2) + ')';
    if (E.filtre !== f) E.gl.getCanvas().style.filter = E.filtre = f;
    var br = Math.max(0, Math.min(1, 1 - Math.log(vis / 400) / Math.log(100))), c = E.k.horizon().map(function (v) { return Math.round(255 * Math.min(1, v / cl)); }), cle = c.map(function (v) { return v >> 2; }).join() + br.toFixed(2);
    if (E.cleB !== cle) { E.cleB = cle; SM3D.transparent(true, 'rgb(' + c.join() + ')', br); }
    SMLumiere.moment(E.t); pleuvoir(o);
  }
  function pleuvoir(o) {   // pluie ou neige : de vraies gouttes dans le paysage, entre le sol et les nuages (js/air.js)
    var c = E.q('.ci-pluie'), moi = E; E.pluie = o && o.pluie >= 0.1 ? o : null; c.hidden = !E.pluie; if (!E.pluie || E.gouttes || !window.SMAir) return;
    E.gouttes = SMAir.pluie(c, function () { if (E !== moi || !E.pluie || !E.gl) { moi.gouttes = null; return null; } return { gl: E.gl, o: E.pluie, sol: E.sol || 0, jour: Math.max(0, Math.sin(SMLumiere.soleil(E.t, E.ll.lat, E.ll.lng).haut)) * 3 }; });
  }

  // Autour de soi : les altitudes, pour savoir quels sommets se voient et où passe l'itinéraire
  function poser(ll) {
    var moi = E, n = E.np = (E.np || 0) + 1; E.crete = null; function bon() { return E === moi && E.np === n; }
    SMCiel3D.relief(ll.lat, ll.lng).then(function (h) { if (bon() && h) { E.sol = h.sol; E.alt = h; reperes(); } }, function () { if (bon()) SM.toast('Le relief n’a pas pu être chargé : les sommets ne seront pas nommés. Vérifiez la connexion Internet.', { kind: 'warn' }); });
  }
  function rue(ll, rayon) {
    var moi = E, R = rayon ? [rayon] : [40, 150, 400, 1000, 3000]; E.k.vue({ champ: innerHeight > innerWidth ? 75 : 68, haut: 0 });
    function google() { window.open(lienGoogle(ll), '_blank', 'noopener'); }
    (function plusLoin(i) {   // de plus en plus loin, jusqu'à trouver
      return chercherPhotos(ll.lat, ll.lng, R[i]).then(function (l) { return l.length || i === R.length - 1 || E !== moi ? l : plusLoin(i + 1); });
    })(0).then(function (l) {
      if (E !== moi) return; if (!l.length) { fermer(); SM.toast(rayon ? 'Pas de photo libre à cet endroit : touchez une rue bleue.' : 'Personne n’a encore partagé de photo libre à moins de 3 km d’ici.', { kind: 'info', sticky: true, action: { label: 'Ouvrir Google Street View', fn: google } }); return; }
      var d = l[0].d; if (d > 150 && !rayon) SM.toast('Photo libre la plus proche : à ' + (d < 950 ? Math.round(d / 10) * 10 + ' m.' : (d / 1000).toFixed(1).replace('.', ',') + ' km.'), { kind: 'info', action: { label: 'Google Street View ici', fn: google } }); E.k.vue({ cap: l[0].az }); photo(l[0]);
    }, function () { if (E !== moi) return; fermer(); SM.toast('Les photos prises au sol ne répondent pas. Vérifiez la connexion Internet.', { kind: 'warn' }); });
  }
  // ---------- Webcams publiques des environs (assets/webcams.json, tiré d'OpenStreetMap par scripts/webcams.py) ----------
  // Leurs images appartiennent à ceux qui les publient : on donne le lien, sans les recopier. La liste (100 Ko) n'est lue qu'à la première ouverture.
  var listeCams = null;
  function webcams(ll, max, portee) {
    listeCams = listeCams || fetch('assets/webcams.json').then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }); listeCams.catch(function () { listeCams = null; });
    return listeCams.then(function (l) {
      return l.map(function (c) { return { nom: c[2] || 'Webcam', url: c[3], d: Math.hypot(c[0] - ll.lat, (c[1] - ll.lng) * Math.cos(ll.lat * RAD)) * 111.32 }; }).filter(function (c) { return c.d < portee && /^https?:\/\//.test(c.url); }).sort(function (a, b) { return a.d - b.d; }).slice(0, max)
        .map(function (c) { return '<a href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.nom) + '</a> (' + (c.d < 1 ? 'à côté' : Math.round(c.d) + ' km') + ')'; });
    }).catch(function () { return []; });
  }
  function lienGoogle(p) { return 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + p.lat.toFixed(5) + '%2C' + p.lng.toFixed(5); }
  // pour : rien (on quitte), « meteo » (la carte reste en relief pour la suite), « vue » (vers les photos)
  function fermer(pour) {
    if (!E) return; if (!pour && E.mode === 'ciel' && !E.discret && avant && avant.relief && SM3D.actif() && SM3D.gl.getPitch() > HORIZON) { stop(); ranger(); E.discret = true; avant = null; E.champ0 = null; SM3D.champ(null); E.t = Date.now(); SMLumiere.moment(null); SM3D.neige(null); SMGlobe.temps(null); if (E.air3) { E.air3.oter(); E.air3 = E.cr = E.cm = null; } montrer(); boutons(); consulter(); return; }   // on garde les yeux au ciel, sans les réglages
    enSortie = true;   // sinon la caméra qui revient fait rouvrir le ciel sur la toile qu'on est en train de jeter
    var x = E; stop(); filmer(false); telephone(false); ranger(); E = null; removeEventListener('resize', taille); if (x.ro) x.ro.disconnect(); clearTimeout(x.ts); clearInterval(x.veille);
    SMGlobe.temps(null); if (x.air3) x.air3.oter(); if (x.gl) { x.gl.off('move', x.cam); if (SM3D.gl === x.gl) { x.gl.getCanvas().style.filter = ''; SM3D.transparent(false); x.gl.getContainer().style.background = ''; SM3D.neige(null); if (x.champ0) SM3D.champ(null); } SMLumiere.moment(null); }
    if (pour !== 'meteo' && avant) { var a = avant; avant = null; if (window.SM3D) { if (!a.relief) { if (SM3D.enCours()) SM3D.close(); } else if (SM3D.actif() && SM3D.rendre(true)) SM3D.gl.easeTo({ pitch: a.pente, duration: 700 }); } }   // même si le relief est encore en train d'arriver
    if (x.mode !== 'ciel') { if (x.k) x.k.fermer(); x.toile.remove(); } else if (reserve && reserve.k === x.k && x.k) { x.k.satellite(null); x.k.dessine = null; x.k.pause(true); if (!x.gl || SM3D.gl !== x.gl || !SM3D.actif()) jeter(); }
    x.b.remove(); document.body.classList.remove('ciel-ouvert', 'en-photos', 'en-camera'); boutons(); aiguille(null); if (pour !== 'meteo' && pour !== 'vue') consulter();
    enSortie = false;
  }
  function retour() { if (E && E.mode === 'camera' && avant) { var t = E.t; ouvrir(null, 'ciel', t); } else fermer(); }   // de la caméra, on revient à la météo si l'on en venait
  function aiguille(cap) {   // la boussole de la carte sert aussi dans les vues au sol
    var n = $('#north-btn'); if (!n) return; if (cap == null) { cap = window.SM3D && SM3D.actif() ? SM3D.gl.getBearing() : 0; } var r = Math.abs(((cap + 540) % 360) - 180) < 1; n.firstElementChild.style.transform = 'rotate(' + -cap + 'deg)'; n.classList.toggle('droit', r);
  }
  function basculer(mode) {
    if (mode === 'rue' && !(E && E.mode === 'rue')) { if (E && !E.discret) fermer(); SMRues.montrer(!SMRues.actif()); return; }   // d'abord les rues photographiées, sur la carte ; on choisit où regarder
    if (mode !== 'rue') SMRues.montrer(false);
    if (E && E.mode === mode && !E.discret) retour(); else ouvrir(E && E.photo ? E.photo : null, mode, E && E.t); }
  function taille() { if (!E) return; E.hc = 0; if (E.gl) camera(); if (E.film) setTimeout(cadrer, 60); document.body.style.setProperty('--ci', E.b.querySelector('.ci-carte').offsetHeight + 'px'); E.k.demander(true); caps(); }
  function clic(e) { var x = E && e.target.closest('[data-c]'); if (x) action(x.dataset.c, x); }
  // ---------- Photos à 360° prises au sol : Panoramax, l'équivalent libre de Street View ----------
  function chercherPhotos(lat, lng, rayon) {
    return fetch('https://api.panoramax.xyz/api/search?limit=60&place_distance=0-' + (rayon || 120) + '&place_position=' + lng.toFixed(5) + ',' + lat.toFixed(5)).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      return (j.features || []).filter(function (f) { var o = f.properties['pers:interior_orientation']; return f.assets.sd && (f.properties['view:azimuth'] != null || o && o.field_of_view === 360); }).map(function (f) {
        var g = f.geometry.coordinates, dx = (g[0] - lng) * Math.cos(lat * RAD) * 111320, dy = (g[1] - lat) * 111320;
        var o = f.properties['pers:interior_orientation'];
        return { id: f.id, plat: !(o && o.field_of_view === 360), lat: g[1], lng: g[0], d: Math.hypot(dx, dy), cap: Math.atan2(dx, dy) / RAD, az: +f.properties['view:azimuth'] || 0, tan: signe(f.properties['pers:pitch']), rou: signe(f.properties['pers:roll']), date: f.properties.datetime, par: f.properties['geovisio:producer'] || '', lic: f.properties.license || '', sd: f.assets.sd.href, hd: f.assets.hd && f.assets.hd.href };
      }).sort(function (a, b) { function v(x) { return x.d + (x.plat ? 40 : Math.abs(x.tan)); } return v(a) - v(b); });   // la plus proche, de préférence à 360° et prise bien droite
    });
  }
  function signe(a) { return ((+a || 0) + 540) % 360 - 180; }
  function image(u) { return new Promise(function (ok, non) { var i = new Image(); i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = non; i.src = u; }); }
  function photo(f) {
    var moi = E, tour = E.tp = (E.tp || 0) + 1, plate = E.q('.ci-plate'), cr = E.q('.ci-credit'), im = plate.querySelector('img'); E.photo = f; E.q('.ci-anneau').innerHTML = '';
    E.q('.ci-att').hidden = false; E.q('.ci-att span').textContent = 'Chargement de la photo…'; cr.hidden = false;
    cr.innerHTML = '<span class="lg">Photo du </span>' + new Date(f.date).toLocaleDateString('fr-FR', { day: 'numeric', month: mob() ? 'short' : 'long', year: 'numeric' }) + ', ' + esc(f.par) + ', ' + esc(f.lic) + '. <a href="' + lienGoogle(f) + '" target="_blank" rel="noopener"><span class="lg">Voir ici dans </span>Google Street View</a>';
    webcams(f, 1, 15).then(function (w) { if (w.length && bon()) cr.insertAdjacentHTML('beforeend', '<span class="lg">. Webcam : ' + w[0] + '</span>'); });
    function bon() { return E === moi && tour === E.tp; }
    function poser(i) { if (f.plat) { im.src = i.src; plate.hidden = false; E.k.vue({ cap: f.az, haut: 0 }); } else { plate.hidden = true; E.k.photo(i, f.az, f.tan, f.rou); } E.plat = f.plat; caps(); }
    image(f.sd).then(function (i) {
      if (!bon()) return; poser(i); E.q('.ci-att').hidden = true;
      if ((E.k.niveau || f.plat) && f.hd) setTimeout(function () { if (bon()) image(f.hd).then(function (h) { if (bon()) poser2(h); }, function () { }); }, 900);   // la version fine, si l'on s'arrête ici
      E.suite = chercherPhotos(f.lat, f.lng, 45).catch(function () { return []; }); E.suite.then(function (l) { if (bon()) fleches(voisines(l)); });
    }, function () { if (bon()) { E.q('.ci-att').hidden = true; SM.toast('Cette photo n’a pas pu être chargée.', { kind: 'warn' }); } });
    function poser2(h) { if (f.plat) im.src = h.src; else E.k.photo(h, f.az, f.tan, f.rou); }
  }
  // Où peut-on aller d'ici ? Une photo par direction, à une dizaine de mètres si possible. Une photo ordinaire doit regarder du côté où l'on va.
  function ecart(a, b) { return Math.abs(((a - b + 540) % 360) - 180); }
  function voisines(l) {
    var pris = []; l.filter(function (x) { return x.id !== E.photo.id && x.d > 2.5; }).sort(function (a, b) { return Math.abs(a.d - 9) + (a.plat ? ecart(a.az, a.cap) / 6 : 0) - Math.abs(b.d - 9) - (b.plat ? ecart(b.az, b.cap) / 6 : 0); })
      .forEach(function (x) { if (pris.length < 6 && !pris.some(function (p) { return ecart(p.cap, x.cap) < 45; })) pris.push(x); }); return E.voisines = pris;
  }
  function fleches(l) {   // comme dans Google Street View : des flèches posées au sol
    E.q('.ci-anneau').innerHTML = l.map(function (x) { return '<button type="button" data-c="aller" data-id="' + esc(x.id) + '" style="transform:rotate(' + x.cap.toFixed(0) + 'deg) translateY(-92px)" aria-label="Avancer vers ' + SMMeteo.vers(x.cap) + '" title="Avancer"><svg viewBox="0 0 48 40"><path d="M6 30 24 10l18 20"/></svg></button>'; }).join(''); caps();
  }
  function avancer(cap) {   // la photo suivante dans une direction
    if (!E.photo || !E.voisines) return; var m = E.voisines.filter(function (x) { return ecart(x.cap, cap) < 60; }).sort(function (a, b) { return ecart(a.cap, cap) - ecart(b.cap, cap); })[0];
    if (m) { E.voisines = null; photo(m); } else SM.toast('Pas de photo plus loin dans cette direction. Suivez les flèches au sol.', { kind: 'info' });
  }

  // ---------- Regarder ----------
  function regarder(d) { var v = E.k.lire(); if (d.cap != null) d.cap += v.cap; if (d.haut != null) d.haut += v.haut; E.k.vue(d); caps(); }
  function caps() {   // les points cardinaux, posés sur l'horizon ; deux chiffres du soleil et de la lune s'ils sont dans l'image
    if (!E || E.fc) return; E.fc = requestAnimationFrame(function () {
      if (!E) return; E.fc = 0; if (E.mode !== 'ciel') aiguille(E.k.lire().cap); if (E.mode === 'rue') { E.q('.ci-anneau').style.transform = 'rotateX(62deg) rotateZ(' + -E.k.lire().cap + 'deg)'; if (E.plat) {   // photo ordinaire : on la zoome et on la fait glisser, sans sortir du cadre
          var v = E.k.lire(), z = Math.max(1, (innerHeight > innerWidth ? 75 : 68) / v.champ), hp = E.b.clientHeight, wp = E.b.clientWidth, d = ((v.cap - E.photo.az + 540) % 360) - 180, u = hp / v.champ, mx = wp * (z - 1) / 2 + 30, my = hp * (z - 1) / 2 + 30, tx = Math.max(-mx, Math.min(mx, -d * u)), ty = Math.max(-my, Math.min(my, v.haut * u));
          E.k.vue({ cap: E.photo.az - tx / u, haut: ty / u }); E.q('.ci-plate img').style.transform = 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + z.toFixed(3) + ')'; E.q('.ci-caps').innerHTML = ''; E.lab = null; return;
        } }
      if (E.mode === 'camera') { var bas = hautCarte(); E.q('.ci-caps').innerHTML = etiquettes(bas).map(function (x) { return '<span class="' + x[1] + '" style="left:' + x[2].toFixed(0) + 'px;top:' + x[3].toFixed(0) + 'px">' + esc(x[0]) + '</span>'; }).join('') + noms(bas); return; }
      // Les mêmes étiquettes glissent avec le ciel : on ne les efface pas pour les réécrire
      var boite = E.q('.ci-caps'), l = E.lab = E.lab || new Map(), tour = E.tl = (E.tl || 0) + 1;
      etiquettes(E.hc = E.hc || hautCarte()).forEach(function (x) {
        var n = l.get(x[0]); if (!n) { n = document.createElement('span'); n.textContent = x[0]; n.className = x[1] + ' glisse'; boite.appendChild(n); l.set(x[0], n); }
        n._t = tour; if (n._off) { n._off = false; n.classList.remove('off'); } n.style.transform = 'translate(' + x[2].toFixed(1) + 'px,' + x[3].toFixed(1) + 'px) translate(-50%,' + (x[1].indexOf('et') < 0 ? '-100%' : '-50%') + ')';
      });
      l.forEach(function (n) { if (n._t !== tour && !n._off) { n._off = true; n.classList.add('off'); } });
    });
  }
  function hautCarte() { var ca = E.b.querySelector('.ci-carte'); E.lb = E.b.clientWidth; return ca.offsetHeight ? ca.offsetTop : E.b.clientHeight; }
  function etiquettes(H) {   // [texte, genre, x, y]
      var h = [], W = E.lb;
      ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].forEach(function (n, i) { var p = E.k.ecran(i * 45, 0); if (p && p[0] > 14 && p[0] < W - 14 && p[1] > 40 && p[1] < H - 14) h.push([n, n.length > 1 ? 'pt' : 'pcard', p[0], p[1]]); });
      if (E.astres && !E.photo) E.astres.forEach(function (a) { if (!a.visible) return; var p = E.k.ecran(a.cap / RAD, a.haut / RAD); if (p && p[0] > 30 && p[0] < W - 30 && p[1] > 30 && p[1] < H - 20) h.push([a.nom, 'et pl', p[0], p[1] + 17]); });   // les planètes visibles, par leur nom
      if (E.etoiles && !E.photo && window.SMEtoiles) {   // le nom des constellations, sans qu'ils se chevauchent
        var pris = []; [['Étoile polaire', 38, 89.3, 15]].concat(SMEtoiles.n).forEach(function (x) {
          var d = SMMeteo.etoile(x[1], x[2]), m = E.voute, z = m[2] * d[0] + m[5] * d[1] + m[8] * d[2]; if (z < 0.12) return;
          var p = E.k.ecran(Math.atan2(m[0] * d[0] + m[3] * d[1] + m[6] * d[2], m[1] * d[0] + m[4] * d[1] + m[7] * d[2]) / RAD, Math.asin(z) / RAD);
          if (!p || p[0] < 50 || p[0] > W - 50 || p[1] < 74 || p[1] > H - 20 || pris.some(function (q) { return Math.abs(q[0] - p[0]) < 105 && Math.abs(q[1] - p[1]) < 24; })) return;
          pris.push(p); h.push([x[0], 'et', p[0], p[1] - (x[3] || 0)]);
        });
      }
      return h;
  }
  // Les mêmes gestes que sur la carte : un doigt déplace ce qu'il touche, deux doigts tournent, inclinent et zooment
  function gestes(c) {
    var doigts = new Map(), deux = null, prec = null, vx = 0, vy = 0, der = 0, dep = null, droit = null;
    function deg() { return E.k.lire().champ / c.clientHeight; }
    function loupe(f) { if (!E.film) E.k.vue({ champ: E.k.lire().champ * f }); }
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    c.addEventListener('pointerdown', function (e) {
      if (E.elan) cancelAnimationFrame(E.elan); if (e.pointerType === 'touch') telephoneLache(); c.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]); vx = vy = 0; droit = e.button === 2 || e.button === 0 && e.ctrlKey ? new SMGestes.Souris() : null;
      dep = doigts.size > 1 || droit ? null : [e.clientX, e.clientY]; prec = Array.from(doigts.values()); deux = doigts.size === 2 ? new SMGestes.Doigts(prec[0], prec[1]) : null; if (droit) droit.de = [e.clientX, e.clientY];
    });
    c.addEventListener('pointermove', function (e) {
      var p = doigts.get(e.pointerId); if (!p) return; var dx = e.clientX - p[0], dy = e.clientY - p[1]; doigts.set(e.pointerId, [e.clientX, e.clientY]); if (dep && Math.hypot(e.clientX - dep[0], e.clientY - dep[1]) > 6) dep = null;
      if (dep) return;
      if (droit) { droit.bouge(e.clientX - droit.de[0], e.clientY - droit.de[1]); if (droit.actif) regarder({ cap: dx * 0.35, haut: -dy * 0.3 }); return; }
      if (doigts.size > 1) {
        var a = Array.from(doigts.values()); if (!deux) return; deux.bouge(a[0], a[1]); var g = SMGestes.entre(prec, a), m = (a[0][1] + a[1][1] - prec[0][1] - prec[1][1]) / 2, mx = (a[0][0] + a[1][0] - prec[0][0] - prec[1][0]) / 2; prec = a;
        if (deux.zoom) loupe(1 / g.zoom); if (!E.film && (deux.cap || deux.pente)) regarder({ cap: (deux.cap ? -g.deg : 0) + (deux.travers ? 0.3 * mx : 0), haut: deux.pente ? -m * 0.3 : 0 }); caps(); return;
      }
      var k = deg(); if (E.film) { E.film.main = true; E.film.dc -= dx * k; E.film.dh += dy * k; regarder({ cap: -dx * k, haut: dy * k }); return; }   // caméra : le doigt recale les noms sur les vrais sommets
      var t = e.timeStamp, dt = Math.max(4, t - der); der = t; vx = vx * 0.6 - dx * k / dt * 0.4; vy = vy * 0.6 + dy * k / dt * 0.4; regarder({ cap: -dx * k, haut: dy * k });
    });
    function fin(e) {
      if (!doigts.delete(e.pointerId)) return; var seul = !deux && !droit; prec = Array.from(doigts.values()); if (!doigts.size) deux = null;
      if (dep && e.type === 'pointerup' && E.mode === 'rue') {   // un clic sur la photo : on va par là
        dep = null; var bx = c.getBoundingClientRect(), v = E.k.lire(); avancer(v.cap + (E.plat ? 0 : Math.atan((e.clientX - bx.left - bx.width / 2) / (bx.height / 2) * Math.tan(v.champ * RAD / 2)) / RAD)); return;
      }
      if (!E || !seul || E.film || doigts.size || e.timeStamp - der > 60 || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      var t0 = performance.now(); (function glisse(t) { if (!E) return; var dt = Math.min(50, Math.max(0, t - t0)); t0 = t; vx *= Math.exp(-dt / 220); vy *= Math.exp(-dt / 220); if (Math.hypot(vx, vy) < 0.003) return; regarder({ cap: vx * dt, haut: vy * dt }); E.elan = requestAnimationFrame(glisse); })(t0);
    }
    c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
    c.addEventListener('wheel', function (e) { e.preventDefault(); loupe(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.002)); caps(); }, { passive: false });
    c.addEventListener('keydown', function (e) {   // flèches : avancer d'une photo à l'autre ; avec Maj : tourner, lever ou baisser les yeux. Comme sur la carte.
      var p = { ArrowLeft: [-4, 0, -90], ArrowRight: [4, 0, 90], ArrowUp: [0, 3, 0], ArrowDown: [0, -3, 180] }[e.key];
      if (p) { e.preventDefault(); if (e.shiftKey || E.mode !== 'rue' || p[0]) regarder({ cap: p[0], haut: p[1] }); else if (!e.repeat) avancer(E.k.lire().cap + p[2]); } else if (e.key === '+' || e.key === '-') { loupe(e.key === '+' ? 0.9 : 1.1); caps(); }
    });
  }
  function telephoneLache() { if (E && E.tel && !E.film) telephone(false); }   // on reprend la main au doigt
  function viser(cap, haut, champ) {   // tourne en douceur vers une direction
    if (E.mode === 'ciel') { telephone(false); if (!SM3D.viser(cap, haut, champ)) { SM.map.setZoom(13); setTimeout(function () { SM3D.viser(cap, haut, champ); }, 750); } return; }
    var v = E.k.lire(), c0 = v.cap, h0 = v.haut, dc = ((cap - c0 + 540) % 360) - 180, z0 = v.champ, z1 = champ || z0, t0 = performance.now(), moi = E; telephone(false); if (E.elan) cancelAnimationFrame(E.elan);
    (function pas(t) { if (E !== moi) return; var f = Math.min(1, Math.max(0, (t - t0) / 700)), k = f * f * (3 - 2 * f); E.k.vue({ cap: c0 + dc * k, haut: h0 + (haut - h0) * k, champ: z0 * Math.pow(z1 / z0, k) }); caps(); if (f < 1) E.elan = requestAnimationFrame(pas); })(t0);
  }
  // Le téléphone devient une fenêtre : on le tourne vers un endroit, on voit le ciel de cet endroit
  function orienter(r) {
    if (!E) return; if (E.mode === 'ciel') { if (SM3D.actif()) SM3D.regarder(r); return; } if (E.film) { r.cap += E.film.dc; r.haut += E.film.dh; }
    var v = E.k.lire(), dc = ((r.cap - v.cap + 540) % 360) - 180, k = Math.abs(dc) + Math.abs(r.haut - v.haut) > 25 ? 0.5 : 0.18;
    if (Math.abs(dc) + Math.abs(r.haut - v.haut) < 0.15) return; E.k.vue({ cap: v.cap + dc * k, haut: v.haut + (r.haut - v.haut) * k }); caps();
  }
  // ---------- Réalité augmentée : la caméra du téléphone, avec le nom des sommets, l'itinéraire et les astres à leur place ----------
  var CHAMP = 64;   // champ du grand côté de l'image filmée, moyenne des téléphones
  function filmer(oui) {
    if (!E) return; var f = E.film;
    if (!oui) { if (!f) return; E.film = null; clearInterval(f.cal); if (f.gps != null) navigator.geolocation.clearWatch(f.gps); if (f.flux) f.flux.getTracks().forEach(function (p) { p.stop(); }); f.v.remove(); E.b.classList.remove('en-film'); return; }
    if (f) return; var moi = E, v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.className = 'ci-film'; f = E.film = { v: v, dc: 0, dh: 0 };
    if (!E.tel) telephone(true);   // demandé tout de suite : l'iPhone ne l'accepte que pendant le toucher
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, resizeMode: { ideal: 'none' } } }).then(function (flux) {
      if (E !== moi || E.film !== f) { flux.getTracks().forEach(function (p) { p.stop(); }); return; }
      f.flux = flux; v.srcObject = flux; E.b.insertBefore(v, E.b.firstChild); E.b.classList.add('en-film'); E.k.pause(true); E.q('.ci-att').hidden = true; taille();
      v.addEventListener('loadedmetadata', cadrer); v.addEventListener('resize', cadrer); var j = v.play(); if (j) j.catch(function () { }); stop(); E.t = Date.now(); choisirJour(minuit(E.t), true);
      f.cal = setInterval(function () { if (E === moi && E.film === f) caler(f); }, 900); placeReelle(moi);
    }).catch(function (e) { if (E !== moi) return; retour(); SM.toast(e && e.name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorisez-la dans les réglages du téléphone.' : 'La caméra n’est pas disponible.', { kind: 'warn' }); });
  }
  // La boussole se trompe souvent de quelques degrés : on compare la ligne de crête filmée à celle du relief 3D, et on recale les noms dessus.
  // Un recalage n'est accepté que si deux images de suite donnent le même résultat. Si l'on corrige au doigt, on ne touche plus à rien.
  function caler(f) {
    if (f.main || !E.alt || !E.tel || !f.v.videoWidth || !window.SMCalage || document.hidden) return; var v = E.k.lire(), p = f.pose; f.pose = [v.cap, v.haut]; if (!p || Math.abs(((v.cap - p[0] + 540) % 360) - 180) + Math.abs(v.haut - p[1]) > 2.5) return;   // téléphone à peu près immobile
    if (!E.crete) E.crete = SMCalage.horizon(altitudes(oeil()), oeil().alt);
    var L0 = f.v.videoWidth, H0 = f.v.videoHeight, k = 160 / Math.max(L0, H0), w = Math.round(L0 * k), h = Math.round(H0 * k), c = f.toile || (f.toile = document.createElement('canvas')); c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true }), m = null; g.drawImage(f.v, 0, 0, w, h); v = E.k.lire();
    try { m = SMCalage.caler(SMCalage.crete(g.getImageData(0, 0, w, h).data, w, h), w, h, E.crete, { cap: v.cap, haut: v.haut, champ: 2 * Math.atan(Math.tan((f.champ || CHAMP) * RAD / 2) * H0 / Math.max(L0, H0)) / RAD }, f.cale ? 12 : 35, 7); } catch (e) { /* image illisible */ }
    if (!m || !m.sur) { f.essai = null; return; } var cap = f.dc + m.dc, haut = f.dh + m.dh, a = f.essai; f.essai = [cap, haut];
    if (!a || Math.abs(a[0] - cap) > 1.5 || Math.abs(a[1] - haut) > 1.5) return;
    f.dc = cap; f.dh = haut; f.champ = Math.max(50, Math.min(80, (f.champ || CHAMP) * (f.cale ? 1 + (m.zoom - 1) * 0.3 : m.zoom))); f.essai = null; cadrer();
    if (!f.cale) { f.cale = true; SM.toast('Noms calés sur les montagnes.', { kind: 'ok' }); }
  }
  function cadrer() { var f = E && E.film; if (f && f.v.videoWidth) { E.k.vue({ champ: SMReperes.champ(f.v.videoWidth, f.v.videoHeight, E.b.clientWidth, E.b.clientHeight, f.champ || CHAMP) }); caps(); } }
  function placeReelle(moi) {   // la caméra montre l'endroit où l'on est : les noms doivent être calculés de là
    function dire() { if (E === moi) SM.toast('Position inconnue : les noms sont calculés depuis le lieu choisi sur la carte.', { kind: 'warn' }); }
    if (!navigator.geolocation) { dire(); return; }
    var f = E.film, vu = false; f.gps = navigator.geolocation.watchPosition(function (p) {
      if (E !== moi || E.film !== f) return; var ll = L.latLng(p.coords.latitude, p.coords.longitude), av = f.ici; if (av && p.coords.accuracy > 60) return; f.ici = ll; if (!vu) { vu = true; }
      if (ll.distanceTo(E.ll) > (av ? 250 : 40)) { E.mc = ll; SM.map.setView(ll, SM.map.getZoom(), { animate: false }); E.alt = E.som = null; lieuChange(ll); poser(ll); } else if (!av || ll.distanceTo(f.rep || av) > 30) { f.rep = ll; E.crete = null; reperes(); }
      caps();
    }, function () { if (!vu) dire(); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
  }
  // L'œil. Avec la caméra, il suit la position du téléphone sans recharger le paysage à chaque pas ; altitudes toujours lues par rapport au centre du paysage.
  function oeil() { var i = E.film && E.film.ici; return i && E.alt ? { lat: i.lat, lon: i.lng, alt: sol(i.lat, i.lng) + 1.7 } : { lat: E.ll.lat, lon: E.ll.lng, alt: (E.sol || 0) + (E.k.lire().alt || 2) }; }
  function sol(lat, lon) { var q = SMReperes.versXY({ lat: E.ll.lat, lon: E.ll.lng }, { lat: lat, lon: lon }); return E.alt.en(q[0], q[1]); }
  function altitudes(o) { var q = SMReperes.versXY({ lat: E.ll.lat, lon: E.ll.lng }, o), h = E.alt; return function (x, y) { return h.en(x + q[0], y + q[1]); }; }
  function reperes() {   // les sommets que rien ne cache, d'ici et de cette hauteur
    if (!window.SMReperes || !E.alt) return; var moi = E, h = E.alt; clearTimeout(E.tr);
    SMReperes.demander(E.ll.lat, E.ll.lng).then(function (l) { if (E !== moi || E.alt !== h) return; E.tr = setTimeout(function () { if (E !== moi || E.alt !== h) return; var o = oeil(); E.som = SMReperes.visibles(l, o, altitudes(o)); caps(); }, 60); }, function () { /* sans les noms, la vue reste utile */ });
  }
  function noms(H) {   // sommets, puis itinéraire
    var h = '', pris = [], W = E.b.clientWidth, max = mob() ? 9 : 16;
    if (E.som) E.som.forEach(function (s) {
      if (pris.length >= max) return; var p = E.k.ecran(s.cap, s.haut); if (!p || p[0] < 46 || p[0] > W - 46 || p[1] < 150 || p[1] > H - 20) return;
      var l = s.nom.length * 3.7 + 12; if (pris.some(function (q) { return Math.abs(q[0] - p[0]) < q[2] + l && Math.abs(q[1] - p[1]) < 36; })) return; pris.push([p[0], p[1], l]);
      h += '<span class="som" style="left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px">' + esc(s.nom) + '<small>' + (s.dist < 9950 ? (s.dist / 1000).toFixed(1).replace('.', ',') : Math.round(s.dist / 1000)) + ' km</small></span>';
    });
    return E.film && E.alt ? guide(H, W) + h : h;
  }
  function loin(d) { return d < 950 ? Math.round(d / 10) * 10 + ' m' : (d < 9950 ? (d / 1000).toFixed(1).replace('.', ',') : Math.round(d / 1000)) + ' km'; }
  // La prochaine étape : la première qui est encore devant nous le long de l'itinéraire
  function prochaineEtape(o) {
    var w = SM.S.route.wps || [], l = SM.lignes().filter(function (x) { return x.id === 'route'; })[0]; if (w.length < 1) return null; if (!l) { var m = 0; w.forEach(function (x, i) { var a = SMReperes.versXY(o, x), b = SMReperes.versXY(o, w[m]); if (Math.hypot(a[0], a[1]) < Math.hypot(b[0], b[1])) m = i; }); var z = SMReperes.versXY(o, w[m]); if (Math.hypot(z[0], z[1]) < 40 && m < w.length - 1) m++; return { w: w[m], i: m }; }
    function pres(la, lo, de) { var b = de || 0, m = 1e12; for (var i = de || 0; i < l.line.length; i++) { var dx = (l.line[i][1] - lo) * Math.cos(la * RAD), dy = l.line[i][0] - la, d = dx * dx + dy * dy; if (d < m) { m = d; b = i; } } return b; }
    var n = pres(o.lat, o.lon), k = 0; for (var i = 0; i < w.length; i++) { k = pres(w[i].lat, w[i].lon, k); var q = SMReperes.versXY(o, w[i]); if (k > n && Math.hypot(q[0], q[1]) > 25 || i === 0 && Math.hypot(q[0], q[1]) > 150 && n === 0) return { w: w[i], i: i }; }
    return { w: w[w.length - 1], i: w.length - 1 };
  }
  // Sur l'image réelle : l'itinéraire, la direction de la prochaine étape, la course du soleil, et ce que l'on vise
  function guide(H, W) {
    var o = oeil(), en = altitudes(o), h = '', tr = '', v = E.k.lire();
    function dir(la, lo) { var q = SMReperes.versXY(o, { lat: la, lon: lo }); return { d: Math.hypot(q[0], q[1]), cap: Math.atan2(q[0], q[1]) / RAD, z: en(q[0], q[1]) }; }
    function au(d, z) { return d.d > 1 ? E.k.ecran(d.cap, Math.atan2(d.z + z - o.alt, d.d) / RAD) : null; }
    function dedans(p) { return p && p[0] > 34 && p[0] < W - 34 && p[1] > 130 && p[1] < H - 24; }
    function borne(p, cl, nom, sous) { return '<span class="som ' + cl + '" style="left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px">' + esc(nom) + '<small>' + sous + '</small></span>'; }
    SM.lignes().forEach(function (l) { var a = '', av = null; l.line.forEach(function (p) { var x = dir(p[0], p[1]), q = x.d < 3000 ? au(x, 0.2) : null; if (q && Math.abs(q[0]) < 6000 && Math.abs(q[1]) < 6000) { a += (av ? 'L' : 'M') + q[0].toFixed(0) + ' ' + q[1].toFixed(0); av = q; } else av = null; }); if (a) tr += '<path d="' + a + '" stroke="#fff" stroke-width="8"/><path d="' + a + '" stroke="' + esc(l.color) + '" stroke-width="5"/>'; });
    // course du soleil dans la journée, une marque par heure
    var j0 = minuit(E.t), s = '', suite = false; for (var k = 0; k <= 96; k++) { var a = SMLumiere.soleil(j0 + k * 900000, o.lat, o.lon), p = a.haut > 0 && E.k.ecran(a.cap / RAD, a.haut / RAD); if (!p || Math.abs(p[0]) > 4000 || Math.abs(p[1]) > 4000) { suite = false; continue; } s += (suite ? 'L' : 'M') + p[0].toFixed(0) + ' ' + p[1].toFixed(0); suite = true; if (k % 4 === 0 && dedans(p)) h += '<span class="sol-h" style="left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px">' + k / 4 + ' h</span>'; }
    if (s) tr += '<path class="sol-c" d="' + s + '"/>';
    var pro = prochaineEtape(o); (SM.S.route.wps || []).forEach(function (w, i) { var x = dir(w.lat, w.lon), p = au(x, 1.5); if (dedans(p) && !(pro && pro.i === i)) h += borne(p, 'wp', w.name || w.place || SM.titleOf(SM.S.route, i), loin(x.d)); });
    if (pro) { var x = dir(pro.w.lat, pro.w.lon), p = au(x, 1.5), nom = SM.nameOf(SM.S.route, pro.i), ec = ((x.cap - v.cap + 540) % 360) - 180;
      if (dedans(p)) h += borne(p, 'wp pro', nom, loin(x.d)); else if (x.d > 8) h += '<span class="vers ' + (ec < 0 ? 'g' : 'd') + '">' + ic(ec < 0 ? 'chev-left' : 'chev-right') + '<b>' + esc(nom) + '</b><small>' + loin(x.d) + '</small></span>'; }
    // viseur : l'azimut du milieu de l'image, et le terrain visé
    var ca = v.cap * RAD, pe = Math.tan(v.haut * RAD), t = 0; if (v.haut < 60) for (t = 15; t < 45000; t *= 1.02) if (en(Math.sin(ca) * t, Math.cos(ca) * t) - t * t * 6.83e-8 >= o.alt + pe * t) break;
    var c = E.k.ecran(v.cap, v.haut); if (c) h += '<i class="mire" style="left:' + c[0].toFixed(0) + 'px;top:' + c[1].toFixed(0) + 'px"></i>';
    h += '<span class="visee"><b>Azimut ' + Math.round(v.cap) % 360 + '°</b>' + (t > 15 && t < 45000 ? '<small>à ' + loin(t) + ', altitude ' + (Math.round(en(Math.sin(ca) * t, Math.cos(ca) * t) / 10) * 10).toLocaleString('fr-FR') + ' m</small>' : '') + '</span>';
    [['Soleil', 0], ['Lune', 1]].forEach(function (x) { var a = E.astres && E.astres[x[1]], p = a && a.haut > 0 && E.k.ecran(a.cap / RAD, a.haut / RAD); if (p) h += '<span class="et pl" style="left:' + p[0].toFixed(0) + 'px;top:' + p[1].toFixed(0) + 'px">' + x[0] + '</span>'; });
    return (tr ? '<svg class="ci-route">' + tr + '</svg>' : '') + h;
  }
  function telephone(oui) {
    if (!E) return; var b = $('#tel-btn'), moi = E;
    function pose(v) { moi.tel = v; b.setAttribute('aria-pressed', v); b.classList.toggle('on', v); }
    if (!oui) { if (E.tel) pose(false); if (E.sansTel) { E.sansTel(); E.sansTel = null; } if (E.mode === 'ciel' && SM3D.actif()) SM3D.rendre(); return; }
    SMTelephone.suivre(function (r) { if (E === moi && E.tel) orienter(r); }, function () { if (E !== moi) return; telephone(false); b.hidden = true; SM.toast('Ce téléphone ne donne pas son orientation : glissez le doigt pour regarder autour de vous.', { kind: 'info' }); }).then(function (f) {
      if (E !== moi || E.sansTel) { f(); return; } E.sansTel = f; pose(true);
    }).catch(function () { SM.toast('Accès aux capteurs refusé : glissez le doigt pour regarder autour de vous.', { kind: 'info' }); });
  }

  // ---------- Choisir le moment ----------
  function instant(m) { var d = new Date(E.jour); d.setHours(0, m, 0, 0); return +d; }
  function minutes(t) { var d = new Date(t); return d.getHours() * 60 + d.getMinutes(); }
  function jours() {
    var h = '', m = minuit(Date.now()); for (var i = 0; i <= 6; i++) { var t = jourPlus(m, i); h += '<button type="button"' + (i > 5 ? ' class="tend" title="Simple tendance"' : '') + ' data-c="jour" data-j="' + t + '">' + nomJour(t) + '</button>'; }
    E.q('.ci-jours').innerHTML = h + '<label>Autre date<input type="date" aria-label="Autre date"></label>';
    E.q('.ci-jours').onwheel = function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.scrollWidth > this.clientWidth) { e.preventDefault(); this.scrollLeft += e.deltaY; } };   // la molette fait défiler les jours
    E.q('.ci-jours input').addEventListener('change', function () { var p = this.value.split('-'); if (p.length === 3 && +p[0] > 1900) { stop(); choisirJour(+new Date(+p[0], p[1] - 1, +p[2])); } });
  }
  function choisirJour(j, garde, voisin) {   // voisin : on se déplace ; la météo d'avant reste affichée jusqu'à l'arrivée de la nouvelle
    var m = minutes(E.t), moi = E, tour = ++E.tour, bt = null; E.jour = j; if (!garde) E.t = instant(m);
    E.q('.ci-jours').querySelectorAll('[data-j]').forEach(function (x) { var on = +x.dataset.j === j; x.classList.toggle('on', on); if (on) bt = x; });
    var l = E.q('.ci-jours label'); l.classList.toggle('on', !bt); l.firstChild.nodeValue = bt ? 'Autre date' : nomJour(j); var ra = E.q('.ci-jours'), vu = bt || l; ra.scrollLeft = vu.offsetLeft - ra.offsetLeft - (ra.clientWidth - vu.offsetWidth) / 2;
    if (!voisin) E.met = null; E.pq = 'attente'; montrer();
    SMMeteo.demander(E.ll.lat, E.ll.lng, j + J / 2).then(function (r) { if (E !== moi || tour !== E.tour) return; E.met = r; if (r && r.gardee && !E.ditGarde) { E.ditGarde = true; var ah = Math.round((Date.now() - r.gardee) / 3600000); SM.toast('Pas de réseau : prévision reçue ' + (ah < 1 ? 'il y a moins d’une heure' : ah < 48 ? 'il y a ' + ah + ' h' : 'il y a ' + Math.round(ah / 24) + ' jours') + '.', { kind: 'info' }); } if (r) r.pret = function () { if (E === moi && tour === E.tour) montrer(); }; E.pq = r ? '' : 'loin'; montrer(); piste(); }, function () { if (E !== moi || tour !== E.tour) return; E.met = null; E.pq = 'panne'; montrer(); piste(); });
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
    else if (a === 'aller') { var f = E.voisines && E.voisines.filter(function (v) { return v.id === x.dataset.id; })[0]; if (f) { E.voisines = null; photo(f); } }
    else if (a === 'details') SM.showSub('meteo');
    else if (a === 'astre') {
      var o = E.astres.filter(function (s) { return s.nom === x.dataset.n; })[0]; if (!o) return; var nom = o.nom === 'Lune' ? 'La lune' : o.nom === 'Soleil' ? 'Le soleil' : o.nom, pa = o.nom === 'Lune' ? E.pm : o.nom === 'Soleil' ? E.ps : null;
      if (o.haut < -0.01) { SM.toast(nom + ' est sous l’horizon à cette heure.' + (pa && pa.lever != null ? ' Lever à ' + court(pa.lever) + '.' : ''), { kind: 'info' }); return; }
      if (mob()) SM.mobCarte();
      viser(o.cap / RAD, Math.max(2, Math.min(85, o.haut / RAD)), o.nom === 'Lune' ? 9 : 50);
    }
  }

  // ---------- Montrer ----------
  function court(t) { return t == null ? null : heure(t).replace(' h ', ' h '); }
  // Les nuages du satellite remplacent ceux de la prévision quand la photo date de moins de 40 minutes
  function vuDuCiel(o) { var s = E.sat; if (!o || !s || Math.abs(s.t - E.t) > 40 * 60000) return o; o = Object.assign({}, o, { moyen: s.moyen, haut: s.haut }); if (s.jour) { o.bas = s.bas; if (s.bas < 30 && o.visEstimee && o.pluie < 0.1) o.vis = Math.max(o.vis, 12000); } return o; }   // vu dégagé d'en haut : pas de brouillard
  function satellite(o) {
    clearTimeout(E.ts); if (E.lit || !window.SMSatellite) return; var moi = E, t = SMSatellite.heure(E.t); if (t === E.tsat) return;
    if (t == null || !o) { E.tsat = null; if (E.sat) { E.sat = null; E.k.satellite(null); } return; }
    E.ts = setTimeout(function () { if (E !== moi) return; E.tsat = t; SMSatellite.demander(E.ll.lat, E.ll.lng, E.t, o).then(function (s) { if (E !== moi || E.tsat !== t) return; E.sat = s; E.k.satellite(s); montrer(); }, function () { if (E === moi && E.tsat === t) { E.sat = null; E.k.satellite(null); montrer(); } }); }, 350);
  }
  // Neige au sol : dernière image des satellites, puis ce qui est tombé (ou doit tomber) depuis
  function neige() {
    if (E.lit || !window.SMNeige) return; var moi = E, j = minuit(Math.min(E.t, Date.now()));
    if (E.tne !== j) { E.tne = j; SMNeige.demander(E.ll.lat, E.ll.lng, Math.min(j + 43200000, Date.now())).then(function (n) { if (E !== moi || E.tne !== j) return; E.nei = n; montrer(); }, function () { if (E === moi && E.tne === j) E.nei = null; }); }
    var l = E.nei ? E.nei.ligne : null; if (E.met) l = SMNeige.fraiche(l == null ? Infinity : l, E.met.heures, E.nei ? E.nei.t : E.t - 86400000, E.t, E.sol || 0); if (l === Infinity) l = null; if (l != null) l = Math.round(l / 20) * 20;
    if (E.ligne !== l) { E.ligne = l; if (E.gl) SM3D.neige(l); }
  }
  function astres(s, lu) {
    var ll = E.ll, lim, cle = minuit(E.t); lim = E.k.limite();
    E.astres = [{ nom: 'Soleil', cap: s.cap, haut: s.haut }, { nom: 'Lune', cap: lu.cap, haut: lu.haut }].concat(E.pl.map(function (p) { return { nom: p.nom, cap: p.cap, haut: p.haut, visible: p.haut > 0.03 && p.mag < Math.min(4.5, lim - 0.3) }; }));
    if (E.lit) return; if (E.cleP !== cle) { E.cleP = cle; E.ps = SMAstres.passages(function (t) { return SMLumiere.soleil(t, ll.lat, ll.lng).haut; }, cle, -0.833 * RAD); E.pm = SMAstres.passages(function (t) { return SMAstres.lune(t, ll.lat, ll.lng).haut; }, cle, -0.833 * RAD); }
    function lc(p) { return [p.lever != null ? 'lever ' + court(p.lever) : '', p.coucher != null ? 'coucher ' + court(p.coucher) : ''].filter(Boolean).join('<br>'); }
    var vis = E.astres.filter(function (a) { return a.visible; }), h = [['Soleil', 'sun', lc(E.ps)], ['Lune', 'moon', SMAstres.phase(lu.age) + ' (' + Math.round(lu.eclat * 100) + '\u00a0%)<br>' + lc(E.pm)]].map(function (x) { return '<button type="button" data-c="astre" data-n="' + x[0] + '" title="Tourner la vue vers ' + (x[0] === 'Lune' ? 'la lune' : 'le soleil') + '">' + ic(x[1]) + '<span><b>' + x[0] + '</b><small>' + x[2] + '</small></span></button>'; }).join('') +
      '<p class="ci-pl">' + (vis.length ? 'Planètes visibles : ' + vis.map(function (a) { return '<button type="button" data-c="astre" data-n="' + a.nom + '">' + a.nom + '</button>'; }).join('') : s.haut > -0.05 ? 'Les planètes apparaissent à la tombée de la nuit.' : 'Aucune planète visible à cette heure.') + '</p>';
    var d = E.q('.ci-astres'); if (d._h !== h) { d._h = h; d.innerHTML = h; }
  }
  function prochaine() {   // la prochaine pluie prévue dans les deux jours, d'où que soit le curseur
    var h = E.met.heures.find(function (x) { return x.t > E.t && x.t < E.t + 2 * J && x.pluie >= 0.1; });
    return h ? (h.temp < 1 ? 'neige ' : 'prévue ') + (minuit(h.t) === minuit(E.t) ? 'à ' : nomJour(minuit(h.t)).toLowerCase() + ' à ') + new Date(h.t).getHours() + ' h' : '';
  }
  function montrer(defile) {
    if (!E || E.mode === 'rue') return;
    var ll = E.ll, s = SMLumiere.soleil(E.t, ll.lat, ll.lng), lu = SMAstres.lune(E.t, ll.lat, ll.lng), prevu = E.met && !E.discret ? SMMeteo.a(E.met.heures, E.t) : null, o = vuDuCiel(prevu), q = E.q, nuit = s.haut < -0.1, du = o !== prevu;
    if (o && E.air) { if (!du) o = Object.assign({}, o); o.trouble = E.air(E.t); }
    E.voute = SMMeteo.voute(E.t, ll.lat, ll.lng); E.pl = SMAstres.planetes(E.t, E.voute); E.k.temps(E.mode === 'ciel' && o && o.vis > 5000 ? Object.assign({}, o, { vis: Math.max(o.vis, 30000) }) : o, s, lu, E.t, E.voute, E.pl);   // derrière la carte, la brume est celle de la carte
    E.etoiles = E.k.limite() > 3 && (!o || SMMeteo.couvert(o) < 75 && o.vis > 3000); if (defile) E.k.demander(true); else if (!E.discret) satellite(prevu); if (!E.discret) { neige(); dessus(); } astres(s, lu); caps(); ambiance(o, s, lu);
    if (E.discret) return; var c = q('.ci-piste input'); c.value = minutes(E.t); c.setAttribute('aria-valuetext', heure(E.t));
    q('.ci-etat b').textContent = heure(E.t); q('.ci-etat span').textContent = o ? SMMeteo.mots(o, nuit) + ', ' + Math.round(o.temp) + ' °C' : E.pq === 'attente' ? 'Recherche de la météo…' : E.pq === 'panne' ? 'La météo ne répond pas' : 'Pas de météo à cette heure';
    var l = o ? [['Vent', '<i style="transform:rotate(' + Math.round(o.dir + 180) + 'deg)">' + ic('north') + '</i>' + Math.round(o.vent) + ' km/h', o.raf != null && o.raf > o.vent + 5 ? 'rafales ' + Math.round(o.raf) : 'de ' + SMMeteo.vers(o.dir)], ['Pluie', o.pluie < 0.1 ? 'aucune' : o.pluie.toFixed(1).replace('.', ',') + ' mm/h', o.pluie < 0.1 ? prochaine() : o.temp < 1 ? 'en neige' : ''],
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
      var a = h < -10 ? [22, 28, 72] : h < 0 ? [96, 78, 140] : h < 7 ? [246, 172, 104] : [96, 170, 240], k = h < -10 ? [40, 44, 74] : h < 0 ? [96, 94, 122] : [176, 186, 200]; if (o && o.pluie >= 0.1) k = h < 0 ? [38, 60, 104] : [62, 104, 186];
      g.fillStyle = 'rgb(' + a.map(function (v, j) { return Math.round(v + (k[j] - v) * (o && o.pluie >= 0.1 ? 1 : n)); }) + ')'; g.fillRect(i, 0, 1, 1);
    }
  }
  // ---------- Branchements (une seule fois) ----------
  var pan = $('#ci-panneau'); if (!pan) return;
  pan.addEventListener('click', function (e) { if (!E || E.b.contains(e.target)) return; clic(e); });
  pan.querySelector('.ci-lire').innerHTML = ic('play');
  pan.querySelector('.ci-piste input').addEventListener('input', function () { if (!E) return; stop(); E.t = instant(+this.value); montrer(); });
  [['#meteo-btn', 'ciel'], ['#rue-btn', 'rue'], ['#cam-btn', 'camera']].forEach(function (x) { $(x[0]).addEventListener('click', function () { basculer(x[1]); }); });
  // « Regarder en bougeant le téléphone » : dans le ciel, dans les photos et pendant un survol, c'est le même bouton
  $('#tel-btn').addEventListener('click', function () { if (document.body.classList.contains('survol')) { SM.volTelephone(); return; } if (!E) ouvrir(null, 'ciel', null, true); if (E) telephone(!E.tel); });
  document.body.classList.toggle('a-capteurs', SMTelephone.possible()); $('#cam-btn').hidden = !(SMTelephone.possible() && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.SMReperes);
  SM.map.getContainer().addEventListener('pointerdown', telephoneLache, true);
  // En relief, dès que l'horizon entre dans l'image, le vrai ciel est là, avant même qu'on lève la tête : rien ne change à ce moment-là.
  var HORIZON = 64;
  var enSortie = false;
  function guetter() { if (!E && !enSortie && SM3D.actif() && SM3D.gl.getPitch() > HORIZON && !document.body.classList.contains('survol')) ouvrir(null, 'ciel', null, true); }
  SM.map.on('smrelief', function (e) {
    if (!e.on) { if (!E || E.mode !== 'ciel') jeter(); return; } var g = SM3D.gl; g.on('move', guetter);
    setTimeout(function () { if (SM3D.gl === g && SM3D.actif() && !E) { preparer(); if (reserve.k) reserve.k.pause(true); } }, 1200);   // prêt d'avance, une fois la carte posée
  });
  SM.map.on('smrelief', function (e) { try { if (!e.on || localStorage.getItem('scoutmap.ciel-geste')) return; localStorage.setItem('scoutmap.ciel-geste', '1'); } catch (x) { return; } SM.toast(matchMedia('(pointer:coarse)').matches ? 'Un doigt : se déplacer. Deux doigts : tourner et incliner, jusqu’au ciel. Écartez-les pour avancer.' : 'Glisser : se déplacer. Clic droit maintenu : tourner et incliner, jusqu’au ciel. Molette : avancer.', { kind: 'info' }); });
  // Photos et caméra : la boussole, + et − agissent sur la vue ; les autres boutons de la carte y ramènent d'abord
  $('.zoomctl').addEventListener('click', function (e) {
    var b = E && e.target.closest('button'); if (!b || /^(meteo|rue|tel|cam)-btn$/.test(b.id)) return;
    if (E.mode === 'ciel') { if (b.id === 'relief-btn' && avant) { avant.relief = true; fermer(); } return; }   // la carte garde tous ses boutons ; quitter le relief quitte la météo
    if (b.id === 'north-btn') { e.stopPropagation(); viser(0, E.k.lire().haut); return; }
    if (b.id !== 'zoom-in' && b.id !== 'zoom-out') { fermer(); return; }
    e.stopPropagation(); var v = E.k.lire(); viser(v.cap, v.haut, v.champ * (b.id === 'zoom-in' ? 0.6 : 1.66));
  }, true);
  document.addEventListener('keydown', function (e) { if (E && E.mode !== 'ciel' && e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.stopImmediatePropagation(); retour(); } }, true);
  SM.map.on('moveend', function () { if (!E) return; var c = SM.map.getCenter().wrap(), d = E.mc ? c.distanceTo(E.mc) : 0;
    if (E.mode === 'ciel') { if (E.discret) return; dessus(); if (E.gl && c.distanceTo(E.ll) > 8000) { lieuChange(c); camera(); } else if (c.distanceTo(E.ln) > 400) { clearTimeout(E.tnm); var moi = E; E.tnm = setTimeout(function () { if (E === moi) nommer(SM.map.getCenter().wrap()); }, 700); } return; }
    E.mc = c; if (E.mode === 'rue' && d > 500 && !(window.SM3D && SM3D.actif() && SM3D.gl.isMoving())) ouvrir(c, 'rue', E.t); });   // recherche d'un lieu : la vue s'y transporte
  window.SMCiel = { ouvrir: ouvrir, fermer: fermer, retour: retour, basculer: basculer, ouvert: function () { return !!E && !E.discret; }, etat: function () { return E; } };
})();
