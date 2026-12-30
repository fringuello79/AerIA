// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Versione web (tools/sito_app.mjs, sito-app/): pagina, elenco con le impronte, terreno mancante mai pubblicato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { paginaWeb, prepara, impronta, elencoFile } from '../tools/sito_app.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(ROOT, 'web-prototype/index.html'), 'utf8');

function finta() {
  const root = mkdtempSync(join(tmpdir(), 'aeria-'));
  cpSync(join(ROOT, 'sito-app'), join(root, 'sito-app'), { recursive: true });
  mkdirSync(join(root, 'web-prototype/data/centro/terrain'), { recursive: true });
  cpSync(join(ROOT, 'web-prototype/index.html'), join(root, 'web-prototype/index.html'));
  cpSync(join(ROOT, 'web-prototype/icona.png'), join(root, 'web-prototype/icona.png'));
  const c = join(root, 'web-prototype/data/centro');
  writeFileSync(join(c, 'region.json'), JSON.stringify({ terrain: { overview: { file: 'terrain/o.json' }, tiles: [{ file: 'terrain/a.json' }] } }));
  writeFileSync(join(c, 'terrain/o.json'), '{}'); writeFileSync(join(c, 'terrain/a.json'), '{"a":1}');
  return root;
}

test('la pagina web si installa sulla Home e l\'app resta quella di Android', () => {
  const w = paginaWeb(html);
  for (const x of ['manifest.webmanifest', 'apple-mobile-web-app-capable', './web.js', './src/app.js', 'maximum-scale=1', 'icona-home.png']) assert.ok(w.includes(x), x);
  assert.equal(w.match(/name="viewport"/g).length, 1);
  assert.ok(!html.includes('web.js'), 'l\'app Android non deve caricare web.js');
  assert.throws(() => paginaWeb('<html></html>'), /non trovo/);
});

test('l\'elenco per l\'uso senza rete contiene ogni file con la sua impronta', () => {
  const root = finta(), out = join(root, 'out');
  const el = prepara(out, { root });
  assert.deepEqual(elencoFile(out).filter(f => f !== 'sw.js'), Object.keys(el));
  assert.equal(el['data/centro/terrain/a.json'], impronta(readFileSync(join(out, 'data/centro/terrain/a.json'))));
  const sw = readFileSync(join(out, 'sw.js'), 'utf8');
  assert.ok(sw.includes(el['index.html']) && !sw.includes('ELENCO'));
  assert.match(JSON.parse(readFileSync(join(out, 'manifest.webmanifest'), 'utf8')).icons[0].sizes, /^\d+x\d+$/);
  rmSync(root, { recursive: true });
});

test('guasto: senza una parte del terreno la versione web non si prepara', () => {
  const root = finta();
  rmSync(join(root, 'web-prototype/data/centro/terrain/a.json'));
  assert.throws(() => prepara(join(root, 'out'), { root }), /manca il terreno/);
  rmSync(join(root, 'web-prototype/data/centro/region.json'));
  assert.throws(() => prepara(join(root, 'out'), { root }), /manca il pacchetto/);
  rmSync(root, { recursive: true });
});
