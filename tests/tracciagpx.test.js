// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Traccia: salvataggio di ogni punto, ripresa, GPX a tratti con dati aggiuntivi, registro del GPS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { domandaTraccia, tracciaNuova, CHIEDI_DOPO_MS, salvaTraccia, leggiTraccia, tracciaDaRiprendere, tratti, gpxTraccia, annota, csvRegistro, MAX_REGISTRO, LS_TRACCIA } from '../web-prototype/src/tracciagpx.js';

const V = JSON.parse(readFileSync(new URL('./fixtures/traccia-iphone.json', import.meta.url)));
const T0 = Date.UTC(2026, 0, 1, 12);
const T = V.punti.map(([ms, lat, lon, q]) => ({ t: T0 + ms, lat, lon, altFt: q / 0.3048 }));
const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('ogni punto è salvato subito: chiudendo in qualunque momento non si perde niente', () => {
  const ls = memoria(), st = { base: NaN }, tr = [];
  for (const p of T) { tr.push(p); salvaTraccia(ls, st, tr); assert.equal(leggiTraccia(ls).length, tr.length); }
});
test('riaprendo la traccia continua invece di cancellare quella salvata', () => {
  const ls = memoria(), a = T.slice(0, 35); let st = { base: NaN };
  a.forEach((_, i) => salvaTraccia(ls, st, a.slice(0, i + 1)));
  const b = [...tracciaDaRiprendere(leggiTraccia(ls), a.at(-1).t + 60000)]; assert.equal(b.length, 35);
  st = { base: NaN };
  for (const p of T.slice(35, 47)) { b.push(p); salvaTraccia(ls, st, b); }
  assert.equal(leggiTraccia(ls).length, 47);
  assert.equal(tracciaDaRiprendere(leggiTraccia(ls), T[46].t + 4 * 3600e3).length, 0);
  st = { base: NaN }; salvaTraccia(ls, st, [{ ...T[0], t: T0 + 9e7 }]);
  assert.equal(leggiTraccia(ls).length, 1, 'un volo nuovo non si mescola col vecchio');
  ls.setItem(LS_TRACCIA, 'rotto{'); assert.ok(Array.isArray(leggiTraccia(ls)));
  const quasi = memoria(), piena = { getItem: quasi.getItem, setItem: (k, v) => { if (k === LS_TRACCIA) throw new Error('pieno'); quasi.setItem(k, v); } };
  salvaTraccia(piena, { base: NaN }, a); assert.equal(leggiTraccia(piena).length, a.length, 'memoria quasi piena: resta la coda');
  assert.throws(() => salvaTraccia({ setItem() { throw new Error('pieno'); } }, { base: NaN }, a));
});
test('una simulazione non si riprende e non si mescola con un volo', () => {
  const sim = T.slice(0, 5).map(p => ({ ...p, src: 'sim' })), veri = T.slice(5, 9).map(p => ({ ...p, src: 'gps' }));
  assert.equal(tracciaDaRiprendere(sim, sim.at(-1).t + 1000).length, 0);
  assert.deepEqual(tracciaDaRiprendere([...sim, ...veri], veri.at(-1).t + 1000), veri);
  assert.equal(tracciaDaRiprendere([...veri, ...sim], sim.at(-1).t + 1000).length, 0);
});
test('GPS riavviato: entro 10 minuti si continua senza chiedere, oltre si chiede; «nuova» tiene solo i punti arrivati dopo', () => {
  const v = T.slice(0, 20).map(p => ({ ...p, src: 'gps' })), fine = v.at(-1).t;
  assert.equal(domandaTraccia([], fine), null);
  assert.equal(domandaTraccia(v, fine + CHIEDI_DOPO_MS), null, 'app chiusa e riaperta in volo');
  assert.deepEqual(domandaTraccia(v, fine + CHIEDI_DOPO_MS + 1000), { punti: 20, dalle: v[0].t, alle: fine });
  assert.equal(domandaTraccia(v.map(p => ({ ...p, src: 'sim' })), fine + 3600e3), null, 'una simulazione non si continua');
  const dopo = [...v, { ...T[30], src: 'gps' }, { ...T[31], src: 'gps' }];
  assert.deepEqual(tracciaNuova(dopo, 20), dopo.slice(20));
  assert.equal(tracciaNuova(v, 20).length, 0);
  assert.equal(tracciaNuova(v, 99).length, 0);
});

test('traccia vera: un nuovo tratto dopo ogni interruzione', () => {
  assert.equal(tratti(T).length, 5);
  const g = gpxTraccia(T, { versione: '0', autore: 'a' });
  assert.equal(g.match(/<trkseg>/g).length, 5); assert.equal(g.match(/<\/trkseg>/g).length, 5);
  assert.equal(g.match(/<trkpt /g).length, T.length);
  assert.equal(tratti([T[3], { ...T[4], nuovo: true }]).length, 2);
});
test('GPX: velocità, rotta e precisione; quota assente mai scritta come zero', () => {
  const g = gpxTraccia([{ t: T0, lat: 42, lon: 13, altFt: 3280.84, v: 31.2, rot: 90, prec: 5, precAlt: 6 }, { t: T0 + 5000, lat: 42, lon: 13.001, altFt: null }], { versione: '1', autore: 'x' });
  for (const s of ['<ele>1000.0</ele>', '<aeria:speed>31.2</aeria:speed>', '<aeria:course>90.0</aeria:course>', '<aeria:accuracy>5.0</aeria:accuracy>', 'xmlns:aeria=']) assert.ok(g.includes(s), s);
  assert.equal(g.match(/<ele>/g).length, 1);
});
test('registro: motivo in chiaro e dimensione limitata', () => {
  const R = []; for (let i = 0; i < MAX_REGISTRO + 10; i++) annota(R, { t: T0 + i, tipo: 'scarto', motivo: 'salto', p: T[0] });
  assert.equal(R.length, MAX_REGISTRO);
  const c = csvRegistro([{ t: T0, tipo: 'primo', durataS: 57 }, R[0]], '0.30.1', 'a;b').trim().split('\n');
  assert.equal(c.length, 4); assert.match(c[2], /app di nuovo davanti;;57\.0/); assert.match(c[3], /posizione scartata;salto impossibile/);
  assert.equal(c[2].split(';').length, c[1].split(';').length); assert.equal(c[3].split(';').length, c[1].split(';').length);
});
