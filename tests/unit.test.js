// Tests automatiques de ScoutMap : calculs purs (géométrie, filtre de position, découpage en feuilles).
// Lancer : node --test tests/unit.test.js   (Node 18 ou plus, aucune dépendance à installer)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// charge un fichier du site dans un faux « window »
function load(files) {
  const win = { navigator: {}, setTimeout, clearTimeout, Math, Date };
  win.proj4 = Object.assign(() => [0, 0], { defs: () => {} });   // projections : non testées ici
  win.window = win;
  const ctx = vm.createContext(win);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
  return win;
}

test('Geo : distances, caps et formats', () => {
  const { Geo } = load(['geo.js']);
  const paris = [48.8566, 2.3522], lyon = [45.764, 4.8357];
  const d = Geo.haversine(paris, lyon);
  assert.ok(d > 389000 && d < 395000, 'Paris-Lyon ≈ 392 km, obtenu ' + d);
  assert.ok(Math.abs(Geo.bearing([45, 5], [46, 5])) < 0.01, 'plein nord = 0°');
  assert.ok(Math.abs(Geo.bearing([45, 5], [45, 6]) - 90) < 1, 'plein est ≈ 90°');
  const p = Geo.destination([45, 5], 90, 1000);
  assert.ok(Math.abs(Geo.haversine([45, 5], p) - 1000) < 1, 'destination à 1 km');
  assert.equal(Geo.fmtDist(950).replace(/\s/g, ' '), '950 m');
  assert.ok(/^1[,.]50 km$/.test(Geo.fmtDist(1500)));
  assert.equal(Geo.esc('<a href="x">'), '&lt;a href=&quot;x&quot;&gt;');
});

test('Geo : conversions d\'azimut (degrés, grades, millièmes, nord magnétique)', () => {
  const { Geo } = load(['geo.js']);
  for (const unit of ['deg', 'grd', 'mil']) {
    for (const ref of ['true', 'mag']) {
      const v = Geo.trueToUnit(123.4, unit, ref, 2.5);
      assert.ok(Math.abs(Geo.unitToTrue(v, unit, ref, 2.5) - 123.4) < 1e-6, unit + '/' + ref + ' aller-retour');
    }
  }
  assert.ok(Math.abs(Geo.trueToUnit(90, 'grd', 'true', 0) - 100) < 1e-9, '90° = 100 gr');
});

test('Position : un saut absurde est ignoré, un vrai déplacement confirmé est accepté', () => {
  const win = load(['position.js']);
  const G = win.SMGeo, got = [];
  // abonnement sans GPS réel : on alimente le filtre à la main
  win.navigator.geolocation = { watchPosition: () => 1, clearWatch: () => {} };
  const stop = G.subscribe((f) => got.push(f));
  const t0 = 1_700_000_000_000;
  G.feed(45.0, 5.0, 10, t0);
  assert.equal(got.length, 1, 'premier point émis');
  G.feed(45.5, 5.5, 10, t0 + 1000);                       // 70 km en 1 s : impossible
  assert.ok(G.dist(got.at(-1).lat, got.at(-1).lon, 45, 5) < 50, 'le saut isolé ne déplace pas le repère');
  G.feed(45.0003, 5.0, 8, t0 + 30000);                     // 33 m en 30 s : marche normale
  assert.ok(got.at(-1).lat > 45.0001, 'un déplacement normal est suivi');
  G.feed(45.2, 5.2, 8, t0 + 40000); G.feed(45.2001, 5.2, 8, t0 + 45000);   // saut confirmé par le point suivant (voiture, téléporté…)
  assert.ok(Math.abs(got.at(-1).lat - 45.2) < 0.001, 'un saut confirmé deux fois est accepté');
  stop();
});

test('Paginate : chaque point du tracé tombe dans au moins une feuille', () => {
  const { Paginate } = load(['paginate.js']);
  const line = []; for (let i = 0; i <= 200; i++) line.push([45.1 + i * 0.0009, 5.7 + Math.sin(i / 20) * 0.03]);
  for (const paper of [[210, 297], [297, 420]]) {
    const pl = Paginate.plan({ lines: [line], scale: 25000, paper, orient: 'auto', mix: true, margin: 5, overlap: 10, corridor: 6 });
    assert.ok(pl && pl.pages.length >= 1, 'au moins une feuille');
    for (const p of Paginate.densify ? Paginate.densify(line, 50) : line) {
      const inside = pl.pages.some((pg) => p[0] >= Math.min(pg.sw[0], pg.ne[0]) - 1e-9 && p[0] <= Math.max(pg.sw[0], pg.ne[0]) + 1e-9 && p[1] >= Math.min(pg.sw[1], pg.ne[1]) - 1e-9 && p[1] <= Math.max(pg.sw[1], pg.ne[1]) + 1e-9);
      assert.ok(inside, 'point ' + p + ' hors de toutes les feuilles (' + paper + ')');
    }
    pl.pages.forEach((pg, i) => assert.equal(pg.n, i + 1, 'feuilles numérotées F1, F2… dans l\'ordre'));
  }
});

