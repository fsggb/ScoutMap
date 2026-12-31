// Essai de bout en bout dans un vrai navigateur (Playwright + Chromium) : l'application démarre sans erreur,
// le bouton Retour ne quitte pas la page, les notifications se rangent, la bibliothèque n'imprime pas de doublon,
// l'aperçu d'impression pose toutes les feuilles tout de suite.
// Lancer : node e2e/smoke.js   (Playwright doit être installé : npm i -D playwright && npx playwright install chromium)
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.md': 'text/markdown', '.webmanifest': 'application/manifest+json' };
// réseau mobile d'essai : partout, Orange très bon, SFR limité, les deux autres absents ; une antenne Orange avec 5G
const COUV = (() => {
  const crc = (o) => { let c = -1; for (const v of o) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return (c ^ -1) >>> 0; }, n = (v) => { const o = Buffer.alloc(4); o.writeUInt32BE(v); return o; };
  const bloc = (t, d) => { const o = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([n(d.length), o, n(crc(o))]); }, l = Buffer.concat([Buffer.from([0]), Buffer.alloc(1024).map((_, i) => i % 2 ? 255 : 7)]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', Buffer.concat([n(512), n(512), Buffer.from([8, 4, 0, 0, 0])])), bloc('IDAT', require('node:zlib').deflateSync(Buffer.concat(Array(512).fill(l)))), bloc('IEND', Buffer.alloc(0))]);
})();
const srv = http.createServer((q, r) => { if (q.url.startsWith('/couverture/')) { const png = q.url.includes('.png'); r.writeHead(200, { 'Content-Type': png ? 'image/png' : 'application/json' }); return r.end(png ? COUV : q.url.includes('version') ? '{"trimestre":"2026_T3","sites":"2026_T3"}' : '[[45.12,5.7,1,1]]'); } const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };
srv.listen(0, async () => {
  const url = 'http://localhost:' + srv.address().port + '/index.html', b = await chromium.launch(), errs = [];
  const ordinateur = async () => {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(2000);
    ok(await p.evaluate(() => SM.accueil() && !!document.querySelector('#ac-titre').textContent), 'accueil : ouvert au démarrage, avec une astuce');
    await p.click('[data-ac=apres]'); ok(await p.evaluate(() => /boussole/.test(document.querySelector('#ac-titre').textContent)), 'accueil : astuce suivante');
    await p.click('[data-ac=carte]'); ok(await p.evaluate(() => !SM.accueil()), 'accueil : « Voir la carte » le ferme');
    await p.click('.brand'); ok(await p.evaluate(() => SM.accueil()), 'accueil : le logo y ramène'); await p.evaluate(() => SM.showHome(false));
    // bibliothèque : un tracé + une copie périmée de ce tracé dans un autre travail
    const line = []; for (let i = 0; i <= 60; i++) line.push([45.10 + i * 0.002, 5.70 + Math.sin(i / 6) * 0.02]);
    const wps = [0, 20, 40, 60].map((i) => ({ lat: line[i][0], lon: line[i][1] }));
    const proj = (id, rname, layers) => ({ id, name: 'Itinéraire du 18/11/2026', updated: Date.now() - id, kinds: ['Itinéraire'], data: { app: 'ScoutMap', v: 1, name: '', rail: 'route', route: { id: id + 1, name: rname, color: '#c0262d', wps, loop: false }, az: { pts: [] }, game: { shapes: [] }, layers: layers || [], res: { line, dist: 14000, dur: 12000, directs: [], nat: [], portions: [] } } });
    await p.evaluate((l) => localStorage.setItem('scoutmap.projects', JSON.stringify(l)), [proj(100, 'Raid des Chamois'), proj(200, 'Copie', [{ type: 'route', vis: true, pid: 100, data: { id: 9, name: 'ancienne copie', wps } }])]);
    await p.reload(); await p.waitForTimeout(2000); await p.mouse.click(700, 400); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#route-lib').click()); await p.waitForTimeout(300);
    ok((await p.locator('#lib-body .lname').allTextContents()).includes('Raid des Chamois'), 'bibliothèque : le nom donné au tracé est affiché');
    await p.evaluate(() => [...document.querySelectorAll('#lib-body .lib-row')].find((li) => li.dataset.pid === '200').querySelector('[data-a=open]').click()); await p.waitForTimeout(600);
    await p.evaluate(() => SM.openPdf()); await p.waitForTimeout(500);
    ok(await p.locator('#pdf-pick label.pk').count() <= 1, 'impression : un même tracé ne figure qu’une fois');
    await p.click('#pdf-ok'); await p.waitForTimeout(1500);
    ok(await p.locator('#doc-pages .tile-box').count() >= 1, 'aperçu : les feuilles de carte sont posées sans attendre les fonds');
    await p.goBack(); await p.waitForTimeout(400);
    ok(p.url().startsWith(url) && !(await p.evaluate(() => document.body.classList.contains('doc-open'))), 'Retour : ferme l’aperçu sans quitter la page');
    const nc = await p.evaluate(() => window.scoutmap && window.scoutmap.commands().then((l) => l.length));
    const err = await p.evaluate(() => window.scoutmap.execute('commande.inconnue', {}).then(() => '', (e) => e.message));
    ok(nc >= 20 && /inconnue/.test(err), 'pilotage ChatGDB : ' + nc + ' commandes, refus clair d’une commande inconnue');
    await p.evaluate(() => SM.toast('Essai de notification')); await p.waitForTimeout(9000);
    ok(await p.locator('.ntf').count() === 0 && (await p.locator('#ntf-recent').innerText()).includes('Essai'), 'notifications : rangées dans le bouton Notifications');
    // ateliers : consultation au départ, puis itinéraire ; plein écran
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); SM.setAtelier('voir'); }); ok(await p.evaluate(() => SM.atelier() === 'voir' && document.querySelector('#rbar').hidden), 'ateliers : consulter la carte, sans outil de tracé');
    await p.click('.rail [data-atelier-menu]'); await p.click('[data-atelier=route]'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => SM.atelier() === 'route' && !document.querySelector('#rbar').hidden && document.querySelector('.pane:not([hidden])').dataset.pane === 'route'), 'ateliers : le bouton en haut à gauche ouvre l’itinéraire');
    await p.click('#plein-btn'); await p.waitForTimeout(600); ok(await p.evaluate(() => document.querySelector('#map').getBoundingClientRect().height === innerHeight && document.querySelector('#map').getBoundingClientRect().width === innerWidth), 'plein écran : la carte prend toute la place');
    await p.click('#plein-btn'); await p.waitForTimeout(500); ok(await p.evaluate(() => !SM.plein() && document.querySelector('.menubar').offsetHeight > 0), 'plein écran : tout revient');
  }, telephone = async () => {
    // téléphone : la carte tout de suite, une fiche, quatre onglets ; « Carte » ramène toujours à la carte
    const c = await b.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }), t = await c.newPage();
    t.on('pageerror', (e) => errs.push('téléphone : ' + e.message));
    await t.goto(url + '?centre=45.31,5.78&zoom=13'); await t.waitForTimeout(1500);
    const vu = (s) => t.evaluate((x) => { const e = document.querySelector(x), r = e && e.getBoundingClientRect(); return !!(r && r.width && r.height); }, s);
    ok(await t.evaluate(() => SM.atelier()) === 'voir' && !(await vu('.menubar')) && await vu('#mnav'), 'téléphone : on arrive sur la carte');
    ok(await t.evaluate(() => Object.values(SM.S.ov).every((x) => !x)), 'aucune information ajoutée par défaut');
    await t.touchscreen.tap(150, 250); await t.waitForTimeout(300);
    ok(await t.evaluate(() => SM.S.route.wps.length) === 0, 'téléphone : toucher la carte ne pose rien tant qu’on ne trace pas');
    await t.tap('[data-m=at-route]'); await t.waitForTimeout(700); await t.touchscreen.tap(150, 250); await t.waitForTimeout(500); await t.touchscreen.tap(220, 330); await t.waitForTimeout(500);
    ok(await t.evaluate(() => SM.S.route.wps.length) === 2, 'téléphone : deux touches, deux points');
    await t.tap('[data-defaire=undo]'); await t.waitForTimeout(300); ok(await t.evaluate(() => SM.S.route.wps.length) === 1, 'téléphone : Annuler retire le dernier point');
    await t.tap('[data-defaire=redo]'); await t.waitForTimeout(300); ok(await t.evaluate(() => SM.S.route.wps.length) === 2, 'téléphone : Rétablir le remet'); await t.tap('[data-defaire=undo]'); await t.waitForTimeout(300);
    await t.tap('[data-m=terminer]');
    for (const n of ['library', 'share', 'menu']) { await t.tap(`[data-n=${n}]`); await t.waitForTimeout(200); await t.tap('[data-n=carte]'); await t.waitForTimeout(200); if (!(await vu('#mfiche')) || await vu('.panel') || await vu('#mmenu')) ok(false, 'téléphone : retour à la carte depuis ' + n); }
    ok(await t.evaluate(() => SM.navCloseTop() && SM.atelier() === 'voir' && SM.S.route.wps.length === 1 && !SM.navCloseTop()), 'téléphone : Retour quitte l’atelier, le tracé reste');
    ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'téléphone : rien ne dépasse de l’écran');
    ok(await t.evaluate(() => { SM.openOffline(); return SM.navCloseTop() && document.querySelector('#off-pop').hidden; }), 'téléphone : Retour ferme « Hors connexion » sans quitter');
    await t.tap('#meteo-btn'); await t.waitForFunction(() => SM3D.enCours(), null, { timeout: 8000 }); await t.waitForTimeout(700);
    ok(await vu('#ciel .ci-piste'), 'ciel et météo : l’écran s’ouvre'); ok(await t.evaluate(() => { const i = document.querySelector('.ci-piste input'); i.value = 720; i.dispatchEvent(new Event('input')); return document.querySelector('.ci-etat b').textContent; }) === '12 h 00', 'ciel et météo : le curseur change l’heure');
    ok(await t.evaluate(() => SM.navCloseTop() && !document.querySelector('#ciel')), 'ciel et météo : Retour ferme l’écran');
    await t.tap('#meteo-btn'); await t.waitForTimeout(400); await t.tap('#ciel [data-c=details]'); ok(await vu('#ci-panneau .ci-astres') && /lune|quartier|croissant|gibbeuse/i.test(await t.textContent('.ci-astres')), 'ciel et météo : le soleil et la lune dans les détails');
    ok(await t.evaluate(() => SM.navCloseTop() && !!document.querySelector('#ciel')), 'ciel et météo : Retour ferme d’abord les détails'); await t.tap('#meteo-btn'); await t.waitForTimeout(200);
    await t.waitForTimeout(1100); ok(await t.evaluate(() => !SM3D.enCours() && !SM.ovOn('soleil')), 'ciel et météo : la 3D et le soleil s’éteignent en sortant');
    await t.waitForTimeout(1100); await t.tap('#meteo-btn'); await t.waitForTimeout(60); await t.tap('#meteo-btn'); await t.waitForTimeout(1500); ok(await t.evaluate(() => !SM3D.enCours() && !document.querySelector('#ciel')), 'ciel et météo : fermée pendant le chargement, la 3D ne revient pas');
    ok(!(await vu('#ciel')) && await vu('#mfiche') && await t.getAttribute('#meteo-btn', 'aria-pressed') === 'false', 'ciel et météo : un deuxième appui ramène à la carte');
    await t.evaluate(() => { SM.setTool('route'); SMCiel.ouvrir(); }); await t.waitForTimeout(500); const nb = await t.evaluate(() => SM.S.route.wps.length); await t.touchscreen.tap(180, 330); await t.waitForTimeout(500);
    ok(await t.evaluate(n => SM.toolNow() === 'pan' && SM.S.route.wps.length === n, nb), 'consultation : la météo met le tracé en pause'); await t.evaluate(() => SMCiel.fermer()); ok(await t.evaluate(() => SM.toolNow()) === 'route', 'consultation : le tracé reprend en sortant');
    await t.evaluate(() => { SMCiel.ouvrir(); SM.setTool('route'); }); ok(await t.evaluate(() => !SMCiel.ouvert() && SM.toolNow() === 'route'), 'consultation : reprendre le tracé ferme la météo'); await t.evaluate(() => SM.setTool('pan')); await t.waitForTimeout(1300);
    await t.tap('#rue-btn'); await t.waitForTimeout(400); ok(await t.evaluate(() => SMRues.actif() && /rue/.test(document.querySelector('#mfiche').textContent) && !document.querySelector('#ciel')), 'photos au sol : on montre d’abord où il y en a');
    ok(await t.evaluate(() => SM.navCloseTop() && !SMRues.actif()), 'photos au sol : Retour les range');
    // en 3D : un geste ordinaire ne lève jamais la tête et ne fait pas sauter la carte ; il faut pousser exprès, et l'on revient au même endroit
    { // à plat : au lâcher d'un dézoom, la carte est encore là, bords compris
      const d2 = await t.context().newCDPSession(t), f = (type, q) => d2.send('Input.dispatchTouchEvent', { type, touchPoints: q.map((x, id) => ({ x, y: 400, id })) }), z0 = await t.evaluate(() => SM.map.getZoom());
      await f('touchStart', [60, 320]); for (let i = 1; i <= 10; i++) await f('touchMove', [60 + 8 * i, 320 - 8 * i]); await t.waitForTimeout(60);
      await t.evaluate(() => { window.__plein = null; SM.map.once('moveend', () => setTimeout(() => { const q = [...document.querySelectorAll('#map .leaflet-tile-loaded')].map(e => e.getBoundingClientRect()); window.__plein = [[20, 120], [370, 120], [190, 400], [20, 560], [370, 560]].filter(p => q.some(r => r.left <= p[0] && r.right >= p[0] && r.top <= p[1] && r.bottom >= p[1])).length; }, 0)); });
      await f('touchEnd', []); await t.waitForFunction(() => window.__plein !== null); const n = await t.evaluate(() => window.__plein); ok(n === 5, 'dézoomer ne laisse pas de blanc (' + n + ' points sur 5 couverts)');
      await t.evaluate(z => SM.map.setZoom(z, { animate: false }), z0); await t.waitForTimeout(300);
    }
    await t.tap('#relief-btn'); await t.waitForFunction(() => window.SM3D && SM3D.actif(), null, { timeout: 20000 }); await t.waitForTimeout(3000);
    const cdp = await t.context().newCDPSession(t), main = async (a, z) => {   // des doigts qui vont de a à z, puis s'arrêtent avant de se lever
      const f = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q.map((c, id) => ({ x: c[0], y: c[1], id })) });
      await f('touchStart', a); for (let i = 1; i <= 12; i++) { await f('touchMove', a.map((c, k) => [c[0] + (z[k][0] - c[0]) * i / 12, c[1] + (z[k][1] - c[1]) * i / 12])); await t.waitForTimeout(12); } await t.waitForTimeout(150); await f('touchEnd', []); await t.waitForTimeout(700);
    }, deux = (y0, y1) => main([[150, y0], [250, y0]], [[150, y1], [250, y1]]), autour = (a, r) => [[190 - r * Math.cos(a), 500 - r * Math.sin(a)], [190 + r * Math.cos(a), 500 + r * Math.sin(a)]];
    const vue = () => t.evaluate(() => { const v = SM3D.vue(); return { tete: SM3D.tete(), lat: v.lat, lng: v.lng, h: v.h, cap: v.cap, p: v.p }; });
    // la règle de tous les gestes : l'endroit touché reste sous les doigts, et c'est nous qui nous déplaçons
    const tient = async (nom, a, z, x, y) => {
      const lieu = await t.evaluate(() => SM3D.sous(190, 500)), o = await vue(); await main(a, z); const n = await vue();
      // place à l'écran calculée avec l'altitude relevée au départ : MapLibre, lui, peut l'avoir oubliée un instant (relief en cours d'arrivée)
      const e = await t.evaluate(([l, x, y]) => ((l, x, y) => { const v = SM3D.vue(), g = SM3D.gl, r = SM.map.getContainer().getBoundingClientRect(), R = Math.PI / 180, c = v.cap * R, p = v.p * R, f = r.height / 2 / Math.tan(g.getVerticalFieldOfView() * R / 2);
        const e = (l.x - v.lng) * 111320 * Math.cos(v.lat * R), n = (l.y - v.lat) * 111320, h = l.e - v.h, av = e * Math.sin(c) + n * Math.cos(c), d = av * Math.sin(p) - h * Math.cos(p), X = f * (e * Math.cos(c) - n * Math.sin(c)) / d, Y = f * (av * Math.cos(p) + h * Math.sin(p)) / d;
        return Math.round(Math.hypot(r.x + r.width / 2 + X - x, r.y + r.height / 2 - Y - y)); })(l, x, y), [lieu, x, y]);
      const m = Math.round(Math.hypot((n.lng - o.lng) * Math.cos(o.lat * Math.PI / 180), n.lat - o.lat) * 111320); ok(e < 20 && m > 20, '3D : ' + nom + ', l’endroit touché ne bouge pas (' + e + ' px, œil déplacé de ' + m + ' m)');
    };
    // vue rasante : l'endroit touché est loin devant, on tourne donc la tête sans être emporté
    const surPlace = async () => { const o = await vue(); await main(autour(0, 60), autour(0.6, 60)); const n = await vue(); const m = Math.hypot(n.lng - o.lng, n.lat - o.lat) * 111320; ok(m < 8 && Math.abs(n.h - o.h) < 8 && Math.abs(n.cap - o.cap) > 10, '3D : au ras du sol, on tourne la tête sans se déplacer (' + m.toFixed(1) + ' m)'); };
    const gestes3d = async rasant => { await (rasant ? surPlace() : tient('tourner', autour(0, 60), autour(0.6, 60), 190, 500)); await tient('avancer', autour(0.3, 45), autour(0.3, 75), 190, 500); await tient('se déplacer', [[190, 500]], [[225, 540]], 225, 540); };
    await gestes3d(); const v0 = await vue(); await deux(520, 490); const v1 = await vue(); ok(!v1.tete && v1.p > v0.p + 4, '3D : deux doigts vers le haut inclinent la vue');
    let v2 = v1, n = 0; for (; n < 4 && !v2.tete; n++) { await deux(480, 260); v2 = await vue(); } ok(v2.tete, '3D : en poussant encore vers le haut, on voit le ciel');
    let v3 = v2; for (; n; n--) { await deux(260, 480); v3 = await vue(); } ok(!v3.tete && Math.abs(v3.p - v1.p) < 2 && Math.abs(v3.lat - v1.lat) < 1e-3 && Math.abs(v3.h - v1.h) < 100, '3D : en revenant du ciel, on est au même endroit' + (v3.tete ? '' : ' ' + JSON.stringify([v1, v3].map(v => [v.lat.toFixed(5), Math.round(v.h), v.p.toFixed(1)]))));
    await deux(500, 440); await gestes3d(true);
    { const o = await vue(); await deux(450, 600); const n = await vue(); ok(n.p < o.p - 20 && n.h <= o.h + 1, '3D : baisser les yeux ne fait pas monter (' + Math.round(n.h - o.h) + ' m)'); }
    await t.evaluate(() => SM3D.nord()); await t.waitForFunction(() => Math.abs(((SM3D.vue().cap + 540) % 360) - 180) < 0.5, null, { timeout: 8000 }); await t.waitForTimeout(500);   // la boussole
    await t.tap('#relief-btn'); await t.waitForFunction(() => !SM3D.actif()); await t.waitForTimeout(300);
    // l'azimut part de l'endroit touché, même au milieu
    await t.evaluate(() => { const w = SM.S.route; w.loop = false; SM.map.setView([w.wps[0].lat, w.wps[0].lon], 13, { animate: false }); }); await t.waitForTimeout(400); await t.tap('[data-m=tracer]'); await t.tap('[data-m=azimut]'); await t.touchscreen.tap(300, 480); await t.waitForTimeout(500);
    const pa = await t.evaluate(() => { const w = SM.S.route.wps[0], q = SM.map.latLngToContainerPoint([w.lat, w.lon]), r = SM.map.getContainer().getBoundingClientRect(); return [q.x + r.x, q.y + r.y - 14]; });
    await t.touchscreen.tap(pa[0], pa[1]); await t.waitForTimeout(500); await t.touchscreen.tap(90, 480); await t.waitForTimeout(500);
    ok(await t.evaluate(() => { const w = SM.S.route.wps; return w.length === 3 && w[1].az && w[1].lon < w[2].lon; }), 'azimut : part du point touché, pas du dernier');
    await c.close();
  };
  const reseau = async () => {   // réseau mobile : éteint au départ, dessiné sur la carte, fiche au toucher, choix de l'opérateur
    const c = await b.newContext({ viewport: { width: 412, height: 820 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    let coupe = true; await c.route((u) => /\/scan25\/|script\.google/.test(u.href), (r) => coupe || !r.request().url().includes('/scan25/') ? r.abort() : r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: COUV }));
    await p.goto(url); await p.waitForTimeout(2500); await p.evaluate(() => { SM.S.base = 'scan25'; SM.applyLayers(); }); await p.waitForTimeout(2500);
    const cartes = () => p.evaluate(() => [...document.querySelectorAll('.leaflet-tile-loaded')].filter((i) => i.naturalWidth > 1).length), sans = await cartes();
    coupe = false; await c.setOffline(true); await p.waitForTimeout(200); await c.setOffline(false); await p.waitForTimeout(3500); const avec = await cartes();
    ok(!sans && avec > 3, 'ouverture sans réseau : la carte arrive toute seule quand le réseau revient (' + sans + ' → ' + avec + ' carrés)');
    ok(await p.evaluate(() => !SM.S.ov.mobile && document.querySelector('#rm-legende').hidden), 'réseau mobile : rien d’affiché tant qu’on ne le demande pas');
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); SM.setAtelier('voir'); SM.map.setView([45.1, 5.7], 13, { animate: false }); document.querySelector('[data-ov=mobile]').click(); });
    const teinte = () => p.evaluate(() => SMCouverture.tuile(13, 4225, 2945).then((k) => [...k.getContext('2d').getImageData(5, 5, 1, 1).data].map((v) => Math.round(v / 20)).join())), deux = await teinte();
    await p.touchscreen.tap(190, 420); await p.waitForSelector('.rm-op', { timeout: 8000 }); const f = await p.locator('.pp.rm').innerText();
    ok(/2 opérateurs sur 4/.test(f) && /Orange capte bien/.test(f) && /Free ne capte pas/.test(f) && /avec 5G/.test(f) && /septembre 2026/.test(f), 'réseau mobile : toucher la carte dit qui capte, l’antenne et la 5G');
    await p.evaluate(() => document.querySelector('#rm-legende [data-op="3"]').click()); const free = await teinte(); await p.evaluate(() => document.querySelector('#rm-legende [data-op="0"]').click());
    const orange = await teinte(); ok(deux !== free && orange !== deux && [deux, free, orange].every((t) => +t.split(',')[3] > 3), 'réseau mobile : les couleurs suivent l’opérateur choisi (' + deux + ' / ' + free + ')');
    // rouvrir avec toutes les informations restées allumées : une couche dont le fichier arrive trop tard arrêterait tout le démarrage
    await p.evaluate(() => { Object.keys(SM.S.ov).forEach((k) => { SM.S.ov[k] = true; }); SM.applyLayers(); SM.persist(); }); await p.waitForTimeout(800); await p.reload(); await p.waitForTimeout(2500);
    ok(await p.evaluate(() => !!window.SM && SM.S.ov.mobile && document.body.classList.contains('mob')), 'réouverture avec toutes les informations allumées : l’application démarre'); await c.close();
  };
  try {   // les écrans en même temps
    const r = await Promise.allSettled([ordinateur(), telephone(), reseau()]); r.forEach((x) => { if (x.status === 'rejected') ok(false, String(x.reason && x.reason.message || x.reason).slice(0, 400)); });
  } finally {
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
    await b.close(); srv.close(); process.exitCode = fails ? 1 : 0;
  }
});
