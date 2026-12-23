// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slopeAt, windVec, verticalAir, crossLevel, crestMarginFt, findRidges, analyzeRidges, sottoventoWarnings, routeSamples, SOGLIE } from '../web-prototype/src/sottovento.js';
import { degLengths, FT } from '../web-prototype/src/geo.js';
import { fromCompact, columnAt, nearestPoint, windAtAlt } from '../web-prototype/src/forecast.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} invece di ${b}`);

// Terreno INVENTATO per le prove: cresta est-ovest a lat0, 2000 m in cima, pendenza 0,3 su entrambi i lati, fondovalle 500 m
const LAT0 = 42.1, LON0 = 13.5, Lg = degLengths(LAT0);
const ridge = (lon, lat) => Math.max(500, 2000 - 0.3 * Math.abs((lat - LAT0) * Lg.lat));
const flat = () => 700;
const latAt = yM => LAT0 + yM / Lg.lat;
const N = { lon: LON0, lat: latAt(8000) }, S = { lon: LON0, lat: latAt(-8000) };

function run({ route, elevM = ridge, wind, altFt = NaN, climbFpm = NaN }) {
  const samples = routeSamples(route, elevM, 100), total = samples.at(-1).d;
  const pointAt = d => { const t = d / total; return { lon: route[0].lon + t * (route[1].lon - route[0].lon), lat: route[0].lat + t * (route[1].lat - route[0].lat) }; };
  return analyzeRidges({ samples, total, pointAt, elevM, windAt: () => wind, altAt: () => altFt, climbFpmAt: () => climbFpm });
}

test('aria verticale: valore calcolato a mano (20 kt contro un pendio 0,3 → 608 ft/min)', () => {
  // 20 kt × 0,3 = 6 kt = 3,0867 m/s = 607,6 ft/min
  near(verticalAir({ kt: 20, dir: 0 }, { gx: 0, gy: -0.3 }), 607.6, 0.5, 'vento da nord su pendio che sale verso sud:');
  near(verticalAir({ kt: 20, dir: 0 }, { gx: 0, gy: 0.3 }), -607.6, 0.5, 'stesso vento, pendio che scende verso sud:');
  near(verticalAir({ kt: 20, dir: 90 }, { gx: 0, gy: 0.3 }), 0, 1e-9, 'vento parallelo al pendio:');
  assert.ok(Number.isNaN(verticalAir(null, { gx: 0, gy: 0.3 })));
  assert.ok(Number.isNaN(verticalAir({ kt: NaN, dir: 0 }, { gx: 0, gy: 0.3 })));
  const w = windVec({ kt: 10, dir: 270 });   // da ovest: soffia verso est
  near(w.u, 10, 1e-9); near(w.v, 0, 1e-9);
});

test('pendenza: valore esatto sul terreno inventato, null se manca un dato', () => {
  const g = slopeAt(ridge, LON0, latAt(-3000));
  near(g.gx, 0, 1e-9); near(g.gy, 0.3, 1e-5);
  near(slopeAt(ridge, LON0, latAt(3000)).gy, -0.3, 1e-5);
  assert.equal(slopeAt(() => NaN, LON0, LAT0), null);
  assert.equal(slopeAt((lon, lat) => (lat > LAT0 ? NaN : 1000), LON0, LAT0), null);
});

test('soglie esatte: 15, 25 e 30 kt; margine 1000 o 2000 ft oltre 20 kt', () => {
  assert.equal(crossLevel(14.9), 'ok');
  assert.equal(crossLevel(15), 'warn');
  assert.equal(crossLevel(-15), 'warn');
  assert.equal(crossLevel(24.9), 'warn');
  assert.equal(crossLevel(25), 'crit');
  assert.equal(crossLevel(NaN), 'off');
  assert.equal(crestMarginFt(19), 1000);
  assert.equal(crestMarginFt(20), 1000);
  assert.equal(crestMarginFt(21), 2000);
  assert.equal(crestMarginFt(NaN), 1000);
  assert.deepEqual([SOGLIE.warnKt, SOGLIE.critKt, SOGLIE.forteKt], [15, 25, 30]);
});

test('creste: una sola sulla cresta inventata, nessuna in pianura né sotto i 500 ft di dislivello', () => {
  const s = routeSamples([N, S], ridge, 100);
  const r = findRidges(s);
  assert.equal(r.length, 1);
  near(r[0].d, 8000, 100, 'distanza della cresta:');
  near(r[0].t, 2000 * FT, 100 * FT * 0.3 + 1, 'quota della cresta:');
  assert.equal(findRidges(routeSamples([N, S], flat, 100)).length, 0);
  const bump = (lon, lat) => 700 + Math.max(0, 140 - 0.3 * Math.abs((lat - LAT0) * Lg.lat));   // 140 m = 459 ft
  assert.equal(findRidges(routeSamples([N, S], bump, 100)).length, 0);
  assert.equal(findRidges([{ d: 0, t: 100 }, { d: 100, t: NaN }, { d: 200, t: 100 }]).length, 0);
});