test('Site : tous les scripts sont syntaxiquement valides et référencés', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const refs = [...html.matchAll(/<script src="(js\/[^"?]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 10);
  for (const r of refs) {
    const src = fs.readFileSync(path.join(__dirname, '..', r), 'utf8');
    assert.doesNotThrow(() => new vm.Script(src, { filename: r }), r);
  }
  assert.doesNotThrow(() => new vm.Script(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8')), 'sw.js');
});

test('Service worker : les tuiles SCAN 25 du serveur ScoutHub sont reconnues pour le hors connexion', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  const fn = new vm.Script(src.match(/function isTile\(url\) \{.*?\}(?= |$)/m)[0] + '\nisTile');
  const isTile = fn.runInNewContext({});
  assert.ok(isTile('https://scouthub.fsggb.workers.dev/scan25/16/33872/23460.jpg'));
  assert.ok(isTile('https://data.geopf.fr/wmts?SERVICE=WMTS&LAYER=X'));
  assert.ok(!isTile('https://fsggb.github.io/ScoutMap/js/app.js'));
});

test('Assemblage : le fichier de l\'application correspond bien aux parties de src/app/', () => {
  const { assemble } = require('../scripts/build.js');
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'js', 'app' + '.js'), 'utf8'), assemble(), 'lancez « npm run build »');
});

test('Coordonnées : tous les formats collés dans la recherche', () => {
  const { SMCoords } = load(['coords.js']);
  const near = (r, lat, lon, msg) => { assert.ok(r, msg + ' : non reconnu'); assert.ok(Math.abs(r.lat - lat) < 1e-3 && Math.abs(r.lon - lon) < 1e-3, msg + ' : ' + JSON.stringify(r)); };
  near(SMCoords.parse('45.764, 4.8357'), 45.764, 4.8357, 'décimal');
  near(SMCoords.parse('45,764 4,8357'), 45.764, 4.8357, 'virgules décimales');
  near(SMCoords.parse('N 45.764 E 4.8357'), 45.764, 4.8357, 'lettres devant');
  near(SMCoords.parse('45°45\'50"N 4°50\'08"E'), 45.76389, 4.83556, 'DMS');
  near(SMCoords.parse('45 45 50 N 4 50 8 E'), 45.76389, 4.83556, 'DMS sans symboles');
  near(SMCoords.parse('N45°45.83\' E4°50.14\''), 45.76383, 4.83567, 'degrés minutes');
  near(SMCoords.parse('44°50\'N 0°34\'O'), 44.83333, -0.56667, 'ouest en français');
  near(SMCoords.parse('https://www.google.com/maps/place/Lyon/@45.75,4.83,13z/data=!3m1!4b1!4m6!3d45.764043!4d4.835659'), 45.764043, 4.835659, 'lien Google (lieu)');
  near(SMCoords.parse('https://www.google.com/maps/@45.75,4.83,13z'), 45.75, 4.83, 'lien Google (vue)');
  near(SMCoords.parse('https://maps.google.com/?q=45.764,4.8357'), 45.764, 4.8357, 'lien Google q=');
  near(SMCoords.parse('https://www.openstreetmap.org/#map=15/45.7640/4.8357'), 45.764, 4.8357, 'lien OpenStreetMap');
  near(SMCoords.parse('https://www.geoportail.gouv.fr/carte?c=4.8357,45.764&z=15'), 45.764, 4.8357, 'lien Géoportail');
  for (const t of ['Lyon', 'rue de la paix 12', '45', '2 rue 3', '']) assert.equal(SMCoords.parse(t), null, 'pas des coordonnées : ' + t);
  assert.ok(SMCoords.isShortLink('https://maps.app.goo.gl/abc'));
});

test('Boussole : cap du téléphone à plat, incliné, droit et au-delà (jamais inversé)', () => {
  const { SMGeo } = load(['position.js']);
  const h = (a, b, g, s) => SMGeo.heading(a, b, g, s || 0);
  const near = (v, w, msg) => { const d = Math.abs(((v - w + 540) % 360) - 180); assert.ok(d < 1, msg + ' : ' + v + ' au lieu de ' + w); };
  near(h(0, 0, 0), 0, 'à plat, haut vers le nord');
  near(h(90, 0, 0), 270, 'à plat, haut vers l’ouest');
  near(h(270, 0, 0), 90, 'à plat, haut vers l’est');
  for (const beta of [30, 60, 90, 120]) { near(h(0, beta, 0), 0, 'incliné ' + beta + '° vers le nord'); near(h(270, beta, 0), 90, 'incliné ' + beta + '° vers l’est'); }
  near(h(0, 0, 0, 90), 90, 'écran en paysage');
});

test('Azimuts magnétiques : déclinaison estimée et aller-retour azimut ↔ point', () => {
  const { Geo } = load(['geo.js']);
  const d = Geo.declination(48.85, 2.35, new Date(2026, 0, 1));
  assert.ok(d > 1 && d < 3, 'Paris 2026 : environ +2° (obtenu ' + d + ')');
  const a = [45.76, 4.83], b = Geo.fromMagAz(a, 90, 300), m = Geo.magAz(a, b);
  assert.equal(m.az, 90); assert.equal(m.back, 270);
  assert.ok(Math.abs(m.dist - 300) < 1, 'distance 300 m');
});

