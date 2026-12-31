// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gpsDiagnosis, quotaAncoraBuona, soloRete, dispositivo } from '../web-prototype/src/gpsdiag.js';

const ok = { gpsPresente: true, gpsAcceso: true, reteAccesa: true, precisa: true, approssimativa: true, attivo: true, visti: 18, usati: 9, fixGps: 120, fixRete: 3, etaGpsS: 0.4, attesaS: 300, errore: '' };

test('diagnosi del GPS: permessi', () => {
  assert.equal(gpsDiagnosis(null), null);
  let d = gpsDiagnosis({ ...ok, precisa: false, approssimativa: false });
  assert.equal(d.short, 'permesso negato'); assert.equal(d.action, 'app');
  d = gpsDiagnosis({ ...ok, precisa: false });
  assert.equal(d.short, 'solo approssimativa'); assert.equal(d.lvl, 'crit'); assert.equal(d.action, 'app');
});

test('diagnosi del GPS: tablet senza GPS, GPS spento, errore', () => {
  assert.equal(gpsDiagnosis({ ...ok, gpsPresente: false, fixGps: 0 }).short, 'tablet senza GPS');
  assert.equal(gpsDiagnosis({ ...ok, gpsAcceso: false }).action, 'posizione');
  assert.equal(gpsDiagnosis({ ...ok, errore: 'SecurityException: x' }).short, 'errore');
});

test('diagnosi del GPS: in attesa della prima posizione', () => {
  let d = gpsDiagnosis({ ...ok, fixGps: 0, attesaS: 20, visti: 6, usati: 0 });
  assert.equal(d.lvl, 'warn'); assert.equal(d.short, 'attesa GPS 0/6 sat');
  assert.match(d.text, /meno di un minuto/);
  // app precedente (senza la forza del segnale): consiglio generico
  d = gpsDiagnosis({ ...ok, fixGps: 0, attesaS: 75, visti: 3, usati: 0 });
  assert.equal(d.lvl, 'crit'); assert.match(d.text, /cielo libero/);
  // caso del tablet di prova (22/11): 28 visti, nessuno usato, segnali deboli → al chiuso
  d = gpsDiagnosis({ ...ok, fixGps: 0, attesaS: 135, visti: 28, usati: 0, forti: 1 });
  assert.match(d.text, /Segnale troppo debole: 1 satelliti abbastanza forti su 28 visti/);
  // segnali forti ma ancora nessuna posizione: avvio a freddo, non si dà la colpa al cielo
  d = gpsDiagnosis({ ...ok, fixGps: 0, attesaS: 135, visti: 28, usati: 0, forti: 12 });
  assert.match(d.text, /orbite/); assert.doesNotMatch(d.text, /debole|cielo libero/);
});

test('diagnosi del GPS: rete, persa, buona', () => {
  assert.equal(gpsDiagnosis({ ...ok, etaGpsS: 12 }, 1, 'rete').short, 'dalla rete');
  assert.equal(gpsDiagnosis(ok, 14, 'gps').short, 'persa 14 s');
  assert.deepEqual([gpsDiagnosis(ok, 0.5, 'gps').lvl, gpsDiagnosis(ok, 0.5, 'gps').short], ['ok', 'GPS 9 sat']);
  assert.equal(gpsDiagnosis({ ...ok, usati: 3 }, 0.5, 'gps').lvl, 'warn');
});

// Dispositivi senza ricevitore GPS (0.29.0)
import { velocitaDaPunti } from '../web-prototype/src/gpsdiag.js';
test('senza ricevitore: rete o posizione unita solo a terra; GPS esterno passato ad Android valido', () => {
  const no = { ...ok, gpsPresente: false, gpsAcceso: false, fixGps: 0, fixRete: 5 };
  assert.match(gpsDiagnosis(no, 1, 'fusa').text, /unita di Android: serve a orientarsi a terra, non per volare/);
  assert.equal(gpsDiagnosis(no, 1, 'rete').lvl, 'crit');
  assert.equal(gpsDiagnosis({ ...no, gpsAcceso: true, fixGps: 9 }, 1, 'gps').short, 'GPS da altra app');
  assert.equal(gpsDiagnosis({ ...ok, gpsSimulato: true, visti: 0, usati: 0 }, 1, 'gps').lvl, 'ok');
  assert.equal(gpsDiagnosis({ ...ok, gpsSimulato: true, usati: 0 }, 20, 'gps').lvl, 'crit');   // muto da 20 s: persa
});
test('velocità da due punti: un salto entro la precisione della rete non è movimento', () => {
  assert.equal(velocitaDaPunti({ distM: 100, dtS: 1, fonte: 'rete', precM: 120 }), 0);
  assert.equal(velocitaDaPunti({ distM: 500, dtS: 10, fonte: 'rete', precM: 120, precPrimaM: 80 }), 50);
  assert.equal(velocitaDaPunti({ distM: 50, dtS: 1, fonte: 'gps', precM: 120 }), 50);
  assert.equal(velocitaDaPunti({ distM: 2, dtS: 1 }), null); assert.equal(velocitaDaPunti({ distM: 50, dtS: 0 }), null);
});

test('quota senza aggiornamento: buona per 5 s, poi tolta; fonti della rete riconosciute', () => {
  assert.equal(quotaAncoraBuona(1000, 6000), true);
  assert.equal(quotaAncoraBuona(1000, 6001), false);
  assert.equal(quotaAncoraBuona(undefined, 6000), false);
  assert.equal(quotaAncoraBuona(7000, 6000), false);
  assert.deepEqual(['gps', 'rete', 'fusa', ''].map(soloRete), [false, true, true, false]);
});

test('rapporto di diagnosi: il dispositivo si chiama col suo nome, non «tablet» o «Android»', () => {
  const iphone = dispositivo('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1');
  assert.equal(iphone, 'iPhone · versione nel browser (Safari 27.2)');
  assert.match(dispositivo('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'), /^computer Windows · versione nel browser \(Chrome 140/);
  assert.match(dispositivo('Mozilla/5.0 (Linux; Android 13; Tablet) AppleWebKit/537.36 Chrome/140.0 Safari/537.36'), /^Android · /);
  assert.doesNotMatch(iphone, /tablet|Android/i);
  assert.equal(dispositivo(undefined), 'non riconosciuto · versione nel browser');
});
