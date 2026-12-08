// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Confronto dei dati aeronautici (tools/confronta_dati.py): un calo anomalo non si propone. Dati di prova INVENTATI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PY = spawnSync('python3', ['--version']).status === 0;
const asp = n => ({ type: 'FeatureCollection', features: Array.from({ length: n }, (_, i) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[13, 42], [13.1, 42], [13.1, 42.1], [13, 42]]] },
  properties: { _id: `x${i}`, name: `PROVA ${i}`, type: 1, icaoClass: 8, lowerLimit: { value: 0, unit: 1, referenceDatum: 0 }, upperLimit: { value: 1000, unit: 1, referenceDatum: 0 } } })) });
const feats = (nObs, nApt = 20) => ({ airports: Array.from({ length: nApt }, (_, i) => ({ id: `a${i}`, name: `CAMPO ${i}`, icao: '' })), navaids: [], reportingPoints: [],
  obstacles: Array.from({ length: nObs }, (_, i) => ({ lon: 13 + i / 1000, lat: 42, elevM: 100, heightM: 50, kind: 'ostacolo', name: '' })) });
function run(oldF, newF, oldA = 30, newA = 30) {
  const d = mkdtempSync(join(tmpdir(), 'aeria-dati-')), o = join(d, 'vecchio'), n = join(d, 'nuovo'), esito = join(d, 'esito');
  for (const [dir, a, f] of [[o, oldA, oldF], [n, newA, newF]]) { mkdirSync(dir); writeFileSync(join(dir, 'airspaces.json'), JSON.stringify(asp(a))); writeFileSync(join(dir, 'features.json'), JSON.stringify(f)); }
  const r = spawnSync('python3', ['tools/confronta_dati.py', o, n, '--esito', esito], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { out: r.stdout, esito: readFileSync(esito, 'utf8') };
}

test('caso del 4/12/2026: ostacoli da 3885 a 800 → «anomalo», con l’ordine di non accettare in testa', { skip: !PY }, () => {
  const r = run(feats(3885), feats(800));
  assert.equal(r.esito, 'anomalo');
  assert.ok(r.out.startsWith('## ⛔ NON ACCETTARE'));
  assert.match(r.out, /\*\*ostacoli\*\*: da 3885 a 800 \(−79 %\)/);
});

test('aggiornamento normale: pochi tolti e qualche nuovo → «cambiati», nessun blocco', { skip: !PY }, () => {
  const r = run(feats(3885), feats(3880));          // −0,13 %
  assert.equal(r.esito, 'cambiati'); assert.ok(!r.out.includes('NON ACCETTARE'));
  assert.equal(run(feats(100), feats(100)).esito, 'uguali');
  assert.equal(run(feats(100), feats(120)).esito, 'cambiati');   // gli aumenti non sono mai anomali
});

test('soglie: oltre il 10 % e almeno 5 elementi; vale anche per spazi aerei e campi', { skip: !PY }, () => {
  assert.equal(run(feats(100), feats(90)).esito, 'cambiati');       // −10 % esatto: non oltre
  assert.equal(run(feats(100), feats(89)).esito, 'anomalo');        // −11 %
  assert.equal(run(feats(20), feats(16)).esito, 'cambiati');        // −20 % ma solo 4 elementi
  const a = run(feats(10), feats(10), 30, 20);                      // spazi aerei 30 → 20
  assert.equal(a.esito, 'anomalo'); assert.match(a.out, /\*\*spazi aerei\*\*: da 30 a 20/);
  assert.equal(run(feats(10, 40), feats(10, 30)).esito, 'anomalo'); // campi 40 → 30
});