test('vento nel verso del volo: si arriva da sopravento, sottovento dopo la cresta con la discesa del pendio', () => {
  const [r] = run({ route: [N, S], wind: { kt: 20, dir: 0 } });   // volo verso sud, vento da nord
  assert.equal(r.level, 'warn');
  assert.equal(r.fromLee, false);
  near(r.perpKt, 20, 0.5);
  near(r.sinkFpm, 608, 2, 'discesa stimata sul pendio:');
});

test('vento invertito: i due versanti si scambiano', () => {
  const [r] = run({ route: [N, S], wind: { kt: 20, dir: 180 } });   // volo verso sud, vento da sud
  assert.equal(r.fromLee, true);
  near(r.sinkFpm, 608, 2);
  const [r2] = run({ route: [S, N], wind: { kt: 20, dir: 0 } });   // stessa aria, volo verso nord
  assert.equal(r2.fromLee, true);
});

test('vento parallelo alla cresta: nessun livello', () => {
  const [r] = run({ route: [N, S], wind: { kt: 40, dir: 90 } });
  assert.equal(r.level, 'ok');
  near(r.perpKt, 0, 0.5);
  assert.equal(r.sinkFpm, 0);
  // ma il vento forte in cresta resta segnalato
  assert.ok(sottoventoWarnings([r]).some(w => w.lvl === 'crit' && /Vento in cresta forte/.test(w.title)));
});

test('rotta obliqua di 45° alla cresta: componente perpendicolare, non velocità totale', () => {
  const NE = { lon: LON0 + 8000 / Lg.lon, lat: latAt(8000) }, SW = { lon: LON0 - 8000 / Lg.lon, lat: latAt(-8000) };
  const [r] = run({ route: [NE, SW], wind: { kt: 30, dir: 0 } });
  near(r.perpKt, 30, 1.5, 'cresta est-ovest, vento da nord: tutto perpendicolare anche con la rotta a 45°');
  const [r2] = run({ route: [NE, SW], wind: { kt: 30, dir: 45 } });
  near(r2.perpKt, 30 * Math.SQRT1_2, 1.5, 'vento a 45° dalla cresta:');
});

test('dato mancante o guasto: «non controllato», mai «calma»', () => {
  for (const wind of [null, { kt: NaN, dir: 0 }, { kt: 20, dir: undefined }]) {
    const R = run({ route: [N, S], wind });
    assert.equal(R[0].level, 'off');
    const W = sottoventoWarnings(R);
    assert.equal(W.length, 1);
    assert.equal(W[0].lvl, 'info');
    assert.match(W[0].text, /non vuol dire calma/);
  }
  assert.deepEqual(sottoventoWarnings([]), []);
});

test('margine sulla cresta: 900/1000 ft con 19 kt, 1900/2000 ft con 21 kt', () => {
  const crestFt = run({ route: [N, S], wind: { kt: 19, dir: 0 } })[0].crestFt;
  const low = (kt, m) => run({ route: [N, S], wind: { kt, dir: 0 }, altFt: crestFt + m })[0].lowMargin;
  assert.equal(low(19, 900), true);
  assert.equal(low(19, 1000), false);
  assert.equal(low(21, 1900), true);
  assert.equal(low(21, 2000), false);
  assert.equal(run({ route: [N, S], wind: { kt: 19, dir: 0 } })[0].lowMargin, false, 'quota sconosciuta: nessuna conclusione');
});

test('rateo dell\'aereo contro la discesa stimata (solo arrivando da sottovento)', () => {
  const lee = c => run({ route: [N, S], wind: { kt: 20, dir: 180 }, climbFpm: c })[0];
  assert.equal(lee(600).climbShort, true);
  assert.equal(lee(620).climbShort, false);
  assert.equal(lee(NaN).climbShort, false);
  assert.equal(run({ route: [N, S], wind: { kt: 20, dir: 0 }, climbFpm: 300 })[0].climbShort, false, 'da sopravento non si applica');
  assert.equal(run({ route: [N, S], wind: { kt: 10, dir: 180 }, climbFpm: 100 })[0].climbShort, false, 'sotto i 15 kt non si applica');
});

