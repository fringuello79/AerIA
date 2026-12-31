// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Versione di soli dati (tools/versione_dati.mjs, 0.27.0): numero, registro, controllo di coerenza. Rapporto INVENTATO.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bumpPatch, summary, apply } from '../tools/versione_dati.mjs';
import { check } from '../tools/rilascio.mjs';
import { novita } from '../sito/sito.js';

const REPORT = `# Dati openAIP del 2026-12-04

## ⛔ Scartati: calo anomalo dei dati

- **ostacoli**: da 3885 a 800 (−79 %)

## Spazi aerei

Prima 692, dopo 693: 1 nuovi, 0 tolti, 2 modificati.

## Campi, ostacoli, punti di riporto, radioassistenze

- **airports**: prima 276, dopo 277 · 1 nuovi, 0 tolti, 8 modificati
- **obstacles**: prima 3885, dopo 3885 · 0 nuovi, 0 tolti, 0 modificati
`;

test('numero di correzione', () => {
  assert.equal(bumpPatch('0.27.0'), '0.27.1');
  assert.equal(bumpPatch('1.9.19'), '1.9.20');
  assert.throws(() => bumpPatch('0.27'));
});

test('riepilogo del rapporto per il registro', () => {
  assert.deepEqual(summary(REPORT), [
    '- Scartati per un calo anomalo nell\'export, tenuti quelli di prima: **ostacoli**: da 3885 a 800 (−79 %).',
    '- Spazi aerei: prima 692, dopo 693: 1 nuovi, 0 tolti, 2 modificati.',
    '- Campi: prima 276, dopo 277 · 1 nuovi, 0 tolti, 8 modificati',
    '- Ostacoli: prima 3885, dopo 3885 · 0 nuovi, 0 tolti, 0 modificati',
  ]);
  assert.deepEqual(summary(''), []);
});

test('versione di soli dati su una copia del repository: tutto coerente per il rilascio', () => {
  const d = mkdtempSync(join(tmpdir(), 'aeria-vd-'));
  mkdirSync(join(d, 'web-prototype', 'src'), { recursive: true });
  for (const f of ['package.json', 'README.md', 'CHANGELOG.md']) copyFileSync(f, join(d, f));
  copyFileSync('web-prototype/src/version.js', join(d, 'web-prototype/src/version.js'));
  const before = check(d).pkg;
  const r = apply({ root: d, date: '2026-12-04', report: REPORT, today: '2026-12-12', commit: 'b'.repeat(40) });
  assert.equal(r.from, before);
  assert.equal(r.to, bumpPatch(before));
  const c = check(d);
  assert.deepEqual(c.errs, []);
  assert.equal(c.pkg, r.to);
  assert.equal(c.log[0].version, r.to);
  assert.equal(c.log[1].version, before);
  assert.match(c.log[1].commit || '', /^[0-9a-f]{40}$/);
  assert.match(c.log[0].notes, /export openAIP del 04\/12\/2026/);
  assert.ok(novita(c.log[0].notes).length >= 1, 'la voce dei dati deve dare una novità alla pagina: senza, la versione non si pubblica');
  assert.match(readFileSync(join(d, 'README.md'), 'utf8'), new RegExp(`Versione attuale: \\*\\*${r.to.replace(/\./g, '\\.')}\\*\\*`));
  assert.throws(() => apply({ root: d, date: '4/12/2026', report: '', today: '2026-12-12', commit: 'c' }));
});
