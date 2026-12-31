// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Pianificazione guidata: errori tipici di chi non ha mai usato il programma. Luoghi inventati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bozzaNuova, pulisciBozza, vuota, tappa, manca, nonAtterro, sposta, rottaDaBozza, PASSI, SOSTA } from '../web-prototype/src/guidata.js';
import { pulisciRotta, aggiungiRotta } from '../web-prototype/src/rotte.js';
import { encodeRoute, decodeRoute } from '../web-prototype/src/routeqr.js';

const P = (name, lon, lat, campo = true) => ({ name, lon, lat, campo, che: 'prova' });
const A = P('ALFA', 13.4, 42.0), B = P('BRAVO', 13.8, 42.1), C = P('CHARLIE', 13.6, 42.4), M = P('Monte', 13.5, 42.2, false);
const piena = (...tappe) => ({ ...bozzaNuova(), partenza: A, arrivo: B, tappe });

test('campi vuoti: ogni passo dice che cosa manca e non dà una rotta', () => {
  const b = bozzaNuova();
  assert.ok(vuota(b)); assert.match(manca(b, 'partenza'), /da dove parti/); assert.match(manca(b, 'arrivo'), /atterri/);
  assert.equal(rottaDaBozza(b), null); assert.equal(rottaDaBozza({ ...b, partenza: A }), null);
});
test('volo diretto, e partenza già in volo', () => {
  assert.deepEqual(rottaDaBozza(piena()), [{ lon: 13.4, lat: 42, name: 'ALFA' }, { lon: 13.8, lat: 42.1, name: 'BRAVO' }]);
  assert.equal(rottaDaBozza({ ...piena(), decollo: false })[0].airborne, true);
});
test('tappa su un campo: si deve dire che cosa si fa; altrove si passa sopra', () => {
  assert.equal(tappa(C).tipo, null); assert.equal(tappa(M).tipo, 'passo');
  assert.match(manca(piena(tappa(C)), 'tappe'), /CHARLIE.*tocchi e riparti/); assert.equal(rottaDaBozza(piena(tappa(C))), null);
});
test('passo sopra, sosta, tocca e riparti; la sosta zero resta salvando la rotta e passandola col codice', () => {
  const r = rottaDaBozza(piena(tappa(M), tappa(C, 'fermo', 45), tappa(M, 'tocco')));
  assert.deepEqual(r.map(p => [p.land, p.stopMin]), [[undefined, undefined], [undefined, undefined], [true, 45], [true, 0], [undefined, undefined]]);
  assert.deepEqual(pulisciRotta(r).map(p => p.stopMin), [undefined, undefined, 45, 0, undefined]);
  assert.equal(aggiungiRotta([], { route: r, cruiseFt: 3500, t: 1 })[0].route[3].stopMin, 0);
  assert.equal(decodeRoute(encodeRoute(r, 3500)).route[3].stopMin, 0);
});
test('stesso posto per partenza e arrivo: serve una tappa; con la tappa va bene', () => {
  assert.match(manca({ ...piena(), arrivo: A }, 'tappe'), /almeno una tappa/);
  assert.equal(manca({ ...piena(tappa(C, 'tocco')), arrivo: A }, 'tappe'), null);
});
test('stesso posto due volte di fila: si ferma e dice quale', () => {
  assert.match(manca(piena(tappa(A, 'tocco')), 'tappe'), /ALFA compare due volte/);
  assert.match(manca(piena(tappa(C, 'passo'), tappa(C, 'fermo')), 'tappe'), /CHARLIE compare due volte/);
});
test('«Atterro qui» tolto: il punto diventa una tappa e si chiede di nuovo l’arrivo', () => {
  const b = nonAtterro(piena());
  assert.equal(b.arrivo, null); assert.equal(b.passo, 'arrivo'); assert.deepEqual([b.tappe[0].name, b.tappe[0].tipo], ['BRAVO', 'passo']);
});
test('spostare una tappa', () => {
  const b = piena(tappa(M), tappa(C, 'fermo'));
  assert.equal(sposta(b, 1).tappe[0].name, 'CHARLIE'); assert.equal(sposta(b, 0).tappe[0].name, 'CHARLIE');
});
test('bozza riletta dopo la chiusura: rovinata si ripulisce, e non si riparte più avanti di quanto è compilato', () => {
  for (const v of [null, 'x', { partenza: { lon: 'a' }, tappe: 3, passo: 'riepilogo' }]) assert.equal(pulisciBozza(v).passo, 'partenza');
  assert.equal(pulisciBozza({ partenza: A, passo: 'riepilogo' }).passo, 'arrivo');
  assert.equal(pulisciBozza({ ...piena(tappa(C)), passo: 'riepilogo' }).passo, 'tappe');
  const b = { ...piena(tappa(C, 'tocco')), passo: PASSI[3], decollo: false };
  assert.deepEqual(pulisciBozza(JSON.parse(JSON.stringify(b))), b);
  assert.equal(pulisciBozza({ tappe: [{ ...C, tipo: 'boh', sosta: -5 }] }).tappe[0].sosta, SOSTA);
});
