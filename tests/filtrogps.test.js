// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Controllo delle posizioni (filtrogps.js) su una traccia vera e su casi costruiti, dichiarati come tali.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nuovoFiltro, valuta, quotaGiaSulMare, quotaMareM, F } from '../web-prototype/src/filtrogps.js';
import { distM } from '../web-prototype/src/geo.js';

const V = JSON.parse(readFileSync(new URL('./fixtures/traccia-iphone.json', import.meta.url)));
const T0 = Date.UTC(2026, 0, 1, 12);
const UA = { iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 13; Tablet) AppleWebKit/537.36 Chrome/140.0 Safari/537.36' };
// come app.js: in attesa → si tiene, confermata → si scrivono tutte e due
function filtra(P, ritardo = () => 0) {
  const S = nuovoFiltro(), T = [], scarti = []; let att = null;
  for (const p of P) {
    const g = valuta(S, p, p.t + ritardo(p));
    if (!g.usa) { scarti.push([p, g.motivo]); continue; }
    if (g.superata) scarti.push([g.superata, 'non-confermata']);
    if (g.stato === 'attesa') { att = p; continue; }
    if (g.stato === 'rete') continue;
    if (g.stato === 'confermata') T.push(att);
    T.push({ ...p, nuovo: g.stato === 'spostata', altM: g.quota ? p.altM : NaN }); att = null;
  }
  return { T, scarti };
}
const vera = V.punti.map(([ms, lat, lon, q]) => ({ t: T0 + ms, lat, lon, altM: q + V.geoideM }));

test('quota: su iPhone e iPad è già sul mare, su Android si toglie il geoide', () => {
  assert.ok(quotaGiaSulMare(UA.iphone) && quotaGiaSulMare(UA.ipad) && !quotaGiaSulMare(UA.android) && !quotaGiaSulMare(undefined));
  const fermo = V.punti.slice(-6).reduce((s, p) => s + p[3], 0) / 6;
  assert.ok(V.campoElevM - fermo > 45, 'la traccia vera a terra è circa 47 m sotto il campo');
  const apple = fermo + V.geoideM;   // quella data dal telefono
  assert.ok(Math.abs(quotaMareM(apple, V.geoideM, true) - V.campoElevM) < 5);
  assert.ok(Math.abs(quotaMareM(apple + V.geoideM, V.geoideM, false) - apple) < 1e-9);
  assert.ok(Number.isNaN(quotaMareM(null, 49, true)));
});

test('traccia vera: i due punti sbagliati spariscono, il resto rimane e non è spostato', () => {
  const { T, scarti } = filtra(vera), ms = p => p.t - T0;
  const tolti = scarti.map(([p]) => ms(p));
  for (const k of [9640, 735873]) assert.ok(tolti.includes(k), `non tolto ${k}: ${tolti}`);   // 09:59:01 e 10:11:07
  assert.ok(scarti.length <= 5, JSON.stringify(scarti.map(([p, m]) => [ms(p), m])));
  assert.equal(T.length + scarti.length, vera.length);
  for (const p of T) { const o = vera.find(q => q.t === p.t); assert.ok(o.lat === p.lat && o.lon === p.lon); }
  for (let i = 1; i < T.length; i++) {
    const dt = (T[i].t - T[i - 1].t) / 1000;
    assert.ok(distM(T[i - 1], T[i]) / dt * 3.6 <= 300, `velocità impossibile a ${ms(T[i])}`);
    if (dt < 10) assert.ok(Math.abs(T[i].altM - T[i - 1].altM) / dt < 20, `salita impossibile a ${ms(T[i])}`);
  }
});

// volo costruito: una posizione al secondo, 31 m/s verso est, precisione 5 m
const volo = (n, k = 0) => Array.from({ length: n }, (_, i) => ({ t: T0 + (k + i) * 1000, lat: 42, lon: 13 + (k + i) * 31 / 82800, altM: 1000, prec: 5, precAlt: 6, v: 31, rot: 90 }));

test('punto spostato di 45 m di lato (come nei due passaggi della traccia vera): scartato', () => {
  const P = volo(20); P[10] = { ...P[10], lat: 42 - 45 / 111195 };
  const { T, scarti } = filtra(P);
  assert.deepEqual(scarti.map(([p, m]) => [p.t, m]), [[P[10].t, 'salto']]);
  assert.equal(T.length, 19);
});

test('virata stretta, frenata e sosta non sono salti', () => {
  let lat = 42, lon = 13, rot = 0; const P = [];
  for (let i = 0; i < 60; i++) { rot = (i * 9) % 360; P.push({ t: T0 + i * 1000, lat, lon, altM: 900, prec: 5, precAlt: 6, v: 31, rot }); const r = (rot + 4.5) * Math.PI / 180; lat += 31 * Math.cos(r) / 111195; lon += 31 * Math.sin(r) / 82800; }
  assert.equal(filtra(P).scarti.length, 0);
  let x = 13, v = 30; const A = [];
  for (let i = 0; i < 40; i++) { A.push({ t: T0 + i * 1000, lat: 42, lon: x, altM: 700, prec: 6, precAlt: 8, v, rot: v > 1 ? 90 : NaN }); const w = Math.max(0, v - 6); x += (v + w) / 2 / 82800; v = w; }
  assert.equal(filtra(A).scarti.length, 0);
});

