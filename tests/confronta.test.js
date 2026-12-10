// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Confronto dei dati aeronautici (tools/confronta_dati.py) e categorie tenute come prima (tools/accetta_dati.py):
// un calo anomalo non si propone, ma non blocca le altre categorie (0.27.0). Dati di prova INVENTATI.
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
  const r = spawnSync('python3', ['tools/confronta_dati.py', o, n, '--esito', esito, '--esito-json', esito + '.json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { out: r.stdout, esito: readFileSync(esito, 'utf8'), per: JSON.parse(readFileSync(esito + '.json', 'utf8')), o, n };
}

test('caso del 4/12/2026: ostacoli da 3885 a 800 → «anomalo», con l’ordine di non accettare in testa', { skip: !PY }, () => {
  const r = run(feats(3885), feats(800));
  assert.equal(r.esito, 'anomalo');
  assert.ok(r.out.startsWith('## ⛔ Scartati: calo anomalo'));
  assert.match(r.out, /\*\*ostacoli\*\*: da 3885 a 800 \(−79 %\)/);
});

test('aggiornamento normale: pochi tolti e qualche nuovo → «cambiati», nessun blocco', { skip: !PY }, () => {
  const r = run(feats(3885), feats(3880));          // −0,13 %
  assert.equal(r.esito, 'cambiati'); assert.ok(!r.out.includes('Scartati'));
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

test('esito per categoria: gli ostacoli troncati non bloccano spazi aerei e campi (caso del 4/12/2026)', { skip: !PY }, () => {
  const r = run(feats(3885, 20), feats(800, 21), 30, 31);
  assert.deepEqual(r.per, { airspaces: 'cambiati', airports: 'cambiati', navaids: 'uguali', reportingPoints: 'uguali', obstacles: 'anomalo' });
  // pack.json minimi (INVENTATI) per lo strumento che riprende le categorie
  writeFileSync(join(r.o, 'pack.json'), JSON.stringify({ airspaces: { downloaded: '2026-11-06' }, features: { downloaded: '2026-11-06', counts: {} } }));
  writeFileSync(join(r.n, 'pack.json'), JSON.stringify({ airspaces: { downloaded: '2026-12-04' }, features: { downloaded: '2026-12-04', counts: {} } }));
  const k = spawnSync('python3', ['tools/accetta_dati.py', r.o, r.n, '--tieni', 'obstacles'], { encoding: 'utf8' });
  assert.equal(k.status, 0, k.stderr);
  const f = JSON.parse(readFileSync(join(r.n, 'features.json'), 'utf8')), p = JSON.parse(readFileSync(join(r.n, 'pack.json'), 'utf8'));
  assert.equal(f.obstacles.length, 3885);      // ostacoli di prima
  assert.equal(f.airports.length, 21);         // campi nuovi
  assert.equal(p.airspaces.downloaded, '2026-12-04');
  assert.equal(p.features.downloadedBy.obstacles, '2026-11-06');
  assert.equal(p.features.downloadedBy.airports, '2026-12-04');
  assert.equal(p.features.counts.obstacles, 3885);
  const again = spawnSync('python3', ['tools/confronta_dati.py', r.o, r.n, '--esito-json', join(r.n, 'e.json')], { encoding: 'utf8' });
  assert.equal(again.status, 0);
  assert.equal(JSON.parse(readFileSync(join(r.n, 'e.json'), 'utf8')).obstacles, 'uguali');
  assert.equal(spawnSync('python3', ['tools/accetta_dati.py', r.o, r.n, '--tieni', 'pippo']).status, 1);
});

test('scheda di revisione: una casella per modifica e la sezione dell\'AIP per gli spazi aerei', { skip: !PY }, () => {
  const r = run(feats(10, 20), feats(10, 21), 30, 31);
  assert.match(r.out, /- \[ \] PROVA 30 \(R, classe -, 0 ft GND – 1000 ft GND\) — AIP ENR 5\.1/);
  assert.match(r.out, /- \[ \] nuovo: CAMPO 20/);
});