test('Préparation à plusieurs : fusion des modifications faites en même temps', () => {
  const { SMMerge } = load(['fusion.js']);
  const wp = (id, lat, extra) => Object.assign({ id, lat, lon: 5 }, extra || {});
  const base = { name: 'Raid', route: { loop: false, wps: [wp(1, 45), wp(2, 45.1), wp(3, 45.2)] } };
  // moi : j'ajoute un point après 2 et je renomme ; l'autre : déplace le point 3 et en ajoute un à la fin
  const mine = { name: 'Raid du lac', route: { loop: false, wps: [wp(1, 45), wp(2, 45.1), wp(9, 45.15), wp(3, 45.2)] } };
  const theirs = { name: 'Raid', route: { loop: false, wps: [wp(1, 45), wp(2, 45.1), wp(3, 45.25), wp(7, 45.3)] } };
  const r = SMMerge.merge3(base, mine, theirs);
  assert.equal(r.name, 'Raid du lac', 'mon renommage est gardé');
  assert.equal(JSON.stringify(r.route.wps.map((w) => w.id)), '[1,2,9,3,7]', 'mon ajout est inséré à sa place, le leur aussi');
  assert.equal(r.route.wps[3].lat, 45.25, 'leur déplacement est appliqué');
  // suppressions des deux côtés
  const m2 = { route: { wps: [wp(1, 45), wp(3, 45.2)] } }, t2 = { route: { wps: [wp(1, 45), wp(2, 45.1)] } };
  assert.equal(JSON.stringify(SMMerge.merge3({ route: { wps: base.route.wps } }, m2, t2).route.wps.map((w) => w.id)), '[1]', 'chacun a supprimé un point : les deux suppressions comptent');
  // même valeur changée des deux côtés : la version reçue l'emporte
  assert.equal(SMMerge.merge3({ a: 1 }, { a: 2 }, { a: 3 }).a, 3);
  assert.equal(JSON.stringify(SMMerge.merge3(null, { a: 2 }, { a: 3 })), '{"a":3}', 'sans état commun : la version reçue');
});

test('Soleil : lever et coucher en France (heure légale)', () => {
  const { Geo } = load(['geo.js']);
  const t = (d) => Geo.sunTimes(45.76, 4.83, new Date(d + 'T12:00:00'));
  const ete = t('2026-06-21'), hiv = t('2026-12-21');
  assert.ok(ete.ete && !hiv.ete, 'heure d’été en juin, pas en décembre');
  assert.ok(Math.abs(ete.lever - (6 * 60 + 5)) < 20 && Math.abs(ete.coucher - (21 * 60 + 35)) < 20, 'Lyon 21 juin : lever ~6 h 05, coucher ~21 h 35 (obtenu ' + Geo.fmtMin(ete.lever) + ' / ' + Geo.fmtMin(ete.coucher) + ')');
  assert.ok(Math.abs(hiv.lever - (8 * 60 + 20)) < 15 && Math.abs(hiv.coucher - (17 * 60)) < 15, 'Lyon 21 décembre : lever ~8 h 20, coucher ~17 h 00 (obtenu ' + Geo.fmtMin(hiv.lever) + ' / ' + Geo.fmtMin(hiv.coucher) + ')');
});

// Impression : une seule orientation de page par document (certains navigateurs ignorent les pages pivotées) ;
// les feuilles d'une autre orientation sont tournées de 90° dans leur page.
test('impression : orientation de page unique, contenu pivoté', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  const doc = fs.readFileSync(path.join(__dirname, '..', 'js', 'doc.js'), 'utf8');
  assert.ok(!/@page pp|@page pl/.test(doc), 'plus de pages nommées');
  assert.ok(css.includes('.sheet.tile.rot .tile-box{'), 'règle de rotation du contenu');
  assert.ok(css.includes('article.sheet:last-of-type{break-after:auto}'), 'pas de page blanche après la dernière feuille');
});

