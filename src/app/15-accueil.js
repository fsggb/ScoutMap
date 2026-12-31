  /* ==== src/app/15-accueil.js : page d'accueil (mini-tutoriels, tous les travaux enregistrés, astuces) ==== */
  // Elle s'ouvre au démarrage sur ordinateur (réglable en bas de la page) et par le logo, « Fichier › Accueil » ou le Menu du téléphone.
  // Jamais pour un invité, un lien partagé, un lien d'action ni une page intégrée : ces personnes viennent voir une carte.
  // Les images animées sont tournées dans la vraie application : docs/tutoriel/astuces.js. Le texte est ici, hors de l'image.
  var ACC = { el: $('#accueil'), i: 0, fini: false, choisi: false, CLE: 'scoutmap.accueil' };
  var ASTUCES = [
    { f: 'itineraire', t: 'Tracer un itinéraire', s: 'Cliquez le départ, puis chaque étape : le chemin suit les sentiers, avec la distance et le dénivelé.', a: function () { projAutosave(); newProject('route'); } },
    { f: 'azimut', t: 'Marcher à la boussole', s: 'Choisissez « Azimut » et cliquez l’arrivée : l’angle à suivre et la distance s’affichent.', a: function () { projAutosave(); newProject('route'); S.route.seg = 'az'; S.route.loop = false; syncRouteUi(); setTool('route'); persist(); } },
    { f: 'fonds', t: 'Changer de carte', s: 'Le bouton « Fonds et infos », en bas à gauche, passe de la carte IGN aux photos aériennes.', a: function () { showHome(false); togglePop('layer-pop', true); popTab('base'); } },
    { f: 'relief', t: 'Voir le terrain en relief', s: 'Le bouton « 3D » soulève la carte. Clic droit et glisser, ou deux doigts, pour tourner autour.', a: function () { showHome(false); if (window.SM3D && !SM3D.actif()) SM3D.toggle(); } },
    { f: 'jeu', t: 'Préparer un grand jeu', s: 'Choisissez un élément à gauche, cliquez la carte pour le poser : bases, camps, limites, équipes.', a: function () { projAutosave(); newProject('game'); } },
    { f: 'imprimer', t: 'Imprimer pour le terrain', s: 'La feuille de route et les cartes à l’échelle sortent prêtes à imprimer, une feuille par page.', a: function () { showHome(false); openPdf(); } }
  ];
  function accOuvert() { return !ACC.el.hidden; }
  function accPref() { try { return localStorage.getItem(ACC.CLE) !== 'non'; } catch (e) { return true; } }
  function accFixe() { return window.SMReseau && SMReseau.econome() || !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches); }   // image fixe : réseau à ménager, ou animations refusées

  // Petit dessin du travail : le tracé, les azimuts ou les éléments du jeu, à la bonne forme (aucune carte téléchargée)
  function croquis(d) {
    d = d || {}; var L = [], P = [], num = function (a, b) { return typeof a === 'number' && typeof b === 'number' && isFinite(a) && isFinite(b); };
    var pts = function (l) { return (Array.isArray(l) ? l : []).map(function (p) { return Array.isArray(p) ? [p[0], p[1]] : p ? [p.lat, p.lon == null ? p.lng : p.lon] : []; }).filter(function (p) { return num(p[0], p[1]); }); };
    var r = pts(d.route && d.route.wps), l = pts(d.res && d.res.line); if (l.length > 1) L.push(l); else if (r.length > 1) L.push(r); P = P.concat(r.map(function (p) { return [p, 'e']; }));
    var a = pts(d.az && d.az.pts); if (a.length > 1) L.push(a); P = P.concat(a.map(function (p) { return [p, 'z']; }));
    ((d.game && Array.isArray(d.game.shapes) && d.game.shapes) || []).slice(0, 120).forEach(function (s) { var q = pts(s && s.pts); if (q.length > 1) L.push(q); else if (q[0]) P.push([q[0], 'j']); });
    var T = [].concat.apply(P.map(function (p) { return p[0]; }), L); if (!T.length) return '';
    var la = T.map(function (p) { return p[0]; }), lo = T.map(function (p) { return p[1]; }), mm = function (x, f) { return x.reduce(function (m, v) { return f(m, v); }); };
    var y0 = mm(la, Math.min), y1 = mm(la, Math.max), x0 = mm(lo, Math.min), x1 = mm(lo, Math.max), k = Math.cos((y0 + y1) / 2 * Math.PI / 180), w = Math.max((x1 - x0) * k, 1e-5), h = Math.max(y1 - y0, 1e-5), z = Math.min(132 / w, 62 / h);
    var X = function (p) { return (80 + ((p[1] - (x0 + x1) / 2) * k) * z).toFixed(1) + ' ' + (45 - (p[0] - (y0 + y1) / 2) * z).toFixed(1); };
    var chemin = function (q) { var pas = Math.max(1, Math.ceil(q.length / 160)); return 'M' + q.filter(function (p, i) { return i % pas === 0 || i === q.length - 1; }).map(X).join('L'); };
    return L.map(function (q) { return '<path d="' + chemin(q) + '"/>'; }).join('') + P.slice(0, 60).map(function (p) { var c = X(p[0]).split(' '); return '<circle class="' + p[1] + '" cx="' + c[0] + '" cy="' + c[1] + '" r="' + (p[1] === 'j' ? 2.6 : 3.2) + '"/>'; }).join('');
  }
  function accTravaux() {
    var list = projList().sort(function (a, b) { return b.updated - a.updated; }), q = ($('#ac-q').value || '').trim().toLowerCase(), n = list.length;
    $('#ac-nb').textContent = n ? n + (n > 1 ? ' travaux' : ' travail') : ''; $('#ac-cherche').hidden = n < 7;
    var vus = q ? list.filter(function (e) { return (e.name + ' ' + (e.kinds || []).join(' ')).toLowerCase().indexOf(q) >= 0; }) : list;
    $('#ac-travaux').innerHTML = vus.length ? vus.map(function (e) {
      var c = ''; try { c = croquis(e.data); } catch (x) { /* travail abîmé : pas de dessin */ }
      return '<li data-id="' + (+e.id) + '"><button type="button" class="ac-ouvre" data-a="open"><svg viewBox="0 0 160 90" aria-hidden="true">' + c + '</svg><b>' + esc(e.name) + '</b><small>' + esc((e.kinds || []).join(' · ')) + '</small><small>' + fmtWhen(e.updated) + '</small></button>' +
        '<span class="ac-act"><button type="button" class="ibtn" data-a="dl" title="Télécharger ce travail" aria-label="Télécharger ' + esc(e.name) + '">' + ic('download') + '</button><button type="button" class="ibtn danger" data-a="del" title="Supprimer" aria-label="Supprimer ' + esc(e.name) + '">' + ic('trash') + '</button></span></li>';
    }).join('') : '<li class="ac-vide">' + (n ? 'Aucun travail ne porte ce nom.' : 'Vos itinéraires et vos jeux apparaîtront ici dès que vous commencerez à dessiner. L’enregistrement est automatique.') + '</li>';
    var der = list[0]; $('#ac-reprendre').hidden = !der; if (der) $('#ac-reprendre span').textContent = 'Reprendre « ' + der.name + ' »';
    $('#ac-neuf').className = der ? '' : 'p';
  }
  function accAstuce(i, choisi) {
    var n = ASTUCES.length, v = $('#ac-video'), a = ASTUCES[ACC.i = (i % n + n) % n], fixe = accFixe(); if (choisi) ACC.choisi = true;
    v.pause(); v.removeAttribute('src'); v.poster = 'assets/astuces/' + a.f + '.webp'; v.setAttribute('aria-label', a.t); v.loop = ACC.choisi;
    if (fixe) v.load(); else { v.src = 'assets/astuces/' + a.f + '.mp4'; accJouer(); }
    $('#ac-titre').textContent = a.t; $('#ac-texte').textContent = a.s; $('#ac-num').textContent = 'Astuce ' + (ACC.i + 1) + ' sur ' + n;
    $$('#ac-points button').forEach(function (b, k) { b.classList.toggle('on', k === ACC.i); if (k === ACC.i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }
  function accJouer() { var p = $('#ac-video').play(); if (p && p.catch) p.catch(function () { /* lecture refusée ou sans réseau : l'image fixe reste */ }); }
  function accMontrer(oui) {
    if (oui === accOuvert()) { if (oui) accTravaux(); return; }
    ACC.el.hidden = !oui; document.body.classList.toggle('sur-accueil', oui);
    if (!oui) { var v = $('#ac-video'); v.pause(); v.removeAttribute('src'); v.load(); return; }
    ACC.choisi = false; accTravaux(); ACC.el.scrollTop = 0; accAstuce(ACC.vu ? ACC.i + 1 : ACC.i); ACC.vu = true;
  }
  $('#ac-points').innerHTML = ASTUCES.map(function (a, i) { return '<button type="button" data-i="' + i + '" aria-label="' + esc(a.t) + '"></button>'; }).join('');
  $('#ac-video').addEventListener('ended', function () { if (accOuvert() && !ACC.choisi) accAstuce(ACC.i + 1); });
  $('#ac-video').addEventListener('error', function () { this.removeAttribute('src'); });
  ACC.el.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var li = b.closest('li[data-id]');
    if (li) { travailClic(b.dataset.a, +li.dataset.id); return; }
    if (b.dataset.i) { accAstuce(+b.dataset.i, true); return; }
    var x = b.dataset.ac;
    if (x === 'avant' || x === 'apres') accAstuce(ACC.i + (x === 'apres' ? 1 : -1), true);
    else if (x === 'essayer') ASTUCES[ACC.i].a();
    else if (x === 'reprendre') { var d = projList().sort(function (p, q) { return q.updated - p.updated; })[0]; if (d) travailClic('open', d.id); }
    else if (x === 'ouvrir') $('#file-gpx').click();
    else if (x === 'carte') showHome(false);
    else if (x === 'videos') openTuto('route');
    else if (x === 'horsligne') { showHome(false); if (window.SM && SM.settings) SM.settings.open('offline'); }
    else if (x === 'installer') SM.install();
  });
  $('#ac-q').addEventListener('input', accTravaux);
  $('#ac-video').addEventListener('click', function () { if (!this.src) { this.src = 'assets/astuces/' + ASTUCES[ACC.i].f + '.mp4'; accJouer(); } else if (this.paused) accJouer(); else this.pause(); });
  $('#ac-pref').checked = accPref(); $('#ac-pref').addEventListener('change', function () { try { localStorage.setItem(ACC.CLE, this.checked ? 'oui' : 'non'); } catch (e) { /* réglage non gardé */ } });
  document.addEventListener('visibilitychange', function () { if (!accOuvert()) return; if (document.hidden) $('#ac-video').pause(); else if ($('#ac-video').src) accJouer(); });
  // Au démarrage : sur ordinateur, si l'adresse est nue et que personne ne l'a désactivée ; sur téléphone, seulement la toute première fois
  function accDemarrage() {
    if (VIEWER || S.partage || !accPref() || location.hash.length > 1 || location.search.length > 1) return;
    try { if (window.top !== window.self) return; } catch (e) { return; }
    if (isMobile()) { var vu; try { vu = localStorage.getItem('scoutmap.accueil.vu'); } catch (e) { vu = '1'; } if (vu || projList().length) return; }
    try { localStorage.setItem('scoutmap.accueil.vu', '1'); } catch (e) { /* rien */ }
    accMontrer(true);
  }

