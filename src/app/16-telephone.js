  /* ==== src/app/16-telephone.js : l'interface sur téléphone ====
     Une carte plein écran, la recherche en haut, une barre d'outils à droite, une fiche en bas (toujours au même endroit, elle dit quoi faire)
     et quatre onglets fixes : Carte, Mes tracés, Partage, Menu. « Carte » ramène toujours à la carte. Sur ordinateur, rien de tout ceci. */
  var INVITE = VIEWER && !!window.SM_LIVE_ROOM;   // invité d'un partage en direct : même écran, sans ce qui modifie le tracé
  function MOB() { return isMobile() && (!VIEWER || INVITE); }
  var MB = null;   // { nav, fiche, menu, voile }, créé au premier passage en mode téléphone

  function mobChiffres() {   // « 13,4 km · 559 m de montée · 3 h 10 »
    var r = RT.route, o = [];
    if (S.mode === 'az') { if (S.az.pts.length > 1) o.push(G.fmtDist(G.pathLength(S.az.pts))); return o.join(' · '); }
    if (!r || S.route.wps.length < 2) return '';
    var p = currentProfile && currentProfile.src === 'route' ? currentProfile : null;
    o.push(G.fmtDist(r.dist)); if (p) o.push(Math.round(p.asc) + ' m de montée');
    o.push(G.fmtDur(p ? walkSecs(p, r.dist) : r.dur));
    return o.map(function (x) { return x.replace(/ /g, '\u00a0'); }).join(' · ');
  }
  function mobConsigne() {
    var n = S.mode === 'az' ? S.az.pts.length : S.route.wps.length;
    if (!n) return 'Touchez la carte pour poser le départ.';
    if (S.mode === 'route' && segOf() === 'az') return azConsigne('touchez');
    if (n === 1) return 'Touchez la carte pour poser le point suivant.';
    return '';
  }
  function mobFiche() {
    if (!MB) return;
    var f = MB.fiche, jeu = S.mode === 'game', d = S[S.mode] || S.route, n = jeu ? (d.shapes || []).length : (S.mode === 'az' ? d.pts : d.wps).length, trace = RT.tool !== 'pan' && !EDITLOCK, h;
    var al = Object.keys(NOTES).filter(function (k) { return NOTES[k].kind !== 'info' && k !== 'water'; }).length;
    var alerte = al ? '<button type="button" class="mf-al" data-m="alertes">' + ic('alert') + al + ' à vérifier</button>' : '';
    if (INVITE) {
      h = '<div class="mf-tete"><b>' + esc(n ? d.name || 'Carte partagée' : 'Partage en direct') + '</b><small>' + esc(n ? (jeu ? n + ' élément' + (n > 1 ? 's' : '') + ' sur la carte' : mobChiffres()) : 'La carte du chef apparaîtra ici.') + '</small></div><div class="mf-l">' +
        (n ? '<button type="button" class="mf-b" data-m="cadrer">' + ic('target') + 'Voir tout</button>' : '') + '<button type="button" class="mf-b fort" data-m="partage">' + ic('people') + 'Messages</button></div>';
    } else if (window.SMRues && SMRues.actif()) h = '<div class="mf-l"><p class="mf-txt">' + esc(SMRues.consigne()) + '</p><button type="button" class="mf-b fort" data-m="rues-fin">Terminer</button></div>';
    else if (S.voir) {
      h = n ? '<div class="mf-l"><button type="button" class="mf-tete" data-m="details" aria-label="Ouvrir les détails"><b>' + esc(d.name) + '</b><small>' + esc(jeu ? n + ' élément' + (n > 1 ? 's' : '') + ' sur la carte' : mobChiffres() || '1 point') + '</small></button><button type="button" class="mf-b fort mf-mod" data-m="tracer"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('edit') + 'Modifier</button></div>'
        : '<div class="mf-l"><button type="button" class="mf-b" data-m="at-route"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('route') + 'Itinéraire</button><button type="button" class="mf-b" data-m="at-game"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('flag') + 'Grand jeu</button></div>';
    } else if (jeu) {
      var g = window.SM && SM.game, b = g && g.hintBtn ? g.hintBtn() : '', sel = g && g.hasSel && g.hasSel();
      if (!sel) document.body.classList.remove('m-style');
      h = sel ? '<div class="mf-l"><button type="button" class="mf-b mf-ic" data-m="jeu-sup" aria-label="Supprimer l’élément">' + ic('trash') + '</button><button type="button" class="mf-b" data-m="jeu-style">Apparence</button><button type="button" class="mf-b fort" data-m="jeu-ok">Terminer</button></div>'
        : b ? '<p class="mf-txt">' + esc(g.hint()) + '</p><div class="mf-l"><button type="button" class="mf-b fort" data-m="jeu-fin">' + esc(b === 'Sélection' ? 'Terminer' : b) + '</button></div>'
        : '<div class="mf-tete"><b>' + esc(d.name) + '</b><small>' + (n ? n + ' élément' + (n > 1 ? 's' : '') + ' sur la carte' : 'Ajoutez les équipes, les bases, les zones…') + '</small></div><div class="mf-l"><button type="button" class="mf-b fort" data-m="details">' + ic('plus') + 'Éléments du jeu</button></div>';
    } else if (trace) {
      var seg = S.mode === 'route' ? '<div class="mf-seg" role="group" aria-label="Façon de relier les points"><button type="button" data-m="chemins" aria-pressed="' + (segOf() !== 'az') + '">' + ic('route') + 'Par les chemins</button><button type="button" data-m="azimut" aria-pressed="' + (segOf() === 'az') + '">' + ic('compass') + 'À la boussole</button></div>' : '';
      h = seg + '<div class="mf-l"><p class="mf-txt">' + esc(mobConsigne() || mobChiffres() || 'Calcul du chemin…') + '</p><button type="button" class="mf-b fort" data-m="terminer">Terminer</button></div>';
    } else if (!n) h = '<button type="button" class="mf-b fort grand" data-m="tracer"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('route') + 'Tracer un itinéraire</button>';
    else h = '<button type="button" class="mf-tete" data-m="details" aria-label="Ouvrir les détails du tracé"><b>' + esc(d.name) + '</b><small>' + esc(mobChiffres() || (n > 1 ? 'Calcul du chemin…' : '1 point')) + '</small>' + ic('chev-up') + '</button>' +
      '<div class="mf-l"><button type="button" class="mf-b" data-m="tracer"' + (EDITLOCK ? ' disabled' : '') + '>' + ic('edit') + 'Modifier</button><button type="button" class="mf-b" data-m="details">' + ic('mountain') + 'Détails</button>' + alerte + '</div>';
    if (f._h !== h) { f._h = h; f.innerHTML = h; }
    mobEtat();
  }
  function mobEtat() {
    if (!MB) return;
    var c = document.body.classList, pop = !$('#layer-pop').hidden || !$('#scale-pop').hidden, reg = !!(window.SM && SM.settings && SM.settings.isOpen());
    c.toggle('m-volet', !!S.panelOpen); c.toggle('m-pop', pop); var off = !$('#off-pop').hidden;
    // « Hors connexion » dézoome pour montrer le cadre : en fermant, on revient où l'on était (sauf si l'on est parti voir une autre zone)
    if (off && !MB.vue) MB.vue = { c: map.getCenter(), z: map.getZoom(), b: map.getBounds() };
    else if (!off && MB.vue) { var v = MB.vue; MB.vue = null; if (v.b.contains(map.getCenter()) && map.getZoom() < v.z) map.setView(v.c, v.z, { animate: false }); }
    c.toggle('m-off', off);
    $('#app').dataset.volet = SUB || (S.voir ? 'voir' : S.rail);
    var on = !MB.menu.hidden || reg || (S.panelOpen && SUB === 'notif') ? 'menu' : S.panelOpen && (SUB === 'library' || SUB === 'share') ? SUB : 'carte';
    $$('button', MB.nav).forEach(function (b) { var x = b.dataset.n === on; b.classList.toggle('on', x); if (x) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  // Tout refermer : on se retrouve sur la carte, quel que soit l'endroit d'où l'on vient. Rend vrai si quelque chose était ouvert.
  function mobCarte() {
    var ouvert = !MB.menu.hidden || S.panelOpen || accOuvert() || fermerAteliers(); if (accOuvert()) accMontrer(false);
    MB.menu.hidden = true; closePops(); hideCtx();
    if (window.SM && SM.settings && SM.settings.isOpen()) { SM.settings.close(); ouvert = true; }
    if (SIM.open) simClose(true);
    SUB = null; S.panelOpen = false; mobHauteur('');
    montrerPane(); applyPanel(); updateHint(); syncRbar(); persist();
    return ouvert;
  }
  function mobAller(n) {
    if (n === 'carte') { if (window.SM && SM.game && SM.game.closeWizard) SM.game.closeWizard(); mobCarte(); return; }
    mobCarte(); if (INVITE && n === 'library') return;
    if (n === 'menu') { mobMenu(); return; }
    mobHauteur('haut'); showSub(n);
  }
  function mobHauteur(h) { $('#panel').classList.toggle('haut', h === 'haut'); $('#panel').style.height = ''; }

  var MENU_M = [
    ['Nouveau', [
      { t: 'Itinéraire', i: 'route', s: 'À pied, par les chemins ou à la boussole', a: function () { projAutosave(); newProject('route'); } },
      { t: 'Grand jeu', i: 'flag', s: 'Équipes, bases, zones et légende', a: function () { projAutosave(); newProject('game'); } },
      { t: 'Ouvrir un fichier', i: 'upload', s: 'GPX, KML, PDF ou page ScoutMap', a: function () { $('#file-gpx').click(); } }]],
    ['Travail en cours', [
      { t: 'Imprimer ou créer un PDF', i: 'printer', v: 1, a: function () { openPdf(); } },
      { t: 'Survoler le parcours et le filmer', i: 'play', v: 1, si: function () { return !!currentProfile && S.mode !== 'game'; }, a: mobSim },
      { t: 'Exporter la trace GPX', i: 'export', v: 1, si: function () { return S.mode !== 'game'; }, a: function () { openExport(); } },
      { t: 'Enregistrer une page à partager', i: 'download', a: function () { exportHtml(); } }]],
    ['Carte', [
      { t: 'Ciel et météo', i: 'cloud', v: 1, s: 'Le soleil, les nuages et le vent, à l’heure voulue', a: function () { SMCiel.ouvrir(); } },
      { t: 'Cartes hors connexion', i: 'download', v: 1, s: 'Garder une zone pour la marche sans réseau', a: function () { togglePop('off-pop', true); } },
      { t: 'Échelle de la carte', i: 'ruler', v: 1, a: function () { togglePop('scale-pop', true); } }]],
    ['Application', [
      { t: 'Accueil et astuces', i: 'home', s: 'Tous vos travaux et des mini-tutoriels', a: function () { showHome(true); } },
      { t: 'Messages et alertes', i: 'bell', n: function () { return Object.keys(NOTES).length; }, a: function () { showSub('notif'); } },
      { t: 'Réglages', i: 'gear', a: function () { $('#rail-settings').click(); } },
      { t: 'Tutoriels vidéo', i: 'help', a: function () { openTuto(); } },
      { t: 'Installer l’application', i: 'download', v: 1, si: function () { return !window.SCOUTMAP_ANDROID && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone; }, a: function () { SM.install(); } },
      { t: 'Écrire au service informatique', i: 'edit', v: 1, a: function () { location.href = 'mailto:service-informatique@fsggb.fr?subject=ScoutMap'; } }]]
  ];
  function mobSim() { simOpen(); if (SIM.open) mobCadrer(); }
  function mobMenu() {
    var l = [];
    MB.menu.innerHTML = '<header><img src="assets/fsggb.png" alt="" width="34" height="34"><b>IGR ScoutMap</b><small>Version ' + esc(SM.appVersion) + '</small></header>' + MENU_M.map(function (g) {
      if (INVITE && !g[1].some(function (x) { return x.v; })) return '';
      return '<section><h2>' + esc(g[0]) + '</h2>' + g[1].filter(function (x) { return (!INVITE || x.v) && (!x.si || x.si()); }).map(function (x) {
        var n = x.n ? x.n() : 0; l.push(x);
        return '<button type="button" data-k="' + (l.length - 1) + '">' + ic(x.i) + '<span>' + esc(x.t) + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span>' + (n ? '<i>' + n + '</i>' : '') + '</button>';
      }).join('') + '</section>';
    }).join('');
    MB.menu._l = l; MB.menu.hidden = false; MB.menu.scrollTop = 0; mobEtat();
  }
  function mobCadrer() { var b = S.mode !== 'game' && layerBounds(S.mode); if (b && b.isValid && b.isValid() && !b.getSouthWest().equals(b.getNorthEast())) fit(b, { padding: [30, 30], maxZoom: 17, animate: false }); }   // le tracé reste visible au-dessus du volet
  function mobAction(a) {
    if (a === 'tracer') { S.panelOpen = false; if (S.mode === 'game') setAtelier('game'); else { setTool(S.rail === 'az' ? 'az' : 'route'); applyPanel(); } }
    else if (a === 'at-route' || a === 'at-game') setAtelier(a.slice(3));
    else if (a === 'terminer') setTool('pan');
    else if (a === 'chemins' || a === 'azimut') { S.route.seg = a === 'azimut' ? 'az' : 'route'; persist(); syncRbar(); updateHint(); }
    else if (a === 'details') { SUB = null; S.voir = false; montrerPane(); updateRailMode(); S.panelOpen = true; applyPanel(); updateHint(); mobCadrer(); }
    else if (a === 'alertes') showSub('notif');
    else if (a === 'partage') mobAller('share');
    else if (a === 'cadrer') { var b = layerBounds(S.mode); if (b && b.isValid && b.isValid()) fit(b, { maxZoom: 17 }); }
    else if (a === 'rues-fin') SMRues.montrer(false);
    else if (a === 'jeu-fin') SM.game.hintAction();
    else if (a === 'jeu-sup') { SM.game.deleteSel(); mobFiche(); }
    else if (a === 'jeu-style') document.body.classList.toggle('m-style');
    else if (a === 'jeu-ok') { SM.game.escape(); mobFiche(); }
  }

  // La fiche de détails : ce qui compte d'abord (chiffres, profil, points), les réglages repliés
  function mobRanger() {
    var p = $('.pane[data-pane=route]'), tete = $('.layer-head', p), act = document.createElement('div');
    act.className = 'm-act';
    act.innerHTML = [['sim', 'play', 'Survoler'], ['pdf', 'printer', 'Imprimer'], ['gpx', 'export', 'GPX'], ['inv', 'swap', 'Inverser']].map(function (x) { return '<button type="button" data-x="' + x[0] + '">' + ic(x[1]) + x[2] + '</button>'; }).join('');
    act.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ({ sim: mobSim, pdf: function () { openPdf(); }, gpx: function () { openExport(); }, inv: reverseRoute })[b.dataset.x](); });
    var suite = [$('#route-stats'), act, $('#dock')]; suite.reverse().forEach(function (e) { tete.after(e); });
  }
  (function () {   // réglages rarement utiles : repliés sous les points, sur téléphone comme sur ordinateur
    var opt = document.createElement('details'); opt.className = 'm-opt'; opt.innerHTML = '<summary>Options du parcours</summary>';
    ['#mask-field', '#route-opt', '#max-on'].forEach(function (s) { var e = $(s); opt.appendChild(s === '#route-opt' ? e.closest('.field') : s === '#max-on' ? e.closest('.group') : e); });
    $('#wps-help').after(opt);
  })();
  function mobGlisser() {   // la poignée du volet : tirer vers le haut l'agrandit, vers le bas le ferme ; une simple touche fait pareil
    var g = $('#m-poignee'), p = $('#panel'), y0 = null, h0 = 0, t0 = 0, dy = 0;
    g.addEventListener('pointerdown', function (e) { y0 = e.clientY; h0 = p.offsetHeight; t0 = e.timeStamp; dy = 0; g.setPointerCapture(e.pointerId); p.style.transition = 'none'; });
    g.addEventListener('pointermove', function (e) { if (y0 === null) return; dy = e.clientY - y0; p.style.height = Math.max(60, h0 - dy) + 'px'; });
    function fin(e) {
      if (y0 === null) return; y0 = null; p.style.transition = '';
      var haut = p.classList.contains('haut'), v = dy / Math.max(1, e.timeStamp - t0);
      if (Math.abs(dy) < 8) mobHauteur(haut ? '' : 'haut');
      else if (dy > 0 && (dy > 110 || v > 0.5)) { if (haut && dy < h0 * 0.45 && v < 1.2 && SUB !== 'library' && SUB !== 'share') mobHauteur(''); else mobCarte(); }
      else mobHauteur(dy < -40 || haut ? 'haut' : '');
      setTimeout(drawProfile, 220);
    }
    g.addEventListener('pointerup', fin); g.addEventListener('pointercancel', fin);
  }
  function mobInit() {
    document.body.classList.toggle('mob', MOB());
    if (!MOB()) { if (MB) { $('.bl').prepend($('#layer-btn')); MB.menu.hidden = true; $('#q').placeholder = MB.ph; } return; }
    if (!MB) {
      MB = { ph: $('#q').placeholder };
      MB.nav = document.createElement('nav'); MB.nav.id = 'mnav'; MB.nav.setAttribute('aria-label', 'Navigation');
      MB.nav.innerHTML = [['carte', 'map', 'Carte'], ['library', 'route', 'Mes tracés'], ['share', 'people', 'Partage'], ['menu', 'menu', 'Menu']].filter(function (x) { return !INVITE || x[0] !== 'library'; }).map(function (x) { return '<button type="button" data-n="' + x[0] + '">' + ic(x[1]) + '<span>' + x[2] + '</span></button>'; }).join('');
      MB.fiche = document.createElement('section'); MB.fiche.id = 'mfiche'; MB.fiche.setAttribute('aria-label', 'Travail en cours');
      MB.menu = document.createElement('div'); MB.menu.id = 'mmenu'; MB.menu.hidden = true;
      MB.voile = document.createElement('div'); MB.voile.id = 'mvoile';
      [MB.fiche, MB.menu, MB.nav].forEach(function (e) { document.body.appendChild(e); }); $('#mapwrap').appendChild(MB.voile);
      $('.pane[data-pane=library] .pane-title').textContent = 'Mes tracés';
      var g = document.createElement('div'); g.id = 'm-poignee'; g.setAttribute('role', 'button'); g.setAttribute('aria-label', 'Agrandir, réduire ou fermer'); $('#panel').prepend(g);
      mobRanger(); mobGlisser();
      MB.nav.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && window.SMCiel) SMCiel.fermer(); if (b) mobAller(b.dataset.n); });
      MB.fiche.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (b) mobAction(b.dataset.m); });
      MB.menu.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; var x = MB.menu._l[+b.dataset.k]; mobCarte(); x.a(); mobEtat(); });
      MB.voile.addEventListener('click', function () { closePops(); });
      var vu = new MutationObserver(mobEtat); ['#layer-pop', '#scale-pop', '#off-pop'].forEach(function (s) { vu.observe($(s), { attributes: true, attributeFilter: ['hidden'] }); });
      // messages non lus et personnes connectées : mêmes compteurs que sur ordinateur
      var pb = $('[data-n=share]', MB.nav), copie = function () { var m = $('#share-badge'), c = $('#share-count'), x = m && !m.hidden ? m : c && !c.hidden ? c : null, i = $('i', pb); if (x && x.textContent) { if (!i) { i = document.createElement('i'); pb.appendChild(i); } i.textContent = x.textContent; i.className = x === c ? 'vert' : ''; } else if (i) i.remove(); };
      ['#share-badge', '#share-count'].forEach(function (s) { if ($(s)) new MutationObserver(copie).observe($(s), { attributes: true, childList: true, characterData: true, subtree: true }); });
      if (window.ResizeObserver) new ResizeObserver(function () { document.body.style.setProperty('--mf', MB.fiche.offsetHeight + 'px'); }).observe(MB.fiche);
    }
    $('.zoomctl').prepend($('#layer-btn')); $('#q').placeholder = 'Rechercher un lieu';
    S.dockOpen = true; S.panelOpen = false; SUB = null; setTool('pan'); applyDock(); applyPanel(); mobFiche();
    if (INVITE) mobAller('share');   // l'invité commence par dire qui il est
  }
  (function () { var mq = window.matchMedia && matchMedia(MQ_TEL); if (mq && mq.addEventListener) mq.addEventListener('change', mobInit); mobInit(); })();