test('avvisi: livello, consigli, vento forte da 30 kt e parole prudenti', () => {
  const crestFt = run({ route: [N, S], wind: { kt: 20, dir: 0 } })[0].crestFt;
  const W = sottoventoWarnings(run({ route: [N, S], wind: { kt: 26, dir: 180 }, altFt: crestFt + 1500, climbFpm: 500 }), { when: '09:00 UTC' });
  assert.equal(W.length, 1);
  assert.equal(W[0].lvl, 'crit');
  assert.equal(W[0].kind, 'sottovento');
  assert.match(W[0].text, /lato sottovento/);
  assert.match(W[0].text, /45°/);
  assert.match(W[0].text, /almeno 2000 ft/);
  assert.match(W[0].text, /non supera la discesa stimata/);
  assert.match(W[0].text, /09:00 UTC/);
  assert.ok(W[0].at > 7000 && W[0].at < 9000);
  assert.equal(sottoventoWarnings(run({ route: [N, S], wind: { kt: 29.9, dir: 0 } })).filter(w => /forte/.test(w.title)).length, 0);
  assert.equal(sottoventoWarnings(run({ route: [N, S], wind: { kt: 30, dir: 0 } })).filter(w => /forte/.test(w.title)).length, 1);
  for (const kt of [10, 20, 30, 45]) for (const w of sottoventoWarnings(run({ route: [N, S], wind: { kt, dir: 0 } })))
    assert.doesNotMatch(w.title + w.text, /sicur|garantit|liber/i);
  assert.equal(sottoventoWarnings(run({ route: [N, S], wind: { kt: 14, dir: 0 } })).length, 0, 'sotto i 15 kt nessun avviso');
});

test('vento vero della previsione salvata (ICON-2I 6/11/2026 09 UTC) sulla cresta inventata', () => {
  const fc = fromCompact(JSON.parse(readFileSync(new URL('./fixtures/icon2i-2026-11-06T09.json', import.meta.url))));
  const windAt = (lon, lat, ft) => windAtAlt(columnAt(fc, nearestPoint(fc, lon, lat).i, 0), ft);
  const w = windAt(LON0, LAT0, 2000 * FT);
  assert.ok(w.dir > 150 && w.dir < 250, `vento da sud-ovest atteso, ${w.dir}°`);
  const samples = routeSamples([S, N], ridge, 100), total = samples.at(-1).d;
  const pointAt = d => ({ lon: LON0, lat: S.lat + (N.lat - S.lat) * d / total });
  const [r] = analyzeRidges({ samples, total, pointAt, elevM: ridge, windAt });
  assert.equal(r.fromLee, false, 'volo verso nord con vento da sud: si arriva da sopravento');
  assert.ok(r.sinkFpm > 0, 'discesa stimata sul versante nord');
  const pointBack = d => ({ lon: LON0, lat: N.lat + (S.lat - N.lat) * d / total });
  const [b] = analyzeRidges({ samples: routeSamples([N, S], ridge, 100), total, pointAt: pointBack, elevM: ridge, windAt });
  assert.equal(b.fromLee, true, 'al contrario si arriva dal lato sottovento');
});

test('campioni lungo la rotta: distanze progressive e punti di virata una volta sola', () => {
  const s = routeSamples([N, { lon: LON0, lat: LAT0 }, S], flat, 1000);
  assert.equal(s[0].d, 0);
  near(s.at(-1).d, 16000, 20);
  for (let i = 1; i < s.length; i++) assert.ok(s[i].d > s[i - 1].d);
  near(s[1].t, 700 * FT, 1e-6);
});

import { forecastFit } from '../web-prototype/src/sottovento.js';
test('previsione di un altro giorno o superata: creste non controllate, con il motivo', () => {
  const t = Date.UTC(2026, 11, 23, 9), h = 3600e3, d = '2026-12-23';
  assert.equal(forecastFit({ tFc: t, now: t + h, fcDate: d, flightDate: d }), '');
  assert.equal(forecastFit({ tFc: t, now: t + 2 * h, fcDate: d, flightDate: d }), '');
  assert.equal(forecastFit({ tFc: t, now: t + 2 * h + 1, fcDate: d, flightDate: d }), 'superata');
  assert.equal(forecastFit({ tFc: t, now: t, fcDate: d, flightDate: '2026-12-24' }), 'altro giorno');
  assert.equal(forecastFit({ tFc: NaN, now: t, fcDate: d, flightDate: d }), 'mancante');
  const w = sottoventoWarnings([{ level: 'off', d: 0 }], { unfit: 'altro giorno' });
  assert.match(w[0].text, /non è del giorno del volo/);
});
