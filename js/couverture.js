'use strict';
/* Réseau mobile : combien d'opérateurs captent ici, et où sont les antennes.
   Les images viennent des cartes officielles de l'Arcep, préparées chaque trimestre par scripts/couverture.py (GitHub Actions) et publiées avec le site,
   dans couverture/ : un octet par carré, deux bits par opérateur (0 rien, 1 limitée, 2 bonne, 3 très bonne). Ici, on choisit seulement les couleurs. */
(function () {
  var OPS = ['Orange', 'SFR', 'Bouygues', 'Free'], T = 512, ZMAX = 11, ZMIN = 5, ZANT = 13;
  var LOCAL = /^https?:\/\/(localhost|127\.)/.test(location.href), BASE = /\/ScoutMap\//.test(location.pathname) || LOCAL ? 'couverture/' : 'https://fsggb.github.io/ScoutMap/couverture/';
  // Tout est coloré, pour lire la carte sans rien toucher : du rouge (rien) au vert (les quatre captent bien, même à l'intérieur par endroits).
  // Un vert tirant sur le bleu : il ne se confond pas avec les forêts du plan et du SCAN 25.
  var NOMBRE = [[170, 0, 60, 170], [245, 75, 35, 155], [255, 155, 30, 145], [255, 225, 50, 140], [185, 245, 110, 135], [40, 225, 180, 130]];
  var UN = [NOMBRE[0], NOMBRE[2], NOMBRE[4], NOMBRE[5]];
  var NIVEAU = ['ne capte pas', 'capte dehors, faiblement', 'capte dehors, parfois à l’intérieur', 'capte bien, même à l’intérieur'];
  var choix = -1, version = null, memoire = new Map(), cases = new Map();
  try { choix = Math.max(-1, Math.min(3, parseInt(localStorage.getItem('scoutmap.operateur') || '-1', 10))); } catch (e) { /* réglage non gardé */ }

  function infos() {   // le trimestre des données : dans l'adresse des images, il fait oublier les anciennes
    return version || (version = fetch(BASE + 'version.json').then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).catch(function (e) { version = null; throw e; }));
  }
  function garder(m, k, max, faire) {
    var p = m.get(k); if (p) { m.delete(k); m.set(k, p); return p; }
    p = faire(); m.set(k, p); p.catch(function () { m.delete(k); }); if (m.size > max) m.delete(m.keys().next().value); return p;
  }
  function octets(z, x, y) {   // une image de 512 points : { code, dedans }, ou null hors de France
    return garder(memoire, z + '/' + x + '/' + y, 24, function () {
      return infos().then(function (v) { return fetch(BASE + z + '/' + x + '/' + y + '.png?t=' + v.trimestre); }).then(function (r) {
        if (r.status === 404) return null; if (!r.ok) throw new Error('http ' + r.status);
        return r.blob().then(function (b) { return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }).then(function (i) {
          if (i.width !== T) throw new Error('hors connexion');   // image vide donnée par sw.js sans réseau
          var c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = T; g.drawImage(i, 0, 0);
          var d = g.getImageData(0, 0, T, T).data, o = new Uint8Array(T * T), a = new Uint8Array(T * T); for (var k = 0; k < o.length; k++) { o[k] = d[4 * k]; a[k] = d[4 * k + 3] > 127 ? 1 : 0; }
          return { code: o, dedans: a };
        });
      });
    });
  }
  function combien(c) { return (c & 3 ? 1 : 0) + (c & 12 ? 1 : 0) + (c & 48 ? 1 : 0) + (c & 192 ? 1 : 0); }
  function couleur(c) { return choix < 0 ? NOMBRE[combien(c) + ((c & 170) === 170 ? 1 : 0)] : UN[(c >> (2 * choix)) & 3]; }

  // ---------- Antennes ----------
  function caseDe(la, lo) {
    return garder(cases, la + '_' + lo, 30, function () {
      return infos().then(function (v) { return fetch(BASE + 'antennes/' + la + '_' + lo + '.json?t=' + v.sites); }).then(function (r) { if (r.status === 404) return []; if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
    });
  }
  function antennes(s, o, n, e) {
    var l = []; for (var a = Math.floor(s); a <= Math.floor(n); a++) for (var b = Math.floor(o); b <= Math.floor(e); b++) l.push(caseDe(a, b));
    return Promise.all(l).then(function (t) { return [].concat.apply([], t).filter(function (p) { return p[0] >= s && p[0] <= n && p[1] >= o && p[1] <= e; }); });
  }
  function lonDe(x, z) { return x / Math.pow(2, z) * 360 - 180; }
  function latDe(y, z) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * y / Math.pow(2, z)))) * 180 / Math.PI; }
  function mat(g, x, y, k, cinq) {   // un pylône et ses ondes ; ondes bleues : 5G
    function trait(c, w) { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); g.moveTo(x - 4 * k, y + 9 * k); g.lineTo(x, y - 3 * k); g.lineTo(x + 4 * k, y + 9 * k); g.moveTo(x - 2.4 * k, y + 4.5 * k); g.lineTo(x + 2.4 * k, y + 4.5 * k); g.stroke(); }
    function ondes(c, w) { g.strokeStyle = c; g.lineWidth = w * k; [4.2, 7.6].forEach(function (r) { [0, Math.PI].forEach(function (a) { g.beginPath(); g.arc(x, y - 3 * k, r * k, a - 0.75, a + 0.75); g.stroke(); }); }); }
    g.lineCap = g.lineJoin = 'round'; trait('#fff', 4.6); ondes('#fff', 4.6); trait('#00005f', 1.9); ondes(cinq ? '#0a84ff' : '#00005f', 1.7);
  }

  // Une tuile dessinée pour la carte, à plat comme en 3D
  function tuile(z, x, y) {
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
    var zs = Math.max(ZMIN, Math.min(ZMAX, z - 1)), k = Math.pow(2, z - zs); if (z < ZMIN) return Promise.resolve(c);
    var fond = octets(zs, Math.floor(x / k), Math.floor(y / k)).then(function (o) {
      if (!o) return; var pas = T / k / 256, x0 = (x % k) * T / k, y0 = (y % k) * T / k, im = g.createImageData(256, 256), d = im.data;
      for (var j = 0; j < 256; j++) for (var i = 0; i < 256; i++) {
        var q = Math.floor(y0 + j * pas) * T + Math.floor(x0 + i * pas); if (!o.dedans[q]) continue;
        var t = couleur(o.code[q]), p = 4 * (j * 256 + i); d[p] = t[0]; d[p + 1] = t[1]; d[p + 2] = t[2]; d[p + 3] = t[3];
      }
      g.putImageData(im, 0, 0);
    });
    if (z < ZANT) return fond.then(function () { return c; });
    var m = 0.12, voisines = antennes(latDe(y + 1 + m, z), lonDe(x - m, z), latDe(y - m, z), lonDe(x + 1 + m, z)).catch(function () { return []; });
    return fond.then(function () { return voisines; }).then(function (l) {
      var N = Math.pow(2, z), gros = (window.devicePixelRatio || 1) < 1.25 ? 1 : 1.7;
      l.forEach(function (p) {
        if (choix >= 0 && !((p[2] | p[3]) & (1 << choix))) return;
        var r = p[0] * Math.PI / 180; mat(g, ((p[1] + 180) / 360 * N - x) * 256, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * N - y) * 256, gros, choix < 0 ? p[3] : p[3] & (1 << choix));
      });
      return c;
    });
  }

  // ---------- Toucher la carte : qui capte ici ? ----------
  function ici(lat, lon) {
    var N = Math.pow(2, ZMAX), r = lat * Math.PI / 180, X = (lon + 180) / 360 * N, Y = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * N, x = Math.floor(X), y = Math.floor(Y), kx = 111320 * Math.cos(r);
    var pres = function (d) {   // antennes à moins de d degrés, la plus proche de chaque opérateur
      return antennes(lat - d, lon - d * 1.4, lat + d, lon + d * 1.4).then(function (l) {
        return OPS.map(function (_, i) {
          var b = [null, null]; l.forEach(function (p) { var e = Math.hypot((p[1] - lon) * kx, (p[0] - lat) * 111320); [2, 3].forEach(function (c, n) { if (p[c] & (1 << i) && (!b[n] || e < b[n].dist)) b[n] = { dist: e, cap: (Math.atan2((p[1] - lon) * kx, (p[0] - lat) * 111320) * 180 / Math.PI + 360) % 360 }; }); });
          return { antenne: b[0], cinq: b[1] };
        });
      });
    };
    return Promise.all([octets(ZMAX, x, y), pres(0.25).catch(function () { return []; }), infos()]).then(function (t) {
      var q = Math.floor((Y - y) * T) * T + Math.floor((X - x) * T), o = t[0]; if (!o || !o.dedans[q]) return null;
      return { trimestre: t[2].trimestre, ops: OPS.map(function (nom, i) { return Object.assign({ nom: nom, niveau: (o.code[q] >> (2 * i)) & 3 }, t[1][i] || {}); }) };
    });
  }
  function km(d) { return d < 950 ? Math.round(d / 50) * 50 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'; }
  function vers(c) { return ['au nord', 'au nord-est', 'à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest'][Math.round(c / 45) % 8]; }
  function trimestre(t) { var m = /^(\d{4})_T([1-4])$/.exec(t); return m ? ['mars', 'juin', 'septembre', 'décembre'][m[2] - 1] + ' ' + m[1] : t; }
  function fiche(i) {
    if (!i) return '<div class="pp rm"><b>Réseau mobile</b><p>Les cartes de réseau ne couvrent que la France métropolitaine.</p></div>';
    var n = i.ops.filter(function (o) { return o.niveau; }).length;
    return '<div class="pp rm"><b>' + (n === 4 ? 'Tous les opérateurs captent' : n ? n + ' opérateur' + (n > 1 ? 's' : '') + ' sur 4 capte' + (n > 1 ? 'nt' : '') : 'Aucun opérateur ne capte') + '</b>' +
      (n ? '' : '<p class="rm-alerte">Même le 112 ne passe sans doute pas ici.</p>') + (n && n < 4 ? '<small>En cas d’urgence, le 112 peut passer par un autre opérateur que le vôtre.</small>' : '') +
      i.ops.map(function (o) {
        var a = o.antenne, c = o.cinq;
        return '<div class="rm-op"><i class="rm-n rm-' + o.niveau + '"></i><span><b>' + o.nom + '</b> ' + NIVEAU[o.niveau] + (a ? '<small>Antenne à ' + km(a.dist) + ' ' + vers(a.cap) + (c ? (c.dist < a.dist + 30 ? ', avec 5G' : ' ; 5G à ' + km(c.dist)) : '') + '</small>' : '') + '</span></div>';
      }).join('') + '<small>Calcul des opérateurs, publié par l’Arcep (' + trimestre(i.trimestre) + '). À vérifier sur place, surtout en fond de vallée.</small></div>';
  }
  function toucher(ll) {
    var map = SM.map, p = L.popup({ closeButton: true, offset: [0, -4], maxWidth: 255, minWidth: 220 }).setLatLng(ll).setContent('<div class="pp rm"><b>Réseau mobile</b><p>Recherche…</p></div>').openOn(map);
    return ici(ll.lat, ll.lng).then(fiche, function () { return '<div class="pp rm"><b>Réseau mobile</b><p>Données indisponibles sans connexion.</p></div>'; }).then(function (h) { p.setContent(h); });
  }

  // ---------- Légende et choix de l'opérateur, sous la liste des informations ----------
  function rgba(c) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (c[3] / 255).toFixed(2) + ')'; }
  function panneau(actif) {
    var el = document.getElementById('rm-legende'); if (!el) return; el.hidden = !actif; if (!actif) return;
    var l = choix < 0 ? ['Aucun', '1 opérateur', '2', '3', 'Les 4', 'Les 4, bien'] : ['Rien', 'Limité', 'Bon', 'Très bon'], c = choix < 0 ? NOMBRE : UN;
    el.innerHTML = '<div class="rm-choix" role="group" aria-label="Opérateur">' + ['Tous'].concat(OPS).map(function (n, i) { return '<button type="button" data-op="' + (i - 1) + '" aria-pressed="' + (i - 1 === choix) + '">' + n + '</button>'; }).join('') + '</div>' +
      '<div class="rm-couleurs">' + l.map(function (n, i) { return '<span><i style="background:' + rgba(c[i]) + '"></i>' + n + '</span>'; }).join('') + '</div><p class="note">Touchez la carte pour savoir qui capte. Antennes visibles en zoomant, ondes bleues : 5G. Source : Arcep.</p>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#rm-legende [data-op]'); if (!b) return;
    choix = +b.dataset.op; try { localStorage.setItem('scoutmap.operateur', choix); } catch (er) { /* réglage non gardé */ } panneau(true); SM.redessiner('mobile');
  });
  window.SMCouverture = { tuile: tuile, ici: ici, toucher: toucher, panneau: panneau, fiche: fiche };
})();
