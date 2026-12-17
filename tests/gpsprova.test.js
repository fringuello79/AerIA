// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Prova del GPS del tablet (web-prototype/src/gpsprova.js): giudizio a regole su misure INVENTATE per la prova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gpsTestVerdict, gpsTestCompare, PROVA_S } from '../web-prototype/src/gpsprova.js';

// misure di prova (INVENTATE): primo fix a ttff s, poi una posizione al secondo salvo i secondi in «buchi»
function prova({ ttff = 20, prec = 4, usati = 12, visti = 20, cn0 = 40, buchi = [], n = PROVA_S } = {}) {
  const out = []; let last = -Infinity;
  for (let t = 0; t < n; t++) {
    if (t >= ttff && !buchi.some(([a, b]) => t >= a && t < b)) last = t;
    out.push({ t, fixAgeS: t - last, prec: t >= ttff ? prec : NaN, usati: t >= ttff ? usati : 0, visti, cn0, sistemi: 3 });
  }
  return out;
}

test('tablet buono all’aperto: posizione continua, 4 m, 12 satelliti', () => {
  const v = gpsTestVerdict(prova(), { gpsPresente: true, luogo: 'aperto' });
  assert.equal(v.lvl, 'buono');
  assert.equal(v.numeri.continuita, 1);
  assert.equal(v.numeri.pause, 0);
  assert.equal(v.numeri.ttff, 20);
  assert.match(v.consiglio, /posizione nell’aereo/);
});

test('una pausa di 8 s: non più buono né sufficiente (pausa oltre 5 s)', () => {
  const v = gpsTestVerdict(prova({ buchi: [[100, 108]] }), { gpsPresente: true });
  assert.equal(v.numeri.pause, 1);
  assert.equal(v.numeri.pausaMaxS, 8);   // 5 secondi oltre la soglia + i 3 s della soglia
  assert.equal(v.lvl, 'scarso');
  assert.match(v.consiglio, /ricevitore del tablet che si ferma/);   // segnale buono ma posizione non continua
});

test('pausa breve di 4 s: sufficiente, non buono', () => {
  const v = gpsTestVerdict(prova({ buchi: [[100, 104]] }), { gpsPresente: true });
  assert.equal(v.numeri.pause, 1);
  assert.equal(v.lvl, 'sufficiente');
});

test('segnale debole anche all’aperto: colpa del tablet, serve un GPS esterno', () => {
  const v = gpsTestVerdict(prova({ cn0: 27, prec: 30, usati: 5 }), { gpsPresente: true, luogo: 'aperto' });
  assert.equal(v.lvl, 'scarso');
  assert.match(v.consiglio, /ricevitore \(o l’antenna\) del tablet/);
});

test('segnale debole nell’aereo: colpa della posizione', () => {
  const v = gpsTestVerdict(prova({ cn0: 27, prec: 30, usati: 5 }), { gpsPresente: true, luogo: 'aereo' });
  assert.equal(v.lvl, 'scarso');
  assert.match(v.consiglio, /vicino al parabrezza/);
  assert.match(v.titolo, /nell’aereo/);
});

test('casi limite: senza GPS, nessuna posizione, prova troppo corta', () => {
  assert.match(gpsTestVerdict([], { gpsPresente: false }).titolo, /non ha il ricevitore/);
  const mai = gpsTestVerdict(prova({ ttff: 999 }), { gpsPresente: true });
  assert.equal(mai.lvl, 'scarso'); assert.match(mai.titolo, /Nessuna posizione/);
  const corta = gpsTestVerdict(prova({ ttff: 150 }), { gpsPresente: true });
  assert.equal(corta.lvl, 'incompleta');
  // pagina web senza satelliti: decide solo con continuità e precisione
  const web = gpsTestVerdict(prova().map(s => ({ ...s, usati: undefined, visti: undefined, cn0: undefined })), { gpsPresente: true });
  assert.equal(web.lvl, 'buono'); assert.ok(web.righe.some(r => /dato non disponibile/.test(r)));
});

test('confronto aperto/aereo: dice se è il tablet o la posizione', () => {
  assert.match(gpsTestCompare({ lvl: 'scarso' }, { lvl: 'scarso' }), /è il tablet/);
  assert.match(gpsTestCompare({ lvl: 'buono' }, { lvl: 'scarso' }), /posizione nell’aereo/);
  assert.match(gpsTestCompare({ lvl: 'buono' }, { lvl: 'buono' }), /va bene sia/);
  assert.equal(gpsTestCompare(null, { lvl: 'buono' }), '');
});
