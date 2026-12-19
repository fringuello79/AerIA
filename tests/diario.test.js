// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Diario del volo e ripasso (web-prototype/src/diario.js). Tempi e avvisi INVENTATI per la prova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { logStep, appendLog, trackGaps, nearestIdx, playStep, MAX_VOCI } from '../web-prototype/src/diario.js';

test('un avviso si annota quando compare, non a ogni secondo; di nuovo se ricompare dopo 2 minuti', () => {
  const mem = new Map(), e = { key: 'terrain-crit-', lvl: 'crit', text: 'Terreno tra 40 secondi.' };
  assert.equal(logStep(mem, [e], 1000).length, 1);
  assert.equal(logStep(mem, [e], 2000).length, 0);            // ancora lì
  assert.equal(logStep(mem, [], 3000).length, 0);             // sparito
  assert.equal(logStep(mem, [e], 60000).length, 0);           // ricompare dopo 58 s dall'ultima volta: no
  assert.equal(logStep(mem, [e], 60000 + 121000).length, 1);  // dopo oltre 2 minuti: sì
  assert.equal(logStep(mem, [{ key: 'x', lvl: 'info', text: 'informazione' }], 1).length, 0);
});

test('diario corto: restano le voci più recenti', () => {
  const L = appendLog(Array.from({ length: MAX_VOCI }, (_, i) => ({ t: i })), [{ t: 9999 }]);
  assert.equal(L.length, MAX_VOCI); assert.equal(L.at(-1).t, 9999); assert.equal(L[0].t, 1);
});

test('buchi della traccia: salti di tempo e tratti recuperati', () => {
  const s = [0, 5, 10, 30, 35, 40, 45].map(x => ({ t: x * 1000 }));
  s[4].rec = true; s[5].rec = true;
  const g = trackGaps(s);
  // recuperato: dall'ultimo punto ricevuto (30 s) all'ultimo recuperato (40 s)
  assert.deepEqual(g.map(x => [x.kind, x.durS]), [['buco', 20], ['recuperato', 10]]);
  assert.equal(trackGaps([0, 5, 10].map(x => ({ t: x * 1000 }))).length, 0);
  // simulazione accelerata: punti a 16 s simulati l'uno dall'altro, nessun buco (controllo generale 0.28.0)
  assert.equal(trackGaps(Array.from({ length: 50 }, (_, i) => ({ t: i * 16000, src: 'sim' }))).length, 0);
});

test('punto più vicino nel tempo e riproduzione accelerata', () => {
  const s = [0, 5, 10, 30].map(x => ({ t: x * 1000 }));
  assert.equal(nearestIdx(s, 7000), 1); assert.equal(nearestIdx(s, 8000), 2); assert.equal(nearestIdx(s, 99999), 3); assert.equal(nearestIdx([], 1), -1);
  assert.deepEqual(playStep(0, 100, 30, 10000), { t: 3000, fine: false });
  assert.deepEqual(playStep(9000, 100, 30, 10000), { t: 10000, fine: true });
});
