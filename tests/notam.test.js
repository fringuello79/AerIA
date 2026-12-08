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
  assert.equal(s.type, 'NOTAM'); assert.equal(s.notamCat, 'R'); assert.equal(s.name, 'NOTAM X9901/26 zona temporanea');
  assert.ok(s.rings[0].length > 60);
  // il cerchio passa a 5 NM dal centro
  const [lon, lat] = s.rings[0][0], dLat = (lat - a.lat) * 60;
  assert.ok(Math.abs(dLat - 5) < 0.05 && Math.abs(lon - a.lon) < 1e-6);
  assert.equal(notamAirspace(c, 'x'), null);   // pista: nessuna area
  assert.equal(notamAirspace(d, 'x'), null);   // tutta la FIR
  assert.equal(notamCategory('RP'), 'P'); assert.equal(notamCategory('WU'), 'Q'); assert.equal(notamCategory('FA'), '');
});

// ---- Validazione 0.25.0 (6/12/2026): casi di rottura. Testi INVENTATI, numeri X98xx.
const one = t => parseNotams(t);
const HEAD = (id, q = 'QRTCA', hi = '045') => `${id} NOTAMN\nQ) LIRR/${q}/IV/BO/W/000/${hi}/4203N01326E005\nA) LIRR B) 2612041000 C) 2612041600\n`;

test('il testo E) con un elenco «A) … B) …» resta intero e non cambia i limiti', () => {
  const { notams: [n] } = one(HEAD('X9801/26') + 'E) AREA DI PROVA: A) PRIMA PARTE B) SECONDA PARTE C) TERZA. FINE.\nF) SFC G) 4500FT AMSL');
  assert.match(n.text, /A\) PRIMA PARTE B\) SECONDA PARTE C\) TERZA\. FINE\.$/);
  assert.deepEqual(n.upper, { value: 4500, unit: 'FT', ref: 'MSL' });
  assert.deepEqual(n.locations, ['LIRR']);
});

test('F) e G) attaccati al valore: il limite inferiore non prende quello superiore', () => {
  const { notams: [n] } = one('X9807/26 NOTAMN\nQ) LIRR/QRTCA/IV/BO/W/000/020/4203N01326E005\nA)LIRR B)2612041000 C)2612041600\nE)PROVA.\nF)GND G)300M AGL');
  assert.deepEqual(n.lower, { value: 0, unit: 'FT', ref: 'GND' });
  assert.deepEqual(n.upper, { value: 300, unit: 'M', ref: 'GND' });
  assert.equal(n.text, 'PROVA.');
  assert.equal(n.from, Date.UTC(2026, 11, 4, 10, 0));
});

test('la coda di pagina dopo G) non cambia il limite superiore', () => {
  const { notams: [n] } = one(HEAD('X9808/26') + 'E) PROVA.\nF) SFC G) 4500FT AMSL\nPagina 2 di 5 - validita FL010 - UNL - 04/12/2026 10:22');
  assert.deepEqual(n.upper, { value: 4500, unit: 'FT', ref: 'MSL' });
});

test('F) o G) in una forma non prevista: valgono i livelli della riga Q (più larghi)', () => {
  const { notams: [n] } = one(HEAD('X9813/26') + 'E) PROVA.\nF) VEDI TESTO G) VEDI TESTO');
  assert.deepEqual(n.lower, { value: 0, unit: 'FT', ref: 'GND' });
  assert.deepEqual(n.upper, { value: 45, unit: 'FL', ref: 'STD' });
});

test('riferimenti ad altri NOTAM nel testo non spezzano il NOTAM', () => {
  const { notams, unread } = one(HEAD('X9802/26') + 'E) AREA DI PROVA. REF AIP SUP\nS9999/26 E NOTAM\nX9700/26 PER I DETTAGLI.\nF) SFC G) 2000FT AMSL\n' + HEAD('X9803/26') + 'E) SECONDA.');
  assert.deepEqual(notams.map(n => n.id), ['X9802/26', 'X9803/26']);
  assert.equal(unread.length, 0);
  assert.match(notams[0].text, /X9700\/26 PER I DETTAGLI\.$/);
  assert.equal(notams[0].upper.value, 2000);
});

