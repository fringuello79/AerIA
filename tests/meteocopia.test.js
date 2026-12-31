// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Copia del meteo per la versione nel browser (0.31.0): composizione, lettura, età, ripiego. Bollettini INVENTATI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { componi, areaPacchetto, MIN_STAZIONI } from '../tools/meteo_copia.mjs';
import { fetchWeather, leggiCopia, bboxMeteo, COPIA_METEO, COPIA_MAX_MIN, AWC } from '../web-prototype/src/weather.js';

const AREA = { latMin: 40, lonMin: 9.5, latMax: 45, lonMax: 16 }, T = Date.UTC(2026, 11, 31, 9, 0), MIN = 60000;
const metar = (n = 8) => Array.from({ length: n }, (_, i) => ({ icaoId: `XX${String.fromCharCode(65 + i)}P`, name: `Prova ${i}`, lat: 41 + i / 10, lon: 13, elev: 100, obsTime: (T - 20 * MIN) / 1000, altim: 1018, visib: '6+', clouds: [], rawOb: `METAR XX${i} INVENTATO Q1018`, rawTaf: 'TAF INVENTATO' }));
const sig = (lon, lat) => ({ icaoId: 'XXXX', seriesId: 'A1', validTimeFrom: T / 1000, validTimeTo: T / 1000 + 3600, hazard: 'TS', coords: [{ lon, lat }, { lon: lon + 1, lat }, { lon, lat: lat + 1 }], rawSigmet: 'INVENTATO' });
const risposta = (j, ok = true, status = 200) => ({ ok, status, json: async () => j });

test('area del pacchetto letta da pack.json, stessa richiesta dell’app', () => {
  assert.deepEqual(areaPacchetto(), AREA);
  assert.equal(bboxMeteo(AREA), '39.00,8.50,46.00,17.00');
});
test('copia: bollettini uguali, SIGMET solo vicini, risposte monche rifiutate', () => {
  const c = componi([...metar(), null, { icaoId: 'ROTTO' }], [sig(13, 42), sig(-80, 30), { coords: 'x' }], AREA, T);
  assert.equal(c.fatto, '2026-12-31T09:00:00.000Z');
  assert.equal(c.metar.length, 8); assert.deepEqual(c.metar[0], metar()[0]);
  assert.equal(c.isigmet.length, 1);
  assert.equal(componi(metar(), null, AREA, T).isigmet, null);
  assert.throws(() => componi(metar(MIN_STAZIONI - 1), [], AREA, T), /solo 4/);
  assert.throws(() => componi({ errore: 1 }, [], AREA, T), /non valida/);
});
test('lettura: vale l’ora della copia; ferma da oltre due ore o guasta non si usa', () => {
  const c = componi(metar(), [sig(13, 42)], AREA, T);
  const w = leggiCopia(c, AREA, T + 25 * MIN);
  assert.equal(w.fetched, T); assert.equal(w.copia, true); assert.equal(w.stations.length, 8); assert.equal(w.sigmets.length, 1); assert.equal(w.sigmetKo, false);
  assert.equal(Math.round(w.stations[0].ageMin), 45);
  assert.equal(leggiCopia(componi(metar(), null, AREA, T), AREA, T).sigmetKo, true);
  assert.throws(() => leggiCopia(c, AREA, T + (COPIA_MAX_MIN + 1) * MIN), /ferma da 2 ore/);
  assert.throws(() => leggiCopia(c, AREA, T - 11 * MIN), /futura/);
  for (const x of [null, {}, { fatto: 'x', metar: [] }, { fatto: c.fatto, metar: 'no' }]) assert.throws(() => leggiCopia(x, AREA, T), /non valida/);
});
test('fonti: browser solo dalla copia; app dal servizio e, se non risponde, dalla copia', async () => {
  const c = componi(metar(), [], AREA, T), chiesti = [];
  const rete = guasto => async u => { chiesti.push(u); if (u.startsWith(AWC)) { if (guasto) throw new TypeError('Failed to fetch'); return risposta(u.includes('isigmet') ? [] : metar()); } return risposta(c); };
  let w = await fetchWeather(AREA, rete(false), { diretto: false, copia: COPIA_METEO, now: () => T + MIN });
  assert.equal(w.copia, true); assert.deepEqual(chiesti, [COPIA_METEO]);
  w = await fetchWeather(AREA, rete(false), { copia: COPIA_METEO, now: () => T });
  assert.equal(w.copia, undefined); assert.equal(w.fetched, T);
  w = await fetchWeather(AREA, rete(true), { copia: COPIA_METEO, now: () => T + MIN });
  assert.equal(w.copia, true);
  await assert.rejects(fetchWeather(AREA, rete(true)), /Failed to fetch/);
  await assert.rejects(fetchWeather(AREA, async () => risposta(null, false, 404), { diretto: false, copia: COPIA_METEO }), /errore 404/);
});
test('SIGMET non arrivati: lo si sa, non risultano «nessuno»', async () => {
  const w = await fetchWeather(AREA, async u => (u.includes('isigmet') ? risposta(null, false, 500) : risposta(metar())));
  assert.equal(w.sigmetKo, true); assert.equal(w.sigmets.length, 0);
});
