import test from 'node:test';
import assert from 'node:assert/strict';
import { pulisciRotta, aggiungiRotta, pulisciElenco, invertiRotta, daRiprendere, MAX_RECENTI } from '../web-prototype/src/rotte.js';

const R = [{ lon: 13.5, lat: 42, name: 'A', altFt: 3000 }, { lon: 13.6, lat: 42.1, name: 'B', altFt: 4000, land: true, stopMin: 20 }, { lon: 13.7, lat: 42.2, name: 'C' }];
const T = 1.79e12, MIN = 60000;

test('rotta dalla memoria: campi noti, guasti rifiutati', () => {
  assert.deepEqual(pulisciRotta(R), R);
  assert.deepEqual(pulisciRotta([{ ...R[0], xss: '<b>', altFt: -5 }, R[2]])[0], { lon: 13.5, lat: 42, name: 'A' });
  for (const x of [null, [], [R[0]], 'x', [{ lon: 999, lat: 42 }, R[0]], [{ lon: '13', lat: 42 }, R[0]], [null, null]]) assert.equal(pulisciRotta(x), null);
  assert.equal(pulisciRotta([{ lon: 13, lat: 42 }, R[0]])[0].name, 'P1');
});
test('elenco: niente doppioni, le fisse restano, le recenti sono poche', () => {
  let l = aggiungiRotta([], { route: R, cruiseFt: 3500, t: T, nome: 'Giro', fissa: true });
  l = aggiungiRotta(l, { route: R, cruiseFt: 4500, t: T + 1 });
  assert.equal(l.length, 1); assert.equal(l[0].fissa, true); assert.equal(l[0].nome, 'Giro'); assert.equal(l[0].cruiseFt, 4500);
  for (let i = 0; i < 20; i++) l = aggiungiRotta(l, { route: [{ lon: 10 + i / 10, lat: 42, name: 'X' }, R[2]], cruiseFt: 3500, t: T + 10 + i });
  assert.equal(l.filter(x => !x.fissa).length, MAX_RECENTI); assert.ok(l.some(x => x.nome === 'Giro'));
  assert.equal(pulisciElenco([...l, { route: 'guasto' }, null]).length, l.length);
  assert.deepEqual(pulisciElenco('guasto'), []);
});
test('rotta al contrario: ogni tratto tiene la sua quota, due volte torna uguale', () => {
  const v = invertiRotta(R);
  assert.deepEqual(v.map(p => p.name), ['C', 'B', 'A']);
  assert.deepEqual(v.map(p => p.altFt), [4000, 3000, undefined]);   // C–B era il tratto B–C a 4000 ft
  assert.equal(v[1].land, true); assert.equal(v[1].stopMin, 20);
  assert.deepEqual(invertiRotta(v), R);
  assert.equal(invertiRotta([{ ...R[0], airborne: true }, R[2]])[1].airborne, undefined);
});
test('ripresa: la rotta sempre, il volo solo se recente, il QNH per un’ora', () => {
  const s = { t: T, route: R, cruiseFt: 4500, qnh: 1020, qnhT: T - 10 * MIN, gps: true, inVolo: true, takeoffAt: T - 30 * MIN, fuelL: 60, leg: 1, ato: [T - 30 * MIN, T - 10 * MIN], direct: { id: 7, lon: 13, lat: 42, elevM: 600, name: 'Campo' } };
  let r = daRiprendere(s, T + 2 * MIN);
  assert.equal(r.volo, true); assert.equal(r.inVolo, true); assert.equal(r.takeoffAt, s.takeoffAt); assert.equal(r.qnh, 1020); assert.equal(r.direct.name, 'Campo'); assert.equal(r.leg, 1);
  r = daRiprendere(s, T + 21 * MIN);
  assert.equal(r.volo, false); assert.equal(r.inVolo, false); assert.equal(r.direct, null); assert.equal(r.route.length, 3);
  assert.equal(daRiprendere(s, T + 51 * MIN).qnh, null);
  assert.equal(daRiprendere({ ...s, gps: false }, T + MIN).volo, false);
  assert.equal(daRiprendere(s, T - MIN), null, 'orologio spostato indietro: non si riprende');
  for (const x of [null, 'x', {}, { t: T, route: 'guasto' }]) assert.equal(daRiprendere(x, T), null);
});