test('un NOTAM senza riga Q non sparisce: resta tra quelli da leggere a mano', () => {
  const { notams, unread } = one(HEAD('X9804/26') + 'E) PRIMA.\nX9805/26\nA) LIRR B) 2612041000 C) 2612041600\nE) ZONA VIETATA SENZA RIGA Q.\n' + HEAD('X9806/26') + 'E) TERZA.');
  assert.deepEqual(notams.map(n => n.id), ['X9804/26', 'X9806/26']);
  assert.deepEqual(unread.map(u => u.id), ['X9805/26']);
  assert.match(unread[0].raw, /ZONA VIETATA/);
  assert.equal(notams[0].text, 'PRIMA.');
});

test('date non leggibili (WIE, UFN) o rovesciate: il NOTAM vale sempre e l’area resta sulla carta', () => {
  const { notams: [n] } = one('X9810/26 NOTAMR X9809/26\nQ) LIRR/QRPCA/IV/BO/W/000/999/4203N01326E003\nA) LIRR B) WIE C) UFN\nE) PROIBITA DI PROVA.');
  assert.equal(n.timeOk, false); assert.equal(n.geoOk, true);
  assert.equal(notamActive(n, 0, 1), true);
  assert.equal(notamAirspace(n, 'x').notamCat, 'P');
  const { notams: [r] } = one('X9814/26 NOTAMN\nQ) LIRR/QRTCA/IV/BO/W/000/045/4203N01326E005\nA) LIRR B) 2612041600 C) 2612041000\nE) DATE ROVESCIATE.');
  assert.equal(r.timeOk, false); assert.equal(notamActive(r, 0, 1), true);
});

test('riga Q con spazi (testo estratto da un PDF) e minuti impossibili', () => {
  const { notams: [n] } = one('X9811/26 NOTAMN\nQ) LIRR / QRTCA / IV / BO / W / 000 / 045 / 4203N 01326E 005\nA) LIRR B) 2612041000 C) 2612041600\nE) PROVA.');
  assert.equal(n.radiusNm, 5); assert.ok(notamAirspace(n, 'x'));
  const { notams: [k] } = one('X9815/26 NOTAMN\nQ) LIRR/QRTCA/IV/BO/W/000/045/4275N01326E005\nA) LIRR B) 2612041000 C) 2612041600\nE) MINUTI IMPOSSIBILI.');
  assert.equal(k.geoOk, false); assert.equal(notamAirspace(k, 'x'), null);
});

test('un elenco di NOTAM in un formato diverso (senza campi ICAO) non viene letto a metà', () => {
  const { notams, unread } = one('LIRR  ROMA ACC\nX9816/26 - TESTO LIBERO DI PROVA WI AREA 0.5NM. GND - 500FT AGL\n\nX9817/26 - ALTRO TESTO DI PROVA.');
  assert.equal(notams.length, 0); assert.equal(unread.length, 0);
});

// ---- 0.26.0: a voce niente codice del NOTAM
import { eventSpeech } from '../web-prototype/src/rules.js';
import { nearSpeech } from '../web-prototype/src/alerts.js';
test('voce: «NOTAM, di che cosa si tratta, quando», senza codice; gli altri spazi come prima', () => {
  const [a, b] = parseNotams(PIB).notams, sa = notamAirspace(a, 'x'), sb = notamAirspace(b, 'x');
  assert.equal(eventSpeech({ kind: 'airspace', t: 90, airspace: sa }), 'NOTAM, zona temporanea, tra 1 minuto e 30 secondi.');
  assert.equal(eventSpeech({ kind: 'airspace', t: 5, airspace: sb }), 'NOTAM, paracadutisti, adesso.');
  assert.equal(eventSpeech({ kind: 'airspace', t: 60, airspace: sa, marginal: true }), 'Vicino al limite di NOTAM, zona temporanea, tra 1 minuto.');
  assert.ok(!/X99/.test(eventSpeech({ kind: 'airspace', t: 90, airspace: sa })));
  assert.equal(nearSpeech({ a: sb, distNm: 1.5, side: 'a destra' }), 'NOTAM, paracadutisti, vicino, a 1,5 miglia a destra.');
  const ctr = { name: 'PROVA CTR', type: 'CTR', cls: 'D', lower: { value: 0, unit: 'FT', ref: 'GND' }, upper: { value: 2000, unit: 'FT', ref: 'MSL' } };
  assert.equal(eventSpeech({ kind: 'airspace', t: 60, airspace: ctr }), 'Spazio controllato PROVA CTR tra 1 minuto.');
  assert.equal(sa.name, 'NOTAM X9901/26 zona temporanea');   // sullo schermo il codice resta
});
