// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Posizioni recuperate e cause delle interruzioni del GPS (0.27.0). Dati di prova INVENTATI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backlogPoints, mergeTrack, gapCauses, gapSummary, TRACK_MIN_S } from '../web-prototype/src/gpstraccia.js';

const T0 = 1765400000000;
// volo inventato: verso est a 60 m/s, una posizione al secondo per 60 s
const rows = Array.from({ length: 60 }, (_, i) => [T0 + i * 1000, 42.05, 13.40 + i * 60 / 82700, 1500, 5, 60, 90]);

test('recupero: solo dopo l\'ultimo punto della traccia, diradato come la traccia (5 s o 100 m)', () => {
  const last = { t: T0 + 9000, lat: 42.05, lon: 13.40 + 9 * 60 / 82700 };
  const pts = backlogPoints(last, rows, (lon, lat, a) => a * 3.28084);
  assert.ok(pts.every(p => p.t > last.t && p.rec === true));
  // a 60 m/s in 2 s si fanno 120 m (oltre i 100): un punto ogni 2 s
  assert.equal(pts[0].t, T0 + 11000);
  assert.equal(pts.length, 25);
  assert.equal(pts[0].altFt, 4921);
});

test('recupero: tablet fermo a terra → un punto ogni 5 s', () => {
  const still = Array.from({ length: 31 }, (_, i) => [T0 + i * 1000, 42.05, 13.40, 700, 4, 0, null]);
  const pts = backlogPoints(null, still);
  assert.deepEqual(pts.map(p => (p.t - T0) / 1000), [0, 5, 10, 15, 20, 25, 30]);
  assert.equal(TRACK_MIN_S, 5);
  assert.equal(pts[0].altFt, null);
});

test('recupero: righe guaste e tempi all\'indietro scartati', () => {
  const bad = [[T0, 95, 13, 0], [T0 + 1000, 42, 200, 0], [T0 + 2000, NaN, 13, 0], 'x', [T0 + 10000, 42, 13.5, null], [T0 + 5000, 42, 13.6, null]];
  const pts = backlogPoints(null, bad);
  assert.equal(pts.length, 1);
  assert.equal(pts[0].lon, 13.5);
});

test('unione con la traccia: in ordine e senza doppioni', () => {
  const track = [{ t: 1, lon: 0, lat: 0 }, { t: 9, lon: 0, lat: 0 }];
  const m = mergeTrack(track, [{ t: 5 }, { t: 9 }, { t: 12 }]);
  assert.deepEqual(m.map(p => p.t), [1, 5, 9, 12]);
  assert.equal(mergeTrack(track, []), track);
});

test('cause: secondo piano, segnale, calore, sconosciuta', () => {
  assert.deepEqual(gapCauses({ secondoPiano: true, usatiPrima: 9, usatiMin: 8, termico: 0 }), ['secondo-piano']);
  assert.deepEqual(gapCauses({ secondoPiano: false, usatiPrima: 9, usatiMin: 2, termico: 0 }), ['segnale']);
  assert.deepEqual(gapCauses({ secondoPiano: false, usatiPrima: 3, usatiMin: -1, termico: 1 }), ['segnale']);
  assert.deepEqual(gapCauses({ secondoPiano: false, usatiPrima: 10, usatiMin: 9, termico: 3 }), ['calore']);
  assert.deepEqual(gapCauses({ secondoPiano: false, usatiPrima: 10, usatiMin: -1, termico: -1 }), ['sconosciuta']);
  assert.deepEqual(gapCauses({ secondoPiano: true, usatiPrima: 10, usatiMin: 1, termico: 4 }), ['secondo-piano', 'segnale', 'calore']);
  assert.deepEqual(gapCauses(null), []);
});

test('riassunto: conta per causa, la più lunga, consiglio della causa più frequente', () => {
  assert.equal(gapSummary(null), null);
  assert.equal(gapSummary({ nInterruzioni: 0 }).text, 'Nessuna interruzione del GPS oltre 3 s.');
  const s = gapSummary({ nInterruzioni: 3, interruzioneMaxS: 14.2, interruzioni: [
    { durataS: 14.2, usatiPrima: 8, usatiMin: 1, secondoPiano: false, termico: 0 },
    { durataS: 4.1, usatiPrima: 7, usatiMin: 3, secondoPiano: false, termico: 0 },
    { durataS: 6, usatiPrima: 9, usatiMin: 9, secondoPiano: true, termico: 0 },
  ] });
  assert.equal(s.main, 'segnale');
  assert.match(s.text, /^3 interruzioni del GPS oltre 3 s \(la più lunga 14,2 s\): 2 satelliti persi \(segnale\), 1 app in secondo piano/);
  assert.match(s.advice, /vedere il cielo/);
});

test('riassunto: il registro tiene le ultime 40, il conto è di tutte', () => {
  const list = Array.from({ length: 40 }, () => ({ durataS: 4, usatiPrima: 9, usatiMin: 9, secondoPiano: false, termico: 0 }));
  const s = gapSummary({ nInterruzioni: 55, interruzioneMaxS: 30, interruzioni: list });
  assert.match(s.text, /^55 interruzioni .*\(cause delle ultime 40\)\.$/);
});