test('Gestes : une main tremblante ne déclenche que le mouvement voulu', () => {
  const G = require('../js/gestes.js');
  let g = new G.Doigts([150, 400], [250, 400]);                       // écarter, avec un peu de rotation et de glissement
  for (let i = 1; i <= 10; i++) g.bouge([150 - 6 * i, 400 + i * 1.2], [250 + 6 * i, 400 - i]);
  assert.deepEqual([g.zoom, g.cap, g.pente], [true, false, false]);
  g = new G.Doigts([150, 400], [250, 400]);                           // tourner, l'écart varie un peu
  for (let i = 1; i <= 10; i++) { const a = i * 4 * Math.PI / 180, r = 50 + (i % 3); g.bouge([200 - r * Math.cos(a), 400 - r * Math.sin(a)], [200 + r * Math.cos(a), 400 + r * Math.sin(a)]); }
  assert.deepEqual([g.zoom, g.cap, g.pente], [false, true, false]);
  g = new G.Doigts([150, 400], [250, 405]);                           // incliner, doigts pas parfaitement ensemble
  for (let i = 1; i <= 10; i++) g.bouge([150 + i * 0.5, 400 - 6 * i], [250 - i * 0.4, 405 - 5.3 * i]);
  assert.deepEqual([g.zoom, g.cap, g.pente, g.travers], [false, false, true, true]);
  g = new G.Doigts([150, 400], [250, 400]);                           // glisser ensemble en biais : tourner et incliner à la fois
  for (let i = 1; i <= 10; i++) g.bouge([150 + 5 * i, 400 - 5 * i], [250 + 5.5 * i, 400 - 4.6 * i]);
  assert.deepEqual([g.mode, g.zoom, g.cap], ['ensemble', false, false]);
  g = new G.Doigts([150, 400], [250, 400]);                           // un doigt tourne autour de l'autre
  for (let i = 1; i <= 10; i++) { const a = i * 4 * Math.PI / 180; g.bouge([150, 400], [150 + 100 * Math.cos(a), 400 + 100 * Math.sin(a)]); }
  assert.deepEqual([g.mode, g.zoom], ['cap', false]);
  g = new G.Doigts([150, 400], [250, 400]).bouge([148, 402], [252, 399]);
  assert.equal(g.mode, null, 'un tremblement ne fait rien');
  const s = new G.Souris().bouge(3, 2); assert.equal(s.actif, false);
  assert.equal(s.bouge(60, 12).actif, true);
  const m = new G.Molette();
  assert.equal(m.garde(0, 3, 1000), false); assert.equal(m.garde(0, 6, 1020), true); assert.equal(m.garde(20, 6, 1040), false);
  assert.equal(G.penteMax(20), 85); assert.ok(G.penteMax(3) < 25);
});

test('Soleil : hauteur, direction, lever et coucher', () => {
  const Lu = require('../js/lumiere.js'), deg = 180 / Math.PI;
  const midi = Lu.soleil(Date.UTC(2026, 5, 21, 11, 53), 48.8566, 2.3522);          // solstice d'été à Paris, midi solaire
  assert.ok(Math.abs(midi.haut * deg - 64.6) < 0.4, 'hauteur ' + midi.haut * deg);
  assert.ok(Math.abs(Math.abs(midi.cap * deg) - 180) < 3, 'plein sud ' + midi.cap * deg);
  assert.ok(Math.sin(Lu.soleil(Date.UTC(2026, 5, 21, 6, 0), 48.8566, 2.3522).cap) > 0, 'à l\'est le matin');
  const b = Lu.bascule(Date.UTC(2026, 11, 22, 12, 0), 48.8566, 2.3522);             // Paris, 22 décembre : coucher vers 16 h 56
  assert.ok(b.jour && Math.abs(b.quand - Date.UTC(2026, 11, 22, 15, 56)) < 4 * 60000, new Date(b.quand).toISOString());
});

test('Ombres : longueur et côté', () => {
  const Lu = require('../js/lumiere.js'), n = 60, h = new Float32Array(n * n); h[30 * n + 30] = 0;
  for (let j = 20; j < 40; j++) h[j * n + 30] = 10;                                  // un mur nord-sud de 10 m, cases de 1 m
  const o = Lu.ombres(h, n, n, 1, { cap: Math.PI / 2, haut: Math.PI / 4 }, null).force;   // soleil à l'est, à 45° : ombre de 10 m vers l'ouest
  assert.ok(o[30 * n + 25] > 0.9); assert.ok(o[30 * n + 15] < 0.1); assert.ok(o[30 * n + 35] < 0.1);
});

test('Ce qu\'on voit d\'ici : un mur cache ce qui est derrière', () => {
  const Lu = require('../js/lumiere.js');
  const v = Lu.visible((x, y) => (x > 50 && x < 60 ? 20 : 0), 1.7, 500, 200), en = (x, y) => v[Math.floor((y + 500) / 5) * 200 + Math.floor((x + 500) / 5)];
  assert.equal(en(-300, 0), 2); assert.equal(en(200, 0), 1); assert.equal(en(30, 0), 2); assert.equal(en(490, 490), 0);
});

test('vidéo : le fichier WebM a sa durée, ses paquets et des repères qui tombent juste', () => {
  const W = require('../js/webm.js'), ims = [];
  for (let i = 0; i < 130; i++) ims.push({ data: new Uint8Array(200 + i).fill(i), t: i * 1000 / 30, cle: i % 60 === 0 });
  const b = Buffer.concat(W.fichier({ w: 640, h: 360, codec: 'V_VP8', images: ims, duree: 130000 / 30 }));
  assert.equal(b.readUInt32BE(0), 0x1A45DFA3);
  const paquets = []; for (let i = -1; (i = b.indexOf(Buffer.from([0x1F, 0x43, 0xB6, 0x75]), i + 1)) >= 0;) paquets.push(i);
  assert.equal(paquets.length, 3);
  const seg = b.indexOf(Buffer.from([0x18, 0x53, 0x80, 0x67])), l = Math.clz32(b[seg + 4]) - 23, debut = seg + 4 + l, vus = [];
  for (let i = -1; (i = b.indexOf(Buffer.from([0xF1, 0x86]), i + 1)) >= 0 && i < paquets[0];) vus.push(b.readUIntBE(i + 2, 6) + debut);
  assert.deepEqual(vus, paquets);
  assert.ok(Math.abs(b.readDoubleBE(b.indexOf(Buffer.from([0x44, 0x89, 0x88])) + 3) - 4333.33) < 0.01);
});

