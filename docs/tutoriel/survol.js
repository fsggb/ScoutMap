'use strict';
/* Vidéo 2 : voir et filmer son parcours en 3D. Une étape = une phrase dite (dire), et ce qu'on fait pendant (faire). Voir film.js.
   avant : part de la phrase écoulée avant que l'action commence (0 à 1). */
const A = [45.34024, 5.8155], B = [45.35194, 5.83432], C = [45.33928, 5.84644];
module.exports = {
  cle: 'vol', titre: 'Survoler son parcours en 3D', fichier: 'tuto-vol',
  prepare: async (p) => {   // un parcours déjà tracé
    await p.evaluate((w) => SM.loadProject({ app: 'ScoutMap', v: 1, name: '', rail: 'route', route: { name: 'Tour de Chartreuse', wps: w.map((q) => ({ lat: q[0], lon: q[1] })) } }), [A, B, C]);
    await p.waitForTimeout(4000); await p.evaluate(() => SM.map.setView([45.3445, 5.831], 14, { animate: false }));
  },
  etapes: [
    { cle: 'titre', carton: ['Survoler son parcours', 'IGR ScoutMap, la 3D'], dire: 'Votre itinéraire est tracé. Voici comment le voir en relief, puis en faire un petit film à partager.' },
    { cle: 'fonds', dire: 'Pour changer de carte, cliquez sur Fonds et infos.', avant: 0.3, faire: (f) => f.clic('#layer-btn') },
    { cle: 'photos', dire: 'Voici les photos aériennes. La croix referme le choix.', avant: 0.1, faire: async (f) => { await f.clic('#base-grid [data-base=ortho]'); await f.pause(900); await f.clic('#layer-pop .ibtn'); } },
    { cle: 'relief', dire: 'Le bouton 3D met la carte en relief.', avant: 0.3, faire: (f) => f.clic('#relief-btn') },
    { cle: 'tourner', dire: 'Vous pouvez alors tourner autour du parcours, et vous en approcher.', images: { ips: 15, n: 90, prepare: (p) => p.evaluate(() => { SM3D.figer(true); window.V0 = { c: [5.832, 45.3445], z: 13.0 }; }), pas: (p, t) => p.evaluate((t) => { const e = t * t * (3 - 2 * t); SM3D.gl.jumpTo({ center: V0.c, zoom: 12.9 + 0.35 * e, pitch: 45 + 12 * e, bearing: -10 + 70 * e }); }, t), pret: () => SM3D.pret() } },
    { cle: 'simulation', dire: 'Dans le menu Outils, la simulation survole votre parcours.', avant: 0.15, faire: async (f) => { await f.clic('.menu-btn:has-text("Outils")'); await f.clic('#dropdown .mi:has-text("Simulation du parcours")'); } },
    { cle: 'filmer', dire: 'Réglez la hauteur et la vitesse, puis cliquez sur Exporter en vidéo.', avant: 0.45, faire: async (f) => { await f.survole('#sim-haut'); await f.pause(500); await f.survole('#sim-video'); } },
    { cle: 'survol', dire: 'Vous obtenez un film du parcours, à partager avec votre groupe.', film: 'survol.mp4' },
    { cle: 'fin', carton: ['Bon survol !', 'La vidéo s’envoie comme n’importe quel fichier.'], dire: 'Il ne reste plus qu’à l’envoyer à votre groupe, avant le départ. Bon survol !' }
  ]
};
