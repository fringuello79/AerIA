// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Ostacoli da OpenStreetMap (tools/make_ostacoli.py): unione prudente con i dati di prima. Dati di prova INVENTATI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const PY = spawnSync('python3', ['-c', 'import numpy']).status === 0;

// pacchetto minimo: una tessera 2×2 col terreno a 500 m (INVENTATO), un ostacolo di prima senza altezza
function pacchetto() {
  const d = mkdtempSync(join(tmpdir(), 'aeria-ost-')), c = join(d, 'centro');
  mkdirSync(join(c, 'terrain'), { recursive: true });
  const row = Int16Array.from([500, 0]), buf = Buffer.concat([Buffer.from(row.buffer), Buffer.from(row.buffer)]);
  writeFileSync(join(c, 'terrain', 'N42E013.json'), JSON.stringify({ encoding: 'int16le-rowdelta-gzip-base64', data: gzipSync(buf).toString('base64') }));
  writeFileSync(join(c, 'region.json'), JSON.stringify({ terrain: { tiles: [{ file: 'terrain/N42E013.json', w: 2, h: 2, cx0: 13.25, cy0: 42.75, dx: 0.5, dy: -0.5,
    bounds: { lonMin: 13, lonMax: 14, latMin: 42, latMax: 43 } }] } }));
  writeFileSync(join(c, 'features.json'), JSON.stringify({ airports: [], navaids: [], reportingPoints: [],
    obstacles: [{ lon: 13.5, lat: 42.5, elevM: 900, heightM: null, kind: 'pala eolica', name: '' }, { lon: 13.6, lat: 42.6, elevM: 700, heightM: 80, kind: 'torre o antenna', name: 'TORRE PROVA' }] }));
  writeFileSync(join(c, 'pack.json'), JSON.stringify({ features: { counts: {} } }));
  return { d, c };
}
const el = (lon, lat, tags) => ({ type: 'node', lon, lat, tags });

