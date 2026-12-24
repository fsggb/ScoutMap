'use strict';
/* Reconnaître l'intention d'un geste. Une main ne bouge jamais parfaitement sur un seul axe : quand on écarte deux doigts,
   ils tournent un peu aussi. On attend donc un vrai mouvement, on garde celui qui domine (zoomer, tourner OU incliner) et on
   ignore les autres, sauf s'ils deviennent franchement volontaires. Calculs purs, sans carte : testés dans tests/unit.test.js. */
(function (racine) {
  var REGLAGES = {
    depart: 9,            // doigts : mouvement minimal (en points d'écran) avant de décider quoi que ce soit
    domine: 1.6,          // un mouvement l'emporte s'il est 1,6 fois plus ample que les autres
    force: 26,            // au-delà, on tranche même si c'est serré
    tournerEnPlus: 16,    // en zoomant : il faut tourner de 16° pour que la rotation s'ajoute
    zoomerEnPlus: 0.4,    // en tournant : il faut changer l'écart des doigts de plus de 30 % pour que le zoom s'ajoute
    souris: 6, sourisEnPlus: 50,
    pave: 8               // pavé tactile : un effleurement plus petit que ça n'est pas un défilement
  };
  function angle(v, u) { return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI; }

  // Deux doigts. a, b : positions de départ [x, y].
  function Doigts(a, b) { this.a = a; this.b = b; this.v = [b[0] - a[0], b[1] - a[1]]; this.d = Math.hypot(this.v[0], this.v[1]) || 1; this.petit = this.d; this.mode = null; this.zoom = this.cap = this.pente = false; }
  Doigts.prototype.bouge = function (a, b) {
    var v = [b[0] - a[0], b[1] - a[1]], d = Math.hypot(v[0], v[1]) || 1; this.petit = Math.min(this.petit, d);
    var deg = angle(v, this.v), R = REGLAGES;
    if (!this.mode) {
      var ya = a[1] - this.a[1], yb = b[1] - this.b[1], xa = a[0] - this.a[0], xb = b[0] - this.b[0];
      var ensemble = ya * yb > 0 && Math.abs(ya + yb) > 1.5 * Math.abs(xa + xb);          // les deux doigts montent ou descendent ensemble
      var m = { zoom: Math.abs(d - this.d), cap: Math.abs(deg) * Math.PI / 180 * this.petit, pente: ensemble ? Math.min(Math.abs(ya), Math.abs(yb)) * 1.5 : 0 };
      var noms = Object.keys(m).sort(function (p, q) { return m[q] - m[p]; }), un = m[noms[0]], deux = m[noms[1]];
      if (un < R.depart || (un < deux * R.domine && un < R.force)) return this;
      this.mode = noms[0]; this[this.mode] = true;
      this.v0 = v; this.d0 = d;
    } else if (this.mode === 'zoom' && !this.cap) this.cap = Math.abs(angle(v, this.v0)) > R.tournerEnPlus;
    else if (this.mode === 'cap' && !this.zoom) this.zoom = Math.abs(Math.log(d / this.d0) / Math.LN2) > R.zoomerEnPlus;
    return this;
  };

  // Entre deux positions des deux doigts : combien ils se sont écartés (zoom) et de combien ils ont tourné (deg, sens des aiguilles d'une montre).
  function entre(p, q) { var u = [p[1][0] - p[0][0], p[1][1] - p[0][1]], v = [q[1][0] - q[0][0], q[1][1] - q[0][1]]; return { zoom: (Math.hypot(v[0], v[1]) || 1) / (Math.hypot(u[0], u[1]) || 1), deg: angle(v, u) }; }

  // Souris (glisser avec le bouton droit) : tourner OU incliner. dx, dy : déplacement total depuis l'appui.
  function Souris() { this.cap = this.pente = false; }
  Souris.prototype.bouge = function (dx, dy) {
    dx = Math.abs(dx); dy = Math.abs(dy);
    if (!this.cap && !this.pente) { if (Math.max(dx, dy) >= REGLAGES.souris) { if (dx >= dy) this.cap = true; else this.pente = true; } }
    else if (!this.pente) this.pente = dy > REGLAGES.sourisEnPlus && dy > dx * 0.6;
    else if (!this.cap) this.cap = dx > REGLAGES.sourisEnPlus && dx > dy * 0.6;
    return this;
  };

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
