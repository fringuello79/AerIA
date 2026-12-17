// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVersion, compareVersions, pickUpdate, sha256Of, notesOf, noteTitle, shouldCheck, CHECK_EVERY_MS, UPDATE_CHANNELS, OFFICIAL_ASSET } from '../web-prototype/src/update.js';

const H = 'a'.repeat(64), H2 = 'b'.repeat(64);
const rel = (tag, extra = {}) => ({ tag_name: tag, draft: false, prerelease: true, html_url: `https://github.com/fringuello79/AerIA/releases/${tag}`, published_at: '2026-11-08T10:00:00Z',
  body: '### Volo\n- **Liste di controllo** dell’aeroclub\n- Aggiornamento automatico\n', assets: [{ name: `AerIA-VFR-${tag.slice(1)}.apk`, size: 31e6, digest: `sha256:${H}`, browser_download_url: `https://github.com/fringuello79/AerIA/releases/download/${tag}/AerIA-VFR-${tag.slice(1)}.apk` }], ...extra });

test('numeri di versione', () => {
  assert.deepEqual(parseVersion('v0.18.0'), [0, 18, 0]);
  assert.deepEqual(parseVersion('0.18.0+57'), [0, 18, 0]);
  assert.equal(parseVersion('ultima'), null);
  assert.equal(compareVersions('0.18.0', '0.17.9'), 1);
  assert.equal(compareVersions('0.9.0', '0.10.0'), -1);    // confronto numerico, non alfabetico
  assert.equal(compareVersions('1.0.0', 'v1.0.0'), 0);
  assert.ok(Number.isNaN(compareVersions('x', '1.0.0')));
});

test('scelta dell’aggiornamento: la versione più alta, più nuova di quella installata, con APK', () => {
  const list = [rel('v0.17.0'), rel('v0.19.0'), rel('v0.18.0'), rel('v0.20.0', { draft: true }), rel('v0.21.0', { assets: [] })];
  const u = pickUpdate(list, '0.17.0');
  assert.equal(u.version, '0.19.0');
  assert.equal(u.sha256, H);
  assert.match(u.url, /^https:\/\/github\.com\//);
  assert.deepEqual(u.notes, ['Liste di controllo dell’aeroclub', 'Aggiornamento automatico']);
  assert.equal(pickUpdate(list, '0.19.0'), null);           // già aggiornato
  assert.equal(pickUpdate([rel('v0.16.0')], '0.17.0'), null); // mai una versione più vecchia
  assert.equal(pickUpdate(null, '0.17.0'), null);
});

test('impronta SHA-256 dal campo digest o dalle note', () => {
  const r = rel('v0.18.0');
  assert.equal(sha256Of(r, r.assets[0]), H);
  const noDigest = { ...r.assets[0], digest: undefined };
  assert.equal(sha256Of({ body: `AerIA-VFR-0.18.0.apk SHA-256: ${H2}` }, noDigest), H2);
  assert.equal(sha256Of({ body: 'nessuna impronta' }, noDigest), '');
  assert.deepEqual(notesOf(`- prima\n- SHA-256: ${H}\n* seconda`), ['prima', 'seconda']);
});

test('quando controllare: con rete, a terra, ogni 6 ore', () => {
  const now = Date.UTC(2026, 10, 8, 10);
  assert.equal(shouldCheck({ online: true, airborne: false, lastCheck: 0, now }), true);
  assert.equal(shouldCheck({ online: false, airborne: false, lastCheck: 0, now }), false);
  assert.equal(shouldCheck({ online: true, airborne: true, lastCheck: 0, now, manual: true }), false); // in volo mai
  assert.equal(shouldCheck({ online: true, airborne: false, lastCheck: now - CHECK_EVERY_MS + 60e3, now }), false);
  assert.equal(shouldCheck({ online: true, airborne: false, lastCheck: now - CHECK_EVERY_MS + 60e3, now, manual: true }), true);
  assert.equal(shouldCheck({ online: true, airborne: false, lastCheck: 0, now, enabled: false }), false);
  assert.ok(UPDATE_CHANNELS.every(u => u.startsWith('https://api.github.com/repos/fringuello79/')));
});

test('aggiornamento solo da allegati pubblicati da fringuello79 su GitHub', () => {
  const fuori = rel('v0.30.0', { assets: [{ name: 'AerIA.apk', size: 1, digest: `sha256:${H}`, browser_download_url: 'https://github.com/altro/AerIA/releases/download/v0.30.0/AerIA.apk' }] });
  const http = rel('v0.31.0', { assets: [{ name: 'AerIA.apk', size: 1, digest: `sha256:${H}`, browser_download_url: 'http://github.com/fringuello79/AerIA/releases/download/v0.31.0/AerIA.apk' }] });
  const altroSito = rel('v0.32.0', { assets: [{ name: 'AerIA.apk', size: 1, digest: `sha256:${H}`, browser_download_url: 'https://example.com/fringuello79/AerIA/releases/download/v0.32.0/AerIA.apk' }] });
  assert.equal(pickUpdate([fuori, http, altroSito], '0.24.0'), null);
  const buona = pickUpdate([fuori, rel('v0.25.0')], '0.24.0');
  assert.equal(buona.version, '0.25.0');
  assert.match(buona.url, OFFICIAL_ASSET);
});

test('note della finestra: titolo breve, mai una parola tagliata (0.27.1)', () => {
  assert.equal(noteTitle('Tempi e carburante con la salita. Il tempo di ogni tratto ora comprende la salita (alla velocità di salita, col'), 'Tempi e carburante con la salita');
  assert.equal(noteTitle('Tabella «Salite e discese» nel piano di volo: per ogni volo fine salita, inizio discesa'), 'Tabella «Salite e discese» nel piano di volo');
  assert.equal(noteTitle('Versione 0.27.1 per i telefoni'), 'Versione 0.27.1 per i telefoni');   // «0.27» non è fine frase
  const lunga = 'Una nota senza punti che continua a lungo con molte parole per superare il limite di cento caratteri sicuramente oltre';
  const t = noteTitle(lunga);
  assert.ok(t.length <= 101 && t.endsWith('…') && lunga.startsWith(t.slice(0, -1)) && lunga[t.length - 1] === ' ', t);
  assert.equal(noteTitle('Corta.'), 'Corta.');   // nulla dopo il punto: la riga resta com'è
  assert.deepEqual(notesOf('- Scali. Nella vista Pianifica ogni punto\n- prima'), ['Scali', 'prima']);
});