test('vidéo : le fichier MP4 a sa table avant les images, des places justes et garde l\'ordre d\'affichage', () => {
  const M = require('../js/mp4.js'), ims = [], ordre = [0, 3, 1, 2];   // images 1 et 2 comprimées après la 3
  for (let i = 0; i < 68; i++) ims.push({ data: new Uint8Array(100 + i).fill(i), t: (i - i % 4 + ordre[i % 4]) * 1000 / 30, cle: i % 60 === 0 });
  const b = Buffer.concat(M.fichier({ w: 640, h: 360, images: ims, duree: 68000 / 30, avcc: new Uint8Array([1, 100, 0, 40]) }));
  const at = (s) => b.indexOf(s) + 4, lots = b.readUInt32BE(at('stco') + 4), vus = [];
  for (let p = 0, l = 0; p < b.length; p += l) { l = b.readUInt32BE(p); vus.push(b.toString('latin1', p + 4, p + 8)); }
  assert.deepEqual(vus, ['ftyp', 'moov', 'mdat']);
  assert.equal(lots, 3);
  for (let k = 0; k < lots; k++) { const p = b.readUInt32BE(at('stco') + 8 + 4 * k); assert.equal(b[p], k * 30); assert.equal(b[p - 1], k ? k * 30 - 1 : 't'.charCodeAt(0)); }
  assert.equal(b.readUInt32BE(at('mvhd') + 16), 204000);
  const e = [], p = at('ctts'); for (let k = 0; k < b.readUInt32BE(p + 4); k++) for (let j = 0; j < b.readUInt32BE(p + 8 + 8 * k); j++) e.push(b.readUInt32BE(p + 12 + 8 * k));
  const recul = b.readUInt32BE(at('elst') + 12); e.forEach((x, i) => assert.equal(i * 3000 + x - recul, Math.round(ims[i].t * 90)));
});

test('météo : mêmes unités quel que soit le service, et temps interpolé entre deux heures', () => {
  const M = require('../js/meteo.js');
  const o = M.deOpenMeteo({ hourly: { time: [3600, 7200], temperature_2m: [10, 12], relative_humidity_2m: [80, 70], dew_point_2m: [6, 6], precipitation: [0, 2], weather_code: [1, 61], cloud_cover_low: [20, 60], cloud_cover_mid: [0, 0], cloud_cover_high: [0, 0], visibility: [40000, 10000], wind_speed_10m: [10, 20], wind_direction_10m: [350, 10], wind_gusts_10m: [20, 40] } });
  const m = M.a(o.heures, 5400e3);
  assert.equal(m.temp, 11); assert.equal(m.bas, 40); assert.equal(Math.round(m.vis), 20000);
  assert.ok(m.dir < 1 || m.dir > 359, 'le vent tourne par le nord : ' + m.dir);
  assert.equal(o.heures[0].base, 500);
  assert.equal(M.a(o.heures, 1e9), null, 'hors de la prévision : on ne sait pas');
  const n = M.deMet({ properties: { timeseries: [{ time: '2026-12-23T13:00:00Z', data: { instant: { details: { air_temperature: 0, relative_humidity: 90, cloud_area_fraction_low: 64, wind_speed: 10, wind_from_direction: 340, dew_point_temperature: -2 } }, next_1_hours: { summary: { symbol_code: 'snow' }, details: { precipitation_amount: 1 } } } }] } });
  assert.equal(n.heures[0].vent, 36); assert.equal(M.mots(n.heures[0]), 'Neige'); assert.ok(n.heures[0].visEstimee);
});
test('astres : lune et planètes à leur place (valeurs de référence : PyEphem)', () => {
  const A = require('../js/astres.js'), M = require('../js/meteo.js'), D = 180 / Math.PI;
  assert.ok(A.lune(Date.UTC(2026, 11, 24, 1, 28), 45, 5).eclat > 0.99); assert.ok(A.lune(Date.UTC(2026, 11, 9, 0, 52), 45, 5).eclat < 0.01);
  assert.equal(A.phase(A.lune(Date.UTC(2026, 11, 24, 1, 28), 45, 5).age), 'pleine lune');
  const t = Date.parse('2026-12-23T20:00Z'), l = A.lune(t, 45.34, 5.82), p = A.planetes(t, M.voute(t, 45.34, 5.82)), ref = {"Lune": [96.46, 45.85, null], "Mercure": [281.47, -45.95, -0.66], "Vénus": [349.21, -57.68, -4.35], "Mars": [57.79, -13.88, 0.06], "Jupiter": [65.52, -4.7, -2.21], "Saturne": [219.34, 38.41, 0.82], "Uranus": [136.08, 59.13, 5.6], "Neptune": [225.37, 34.06, 7.88]};
  assert.ok(l.rayon * D * 2 > 0.49 && l.rayon * D * 2 < 0.57, 'taille de la lune : un demi-degré');
  [['Lune', l]].concat(p.map((x) => [x.nom, x])).forEach(([n, x]) => { const [cap, haut, mag] = ref[n], e = Math.hypot(x.haut * D - haut, (((x.cap * D - cap + 540) % 360) - 180) * Math.cos(haut / D)); assert.ok(e < 0.12, n + ' : écart de ' + e.toFixed(3) + '°'); if (mag != null) assert.ok(Math.abs(x.mag - mag) < 0.3, n + ' : éclat ' + x.mag); });
});

