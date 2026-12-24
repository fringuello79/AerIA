// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Scadenze: date INVENTATE. Codice di fringuello79 di Avezzano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statoScadenza, riepilogoScadenze, pulisciScadenze } from '../web-prototype/src/scadenze.js';
const s = (data, volo = '2026-12-24') => statoScadenza({ id: '1', nome: 'Visita', data }, volo);

test('il giorno scritto è ancora valido; il giorno dopo è scaduta; preavviso di 30 giorni', () => {
  assert.equal(s('2026-12-24').lvl, 'warn'); assert.equal(s('2026-12-24').testo, 'scade nel giorno del volo');
  assert.equal(s('2026-12-23').lvl, 'crit'); assert.equal(s('2026-12-23').testo, 'scaduta da 1 giorno');
  assert.equal(s('2027-01-23').lvl, 'warn'); assert.equal(s('2027-01-24').lvl, 'ok');   // 30 e 31 giorni
  assert.equal(s('').lvl, 'off'); assert.equal(s('domani').lvl, 'off');
});
test('conta il giorno del volo scelto, non oggi', () => {
  assert.equal(s('2027-02-01', '2027-02-02').lvl, 'crit');
});
test('riepilogo: niente senza date, il peggiore per primo', () => {
  assert.equal(riepilogoScadenze([{ nome: 'A', data: '' }], '2026-12-24'), null);
  const r = riepilogoScadenze([{ nome: 'A', data: '2027-01-01' }, { nome: 'B', data: '2026-12-01' }], '2026-12-24');
  assert.equal(r.lvl, 'crit'); assert.match(r.text, /^B: scaduta da 23 giorni · A: scade tra 8 giorni$/);
  assert.equal(riepilogoScadenze([{ nome: 'A', data: '2028-01-01' }], '2026-12-24').lvl, 'ok');
});
test('dati salvati guasti: solo voci ben fatte', () => {
  assert.deepEqual(pulisciScadenze('x'), []); assert.deepEqual(pulisciScadenze([null, 3, { nome: 5 }]), []);
  assert.equal(pulisciScadenze([{ nome: 'A', data: 'boh' }])[0].data, '');
});
