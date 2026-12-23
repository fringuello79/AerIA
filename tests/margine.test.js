// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Margine verticale (web-prototype/src/margine.js). Quote e zone INVENTATE per la prova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verticalPicture, tapeScale, marginTexts } from '../web-prototype/src/margine.js';

test('sotto il terreno, sopra il limite VDS: margini e livello', () => {
  const p = verticalPicture({ altFt: 4500, terrFt: 2250, vdsLimFt: 4830, marginFt: 150 });
  assert.equal(p.below.what, 'terreno'); assert.equal(p.below.clear, 2250);
  assert.equal(p.above.what, 'limite VDS'); assert.equal(p.above.clear, 330);
  assert.equal(p.lvl, 'ok');
  assert.deepEqual(marginTexts(p), { below: '2250 ft sopra il terreno', above: '330 ft sotto il limite VDS' });
});

test('ostacolo più alto del terreno; sotto il margine → grave, poco sopra → attenzione', () => {
  assert.equal(verticalPicture({ altFt: 3000, terrFt: 2000, obstFt: 2700, marginFt: 300 }).below.what, 'ostacolo');
  assert.equal(verticalPicture({ altFt: 3000, terrFt: 2000, obstFt: 2750, marginFt: 300 }).lvl, 'crit');   // 250 < 300
  assert.equal(verticalPicture({ altFt: 3000, terrFt: 2000, obstFt: 2600, marginFt: 300 }).lvl, 'warn');   // 400 < 500
  assert.equal(verticalPicture({ altFt: 3000, terrFt: 2950, marginFt: 300, airborne: false }).lvl, 'ok');  // a terra
});

test('zone: base sopra, tetto di un parco sotto, dentro una vietata', () => {
  const spaces = [
    { name: 'CTR PROVA', cat: 'CTRL', need: 'autorizzazione', lo: 5500, hi: 9500 },
    { name: 'PARCO PROVA', cat: 'PARK', need: 'evitare', lo: 1000, hi: 3300 },
    { name: 'SETTORE INFO', cat: 'OTHER', need: 'nessuno', lo: 0, hi: 20000 },
  ];
  const p = verticalPicture({ altFt: 4000, terrFt: 1200, spaces, marginFt: 300 });
  assert.equal(p.below.what, 'PARCO PROVA'); assert.equal(p.below.clear, 700);
  assert.equal(p.above.what, 'CTR PROVA'); assert.equal(p.above.clear, 1500);
  assert.equal(p.inside.length, 0);
  assert.equal(p.lvl, 'ok');
  // dentro il parco, sotto il suo tetto: attenzione (come la regola d'ingresso dell'area protetta)
  const parco = verticalPicture({ altFt: 3200, terrFt: 1200, spaces, marginFt: 300 });
  assert.equal(parco.inside[0].name, 'PARCO PROVA'); assert.equal(parco.lvl, 'warn');
  // dentro una zona vietata
  const v = verticalPicture({ altFt: 1000, terrFt: 300, spaces: [{ name: 'LI-P PROVA', cat: 'P', need: 'vietato', lo: 300, hi: 1800 }] });
  assert.equal(v.inside.length, 1); assert.equal(v.lvl, 'crit');
  // dentro il CTR (sopra la sua base): niente sopra, attenzione per lo spazio in cui si è
  const ctr = verticalPicture({ altFt: 6000, terrFt: 1200, spaces });
  assert.equal(marginTexts(ctr).above, 'niente sopra'); assert.equal(ctr.inside[0].name, 'CTR PROVA'); assert.equal(ctr.lvl, 'warn');
});

test('limite VDS superato: grave, testo «oltre»', () => {
  const p = verticalPicture({ altFt: 4900, terrFt: 2000, vdsLimFt: 4830 });
  assert.equal(p.lvl, 'crit'); assert.equal(marginTexts(p).above, '70 ft oltre il limite VDS');
});