test('couleur du ciel : bleu à midi, roux du côté du soleil couchant, plus pâle dans un air chargé', () => {
  const A = require('../js/astres.js'), R = Math.PI / 180, vif = (c) => (c[2] - c[0]) / c[2];
  const midi = A.ciel(50 * R, 0.1, 0.5), soir = A.ciel(2 * R, 0.1, 0.45), sale = A.ciel(50 * R, 0.6, 0.5);
  assert.ok(midi.zenith[2] > 1.8 * midi.zenith[0], 'bleu : ' + midi.zenith); assert.ok(vif(midi.zenith) > vif(sale.zenith));
  assert.ok(soir.im[40 * 4] > 1.15 * soir.im[40 * 4 + 2], 'roux au couchant'); assert.ok(midi.im.every((v) => v >= 0 && v <= 1.0001));
  const p = A.passages((t) => Math.sin(t / 86400000 * 2 * Math.PI), 0, 0); assert.ok(Math.abs(p.coucher - 43200000) < 60000 && p.lever == null);
});

test('ciel : le dos du téléphone tenu droit regarde l’horizon, dans la bonne direction', () => {
  const M = require('../js/meteo.js');
  let r = M.regard(0, 90, 0); assert.ok(Math.abs(r.haut) < 0.01 && (r.cap < 0.01 || r.cap > 359.99), JSON.stringify(r));
  r = M.regard(270, 90, 0); assert.ok(Math.abs(r.cap - 90) < 0.01, 'tourné vers l’est : ' + r.cap);
  r = M.regard(0, 135, 0); assert.ok(Math.abs(r.haut - 45) < 0.01, 'levé vers le ciel : ' + r.haut);
  assert.equal(M.lumiere(-0.5, null).mot, 'nuit'); assert.equal(M.lumiere(1, null).mot, 'très forte');
});

test('météo : « fiable » seulement si deux services proches dans le temps sont d’accord', () => {
  const M = require('../js/meteo.js'), H = 3600e3, a = { temp: 10, vent: 10, pluie: 0, bas: 20, moyen: 0, haut: 0 }, b = Object.assign({}, a, { pluie: 2 });
  assert.equal(M.fiabilite(24 * H, 0, a, a).note, 2);
  assert.equal(M.fiabilite(24 * H, 0, a, null).note, 1);
  assert.equal(M.fiabilite(24 * H, 0, a, b).note, 1);
  assert.equal(M.fiabilite(8 * 24 * H, 0, a, a).note, 0);
});

test('étoiles : l’étoile polaire est au nord, à la hauteur de la latitude', () => {
  const M = require('../js/meteo.js'), v = M.voute(Date.UTC(2026, 6, 1, 22), 45, 5), d = M.etoile(37.95, 89.26);
  const p = [0, 1, 2].map((i) => v[i] * d[0] + v[3 + i] * d[1] + v[6 + i] * d[2]);
  assert.ok(Math.abs(Math.asin(p[2]) * 57.2958 - 45) < 0.8); assert.ok(p[1] > 0 && Math.abs(p[0]) < 0.02);
});

test('neige au sol : la limite sépare le sol nu du sol blanc, et descend quand il a neigé', () => {
  const N = require('../js/neige.js'), pts = [];
  for (let z = 200; z < 3000; z += 10) pts.push([z, z > 1400], [z, z > 1450]);
  const l = N.limite(pts); assert.ok(l >= 1350 && l <= 1500, 'limite : ' + l);
  assert.equal(N.limite(pts.map((p) => [p[0], false])), Infinity); assert.equal(N.limite(pts.map((p) => [p[0], true])), -1000); assert.equal(N.limite([]), null);
  const h = (pluie, temp) => [0, 1, 2, 3].map((i) => ({ t: i * 3600000, pluie, temp }));
  assert.ok(N.fraiche(1400, h(2, -2), 0, 4 * 3600000, 600) < 600, 'il neige jusqu’au village'); assert.equal(N.fraiche(1400, h(2, 12), 0, 4 * 3600000, 600), 1400); assert.equal(N.fraiche(1400, h(0, -5), 0, 4 * 3600000, 600), 1400);
});