test('salto confermato: la traccia non resta bloccata e apre un nuovo tratto', () => {
  const P = [...volo(10), ...volo(10, 10).map(p => ({ ...p, lat: 42.02 }))];
  const { T, scarti } = filtra(P);
  assert.equal(scarti.length, F.conferme - 1);
  assert.equal(T.filter(p => p.nuovo).length, 1);
  assert.equal(T.at(-1).lat, 42.02);
});

test('posizioni vecchie e imprecise scartate; orologio del dispositivo sbagliato tollerato', () => {
  const P = volo(12); P[5] = { ...P[5], prec: 1500 };
  assert.deepEqual(filtra(P).scarti.map(s => s[1]), ['imprecisa']);
  assert.deepEqual(filtra(volo(12), p => (p.t === T0 + 6000 ? 40000 : 200)).scarti.map(s => s[1]), ['vecchia']);
  const S = nuovoFiltro(), v = volo(1)[0];
  assert.equal(valuta(S, v, v.t + 60000).motivo, 'vecchia', 'posizione in memoria al riavvio');
  for (const scarto of [90000, -90000]) assert.ok(filtra(volo(20), () => scarto).T.length >= 17, `orologio ${scarto}`);
  const Q = volo(3); assert.equal(valuta(Object.assign(nuovoFiltro(), {}), { ...Q[0], lat: NaN }, T0).motivo, 'non-valida');
});

test('la stessa posizione consegnata due volte non è «vecchia»: è una copia, e non tocca il controllo', () => {
  const S = nuovoFiltro(), P = volo(6);
  for (const p of P) valuta(S, p, p.t + 20);
  const prima = JSON.stringify(S);
  assert.equal(valuta(S, P[5], P[5].t + 43).motivo, 'doppia');
  assert.equal(JSON.stringify(S), prima);
  assert.equal(valuta(S, { ...P[3] }, P[5].t + 60).motivo, 'vecchia', 'una posizione più indietro resta vecchia');
  assert.equal(valuta(S, volo(1, 6)[0], P[5].t + 1020).stato, 'normale');
});

test('quota impossibile: resta la posizione, senza quella quota', () => {
  const P = volo(12); P[6] = { ...P[6], altM: 1078 };
  const { T, scarti } = filtra(P);
  assert.equal(scarti.length, 0); assert.equal(T.length, 12);
  assert.ok(Number.isNaN(T[6].altM) && T[7].altM === 1000);
  const S = [...volo(6), ...volo(6, 6).map(p => ({ ...p, altM: 1200 }))];
  assert.equal(filtra(S).T.at(-1).altM, 1200, 'quota nuova confermata');
});

test('dopo una pausa si ricomincia dalla conferma; ricevitore lento accettato; posizione di rete mai nella traccia', () => {
  const P = [...volo(5), ...volo(5, 60)]; P[5] = { ...P[5], lat: 42.004, altM: 1070 };
  assert.deepEqual(filtra(P).scarti.map(([p, m]) => [p.t, m]), [[P[5].t, 'non-confermata']]);
  const L = Array.from({ length: 6 }, (_, i) => ({ t: T0 + i * 9000, lat: 42, lon: 13, prec: 10, v: 0 }));
  assert.ok(filtra(L).T.length >= 3);
  assert.equal(filtra(volo(5).map(p => ({ ...p, rete: true }))).T.length, 0);
});

test('velocità del GPS sbagliata: il programma non resta fermo, e lo annota una volta', () => {
  const P = volo(30).map(p => ({ ...p, v: 0, rot: NaN }));   // il ricevitore dice «fermo» ma l'aereo avanza
  const S = nuovoFiltro(), note = []; let usate = 0, ultima = null;
  for (const p of P) { const g = valuta(S, p, p.t); if (g.usa) { usate++; ultima = p; } if (g.nota) note.push(g.nota); }
  assert.deepEqual(note, ['velocita']);
  assert.ok(usate >= 26, String(usate));
  assert.equal(ultima, P.at(-1));
  // da lì in poi vale ancora la velocità massima: un salto di 2 km resta fuori
  assert.equal(valuta(S, { ...P.at(-1), t: P.at(-1).t + 1000, lat: 42.02 }, P.at(-1).t + 1000).motivo, 'salto');
  // un solo punto fuori posto non fa perdere la fiducia nella velocità
  const Q = volo(20); Q[10] = { ...Q[10], lat: 42 - 45 / 111195 };
  const R = nuovoFiltro(); for (const p of Q) valuta(R, p, p.t);
  assert.equal(R.senzaVel, false);
});

test('posizioni vecchie consegnate tutte insieme restano fuori, anche se sono tante', () => {
  const S = nuovoFiltro(), P = volo(40);
  for (const p of P.slice(0, 10)) valuta(S, p, p.t + 200);
  const adesso = P[39].t + 200;   // il programma è rimasto fermo 30 s: arrivano insieme le posizioni da 10 a 39
  const esiti = P.slice(10).map(p => valuta(S, p, adesso));
  assert.ok(esiti.slice(0, 20).every(g => g.motivo === 'vecchia'), JSON.stringify(esiti.slice(0, 20).map(g => g.motivo || g.stato)));
  assert.ok(esiti.at(-1).usa);
});
