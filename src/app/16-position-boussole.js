  /* ==== src/app/16-position-boussole.js : ma position, direction (boussole) et carte orientée ==== */
  // ---------- Ma position (utile sur téléphone) ----------
  (function locate() {
    var gLoc = L.layerGroup().addTo(map);
    // Recadrer : la carte ne bouge jamais d'elle-même quand on pose un point ; ce bouton ajuste la vue sur le tracé.
    $('#fit-all').addEventListener('click', function () {
      var b = null;
      layersList().forEach(function (l) { var x = layerBounds(l.key); if (x && x.isValid()) b = b ? b.extend(x) : L.latLngBounds(x.getSouthWest(), x.getNorthEast()); });
      if (b) fit(b, b.getNorthEast().equals(b.getSouthWest()) ? { maxZoom: 16 } : { padding: [70, 70], maxZoom: 17 }); else toast('Rien à cadrer : posez d’abord des points.');
    });
    // Ma position en continu : un 1er clic démarre le suivi (la carte suit les déplacements), un clic quand la carte suit l'arrête ;
    // si on déplace la carte à la main, le suivi continue mais la carte ne bouge plus : un clic la recentre.
    var watchId = null, follow = false, circ = null, dot = null, firstFix = true, lastHeading = null;
    var btn = $('#locate');
    function paint() {
      btn.classList.toggle('on', watchId !== null); btn.classList.toggle('free', watchId !== null && !follow);
      btn.title = watchId === null ? 'Ma position : afficher et suivre mes déplacements' : follow ? 'Arrêter le suivi de ma position' : 'Recentrer la carte sur ma position';
      btn.setAttribute('aria-pressed', watchId !== null ? 'true' : 'false');
      btn.classList.toggle('orient', !!(typeof CMP !== 'undefined' && CMP.orient));
      if (watchId !== null && follow && typeof CMP !== 'undefined') btn.title = CMP.orient ? 'Arrêter le suivi de ma position' : (CMP.live ? 'Orienter la carte dans ma direction' : 'Arrêter le suivi de ma position');
    }
    function stop() { if (watchId !== null) { try { watchId(); } catch (e) { /* déjà arrêté */ } } watchId = null; follow = false; gLoc.clearLayers(); circ = dot = null; prevFix = null; CMP.why = false; if (CMP.orient) setOrient(false); compassOff(); paint(); }
    /* ---- Direction (boussole du téléphone) et carte orientée, comme l'application Cartes IGN :
       1er appui : position, carte au nord ; 2e appui (téléphone avec boussole) : la carte tourne pour suivre la direction du téléphone ;
       3e appui : arrêt. Le bouton « N » remet le nord en haut ; faire glisser la carte arrête seulement de suivre le téléphone. */
    var CMP = { abs: false, h: null, live: false, src: '', orient: false, rot: 0, on: false, status: '', why: false, cone: 0 }, prevFix = null;
    function bearingOf(a, b) { var r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r), x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; }
    function screenAngle() { return (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0); }
    function onOrient(e) {
      var h = null;
      if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading) && e.webkitCompassHeading >= 0) {   // iPhone : cap magnétique déjà corrigé de l'inclinaison
        h = (e.webkitCompassHeading + screenAngle() + 360) % 360;
      } else if ((e.type === 'deviceorientationabsolute' || e.absolute === true) && typeof e.alpha === 'number') {
        // Android : orientation absolue (par rapport au nord) ; cap calculé avec l'inclinaison (sinon il s'inverse quand on tient le téléphone droit)
        if (e.type === 'deviceorientation' && CMP.abs) return;   // l'événement « absolu » est plus sûr : on le garde seul quand il existe
        if (e.type === 'deviceorientationabsolute') CMP.abs = true;
        h = SMGeo.heading(e.alpha, e.beta, e.gamma, screenAngle());
      } else return;                                                                                                       // orientation relative : inutilisable comme boussole
      if (h === null) return;
      if (typeof e.webkitCompassAccuracy === 'number' && (e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 35) && !CMP.calib) { CMP.calib = true; toast('Boussole imprécise : décrivez un grand 8 dans l’air avec le téléphone pour la recalibrer, loin des objets métalliques.', { kind: 'warn' }); }
      // lissage (moyenne circulaire) : la flèche ne tremble pas
      if (CMP.h === null || CMP.src !== 'cmp') CMP.h = h; else { var d = ((h - CMP.h + 540) % 360) - 180, k = Math.abs(d) > 30 ? 0.5 : Math.abs(d) > 8 ? 0.25 : 0.12; CMP.h = (CMP.h + d * k + 360) % 360; }
      CMP.live = true; CMP.src = 'cmp'; paintHeading();
    }
    function compassOn() {
      if (CMP.on) return Promise.resolve(true);
      if (typeof window.DeviceOrientationEvent === 'undefined') { CMP.status = 'absent'; return Promise.resolve(false); }
      // les deux événements sont écoutés : certains Android n'envoient que « deviceorientation » (avec absolute = true), d'autres que la version absolue
      var go = function () {
        CMP.on = true; CMP.status = 'attente';
        window.addEventListener('deviceorientationabsolute', onOrient, true); window.addEventListener('deviceorientation', onOrient, true);
        setTimeout(function () { if (CMP.on && !CMP.live) CMP.status = 'muet'; }, 2500);   // aucun signal : pas de boussole (ordinateur) ou capteurs bloqués
        return true;
      };
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {   // iPhone / iPad : accord demandé au toucher
        var ios = /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent) && 'ontouchend' in document;
        return DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted' || !ios) return go(); CMP.status = 'refus'; return false; }, function () { if (ios) { CMP.status = 'refus'; return false; } return go(); });
      }
      return Promise.resolve(go());
    }
    // explication quand la carte ne peut pas suivre la direction du téléphone
    function compassWhy() {
      if (CMP.status === 'refus') return 'Boussole refusée : sur iPhone, Réglages › Safari › « Mouvement et orientation », puis rechargez la page.';
      if (CMP.status === 'absent' || CMP.status === 'muet') return isMobile() ? 'Aucune boussole ne répond : vérifiez que les capteurs de mouvement sont autorisés pour ce site (Chrome : ⋮ › Paramètres › Paramètres des sites › Capteurs de mouvement).' : 'Pas de boussole sur un ordinateur : la direction apparaîtra quand vous marcherez (téléphone conseillé).';
      return 'La boussole s’initialise : réessayez dans un instant.';
    }
    window.SMCompass = { test: function () { return compassOn().then(function () { return new Promise(function (ok) { setTimeout(function () { ok(CMP.live ? 'ok' : compassWhy()); }, 1500); }); }); }, state: function () { return { live: CMP.live, status: CMP.status, heading: CMP.h }; } };
    function compassOff() { if (!CMP.on) return; CMP.on = false; CMP.live = false; CMP.h = null; window.removeEventListener('deviceorientationabsolute', onOrient, true); window.removeEventListener('deviceorientation', onOrient, true); }
    var raf = 0;
    function paintHeading() {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        var el = dot && dot.getElement(), cone = el && el.querySelector('.loc-cone');
        if (cone) { cone.hidden = CMP.h === null; if (CMP.h !== null) { var dc = ((CMP.h - CMP.cone + 540) % 360) - 180; CMP.cone += dc; cone.style.transform = 'rotate(' + CMP.cone + 'deg)'; } }
        if (CMP.orient && CMP.h !== null) setRot(-CMP.h);
      });
    }
    // rotation de la carte : le calque des tuiles et des tracés tourne autour du centre ; les boutons et l'échelle restent droits
    var rotWrap = null, origC2P = map.mouseEventToContainerPoint, origTPB = L.GridLayer.prototype._getTiledPixelBounds;
    function setRot(deg) {
      if (window.SM3D && SM3D.actif()) { SM3D.cap(-deg); return; }   // en relief, c'est le terrain qui tourne (voir « smcap »)
      if (!rotWrap) {
        rotWrap = document.createElement('div'); rotWrap.className = 'map-rot';
        var mp = map.getPane('mapPane'); mp.parentNode.insertBefore(rotWrap, mp); rotWrap.appendChild(mp);
      }
      var d = ((deg - CMP.rot + 540) % 360) - 180; CMP.rot = CMP.rot + d;   // chemin le plus court (pas de tour complet à 0°/360°)
      if (Math.abs(((CMP.rot % 360) + 540) % 360 - 180) < 0.01) CMP.rot = Math.round(CMP.rot / 360) * 360;
      var droite = CMP.rot % 360 === 0; rotWrap.style.transform = CMP.rot ? 'rotate(' + CMP.rot + 'deg)' : ''; rotWrap.style.setProperty('--droit', -CMP.rot + 'deg');
      if (!map._smRot !== droite) deborder(!droite); map._smRot = droite ? 0 : CMP.rot; aiguille(CMP.rot);
    }
    function deborder(oui) { map.eachLayer(function (l) { if (l instanceof L.Renderer) { l.options.padding = oui ? 0.6 : 0.1; if (l._update && l._map) l._update(); } }); }   // carte tournée : on dessine aussi les coins
    function aiguille(rot) { var nb = $('#north-btn'); if (nb) { nb.firstElementChild.style.transform = 'rotate(' + rot + 'deg)'; nb.classList.toggle('on', CMP.orient); nb.classList.toggle('droit', !CMP.orient && Math.abs(((rot % 360) + 540) % 360 - 180) < 1); } }
    map.on('smcap', function (e) { CMP.rot = -e.cap; aiguille(CMP.rot); });
    map.on('smrelief', function (e) {
      map._smRot = 0; CMP.rot = e.on ? -(e.cap || 0) : 0; if (rotWrap) { rotWrap.style.transform = ''; rotWrap.style.setProperty('--droit', '0deg'); } aiguille(CMP.rot);
      if (!e.on && e.cap) { setRot(-e.cap); map.fire('moveend'); }   // en quittant la 3D, la carte garde son orientation
      if (CMP.orient && CMP.h !== null) setRot(-CMP.h);
    });
    // tuiles : on charge aussi les coins (la vue tournée dépasse le rectangle de la carte)
    L.GridLayer.prototype._getTiledPixelBounds = function (center) {
      var b = origTPB.call(this, center); if (!this._map || !this._map._smRot) return b;
      var sz = b.getSize(), pad = Math.ceil((Math.sqrt(sz.x * sz.x + sz.y * sz.y) - Math.min(sz.x, sz.y)) / 2) + 64;
      return L.bounds(b.min.subtract([pad, pad]), b.max.add([pad, pad]));
    };
    // un clic sur la carte tournée tombe au bon endroit
    map.mouseEventToContainerPoint = function (e) {
      var p = origC2P.call(this, e); if (!this._smRot) return p;
      var c = this.getSize().divideBy(2), a = -this._smRot * Math.PI / 180, dx = p.x - c.x, dy = p.y - c.y;
      return L.point(c.x + dx * Math.cos(a) - dy * Math.sin(a), c.y + dx * Math.sin(a) + dy * Math.cos(a));
    };
    function setOrient(on) {
      CMP.orient = !!on; if (rotWrap) rotWrap.classList.remove('vif');
      if (!on) setRot(0); else if (CMP.h !== null) setRot(-CMP.h);
      map.fire('moveend'); paint();
    }
    function lacher() { if (!CMP.orient) return; CMP.orient = false; follow = false; aiguille(CMP.rot); paint(); nbTitle(); }   // la main reprend la carte : elle garde son orientation

    // ---------- Tourner la carte à plat : deux doigts, clic droit, ou Maj + flèches. Mêmes gestes qu'en 3D (js/gestes.js) ----------
    function tourner(deg) { lacher(); if (rotWrap) rotWrap.classList.add('vif'); setRot(deg); if (rotWrap) rotWrap.classList.add('vif'); }
    function xy(t) { return [t.clientX, t.clientY]; }
    var TZ = L.Map.TouchZoom.prototype, debut = TZ._onTouchStart, D = L.Draggable.prototype, glisser = D._onMove, posDrag = D._updatePosition;
    var pince = map.touchZoom.enabled(); if (pince) map.touchZoom.disable();   // Leaflet a déjà retenu l'ancien geste : on le lui fait oublier
    TZ._onTouchStart = function (e) { debut.call(this, e); if (this._zooming && e.touches && e.touches.length === 2) { this._prec = [xy(e.touches[0]), xy(e.touches[1])]; this._deux = new SMGestes.Doigts(this._prec[0], this._prec[1]); this._cap = CMP.rot; this._ech = 1; this._mil = this._ancre = null; } };
    TZ._onTouchMove = function (e) {
      if (!e.touches || e.touches.length !== 2 || !this._zooming) return; L.DomEvent.preventDefault(e);
      var m = this._map, p = [xy(e.touches[0]), xy(e.touches[1])], d = this._deux.bouge(p[0], p[1]), g = SMGestes.entre(this._prec, p); this._prec = p; if (!d.mode) return;
      var mi = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], av = this._mil || mi; this._mil = mi; if (d.mode === 'zoom' || !this._ancre) this._ancre = mi;
      if (d.zoom) this._ech *= g.zoom; if (d.cap || d.travers) { this._cap += (d.cap ? g.deg : 0) - (d.travers ? 0.3 * (mi[0] - av[0]) : 0); tourner(this._cap); }
      var z = Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), m.getScaleZoom(this._ech, this._startZoom))), o = m.mouseEventToContainerPoint({ clientX: this._ancre[0], clientY: this._ancre[1] });
      this._zoom = z; this._center = m.unproject(m.project(this._pinchStartLatLng, z).subtract(o.subtract(this._centerPoint)), z);   // ce qui est entre les doigts y reste
      if (!this._moved) { m._moveStart(true, false); this._moved = true; } L.Util.cancelAnimFrame(this._animRequest);
      this._animRequest = L.Util.requestAnimFrame(function () { m._move(this._center, this._zoom, { pinch: true, round: false }); }, this, true);
    };
    // au lâcher, la carte est déjà à sa place : pas d'animation, sinon le geste suivant était ignoré pendant un quart de seconde
    TZ._onTouchEnd = (function (fin) { return function (e) { var m = this._map, o = m.options, z = o.zoomAnimation; o.zoomAnimation = false; m._resetView = function (c, k) { m._move(c, k); m.fire('viewreset'); m._moveEnd(true); }; try { fin.call(this, e); } finally { o.zoomAnimation = z; delete m._resetView; } }; })(TZ._onTouchEnd);
    if (pince) map.touchZoom.enable();
    // glisser la carte (ou un point) quand elle est tournée : le mouvement du doigt est remis dans le sens de la carte
    D._onMove = function (e) {
      if (!map._smRot || !rotWrap || !rotWrap.contains(this._element) || e.touches && e.touches.length > 1 || !this._startPoint) return glisser.call(this, e);
      var f = e.touches ? e.touches[0] : e, s = this._startPoint, a = -map._smRot * Math.PI / 180, dx = f.clientX - s.x, dy = f.clientY - s.y, q = { clientX: s.x + dx * Math.cos(a) - dy * Math.sin(a), clientY: s.y + dx * Math.sin(a) + dy * Math.cos(a) };
      this._parentScale = { x: 1, y: 1 }; glisser.call(this, { type: e.type, touches: e.touches ? [q] : undefined, clientX: q.clientX, clientY: q.clientY, target: e.target, preventDefault: function () { if (e.cancelable !== false) e.preventDefault(); }, stopPropagation: function () { e.stopPropagation(); } });
    };
    // points, étiquettes et bulles restent droits sur une carte tournée
    function redresser(el, origine) { if (!el) return; el.style.transformOrigin = origine; el.style.transform = el.style.transform.replace(/ rotate\(.*$/, '') + ' rotate(var(--droit,0deg))'; }
    function pied(el) { return -(parseFloat(el.style.marginLeft) || 0) + 'px ' + -(parseFloat(el.style.marginTop) || 0) + 'px'; }
    D._updatePosition = function () { posDrag.call(this); if (this._element.classList.contains('leaflet-marker-icon')) redresser(this._element, pied(this._element)); };
    var posM = L.Marker.prototype._setPos; L.Marker.prototype._setPos = function (p) { posM.call(this, p); if (this._icon) redresser(this._icon, pied(this._icon)); };
    ['_updatePosition', '_animateZoom'].forEach(function (n) { var f = L.Popup.prototype[n]; L.Popup.prototype[n] = function (e) { f.call(this, e); var c = this._container; if (c) redresser(c, -(parseFloat(c.style.left) || 0) + 'px calc(100% + ' + (parseFloat(c.style.bottom) || 0) + 'px)'); }; });
    var posT = L.Tooltip.prototype._setPosition; L.Tooltip.prototype._setPosition = function (p) { posT.call(this, p); var c = this._container, q = c && L.DomUtil.getPosition(c); if (q) redresser(c, p.x - q.x - (parseFloat(getComputedStyle(c).marginLeft) || 0) + 'px ' + (p.y - q.y - (parseFloat(getComputedStyle(c).marginTop) || 0)) + 'px'); };
    // clic droit maintenu : à droite ou à gauche, la carte tourne (le menu ne s'ouvre qu'au relâchement, voir js/relief3d.js)
    var droit = null; function enRelief() { return !!(window.SM3D && SM3D.actif()); }
    map.getContainer().addEventListener('mousedown', function (e) { droit = e.button === 2 && !enRelief() ? { x: e.clientX, rot: CMP.rot, bouge: false } : null; }, true);
    window.addEventListener('mousemove', function (e) { if (!droit) return; if (!(e.buttons & 2)) { fini(); return; } var dx = e.clientX - droit.x; if (!droit.bouge && Math.abs(dx) < 6) return; droit.bouge = true; tourner(droit.rot - dx * 0.35); }, true);
    window.addEventListener('mouseup', function () { if (droit) fini(); }, true);
    function fini() { var b = droit.bouge; droit = null; if (b) map.fire('moveend'); }
    function adoucir(deg) { lacher(); if (rotWrap) rotWrap.classList.remove('vif'); setRot(deg); clearTimeout(adoucir.t); adoucir.t = setTimeout(function () { map.fire('moveend'); }, 250); }
    document.addEventListener('keydown', function (e) {
      var s = e.shiftKey && !enRelief() && !e.ctrlKey && !e.altKey && !e.metaKey ? { ArrowLeft: 1, ArrowRight: -1 }[e.key] : 0, a = document.activeElement;
      if (!s || e.defaultPrevented || document.querySelector('dialog[open]') || document.body.classList.contains('doc-open') || document.body.classList.contains('ciel-ouvert') || a && a.closest('input,select,textarea,[contenteditable],[role=menu],[role=listbox],.dropdown')) return;
      e.preventDefault(); e.stopPropagation(); adoucir(CMP.rot + s * 15);
    }, true);
    /* Bouton boussole, toujours visible avec les boutons de la carte (comme Google Maps ou Cartes IGN) :
       carte au nord → un appui oriente la carte dans la direction du téléphone (et démarre la position si besoin) ;
       carte orientée → un appui remet le nord en haut. L'aiguille montre toujours où est le nord. */
    var nb0 = document.createElement('button'); nb0.type = 'button'; nb0.id = 'north-btn'; nb0.className = 'droit';
    nb0.innerHTML = '<span class="nb-needle"><i></i><b>N</b></span>';
    btn.parentNode.insertBefore(nb0, btn.nextSibling);
    function nbTitle() { nb0.title = CMP.orient || !nb0.classList.contains('droit') ? 'Boussole : remettre le nord en haut' : 'Boussole : orienter la carte dans ma direction'; nb0.setAttribute('aria-label', nb0.title); }
    nbTitle();
    nb0.addEventListener('click', function () {
      if (!CMP.orient && !nb0.classList.contains('droit')) { if (enRelief()) SM3D.nord(); else adoucir(0); return; }
      if (CMP.orient) { setOrient(false); toast('Carte orientée au nord.', { level: 'discret' }); nbTitle(); return; }
      if (watchId === null) { firstFix = true; follow = true; watchId = SMGeo.subscribe(onFix, onErr); }
      follow = true; CMP.why = false;
      compassOn().then(function () {
        setTimeout(function () {
          if (CMP.live) { setOrient(true); if (dot) map.panTo(dot.getLatLng(), { animate: true }); toast('Carte orientée dans votre direction.', { level: 'discret' }); }
          else toast(compassWhy(), { kind: 'warn', level: 'important' });
          nbTitle(); paint();
        }, 1200);
      });
      paint();
    });
    // glisser la carte pendant qu'elle suit la boussole : on reprend la main, sans perdre l'orientation
    map.getContainer().addEventListener('touchmove', function (e) { if (CMP.orient && e.touches) lacher(); }, { passive: true });
    map.getContainer().addEventListener('mousedown', function (e) { if (e.button === 0) lacher(); });
    // La position vient du service filtré SMGeo (js/position.js), commun avec le partage en direct : plus de saut de plusieurs kilomètres, plus de recentrage intempestif
    function onFix(pos) {
      var c = [pos.lat, pos.lon], acc = pos.acc || 0;
      if (!dot) {
        circ = L.circle(c, { radius: acc, color: '#2563eb', weight: 1, fillColor: '#2563eb', fillOpacity: 0.1, interactive: false }).addTo(gLoc);
        dot = L.marker(c, { interactive: false, zIndexOffset: 4000, icon: L.divIcon({ className: 'pin-wrap loc-wrap', html: '<div class="loc-cone" hidden></div><div class="loc-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(gLoc);
        paintHeading();
      } else { circ.setLatLng(c); circ.setRadius(acc); dot.setLatLng(c); }
      // sans boussole : la direction vient du déplacement (au moins 8 m parcourus)
      if (!CMP.live && prevFix && SMGeo.dist(prevFix[0], prevFix[1], c[0], c[1]) > Math.max(8, acc / 2)) { CMP.h = bearingOf(prevFix, c); CMP.src = 'gps'; paintHeading(); prevFix = c; }
      else if (!prevFix) prevFix = c;
      if (CMP.orient && follow) { map.panTo(c, { animate: true, duration: 0.5 }); return; }
      if (firstFix) { firstFix = false; map.setView(c, Math.max(map.getZoom(), zoomFor(Math.max(25000, acc * 12), c[0])), { animate: true }); toast(pos.coarse ? 'Position approximative (≈ ' + Math.round(acc) + ' m) : sur ordinateur, elle vient du réseau. Sur téléphone, en extérieur, elle sera bien plus précise.' : 'Position trouvée (précision ≈ ' + Math.round(acc) + ' m). Elle se met à jour quand vous bougez.', { level: 'discret' }); }
      else if (follow && !map.getBounds().pad(-0.3).contains(c)) map.panTo(c, { animate: true, duration: 0.6 });      // la carte ne bouge que si le point approche du bord
    }
    function onErr(code) {
      if (code === 'denied') { toast('Position refusée : autorisez la localisation dans votre navigateur.'); stop(); }
      else if (code === 'absent') { toast('La localisation n’est pas disponible sur cet appareil.'); stop(); }
      else if (watchId !== null && firstFix) toast('Je cherche encore votre position… (en extérieur, c’est plus rapide)');
    }
    btn.addEventListener('click', function () {
      if (!navigator.geolocation || !window.SMGeo) { toast('La localisation n’est pas disponible sur cet appareil.'); return; }
      if (watchId !== null) {
        if (follow && !CMP.orient && CMP.live) { setOrient(true); if (dot) map.panTo(dot.getLatLng(), { animate: true }); toast('Carte orientée dans votre direction. Touchez « N » pour remettre le nord en haut.'); return; }
        // 2e appui sans boussole active : on la (re)demande (le toucher permet l'accord sur iPhone) ; sinon on explique pourquoi, sans arrêter le suivi
        if (follow && !CMP.orient && !CMP.why) {
          compassOn().then(function () {
            setTimeout(function () {
              if (CMP.live) { setOrient(true); toast('Carte orientée dans votre direction. Touchez « N » pour remettre le nord en haut.'); }
              else { CMP.why = true; toast(compassWhy(), { kind: 'warn' }); paint(); }
            }, 1200);
          });
          return;
        }
        if (follow) { stop(); toast('Suivi de votre position arrêté.', { level: 'discret' }); return; }
        follow = true; paint(); if (dot) map.panTo(dot.getLatLng(), { animate: true }); return;
      }
      toast('Recherche de votre position…', { level: 'discret' }); firstFix = true; follow = true;
      watchId = SMGeo.subscribe(onFix, onErr);
      compassOn().then(function () {
        paint();
        // sur téléphone, si la boussole reste muette, on le dit tout de suite (capteurs de mouvement désactivés pour le site, accord refusé)
        setTimeout(function () { if (watchId !== null && !CMP.live && isMobile() && !CMP.warned) { CMP.warned = true; toast(compassWhy(), { kind: 'warn', level: 'important' }); } }, 3500);
      });   // (au toucher : l'iPhone demande l'accord pour la boussole)
      paint();
    });
    // un déplacement manuel de la carte (souris ou doigt) libère la carte, mais le point continue de bouger
    map.on('dragstart', function () { if (watchId !== null && follow) { follow = false; paint(); } });
  })();

