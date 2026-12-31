/* ScoutMap : fonctionnement hors connexion.
   - l'application (pages, scripts, bibliothèques) est gardée en mémoire après la première visite ;
   - les tuiles de cartes enregistrées par l'utilisateur (« Hors connexion ») sont servies sans réseau ;
   - les dernières tuiles vues sont gardées aussi : on ne les redemande pas, et elles restent là si le réseau tombe ;
   - les autres services (itinéraire, altitude, recherche) restent en ligne. */
const V = '__V__';
const SHELL = 'sm-shell-' + V, TILES = 'sm-tiles-v1', VUES = 'sm-vues-v1', MAXVUES = 1500, AGE = 30 * 86400000;
const EXT = /^https:\/\/(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
// ScoutHub (connexion unifiée) est servi sous /intranet/ (avant : /ScoutHub/), hors de la portée /ScoutMap/ : sans ceci, ces trois
// scripts ne seraient jamais mis en cache ni secourus hors connexion (la connexion obligatoire est aujourd'hui
// suspendue, mais ce jour-là l'appli resterait bloquée sans ça).
const SCOUTHUB = /^https:\/\/[^/]+\/(ScoutHub|intranet)\/(config|common)\.js$/;
const EMPTY = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const cache = await caches.open(SHELL), base = self.registration.scope;
    let urls = [base, base + 'index.html', base + 'manifest.webmanifest', base + 'assets/fsggb.png', base + 'assets/icon-192.png', base + 'js/themes.js', base + 'js/themes-art.js', base + 'js/vendor/maplibre-gl.min.js', base + 'CHANGELOG.md'].concat(['itineraire', 'azimut', 'fonds', 'relief', 'jeu', 'imprimer'].map(function (n) { return base + 'assets/astuces/' + n + '.webp'; }));   // les astuces de l'accueil : l'image fixe hors connexion, le film en ligne
    try {
      const html = await (await borner(new Request(base, { cache: 'reload' }), 20000)).text();
      const re = /(?:src|href)="([^"#]+)"/g; let m;
      while ((m = re.exec(html))) { try { const u = new URL(m[1], base).href; if (u.indexOf(base) === 0 || EXT.test(u) || SCOUTHUB.test(u)) urls.push(u); } catch (er) { /* ignoré */ } }
    } catch (er) { throw new Error('installation remise à la prochaine visite'); }
    urls = Array.from(new Set(urls)); const nous = function (u) { return u.indexOf(base) === 0; };
    // Pages, scripts et styles : tous, ou rien. S'il en manque un, l'ancienne version reste en place et l'on réessaiera à la prochaine visite.
    // Le reste (images…) n'empêche jamais l'installation : une image absente ne doit pas priver du hors connexion.
    const vital = function (u) { return !/\/(ScoutHub|intranet)\//.test(u) && (u === base || /\.(html|js|css)$/.test(u.split('?')[0])); };
    await Promise.all(urls.filter(nous).map(function (u) { const a = ajouter(cache, u); return vital(u) ? a : a.catch(function () { /* facultatif */ }); }));
    // Ceux des autres sites (polices…) viennent quand ils peuvent, sans retarder la nôtre
    urls.filter(function (u) { return !nous(u); }).forEach(function (u) { ajouter(cache, u).catch(function () { /* facultatif */ }); });
    await self.skipWaiting();
  })());
});

// Avec son numéro de version, un fichier est toujours le bon ; les autres (bibliothèques, images) sont seulement revérifiés, le serveur répond « inchangé ».
function ajouter(cache, u) {
  return borner(new Request(u, { cache: u.indexOf(self.registration.scope) === 0 ? 'no-cache' : 'default' }), 60000).then(function (r) { if (!r.ok) throw new Error('fichier absent : ' + u); return cache.put(u, r); });
}
let vues = 0;
async function garderVue(url, r) {
  const c = await caches.open(VUES); await c.put(url, r);
  if (++vues % 100 === 1) { const k = await c.keys(); await Promise.all(k.slice(0, Math.max(0, k.length - MAXVUES)).map(function (x) { return c.delete(x); })); }
}

