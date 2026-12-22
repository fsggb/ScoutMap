/* ScoutMap : emporter ses travaux et ses cartes hors connexion d'une installation à l'autre (navigateur ou ancienne appli → application Android).
   Le navigateur et l'application Android ont chacun leur mémoire, que l'autre ne peut pas lire : tout passe donc par un fichier.
   Format « .scoutmap » : « SCOUTMAP1 », longueur du sommaire sur 11 chiffres, sommaire (JSON), puis les tuiles bout à bout.
   Le fichier est lu par morceaux : une grande carte (plusieurs centaines de Mo) ne remplit pas la mémoire. */
(function () {
  'use strict';
  var MARQUE = 'SCOUTMAP1', TETE = 20, TILES = 'sm-tiles-v1', LOT = 24;

  // assemble le fichier : info = { projets, zones, reglages }, tuiles = [{ u: adresse, b: Blob }]
  function ecrire(info, tuiles) {
    var s = new Blob([JSON.stringify(Object.assign({ app: 'ScoutMap', transfert: 1, le: Date.now() }, info, { tuiles: tuiles.map(function (t) { return [t.u, t.b.type, t.b.size]; }) }))]);
    return new Blob([MARQUE + ('0000000000' + s.size).slice(-11), s].concat(tuiles.map(function (t) { return t.b; })), { type: 'application/octet-stream' });
  }
  // relit le sommaire et vérifie que le fichier est entier : { info, debut }
  function lire(f) {
    return f.slice(0, TETE).text().then(function (t) {
      var n = +t.slice(9); if (t.slice(0, 9) !== MARQUE || !(n > 0)) throw new Error('Ce fichier ne vient pas de ScoutMap.');
      return f.slice(TETE, TETE + n).text().then(function (j) {
        var info; try { info = JSON.parse(j); } catch (e) { throw new Error('Fichier incomplet : préparez-le de nouveau.'); }
        if (TETE + n + (info.tuiles || []).reduce(function (a, x) { return a + x[2]; }, 0) !== f.size) throw new Error('Fichier incomplet : préparez-le de nouveau.');
        return { info: info, debut: TETE + n };
      });
    });
  }
  // réunit deux listes d'objets { id } : pour un même identifiant, on garde le plus récent
  function fusion(ici, venus, date) {
    var m = {}; ici.concat(venus).forEach(function (x) { if (x && x.id != null && (!m[x.id] || (x[date] || 0) > (m[x.id][date] || 0))) m[x.id] = x; });
    return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return (b[date] || 0) - (a[date] || 0); });
  }
  if (typeof window === 'undefined' || !window.SM) { if (typeof window !== 'undefined') window.SMTransfert = { ecrire: ecrire, lire: lire, fusion: fusion }; return; }

  var SM = window.SM, occupe = false;
  function liste(k) { try { var a = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function suivi(titre) { var c = SM.toast(titre + '…', { kind: 'info', sticky: true }), d = -1; return { dire: function (i, n) { var p = Math.round(i / n * 100), t = c && c.querySelector('.ntf-t'); if (t && p !== d) { d = p; t.textContent = titre + ' : ' + p + ' %'; } }, fin: function () { occupe = false; if (c) SM.ntfStow(c); } }; }
  function parLots(l, f, dire) { return (function suite(i) { return i >= l.length ? Promise.resolve() : Promise.all(l.slice(i, i + LOT).map(f)).then(function () { dire(Math.min(i + LOT, l.length), l.length); return suite(i + LOT); }); })(0); }

  function preparer() {
    if (occupe) return Promise.resolve(); occupe = true; if (SM.saveWork) SM.saveWork();
    var s = suivi('Préparation du fichier'), tuiles = [];
    return caches.open(TILES).then(function (c) {
      return c.keys().then(function (ks) {
        return parLots(ks, function (k) { return c.match(k).then(function (r) { return r && r.ok ? r.blob().then(function (b) { tuiles.push({ u: k.url, b: b }); }) : null; }); }, s.dire);
      });
    }).then(function () {
      var f = ecrire({ projets: liste('scoutmap.projects'), zones: liste('scoutmap.offline'), reglages: localStorage.getItem('scoutmap.defaults') }, tuiles);
      s.fin(); var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = 'mes-cartes.scoutmap'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 600000);
      SM.toast('Fichier « mes-cartes.scoutmap » (' + Math.max(1, Math.round(f.size / 1048576)) + ' Mo) enregistré dans Téléchargements. Ouvrez l’application Android et choisissez ce fichier.', { kind: 'ok', sticky: true });
      return f;
    }).catch(function (e) { s.fin(); SM.toast('Préparation impossible : ' + (e.message || 'erreur'), { kind: 'bad' }); });
  }

  function recevoir(f) {
    if (occupe) return Promise.resolve(); occupe = true;
    var s = suivi('Récupération de vos cartes');
    return lire(f).then(function (r) {
      var p = r.debut, l = r.info.tuiles.filter(function (t) { return /^https:\/\//.test(t[0]) && /^image\//.test(t[1] || 'image/'); }), pos = {};
      r.info.tuiles.forEach(function (t) { pos[t[0]] = p; p += t[2]; });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* facultatif */ });
      return caches.open(TILES).then(function (c) {
        return parLots(l, function (t) { return c.put(t[0], new Response(f.slice(pos[t[0]], pos[t[0]] + t[2], t[1]), { headers: { 'Content-Type': t[1] || 'image/jpeg', 'Content-Length': String(t[2]) } })); }, s.dire);
      }).then(function () {   // les listes seulement quand toutes les tuiles sont là
        localStorage.setItem('scoutmap.offline', JSON.stringify(fusion(liste('scoutmap.offline'), r.info.zones || [], 't')));
        localStorage.setItem('scoutmap.projects', JSON.stringify(fusion(liste('scoutmap.projects'), r.info.projets || [], 'updated')));
        if (r.info.reglages && !localStorage.getItem('scoutmap.defaults')) localStorage.setItem('scoutmap.defaults', r.info.reglages);
        s.fin(); if (SM.offRefresh) SM.offRefresh(); if (SM.renderHome) SM.renderHome();
        var z = (r.info.zones || []).length, w = (r.info.projets || []).length;
        SM.toast('Récupéré : ' + z + ' carte' + (z > 1 ? 's' : '') + ' hors connexion et ' + w + ' trava' + (w > 1 ? 'ux' : 'il') + '.', { kind: 'ok', sticky: true });
        return { zones: z, projets: w, tuiles: l.length };
      });
    }).catch(function (e) { s.fin(); SM.toast('Récupération impossible : ' + (e.name === 'QuotaExceededError' ? 'plus assez de place sur l’appareil.' : e.message || 'erreur'), { kind: 'bad' }); });
  }
  var champ = document.createElement('input'); champ.type = 'file'; champ.id = 'file-transfert'; champ.hidden = true; document.body.appendChild(champ);
  champ.addEventListener('change', function () { if (champ.files[0]) recevoir(champ.files[0]); champ.value = ''; });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-transfert]'); if (!b) return;
    if (b.dataset.transfert === 'preparer') preparer();
    else if (b.dataset.transfert === 'choisir') champ.click();
    else if (b.dataset.transfert === 'ancienne' && window.SM_ouvrirAncienne) window.SM_ouvrirAncienne();
  });
  SM.transfert = { preparer: preparer, recevoir: recevoir };
  // ouvert depuis l'application Android : le bouton est montré tout de suite
  if (/[?&]transfert=1/.test(location.search) && !window.SCOUTMAP_ANDROID) SM.toast('Vos travaux et vos cartes vont être rangés dans un fichier, à ouvrir ensuite dans l’application Android.', { kind: 'info', sticky: true, action: { label: 'Préparer le fichier', fn: preparer } });
})();