test('mer de nuages : vallées couvertes et hauteurs dégagées, sinon rien', () => {
  const N = require('../js/neige.js'), pts = [];
  for (let i = 0; i < 1000; i++) { const z = 400 + (i * 7919) % 2000; pts.push([z, z > 900]); }
  const m = N.mer(pts); assert.ok(m > 700 && m < 950, 'dessus : ' + m);
  assert.equal(N.mer(pts.map((p, i) => [p[0], i % 2 === 0])), null, 'nuages quelconques'); assert.equal(N.mer(pts.map((p) => [p[0], true])), null);
});

test('webcams : liste valable, sans caméra à adresse chiffrée', () => {
  const l = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/webcams.json'), 'utf8'));
  assert.ok(l.length > 300); l.forEach((c) => { assert.ok(c[0] > 41 && c[0] < 52 && c[1] > -6 && c[1] < 10); assert.match(c[3], /^https?:\/\/[^/]*[a-z]/i); });
});

test('changement de nom de ScoutHub : les deux adresses sont prévues partout', () => {
  const lit = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), html = lit('index.html');
  (html.match(/<script[^>]*src="\/(?:ScoutHub|intranet)\/[^>]*>/g) || []).forEach((s) => assert.match(s, /onerror="hubAutre\(this\)"/));
  assert.match(html, /function hubAutre/); assert.match(lit('sw.js'), /\(ScoutHub\|intranet\)/); assert.match(lit('src/app/01-fonds-scan25.js'), /\/intranet\/config\.js/);
});

test('sommets : nommés seulement si rien ne les cache, et champ de la caméra', () => {
  const R = require('../js/reperes.js'), o = { lat: 45, lon: 6, alt: 502 }, nord = (km) => 45 + km / 111.195;
  const l = [{ nom: 'Proche', imp: 3, lat: nord(4), lon: 6 }, { nom: 'Caché', imp: 1, lat: nord(9), lon: 6 }, { nom: 'Géant', imp: 1, lat: nord(20), lon: 6 }];
  const en = (x, y) => Math.abs(y - 4000) < 200 ? 1200 : Math.abs(y - 9000) < 200 ? 1300 : Math.abs(y - 20000) < 500 ? 5000 : 500;
  assert.deepEqual(R.visibles(l, o, en).map((s) => s.nom), ['Géant', 'Proche']);
  assert.ok(Math.abs(R.champ(1280, 720, 1280, 720, 64) - 38.7) < 0.5, 'paysage'); assert.ok(Math.abs(R.champ(720, 1280, 390, 693, 64) - 64) < 0.2, 'portrait : le grand côté est vertical');
  assert.equal(R.lire({ features: [{ geometry: { coordinates: [6, 45] }, properties: { toponyme: 'Mont', importance: '2', nature: 'Pic' } }, { properties: {} }] }).length, 1);
});

test('caméra : l’erreur de la boussole est retrouvée d’après la ligne de crête', () => {
  const C = require('../js/calage.js'), rad = Math.PI / 180, w = 90, h = 160;
  const en = (x, y) => { const a = Math.atan2(x, y), d = Math.hypot(x, y); return d > 3500 && d < 4500 ? 900 + 420 * Math.sin(a * 5) + 300 * Math.sin(a * 11 + 1) + 160 * Math.sin(a * 23) : 0; };
  const H = C.horizon(en, 2), vrai = { cap: 150, haut: 9, champ: 64 }, px = new Uint8ClampedArray(w * h * 4), ty = Math.tan(32 * rad), th = vrai.haut * rad;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5 - w / 2) / (h / 2) * ty, v = (h / 2 - y - 0.5) / (h / 2) * ty, av = Math.cos(th) - v * Math.sin(th), z = Math.sin(th) + v * Math.cos(th);
    const ciel = Math.atan2(z, Math.hypot(u, av)) / rad > C.lireH(H, vrai.cap + Math.atan2(u, av) / rad), o = (y * w + x) * 4, c = ciel ? 210 : 70 + (x * 7 + y * 13) % 40; px[o] = px[o + 1] = px[o + 2] = c; px[o + 3] = 255;
  }
  const m = C.caler(C.crete(px, w, h), w, h, H, { cap: 163, haut: 7, champ: 64 }, 35, 7);
  assert.ok(m.sur); assert.ok(Math.abs(m.dc + 13) <= 1, 'cap ' + m.dc); assert.ok(Math.abs(m.dh - 2) < 1, 'hauteur ' + m.dh);
  const plat = C.caler(C.crete(px, w, h), w, h, new Float32Array(720), { cap: 163, haut: 7, champ: 64 }, 35, 7); assert.ok(!plat || !plat.sur, 'horizon plat : rien à caler');
});

test('gestes : deux doigts qui tournent et s’écartent', () => {
  const G = require('../js/gestes.js'), p = [[-50, 0], [50, 0]], q = [[0, -100], [0, 100]], e = G.entre(p, q);
  assert.ok(Math.abs(e.zoom - 2) < 1e-9 && Math.abs(Math.abs(e.deg) - 90) < 1e-9, JSON.stringify(e));
});

