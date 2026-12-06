// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Taratura della quota a terra: campi e quote di prova INVENTATI (campo «PROVA», 2000 ft), solo per i test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGroundCal, groundSample, groundResult, calibratedUncFt, GC } from '../web-prototype/src/groundcal.js';

const F = { id: 'prova', name: 'PROVA', elevFt: 2000, distM: 300 };
const feed = (cal, alts, { gs = 0, field = F, t0 = 0, dt = 2000 } = {}) => { alts.forEach((a, i) => groundSample(cal, { t: t0 + i * dt, altFt: a, gsKt: gs, airborne: false }, field)); return cal; };

test('scarto misurato: mediana meno elevazione del campo', () => {
  const cal = feed(newGroundCal(), Array.from({ length: 12 }, (_, i) => 2040 + (i % 3) * 10));   // 2040…2060
  const r = groundResult(cal);
  assert.equal(r.offsetFt, 50);
  assert.equal(r.lvl, 'ok');
  assert.match(r.text, /PROVA/);
  assert.match(r.short, /\+50 ft/);
});

test('servono almeno 10 posizioni su 15 secondi', () => {
  assert.equal(groundResult(feed(newGroundCal(), Array(9).fill(2000))), null);
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(2000), { dt: 1000 })), null);   // 11 s
  assert.ok(groundResult(feed(newGroundCal(), Array(16).fill(2000), { dt: 1000 })));             // 15 s
});

test('solo fermi o quasi, vicino al campo, con quota valida', () => {
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(2000), { gs: 12 })), null);
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(2000), { field: { ...F, distM: 4000 } })), null);
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(NaN))), null);
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(2000), { field: null })), null);
});

test('soglie: fino a 100 ft ok, fino a 250 attenzione, oltre non affidabile', () => {
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(2100))).lvl, 'ok');
  assert.equal(groundResult(feed(newGroundCal(), Array(12).fill(1800))).lvl, 'warn');
  const r = groundResult(feed(newGroundCal(), Array(12).fill(2300)));
  assert.equal(r.lvl, 'crit');
  assert.match(r.text, /non è affidabile/);
  // l'oscillazione si somma allo scarto
  const osc = groundResult(feed(newGroundCal(), Array.from({ length: 12 }, (_, i) => i % 2 ? 2160 : 1960)));
  assert.equal(osc.lvl, 'warn');
});

test('al decollo il risultato si congela; cambiare campo ricomincia', () => {
  const cal = feed(newGroundCal(), Array(12).fill(2030));
  groundSample(cal, { t: 99e3, altFt: 2500, gsKt: 60, airborne: true }, F);
  groundSample(cal, { t: 100e3, altFt: 9999, gsKt: 0, airborne: false }, F);
  assert.equal(groundResult(cal).offsetFt, 30);
  const c2 = feed(newGroundCal(), Array(12).fill(2030));
  feed(c2, Array(3).fill(500), { field: { id: 'altro', name: 'ALTRO', elevFt: 500, distM: 100 }, t0: 30e3 });
  assert.equal(groundResult(c2), null);
  assert.equal(c2.field.id, 'altro');
});

test('incertezza degli avvisi: solo allargata, mai ristretta', () => {
  assert.equal(calibratedUncFt(100, null), 100);
  assert.equal(calibratedUncFt(100, { errFt: 40 }), 100);
  assert.equal(calibratedUncFt(100, { errFt: 180 }), 180);
  assert.equal(GC.okFt < GC.warnFt, true);
});

test('dopo un atterraggio si misura di nuovo; finché non è pronta resta l’ultima misura', () => {
  const cal = feed(newGroundCal(), Array(12).fill(2030));
  groundSample(cal, { t: 100e3, altFt: 4000, gsKt: 90, airborne: true }, F);
  assert.equal(groundResult(cal).offsetFt, 30);
  const G = { id: 'scalo', name: 'SCALO', elevFt: 1000, distM: 200 };
  feed(cal, Array(5).fill(1120), { field: G, t0: 4000e3 });
  assert.equal(groundResult(cal).offsetFt, 30);                 // misura nuova non ancora pronta
  feed(cal, Array(12).fill(1120), { field: G, t0: 4010e3 });
  const r = groundResult(cal);
  assert.equal(r.offsetFt, 120); assert.equal(r.field.id, 'scalo'); assert.equal(r.lvl, 'warn');
  groundSample(cal, { t: 5000e3, altFt: 3000, gsKt: 90, airborne: true }, G);
  assert.equal(groundResult(cal).offsetFt, 120);                // congelata per il secondo volo
});
