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
  const r = spawnSync('python3', ['tools/confronta_dati.py', o, n, '--esito', esito, '--esito-json', esito + '.json', '--automatica', esito + '.auto'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return { out: r.stdout, esito: readFileSync(esito, 'utf8'), auto: readFileSync(esito + '.auto', 'utf8'), per: JSON.parse(readFileSync(esito + '.json', 'utf8')), o, n };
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

// Zone mai più piccole senza l'AIP (0.27.3). Dati INVENTATI: un quadrato di 0,1° e varianti.
test('mai più piccole: confine ristretto, tetto più basso e zona tolta restano come prima; gli allargamenti passano', { skip: !PY }, () => {
  const sq = (x0, y0, d) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x0 + d, y0], [x0 + d, y0 + d], [x0, y0 + d], [x0, y0]]] });
  const z = (id, g, up = 1500, upD = 0, lo = 0, loD = 0) => ({ type: 'Feature', geometry: g, properties: { _id: id, name: `ZONA ${id}`, type: 3,
    lowerLimit: { value: lo, unit: 1, referenceDatum: loD }, upperLimit: { value: up, unit: 1, referenceDatum: upD } } });
  const vecchio = [z('ristretta', sq(13, 42, 0.1)), z('allargata', sq(13.2, 42, 0.1)), z('tetto', sq(13.4, 42, 0.1)), z('tolta', sq(13.6, 42, 0.1)),
    z('riferimento', sq(13.8, 42, 0.1), 500, 1), z('uguale', sq(14, 42, 0.1))];
  const nuovo = [z('ristretta', sq(13.02, 42.02, 0.06)), z('allargata', sq(13.19, 41.99, 0.12)), z('tetto', sq(13.4, 42, 0.1), 1000), z('riferimento', sq(13.8, 42, 0.1), 500, 0),
    z('uguale', sq(14, 42, 0.1)), z('nuova', sq(14.2, 42, 0.1))];
  const d = mkdtempSync(join(tmpdir(), 'aeria-nr-')), o = join(d, 'v'), n = join(d, 'n');
  for (const [dir, f] of [[o, vecchio], [n, nuovo]]) {
    mkdirSync(dir); writeFileSync(join(dir, 'airspaces.json'), JSON.stringify({ type: 'FeatureCollection', features: f }));
    writeFileSync(join(dir, 'pack.json'), JSON.stringify({ airspaces: { count: f.length } }));
  }
  const r = spawnSync('python3', ['tools/accetta_dati.py', o, n, '--non-restringere', '--rapporto', join(d, 't.md')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = Object.fromEntries(JSON.parse(readFileSync(join(n, 'airspaces.json'), 'utf8')).features.map(f => [f.properties._id, f]));
  const md = readFileSync(join(d, 't.md'), 'utf8');
  assert.deepEqual(out.ristretta.geometry, vecchio[0].geometry);           // confine ristretto: quello di prima
  assert.deepEqual(out.allargata.geometry, nuovo[1].geometry);             // allargata: la nuova
  assert.equal(out.tetto.properties.upperLimit.value, 1500);               // tetto più basso: quello di prima
  assert.ok(out.tolta);                                                    // tolta dalla fonte: resta
  assert.equal(out.riferimento.properties.upperLimit.referenceDatum, 0);   // 500 ft MSL → 500 ft GND: più alta, passa
  assert.ok(out.nuova);
  assert.equal(JSON.parse(readFileSync(join(n, 'pack.json'), 'utf8')).airspaces.count, 7);
  assert.match(md, /ZONA ristretta: confine più piccolo/);
  assert.match(md, /ZONA tetto: tetto più basso/);
  assert.match(md, /ZONA tolta: tolta dalla fonte/);
  assert.ok(!/allargata|riferimento|uguale|nuova/.test(md));
});

test('calo anomalo: la scheda dice di che cosa è fatto (tipi e altezze degli ostacoli tolti)', { skip: !PY }, () => {
  const f = n => ({ ...feats(0), obstacles: Array.from({ length: n }, (_, i) => ({ lon: 13 + i / 1000, lat: 42, elevM: 100, heightM: i % 2 ? 0 : 120, kind: i % 3 ? 'pala eolica' : 'torre o antenna', name: '' })) });
  const r = run(f(100), { ...f(100), obstacles: f(100).obstacles.slice(0, 30) });
  assert.equal(r.esito, 'anomalo');
  assert.match(r.out, /### Composizione del calo \(ostacoli\)/);
  assert.match(r.out, /tolti 70: \d+ pala eolica, \d+ torre o antenna/);
  assert.match(r.out, /tolti alti almeno 60 m/);
});

test('accettazione automatica: solo se la proposta aggiunge o alza soltanto ostacoli', { skip: !PY }, () => {
  const cambia = (f, fn) => { const g = structuredClone(f); fn(g); return g; };
  assert.equal(run(feats(100), feats(160)).auto, 'si');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.obstacles[3].heightM = 90; })).auto, 'si', 'ostacolo più alto');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.obstacles[3].heightM = null; })).auto, 'si', 'altezza ignota: vale 200 m, più prudente');
  assert.equal(run(feats(100), feats(100)).auto, 'no', 'niente di nuovo');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.obstacles.splice(5, 1); })).auto, 'no', 'un ostacolo tolto');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.obstacles[3].heightM = 20; })).auto, 'no', 'un ostacolo più basso');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.obstacles[3].lon += 0.01; })).auto, 'no', 'un ostacolo spostato');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.airports[0].name = 'ALTRO'; })).auto, 'no', 'un campo cambiato');
  assert.equal(run(feats(100), cambia(feats(160), g => { g.airports.push({ id: 'n', name: 'NUOVO', icao: '' }); })).auto, 'no', 'un campo nuovo');
  assert.equal(run(feats(100), feats(160), 30, 31).auto, 'no', 'uno spazio aereo nuovo');
  assert.equal(run(feats(3885), feats(800)).auto, 'no', 'calo anomalo');
});
