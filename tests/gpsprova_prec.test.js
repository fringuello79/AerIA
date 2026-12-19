// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Prova del GPS: precisione mancante o larga (controllo generale 0.28.0). Campioni INVENTATI. Codice di fringuello79 di Avezzano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gpsTestVerdict, PROVA_S } from '../web-prototype/src/gpsprova.js';

const run = prec => Array.from({ length: PROVA_S }, (_, i) => ({ t: i + 1, fixAgeS: 0.5, prec, usati: 9, visti: 14, cn0: 40, sistemi: 3 }));

test('precisione non dichiarata: si giudica su continuità e satelliti, e lo si dice', () => {
  const v = gpsTestVerdict(run(NaN), { gpsPresente: true, luogo: 'aperto' });
  assert.equal(v.lvl, 'buono');
  assert.ok(v.righe.includes('Precisione: dato non disponibile.'));
});

test('posizione continua ma larga: scarso, con il consiglio sulla precisione e non sulle interruzioni', () => {
  const v = gpsTestVerdict(run(60), { gpsPresente: true, luogo: 'aperto' });
  assert.equal(v.lvl, 'scarso');
  assert.match(v.consiglio, /poco precisa/);
});