test('scala: l’aereo e il pavimento dentro, almeno 1500 ft, al massimo 8000', () => {
  const s = tapeScale(4500, 2250, 4830);
  assert.ok(s.lo <= 2250 - 300 && s.hi >= 4830 && s.hi - s.lo >= 1500);
  const g = tapeScale(12000, 500);
  assert.equal(g.hi - g.lo, 8000); assert.ok(g.hi >= 12000);
  const t = tapeScale(3000, 2900);
  assert.ok(t.hi - t.lo >= 1500 && t.lo <= 2600);
  assert.equal(verticalPicture({ altFt: NaN, terrFt: 100 }), null);
});

// Casi del controllo generale 0.28.0 (19/12): una zona sotto l'aereo non deve nascondere terreno o ostacolo vicini
test('tetto di una zona sotto l’aereo: terreno e ostacolo contano lo stesso', () => {
  // ostacolo a 1400 ft, tetto di una vietata a 1500, aereo a 1550, margine 300: 150 ft dall'ostacolo → grave
  const o = verticalPicture({ altFt: 1550, terrFt: 900, obstFt: 1400, marginFt: 300,
    spaces: [{ name: 'LI-P PROVA', cat: 'P', need: 'vietato', lo: 900, hi: 1500 }] });
  assert.equal(o.lvl, 'crit'); assert.equal(o.below.what, 'ostacolo'); assert.equal(o.below.lvl, 'crit');
  // parco con tetto a 100 ft dal suolo, aereo a 150 ft dal suolo → grave per il terreno
  const t = verticalPicture({ altFt: 1150, terrFt: 1000, marginFt: 300,
    spaces: [{ name: 'PARCO PROVA', cat: 'PARK', need: 'evitare', lo: 1000, hi: 1100 }] });
  assert.equal(t.lvl, 'crit'); assert.equal(t.below.what, 'terreno');
  // 10 ft sopra il tetto di una vietata, terreno lontano: attenzione, come 10 ft sotto una base
  const v = verticalPicture({ altFt: 5010, terrFt: 1000, marginFt: 300,
    spaces: [{ name: 'LI-P PROVA', cat: 'P', need: 'vietato', lo: 1000, hi: 5000 }] });
  assert.equal(v.lvl, 'warn'); assert.equal(v.below.what, 'LI-P PROVA'); assert.equal(v.below.clear, 10);
});

test('ostacolo: attenzione sotto 500 ft come l’avviso in rotta, anche col margine basso del VDS basico', () => {
  assert.equal(verticalPicture({ altFt: 2360, terrFt: 1000, obstFt: 2000, marginFt: 150 }).lvl, 'warn');  // 360 < 500
  assert.equal(verticalPicture({ altFt: 2520, terrFt: 1000, obstFt: 2000, marginFt: 150 }).lvl, 'ok');    // 520
  assert.equal(verticalPicture({ altFt: 2100, terrFt: 1000, obstFt: 2000, marginFt: 150 }).lvl, 'crit');  // 100 < 150
});

test('ogni lato ha il suo livello: limite VDS superato e terreno basso insieme', () => {
  const p = verticalPicture({ altFt: 2200, terrFt: 2000, vdsLimFt: 2150, marginFt: 300 });
  assert.equal(p.above.lvl, 'crit'); assert.equal(p.below.lvl, 'crit'); assert.equal(p.lvl, 'crit');
  const q = verticalPicture({ altFt: 4000, terrFt: 1000, vdsLimFt: 3900, marginFt: 300 });
  assert.equal(q.above.lvl, 'crit'); assert.equal(q.below.lvl, 'ok');
});

test('zona dal suolo con la quota poco sotto il terreno del modello: si è dentro, non «sotto» (23/12/2026)', () => {
  const p = verticalPicture({ altFt: 2950, terrFt: 3000, marginFt: 300, spaces: [{ name: 'LI-P PROVA', cat: 'P', need: 'vietato', lo: 3000, hi: 6000, sfc: true }] });
  assert.equal(p.above, null); assert.equal(p.inside.length, 1); assert.equal(p.lvl, 'crit');
});
