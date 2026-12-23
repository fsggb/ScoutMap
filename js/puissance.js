'use strict';
/* Précision de la 3D : « auto » (selon la carte graphique), « leger » ou « max ». Réglable dans Réglages › Général.
   SMPuissance.niveau() → 0 (économe), 1 (normal) ou 2 (toute la puissance). Dans tous les cas, l'affichage s'allège seul si l'appareil peine. */
(function () {
  var CLE = 'scoutmap.precision3d', trouve = null, nom = '';
  var mobile = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches);
  function carte() {   // carte graphique : 0 = dessin par le processeur ou vieil appareil, 2 = carte de jeu ou puce récente
    if (trouve !== null) return trouve;
    try {
      var g = document.createElement('canvas').getContext('webgl2'), e = g && g.getExtension('WEBGL_debug_renderer_info');
      nom = g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || '') : '';
      trouve = !g || /swiftshader|llvmpipe|software|basic render/i.test(nom) || (navigator.deviceMemory && navigator.deviceMemory < 3) ? 0
        : mobile ? (/adreno.*\b[7-9]\d\d\b|apple/i.test(nom) && !(navigator.deviceMemory < 6) ? 2 : 1) : /nvidia|geforce|quadro|rtx|radeon (rx|pro)|apple m\d|arc\b/i.test(nom) ? 2 : 1;
      var x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
    } catch (err) { trouve = 1; }
    return trouve;
  }
  function choix() { try { var c = localStorage.getItem(CLE); return c === 'leger' || c === 'max' ? c : 'auto'; } catch (e) { return 'auto'; } }
  window.SMPuissance = {
    choix: choix, choisir: function (c) { try { localStorage.setItem(CLE, c); } catch (e) { /* réglage non gardé */ } },
    niveau: function () { var c = choix(); return c === 'leger' ? 0 : c === 'max' ? 2 : carte(); },
    carte: function () { var n = carte(), m = /ANGLE \([^,]*, ([^,(]+)/.exec(nom); return { niveau: n, nom: (m ? m[1] : nom).replace(/ (Direct3D|OpenGL|Metal).*$/, '').trim() }; }
  };
})();
