// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Lettura dei NOTAM dal bollettino (PIB). ATTENZIONE: il bollettino qui sotto è INVENTATO (numeri X99xx, testi e aree di
// prova) e serve solo a verificare il lettore del formato ICAO. Non descrive NOTAM reali.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNotams, notamTime, notamActive, notamAirspace, notamCategory, fmtNotamTime } from '../web-prototype/src/notam.js';
import { limitFt } from '../web-prototype/src/airspace.js';

const PIB = `ENAV - PRE-FLIGHT INFORMATION BULLETIN (DATI DI PROVA INVENTATI)
Pagina 1/2
X9901/26 NOTAMN
Q) LIRR/QRTCA/IV/BO/W/000/045/4203N01326E005
A) LIRR B) 2612041000 C) 2612041600
D) 1000-1200 1400-1600
E) AREA DI PROVA INVENTATA ATTIVATA.
F) SFC G) 4500FT AMSL
X9902/26 NOTAMN
Q) LIRR/QWPLW/IV/M/W/000/095/4210N01340E003
A) LIRR B) 2612050800 C) 2612051700 EST
E) LANCIO PARACADUTISTI DI PROVA.
F) GND G) FL095
X9903/26 NOTAMN
Q) LIRR/QMRLC/IV/NBO/A/000/999/4200N01330E005
A) LIAP B) 2612040700 C) PERM
E) PISTA DI PROVA CHIUSA.
X9904/26 NOTAMN
Q) LIRR/QRDCA/IV/BO/W/000/999/4200N01300E999
A) LIRR B) 2612010000 C) 2612312359
E) ESERCITAZIONE DI PROVA SU TUTTA LA FIR.
X9905/26 NOTAMN
Q) LIRR/QOBCE/IV/M/AE/000/012/4205N01335E001
A) LIRR B) 2612010000 C) 2701010000
E) GRU DI PROVA ALTA 120M AGL.
F) GND G) 1300FT AMSL
X9906/26 NOTAMN
Q) LIRR/QRTCA/IV/BO/W/000/030/4201N01321E002
A) LIRR B) 2612060000 C) 2612070000
E) DA CANCELLARE.
X9907/26 NOTAMC X9906/26
Q) LIRR/QRTXX/IV/BO/W/000/030/4201N01321E002
A) LIRR B) 2612041200
E) CANCELLAZIONE DI PROVA.
X9908/26 NOTAMN
A) LIRR B) testo senza riga Q leggibile, Q) guasta
E) TESTO NON LEGGIBILE DI PROVA.`;

test('date dei NOTAM in UTC', () => {
  assert.equal(notamTime('2612041000'), Date.UTC(2026, 11, 4, 10, 0));
  assert.ok(Number.isNaN(notamTime('2613041000')));
  assert.ok(Number.isNaN(notamTime('PERM')));
  assert.equal(fmtNotamTime(Date.UTC(2026, 11, 4, 10, 0)), '04/12 10:00Z');
  assert.equal(fmtNotamTime(Infinity), 'permanente');
});

test('bollettino: NOTAM letti, cancellati tolti, illeggibili in elenco', () => {
  const { notams, unread } = parseNotams(PIB);
  assert.deepEqual(notams.map(n => n.id), ['X9901/26', 'X9902/26', 'X9903/26', 'X9904/26', 'X9905/26']);
  assert.deepEqual(unread.map(u => u.id), ['X9908/26']);
});

test('riga Q: centro, raggio, categoria; F) e G) prevalgono su Q', () => {
  const [a, b, c, d, e] = parseNotams(PIB).notams;
  assert.ok(Math.abs(a.lat - (42 + 3 / 60)) < 1e-9 && Math.abs(a.lon - (13 + 26 / 60)) < 1e-9);
  assert.equal(a.radiusNm, 5); assert.equal(a.cat, 'R');
  assert.deepEqual(a.lower, { value: 0, unit: 'FT', ref: 'GND' });
  assert.deepEqual(a.upper, { value: 4500, unit: 'FT', ref: 'MSL' });
  assert.equal(a.schedule, '1000-1200 1400-1600');
  assert.match(a.text, /AREA DI PROVA/);
  assert.equal(b.cat, 'Q'); assert.equal(b.est, true);
  assert.deepEqual(b.upper, { value: 95, unit: 'FL', ref: 'STD' });
  assert.equal(c.cat, ''); assert.equal(c.perm, true); assert.equal(c.to, Infinity); assert.deepEqual(c.locations, ['LIAP']);
  assert.equal(d.wide, true);
  assert.equal(e.cat, 'Q'); assert.equal(e.upper.value, 1300);
});

test('senza F) e G) valgono i livelli della riga Q (000 = suolo, 999 = illimitato)', () => {
  const { notams: [n] } = parseNotams('X9911/26 NOTAMN Q) LIRR/QRRCA/IV/BO/W/000/999/4200N01300E004 A) LIRR B) 2612041000 C) 2612041100 E) PROVA.');
  assert.deepEqual(n.lower, { value: 0, unit: 'FT', ref: 'GND' });
  assert.equal(limitFt(n.upper, 0), 99999);
  const { notams: [m] } = parseNotams('X9912/26 NOTAMN Q) LIRR/QRRCA/IV/BO/W/050/085/4200N01300E004 A) LIRR B) 2612041000 C) 2612041100 E) PROVA.');
  assert.deepEqual(m.lower, { value: 50, unit: 'FL', ref: 'STD' });
});

test('validità: da B) a C) per intero; senza date leggibili vale sempre', () => {
  const [a] = parseNotams(PIB).notams;
  const T = (d, h) => Date.UTC(2026, 11, d, h);
  assert.equal(notamActive(a, T(4, 0), T(4, 23)), true);
  assert.equal(notamActive(a, T(4, 16) + 60e3, T(4, 23)), false);
  assert.equal(notamActive(a, T(3, 0), T(4, 9)), false);
  assert.equal(notamActive({ ok: false }, 0, 1), true);
});

test('area sulla carta solo per zone e avvisi con raggio sotto 100 NM', () => {
  const [a, , c, d] = parseNotams(PIB).notams;
  const s = notamAirspace(a, 'PIB di prova');
  assert.equal(s.type, 'NOTAM'); assert.equal(s.notamCat, 'R'); assert.equal(s.name, 'NOTAM X9901/26');
  assert.ok(s.rings[0].length > 60);
  // il cerchio passa a 5 NM dal centro
  const [lon, lat] = s.rings[0][0], dLat = (lat - a.lat) * 60;
  assert.ok(Math.abs(dLat - 5) < 0.05 && Math.abs(lon - a.lon) < 1e-6);
  assert.equal(notamAirspace(c, 'x'), null);   // pista: nessuna area
  assert.equal(notamAirspace(d, 'x'), null);   // tutta la FIR
  assert.equal(notamCategory('RP'), 'P'); assert.equal(notamCategory('WU'), 'Q'); assert.equal(notamCategory('FA'), '');
});
