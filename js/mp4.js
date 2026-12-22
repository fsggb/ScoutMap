'use strict';
/* Fabrique un fichier vidéo MP4 (H.264) à partir d'images déjà compressées : le format lu partout (WhatsApp, iPhone, ordinateurs).
   Sans dépendance, testé dans tests/unit.test.js. La table est écrite avant les images : la lecture commence sans tout charger. */
(function (racine) {
  var TEMPS = 90000, LOT = 30;   // 90 000 unités par seconde ; images rangées par lots de 30
  function n(v, o) { var r = []; for (var i = o - 1; i >= 0; i--) r.push(Math.floor(v / Math.pow(256, i)) % 256); return r; }
  function b4(v) { return n(v, 4); } function b2(v) { return n(v, 2); }
  function t(s) { return s.split('').map(function (c) { return c.charCodeAt(0); }); }
  function zeros(k) { return Array(k).fill(0); }
  function colle() { return Array.prototype.concat.apply([], arguments); }
  function boite(nom) { var c = Array.prototype.concat.apply([], [].slice.call(arguments, 1)); return colle(b4(c.length + 8), t(nom), c); }
  function plat(l) { return Array.prototype.concat.apply([], l); }
  var MATRICE = colle(b4(65536), zeros(12), b4(65536), zeros(12), b4(0x40000000));
  // images : [{ data: Uint8Array, t: ms (moment d'affichage), cle: booléen }] dans l'ordre du compresseur ; duree en ms ;
  // avcc : description donnée par le compresseur ; couleurs : { primaries, transfer, matrix, fullRange } (facultatif)
  function fichier(o) {
    var ims = o.images, N = ims.length, tot = Math.round(o.duree * TEMPS / 1000);
    var vu = ims.map(function (i) { return Math.round(i.t * TEMPS / 1000); });
    // certains compresseurs rangent les images dans un autre ordre que l'affichage : l'heure de lecture suit la file, l'écart est noté
    var file = vu.slice().sort(function (a, b) { return a - b; }), recul = 0;
    vu.forEach(function (v, i) { recul = Math.max(recul, file[i] - v); });
    var ecarts = vu.map(function (v, i) { return v - file[i] + recul; });
    var durees = file.map(function (v, i) { return (i + 1 < N ? file[i + 1] : Math.max(v + 1, file[0] + tot)) - v; });
    function suites(l) { var r = []; l.forEach(function (v) { var d = r[r.length - 1]; if (d && d[1] === v) d[0]++; else r.push([1, v]); }); return colle(b4(0), b4(r.length), plat(r.map(function (x) { return colle(b4(x[0]), b4(x[1])); }))); }
    var P = { bt709: 1, bt470bg: 5, smpte170m: 6 }, T = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, M = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }, c = o.couleurs;
    var colr = c && P[c.primaries] && T[c.transfer] && M[c.matrix] !== undefined ? boite('colr', t('nclx'), b2(P[c.primaries]), b2(T[c.transfer]), b2(M[c.matrix]), [c.fullRange ? 128 : 0]) : [];
    var avc1 = boite('avc1', zeros(6), b2(1), zeros(16), b2(o.w), b2(o.h), b4(0x480000), b4(0x480000), b4(0), b2(1), zeros(32), b2(24), [255, 255], boite('avcC', [].slice.call(o.avcc)), colr);
    var cles = []; ims.forEach(function (i, k) { if (i.cle) cles.push(k + 1); });
    var lots = Math.ceil(N / LOT), reste = N % LOT, stsc = reste && lots > 1 ? [[1, LOT], [lots, reste]] : [[1, Math.min(N, LOT)]];
    function moov(debut) {
      var pos = debut, places = []; ims.forEach(function (i, k) { if (k % LOT === 0) places.push(b4(pos)); pos += i.data.length; });
      var stbl = boite('stbl', boite('stsd', b4(0), b4(1), avc1), boite('stts', suites(durees)), recul ? boite('ctts', suites(ecarts)) : [], boite('stss', b4(0), b4(cles.length), plat(cles.map(b4))),
        boite('stsc', b4(0), b4(stsc.length), plat(stsc.map(function (x) { return colle(b4(x[0]), b4(x[1]), b4(1)); }))),
        boite('stsz', b4(0), b4(0), b4(N), plat(ims.map(function (i) { return b4(i.data.length); }))), boite('stco', b4(0), b4(places.length), plat(places)));
      return boite('moov', boite('mvhd', zeros(12), b4(TEMPS), b4(tot), b4(65536), b2(256), zeros(10), MATRICE, zeros(24), b4(2)),
        boite('trak', boite('tkhd', b4(3), zeros(8), b4(1), b4(0), b4(tot), zeros(16), MATRICE, b4(o.w * 65536), b4(o.h * 65536)),
          boite('edts', boite('elst', b4(0), b4(1), b4(tot), b4(recul), b4(65536))),
          boite('mdia', boite('mdhd', zeros(12), b4(TEMPS), b4(tot), b2(0x55C4), b2(0)), boite('hdlr', zeros(8), t('vide'), zeros(12), t('ScoutMap'), [0]),
            boite('minf', boite('vmhd', b4(1), zeros(8)), boite('dinf', boite('dref', b4(0), b4(1), boite('url ', b4(1)))), stbl))));
    }
    var ftyp = boite('ftyp', t('isom'), b4(512), t('isomiso2avc1mp41')), poids = ims.reduce(function (s, i) { return s + i.data.length; }, 0);
    var tete = ftyp.length + moov(0).length + 8;
    return [new Uint8Array(colle(ftyp, moov(tete), b4(poids + 8), t('mdat')))].concat(ims.map(function (i) { return i.data; }));
  }
  var api = { fichier: fichier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else racine.SMMp4 = api;
})(this);
