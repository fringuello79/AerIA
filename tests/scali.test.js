// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Salite, discese e scali nei tempi del piano (0.27.0). Valori attesi calcolati a mano:
// tempo di salita = dislivello / rateo; distanza in salita = tempo × velocità di salita; il resto alla velocità al suolo.
// Nati dal piano vero LIAH – AQ07 – LIQN – LIRZ – LIAF – LIAH del 15/12/2026 (P96 Golf), verificato con strumenti indipendenti.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verticalProfile, profileTimes, splitFlights, altAtPts, eventMin } from '../web-prototype/src/vprofile.js';
import { computeNavlog, STOP_MIN, GOLF_ACM } from '../web-prototype/src/navlog.js';
import { analyseRoute, phaseAt, enforceLegClearance } from '../web-prototype/src/rules.js';
import { distM } from '../web-prototype/src/geo.js';

const NM = 1852;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} invece di ${b} (±${tol})`);
const climb = { rocSlFpm: 500, kt: 60 }, descent = { fpm: 500, kt: 100 };

test('tempi col profilo: salita 2000 → 6000 ft (8 min, 8 NM a 60 kt) poi 32 NM a 120 kt di velocità al suolo = 24 min', () => {
  const p = verticalProfile({ legs: [{ distM: 40 * NM, altFt: 6000 }], depElevFt: 2000, climb, descent });
  const t = profileTimes({ pts: p.pts, legStarts: [0, 40 * NM], gsKt: () => 120, climb, descent });
  near(t.climbMin[0], 8, 0.02, 'salita');
  near(t.legMin[0], 8 + 32 / 120 * 60, 0.05, 'tratto');             // alla sola crociera sarebbero 20 minuti
  near(t.minAt(8 * NM), 8, 0.05, 'ora della fine salita');
  near(t.minAt(40 * NM), 24, 0.05, 'ora dell’arrivo');
});

test('tempi col profilo: la salita e la discesa SUL campo contano, dal circuito a terra no', () => {
  // campo a 1000 ft, salita sul campo fino a 2000 ft (2 min), poi in rotta fino a 4000 ft (4 min, 4 NM), 26 NM in piano
  // e in discesa a 100 kt (15,6 min), arrivo sopra il campo a 3000 ft e discesa lì fino al circuito a 2000 ft (2 min)
  const p = verticalProfile({ legs: [{ distM: 30 * NM, altFt: 4000 }], depElevFt: 1000, arrElevFt: 1000, climb, descent, circuitFt: 1000, depOverheadFt: 2000, arrOverheadFt: 3000, land: true });
  const t = profileTimes({ pts: p.pts, legStarts: [0, 30 * NM], gsKt: () => 100, climb, descent });
  near(t.overMin[0], 2 + 2, 0.02, 'tempo sul campo (salita più discesa)');
  near(t.descOverMin[0], 2, 0.02, 'discesa sul campo');
  near(t.climbMin[0], 2 + 4, 0.02, 'salita in tutto');
  near(t.legMin[0], 2 + 4 + 26 / 100 * 60 + 2, 0.05, 'tratto');
  assert.equal(p.pts.at(-1).gnd, true, 'l’ultimo vertice è a terra');
});

test('tempi col profilo: un tratto in piano che attraversa un punto prende la velocità di ciascun tratto', () => {
  const p = verticalProfile({ legs: [{ distM: 20 * NM, altFt: 3000 }, { distM: 20 * NM, altFt: 3000 }], climb, descent });   // già in volo, tutto in piano
  const t = profileTimes({ pts: p.pts, legStarts: [0, 20 * NM, 40 * NM], gsKt: k => (k === 0 ? 120 : 60), climb, descent });
  near(t.legMin[0], 10, 0.01, 'primo tratto a 120 kt'); near(t.legMin[1], 20, 0.01, 'secondo tratto a 60 kt');
});

test('velocità vera in salita: la rampa si allunga, il tempo di salita resta dislivello / rateo', () => {
  const tas = { ...climb, tasAt: () => 66 };                   // 10 % più della indicata
  const a = verticalProfile({ legs: [{ distM: 40 * NM, altFt: 6000 }], depElevFt: 2000, climb, descent });
  const b = verticalProfile({ legs: [{ distM: 40 * NM, altFt: 6000 }], depElevFt: 2000, climb: tas, descent });
  const toc = p => p.events.find(e => e.kind === 'TOC').d / NM;
  near(toc(a), 8, 0.02, 'TOC con la indicata'); near(toc(b), 8.8, 0.02, 'TOC con la vera');
  near(profileTimes({ pts: b.pts, legStarts: [0, 40 * NM], gsKt: () => 120, climb: tas, descent }).climbMin[0], 8, 0.02, 'tempo di salita');
});

test('scali: la rotta si divide ai punti dove si atterra', () => {
  assert.deepEqual(splitFlights([{}, {}, {}]), [{ i0: 0, i1: 2 }]);
  assert.deepEqual(splitFlights([{}, { land: true }, {}, { land: true }, {}]), [{ i0: 0, i1: 1 }, { i0: 1, i1: 3 }, { i0: 3, i1: 4 }]);
  assert.deepEqual(splitFlights([{ land: true }, {}, { land: true }]), [{ i0: 0, i1: 2 }], 'partenza e arrivo non sono scali');
  // quota lungo una spezzata con uno scalo a 1000 m: prima del punto si è in discesa, dopo si riparte da terra
  const pts = [{ d: 0, alt: 0 }, { d: 500, alt: 1500 }, { d: 1000, alt: 1000 }, { d: 1000, alt: 0, gnd: true }, { d: 1000, alt: 0, gnd: true }, { d: 2000, alt: 2000 }];
  assert.equal(altAtPts(pts, 250), 750); assert.equal(altAtPts(pts, 750), 1250); assert.equal(altAtPts(pts, 1500), 1000); assert.equal(altAtPts(pts, 5000), 2000);
});

test('scali nel log: la sosta sposta gli orari, non il tempo di volo; ogni volo ha il suo decollo', () => {
  const route = [{ lon: 13, lat: 42, name: 'A' }, { lon: 13, lat: 42.5, name: 'B', land: true, stopMin: 25 }, { lon: 13, lat: 43, name: 'C', land: true }, { lon: 13, lat: 43.5, name: 'D' }];
  const ac = { ...GOLF_ACM, iasKt: 100, fuelFlowLh: 16 };
  // tre tratti di 0,5° di latitudine (30 NM circa): a 100 kt di velocità vera al livello del mare, senza vento, 18 minuti l'uno
  const nav = computeNavlog({ route, aircraft: ac, cruiseFt: 0, qnh: 1013.25, toTime: '10:00', legs: [{}, {}, {}] }, {});
  const [l1, l2, l3] = nav.legs;
  near(l1.timeMin, 18, 0.1, 'primo tratto');
  assert.equal(l1.dep, '10:00'); assert.equal(l1.eto, '10:18'); assert.equal(l1.landing, true); assert.equal(l1.stopMin, 25);
  assert.equal(l2.dep, '10:43', 'decollo dopo 25 minuti di sosta'); assert.equal(l2.eto, '11:01'); assert.equal(l2.stopMin, STOP_MIN, 'sosta non scritta: valore predefinito');
  assert.equal(l3.dep, '11:21'); assert.equal(l3.eto, '11:39'); assert.equal(l3.stopMin, undefined, 'l’arrivo non è uno scalo');
  near(nav.totalMin, 54, 0.3, 'tempo di volo'); near(nav.elapsedMin, 54 + 25 + STOP_MIN, 0.3, 'tempo dal primo decollo all’ultimo atterraggio');
  assert.equal(nav.flights, 3); assert.deepEqual(nav.legs.map(l => l.flight), [1, 2, 3]);
  near(nav.tripFuelL, 54 / 60 * 16, 0.1, 'il carburante segue il tempo di volo, non la sosta');
});

test('log con i tempi del profilo: il tratto con la salita dura di più e consuma di più', () => {
  const route = [{ lon: 13, lat: 42, name: 'A' }, { lon: 13, lat: 42.5, name: 'B' }];
  const ac = { ...GOLF_ACM, iasKt: 100, fuelFlowLh: 16 };
  const base = computeNavlog({ route, aircraft: ac, cruiseFt: 0, qnh: 1013.25, toTime: '10:00', legs: [{}] }, {});
  const withP = computeNavlog({ route, aircraft: ac, cruiseFt: 0, qnh: 1013.25, toTime: '10:00', legs: [{}] }, { profileTimes: gs => { assert.equal(gs.length, 1); return { legMin: [24], climbMin: [8], overMin: [0], descOverMin: [0] }; } });
  assert.equal(base.withProfile, false); assert.equal(withP.withProfile, true);
  near(withP.legs[0].cruiseMin, base.legs[0].timeMin, 1e-9, 'il tempo alla sola crociera resta disponibile');
  assert.equal(withP.legs[0].timeMin, 24); assert.equal(withP.legs[0].climbMin, 8); assert.equal(withP.legs[0].eto, '10:24');
  near(withP.tripFuelL, 24 / 60 * 16, 1e-9, 'carburante');
  // un profilo di un'altra rotta (numero di tratti diverso) non si usa
  assert.equal(computeNavlog({ route, aircraft: ac, cruiseFt: 0, qnh: 1013.25, toTime: '', legs: [{}] }, { profileTimes: () => ({ legMin: [1, 2], climbMin: [0, 0], overMin: [0, 0] }) }).withProfile, false);
});

test('scali nei controlli: la discesa verso uno scalo e la salita che riparte sono fasi di campo, non crociera', () => {
  const flights = [{ d0: 0, d1: 10000, depGround: true, arrGround: true, depEnd: 3000, arrStart: 7000 }, { d0: 10000, d1: 30000, depGround: true, arrGround: true, depEnd: 14000, arrStart: 25000 }];
  const pr = { flights };
  assert.deepEqual([1000, 5000, 8000, 12000, 20000, 27000].map(d => phaseAt(pr, d)), ['dep', 'cruise', 'arr', 'dep', 'cruise', 'arr']);
  assert.equal(phaseAt(null, 100), 'cruise');
  assert.equal(phaseAt({ depGround: true, arrGround: true, depEnd: 3000, arrStart: 7000 }, 8000), 'arr', 'profilo senza scali: come prima');
  // terreno piatto a 1000 ft, scalo a metà: scendere al circuito lì non è «rotta dentro il terreno»
  const route = [{ lon: 13, lat: 42 }, { lon: 13.1, lat: 42, land: true }, { lon: 13.2, lat: 42 }];
  const terrain = { elevFt: () => 1000, maxNearFt: () => 1000, maxWithinFt: () => 1000 };
  const L = distM(route[0], route[1]);
  const altAt = d => (d < L ? 1000 + 2500 * Math.min(1, d / 3000, (L - d) / 3000) : 1000 + 2500 * Math.min(1, (d - L) / 3000, (2 * L - d) / 3000));
  const profile = { altAt, flights: [{ d0: 0, d1: L, depGround: true, arrGround: true, depField: {}, arrField: {}, depEnd: 3000, arrStart: L - 3000 }, { d0: L, d1: 2 * L, depGround: true, arrGround: true, depField: {}, arrField: {}, depEnd: L + 3000, arrStart: 2 * L - 3000 }] };
  const an = analyseRoute({ route, cruiseFt: 3500, pilot: 'avanzato', qnh: 1013, airspaces: [], terrain, day: { vdsAgl: 1000 }, profile });
  assert.ok(!an.warnings.some(w => w.kind === 'terrain' && w.lvl === 'crit'), 'nessun allarme di terreno per lo scalo: ' + an.warnings.map(w => w.title).join('; '));
  assert.ok(an.samples.some(s => s.phase === 'arr' && s.dist < L) && an.samples.some(s => s.phase === 'dep' && s.dist > L), 'fasi di arrivo e di partenza attorno allo scalo');
});

test('scali e quota minima: sul punto dove si atterra conta solo il tratto che riparte', () => {
  const legMins = [{ minFt: 6000, terrFt: 5500 }, { minFt: 2000, terrFt: 1500 }];
  const mk = land => [{ altFt: 6500 }, { altFt: 2500, ...(land ? { land: true } : {}) }, {}];
  const a = mk(false); assert.equal(enforceLegClearance({ route: a, cruiseFt: 3000, legMins }).length, 1); assert.equal(a[1].altFt, 6000, 'punto sorvolato: alzato al minimo del tratto che arriva');
  const b = mk(true); assert.equal(enforceLegClearance({ route: b, cruiseFt: 3000, legMins }).length, 0); assert.equal(b[1].altFt, 2500, 'scalo: la quota dopo il decollo resta quella scelta');
});

test('ore degli eventi: la salita sul campo quando finisce, la discesa sul campo quando comincia, il circuito alla fine', () => {
  // stesso volo di sopra: 2 min di salita sul campo, 4 min fino a 4000 ft, 15,6 min fino sopra il campo, 2 min di discesa lì
  const p = verticalProfile({ legs: [{ distM: 30 * NM, altFt: 4000 }], depElevFt: 1000, arrElevFt: 1000, climb, descent, circuitFt: 1000, depOverheadFt: 2000, arrOverheadFt: 3000, land: true });
  const t = profileTimes({ pts: p.pts, legStarts: [0, 30 * NM], gsKt: () => 100, climb, descent });
  const f = { i0: 0, i1: 1, d0: 0, d1: 30 * NM }, at = k => eventMin(t, f, p.events.find(e => e.kind === k));
  near(at('SALITA SUL CAMPO'), 2, 0.02, 'fine della salita sul campo');
  near(at('TOC'), 6, 0.05, 'fine salita');
  near(at('DISCESA SUL CAMPO'), 21.6, 0.05, 'arrivo sopra il campo');
  near(at('ATTERRAGGIO'), 23.6, 0.05, 'circuito');
  near(t.minAt(30 * NM, true), 21.6, 0.05, 'minAt all’arrivo');
  near(t.minAt(30 * NM), 23.6, 0.05, 'minAt dopo la discesa sul campo');
});
