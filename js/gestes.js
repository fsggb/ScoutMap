'use strict';
/* Reconnaître l'intention d'un geste. Une main ne bouge jamais parfaitement sur un seul axe : quand on écarte deux doigts,
   ils tournent un peu aussi. On attend donc un vrai mouvement, on garde celui qui domine (avancer, pivoter, ou glisser ensemble) et
   on ignore les autres, sauf s'ils deviennent franchement volontaires. Calculs purs, sans carte : testés dans tests/unit.test.js. */
(function (racine) {
  var REGLAGES = {
    depart: 9,            // doigts : mouvement minimal (en points d'écran) avant de décider quoi que ce soit
    domine: 1.6,          // un mouvement l'emporte s'il est 1,6 fois plus ample que les autres
    force: 26,            // au-delà, on tranche même si c'est serré
    tournerEnPlus: 14,    // en zoomant : il faut tourner de 14° pour que la rotation s'ajoute
    zoomerEnPlus: 0.32,   // en tournant : il faut changer l'écart des doigts de plus de 25 % pour que le zoom s'ajoute
    pencherEnPlus: 26,    // en pivotant : les deux doigts doivent monter ou descendre d'autant pour incliner aussi
    souris: 6,
    pave: 8               // pavé tactile : un effleurement plus petit que ça n'est pas un défilement
  };
  function angle(v, u) { return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI; }

  // Deux doigts. a, b : positions de départ [x, y]. Trois intentions : 'zoom' (ils s'écartent : on avance), 'cap' (ils pivotent : on tourne),
  // 'ensemble' (ils glissent ensemble : on tourne et on incline en même temps, selon la direction).
  function Doigts(a, b) { this.a = a; this.b = b; this.v = [b[0] - a[0], b[1] - a[1]]; this.d = Math.hypot(this.v[0], this.v[1]) || 1; this.petit = this.d; this.mode = null; this.zoom = this.cap = this.pente = this.travers = false; }
  Doigts.prototype.bouge = function (a, b) {
    var v = [b[0] - a[0], b[1] - a[1]], d = Math.hypot(v[0], v[1]) || 1; this.petit = Math.min(this.petit, d);
    var deg = angle(v, this.v), R = REGLAGES;
    if (!this.mode) {
      var xa = a[0] - this.a[0], ya = a[1] - this.a[1], xb = b[0] - this.b[0], yb = b[1] - this.b[1], na = Math.hypot(xa, ya), nb = Math.hypot(xb, yb), k = na && nb ? (xa * xb + ya * yb) / (na * nb) : 0;   // 1 : même direction
      var m = { zoom: Math.abs(d - this.d), cap: Math.abs(deg) * Math.PI / 180 * this.petit, ensemble: k > 0 ? Math.min(na, nb) * k * 1.5 : 0 };
      var noms = Object.keys(m).sort(function (p, q) { return m[q] - m[p]; }), un = m[noms[0]], deux = m[noms[1]];
      if (un < R.depart || (un < deux * R.domine && un < R.force)) return this;
      this.mode = noms[0]; if (this.mode === 'ensemble') this.pente = this.travers = true; else this[this.mode] = true;
      this.v0 = v; this.d0 = d; this.y0 = [a[1], b[1]];
    } else {
      if (this.mode === 'zoom' && !this.cap) this.cap = Math.abs(angle(v, this.v0)) > R.tournerEnPlus;
      if (this.mode !== 'zoom' && !this.zoom) this.zoom = Math.abs(Math.log(d / this.d0) / Math.LN2) > R.zoomerEnPlus;
      if (this.mode === 'cap' && !this.pente) { var p = a[1] - this.y0[0], q = b[1] - this.y0[1]; this.pente = p * q > 0 && Math.min(Math.abs(p), Math.abs(q)) > R.pencherEnPlus; }
    }
    return this;
  };

  // Entre deux positions des deux doigts : combien ils se sont écartés (zoom) et de combien ils ont tourné (deg, sens des aiguilles d'une montre).
  function entre(p, q) { var u = [p[1][0] - p[0][0], p[1][1] - p[0][1]], v = [q[1][0] - q[0][0], q[1][1] - q[0][1]]; return { zoom: (Math.hypot(v[0], v[1]) || 1) / (Math.hypot(u[0], u[1]) || 1), deg: angle(v, u) }; }

  // Souris, bouton droit : à droite ou à gauche on tourne, en haut ou en bas on incline, les deux à la fois. dx, dy : déplacement depuis l'appui.
  function Souris() { this.actif = false; }
  Souris.prototype.bouge = function (dx, dy) { if (Math.hypot(dx, dy) >= REGLAGES.souris) this.actif = true; return this; };

  // Molette et pavé tactile : vrai = on zoome, faux = mouvement parasite (de côté, ou à peine effleuré).
  function Molette() { this.t = -1e9; this.cumul = 0; }
  Molette.prototype.garde = function (dx, dy, t, pincement) {
    if (t - this.t > 250) this.cumul = 0;
    this.t = t;
    if (pincement) return true;
    if (Math.abs(dx) > Math.abs(dy)) return false;
    this.cumul += Math.abs(dy);
    return this.cumul >= REGLAGES.pave;
  };

  // Inclinaison maximale selon le zoom : de loin on survole, tout près on peut regarder l'horizon comme debout sur place.
  function penteMax(z) { var P = [[0, 0], [4, 25], [8, 60], [12, 72], [16, 82], [18, 85]]; for (var i = 1; i < P.length; i++) if (z <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (z - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return 85; }

  var api = { Doigts: Doigts, Souris: Souris, Molette: Molette, entre: entre, penteMax: penteMax, REGLAGES: REGLAGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMGestes = api;
})(this);
