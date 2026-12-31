  /* ==== src/app/15-outils-carte.js : outils de ChatGDB sur la carte (relief, météo, cadastre, zones, propositions d'itinéraires) ==== */
  /* Chaque commande fait en un seul appel ce qui demanderait dix clics, et rend des valeurs mesurées. « o » : fonctions du pilotage (16-pilotage-chatgdb.js). */
  function outilsCarte(o) {
    var num = o.num, where = o.where, OPTIONS = [];
    var LIEU = 'lieu (ou coords, ou lat+lon ; sinon le départ de l’itinéraire ou le centre de la carte)';
    function r5(x) { return +(+x).toFixed(5); }
    function ha(m2) { return +(m2 / 1e4).toFixed(2); }
    function ici(p) {
      if (p.lat != null || p.coords || p.query) return where(p);
      var w = S.mode === 'route' && S.route.wps[0], c = map.getCenter(); return Promise.resolve(w ? { lat: w.lat, lon: w.lon, name: w.name || '' } : { lat: c.lat, lon: c.lng, name: '' });
    }
    function listePoints(v, mini) {
      var a = (Array.isArray(v) ? v : []).slice(0, 60); if (a.length < mini) throw new Error('points : au moins ' + mini + ' ([[lat, lon], …] ou noms de lieux)');
      return Promise.all(a.map(function (q) { return typeof q === 'string' ? where({ query: q }) : Array.isArray(q) ? where({ lat: q[0], lon: q[1] }) : where(q || {}); }));
    }
    function jourDe(p) { var d = p.date ? new Date(String(p.date) + 'T12:00:00') : new Date(); if (isNaN(d)) throw new Error('date : AAAA-MM-JJ'); return d; }
    function heureDe(v, def) { if (v == null || v === '') return def; var m = /^(\d{1,2})[:h ]?(\d{2})?$/.exec(String(v).trim()); if (!m || +m[1] > 23 || +(m[2] || 0) > 59) throw new Error('heure : comme 09:00'); return +m[1] + (+(m[2] || 0)) / 60; }

    // ---------- météo ----------
    function meteo(la, lo, d, de, a) {
      if (!window.SMMeteo) return Promise.reject(new Error('météo indisponible'));
      var t0 = new Date(d); t0.setHours(0, 0, 0, 0);
      return SMMeteo.demander(la, lo, +d).then(function (r) {
        if (!r) return { disponible: false, note: 'Pas de prévision au-delà de 15 jours : regarder de nouveau à l’approche de la date.' };
        return new Promise(function (ok) { if (r.autre || r.passe) ok(r); else { r.pret = function () { ok(r); }; setTimeout(function () { ok(r); }, 2500); } });   // second service : sert à dire si la prévision est sûre
      }).then(function (r) {
        if (!r.heures) return r;
        var h = [], pluie = 0, raf = 0, tmin = 99, tmax = -99, orage = false, brouillard = false, note = 2;
        for (var i = Math.floor(de); i <= Math.ceil(a); i++) {
          var t = +t0 + i * 3600000, x = SMMeteo.a(r.heures, t); if (!x) continue;
          var f = SMMeteo.fiabilite(t, Date.now(), x, r.autre && SMMeteo.a(r.autre.heures, t)); if (f) note = Math.min(note, f.note);
          pluie += x.pluie; raf = Math.max(raf, x.raf == null ? x.vent * 1.5 : x.raf); tmin = Math.min(tmin, x.temp); tmax = Math.max(tmax, x.temp); orage = orage || x.orage; brouillard = brouillard || x.vis < 1000;
          h.push({ heure: i % 24 + ' h', ciel: SMMeteo.mots(x, false), temp: Math.round(x.temp), pluie_mm: +x.pluie.toFixed(1), vent_kmh: Math.round(x.vent) });
        }
        if (!h.length) return { disponible: false, note: 'Pas de prévision pour ce jour.' };
        var al = [];
        if (orage) al.push('Orages annoncés : pas de crête, de point haut ni d’arbre isolé ; prévoir un repli.');
        if (raf >= 60) al.push('Rafales à ' + Math.round(raf) + ' km/h : pas de camp ni de jeu en forêt.');
        if (pluie >= 8) al.push('Pluie abondante (' + Math.round(pluie) + ' mm) : sentiers glissants, ruisseaux gonflés, vêtements de rechange.');
        if (tmax >= 30) al.push('Forte chaleur (' + Math.round(tmax) + ' °C) : partir tôt, au moins 2 litres d’eau par personne, ombre à midi.');
        if (tmin <= 0) al.push('Gel (' + Math.round(tmin) + ' °C) : verglas possible, vêtements chauds.');
        if (brouillard) al.push('Brouillard : orientation difficile, garder le groupe serré.');
        return { disponible: true, source: r.source, fiabilite: r.passe ? 'mesures passées' : ['simple tendance', 'moyenne', 'bonne'][note], temp_min: Math.round(tmin), temp_max: Math.round(tmax), pluie_totale_mm: +pluie.toFixed(1), rafales_max_kmh: Math.round(raf),
          heures: h.filter(function (x, i) { return h.length <= 8 || i % 2 === 0; }), alertes: al };
      });
    }

    // ---------- cadastre (Parcellaire Express de l'IGN) ----------
    function wfsParcelles(filtre) {
      return fetchD(GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle&SRSNAME=CRS:84&OUTPUTFORMAT=application/json&COUNT=400&' + filtre)
        .then(function (r) { if (!r.ok) throw new Error('le cadastre de l’IGN ne répond pas (' + r.status + ') : réessayez dans un moment'); return r.json(); })
        .then(function (j) {
          return (j.features || []).filter(function (f) { return f.geometry; }).map(function (f) {
            var q = f.properties, polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
            var rings = polys.map(function (y) { return y[0].map(function (c) { return [c[1], c[0]]; }); }), g = rings.slice().sort(function (a, b) { return G.areaM2(b) - G.areaM2(a); })[0], la = 0, lo = 0;
            g.forEach(function (c) { la += c[0]; lo += c[1]; });
            return { id: q.idu, section: String(q.section || '').replace(/^0/, ''), numero: String(+q.numero || q.numero), commune: q.nom_com, m2: q.contenance || G.areaM2(g), centre: [la / g.length, lo / g.length], rings: rings };
          });
        });
    }
    function autour(la, lo, m) { var a = Math.max(2, m) / 110540, b = Math.max(2, m) / (111320 * Math.cos(la * Math.PI / 180)); return 'BBOX=' + [lo - b, la - a, lo + b, la + a].map(function (x) { return x.toFixed(6); }).join(',') + ',CRS:84'; }
    function parcelles(p, g) {
      var R = Math.max(0, Math.min(1500, +p.rayon_m || 0));
      return wfsParcelles(autour(g.lat, g.lon, R)).then(function (l) {
        return l.filter(function (x) {
          if (x.rings.some(function (r) { return G.dedans([g.lat, g.lon], r); })) return true;
          return R > 0 && G.haversine([g.lat, g.lon], x.centre) <= R;
        });
      });
    }
    function fiche(x) { return { id: x.id, section: x.section, numero: x.numero, commune: x.commune, surface_ha: ha(x.m2), lat: r5(x.centre[0]), lon: r5(x.centre[1]) }; }

    // ---------- lieux et obstacles : BD TOPO de l'IGN (rapide et complète en France) ; OpenStreetMap en complément s'il répond vite ----------
    function topo(couche, b, filtre) {
      var box = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(function (x) { return x.toFixed(5); });
      return fetchD(GP + '/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:' + couche + '&SRSNAME=CRS:84&OUTPUTFORMAT=application/json&COUNT=1000&' +
        (filtre ? 'CQL_FILTER=' + encodeURIComponent('BBOX(' + 'geometrie' + ',' + box.join(',') + ",'CRS:84') AND " + filtre) : 'BBOX=' + box.join(',') + ',CRS:84'))
        .then(function (q) { if (!q.ok) throw new Error('BD TOPO ' + q.status); return q.json(); }).then(function (j) { j.features = j.features || []; return j; });
    }
    function lignesDe(g) { var c = g.coordinates, t = g.type, l = t === 'Point' ? [[c]] : t === 'MultiPoint' || t === 'LineString' ? [c] : t === 'Polygon' || t === 'MultiLineString' ? c : t === 'MultiPolygon' ? [].concat.apply([], c) : []; return l.map(function (a) { return a.map(function (q) { return [q[1], q[0]]; }); }); }
    var SORTES = [[/^(point de vue|panorama|table d.orientation)/i, 'point de vue', 'point_de_vue'], [/^(sommet|pic|col|crête|cirque|rochers?|escarpement|gorge)$/i, '', 'point_de_vue'], [/^(grotte|gouffre)/i, '', 'patrimoine'],
      [/^(monument|vestige|mus[ée]e|[ée]comus|ch[âa]teau|chapelle|tour, donjon|moulin|abbaye|fort|croix|calvaire|dolmen|menhir|ruines)/i, '', 'patrimoine'], [/^([ée]glise|culte chr)/i, 'église ou chapelle', 'patrimoine'], [/^(source|fontaine|lavoir|cascade|point d.eau)/i, '', 'eau'], [/^camping/i, '', 'camping'], [/^(refuge|abri|g[îi]te|aire de détente)/i, '', 'refuge']];
    function lieuxDe(b) {
      var c = [['zone_d_activite_ou_d_interet'], ['detail_orographique'], ['detail_hydrographique'], ['construction_ponctuelle'], ['batiment', "nature IN ('Château','Eglise','Chapelle','Tour, donjon','Moulin à vent')"]], pannes = 0;
      return Promise.all(c.map(function (x) { return topo(x[0], b, x[1]).then(function (j) { return j.features; }, function () { pannes++; return []; }); })).then(function (r) {
        if (pannes === c.length) return null; var out = [];
        [].concat.apply([], r).forEach(function (f) {
          var q = f.properties || {}, nat = String(q.nature || ''), k = SORTES.filter(function (x) { return x[0].test(nat); })[0]; if (!k || !f.geometry || /ruine|détruit/i.test(q.etat_de_l_objet || '') && !/Ch[âa]teau|Chapelle/.test(nat)) return;
          var a = lignesDe(f.geometry)[0]; if (!a) return; var la = 0, lo = 0; a.forEach(function (z) { la += z[0]; lo += z[1]; });
          out.push({ nom: q.toponyme || q.nature_detaillee || '', genre: k[1] || nat.toLowerCase(), type: k[2], lat: r5(la / a.length), lon: r5(lo / a.length) });
        });
        // même lieu décrit deux fois (le bâtiment et la zone) : on garde celui qui a un nom
        return out.sort(function (x, y) { return (y.nom ? 1 : 0) - (x.nom ? 1 : 0); }).filter(function (x, i) { return !out.slice(0, i).some(function (y) { return y.type === x.type && G.haversine([x.lat, x.lon], [y.lat, y.lon]) < 60; }); });
      });
    }
    function presse(pr, ms) { return Promise.race([pr, new Promise(function (ok) { setTimeout(function () { ok(null); }, ms); })]).catch(function () { return null; }); }
    // Obstacles et dangers dans un contour
    function dangersDe(ring) {
      var b = L.latLngBounds(ring), d = {}, pannes = 0, bat = null;
      function sur(f) { return lignesDe(f.geometry).some(function (l) { return l.some(function (q) { return G.dedans(q, ring); }) || G.resample(l, Math.min(60, l.length * 3)).some(function (q) { return G.dedans([q.lat, q.lon], ring); }); }); }
      function noter(genre, f, nom) { var x = d[genre] = d[genre] || { danger: genre, noms: [], lat: 0, lon: 0 }, l = lignesDe(f.geometry)[0]; if (!x.lat) { var m = l.filter(function (q) { return G.dedans(q, ring); })[0] || l[0]; x.lat = r5(m[0]); x.lon = r5(m[1]); } if (nom && x.noms.indexOf(nom) < 0 && x.noms.length < 6) x.noms.push(nom); }
      var L1 = [['troncon_de_route', "importance IN ('1','2','3','4')", function (q) { return (+q.importance <= 2 ? 'grande route' : +q.importance === 3 ? 'route départementale fréquentée' : 'route locale'); }, function (q) { return q.cpx_numero || q.nom_voie_ban_gauche; }],
        ['troncon_de_voie_ferree', null, function () { return 'voie ferrée'; }], ['surface_hydrographique', null, function (q) { return /écoulement/i.test(q.nature) || /Ecoulement/.test(q.nature) ? 'cours d’eau large' : 'plan d’eau (' + String(q.nature).toLowerCase() + ')'; }, function (q) { return q.cpx_toponyme_de_plan_d_eau || q.cpx_toponyme || q.toponyme; }],
        ['ligne_electrique', null, function () { return 'ligne électrique'; }], ['ligne_orographique', null, function (q) { return String(q.nature).toLowerCase(); }], ['detail_orographique', "nature IN ('Grotte','Gouffre','Escarpement','Rochers')", function (q) { return String(q.nature).toLowerCase(); }, function (q) { return q.toponyme; }],
        ['zone_d_activite_ou_d_interet', "nature IN ('Carrière','Mine','Champ de tir','Enceinte militaire','Zone industrielle','Déchèterie')", function (q) { return String(q.nature).toLowerCase(); }, function (q) { return q.toponyme; }]];
      // à côté de la zone : le danger le plus proche de chaque genre, à moins de 150 m (la clôture d'un jeu se franchit vite)
      var large = L.latLngBounds([b.getSouth() - 0.0014, b.getWest() - 0.0021], [b.getNorth() + 0.0014, b.getEast() + 0.0021]), tour = G.resample(ring.concat([ring[0]]), 160).map(function (q) { return [q.lat, q.lon]; }), pres = {};
      function autour(genre, f, nom) { var m = ecart(f.geometry, tour); if (m <= 150 && (!pres[genre] || m < pres[genre].distance_m)) pres[genre] = { danger: genre, nom: nom || undefined, distance_m: Math.round(m) }; }
      return Promise.all(L1.map(function (x) { return topo(x[0], large, x[1]).then(function (j) { j.features.forEach(function (f) { if (!f.geometry) return; var q = f.properties || {}, n = x[3] && x[3](q); if (sur(f)) noter(x[2](q), f, n); else autour(x[2](q), f, n); }); }, function () { pannes++; }); })
        .concat(topo('batiment', large).then(function (j) { bat = 0; j.features.forEach(function (f) { if (!f.geometry) return; if (G.dedans(lignesDe(f.geometry)[0][0], ring)) bat++; else autour('bâtiment', f, ''); }); }, function () { pannes++; }))).then(function () {
        return { liste: Object.keys(d).map(function (k) { return d[k]; }), pres: Object.keys(pres).filter(function (k) { return !d[k]; }).map(function (k) { return pres[k]; }).sort(function (x, y) { return x.distance_m - y.distance_m; }), batiments: bat, pannes: pannes };
      });
    }
    // Plus petite distance (m) entre un objet et une suite de points serrés
    function ecart(geom, pts) {
      var best = Infinity; lignesDe(geom).forEach(function (l) {
        for (var i = 1; i < l.length; i++) { var k = Math.cos(l[i][0] * Math.PI / 180) * 111320, ax = l[i - 1][1] * k, ay = l[i - 1][0] * 110540, dx = l[i][1] * k - ax, dy = l[i][0] * 110540 - ay, n = dx * dx + dy * dy || 1;
          for (var j = 0; j < pts.length; j++) { var px = pts[j][1] * k - ax, py = pts[j][0] * 110540 - ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / n)), e = Math.hypot(px - t * dx, py - t * dy); if (e < best) best = e; } }
      }); return best;
    }
    // Distance de chaque parcelle à la route ouverte aux voitures et à l'eau les plus proches
    function situer(l) {
      if (!l.length) return Promise.resolve(l);
      var b = L.latLngBounds([].concat.apply([], l.map(function (x) { return [].concat.apply([], x.rings); }))), large = L.latLngBounds([b.getSouth() - 0.0027, b.getWest() - 0.004], [b.getNorth() + 0.0027, b.getEast() + 0.004]);
      return Promise.all([topo('troncon_de_route', large, "importance IN ('1','2','3','4')").catch(function () { return null; }), topo('surface_hydrographique', large).catch(function () { return null; })]).then(function (r) {
        l.forEach(function (x) { var t = G.resample(x.rings[0], 50).map(function (q) { return [q.lat, q.lon]; });
          ['route_m', 'eau_m'].forEach(function (c, i) { if (!r[i]) return; var m = Infinity; r[i].features.forEach(function (f) { if (f.geometry) m = Math.min(m, lignesDe(f.geometry)[0].some(function (q) { return G.dedans(q, x.rings[0]); }) ? 0 : ecart(f.geometry, t)); }); x[c] = m > 250 ? 'plus de 250' : Math.round(m); }); });
        return l; });
    }

    // ---------- zones ----------
    function poserZone(ring, p, nom) {
      if (!SM.game || !SM.game.addProg) throw new Error('grand jeu indisponible');
      var l = ring.slice(); if (l.length > 1 && G.haversine(l[0], l[l.length - 1]) < 0.5) l.pop();
      for (var tol = 1.5; l.length > 180; tol *= 1.6) l = G.simplifie(l, tol);
      var z = SM.game.addProg({ type: 'zone', points: l, nom: p.nom || nom, couleur: p.couleur || '#c9a227' });
      if (p.cadrer !== false) map.fitBounds(L.latLngBounds(l), { padding: [40, 40], maxZoom: 17, animate: false });
      return { id: z.id, nom: p.nom || nom, surface_ha: ha(G.areaM2(l)), perimetre_km: +(G.pathLength(l.concat([l[0]])) / 1000).toFixed(2), sommets: l.length };
    }
    function forme(id) {
      var a = (S.game && S.game.shapes || []).filter(function (x) { return x.kind === 'polygon' || x.kind === 'rect' || x.kind === 'circle'; });
      if (/^(last|derni[eè]re?|undefined|null)$/i.test(String(id))) id = null;
      var s = id ? a.filter(function (x) { return String(x.id) === String(id); })[0] : a[a.length - 1]; if (!s) throw new Error(id ? 'zone introuvable : ' + id : 'aucune zone tracée : game.zone_chemins, game.zone_cadastre ou game.add d’abord');
      if (s.kind === 'polygon') return { nom: s.name || '', ring: s.pts };
      if (s.kind === 'rect') return { nom: s.name || '', ring: [s.pts[0], [s.pts[0][0], s.pts[1][1]], s.pts[1], [s.pts[1][0], s.pts[0][1]]] };
      var r = []; for (var k = 0; k < 36; k++) { var q = G.destination(s.pts[0], k * 10, s.r); r.push(Array.isArray(q) ? q : [q.lat, q.lon]); } return { nom: s.name || '', ring: r };
    }
    function examiner(z) {
      var b = L.latLngBounds(z.ring), pts = [], n = 9;
      for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) { var q = [b.getSouth() + (b.getNorth() - b.getSouth()) * i / n, b.getWest() + (b.getEast() - b.getWest()) * j / n]; if (G.dedans(q, z.ring)) pts.push({ lat: q[0], lon: q[1] }); }
      z.ring.forEach(function (q, i) { if (i % Math.ceil(z.ring.length / 20) === 0) pts.push({ lat: q[0], lon: q[1] }); });
      return Promise.all([fetchElev(pts).catch(function () { return null; }), dangersDe(z.ring)]).then(function (r) {
        var z0 = (r[0] || []).filter(function (v) { return v != null && v > -500; });
        var per = G.pathLength(z.ring.concat([z.ring[0]]));
        return { nom: z.nom, surface_ha: ha(G.areaM2(z.ring)), perimetre_km: +(per / 1000).toFixed(2), tour_a_pied_min: Math.round(per / 70), largeur_max_m: Math.round(G.haversine([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()])),
          altitude_min_m: z0.length ? Math.round(Math.min.apply(null, z0)) : null, altitude_max_m: z0.length ? Math.round(Math.max.apply(null, z0)) : null,
          dangers: r[1].liste, a_moins_de_150_m: r[1].pres, batiments: r[1].batiments, controle: r[1].pannes ? 'INCOMPLET : ' + r[1].pannes + ' contrôle(s) sur 8 sans réponse, recommencez' : 'complet (BD TOPO de l’IGN)',
          a_verifier: 'Accord des propriétaires et de la mairie, jours de chasse, limites visibles sur le terrain. La carte ne montre pas tout : reconnaissance à pied obligatoire.' };
      });
    }

    // ---------- propositions d'itinéraires ----------
    function calculer(pts) {   // un seul appel au service pour tout le parcours
      var f = function (q) { return q[1].toFixed(6) + ',' + q[0].toFixed(6); };
      var url = GP + '/navigation/itineraire?resource=bdtopo-valhalla&profile=pedestrian&optimization=shortest&start=' + f(pts[0]) + '&end=' + f(pts[pts.length - 1]) + (pts.length > 2 ? '&intermediates=' + encodeURIComponent(pts.slice(1, -1).map(f).join('|')) : '') +
        '&constraints=' + encodeURIComponent(CST_TUN) + '&geometryFormat=geojson&getSteps=false&getBbox=false&crs=EPSG:4326&timeUnit=second&distanceUnit=meter';
      return new Promise(function (ok) {
        runLeg(function () {
          return fetchD(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { ok(j && j.geometry ? { pts: pts, dist: j.distance, line: j.geometry.coordinates.map(function (q) { return [q[1], q[0]]; }) } : null); }).catch(function () { ok(null); });
        });
      });
    }
    function sansEpines(line) {   // enlève les petits allers-retours vers un point posé à côté du chemin
      var p = []; line.forEach(function (q) { while (p.length > 1 && G.haversine(p[p.length - 2], q) < 1) p.pop(); if (!p.length || G.haversine(p[p.length - 1], q) > 0.3) p.push(q); });
      while (p.length > 4 && G.haversine(p[0], p[p.length - 1]) < 1 && G.haversine(p[1], p[p.length - 2]) < 1) { p.shift(); p.pop(); }
      return p;
    }
    function redite(line) {   // part du parcours faite deux fois (aller-retour sur le même chemin)
      var a = G.resample(line, 160), n = a.length, k = 0;
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (Math.abs(a[i].d - a[j].d) > 250 && Math.min(i, n - 1 - j) + Math.min(j, n - 1 - i) > 4 && G.haversine([a[i].lat, a[i].lon], [a[j].lat, a[j].lon]) < 18) { k++; break; }
      return k / n;
    }
    function dest(a, cap, d) { var q = G.destination(a, (cap + 360) % 360, d); return Array.isArray(q) ? q : [q.lat, q.lon]; }
    function proposer(p) {
      var L0 = p.distance_km == null ? null : Math.max(1, Math.min(45, num(p.distance_km, 'distance_km'))) * 1000, dmax = p.denivele_max_m == null ? Infinity : num(p.denivele_max_m, 'denivele_max_m');
      var par = Array.isArray(p.passer_par) ? p.passer_par.slice(0, 6) : [];
      return Promise.all([ici({ query: p.depart, lat: p.lat, lon: p.lon, coords: p.coords }), p.arrivee ? where({ query: p.arrivee }) : null, par.length ? listePoints(par, 1) : []]).then(function (r) {
        var A = [r[0].lat, r[0].lon], B = r[1] ? [r[1].lat, r[1].lon] : A, V = r[2].map(function (q) { return [q.lat, q.lon]; }), boucle = !r[1], essais;
        if (V.length) essais = [[A].concat(V, [B])];
        else if (boucle) {
          if (!L0) throw new Error('distance_km : la longueur voulue pour la boucle');
          essais = [0, 60, 120, 180, 240, 300].map(function (c) { return cercle(A, c + 20, L0 / 1.3); });
        } else {
          var D = G.haversine(A, B), cap = G.bearing(A, B), m = dest(A, cap, D / 2), h = L0 && L0 > D * 1.25 ? Math.sqrt(Math.pow(L0 / 1.25, 2) - D * D) / 2 : D * 0.22;
          essais = [[A, B], [A, dest(m, cap + 90, h), B], [A, dest(m, cap - 90, h), B]];
        }
        return Promise.all(essais.map(calculer)).then(function (res) {
          var ok = res.map(function (x, i) { if (x) x.cap = i * 60 + 20; return x; }).filter(Boolean); if (!ok.length) throw new Error('aucun chemin trouvé autour de ce départ : essayez un lieu plus proche des sentiers');
          if (!boucle || V.length) return ok;
          // seconde passe : les boucles trop longues ou trop courtes sont redessinées à la bonne taille
          return Promise.all(ok.map(function (x) { return Math.abs(x.dist - L0) / L0 < 0.07 ? x : calculer(cercle(A, x.cap, L0 / 1.3 * Math.max(0.45, Math.min(1.9, L0 / x.dist)))).then(function (y) { return y && Math.abs(y.dist - L0) < Math.abs(x.dist - L0) ? y : x; }); }));
        });
      }).then(function (l) {
        return Promise.all(l.map(function (x) { return profileFor(x.line).then(function (pr) { x.pr = pr; return x; }, function () { return x; }); }));
      }).then(function (l) {
        l.forEach(function (x) { x.redite = redite(x.line); x.note = (L0 ? Math.abs(x.dist - L0) / L0 * 3 : 0) + x.redite * 2 + (x.pr && x.pr.asc > dmax ? 2 + (x.pr.asc - dmax) / 200 : 0); });
        OPTIONS = l.sort(function (a, b) { return a.note - b.note; }).slice(0, 3); OPTIONS.boucle = !p.arrivee;
        var bb = L.latLngBounds([]); OPTIONS.forEach(function (x) { bb.extend(L.latLngBounds(x.line)); });
        return Promise.all([lieuxDe(bb.pad(0.02)), presse(o.grAsk('[out:json][timeout:8];nwr["tourism"="viewpoint"](' + [bb.getSouth(), bb.getWest(), bb.getNorth(), bb.getEast()].map(r5).join(',') + ');out center 60;'), 5000)]);
      }).then(function (r) {
        var j = r[0], tous = (j || []).concat(((r[1] && r[1].elements) || []).map(function (e) { var c = e.center || e; return { nom: (e.tags || {}).name || '', genre: 'point de vue', lat: c.lat, lon: c.lon }; }));
        var out = OPTIONS.map(function (x, i) {
          var pr = x.pr, vu = {}, a = G.resample(x.line, 200), poi = tous.map(function (e) {
            var bd = 1e9, km = 0; a.forEach(function (q) { var d = G.haversine([q.lat, q.lon], [e.lat, e.lon]); if (d < bd) { bd = d; km = q.d; } });
            var k = (e.nom || e.genre) + Math.round(km / 500); if (bd > 260 || vu[k]) return null; vu[k] = 1;
            return { km: +(km / 1000).toFixed(1), nom: e.nom, genre: e.genre, ecart_m: Math.round(bd), lat: r5(e.lat), lon: r5(e.lon) };
          }).filter(Boolean).sort(function (u, v) { return u.km - v.km; }).slice(0, 18);
          return { choix: i + 1, distance_km: +(x.dist / 1000).toFixed(1), denivele_positif_m: pr ? Math.round(pr.asc) : null, denivele_negatif_m: pr ? Math.round(pr.desc) : null, altitude_max_m: pr ? Math.round(pr.max) : null, duree_marche: G.fmtDur(walkSecs(pr, x.dist)),
            chemin_fait_deux_fois_pct: Math.round(x.redite * 100), respecte_denivele: !pr || pr.asc <= dmax, lieux: poi };
        });
        var fin = { options: out, lieux_verifies: !!j, suite: 'route.choose {choix} pose une option. Compare distance, dénivelé et lieux avant de conclure.' };
        return p.poser === false || p.poser === 'false' ? fin : poser(1).then(function (q) { fin.pose = q; return fin; });
      });
    }
    function cercle(A, cap, tour) { var r = tour / (2 * Math.PI), c = dest(A, cap, r); return [A, dest(c, cap + 180 + 90, r), dest(c, cap, r), dest(c, cap + 180 - 90, r), A]; }
    function poser(n) {
      var x = OPTIONS[n - 1]; if (!x) throw new Error('choix : un numéro donné par route.propose');
      o.needRoute(); ensureVisible('route'); select(null);
      var w = x.pts.map(function (q) { return { lat: q[0], lon: q[1] }; }); if (OPTIONS.boucle) w.pop();
      S.route.loop = OPTIONS.boucle; S.route.wps = w; syncRouteUi(); renderRouteMarkers(); computeRoute(); persist(); fillPlaces(S.route);
      map.fitBounds(L.latLngBounds(x.line), { padding: [40, 40], animate: false });
      return o.settle().then(function (i) { return { choix: n, distance_km: i.calcul ? +(i.calcul.distance_m / 1000).toFixed(2) : null, points: i.points.length, etat: i.etat }; });
    }
    // Passages les plus raides, mesurés sur 100 m
    function raides(pr) {
      var a = pr && pr.pts || [], l = [];
      for (var i = 0, j = 0; i < a.length; i++) { while (j < a.length - 1 && a[j].d - a[i].d < 100) j++; var d = a[j].d - a[i].d; if (d < 60) break; var s = (a[j].z - a[i].z) / d * 100; if (Math.abs(s) >= 15) { var u = l[l.length - 1], km = +(a[i].d / 1000).toFixed(1); if (u && km - u.jusqua_km <= 0.2 && (u.pente_pct > 0) === (s > 0)) { u.jusqua_km = km; if (Math.abs(s) > Math.abs(u.pente_pct)) u.pente_pct = Math.round(s); } else l.push({ de_km: km, jusqua_km: km, pente_pct: Math.round(s) }); } }
      return l.sort(function (x, y) { return Math.abs(y.pente_pct) - Math.abs(x.pente_pct); }).slice(0, 5);
    }
    return { meteo: meteo, raides: raides, lieuxDe: lieuxDe, presse: presse, cmds: [
      { id: 'route.propose', label: 'Proposer jusqu’à 3 itinéraires mesurés (boucle ou aller) selon la distance et le dénivelé voulus, avec les lieux intéressants sur le parcours ; pose le meilleur', location: 'Itinéraire',
        params: { depart: LIEU, arrivee: 'lieu (absent : boucle)', distance_km: 'longueur voulue (obligatoire pour une boucle)', denivele_max_m: 'montée totale à ne pas dépasser (facultatif)', passer_par: '[lieux ou [lat, lon]] à relier dans cet ordre (facultatif)', poser: 'true (défaut) | false' }, run: proposer },
      { id: 'route.choose', label: 'Poser une autre des options données par route.propose', location: 'Itinéraire', params: { choix: '1 à 3' }, run: function (p) { return poser(Math.round(num(p.choix, 'choix'))); } },
      { id: 'info.weather', label: 'Météo d’un lieu et d’un jour, heure par heure, avec fiabilité et alertes (orage, vent, chaleur, gel)', location: 'Jeu', params: { query: LIEU, date: 'AAAA-MM-JJ (aujourd’hui par défaut)', de: 'heure (défaut 08:00)', a: 'heure (défaut 20:00)' },
        run: function (p) { var d = jourDe(p), de = heureDe(p.de, 8), a = heureDe(p.a, 20); return ici(p).then(function (g) { return meteo(g.lat, g.lon, d, de, a).then(function (m) { m.lieu = g.name || r5(g.lat) + ', ' + r5(g.lon); return m; }); }); } },
      { id: 'info.elevation', label: 'Altitude d’un ou plusieurs points (IGN)', location: 'Jeu', params: { points: '[[lat, lon] ou lieux] (sinon query)', query: LIEU },
        run: function (p) { return (p.points ? listePoints(p.points, 1) : ici(p).then(function (g) { return [g]; })).then(function (l) { return fetchElev(l).then(function (z) { return l.map(function (q, i) { return { nom: q.name || '', lat: r5(q.lat), lon: r5(q.lon), altitude_m: z[i] == null || z[i] < -500 ? null : Math.round(z[i]) }; }); }); }); } },
      { id: 'info.cadastre', label: 'Parcelles du cadastre à un endroit ou autour : commune, section, numéro, surface', location: 'Jeu', params: { query: LIEU, rayon_m: '0 (la parcelle du point, défaut) à 1500', surface_min_ha: 'facultatif', surface_max_ha: 'facultatif' },
        run: function (p) { return ici(p).then(function (g) { return parcelles(p, g).then(function (l) { var m = (+p.surface_min_ha || 0) * 1e4, k = l.filter(function (x) { return x.m2 >= m && (!+p.surface_max_ha || x.m2 <= p.surface_max_ha * 1e4); }).sort(function (a, b) { return b.m2 - a.m2; }); if (!S.ov.cadastre) PILOT.execute('map.layers', { afficher: 'cadastre' });
          return situer(k.slice(0, 25)).then(function () { return { nombre: k.length, surface_totale_ha: ha(k.reduce(function (s, x) { return s + x.m2; }, 0)), parcelles: k.slice(0, 25).map(function (x) { return Object.assign(fiche(x), { route_m: x.route_m, eau_m: x.eau_m }); }), note: 'route_m et eau_m : distance à la route ouverte aux voitures et à l’étendue d’eau ou au cours d’eau large les plus proches (petits ruisseaux non comptés). Le cadastre public ne donne pas le nom du propriétaire : le demander à la mairie avec la commune, la section et le numéro.' }; }); }); }); } },
      { id: 'game.zone_cadastre', label: 'Tracer une zone de grand jeu sur les limites exactes de parcelles du cadastre, réunies en un seul contour', location: 'Jeu', params: { parcelles: '[identifiants donnés par info.cadastre]', nom: 'texte', couleur: '#rrggbb (facultatif)' },
        run: function (p) {
          var ids = [].concat(p.parcelles || []).map(String).filter(function (x) { return /^[0-9A-Z]{14}$/.test(x); }).slice(0, 60); if (!ids.length) throw new Error('parcelles : les « id » donnés par info.cadastre');
          return wfsParcelles('CQL_FILTER=' + encodeURIComponent("idu IN ('" + ids.join("','") + "')")).then(function (l) {
            if (!l.length) throw new Error('parcelles introuvables');
            var rings = []; l.forEach(function (x) { rings = rings.concat(x.rings); });
            var c = G.reunir(rings), z = c.map(function (r, i) { return poserZone(r, Object.assign({}, p, { cadrer: false }), (p.nom || 'Zone de jeu') + (c.length > 1 ? ' ' + (i + 1) : '')); });
            map.fitBounds(L.latLngBounds([].concat.apply([], rings)), { padding: [40, 40], maxZoom: 17, animate: false });
            return { zones: z, parcelles: l.length, surface_cadastrale_ha: ha(l.reduce(function (s, x) { return s + x.m2; }, 0)), note: c.length > 1 ? 'Ces parcelles ne se touchent pas toutes : ' + c.length + ' zones séparées, à contrôler une par une (id).' : 'Parcelles réunies en un seul contour.', suite: 'game.zone_check mesure la zone et cherche les dangers.' };
          });
        } },
      { id: 'game.zone_chemins', label: 'Tracer une zone de grand jeu délimitée par les vrais chemins entre les points donnés (limites visibles sur le terrain)', location: 'Jeu', params: { points: '[[lat, lon] ou lieux], 3 ou plus, dans l’ordre du tour', nom: 'texte', couleur: '#rrggbb (facultatif)' },
        run: function (p) {
          return listePoints(p.points, 3).then(function (l) {
            var q = l.map(function (x) { return [x.lat, x.lon]; }); return calculer(q.concat([q[0]])).then(function (r) { if (!r) throw new Error('pas de chemin entre ces points : rapprochez-les des sentiers, ou tracez la zone avec game.add (type zone)');
              var l2 = sansEpines(r.line), t = l2.length > 4 ? redite(l2) : 1; if (t > 0.5) throw new Error('pas de vrai tour par les chemins entre ces points : écartez-les ou posez-les sur des carrefours (map.base plan ou scan25 pour les voir), sinon game.add type zone'); var z = poserZone(G.simplifie(l2, 1.5), p, 'Zone de jeu'); z.note = t > 0.15 ? 'Le tour passe deux fois au même endroit (' + Math.round(t * 100) + ' %) : déplacez un point vers un carrefour.' : 'Limites posées sur des chemins existants.'; z.suite = 'game.zone_check mesure la zone et cherche les dangers.'; return z; });
          });
        } },
      { id: 'game.zone_check', label: 'Contrôler une zone de jeu : surface, périmètre, relief, dangers (routes, voies ferrées, eau, falaises, carrières), bâtiments', location: 'Jeu', params: { id: 'identifiant de la zone (sinon la dernière tracée)', points: '[[lat, lon], …] (facultatif, à la place de id)' },
        run: function (p) { return Array.isArray(p.points) && p.points.length > 2 ? listePoints(p.points, 3).then(function (l) { return examiner({ nom: '', ring: l.map(function (q) { return [q.lat, q.lon]; }) }); }) : examiner(forme(p.id)); } }
    ] };
  }
