'use strict';
/* Vidéo 3 : le ciel et la météo. Une étape = une phrase dite (dire), et ce qu'on fait pendant (faire). Voir film.js.
   avant : part de la phrase écoulée avant que l'action commence (0 à 1). */
const A = [45.34024, 5.8155], B = [45.35194, 5.83432], C = [45.33928, 5.84644];
module.exports = {
  cle: 'ciel', titre: 'Ciel et météo', fichier: 'tuto-ciel',
  prepare: async (p) => {   // un parcours déjà tracé
    await p.evaluate((w) => SM.loadProject({ app: 'ScoutMap', v: 1, name: '', rail: 'route', route: { name: 'Tour de Chartreuse', wps: w.map((q) => ({ lat: q[0], lon: q[1] })) } }), [A, B, C]);
    await p.waitForTimeout(4000); await p.evaluate(() => SM.map.setView([45.3445, 5.831], 14, { animate: false }));
  },
  etapes: [
    { cle: 'titre', carton: ['Ciel et météo', 'IGR ScoutMap, la météo'], dire: 'Quel temps fera-t-il sur votre parcours ? IGR ScoutMap vous montre le ciel, à l’endroit et à l’heure de votre choix.' },
    { cle: 'ciel', dire: 'À droite de la carte, cliquez sur le bouton Météo. La carte se met en relief, avec les ombres du soleil.', avant: 0.25, faire: async (f) => { await f.clic('#meteo-btn'); await f.pause(1800); } },
    { cle: 'bouger', dire: 'Vous vous déplacez comme sur la carte habituelle : glissez, zoomez, tournez.', images: { ips: 15, n: 72, prepare: (p) => p.evaluate(() => { SM3D.gl.stop(); window.__v = [SM3D.gl.getCenter().lng, SM3D.gl.getCenter().lat, SM3D.gl.getZoom(), SM3D.gl.getBearing()]; }), pas: (p, t) => p.evaluate((t) => { const s = t * t * (3 - 2 * t), v = window.__v; SM3D.gl.jumpTo({ center: [v[0] + 0.012 * s, v[1] - 0.004 * s], zoom: v[2] + 0.35 * s, bearing: 150 * s, pitch: 76 }); }, t) } },
    { cle: 'jour', dire: 'À gauche, choisissez le jour.', avant: 0.35, faire: (f) => f.clic('.ci-jours button:has-text("Demain")') },
    { cle: 'heure', haut: true, dire: 'Puis l’heure, avec le curseur. La lumière, les nuages, le vent et la visibilité suivent la prévision. Un message dit si elle est fiable.', images: { ips: 15, n: 150, prepare: (p) => p.evaluate(() => { window.__b = SM3D.gl.getBearing(); }), pas: (p, t) => p.evaluate((t) => { const i = document.querySelector('.ci-piste input'); i.value = 450 + 560 * t; i.dispatchEvent(new Event('input')); SM3D.gl.jumpTo({ bearing: window.__b + 75 * t, pitch: 77 }); }, t), curseur: '.ci-piste input' } },
    { cle: 'nuit', dire: 'La nuit, les étoiles et les planètes sont à leur vraie place.', images: { ips: 15, n: 66, prepare: (p) => p.evaluate(() => { document.querySelector('.ci-regard').click(); const i = document.querySelector('.ci-piste input'); i.value = 1320; i.dispatchEvent(new Event('input')); }), pas: (p, t) => p.evaluate((t) => { SMCiel.etat().k.vue({ cap: 130 + 25 * t, haut: 36, champ: 64 }); SMCiel.etat().k.dessiner(); }, t) } },
    { cle: 'lune', dire: 'Cliquez sur la lune, dans le panneau, pour la voir de près. Vous avez aussi ses heures de lever et de coucher.', avant: 0.12, faire: async (f) => { await f.clic('.ci-astres button[data-n=Lune]'); await f.pause(1500); } },
    { cle: 'retour', dire: 'Un deuxième clic sur le bouton Météo, et vous retrouvez la carte.', avant: 0.35, faire: (f) => f.clic('#meteo-btn') },
    { cle: 'fin', carton: ['Bon camp !', 'Au-delà de cinq jours, ce n’est qu’une tendance.'], dire: 'Attention : au-delà de cinq jours, ce n’est qu’une tendance. La veille du départ, vérifiez toujours la météo.' }
  ]
};
