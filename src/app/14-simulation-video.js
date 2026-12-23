  /* ==== src/app/14-simulation-video.js : simulation du parcours et export vidéo ==== */
  // ---------- Simulation du parcours : un curseur parcourt le tracé en suivant le relief ----------
  var SIM = { open: false, prof: null, t: [], tot: 1, pos: 0, playing: false, dur: 6, follow: true, raf: 0, last: 0, marker: null, trail: null, rec: false, label: 'Parcours' };
  function simPrepare(p) {
    var z = p.pts.map(function (q) { return q.z; }), s = z.map(function (v, i) { return (z[Math.max(0, i - 1)] + v + z[Math.min(z.length - 1, i + 1)]) / 3; });
    var t = [0], kk = Math.max(1, S.speed || 5) / 5.04;
    for (var i = 1; i < p.pts.length; i++) { var ds = Math.max(0.1, p.pts[i].d - p.pts[i - 1].d), sl = Math.max(-0.45, Math.min(0.45, (s[i] - s[i - 1]) / ds)); t.push(t[i - 1] + ds / 1000 / (6 * Math.exp(-3.5 * Math.abs(sl + 0.05)) * kk) * 3600); }
    SIM.prof = p; SIM.t = t; SIM.tot = t[t.length - 1] || 1;
    // Le profil n'a qu'un point de loin en loin : pour se placer, on suit le vrai tracé, virage par virage.
    var src = sources().filter(function (s) { return s.id === p.src; })[0];
    SIM.line = src ? src.line.map(function (q) { return [q[0], q[1]]; }) : p.pts.map(function (q) { return [q.lat, q.lon]; });
    SIM.cum = G.cumDist(SIM.line); SIM.color = (src && src.color) || '#1f4fd8'; volTemps();
  }
  function surTrace(d) {   // d mètres après le départ : lieu, tronçon, avancement dans le tronçon
    var c = SIM.cum, p = SIM.line, a = 0, b = c.length - 1; d = Math.max(0, Math.min(c[b], d));
    while (b - a > 1) { var m = (a + b) >> 1; if (c[m] <= d) a = m; else b = m; }
    var f = c[b] > c[a] ? (d - c[a]) / (c[b] - c[a]) : 0;
    return { i: a, f: f, lat: p[a][0] + (p[b][0] - p[a][0]) * f, lon: p[a][1] + (p[b][1] - p[a][1]) * f };
  }
  function dejaFait(r) { return SIM.line.slice(0, r.k.i + 1).concat([[r.lat, r.lon]]); }
  function simAt(tt) {
    var p = SIM.prof.pts, t = SIM.t, i = 0; tt = Math.max(0, Math.min(SIM.tot, tt));
    while (i < p.length - 2 && t[i + 1] < tt) i++;
    var a = p[i], b = p[i + 1] || a, f = t[i + 1] > t[i] ? (tt - t[i]) / (t[i + 1] - t[i]) : 0;
    var d = a.d + (b.d - a.d) * f, k = surTrace(d);
    return { i: i, k: k, d: d, lat: k.lat, lon: k.lon, z: a.z + (b.z - a.z) * f,
      slope: b.d > a.d ? (b.z - a.z) / (b.d - a.d) * 100 : 0 };
  }
  // follow : recentre la carte sur le curseur (lecture, ou déplacement de la barre de position)
  function simRender(follow) {
    var r = simAt(SIM.pos), ll0 = L.latLng(r.lat, r.lon);
    if (!SIM.marker) SIM.marker = L.marker(ll0, { interactive: false, zIndexOffset: 3000, icon: L.divIcon({ className: 'sim-wrap', html: '<div class="sim-dot"></div>', iconSize: [24, 24], iconAnchor: [12, 12] }) }).addTo(gCursor);
    SIM.marker.setLatLng(ll0);
    if (SIM.trace) { var tt = performance.now(); if (!SIM.playing || SIM.pos >= SIM.tot || tt - (SIM.tTrace || 0) > 50) { SIM.tTrace = tt; SM3D.tracer(r.k.i, r.k.f); } }   // survol : le parcours se dessine au passage
    else if (!SIM.trail) SIM.trail = L.polyline(dejaFait(r), { color: '#c6a24e', weight: 6, opacity: 0.95, interactive: false, lineCap: 'round' }).addTo(gCursor); else SIM.trail.setLatLngs(dejaFait(r));
    var svg = $('#profile'), g = svg._geom;
    if (g && S.dockOpen) {
      var c = svg.querySelector('.cur');
      if (c) { c.setAttribute('visibility', 'visible'); c.querySelector('line').setAttribute('x1', g.X(r.d)); c.querySelector('line').setAttribute('x2', g.X(r.d)); c.querySelector('circle').setAttribute('cx', g.X(r.d)); c.querySelector('circle').setAttribute('cy', g.Y(r.z)); }
    }
    $('#sim-slider').value = Math.round(SIM.pos / SIM.tot * 1000);
    $('#ss-d').textContent = G.fmtDist(r.d); $('#ss-z').textContent = Math.round(r.z) + ' m';
    $('#ss-s').textContent = (r.slope >= 0 ? '+' : '') + r.slope.toFixed(0) + ' %'; $('#ss-t').textContent = G.fmtDur(SIM.pos);
    if (follow && SIM.follow && !SIM.rec && !SIM.vol) map.panTo(ll0, { animate: false });
  }
  function simFrame(ts) {
    if (!SIM.playing) return;
    var dt = Math.min(SIM.vol ? 1 : 0.1, (ts - SIM.last) / 1000); SIM.last = ts;
    if (SIM.vol && !(window.SM3D && SM3D.actif())) SIM.vol = false;
    SIM.pos = SIM.vol ? volAvance(dt) : Math.min(SIM.tot, SIM.pos + dt * SIM.tot / SIM.dur); if (SIM.vol) volCamera(dt); simRender(true);
    if (SIM.pos >= SIM.tot) { SIM.playing = false; simBtn(); if (SIM.vol) toast('Survol terminé.', { kind: 'info', action: { label: 'Revoir', fn: survol } }); return; }
    SIM.raf = requestAnimationFrame(simFrame);
  }
  function simBtn() { $('#sim-play').innerHTML = ic(SIM.playing ? 'pause' : 'play'); $('#sim-play').title = SIM.playing ? 'Pause' : 'Lecture'; }
  function simPlay() {
    if (SIM.playing) { SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn(); return; }
    if (SIM.pos >= SIM.tot) SIM.pos = 0;
    SIM.vol = !!(window.SM3D && SM3D.actif());   // en relief, la caméra survole le parcours
    if (SIM.vol) traceDebut();
    SIM.playing = true; SIM.last = performance.now(); simBtn(); SIM.raf = requestAnimationFrame(simFrame);
  }
  function simOpen() {
    if (!currentProfile) { toast('Tracez d’abord un itinéraire (ou des azimuts) pour lancer la simulation.'); return; }
    setRail('sim');
    SIM.open = true; simPrepare(currentProfile); SIM.pos = 0; SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn();
    var o = $('#profile-src').selectedOptions[0]; SIM.label = o ? o.textContent : 'Parcours'; $('#sim-src').textContent = SIM.label;
    var b = L.latLngBounds(currentProfile.pts.map(function (q) { return [q.lat, q.lon]; })); if (!map.getBounds().contains(b)) fit(b, { padding: [90, 90], maxZoom: 16 });
    simRender(false);
  }
  // ---------- Survol en 3D : la simulation, vue du ciel, caméra tournée vers la suite du parcours ----------
  function volAvance(dt) {   // avance à vitesse constante, en km/h, quelle que soit la pente
    var p = SIM.prof.pts, t = SIM.t, d = simAt(SIM.pos).d + VOL.vit / 3.6 * dt, i = 0;
    if (d >= p[p.length - 1].d) return SIM.tot;
    while (i < p.length - 2 && p[i + 1].d < d) i++;
    return t[i] + (t[i + 1] - t[i]) * Math.max(0, d - p[i].d) / Math.max(0.01, p[i + 1].d - p[i].d);
  }
  // Pendant le survol, le tracé complet et ses étiquettes sont cachés : une seule ligne, qui avance avec le curseur.
  function traceDebut() {
    if (SIM.trace) return;
    SIM.trace = true; if (SIM.trail) { gCursor.removeLayer(SIM.trail); SIM.trail = null; }
    document.body.classList.add('survol'); SM3D.trace(SIM.line, SIM.color, [gRoute, gAz, gTracks, gMeas, gStored]);
    bTel.hidden = !SMTelephone.possible();
  }
  function traceFin() {
    if (!SIM.trace) return;
    volTelephone(false); SIM.trace = false; document.body.classList.remove('survol'); SM3D.trace(null);
  }
  // Hauteur de la caméra (mètres au-dessus du parcours) : réglette, molette, deux doigts, + et −, flèches haut et bas.
  // Vitesse (km/h) : réglette, flèches gauche et droite. Tant qu'on n'y a pas touché, elle suit la hauteur (marche au ras du sol).
  var VOL = { min: 2, max: 2000, vmin: 3, vmax: 1000, haut: 400, vit: 480, libre: true };
  function borne(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function rond(x) { var u = x < 20 ? 1 : x < 100 ? 5 : x < 300 ? 10 : 50; return Math.round(x / u) * u; }
  function glissiere(x, a, b) { return Math.round(Math.log(x / a) / Math.log(b / a) * 100); }
  function volGarde() {
    clearTimeout(VOL.t); VOL.t = setTimeout(function () { try { localStorage.setItem('scoutmap.survol', JSON.stringify({ haut: VOL.haut, vit: VOL.libre ? 0 : VOL.vit })); } catch (e) { /* ignoré */ } }, 500);
  }
  function volVitesse(v, choisie) {
    VOL.vit = borne(v, VOL.vmin, VOL.vmax); if (choisie) VOL.libre = false;
    $('#sim-vit').value = glissiere(VOL.vit, VOL.vmin, VOL.vmax);
    $('#sim-vit-v').textContent = rond(VOL.vit) + ' km/h'; volTemps(); volGarde();
  }
  function duree(t) { return t < 90 ? Math.round(t) + ' s' : G.fmtDur(t); }
  function volTemps() { $('#sim-vit-t').textContent = SIM.cum && SIM.open ? ' (' + duree(SIM.cum[SIM.cum.length - 1] / (VOL.vit / 3.6)) + ' de vol)' : ''; }
  function volHauteur(h) {
    VOL.haut = borne(h, VOL.min, VOL.max);
    $('#sim-haut').value = glissiere(VOL.haut, VOL.min, VOL.max);
    $('#sim-haut-v').textContent = rond(VOL.haut) + ' m';
    if (VOL.libre) volVitesse(Math.max(5, VOL.haut * 1.2)); else volGarde();
    if (SIM.open && SIM.trace && !SIM.playing && !VOL.boucle) volGlisse(900);   // en pause : on voit tout de suite le résultat
  }
  // Amène la caméra en douceur à sa place, pendant ms millisecondes.
  function volGlisse(ms, fin) {
    var t0 = performance.now(), avant = t0; VOL.boucle = true;
    (function pas(t) {
      if (!SIM.open || !SM3D.actif() || SIM.playing || VOL.stop) { VOL.boucle = VOL.stop = false; if (fin) fin(); return; }
      volCamera(Math.max(0, Math.min(0.05, (t - avant) / 1000))); avant = t;
      if (t - t0 < ms) requestAnimationFrame(pas); else { VOL.boucle = false; if (fin) fin(); }
    })(t0);
  }
  function volCamera(dt) {
    // de près on colle au chemin, de haut on lisse les lacets ; plus on va vite, plus on regarde loin
    var v = VOL.vit / 3.6, d = simAt(SIM.pos).d, tot = SIM.cum[SIM.cum.length - 1], large = Math.max(3, VOL.haut / 4, v * 0.4), loin = Math.max(12, VOL.haut, v * 2), lat = 0, lon = 0, k;
    for (k = -3; k <= 3; k++) { var q = surTrace(d + k * large / 3); lat += q.lat / 7; lon += q.lon / 7; }
    var a = surTrace(Math.min(d, tot - loin) - large), b = surTrace(d + loin), dx = (b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), dy = b.lat - a.lat;
    SM3D.vol([lat, lon], Math.abs(dx) + Math.abs(dy) < 1e-7 ? null : Math.atan2(dx, dy) * 180 / Math.PI, VOL.haut, dt, SIM.rec ? null : VOL.regard);
  }
  // Tourner le téléphone pour regarder autour de soi pendant le survol ; la position du téléphone au départ correspond à « droit devant ».
  var bTel = document.createElement('button'); bTel.type = 'button'; bTel.id = 'vol-tel'; bTel.className = 'ci-b'; bTel.innerHTML = ic('compass') + '<span>Bouger le téléphone</span>'; bTel.setAttribute('aria-pressed', false); $('#mapwrap').appendChild(bTel);
  function volTelephone(oui) {
    function pose(v) { bTel.classList.toggle('on', v); bTel.setAttribute('aria-pressed', v); }
    if (!oui) { VOL.regard = null; if (VOL.sansTel) VOL.sansTel(); VOL.sansTel = null; pose(false); return; }
    var zero = null, prevu = false;
    SMTelephone.suivre(function (r) {
      if (!SIM.trace) return; if (!zero) { zero = r; VOL.regard = { cap: 0, haut: 0 }; }
      var g = VOL.regard; if (!g) return; g.cap += (((r.cap - zero.cap - g.cap) % 360 + 540) % 360 - 180) * 0.3; g.haut += (r.haut - zero.haut - g.haut) * 0.3;
      if (SIM.playing || VOL.boucle || SIM.rec || prevu) return; prevu = true;   // en pause aussi, on peut regarder autour de soi
      requestAnimationFrame(function () { prevu = false; if (SIM.trace && !SIM.playing && !VOL.boucle && VOL.regard) volCamera(0); });
    }, function () { volTelephone(false); bTel.hidden = true; toast('Ce téléphone ne donne pas son orientation.', { kind: 'info' }); }).then(function (f) { if (!SIM.trace || VOL.sansTel) { f(); return; } VOL.sansTel = f; pose(true); }).catch(function () { toast('Accès aux capteurs refusé.', { kind: 'info' }); });
  }
  bTel.addEventListener('click', function () { volTelephone(!VOL.sansTel); });
  function survol() {
    if (!currentProfile) { toast('Tracez d’abord un itinéraire (ou des azimuts) pour le survoler.'); return; }
    if (!window.SM3D) return;
    var partir = function () {
      showHome(false); if (!SIM.open) simOpen(); if (!SIM.open || SIM.playing) return;
      if (window.innerWidth <= 760 && S.panelOpen) togglePanel();   // sur téléphone, toute la place pour la vue
      var prof = SIM.prof, gl = SM3D.gl, fait = false;
      SIM.pos = 0; traceDebut(); simRender(false);
      var go = function () {
        if (fait) return; fait = true;
        if (!SIM.open || SIM.playing || SIM.prof !== prof || !SM3D.actif()) return;
        simPlay(); toast(matchMedia('(pointer:coarse)').matches ? 'Écartez ou pincez deux doigts pour descendre ou monter. Touchez pour mettre en pause.' : 'Molette : descendre ou monter. Clic sur la carte : pause.', { kind: 'info' });
      };
      // on descend vers le départ, puis on attend que le paysage soit là
      volGlisse(2600, function () { if (gl !== SM3D.gl || !SM3D.actif()) return; gl.once('idle', go); gl.triggerRepaint(); setTimeout(go, 5000); });
    };
    if (SM3D.actif()) { partir(); return; }
    var essais = 0; SM3D.open(true);
    (function attendre() { if (SM3D.actif()) setTimeout(partir, 100); else if (essais++ < 150) setTimeout(attendre, 200); })();
  }
  // Un doigt (ou un clic) met en pause ; deux doigts qui s'écartent ou se rapprochent changent la hauteur sans arrêter le survol.
  var doigtsVol = {}, pinceVol = 0, pauseVol = false;
  function glisseVol() { return Math.min.apply(null, Object.keys(doigtsVol).map(function (i) { return Math.hypot(doigtsVol[i][0] - pauseVol[0], doigtsVol[i][1] - pauseVol[1]); })); }
  function ecart() { var k = Object.keys(doigtsVol); return k.length < 2 ? 0 : Math.hypot(doigtsVol[k[0]][0] - doigtsVol[k[1]][0], doigtsVol[k[0]][1] - doigtsVol[k[1]][1]); }
  map.getContainer().addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('button,a,input,.toast')) return;
    if (VOL.boucle) VOL.stop = true;
    if (SIM.playing && SIM.vol) { doigtsVol = {}; doigtsVol[e.pointerId] = [e.clientX, e.clientY]; pinceVol = 0; pauseVol = [e.clientX, e.clientY]; simPlay(); return; }
    if (!pauseVol || e.pointerType !== 'touch') return;
    doigtsVol[e.pointerId] = [e.clientX, e.clientY];
    if (Object.keys(doigtsVol).length === 2 && glisseVol() < 14) {   // le premier doigt n'a pas glissé : c'est un geste à deux doigts
      pinceVol = ecart(); simPlay(); }
  }, true);
  window.addEventListener('pointermove', function (e) {
    if (!pauseVol || !doigtsVol[e.pointerId]) return;
    if (VOL.sansTel && !SIM.playing && Object.keys(doigtsVol).length === 1 && Math.hypot(e.clientX - pauseVol[0], e.clientY - pauseVol[1]) > 20) volTelephone(false);   // on déplace la carte au doigt
    doigtsVol[e.pointerId] = [e.clientX, e.clientY];
    var d = pinceVol && ecart(); if (d) { volHauteur(VOL.haut * pinceVol / d); pinceVol = d; }
  }, true);
  function leverVol(e) {
    if (!pauseVol || !doigtsVol[e.pointerId]) return;
    delete doigtsVol[e.pointerId]; if (Object.keys(doigtsVol).length) return;
    pauseVol = false; if (pinceVol || !SIM.open || SIM.playing) return;
    toast('Survol en pause : regardez autour de vous.', { kind: 'info', action: { label: 'Reprendre', fn: function () { if (SIM.open && !SIM.playing) simPlay(); } } });
  }
  window.addEventListener('pointerup', leverVol, true); window.addEventListener('pointercancel', leverVol, true);
  function enVol() { return SIM.playing && SIM.vol; }
  map.getContainer().addEventListener('wheel', function (e) {
    if (VOL.boucle) VOL.stop = true;
    if (!enVol()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var dy = e.deltaY * (e.deltaMode === 1 ? 40 : 1); if (Math.abs(e.deltaX) > Math.abs(dy)) return;
    volHauteur(VOL.haut * Math.exp(Math.max(-120, Math.min(120, dy)) * (e.ctrlKey ? 0.01 : 0.0018)));
  }, { capture: true, passive: false });
  document.addEventListener('keydown', function (e) {
    if (SIM.rec && !e.target.closest('.recbar')) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // on ne bouge pas la caméra pendant qu'on filme
    var k = { ArrowUp: 1.12, '-': 1.12, ArrowDown: 1 / 1.12, '+': 1 / 1.12, '=': 1 / 1.12 }[e.key], kv = { ArrowRight: 1.12, ArrowLeft: 1 / 1.12 }[e.key];
    if (!(k || kv) || !enVol() || e.ctrlKey || e.metaKey || e.altKey || (document.activeElement && document.activeElement.closest('input,select,textarea,[contenteditable]'))) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (k) volHauteur(VOL.haut * k); else volVitesse(VOL.vit * kv, true);
  }, true);
  [['#zoom-in', 1 / 1.4], ['#zoom-out', 1.4]].forEach(function (x) {
    $(x[0]).addEventListener('click', function (e) { if (enVol()) { e.stopImmediatePropagation(); volHauteur(VOL.haut * x[1]); } }, true);
  });
  $('#sim-haut').addEventListener('input', function () { volHauteur(VOL.min * Math.pow(VOL.max / VOL.min, this.value / 100)); });
  $('#sim-vit').addEventListener('input', function () { volVitesse(VOL.vmin * Math.pow(VOL.vmax / VOL.vmin, this.value / 100), true); });
  function simRelief() { var on = !!(window.SM3D && SM3D.actif()); $('#sim-haut-f').hidden = $('#sim-vit-f').hidden = !on; $('#sim-dur').closest('label').hidden = on; $('#sim-follow').closest('label').hidden = on; }
  map.on('smrelief', function (e) {
    simRelief(); if (e.on) return;
    SIM.vol = false; traceFin(); if (SIM.open && !SIM.rec) simRender(false);
  });
  try {
    var vg = JSON.parse(localStorage.getItem('scoutmap.survol') || 'null'); if (vg && vg.haut > 0) VOL.haut = +vg.haut;
    if (vg && vg.vit > 0) volVitesse(+vg.vit, true);
  } catch (e) { /* ignoré */ }
  volHauteur(VOL.haut); simRelief();
  function simClose(keepRail) {
    SIM.open = false; SIM.playing = false; cancelAnimationFrame(SIM.raf); traceFin();
    if (SIM.marker) { gCursor.removeLayer(SIM.marker); SIM.marker = null; } if (SIM.trail) { gCursor.removeLayer(SIM.trail); SIM.trail = null; }
    var c = $('#profile').querySelector('.cur'); if (c) c.setAttribute('visibility', 'hidden');
    if (!keepRail) setRail(S.mode || 'route');
  }
  // Le tracé affiché dans le profil a changé : on repart du début (ou on ferme s'il n'y a plus de tracé).
  function simSync() {
    if (!SIM.open || SIM.rec) return;
    if (!currentProfile) { simClose(); return; }
    if (currentProfile !== SIM.prof) { SIM.playing = false; cancelAnimationFrame(SIM.raf); traceFin(); simPrepare(currentProfile); SIM.pos = 0; simBtn(); simRender(false); }
  }
  $('#sim-play').addEventListener('click', simPlay);
  $('#sim-restart').addEventListener('click', function () { SIM.pos = 0; simRender(true); });
  $('#sim-close').addEventListener('click', function () { simClose(); });
  $('#sim-slider').addEventListener('input', function () { SIM.pos = this.value / 1000 * SIM.tot; simRender(true); });
  $('#sim-dur').addEventListener('input', function () { SIM.dur = +this.value; $('#sim-dur-v').textContent = SIM.dur + ' s'; });
  $('#sim-follow').addEventListener('change', function () { SIM.follow = this.checked; });

  // ---------- Export vidéo de la simulation ----------
  var REC = { cancel: false, url: null, name: '' };
  function waitTiles(ms) {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function chk() {
        var pending = map.getContainer().querySelectorAll('.leaflet-tile:not(.leaflet-tile-loaded)').length;
        if (!pending || Date.now() - t0 > ms) setTimeout(res, 250); else setTimeout(chk, 150);
      })();
    });
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  var FONT = '"Inter","Segoe UI",system-ui,sans-serif';
  // Compose une image de la carte (tuiles déjà chargées par Leaflet + tracés) dans un canvas.
  function drawSimFrame(ctx, W, H, pos, strip) {
    var mapEl = map.getContainer(), mr = mapEl.getBoundingClientRect();
    ctx.fillStyle = '#e6e3d9'; ctx.fillRect(0, 0, W, H);
    var lays = [].slice.call(map.getPane('tilePane').querySelectorAll('.leaflet-layer'));
    lays.sort(function (a, b) { return (parseInt(a.style.zIndex, 10) || 0) - (parseInt(b.style.zIndex, 10) || 0); });
    lays.forEach(function (lay) {
      var op = parseFloat(getComputedStyle(lay).opacity); ctx.globalAlpha = isNaN(op) ? 1 : op;
      [].forEach.call(lay.querySelectorAll('.leaflet-tile'), function (img) {   // image, ou dessin fait sur l'appareil (LiDAR)
        if (img.tagName === 'IMG' && (!img.complete || !img.naturalWidth)) return;
        var r = img.getBoundingClientRect();
        ctx.drawImage(img, Math.floor(r.left - mr.left), Math.floor(r.top - mr.top), Math.ceil(r.width) + 1, Math.ceil(r.height) + 1);
      });
    });
    ctx.globalAlpha = 1;
    function P(la, lo) { return map.latLngToContainerPoint([la, lo]); }
    function path(pts) { ctx.beginPath(); pts.forEach(function (c, i) { var q = P(c[0], c[1]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var items = layersList().filter(function (l) { return l.vis && !l.empty; });
    S.tracks.forEach(function (t) { if (t.show !== false) { path(t.coords); ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = t.color; ctx.lineWidth = 4; ctx.stroke(); } });
    items.forEach(function (l) {
      if (l.type === 'route' && l.res) { path(l.res.line); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = l.color; ctx.lineWidth = 5; ctx.stroke(); }
      else if (l.type === 'az' && l.data.pts.length > 1) { path(l.data.pts); ctx.setLineDash([10, 6]); ctx.strokeStyle = l.color; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]); }
      else if (l.type === 'meas' && l.data.pts.length > 1) { path(l.data.pts); ctx.setLineDash([2, 6]); ctx.strokeStyle = l.color; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]); }
    });
    // trace parcourue
    var r = simAt(pos), pts = SIM.prof.pts;
    path(dejaFait(r));
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = '#c6a24e'; ctx.lineWidth = 7; ctx.stroke();
    function dot(q, rad, fill, label, txt) {
      ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
      if (label) { ctx.fillStyle = txt || '#fff'; ctx.font = '700 ' + Math.round(rad) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, q.x, q.y + 1); }
    }
    items.forEach(function (l) {
      if (l.type === 'route') l.data.wps.forEach(function (w, i) { dot(P(w.lat, w.lon), 12, { start: '#1a7f37', end: '#b4232c', via: '#000761' }[clsOf(l.data, i)], lblOf(l.data, i)); });
      else if (l.type === 'az') l.data.pts.forEach(function (w, i) { dot(P(w[0], w[1]), 11, '#c6a24e', String(i + 1), '#000761'); });
    });
    habillage(ctx, W, H, pos, strip, P(r.lat, r.lon));
  }
  // Par-dessus la carte, à plat ou en relief : curseur (au point q), titre, chiffres, profil d'altitude, mentions.
  function habillage(ctx, W, H, pos, strip, q) {
    var r = simAt(pos), pts = SIM.prof.pts;
    ctx.beginPath(); ctx.arc(q.x, q.y, 15, 0, 6.2832); ctx.fillStyle = '#000761'; ctx.fill();
    ctx.beginPath(); ctx.arc(q.x, q.y, 12.5, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, 6.2832); ctx.fillStyle = '#c6a24e'; ctx.fill();
    // carte d'information
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var title = SIM.label, info = G.fmtDist(r.d) + '  ·  alt. ' + Math.round(r.z) + ' m  ·  pente ' + (r.slope >= 0 ? '+' : '') + r.slope.toFixed(0) + ' %  ·  ' + G.fmtDur(pos);
    ctx.font = '700 18px ' + FONT; var w1 = ctx.measureText(title).width; ctx.font = '500 14px ' + FONT; var w2 = ctx.measureText(info).width;
    var cw = Math.max(w1, w2) + 28;
    ctx.fillStyle = 'rgba(255,255,255,.94)'; rr(ctx, 14, 14, cw, 62, 12); ctx.fill();
    ctx.fillStyle = '#000761'; ctx.font = '700 18px ' + FONT; ctx.fillText(title, 28, 40);
    ctx.fillStyle = '#4d5069'; ctx.font = '500 14px ' + FONT; ctx.fillText(info, 28, 63);
    // profil d'altitude
    if (strip) {
      var sh = Math.round(H * 0.2), sx = 14, sy = H - sh - 14, sw = W - 28, pad = 12;
      ctx.fillStyle = 'rgba(255,255,255,.94)'; rr(ctx, sx, sy, sw, sh, 12); ctx.fill();
      var tot = pts[pts.length - 1].d || 1, zs = pts.map(function (a) { return a.z; }), lo = Math.min.apply(null, zs), hi = Math.max.apply(null, zs), span = Math.max(10, hi - lo);
      var X = function (d) { return sx + pad + d / tot * (sw - 2 * pad); }, Y = function (z) { return sy + sh - pad - 8 - (z - lo) / span * (sh - 2 * pad - 14); };
      ctx.beginPath(); pts.forEach(function (a, i) { if (i) ctx.lineTo(X(a.d), Y(a.z)); else ctx.moveTo(X(a.d), Y(a.z)); });
      ctx.lineTo(X(tot), sy + sh - pad - 8); ctx.lineTo(X(0), sy + sh - pad - 8); ctx.closePath(); ctx.fillStyle = 'rgba(198,162,78,.45)'; ctx.fill();
      ctx.beginPath(); pts.forEach(function (a, i) { if (i) ctx.lineTo(X(a.d), Y(a.z)); else ctx.moveTo(X(a.d), Y(a.z)); }); ctx.strokeStyle = '#000761'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(r.d), sy + 6); ctx.lineTo(X(r.d), sy + sh - 6); ctx.strokeStyle = '#c6a24e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(X(r.d), Y(r.z), 6, 0, 6.2832); ctx.fillStyle = '#c6a24e'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#000761'; ctx.stroke();
      ctx.fillStyle = '#6b6f85'; ctx.font = '500 12px ' + FONT; ctx.textAlign = 'left'; ctx.fillText(Math.round(lo) + ' – ' + Math.round(hi) + ' m', sx + pad, sy + 16);
    }
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '500 11px ' + FONT; ctx.textAlign = 'right';
    var at = '© IGN – Géoplateforme · ScoutMap FSGGB', aw = ctx.measureText(at).width + 12;
    ctx.fillRect(W - aw - 4, strip ? H - 12 - Math.round(H * 0.2) - 30 : H - 24, aw, 18); ctx.fillStyle = '#4d5069'; ctx.fillText(at, W - 10, strip ? H - 12 - Math.round(H * 0.2) - 17 : H - 11);
  }
  function recBar(msg) { var b = $('#recbar'); b.hidden = !msg; if (msg) $('#rec-txt').textContent = msg; }
  // Recadre la carte sur le parcours, attend les tuiles, puis enregistre la simulation.
  function exportVideo(strip) {
    if (!SIM.open || !SIM.prof) { toast('Ouvrez d’abord la simulation d’un parcours.'); return; }
    if ((!window.MediaRecorder && !window.VideoEncoder) || !HTMLCanvasElement.prototype.captureStream) { toast('Ce navigateur ne sait pas enregistrer de vidéo : essayez Chrome, Edge ou Firefox récent.'); return; }
    if (window.SM3D && SM3D.actif()) { filmerVol(strip); return; }   // en relief, on filme le survol
    var mapEl = map.getContainer(), W = mapEl.clientWidth - (mapEl.clientWidth % 2), H = mapEl.clientHeight - (mapEl.clientHeight % 2);
    var saveC = map.getCenter(), saveZ = map.getZoom();
    REC.cancel = false; SIM.rec = true; SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn(); closePops(); map.closePopup();
    recBar('Recadrage de la carte…');
    var b = L.latLngBounds(SIM.prof.pts.map(function (q) { return [q.lat, q.lon]; }));
    map.fitBounds(b, { paddingTopLeft: [70, 100], paddingBottomRight: [70, strip ? Math.round(H * 0.2) + 50 : 60], animate: false, maxZoom: 17 });
    function restore() { SIM.rec = false; map.setView(saveC, saveZ, { animate: false }); SIM.pos = 0; simRender(false); recBar(''); }
    waitTiles(10000).then(function () {
      if (REC.cancel) { restore(); return; }
      var k = Math.max(1, Math.min(window.devicePixelRatio || 1, 1920 / Math.max(W, H))), canvas = document.createElement('canvas');
      canvas.width = Math.round(W * k / 2) * 2; canvas.height = Math.round(H * k / 2) * 2;
      var ctx = canvas.getContext('2d'), HOLD0 = 700, RUN = SIM.dur * 1000, FIN = HOLD0 + RUN + 1000, cam = null, t0 = 0;
      function dessin(e) {
        ctx.setTransform(k, 0, 0, k, 0, 0); drawSimFrame(ctx, W, H, Math.max(0, Math.min(1, (e - HOLD0) / RUN)) * SIM.tot, strip);
        recBar('Enregistrement… ' + Math.min(100, Math.round(e / FIN * 100)) + ' %');
      }
      function filmer(n) {   // image par image ; sans compresseur, au rythme de la montre
        var e = cam.direct ? performance.now() - t0 : n * 1000 / IPS;
        if (REC.cancel || e >= FIN) return Promise.resolve();
        dessin(e);
        return cam.image().then(cam.direct || n % 5 === 0 ? function () { return new Promise(requestAnimationFrame); } : null).then(function () { return filmer(n + 1); });
      }
      dessin(0);
      camescope(canvas).then(function (c) { cam = c; t0 = performance.now(); return filmer(0); })
        .then(function () { if (REC.cancel) { cam.jeter(); return null; } recBar('Assemblage de la vidéo…'); return cam.fin(); })
        .then(function (b) { restore(); if (b) showVideo(b, b.type); else toast('Enregistrement annulé.'); })
        .catch(function (e) { if (cam) cam.jeter(); restore(); toast('Enregistrement impossible : ' + ((e && e.message) || e), { kind: 'warn' }); });
    });
  }
  // ---------- Vidéo du survol ----------
  // Le vol est refait image par image : la caméra avance de 1/30 s, on laisse un instant au paysage pour arriver, on prend l'image.
  // La vidéo est donc fluide même si l'appareil est lent. Sans VideoEncoder (vieux navigateurs), on enregistre en direct.
  // Même caméscope pour la vidéo de la carte à plat.
  var IPS = 30;
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function camescope(canvas) {
    var w = canvas.width, h = canvas.height, debit = Math.round(Math.max(4e6, Math.min(14e6, w * h * IPS * 0.12)));
    // Un compresseur est retenu après un vrai essai de deux images : certains téléphones annoncent des formats qu'ils ne savent pas faire
    var essai = function (liste) {
      if (!window.VideoEncoder || !liste.length) return Promise.resolve(null);
      var c = { codec: liste[0], width: w, height: h, bitrate: debit, framerate: IPS, latencyMode: 'quality' }, h264 = /^avc1/.test(c.codec), suite = function () { return essai(liste.slice(1)); };
      if (h264) c.avc = { format: 'avc' };
      return VideoEncoder.isConfigSupported(c).then(function (r) {
        if (!r.supported) return suite();
        return new Promise(function (ok) {
          var vues = 0, desc = false, e = new VideoEncoder({ error: function () { ok(false); }, output: function (x, m) { vues++; if (m && m.decoderConfig && m.decoderConfig.description) desc = true; } });
          e.configure(c);
          for (var i = 0; i < 2; i++) { var f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / IPS) }); e.encode(f, { keyFrame: !i }); f.close(); }
          e.flush().then(function () { e.close(); ok(vues === 2 && (desc || !h264)); }, function () { ok(false); });
          setTimeout(function () { ok(false); }, 6000);
        }).then(function (bon) { return bon ? c : suite(); });
      }).catch(suite);
    };
    // H.264 en MP4 d'abord : c'est ce que lisent WhatsApp et l'iPhone
    return essai(['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f', 'vp09.00.41.08', 'vp8']).then(function (cfg) {
      if (cfg) {
        var images = [], panne = null, n = 0, deco = null;
        var enc = new VideoEncoder({ error: function (e) { panne = e; }, output: function (c, m) { if (m && m.decoderConfig && !deco) deco = m.decoderConfig; var d = new Uint8Array(c.byteLength); c.copyTo(d); images.push({ data: d, t: c.timestamp / 1000, cle: c.type === 'key' }); } });
        enc.configure(cfg);
        return {
          image: function () {
            if (panne) throw panne;
            var f = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / IPS), duration: Math.round(1e6 / IPS) }); enc.encode(f, { keyFrame: n % (2 * IPS) === 0 }); f.close(); n++;
            return (function attendre() { return enc.encodeQueueSize > 5 && !panne ? pause(10).then(attendre) : Promise.resolve(); })();
          },
          fin: function () { return enc.flush().then(function () { enc.close(); if (panne) throw panne; if (cfg.avc) { var q = deco.description; return new Blob(SMMp4.fichier({ w: w, h: h, images: images, duree: n * 1000 / IPS, couleurs: deco.colorSpace, avcc: q.buffer ? new Uint8Array(q.buffer, q.byteOffset, q.byteLength) : new Uint8Array(q) }), { type: 'video/mp4' }); } return new Blob(SMWebm.fichier({ w: w, h: h, codec: cfg.codec === 'vp8' ? 'V_VP8' : 'V_VP9', images: images, duree: n * 1000 / IPS }), { type: 'video/webm' }); }); },
          jeter: function () { if (enc.state !== 'closed') enc.close(); }
        };
      }
      var mime = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].filter(function (t) { return MediaRecorder.isTypeSupported(t); })[0] || '', bouts = [];
      var rec = new MediaRecorder(canvas.captureStream(IPS), mime ? { mimeType: mime, videoBitsPerSecond: debit } : {});
      rec.ondataavailable = function (e) { if (e.data && e.data.size) bouts.push(e.data); }; rec.start(500);
      return {
        direct: true, image: function () { return Promise.resolve(); }, jeter: function () { if (rec.state !== 'inactive') rec.stop(); },
        fin: function () { return new Promise(function (ok) { rec.onstop = function () { ok(new Blob(bouts, { type: rec.mimeType || mime || 'video/webm' })); }; rec.stop(); }); }
      };
    });
  }
  function reperesVus() {   // épingles visibles à l'écran : ce qui est loin d'abord
    var out = [];
    map.eachLayer(function (l) {
      var e = l instanceof L.Marker && l._icon && l._icon.querySelector('.pin'); if (!e) return;
      var q = map.latLngToContainerPoint(l.getLatLng()); if (q.x < -900 || q.y < -900) return;
      var c = getComputedStyle(e); out.push({ x: q.x, y: q.y, t: e.getAttribute('data-l') || '', fond: (c.getPropertyValue('--pc') || '').trim() || c.backgroundColor, encre: c.color });
    });
    return out.sort(function (a, b) { return a.y - b.y; });
  }
  var EPINGLE = new Path2D('M16 41C16 41 3 26.5 3 15.5 3 8 8.8 2 16 2s13 6 13 13.5C29 26.5 16 41 16 41z');
  function dessinerVol(ctx, k, W, H, strip) {
    var g = document.body.getAttribute('data-pt') === 'epingle', r = simAt(SIM.pos);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#cfe0ee'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(SM3D.gl.getCanvas(), 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    reperesVus().forEach(function (p) {
      var cy = g ? p.y - 26.5 : p.y;
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.fillStyle = p.fond;
      if (g) { ctx.save(); ctx.translate(p.x - 16, p.y - 42); ctx.stroke(EPINGLE); ctx.fill(EPINGLE); ctx.restore(); }   // même forme qu'à l'écran (css/style.css)
      else { ctx.beginPath(); ctx.arc(p.x, cy, 13, 0, 6.2832); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = p.encre; ctx.font = '700 12px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.t, p.x, cy + 0.5);
    });
    habillage(ctx, W, H, SIM.pos, strip, map.latLngToContainerPoint([r.lat, r.lon]));
  }
  function filmerVol(strip) {
    SM3D.figer(true);
    var gl = SM3D.gl, boite = map.getContainer(), W = boite.clientWidth, H = boite.clientHeight, cv = gl.getCanvas();
    var k = Math.min(cv.width / W, 1920 / Math.max(W, H)), canvas = document.createElement('canvas');
    canvas.width = Math.round(W * k / 2) * 2; canvas.height = Math.round(H * k / 2) * 2;
    var ctx = canvas.getContext('2d'), cam = null, avant = 0, verrou = null, n = 0;
    REC.cancel = REC.fin = false; SIM.playing = false; cancelAnimationFrame(SIM.raf); simBtn(); if (VOL.boucle) VOL.stop = true;
    closePops(); map.closePopup(); hideCtx(); SIM.rec = true; document.body.classList.add('en-rec'); $('#rec-fin').hidden = false;
    recBar('Préparation du survol…');
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (v) { verrou = v; if (!SIM.rec) v.release(); }, function () { /* refusé */ });
    function photo() {   // l'image se prend pendant l'affichage : après, le navigateur l'efface
      return new Promise(function (ok, non) { gl.once('render', function () { try { dessinerVol(ctx, k, W, H, strip); ok(); } catch (e) { non(e); } }); if (cam && cam.direct) gl.triggerRepaint(); else SM3D.photo(); });
    }
    // Le paysage des trois prochaines secondes de film se charge pendant qu'on dessine les images d'avant.
    function prevoir() {
      var d = simAt(SIM.pos).d, c = gl.getCenter(), ici = surTrace(d), v = VOL.vit / 3.6;
      SM3D.prevoir([0.5, 1.2, 2, 3].map(function (s) {
        var q = surTrace(d + v * s), a = surTrace(d + v * s - 20), b = surTrace(d + v * s + Math.max(12, VOL.haut, v * 2));
        return { lng: c.lng + q.lon - ici.lon, lat: c.lat + q.lat - ici.lat, cap: Math.atan2((b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI };
      }));
    }
    function paysage(ms) { var t0 = performance.now(); return (function voir() { return REC.cancel || performance.now() - t0 > ms || SM3D.pret() ? Promise.resolve() : pause(25).then(voir); })(); }
    function placer() { volCamera(99); simRender(false); }
    function fixe(n) { return n <= 0 || REC.cancel ? Promise.resolve() : photo().then(cam.image).then(cam.direct ? function () { return pause(1000 / IPS); } : null).then(function () { return fixe(n - 1); }); }
    var canal = new MessageChannel();   // entre deux images, on laisse la main au navigateur (tuiles qui arrivent, bouton Annuler), sans perdre de temps
    function souffle() { return new Promise(function (ok) { canal.port1.onmessage = ok; canal.port2.postMessage(0); }); }
    function voler() {
      if (REC.cancel || REC.fin || SIM.pos >= SIM.tot) return Promise.resolve();
      var t = performance.now(), dt = cam.direct ? Math.min(1, (t - avant) / 1000) : 1 / IPS; avant = t;
      SIM.pos = volAvance(dt); volCamera(dt); simRender(false);
      recBar('Vidéo du survol… ' + Math.floor(simAt(SIM.pos).d / SIM.cum[SIM.cum.length - 1] * 100) + ' %');
      return Promise.resolve(cam.direct || n++ % 12 ? null : prevoir()).then(function () { return paysage(150); }).then(photo).then(cam.image).then(souffle).then(voler);
    }
    function ranger() {
      SIM.rec = false; SM3D.manuel(false); SM3D.figer(false); document.body.classList.remove('en-rec'); $('#rec-fin').hidden = true; recBar(''); if (verrou) verrou.release();
      if (SIM.open && SM3D.actif()) { SIM.pos = 0; simRender(false); }
    }
    SIM.pos = 0; traceDebut(); placer(); prevoir();
    pause(150).then(function () { return paysage(6000); }).then(function () { placer(); return paysage(2500); })
      .then(function () { return camescope(canvas); }).then(function (c) { cam = c; if (!c.direct) SM3D.manuel(true); return fixe(20); })
      .then(function () { avant = performance.now(); return voler(); }).then(function () { return fixe(IPS); })
      .then(function () { if (REC.cancel) { cam.jeter(); return null; } recBar('Assemblage de la vidéo…'); return cam.fin(); })
      .then(function (b) { ranger(); if (b) showVideo(b, b.type); else toast('Enregistrement annulé.'); })
      .catch(function (e) { if (cam) cam.jeter(); ranger(); toast('Enregistrement impossible : ' + ((e && e.message) || e), { kind: 'warn' }); });
  }
  function showVideo(blob, mime) {
    if (REC.url) URL.revokeObjectURL(REC.url);
    REC.url = URL.createObjectURL(blob);
    var ext = /mp4/.test(mime) ? 'mp4' : 'webm', base = safeName(S.name || SIM.label);
    REC.name = base + '-simulation-' + new Date().toISOString().slice(0, 10) + '.' + ext;
    $('#vid-preview').src = REC.url;
    $('#vid-info').textContent = REC.name + ' · ' + (blob.size / 1048576).toFixed(1).replace('.', ',') + ' Mo · format ' + ext.toUpperCase() + (ext === 'webm' ? ' : ce navigateur ne sait pas faire de MP4. WhatsApp et l’iPhone peuvent refuser ce fichier : refaites la vidéo avec Chrome, Edge, Safari ou l’application Android.' : ' (WhatsApp, iPhone, ordinateur)');
    var fic = new File([blob], REC.name, { type: 'video/' + ext }); REC.fichier = fic;
    $('#vid-share').hidden = !(navigator.canShare && navigator.canShare({ files: [fic] }));
    openDlg('dlg-video-done');
    var v = $('#vid-preview'); v.play && v.play().catch(function () { /* lecture automatique refusée */ });
  }
  function closeVideo() { var d = $('#dlg-video-done'); if (d.open) d.close(); $('#vid-preview').removeAttribute('src'); if (REC.url) { URL.revokeObjectURL(REC.url); REC.url = null; REC.fichier = null; } }
  $('#sim-video').addEventListener('click', function () { 
    var vol = !!(window.SM3D && SM3D.actif());
    $('#vid-plat').hidden = vol; $('#vid-vol').hidden = !vol; $('#vid-dur').textContent = SIM.dur + ' s';
    $('#vid-haut').textContent = $('#sim-haut-v').textContent; $('#vid-vit').textContent = $('#sim-vit-v').textContent; $('#vid-temps').textContent = duree(SIM.cum[SIM.cum.length - 1] / (VOL.vit / 3.6));
    openDlg('dlg-video'); });
  $('#vid-cancel').addEventListener('click', function () { $('#dlg-video').close(); });
  $('#vid-go').addEventListener('click', function () { $('#dlg-video').close(); exportVideo($('#vid-profile').checked); });
  $('#rec-fin').addEventListener('click', function () { REC.fin = true; });
  $('#rec-cancel').addEventListener('click', function () { REC.cancel = true; });
  $('#vid-save').addEventListener('click', function () {
    var a = document.createElement('a'); a.href = REC.url; a.download = REC.name; document.body.appendChild(a); a.click(); a.remove();
    toast('Vidéo enregistrée : ' + REC.name);
    $('#dlg-video-done').close(); setTimeout(closeVideo, 3000);
  });
  $('#vid-share').addEventListener('click', function () { navigator.share({ files: [REC.fichier], title: REC.name }).catch(function (e) { if (e.name !== 'AbortError') toast('Partage impossible : enregistrez la vidéo, puis envoyez-la.', { kind: 'warn' }); }); });
  $('#vid-discard').addEventListener('click', function () { closeVideo(); toast('Vidéo non enregistrée.'); });
  $('#dlg-video-done').addEventListener('close', function () { $('#vid-preview').pause && $('#vid-preview').pause(); });

