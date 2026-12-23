// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Camera contro il rilievo: rilievi INVENTATI, valori attesi calcolati a mano. Codice di fringuello79 di Avezzano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aboveGround, followHeight, CAM_CLEAR } from '../web-prototype/src/vista.js';

test('camera libera: sotto il rilievo si alza, sopra non si tocca, senza rilievo non si tocca', () => {
  assert.equal(aboveGround(2, 3), 3 + CAM_CLEAR);
  assert.equal(aboveGround(5, 3), 5);
  assert.equal(aboveGround(2, -Infinity), 2);
});

const P = { x: 0, y: 2, z: 0 }, C = { x: 10, y: 4, z: 0 };
test('pianura: la camera che segue l’aereo resta dov’è', () => {
  assert.equal(followHeight(P, C, () => 0), 4);
  assert.equal(followHeight(P, C, () => -Infinity), 4);
});

test('crinale a metà strada: la linea di vista lo scavalca', () => {
  // crinale alto 3,85 a metà (x = 5): serve y = 2 + (3,85 + 0,15 - 2) / 0,5 = 6
  const y = followHeight(P, C, x => (Math.abs(x - 5) < 0.5 ? 3.85 : 0));
  assert.ok(Math.abs(y - 6) < 1e-9, String(y));
  assert.ok(P.y + (y - P.y) * 0.5 >= 3.85);
});

test('crinale troppo alto: ci si ferma al massimo scelto, ma mai dentro il rilievo', () => {
  assert.equal(followHeight(P, C, x => (Math.abs(x - 5) < 0.5 ? 20 : 0), { maxRise: 8 }), 10);
  assert.equal(followHeight(P, C, x => (x > 9 ? 12 : 0), { maxRise: 8 }), 12 + CAM_CLEAR);
});
