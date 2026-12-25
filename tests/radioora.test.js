import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { pesoFreq, freqCampo, freqRegione, chiChiamare, propostaQnh } from '../web-prototype/src/radioora.js';

const F = (...x) => x.map(([name, mhz]) => ({ name, mhz }));
// campi e frequenze INVENTATI, nello stesso formato dei dati
const PROVA = { id: 1, icao: 'XXPR', name: 'PROVALTA', freqs: F(['ALTROVE ACC', '130.100'], ['PROVALTA APP', '130.200'], ['ALTROVE INFO', '130.300'], ['PROVALTA TOWER', '130.400']) };

test('frequenza del campo: la torre, non la prima della lista', () => {
  assert.equal(freqCampo(PROVA).mhz, '130.400');
  assert.equal(freqCampo({ name: 'X', freqs: F(['X GROUND', '1'], ['X TOWER', '2']) }).mhz, '2');
  assert.equal(freqCampo({ name: 'X', freqs: F(['LONTANO INFO', '1'], ['LONTANO ACC', '2'], ['ATIS', '3']) }), undefined, 'mai ATIS, ACC o ente regionale come frequenza del campo');
  assert.equal(freqCampo({ name: 'CAMPETTO', freqs: F(['INFO', '9']) }).mhz, '9');
  assert.equal(freqCampo({ name: 'CAMPETTO', freqs: F(['', '8']) }).mhz, '8');
  assert.equal(freqCampo({ name: 'X', freqs: [{ name: 'X TOWER', mhz: '' }] }), undefined);
  assert.equal(freqCampo(null), undefined);
});
test('«INFO»: del campo se porta il suo nome, altrimenti regionale', () => {
  assert.equal(pesoFreq('MARINA PROVA INFORMATION', 'MARINA PROVA'), 1);
  assert.equal(pesoFreq('ALTROVE INFO', 'MARINA PROVA'), 6);
});
test('regione: la frequenza col nome della regione', () => {
  const r = { id: 'f', name: 'FIR PROVALTA', freqs: [{ name: 'ALTROVE INFORMATION', value: '1' }, { name: 'PROVALTA INFORMATION', value: '2' }] };
  assert.equal(freqRegione(r).value, '2');
  assert.equal(freqRegione({ name: 'FIR ZETA', freqs: r.freqs }).value, '1');
  assert.equal(freqRegione({ name: 'FIR ZETA', freqs: [] }), undefined);
});
test('chi chiamare: spazio, campo vicino, arrivo, informazioni, soccorso sempre in fondo e senza doppioni', () => {
  const regioni = [{ id: 'f', name: 'FIR PROVALTA', freqs: [{ name: 'PROVALTA INFORMATION', value: '135.000' }] }];
  const arr = { id: 2, icao: '', name: 'ARRIVO', freqs: F(['ARRIVO RADIO', '131.000']) };
  let l = chiChiamare({ campi: [{ a: PROVA, dNm: 3, sopraFt: 1500 }], regioni, arrivo: { a: arr, dNm: 40 } });
  assert.deepEqual(l.map(x => x.mhz), ['130.400', '135.000', '131.000', '121.5']);
  l = chiChiamare({ campi: [{ a: PROVA, dNm: 3, sopraFt: 6000 }], regioni, arrivo: { a: arr, dNm: 12 } });
  assert.deepEqual(l.map(x => x.mhz), ['131.000', '135.000', '121.5'], 'alto sul campo: non è il campo da chiamare');
  l = chiChiamare({ campi: [{ a: arr, dNm: 5, sopraFt: 800 }], arrivo: { a: arr, dNm: 5 } });
  assert.deepEqual(l.map(x => x.mhz), ['131.000', '121.5']);
  l = chiChiamare({ dentro: [{ id: 's', name: 'CTR PROVA', freqs: [{ name: 'PROVA APP', value: '132.000', primary: true }] }], regioni });
  assert.equal(l[0].mhz, '132.000');
  assert.deepEqual(chiChiamare({}).map(x => x.mhz), ['121.5']);
});
test('QNH: si propone solo da 2 hPa, con lo scarto in piedi', () => {
  const q = { station: { id: 'XXPR', ageMin: 12 }, qnh: 1018, distKm: 40 };
  assert.deepEqual(propostaQnh(1013, q), { qnh: 1018, id: 'XXPR', km: 40, etaMin: 12, scartoFt: 140 });
  assert.equal(propostaQnh(1017, q), null);
  assert.equal(propostaQnh(1013, null), null);
});
test('dati veri, se presenti: nessun campo mostra ATIS o centro di controllo', { skip: !existsSync('web-prototype/data/centro/features.json') }, () => {
  const { airports } = JSON.parse(readFileSync('web-prototype/data/centro/features.json', 'utf8'));
  for (const a of airports) { const f = freqCampo(a); if (f) assert.ok(!/ATIS|\bACC\b/.test(f.name), `${a.name}: ${f.name}`); }
  for (const a of airports) if (a.freqs.some(f => /TOWER/.test(f.name))) assert.match(freqCampo(a).name, /TOWER/, a.name);
});
test('nome generico («INFO»): si legge anche il campo', () => {
  const a = { id: 3, icao: '', name: 'CAMPETTO', freqs: F(['INFO', '130.000']) };
  assert.equal(chiChiamare({ campi: [{ a, dNm: 1, sopraFt: 0 }] })[0].ente, 'CAMPETTO INFO');
});
