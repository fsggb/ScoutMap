'use strict';
/* Fabrique un fichier vidéo WebM à partir d'images déjà compressées (VP8 ou VP9). Sans dépendance, testé dans tests/unit.test.js.
   La durée et la table des repères sont écrites au début : on peut avancer et reculer dans la vidéo. */
(function (racine) {
  function octets(n, long) { var o = []; do { o.unshift(n % 256); n = Math.floor(n / 256); } while (n > 0 || o.length < (long || 0)); return o; }
  function taille(n) { var l = 1; while (n >= Math.pow(2, 7 * l) - 1) l++; var o = octets(n, l); o[0] |= 1 << (8 - l); return o; }
  function texte(s) { return s.split('').map(function (c) { return c.charCodeAt(0); }); }
  function longueur(p) { return p.reduce(function (s, x) { return s + x.length; }, 0); }
  // Un élément : identifiant, taille, contenu (nombre, texte ou liste de morceaux) → liste de morceaux
  function el(id, v, long) {
    var c = typeof v === 'number' ? [octets(v, long)] : typeof v === 'string' ? [texte(v)] : v;
    return [octets(id).concat(taille(longueur(c)))].concat(c);
  }
  function joint() { return Array.prototype.concat.apply([], arguments); }
  function reel(x) { var b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, x); return [[].slice.call(new Uint8Array(b.buffer))]; }
  // images : [{ data: Uint8Array, t: ms, cle: booléen }], la première étant une image clé ; duree en ms ; codec 'V_VP8' ou 'V_VP9'
  function fichier(o) {
    var paquets = [], p = null;
    o.images.forEach(function (im) { if (im.cle || !p || im.t - p.t > 30000) paquets.push(p = { t: im.t, ims: [] }); p.ims.push(im); });
    var blocs = paquets.map(function (q) {
      return el(0x1F43B675, joint.apply(null, [el(0xE7, Math.round(q.t))].concat(q.ims.map(function (im) {
        return el(0xA3, [[0x81].concat(octets(Math.round(im.t) - Math.round(q.t), 2), [im.cle ? 0x80 : 0]), im.data]);
      }))));
    });
    var tete = joint(
      el(0x1549A966, joint(el(0x2AD7B1, 1000000), el(0x4489, reel(o.duree)), el(0x4D80, 'ScoutMap'), el(0x5741, 'ScoutMap'))),
      el(0x1654AE6B, el(0xAE, joint(el(0xD7, 1), el(0x73C5, 1), el(0x83, 1), el(0x86, o.codec), el(0xE0, joint(el(0xB0, o.w), el(0xBA, o.h)))))));
    function reperes(debut) {
      var pos = debut;
      return el(0x1C53BB6B, joint.apply(null, blocs.map(function (b, i) {
        var r = el(0xBB, joint(el(0xB3, Math.round(paquets[i].t), 4), el(0xB7, joint(el(0xF7, 1), el(0xF1, pos, 6))))); pos += longueur(b); return r;
      })));
    }
    var n = longueur(tete), corps = joint.apply(null, [tete, reperes(n + longueur(reperes(0)))].concat(blocs));
    return joint(
      el(0x1A45DFA3, joint(el(0x4286, 1), el(0x42F7, 1), el(0x42F2, 4), el(0x42F3, 8), el(0x4282, 'webm'), el(0x4287, 4), el(0x4285, 2))),
      el(0x18538067, corps)).map(function (x) { return x instanceof Uint8Array ? x : new Uint8Array(x); });
  }
  var api = { fichier: fichier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMWebm = api;
})(this);