test('rues photographiées : lecture d’une tuile vectorielle', () => {
  const lire = require('../js/rues.js').lire;
  const bloc = (n, o) => [n << 3 | 2, o.length, ...o], nom = [...Buffer.from('sequences')];
  const formes = bloc(4, [9, 0, 0, 10, 128, 32, 0]), couche = [...bloc(1, nom), ...bloc(2, formes), 40, 128, 32];
  assert.deepEqual(lire(Uint8Array.from(bloc(3, couche)).buffer), [[0, 0, 0.5, 0]]);
  assert.deepEqual(lire(new ArrayBuffer(0)), []);
});

test('réserve de relief : les altitudes ressortent à quelques centimètres près, les trous restent des trous', () => {
  const ctx = { window: {}, navigator: {}, localStorage: { getItem: () => null } }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/reseau.js'), 'utf8'), ctx);
  const V = ctx.window.SMReseau, g = new Float32Array(260 * 260).map((v, i) => 1000 + 3800 * Math.abs(Math.sin(i / 900)) + (i % 7) / 10); g[500] = -99999;
  const o = V.decoder(V.coder(g));
  assert.equal(o.length, g.length); assert.equal(o[500], -99999);
  g.forEach((v, i) => { if (i !== 500) assert.ok(Math.abs(v - o[i]) < 0.05, i + ' ' + v + ' ' + o[i]); });
  assert.equal(V.econome(), false);
});

test('Geo.nettoyer : un projet ouvert ne peut ni injecter de code ni casser l’application', () => {
  const { Geo } = load(['geo.js']);
  const mauvais = '#f00" onload="alert(1)';
  const p = Geo.nettoyer({ name: 'Camp <b>', color: mauvais, route: { color: mauvais, wps: [{ lat: 45, lon: 5, name: 'A' }, { lat: 'x', lon: 5 }, null, { lat: 95, lon: 5 }] }, points: [{ id: '1"><script>', lat: 45, lon: 5, name: 'Point' }] });
  const texte = JSON.stringify(p);
  assert.ok(!/onload="|<script>/.test(texte.replace(/\\"/g, '"')), texte);
  assert.equal(p.route.wps.length, 1, 'seuls les points valables restent');
  assert.equal(p.route.wps[0].name, 'A');
});

test('Geo : aucun azimut « 360,0° » et aucune minute ou seconde à 60', () => {
  const { Geo } = load(['geo.js']);
  assert.ok(!/360/.test(Geo.fmtAz(359.99, 'deg', 'true', 0)), Geo.fmtAz(359.99, 'deg', 'true', 0));
});

test('Service worker : pages et scripts obligatoires, images facultatives', () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.ok(/const vital/.test(sw) && /if \(!r\.ok\) throw/.test(sw), 'une mise à jour incomplète doit garder l’ancienne version');
});

test('Geo.reunir : deux parcelles voisines ne font plus qu’un contour, même quand leurs sommets ne tombent pas en face', () => {
  const { Geo } = load(['geo.js']); const K = 111320 * Math.cos(47 * Math.PI / 180), aire = l => { let s = 0; l.forEach((p, i) => { const q = l[(i + 1) % l.length]; s += (p[1] - 2) * K * (q[0] - 47) * 110540 - (q[1] - 2) * K * (p[0] - 47) * 110540; }); return Math.abs(s / 2); };
  const g = (x, y) => [47 + y / 110540, 2 + x / (111320 * Math.cos(47 * Math.PI / 180))], anneau = l => l.concat([l[0]]).map(q => g(q[0], q[1]));
  const a = anneau([[0, 0], [100, 0], [100, 100], [0, 100]]), b = anneau([[100, 0], [200, 0], [200, 60], [100.1, 60]]), loin = anneau([[500, 0], [550, 0], [550, 50], [500, 50]]);
  const z = Geo.reunir([a, b, loin]); assert.equal(z.length, 2); assert.ok(Math.abs(aire(z[0]) - 16000) < 60, String(aire(z[0]))); assert.ok(Math.abs(aire(z[1]) - 2500) < 10);
  assert.equal(Geo.reunir([a, a.slice().reverse()].slice(0, 1)).length, 1); assert.equal(Geo.reunir([]).length, 0);
  assert.ok(Geo.dedans(g(50, 50), a)); assert.ok(!Geo.dedans(g(150, 50), a));
  const l = Geo.simplifie([[0, 0], [50, 0.2], [100, 0], [100, 100], [0, 100], [0, 0]].map(q => g(q[0], q[1])), 1); assert.equal(l.length, 5);
});

test('Page exportée : toutes les feuilles de style locales sont incluses (sinon la carte reste vide hors du site)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), src = fs.readFileSync(path.join(__dirname, '..', 'src/app/11-projets-fichiers.js'), 'utf8');
  const re = new RegExp(/html\.replace\(\/(<link rel="stylesheet".+?)\/g, function/.exec(src)[1], 'g'), locales = html.match(/<link rel="stylesheet" href="(?!https?:)[^>]+>/g);
  assert.ok(locales.length >= 3); assert.equal(html.match(re).length, locales.length);
});
