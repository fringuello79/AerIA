// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Mappa del codice (docs/architettura.md) e impatto delle modifiche (tools/impatto.mjs): la mappa cita ogni file e
// solo file veri; lo strumento trova davvero chi usa un file e le prove che lo controllano; guasti messi apposta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, graph, impatto, mappa, match, files } from '../tools/impatto.mjs';

const quiet = () => {
  const lines = [];
  return [lines, (s) => lines.push(s)];
};

test('la mappa cita ogni file del codice e solo file che esistono', () => {
  const [out, log] = quiet();
  assert.equal(mappa(undefined, log), 0, out.join('\n'));
});

test('guasto: un file inventato e un file tolto dalla mappa vengono segnalati', () => {
  const real = readFileSync(join(ROOT, 'docs/architettura.md'), 'utf8');
  const fake = real.replaceAll('`web-prototype/src/glide.js`, ', '') + '\n`web-prototype/src/inventato.js`\n';
  assert.notEqual(fake, real);
  const [out, log] = quiet();
  assert.equal(mappa(fake, log), 1);
  assert.ok(out.includes('   non esiste: web-prototype/src/inventato.js'), out.join('\n'));
  assert.ok(out.includes('   manca nella mappa: web-prototype/src/glide.js'), out.join('\n'));
});

test('il grafo trova chi usa un modulo, i moduli nativi e gli script Python', () => {
  const { users } = graph();
  const u = (f) => users[f] || new Set();
  assert.ok(u('web-prototype/src/geo.js').size > 10, 'geo.js è usato da molti file');
  assert.ok(u('web-prototype/src/vprofile.js').has('web-prototype/src/app.js'));
  assert.ok(u('web-prototype/src/vprofile.js').has('tests/vprofile.test.js'));
  assert.ok(u('android/app/src/main/java/it/airplanning/nav/PosizionePlugin.java').has('web-prototype/src/app.js'),
    'Plugins.Posizione in app.js porta a PosizionePlugin.java');
  assert.ok(u('tools/features_lib.py').has('tools/make_centro.py'), 'runpy di features_lib.py');
  assert.ok(u('tools/make_ostacoli.py').has('tests/ostacoli.test.js'), 'la prova che lancia lo script Python');
});

test('nomi brevi e risposte dello strumento', () => {
  const all = files();
  assert.deepEqual(match(all, 'vprofile'), ['web-prototype/src/vprofile.js']);
  assert.deepEqual(match(all, 'vprofile.test.js'), ['tests/vprofile.test.js']);
  const [out, log] = quiet();
  assert.equal(impatto(['vprofile'], log), 0);
  assert.ok(out.some((l) => l.includes('tests/scali.test.js')), out.join('\n'));
  assert.ok(out.some((l) => l.includes('tools/shot.py')), 'app.js la usa: prove dell\'interfaccia consigliate');
  assert.equal(impatto(['file_che_non_esiste'], () => {}), 1);
});