self.addEventListener('activate', function (e) {
  // le ménage se fait après, sans le faire attendre : tant que cette étape dure, aucune page ne s'ouvre
  setTimeout(function () { caches.keys().then(function (keys) { keys.filter(function (k) { return k.indexOf('sm-shell-') === 0 && k !== SHELL; }).forEach(function (k) { caches.delete(k); }); }).catch(function () { /* la prochaine fois */ }); }, 3000);
  e.waitUntil(self.clients.claim());
});

// Aucune demande ne reste ouverte sans fin : sur un réseau qui ne répond plus, elle bloquerait la mise à jour suivante
function borner(req, ms) {
  const ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms);
  return fetch(req, { signal: ctl.signal }).finally(function () { clearTimeout(t); });
}

function isTile(url) { return /^https:\/\/(data\.geopf\.fr\/wmts|mapserver\.openig\.org|server\.arcgisonline\.com|[abc]?\.?tile\.)/.test(url) || /\/wmts\?/.test(url) || /^https:\/\/[\w.-]+\/scan25\/\d+\/\d+\/\d+\.jpg$/.test(url) || /\/couverture\/\d+\/\d+\/\d+\.png|\/couverture\/antennes\//.test(url); }   // (dernier cas : SCAN 25 du serveur ScoutHub)

self.addEventListener('fetch', function (e) {
  const req = e.request; if (req.method !== 'GET') return;
  const url = req.url;
  if (url.indexOf('/ScoutMap/_recu/') > 0) return;   // fichier donné par l'application Android : jamais gardé
  // 1. tuiles de cartes : d'abord celles enregistrées sur l'appareil, sinon le réseau ; sans réseau, une tuile vide (pas d'erreur rouge)
  if (isTile(url)) {
    e.respondWith((async function () {
      const c = await caches.open(TILES), hit = await c.match(url, { ignoreVary: true });
      if (hit) return hit;
      const vu = await (await caches.open(VUES)).match(url, { ignoreVary: true });
      if (vu && Date.now() - Date.parse(vu.headers.get('date') || 0) < AGE) return vu;
      try { const r = await borner(req, 25000); if (r.ok && r.type !== 'opaque') { const k = r.clone(); e.waitUntil(garderVue(url, k).catch(function () { /* mémoire pleine */ })); } return r; }
      catch (er) { return vu || new Response(Uint8Array.from(atob(EMPTY), function (ch) { return ch.charCodeAt(0); }), { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } }); }
    })());
    return;
  }
  // 2. l'application elle-même : le réseau d'abord (nouvelle version dès qu'elle existe), la mémoire en secours
  const sameOrigin = url.indexOf(self.registration.scope) === 0;
  if (sameOrigin || EXT.test(url) || SCOUTHUB.test(url)) {
    e.respondWith((async function () {
      const cache = await caches.open(SHELL);
      // Fichier de cette version : il ne change pas, on le sert sans attendre le réseau. (« __V » : en développement, sans numéro de version.)
      const fige = !/^_/.test(V) && (url.indexOf('?v=' + V) > 0 || (sameOrigin && /\/(assets|js\/vendor)\//.test(url)) || /fonts\.gstatic|cdnjs/.test(url));
      if (fige) { const h = await cache.match(req); if (h) return h; }
      const attente = req.mode === 'navigate' ? 2500 : 5000;   // réseau trop lent : la page gardée s'ouvre, la nouvelle version viendra après
      try {
                // pages et scripts du site : on revalide toujours auprès du serveur (le cache HTTP de GitHub Pages garde 10 min)
        const r = await borner(sameOrigin ? new Request(req, { cache: 'no-cache' }) : req, attente);
        if (r && r.ok) cache.put(req, r.clone());
        return r;
      } catch (er) {
        const hit = await cache.match(req, { ignoreSearch: false }) || await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') { const idx = await cache.match(self.registration.scope) || await cache.match(self.registration.scope + 'index.html', { ignoreSearch: true }); if (idx) return idx; }
        return new Response('Hors connexion', { status: 503, statusText: 'Hors connexion' });
      }
    })());
  }
});

// Notifications du partage en direct : un clic ramène sur la page déjà ouverte (ou en ouvre une)
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil((async function () {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) { if ('focus' in c) { try { return await c.focus(); } catch (er) { /* essai suivant */ } } }
    const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});
