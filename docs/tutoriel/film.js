'use strict';
/* Tournage d'un tutoriel, en deux passes sur le même scénario (voir itineraire.js) :
     node docs/tutoriel/film.js repere itineraire <dossier>    répétition : clique partout une fois, note où est chaque bouton et le temps de chargement
     node docs/tutoriel/film.js tourne itineraire <dossier>    tournage : filme sans interruption ; avant chaque clic, attend que TOUT soit chargé
   Le tournage écrit images/*.jpg (chacune datée) et journal.json : chaque action, à la milliseconde. montage.py s'en sert pour couper
   les attentes, dessiner la souris, et poser la voix et les sous-titres. Aucune coupe ne se fait donc au jugé. */
const fs = require('fs'), path = require('path'), http = require('http'), { chromium } = require('playwright');
const [, , passe, nom, dossier, seul] = process.argv, S = require('./' + nom + '.js'), RACINE = path.join(__dirname, '../..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
const serveur = http.createServer((q, r) => { const f = path.join(RACINE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r); });

(async () => {
  await new Promise((ok) => serveur.listen(0, ok));
  fs.mkdirSync(path.join(dossier, 'images'), { recursive: true });
  const film = passe === 'tourne', fRep = path.join(dossier, 'repere.json'), repere = film ? JSON.parse(fs.readFileSync(fRep)) : {}, journal = [], images = [], t0 = Date.now(), temps = () => Date.now() - t0;
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERREUR', e.message));
  const enCours = new Set(); let calme = Date.now(), num = 0, souris = [900, 640], cle = '';
  page.on('request', (r) => { enCours.add(r); }); ['requestfinished', 'requestfailed'].forEach((n) => page.on(n, (r) => { enCours.delete(r); calme = Date.now(); }));
  const note = (quoi, plus) => journal.push(Object.assign({ t: temps(), etape: cle, quoi }, plus));

  // Tout est chargé : plus de requête depuis un instant, toutes les tuiles visibles posées, plus aucun calcul ni roue d'attente
  async function pret(max = 45000) {
    const d = Date.now(); let bon = 0;
    while (Date.now() - d < max) {
      const ok = !enCours.size && Date.now() - calme > 350 && await page.evaluate(() => {
        const vu = (e) => { const r = e.getBoundingClientRect(); return r.width && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
        const relief = window.SM3D && SM3D.actif();
        if (document.querySelector('.charge, .calcul')) return false;
        if (relief ? !SM3D.pret() || SM3D.gl.isMoving() || !SM3D.gl.areTilesLoaded() : [...document.querySelectorAll('#map .leaflet-tile')].some((e) => vu(e) && !e.classList.contains('leaflet-tile-loaded'))) return false;
        const a = document.querySelector('.ci-att'); if (a && !a.hidden) return false;
        if (window.SM && SM.S.route.wps.length > 1 && !SM.RT.route) return false;
        return [...document.images].every((i) => i.complete || !vu(i));
      }).catch(() => false);
      bon = ok ? bon + 1 : 0; if (bon >= (await page.evaluate(() => !!(window.SM3D && SM3D.actif())).catch(() => 0) ? 9 : 3)) return Date.now() - d; await page.waitForTimeout(120);
    }
    console.log('  chargement incomplet après', max / 1000, 's :', cle, [...enCours].slice(0, 3).map((r) => r.url().slice(0, 90))); return max;
  }
  const f = {
    page, pause: (ms) => page.waitForTimeout(ms),
    boite: (s) => page.locator(s).first().boundingBox(),
    async va(x, y, ms) {
      const [a, b] = souris, dist = Math.hypot(x - a, y - b); ms = ms || Math.max(350, Math.min(950, dist * 1.5)); const n = Math.max(6, Math.round(ms / 40)), d = Date.now(); note('va', { de: [a, b], a: [x, y], ms });
      for (let i = 1; i <= n; i++) { const k = i / n, e = k * k * (3 - 2 * k); await page.mouse.move(a + (x - a) * e, b + (y - b) * e); const r = d + ms * k - Date.now(); if (r > 0) await page.waitForTimeout(r); } souris = [x, y]; note('la');
    },
    async ou(s) {   // pendant la répétition, on mesure ; pendant le tournage, on va là où la répétition l'a trouvé (et on vérifie qu'il y est)
      const k = cle + ' ' + s, l = page.locator(s).first(); await l.waitFor({ state: 'visible', timeout: 15000 }); await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(), p = [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
      if (!film) repere[k] = p; else if (!repere[k] || Math.hypot(repere[k][0] - p[0], repere[k][1] - p[1]) > 4) { console.log('  a bougé depuis la répétition :', k, repere[k], '→', p); repere[k] = p; } return repere[k];
    },
    async appuie(o) { await page.waitForTimeout(140); note('clic', { droit: !!(o && o.droit) }); await page.mouse.click(souris[0], souris[1], { button: o && o.droit ? 'right' : 'left', delay: 60 }); if (o && o.apres) { await page.waitForTimeout(300); await o.apres(); } await page.waitForTimeout(120); const ms = await pret(); note('pret', { ms }); if (!film) console.log('  ', cle, 'chargé en', ms, 'ms'); },
    async clic(s, o) { await pret(); await f.va(...await f.ou(s)); await f.appuie(o); },
    async survole(s) { await f.va(...await f.ou(s)); },
    point: (ll) => page.evaluate((ll) => { const p = SM.map.latLngToContainerPoint(ll), r = SM.map.getContainer().getBoundingClientRect(); return [r.left + p.x, r.top + p.y]; }, ll),
    async carte(ll, o) { await pret(); await f.va(...await f.point(ll)); await f.appuie(o); },
    vue: (ll, z) => page.evaluate(([ll, z]) => { SM.map.setView(ll, z, { animate: false }); }, [ll, z]),
    async glisse(a, b) { await pret(); await f.va(...(await f.point(a)).map((v, i) => i ? v - 14 : v)); note('prend'); await page.mouse.down(); const q = await f.point(b); await f.va(q[0], q[1] - 14, 1300); await page.mouse.up(); note('lache'); await page.waitForTimeout(150); const ms = await pret(); note('pret', { ms }); },
    async taper(t) { note('tape'); for (const c of t) { await page.keyboard.type(c); await page.waitForTimeout(45); } await page.waitForTimeout(500); const ms = await pret(); note('pret', { ms }); }
  };
  let cdp = null;
  if (film) {
    cdp = await ctx.newCDPSession(page);
    cdp.on('Page.screencastFrame', (e) => { const n = `images/${String(num++).padStart(6, '0')}.jpg`; images.push([Math.round(e.metadata.timestamp * 1000 - t0), n]); fs.writeFile(path.join(dossier, n), Buffer.from(e.data, 'base64'), () => { }); cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => { }); });
  }
  await page.goto(`http://localhost:${serveur.address().port}/index.html`); await page.addStyleTag({ content: '#ntf-host{display:none!important}' }); await page.waitForTimeout(1200); if (S.prepare) await S.prepare(page); await pret();
  if (film) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 });
  for (const e of S.etapes) {
    cle = e.cle; if (e.carton || e.film) continue; if (seul && e.cle === seul) break;
    console.log(cle); if (e.avantFilm) await e.avantFilm(page); const att = await pret(); if (film && images.length) { await page.evaluate(() => { document.body.style.outline = '0 solid ' + (window.__o = window.__o === 'red' ? 'blue' : 'red'); }); }
    await page.waitForTimeout(150); note('debut', { attente: att, souris: souris.slice() });
    try {
      if (e.faire) await e.faire(f);
      if (e.images) {   // mouvement de caméra : image par image, chacune prise une fois le paysage complet
        const v = e.images, n = film ? v.n : 3; await v.prepare(page); await pret(20000); if (film) await cdp.send('Page.stopScreencast');
        for (let i = 0; i < n; i++) {
          await v.pas(page, i / (n - 1)); if (v.pret) { const d = Date.now(); while (Date.now() - d < 4000 && !(await page.evaluate(v.pret))) await page.waitForTimeout(60); }
          if (film) { const im = `images/${cle}-${String(i).padStart(4, '0')}.jpg`; await page.screenshot({ path: path.join(dossier, im), type: 'jpeg', quality: 93 }); if (!i) note('suite', { ips: v.ips, n, prefixe: `images/${cle}-`, curseur: v.curseur ? await f.boite(v.curseur) : null }); }
        }
        await pret(15000); if (film) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 });
      }
    } catch (er) { console.log('  RATÉ', cle, er.message.split('\n')[0]); await page.screenshot({ path: path.join(dossier, 'rate-' + cle + '.png') }); }
    await page.waitForTimeout(250); note('fin', { souris: souris.slice() }); if (!film) await page.screenshot({ path: path.join(dossier, 'rep-' + cle + '.png') });
  }
  await page.waitForTimeout(400); if (film) { await cdp.send('Page.stopScreencast'); fs.writeFileSync(path.join(dossier, 'journal.json'), JSON.stringify({ journal, images })); console.log(images.length, 'images en', Math.round(temps() / 1000), 's'); } else fs.writeFileSync(fRep, JSON.stringify(repere, null, 1));
  await nav.close(); serveur.close();
})().catch((e) => { console.error(e); process.exit(1); });
