'use strict';
// À remettre dans tests/unit.test.js si le calque revient.  node --test docs/avions/essai.test.js
const { test } = require('node:test'), assert = require('node:assert/strict');
test('avions : position entre deux réponses et direction du regard', () => {
  const A = require('./client.js'), l = A.lire({ t: 1e6, avions: [['AF1', 'A320', 48, 2, 10000, 900, 90, 0], ['X', '', null, 'a']] });
  assert.equal(l.length, 1, 'ligne illisible écartée');
  const p = A.avancer(l[0], 1e6 + 40000), km = (p.lon - 2) * 111.32 * Math.cos(48 * Math.PI / 180); assert.ok(Math.abs(km - 10) < 0.1 && Math.abs(p.lat - 48) < 1e-6, '900 km/h pendant 40 s : 10 km vers l’est');
  const v = A.vu({ lat: 48.1, lon: 2, alt: 10000 }, { lat: 48, lon: 2, alt: 0 }); assert.ok(Math.abs(v.cap) < 0.01 && v.haut > 40 && v.haut < 43, 'au nord, à 42° : ' + v.haut);
  assert.ok(A.vu({ lat: 52, lon: 2, alt: 10000 }, { lat: 48, lon: 2, alt: 0 }).haut < 0, 'à 445 km, caché par la rondeur de la Terre'); assert.deepEqual(A.lire(null), []);
});
