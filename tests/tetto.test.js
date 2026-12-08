// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Lettura del tetto contro il terreno (airspace.js, readUpper). Spazi e quote di prova INVENTATI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readUpper, isOverflightArea, limitFt, PARTIAL_SHARE } from '../web-prototype/src/airspace.js';

const GND0 = { value: 0, unit: 'FT', ref: 'GND' };
const msl = v => ({ value: v, unit: 'FT', ref: 'MSL' });
const agl = v => ({ value: v, unit: 'FT', ref: 'GND' });
const terr = (...v) => v;

test('tetto MSL sopra il terreno ovunque: resta com’è, nessun dubbio', () => {
  const r = readUpper({ type: 'OFR', name: 'PROVA(PARK)', lower: GND0, upper: msl(3000) }, terr(500, 900, 1200, 2000));
  assert.deepEqual(r.upper, msl(3000)); assert.equal(r.doubt, null); assert.equal(r.suspect, false); assert.equal(r.minLower, 500);
});

test('volume inesistente ovunque (ogni tipo): letto AGL, segnalato', () => {
  const r = readUpper({ type: 'R', name: 'LI-R PROVA', lower: GND0, upper: msl(1640) }, terr(2000, 2500, 3100));
  assert.deepEqual(r.upper, agl(1640)); assert.match(r.doubt, /sotto il terreno nella fonte: letto come 1640 ft AGL/);
  assert.equal(r.suspect, false); assert.deepEqual(r.source, msl(1640));
});

test('area protetta con il tetto sotto il terreno in parte: letto AGL; sotto la soglia resta MSL', () => {
  const park = { type: 'OFR', name: 'PROVA(PARK)', lower: GND0, upper: msl(1000) };
  const mix = [...Array(60).fill(400), ...Array(40).fill(1500)];           // 40 % dei punti sopra il tetto
  const r = readUpper(park, mix);
  assert.deepEqual(r.upper, agl(1000)); assert.match(r.doubt, /nel 40 % dell'area/);
  // il volume letto AGL contiene sempre quello MSL: mai più piccolo
  for (const t of mix) assert.ok(limitFt(r.upper, t) >= limitFt(park.upper, t));
  const few = [...Array(97).fill(400), ...Array(3).fill(1500)];             // 3 % < 5 %
  assert.equal(PARTIAL_SHARE, 0.05);
  assert.deepEqual(readUpper(park, few).upper, msl(1000));
  const edge = [...Array(95).fill(400), ...Array(5).fill(1500)];            // 5 %: scatta
  assert.deepEqual(readUpper(park, edge).upper, agl(1000));
});

test('spazio controllato con un monte più alto del tetto: il dato MSL è giusto, non si tocca', () => {
  const ctr = { type: 'CTR', name: 'PROVA CTR', lower: GND0, upper: msl(5000) };
  const r = readUpper(ctr, [...Array(60).fill(800), ...Array(40).fill(6000)]);
  assert.deepEqual(r.upper, msl(5000)); assert.equal(r.doubt, null);
  assert.equal(isOverflightArea(ctr), false);
  assert.equal(isOverflightArea({ type: 'P', name: 'MONTI DI PROVA(3)(PARK)' }), true);
  assert.equal(isOverflightArea({ type: 'P', name: 'LI-P1 PROVA' }), false);
});

test('livelli di volo, illimitato, tetto già AGL: mai cambiati; terreno mancante ignorato', () => {
  const fl = { type: 'OFR', name: 'X(PARK)', lower: GND0, upper: { value: 10, unit: 'FL', ref: 'STD' } };
  assert.equal(readUpper(fl, terr(3000, 4000)).doubt, null);
  assert.equal(readUpper({ type: 'OFR', name: 'X(PARK)', lower: GND0, upper: msl(99999) }, terr(3000)).doubt, null);
  assert.equal(readUpper({ type: 'OFR', name: 'X(PARK)', lower: GND0, upper: agl(500) }, terr(3000)).doubt, null);
  const r = readUpper({ type: 'OFR', name: 'X(PARK)', lower: GND0, upper: msl(1000) }, [NaN, NaN, 400]);
  assert.equal(r.doubt, null); assert.equal(r.suspect, false);
  assert.equal(readUpper({ type: 'OFR', name: 'X(PARK)', lower: GND0, upper: msl(1000) }, [NaN]).suspect, false);
});

test('si riparte sempre dal dato della fonte (upperSource): il risultato non dipende dalla lettura precedente', () => {
  const s = { type: 'OFR', name: 'X(PARK)', lower: GND0, upper: agl(1000), upperSource: msl(1000) };
  assert.deepEqual(readUpper(s, terr(100, 200, 300)).upper, msl(1000));      // col terreno giusto torna MSL
  assert.deepEqual(readUpper(s, terr(100, 2000, 3000)).upper, agl(1000));
});

test('volume sospeso sotto il terreno: resta sospetto se non esiste nemmeno letto AGL', () => {
  const s = { type: 'R', name: 'X', lower: msl(3000), upper: msl(2000) };   // tetto sotto il fondo
  const r = readUpper(s, terr(100, 200));
  assert.equal(r.suspect, true);
});
