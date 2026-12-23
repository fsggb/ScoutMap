'use strict';
/* Regarder autour de soi en tournant le téléphone (réalité virtuelle sans casque) : ciel, photos au sol et survol en 3D.
   suivre(fn) demande l'accès aux capteurs, puis donne { cap, haut } en degrés à chaque mouvement ; il rend la fonction qui arrête tout. */
(function () {
  var NOMS = ['deviceorientationabsolute', 'deviceorientation'];
  function possible() { return !!window.DeviceOrientationEvent && matchMedia('(pointer:coarse)').matches; }
  // muet : appelé si aucun capteur ne répond. À appeler pendant un toucher : l'iPhone l'exige.
  function suivre(fn, muet) {
    var D = window.DeviceOrientationEvent, absolu = false, recu = false, fini = false;
    function lire(e) {
      if (fini || e.alpha == null || e.beta == null) return;
      var a = e.alpha; if (typeof e.webkitCompassHeading === 'number') a = 360 - e.webkitCompassHeading; else if (e.type === 'deviceorientation' && !e.absolute && absolu) return;
      if (e.type === 'deviceorientationabsolute') absolu = true;
      recu = true; fn(SMMeteo.regard(a, e.beta, e.gamma));
    }
    function arreter() { fini = true; NOMS.forEach(function (n) { removeEventListener(n, lire, true); }); }
    return (D.requestPermission ? D.requestPermission() : Promise.resolve('granted')).then(function (r) {
      if (r !== 'granted') throw new Error('refus'); NOMS.forEach(function (n) { addEventListener(n, lire, true); });
      setTimeout(function () { if (!fini && !recu) { arreter(); if (muet) muet(); } }, 2500); return arreter;
    });
  }
  window.SMTelephone = { possible: possible, suivre: suivre };
})();
