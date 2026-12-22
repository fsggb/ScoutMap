/* Pont entre la page ScoutMap et l'application Android : ajouté avant tout autre script, seulement sur fsggb.github.io.
   Il donne à la page ce qu'un navigateur offre et qu'une vue web d'Android n'a pas : enregistrer un fichier, imprimer, partager,
   copier, garder l'écran allumé, notifier. */
(function () {
  'use strict';
  var pont = window.PontAndroid; if (!pont || window.top !== window) return;
  window.SCOUTMAP_ANDROID = true;
  var n = 0, attente = {};
  function appel(type, d) { return new Promise(function (ok, non) { var id = ++n; attente[id] = [ok, non]; pont.postMessage(JSON.stringify(Object.assign({}, d, { type: type, id: id }))); }); }
  function quandPret(f) { (function voir(k) { if (window.SM && window.SM.openFiles && document.readyState === 'complete') f(); else if (k < 200) setTimeout(voir, 150, k + 1); })(0); }
  function dire(t, o) { if (window.SM && window.SM.toast) window.SM.toast(t, o || {}); }
  pont.onmessage = function (e) {
    var m = JSON.parse(e.data), a = attente[m.id];
    if (a) { delete attente[m.id]; if (m.erreur) a[1](new Error(m.erreur)); else a[0](m.valeur); return; }
    if (m.evenement === 'fichier') quandPret(function () {
      fetch(m.adresse).then(function (r) { if (!r.ok) throw new Error('illisible'); return r.blob(); }).then(function (b) { window.SM.openFiles([new File([b], m.nom, { type: m.mime || '' })]); }).catch(function () { dire('Ce fichier ne peut pas être ouvert.', { kind: 'bad' }); });
    });
    if (m.evenement === 'nouvelle') quandPret(function () { dire('ScoutMap ' + m.version + ' est prête.', { kind: 'info', action: { label: 'Mettre à jour', fn: function () { appel('relancer'); } } }); });
    if (m.evenement === 'reinstaller') quandPret(function () { dire('Une nouvelle version de l’application Android est disponible.', { kind: 'info', sticky: true, action: { label: 'Télécharger', fn: function () { appel('telechargerApk'); } } }); });
    if (m.evenement === 'notifClic' && notifs[m.tag] && notifs[m.tag].onclick) notifs[m.tag].onclick(new Event('click'));
  };

  // Enregistrer un fichier : <a download> sur une image, une vidéo, un GPX… fabriqués dans la page
  var blobs = {}, creer = URL.createObjectURL.bind(URL), oublier = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = function (b) { var u = creer(b); if (b instanceof Blob) blobs[u] = b; return u; };
  URL.revokeObjectURL = function (u) { oublier(u); setTimeout(function () { delete blobs[u]; }, 3000); };
  function base64(b) { return new Promise(function (ok, non) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = function () { non(r.error); }; r.readAsDataURL(b); }); }
  function enregistrer(b, nom) {
    var pas = 786432, f = 0;
    return appel('ouvrirFichier', { nom: nom || 'scoutmap', mime: (b.type || '').split(';')[0] }).then(function (cle) {
      f = cle;
      return (function suite(p) { return p >= b.size ? null : base64(b.slice(p, p + pas)).then(function (s) { return appel('morceau', { fichier: f, contenu: s }); }).then(function () { return suite(p + pas); }); })(0);
    }).then(function () { return appel('fermerFichier', { fichier: f }); });
  }
  function telecharger(a) {
    if (!a.hasAttribute('download') || !/^(blob|data):/.test(a.href)) return false;
    var b = blobs[a.href], nom = a.getAttribute('download');
    (b ? Promise.resolve(b) : fetch(a.href).then(function (r) { return r.blob(); })).then(function (x) { return enregistrer(x, nom); }).then(function (r) {
      setTimeout(function () { dire('Enregistré dans ' + r.lieu + ' : ' + r.nom, { kind: 'ok', action: { label: 'Partager', fn: function () { appel('partagerFichier', { uri: r.uri, mime: r.mime }); } } }); }, 400);
    }).catch(function (e) { dire('Enregistrement impossible : ' + e.message, { kind: 'bad' }); });
    return true;
  }
  var clic = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!telecharger(this)) clic.call(this); };
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[download]'); if (a && e.isTrusted && telecharger(a)) e.preventDefault(); });

  // Imprimer ou créer un PDF
  window.print = function () {
    var s = document.getElementById('page-style'), t = s ? s.textContent : '';
    window.dispatchEvent(new Event('beforeprint'));
    var fin = function () { window.dispatchEvent(new Event('afterprint')); };
    appel('imprimer', { titre: document.title || 'ScoutMap', papier: (/size:\s*(A\d)/.exec(t) || [0, 'A4'])[1], paysage: /size:[^;}]*landscape/.test(t), bord: /margin:\s*0/.test(t) }).then(fin, function (e) { fin(); dire('Impression impossible : ' + e.message, { kind: 'bad' }); });
  };

  function donner(o, nom, v) { try { Object.defineProperty(o, nom, { value: v, configurable: true, writable: true }); } catch (e) { /* déjà fourni */ } }
  donner(navigator, 'share', function (d) {
    d = d || {}; if (d.files && d.files.length) return enregistrer(d.files[0], d.files[0].name).then(function (r) { return appel('partagerFichier', { uri: r.uri, mime: r.mime }); });
    return appel('partager', { titre: d.title || '', texte: [d.text, d.url].filter(Boolean).join('\n') });
  });
  donner(navigator, 'canShare', function () { return true; });
  if (navigator.clipboard) donner(navigator.clipboard, 'writeText', function (t) { return appel('copier', { texte: String(t) }); });
  donner(navigator, 'wakeLock', { request: function () {
    return appel('veille', { allume: true }).then(function () {
      var cible = new EventTarget(); cible.released = false; cible.type = 'screen';
      cible.release = function () { if (cible.released) return Promise.resolve(); cible.released = true; cible.dispatchEvent(new Event('release')); return appel('veille', { allume: false }); };
      return cible;
    });
  } });

  window.SM_ouvrirAncienne = function () { appel('ancienne').catch(function (e) { dire(e.message, { kind: 'bad' }); }); };

  // Notifications
  var notifs = {}, etat = 'default';
  function Notif(titre, o) {
    o = o || {}; var moi = this; moi.title = titre; moi.tag = o.tag || 'scoutmap'; moi.onclick = null; notifs[moi.tag] = moi;
    moi.close = function () { appel('fermerNotif', { tag: moi.tag }); };
    appel('notifier', { titre: String(titre), texte: String(o.body || ''), tag: moi.tag, vibre: !!o.vibrate }).catch(function () { /* refusé */ });
  }
  Object.defineProperty(Notif, 'permission', { get: function () { return etat; } });
  Notif.requestPermission = function (f) { return appel('autoriserNotifs').then(function (r) { etat = r; if (f) f(r); return r; }); };
  donner(window, 'Notification', Notif);
  if (window.ServiceWorkerRegistration) {
    donner(ServiceWorkerRegistration.prototype, 'showNotification', function (t, o) { new Notif(t, o); return Promise.resolve(); });
    donner(ServiceWorkerRegistration.prototype, 'getNotifications', function (o) { var x = notifs[(o || {}).tag]; return Promise.resolve(x ? [x] : []); });
  }
  appel('etatNotifs').then(function (r) { etat = r; });
})();
