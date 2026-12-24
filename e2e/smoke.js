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
  try {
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
    // téléphone : la carte tout de suite, une fiche, quatre onglets ; « Carte » ramène toujours à la carte
    const c = await b.newContext({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true }), t = await c.newPage();
    t.on('pageerror', (e) => errs.push('téléphone : ' + e.message));
    await t.goto(url + '?centre=45.31,5.78&zoom=13'); await t.waitForTimeout(1500);
    const vu = (s) => t.evaluate((x) => { const e = document.querySelector(x), r = e && e.getBoundingClientRect(); return !!(r && r.width && r.height); }, s);
    ok(!(await vu('#home')) && !(await vu('.menubar')) && await vu('#mnav'), 'téléphone : on arrive sur la carte');
    ok(await t.evaluate(() => Object.values(SM.S.ov).every((x) => !x)), 'aucune information ajoutée par défaut');
    await t.touchscreen.tap(150, 250); await t.waitForTimeout(300);
    ok(await t.evaluate(() => SM.S.route.wps.length) === 0, 'téléphone : toucher la carte ne pose rien tant qu’on ne trace pas');
    await t.tap('[data-m=tracer]'); await t.touchscreen.tap(150, 250); await t.waitForTimeout(500); await t.touchscreen.tap(220, 330); await t.waitForTimeout(500);
    ok(await t.evaluate(() => SM.S.route.wps.length) === 2, 'téléphone : deux touches, deux points');
    await t.tap('[data-m=annuler]'); await t.waitForTimeout(300); ok(await t.evaluate(() => SM.S.route.wps.length) === 1, 'téléphone : Annuler retire le dernier point');
    await t.tap('[data-m=terminer]');
    for (const n of ['library', 'share', 'menu']) { await t.tap(`[data-n=${n}]`); await t.waitForTimeout(200); await t.tap('[data-n=carte]'); await t.waitForTimeout(200); if (!(await vu('#mfiche')) || await vu('.panel') || await vu('#mmenu')) ok(false, 'téléphone : retour à la carte depuis ' + n); }
    ok(await t.evaluate(() => SM.navCloseTop()) === false, 'téléphone : tout est refermé');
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
    await t.tap('#rue-btn'); await t.waitForTimeout(400); ok(await t.evaluate(() => SMRues.actif() && /rue/.test(document.querySelector('#mfiche').textContent) && !document.querySelector('#ciel')), 'photos au sol : on montre d’abord où il y en a');
    ok(await t.evaluate(() => SM.navCloseTop() && !SMRues.actif()), 'photos au sol : Retour les range');
    // l'azimut part de l'endroit touché, même au milieu
    await t.evaluate(() => { SM.S.route.loop = false; }); await t.tap('[data-m=tracer]'); await t.tap('[data-m=azimut]'); await t.touchscreen.tap(300, 480); await t.waitForTimeout(500);
    const pa = await t.evaluate(() => { const w = SM.S.route.wps[0], q = SM.map.latLngToContainerPoint([w.lat, w.lon]), r = SM.map.getContainer().getBoundingClientRect(); return [q.x + r.x, q.y + r.y - 14]; });
    await t.touchscreen.tap(pa[0], pa[1]); await t.waitForTimeout(500); await t.touchscreen.tap(90, 480); await t.waitForTimeout(500);
    ok(await t.evaluate(() => { const w = SM.S.route.wps; return w.length === 3 && w[1].az && w[1].lon < w[2].lon; }), 'azimut : part du point touché, pas du dernier');
    await c.close();
  } finally {
    ok(!errs.length, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
    await b.close(); srv.close(); process.exitCode = fails ? 1 : 0;
  }
});
