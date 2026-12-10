// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Centri abitati (SERA.5005 f)1), 0.27.0). Maschera e quote INVENTATE per la prova; valori attesi calcolati a mano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCentri, congestedAt, congestedNear, congestedMinFt, legCongested, SERA_CONGESTED_FT, UNKNOWN_BUILDING_FT } from '../web-prototype/src/centri.js';
import { lookahead, eventSpeech } from '../web-prototype/src/rules.js';
import { gzipSync } from 'node:zlib';

// maschera INVENTATA 40 × 40 celle da 0,0025° con angolo sud-ovest in 13,40 E 42,00 N: un «paese» di 4 × 4 celle
// (13,450–13,460 E, 42,050–42,060 N)
function mask(enc = 'bits-base64') {
  const w = 40, h = 40, bits = new Uint8Array(Math.ceil(w * h / 8));
  for (let j = 20; j < 24; j++) for (let i = 20; i < 24; i++) { const k = j * w + i; bits[k >> 3] |= 0x80 >> (k & 7); }
  const data = Buffer.from(enc === 'bits-gzip-base64' ? gzipSync(bits) : bits).toString('base64');
  return { lon0: 13.40, lat0: 42.00, step: 0.0025, w, h, encoding: enc, data };
}

test('maschera: lettura in chiaro e compressa, celle dentro e fuori', async () => {
  for (const enc of ['bits-base64', 'bits-gzip-base64']) {
    const m = await decodeCentri(mask(enc));
    assert.equal(congestedAt(m, 13.455, 42.055), true);
    assert.equal(congestedAt(m, 13.4501, 42.0501), true);
    assert.equal(congestedAt(m, 13.4499, 42.055), false);
    assert.equal(congestedAt(m, 13.461, 42.055), false);
    assert.equal(congestedAt(m, 12.0, 42.0), false);       // fuori dalla maschera
  }
  await assert.rejects(decodeCentri({ ...mask(), encoding: 'altro' }));
  await assert.rejects(decodeCentri({ ...mask(), data: 'AAAA' }));
  assert.equal(congestedAt(null, 13.455, 42.055), false);
});

test('entro 600 m: il bordo del paese conta da 600 m, non da 700', async () => {
  const m = await decodeCentri(mask());
  // bordo ovest del paese a 13,450 E; a 42,055 N un grado di longitudine è 111320 × cos(42,055°) = 82 693 m
  const at = dm => 13.450 - dm / 82693;
  assert.equal(congestedNear(m, at(550), 42.055), true);
  assert.equal(congestedNear(m, at(650), 42.055), false);
  // a nord: bordo a 42,060; 600 m = 0,005396°
  assert.equal(congestedNear(m, 13.455, 42.060 + 0.0050), true);
  assert.equal(congestedNear(m, 13.455, 42.060 + 0.0058), false);
});

test('quota minima: 1000 ft sopra il rilievo più alto entro 600 m + 100 ft di edifici, o sopra l\'ostacolo noto più alto', async () => {
  const m = await decodeCentri(mask());
  assert.equal(SERA_CONGESTED_FT + UNKNOWN_BUILDING_FT, 1100);
  assert.equal(congestedMinFt(m, 13.455, 42.055, 2200), 3300);
  assert.equal(congestedMinFt(m, 13.455, 42.055, 2200, 2450), 3450);   // campanile noto di 250 ft sul suolo
  assert.equal(congestedMinFt(m, 13.455, 42.055, 2200, 2250), 3300);   // ostacolo più basso dei 100 ft di riserva
  assert.equal(congestedMinFt(m, 13.30, 42.055, 2200), null);          // nessun paese vicino
  assert.equal(congestedMinFt(m, 13.455, 42.055, NaN), null);          // rilievo sconosciuto: niente numero inventato
});

test('tratto di rotta: il punto più basso rispetto alla minima', async () => {
  const m = await decodeCentri(mask());
  const minAt = (lon, lat) => congestedMinFt(m, lon, lat, 2200);
  const a = { lon: 13.40, lat: 42.055 }, b = { lon: 13.50, lat: 42.055 }, len = 0.1 * 82693;
  const w = legCongested(a, b, len, () => 3000, minAt);
  assert.ok(w && w.reqFt === 3300 && w.altFt === 3000 && w.shortFt === 300);
  assert.equal(legCongested(a, b, len, () => 3400, minAt), null);
  assert.equal(legCongested({ lon: 13.40, lat: 42.02 }, { lon: 13.50, lat: 42.02 }, len, () => 2500, minAt), null);   // passa a sud
});

test('previsione in volo: avviso «centro abitato» entro 60 s, salvo vicino a un campo; per il VDS «aggiralo»', async () => {
  const m = await decodeCentri(mask());
  const terrain = { elevFt: () => 2200, maxNearFt: () => 2200, maxWithinFt: () => 2200 };
  const base = { pos: { lon: 13.43, lat: 42.055 }, trackDeg: 90, gsKt: 95, altFt: 3000, minutes: 2, pilot: 'ag', qnh: 1013, airspaces: [], terrain, day: { vdsAgl: 1000 },
    congestedReqFt: (lon, lat) => congestedMinFt(m, lon, lat, 2200) };
  const ev = lookahead(base).events.find(e => e.kind === 'congested');
  // bordo ovest del paese a 13,450: 0,020° = 1654 m, meno i 600 m del raggio = 1054 m; a 95 kt (48,9 m/s) 21,6 s:
  // la previsione va a passi di 5 s, quindi il primo punto dentro è a 25 s (detto «tra 30 secondi», a decine)
  assert.ok(ev && ev.lvl === 'warn' && ev.t === 25 && ev.reqFt === 3300, JSON.stringify(ev));
  assert.equal(eventSpeech(ev), 'Centro abitato tra 30 secondi. Sali a 3300 piedi.');
  assert.equal(lookahead({ ...base, altFt: 3400 }).events.filter(e => e.kind === 'congested').length, 0);
  assert.equal(lookahead({ ...base, floorFt: 2000 }).events.filter(e => e.kind === 'congested').length, 0);   // decollo e atterraggio
  assert.equal(lookahead({ ...base, congestedReqFt: undefined }).events.filter(e => e.kind === 'congested').length, 0);
  const vds = lookahead({ ...base, pilot: 'basico' }).events.find(e => e.kind === 'congested');
  assert.equal(eventSpeech(vds), 'Centro abitato tra 30 secondi. Aggiralo.');
});
