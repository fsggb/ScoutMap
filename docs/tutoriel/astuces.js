'use strict';
/* Les mini-tutoriels de l'accueil : quelques secondes, sans son ni texte dans l'image (la phrase est écrite dessous, dans src/app/15-accueil.js).
     node docs/tutoriel/astuces.js [itineraire azimut fonds relief jeu imprimer]     → assets/astuces/<nom>.mp4 et .webp
   Tournés image par image dans la vraie application : le résultat ne dépend pas de la vitesse de la machine. Réseau nécessaire (cartes IGN), et ffmpeg. */
const fs = require('fs'), path = require('path'), http = require('http'), { execFileSync } = require('child_process'), { chromium } = require('playwright');
const R = path.join(__dirname, '../..'), OUT = path.join(R, 'assets/astuces'), IPS = 12, L = 940, H = 588;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(R, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(R) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const A = [45.34024, 5.8155], B = [45.35194, 5.83432], C = [45.33928, 5.84644];
const trace = (p) => p.evaluate((w) => SM.loadProject({ app: 'ScoutMap', v: 1, name: '', rail: 'route', route: { name: 'Tour de Chartreuse', wps: w.map((q) => ({ lat: q[0], lon: q[1] })) } }), [A, B, C]);
const SCENES = {
  itineraire: async (f) => { await f.ev(() => SM.setAtelier('route')); await f.vue([45.3455, 5.831], 14); await f.calme(); await f.garde(5); for (const q of [A, B, C]) { await f.carte(q); await f.calme(); await f.garde(9); } await f.affiche(); await f.garde(16); },
  azimut: async (f) => { await f.ev(() => SM.setAtelier('route')); await f.ev(() => { const b = [...document.querySelectorAll('#panel button')].find((x) => x.textContent.trim() === 'Aller simple'); if (b) b.click(); }); await f.vue([45.3455, 5.831], 15); await f.calme(); await f.garde(4); await f.carte([45.3425, 5.8225]); await f.garde(4); await f.clic('#rbar [data-rt=az]'); await f.garde(5); await f.carte([45.3475, 5.8315]); await f.calme(); await f.garde(6); await f.carte([45.3435, 5.8395]); await f.calme(); await f.affiche(); await f.garde(18); },
  fonds: async (f) => { await trace(f.page); await f.pause(3000); await f.vue([45.3455, 5.831], 14); await f.calme(); await f.garde(4); await f.clic('#layer-btn'); await f.garde(7); await f.clic('#base-grid [data-base=ortho]'); await f.calme(); await f.garde(9); await f.affiche(); await f.clic('#base-grid [data-base=planhd]'); await f.calme(); await f.garde(9); await f.clic('#layer-pop .ibtn'); await f.garde(9); },
  relief: async (f) => {
    await trace(f.page); await f.pause(3000); await f.ev(() => { S = SM.S; }).catch(() => 0); await f.vue([45.3445, 5.831], 14); await f.ev(() => document.querySelector('#base-grid [data-base=ortho]').click()); await f.calme(); await f.garde(4); await f.clic('#relief-btn'); await f.page.waitForFunction(() => window.SM3D && SM3D.actif() && SM3D.pret(), null, { timeout: 90000 }); await f.calme(90000);
    await f.ev(() => SM3D.figer(true)); const n = 54;
    for (let i = 0; i <= n; i++) { const t = i / n, e = t * t * (3 - 2 * t); f.souris = [540 + 230 * Math.sin(t * 3.1), 380 - 60 * t]; await f.ev((e) => SM3D.gl.jumpTo({ center: [5.832, 45.3445], zoom: 12.8 + .9 * e, pitch: 25 + 47 * e, bearing: -20 + 95 * e }), e); await f.page.waitForFunction(() => SM3D.gl.areTilesLoaded(), null, { timeout: 25000 }).catch(() => 0); await f.image(); if (i === 40) await f.affiche(); }
    await f.garde(8);
  },
  jeu: async (f) => {   // l'assistant de création est passé hors champ
    await f.ev(() => SM.setAtelier('game')); await f.page.waitForSelector('#gw-name'); await f.page.fill('#gw-name', 'Grand jeu'); await f.page.click('#gwz-next'); await f.page.click('#gwz-next'); await f.page.click('#gwz-go'); await f.pause(1500);
    await f.ev(() => document.querySelector('#base-grid [data-base=scan25]').click()); await f.vue([45.3458, 5.8315], 15); await f.calme(); await f.pause(800); await f.garde(4);
    for (const [k, x, y] of [[0, .45, .3], [1, .78, .62], [2, .5, .72]]) {   // élément, puis sa place dans la carte (en fraction)
      await f.clic('#gstamps button.gst >> nth=' + k); await f.garde(2); const r = await f.page.locator('#map').boundingBox(); await f.va(r.x + r.width * x, r.y + r.height * y); await f.appuie(); await f.pause(900); await f.garde(7);
    }
    await f.affiche(); await f.garde(12);
  },
  imprimer: async (f) => { await trace(f.page); await f.pause(3500); await f.vue([45.3445, 5.831], 14); await f.calme(); await f.garde(4); await f.clic('#btn-pdf'); await f.garde(10); await f.clic('#pdf-ok'); await f.pause(9000); await f.garde(10); await f.affiche(); const n = 26; for (let i = 0; i <= n; i++) { await f.ev((k) => { const z = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientWidth > 500)[0]; if (z) z.scrollTop = k * Math.min(900, z.scrollHeight - z.clientHeight); }, i / n); await f.image(); } await f.garde(12); }
};
async function tourner(nav, nom) {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'astuce-')), ctx = await nav.newContext({ viewport: { width: L, height: H }, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), page = await ctx.newPage(); let num = 0;
  page.on('pageerror', (e) => console.log(nom, 'ERREUR', e.message));
  await page.addInitScript(() => { try { localStorage.setItem('fsggb.theme', 'light'); localStorage.setItem('scoutmap.accueil', 'non'); } catch (e) { /* rien */ } });
  await page.goto('http://localhost:' + srv.address().port + '/'); await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#ntf-host,.ntf,#toolhint{display:none!important}#as-s{position:fixed;z-index:2147483647;left:0;top:0;width:34px;height:34px;margin:-3px 0 0 -3px;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}#as-c{position:fixed;z-index:2147483646;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;border:4px solid #c6a24e;background:rgba(198,162,78,.28);pointer-events:none;opacity:0}' });
  const f = { page, souris: [L * .72, H * .8], pause: (ms) => page.waitForTimeout(ms), ev: (g, a) => page.evaluate(g, a),
    async image(clic) {   // une image du film ; clic = 0 à 1, onde autour de la souris
      await page.evaluate(([x, y, c]) => { let s = document.getElementById('as-s'), o = document.getElementById('as-c'); const hote = document.querySelector('dialog[open]') || document.body; if (!s) { s = document.createElement('div'); s.id = 'as-s'; s.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M4 2l15 9-6.5 1.5L9 19z" fill="#fff" stroke="#000761" stroke-width="1.6" stroke-linejoin="round"/></svg>'; o = document.createElement('div'); o.id = 'as-c'; } if (s.parentNode !== hote) hote.append(o, s); s.style.left = o.style.left = x + 'px'; s.style.top = o.style.top = y + 'px'; o.style.opacity = c == null ? 0 : 1 - c; o.style.transform = 'scale(' + (.35 + (c || 0) * .9) + ')'; }, [f.souris[0], f.souris[1], clic == null ? null : clic]);
      f.der = await page.screenshot({ type: 'jpeg', quality: 92 }); fs.writeFileSync(path.join(tmp, String(num++).padStart(4, '0') + '.jpg'), f.der);
    },
    async garde(n) { await f.image(); for (let i = 1; i < n; i++) fs.writeFileSync(path.join(tmp, String(num++).padStart(4, '0') + '.jpg'), f.der); },
    async va(x, y) { const [a, b] = f.souris, n = Math.max(5, Math.min(10, Math.round(Math.hypot(x - a, y - b) / 60))); for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); f.souris = [a + (x - a) * e, b + (y - b) * e]; await page.mouse.move(f.souris[0], f.souris[1]); await f.image(); } },
    async appuie() { await f.image(0); await page.mouse.click(f.souris[0], f.souris[1], { delay: 30 }); await f.image(.35); await f.image(.7); },
    async clic(s) { const l = page.locator(s).first(); await l.waitFor({ state: 'visible', timeout: 20000 }); await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); await f.va(r.x + r.width / 2, r.y + r.height / 2); await f.appuie(); },
    async carte(ll) { await f.large(); const [x, y] = await page.evaluate((ll) => { const p = SM.map.latLngToContainerPoint(ll), r = SM.map.getContainer().getBoundingClientRect(); return [r.left + p.x, r.top + p.y]; }, ll); await f.va(x, y); await f.appuie(); },
    async large() { if (nom === 'jeu') return; const bouge = await page.evaluate(() => { let b = false; const S = SM.S; if (S.panelOpen) { document.querySelector('#panel-close').click(); b = true; } const d = document.querySelector('#dock-toggle'); if (S.dockOpen && d && d.getAttribute('aria-expanded') === 'true' ) { d.click(); b = true; } return b; }).catch(() => false); if (bouge) await page.waitForTimeout(500); },
    vue: async (ll, z) => { await f.large(); await page.evaluate(([ll, z]) => { SM.map.setView(ll, z, { animate: false }); }, [ll, z]); },
    async calme(max = 30000) { const d = Date.now(); let bon = 0; while (Date.now() - d < max && bon < 3) { await page.waitForTimeout(200); bon = await page.evaluate(() => !document.querySelector('.calcul') && (window.SM3D && SM3D.actif() ? SM3D.gl.areTilesLoaded() : ![...document.querySelectorAll('#map .leaflet-tile')].some((e) => !e.classList.contains('leaflet-tile-loaded'))) && !(SM.S.route.wps.length > 1 && !SM.RT.route) && !/Calcul/.test((document.querySelector('#dock') || {}).textContent || '')) ? bon + 1 : 0; } },
    async affiche() { fs.writeFileSync(path.join(tmp, 'affiche.jpg'), f.der); }
  };
  await SCENES[nom](f); await ctx.close();
  const vf = 'scale=880:-2:flags=lanczos', ff = (a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  ff(['-framerate', String(IPS), '-i', path.join(tmp, '%04d.jpg'), '-vf', vf, '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '29', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', path.join(OUT, nom + '.mp4')]);
  ff(['-i', path.join(tmp, 'affiche.jpg'), '-vf', vf, '-quality', '72', path.join(OUT, nom + '.webp')]); fs.rmSync(tmp, { recursive: true });
  console.log(nom, (num / IPS).toFixed(1) + ' s', Math.round(fs.statSync(path.join(OUT, nom + '.mp4')).size / 1024) + ' Ko', Math.round(fs.statSync(path.join(OUT, nom + '.webp')).size / 1024) + ' Ko');
}
srv.listen(0, async () => {
  fs.mkdirSync(OUT, { recursive: true }); const noms = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
  for (const n of noms) await tourner(nav, n).catch((e) => { console.log(n, 'ÉCHEC', e.message.slice(0, 400)); process.exitCode = 1; });
  await nav.close(); srv.close();
});
