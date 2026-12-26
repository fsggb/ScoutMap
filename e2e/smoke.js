// Essai de bout en bout dans un vrai navigateur (Playwright + Chromium) : l'application démarre sans erreur,
// le bouton Retour ne quitte pas la page, les notifications se rangent, la bibliothèque n'imprime pas de doublon,
// l'aperçu d'impression pose toutes les feuilles tout de suite.
// Lancer : node e2e/smoke.js   (Playwright doit être installé : npm i -D playwright && npx playwright install chromium)
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.md': 'text/markdown', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let fails = 0; const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };
srv.listen(0, async () => {
  const url = 'http://localhost:' + srv.address().port + '/index.html', b = await chromium.launch(), errs = [];
  const ordinateur = async () => {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(2000);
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
    await t.tap('#relief-btn'); await t.waitForFunction(() => window.SM3D && SM3D.actif(), null, { timeout: 20000 }); await t.waitForTimeout(3000);
    const cdp = await t.context().newCDPSession(t), deux = async (y0, y1) => {
      const f = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x: 150, y, id: 0 }, { x: 250, y, id: 1 }] });
      await f('touchStart', y0); for (let i = 1; i <= 12; i++) { await f('touchMove', y0 + (y1 - y0) * i / 12); await t.waitForTimeout(12); } await f('touchEnd'); await t.waitForTimeout(1200);
    }, lieu3d = () => t.evaluate(() => { const c = SM3D.gl.getCenter(); return { tete: SM3D.tete(), ciel: !!SMCiel.etat(), lat: c.lat, lng: c.lng, z: SM3D.gl.getZoom(), p: SM3D.gl.getPitch() }; });
    const v0 = await lieu3d(); await deux(520, 490); const v1 = await lieu3d(); ok(!v1.ciel && v1.p < 64 && Math.abs(v1.lat - v0.lat) < 1e-3 && Math.abs(v1.z - v0.z) < 0.05, '3D : incliner ne fait pas sauter la carte');
    let v2 = v1; for (let i = 0; i < 4 && !v2.tete; i++) { await deux(480, 260); v2 = await lieu3d(); } ok(v2.tete, '3D : en poussant encore vers le haut, on voit le ciel' + (v2.tete ? '' : JSON.stringify([v0, v1, v2])));
    let v3 = v2; for (let i = 0; i < 3 && v3.tete; i++) { await deux(300, 480); v3 = await lieu3d(); } ok(!v3.tete && !v3.ciel && Math.abs(v3.lat - v0.lat) < 2e-3 && Math.abs(v3.z - v0.z) < 0.1, '3D : en revenant du ciel, la carte est au même endroit');
    await t.tap('#relief-btn'); await t.waitForFunction(() => !SM3D.actif()); await t.waitForTimeout(300);
    // l'azimut part de l'endroit touché, même au milieu
    await t.evaluate(() => { SM.S.route.loop = false; }); await t.tap('[data-m=tracer]'); await t.tap('[data-m=azimut]'); await t.touchscreen.tap(300, 480); await t.waitForTimeout(500);
    const pa = await t.evaluate(() => { const w = SM.S.route.wps[0], q = SM.map.latLngToContainerPoint([w.lat, w.lon]), r = SM.map.getContainer().getBoundingClientRect(); return [q.x + r.x, q.y + r.y - 14]; });
    await t.touchscreen.tap(pa[0], pa[1]); await t.waitForTimeout(500); await t.touchscreen.tap(90, 480); await t.waitForTimeout(500);
    ok(await t.evaluate(() => { const w = SM.S.route.wps; return w.length === 3 && w[1].az && w[1].lon < w[2].lon; }), 'azimut : part du point touché, pas du dernier');
    await c.close();
  };
  try {   // les deux écrans en même temps
    const r = await Promise.allSettled([ordinateur(), telephone()]); r.forEach((x) => { if (x.status === 'rejected') ok(false, String(x.reason && x.reason.message || x.reason).slice(0, 400)); });
  } finally {
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
    await b.close(); srv.close(); process.exitCode = fails ? 1 : 0;
  }
});