test('OpenStreetMap: unione prudente, filtri dichiarati, quota del piede dal terreno', { skip: !PY }, () => {
  const { d, c } = pacchetto();
  const osm = { elements: [
    el(13.5001, 42.5001, { power: 'generator', 'generator:source': 'wind', height: '150' }),           // stessa pala di prima: prende l'altezza
    el(13.7, 42.7, { power: 'generator', 'generator:source': 'wind', 'generator:hub_height': '100', 'rotor:diameter': '80' }),   // nuova: 100 + 40
    el(13.8, 42.8, { power: 'generator', 'generator:source': 'wind' }),                                // nuova senza altezza
    el(13.9, 42.9, { man_made: 'mast', height: '12' }),                                                // troppo bassa: fuori
    el(13.91, 42.91, { man_made: 'mast' }),                                                            // senza altezza: fuori
    el(13.92, 42.92, { man_made: 'communications_tower', height: '120 m', name: 'RIPETITORE PROVA' }),
    el(13.93, 42.93, { building: 'yes', height: '45' }),                                               // edificio sotto 60 m: fuori
    { type: 'way', center: { lon: 13.94, lat: 42.94 }, tags: { man_made: 'chimney', height: '400 ft' } },
    el(12.0, 39.0, { power: 'generator', 'generator:source': 'wind' }),                                 // fuori dal riquadro
  ] };
  writeFileSync(join(d, 'osm.json'), JSON.stringify(osm));
  const r = spawnSync('python3', ['tools/make_ostacoli.py', c, '--base', c, '--osm', join(d, 'osm.json'), '--min-pale', '2', '--rapporto', join(d, 'r.md')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(readFileSync(join(c, 'features.json'), 'utf8')).obstacles;
  assert.equal(o.length, 6);                                     // 2 di prima + 4 nuovi
  assert.equal(o[0].heightM, 150); assert.equal(o[0].elevM, 900);  // piede di prima, altezza da OSM
  assert.ok(o.find(x => x.name === 'TORRE PROVA'));              // non in OSM: resta
  const pala = o.find(x => x.lon === 13.7); assert.equal(pala.heightM, 140); assert.equal(pala.elevM, 500);
  assert.equal(o.find(x => x.lon === 13.8).heightM, null);
  assert.equal(o.find(x => x.name === 'RIPETITORE PROVA').heightM, 120);
  assert.equal(o.find(x => x.kind === 'ciminiera').heightM, 121.9);
  assert.ok(!o.some(x => x.lon === 13.9 || x.lon === 13.91 || x.lon === 13.93));
  const p = JSON.parse(readFileSync(join(c, 'pack.json'), 'utf8'));
  assert.equal(p.features.counts.obstacles, 6); assert.equal(p.features.obstaclesSource.license, 'ODbL 1.0');
  assert.match(readFileSync(join(d, 'r.md'), 'utf8'), /non più in OpenStreetMap: 1 \(tenuti/);
});

test('OpenStreetMap: risposta troncata (poche pale) → niente scritto, errore', { skip: !PY }, () => {
  const { d, c } = pacchetto();
  const prima = readFileSync(join(c, 'features.json'), 'utf8');
  writeFileSync(join(d, 'osm.json'), JSON.stringify({ elements: [el(13.7, 42.7, { power: 'generator', 'generator:source': 'wind' })] }));
  const r = spawnSync('python3', ['tools/make_ostacoli.py', c, '--base', c, '--osm', join(d, 'osm.json')], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /risposta incompleta/);
  assert.equal(readFileSync(join(c, 'features.json'), 'utf8'), prima);
});

// Controllo generale 0.28.0 (19/12): punta delle pale prudente, ostacoli nuovi di openAIP non persi
test('pale: punta = il più alto fra height e mozzo + rotore/2; mozzo senza rotore o meno di 30 m → ignota', { skip: !PY }, () => {
  const { d, c } = pacchetto();
  const w = (lon, extra) => el(lon, 42.7, { power: 'generator', 'generator:source': 'wind', ...extra });
  writeFileSync(join(d, 'osm.json'), JSON.stringify({ elements: [
    w(13.70, { height: '80', 'generator:hub_height': '80', 'rotor:diameter': '90' }),   // 80 + 45 = 125
    w(13.71, { 'generator:hub_height': '100' }),                                          // senza rotore: ignota
    w(13.72, { height: '0' }),                                                            // sbagliata: ignota
    w(13.73, { height: '1.200' }),                                                        // 1,2 m: ignota
  ] }));
  const r = spawnSync('python3', ['tools/make_ostacoli.py', c, '--base', c, '--osm', join(d, 'osm.json'), '--min-pale', '2'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(readFileSync(join(c, 'features.json'), 'utf8')).obstacles, h = lon => o.find(x => x.lon === lon).heightM;
  assert.equal(h(13.70), 125); assert.equal(h(13.71), null); assert.equal(h(13.72), null); assert.equal(h(13.73), null);
});

test('ostacoli appena rigenerati da openAIP: entrano insieme a quelli di prima e di OpenStreetMap', { skip: !PY }, () => {
  const { d, c } = pacchetto();
  const v = join(d, 'vecchio'); mkdirSync(v);
  writeFileSync(join(v, 'features.json'), readFileSync(join(c, 'features.json')));     // il pacchetto di prima
  const f = JSON.parse(readFileSync(join(c, 'features.json'), 'utf8'));
  f.obstacles = [{ lon: 13.3, lat: 42.3, elevM: 650, heightM: 70, kind: 'torre o antenna', name: 'NUOVA OPENAIP PROVA' }];
  writeFileSync(join(c, 'features.json'), JSON.stringify(f));                           // l'export openAIP di oggi
  writeFileSync(join(d, 'osm.json'), JSON.stringify({ elements: [el(13.7, 42.7, { power: 'generator', 'generator:source': 'wind' })] }));
  const r = spawnSync('python3', ['tools/make_ostacoli.py', c, '--base', v, '--osm', join(d, 'osm.json'), '--min-pale', '1', '--rapporto', join(d, 'r.md')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(readFileSync(join(c, 'features.json'), 'utf8')).obstacles;
  assert.equal(o.length, 4);                                                            // 2 di prima + 1 openAIP + 1 OSM
  assert.equal(o.find(x => x.name === 'NUOVA OPENAIP PROVA').elevM, 650);               // piede di openAIP tenuto
  assert.match(readFileSync(join(d, 'r.md'), 'utf8'), /prima 2, dopo 4: 1 nuovi da openAIP, 1 nuovi da OpenStreetMap/);
});

// Controllo dei dati del 19/12: in OpenStreetMap c'è chi scrive la quota sul mare al posto dell'altezza
test('altezze non credibili: edifici e torri fuori, pale con altezza ignota, elenco nella scheda', { skip: !PY }, () => {
  const { d, c } = pacchetto();   // terreno a 500 m (INVENTATO)
  writeFileSync(join(d, 'osm.json'), JSON.stringify({ elements: [
    el(13.70, 42.70, { building: 'yes', height: '510', name: 'RIFUGIO PROVA' }),          // quota del terreno: fuori
    el(13.71, 42.71, { building: 'yes', height: '230' }),                                  // oltre 200 m: fuori
    el(13.72, 42.72, { building: 'yes', height: '145', name: 'TORRE UFFICI PROVA' }),     // credibile
    el(13.73, 42.73, { man_made: 'mast', height: '400' }),                                 // oltre 320 m: fuori
    el(13.74, 42.74, { man_made: 'mast', height: '269', name: 'TRALICCIO PROVA' }),       // credibile
    el(13.75, 42.75, { power: 'generator', 'generator:source': 'wind', height: '900' }),   // pala: resta, altezza ignota
  ] }));
  const r = spawnSync('python3', ['tools/make_ostacoli.py', c, '--base', c, '--osm', join(d, 'osm.json'), '--min-pale', '1', '--rapporto', join(d, 'r.md')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(readFileSync(join(c, 'features.json'), 'utf8')).obstacles;
  assert.ok(!o.some(x => x.lon === 13.70 || x.lon === 13.71 || x.lon === 13.73));
  assert.equal(o.find(x => x.name === 'TORRE UFFICI PROVA').heightM, 145);
  assert.equal(o.find(x => x.name === 'TRALICCIO PROVA').heightM, 269);
  assert.equal(o.find(x => x.lon === 13.75).heightM, null);
  const rap = readFileSync(join(d, 'r.md'), 'utf8');
  assert.match(rap, /altezza non credibile in OpenStreetMap: 4/);
  assert.match(rap, /RIFUGIO PROVA .*è la quota del terreno/);
  const by = JSON.parse(readFileSync(join(c, 'pack.json'), 'utf8')).features.downloadedBy;
  assert.deepEqual(Object.keys(by).sort(), ['airports', 'navaids', 'obstacles', 'reportingPoints']);
});
