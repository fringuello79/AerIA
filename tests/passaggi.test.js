// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Registro dei passaggi: orari INVENTATI, valori attesi calcolati a mano. Codice di fringuello79 di Avezzano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newPassages, passStep, passTable, passWarnings } from '../web-prototype/src/passaggi.js';

const T0 = Date.UTC(2026, 11, 24, 9, 0), M = 60000, names = ['A', 'B', 'C', 'D'], cum = [0, 10, 25, 40];
const step = (st, min, leg, o = {}) => passStep(st, { t: T0 + min * M, leg, sig: 'r', takeoffAt: T0, lastIndex: 3, ...o });

test('ora vera su ogni punto, ritardo e stima dei punti seguenti', () => {
  const st = newPassages();
  step(st, 0, 0); step(st, 9, 0); step(st, 13, 1);          // B passato a +13 (piano +10): ritardo 3
  let t = passTable(st, { names, cum });
  assert.equal(t.rows[1].delayMin, 3); assert.equal(t.rows[1].state, 'passato'); assert.equal(t.rows[2].state, 'prossimo');
  assert.equal(t.rows[2].estAt, T0 + 28 * M); assert.equal(t.arrivalAt, T0 + 43 * M);
  step(st, 24, 2);                                           // C a +24 (piano +25): anticipo 1
  t = passTable(st, { names, cum });
  assert.equal(t.rows[2].delayMin, -1); assert.equal(t.arrivalAt, T0 + 39 * M);
  step(st, 41, 2, { landedAt: T0 + 41 * M });
  t = passTable(st, { names, cum });
  assert.equal(t.rows[3].at, T0 + 41 * M); assert.equal(t.rows[3].delayMin, 1);
});

test('un salto di tratto o una rotta cambiata non inventano passaggi', () => {
  const st = newPassages();
  step(st, 0, 0); step(st, 12, 2);                           // riagganciata due tratti più avanti
  let t = passTable(st, { names, cum });
  assert.equal(t.rows[1].at, null); assert.equal(t.rows[1].state, 'saltato'); assert.equal(t.rows[2].at, null); assert.equal(t.rows[3].state, 'prossimo');
  step(st, 14, 0, { sig: 'altra' });
  assert.deepEqual(st.ato, [T0]);
  step(st, 15, null, { sig: 'altra' });                       // «diretto a»: nessun tratto attivo
  assert.deepEqual(st.ato, [T0]);
});

test('piano senza tempi: niente ritardi e niente stime', () => {
  const st = newPassages(); step(st, 0, 0); step(st, 13, 1);
  const t = passTable(st, { names, cum: [0, NaN, NaN, NaN] });
  assert.equal(t.rows[1].delayMin, null); assert.ok(!Number.isFinite(t.arrivalAt)); assert.deepEqual(passWarnings(t, { dayEnd: T0, hm: String }), []);
});

test('avvisi: arrivo dopo la fine del giorno, vicino alla fine, ritardo da 10 minuti', () => {
  const st = newPassages(); step(st, 0, 0); step(st, 20, 1);   // ritardo 10, arrivo +50
  const t = passTable(st, { names, cum }), lv = end => passWarnings(t, { dayEnd: T0 + end * M, hm: String }).map(w => w.lvl);
  assert.deepEqual(lv(49), ['crit', 'warn']); assert.deepEqual(lv(50), ['warn', 'warn']); assert.deepEqual(lv(79), ['warn', 'warn']); assert.deepEqual(lv(80), ['warn']);
  const s2 = newPassages(); step(s2, 0, 0); step(s2, 19, 1);
  assert.deepEqual(passWarnings(passTable(s2, { names, cum }), { dayEnd: T0 + 200 * M, hm: String }), []);
});
