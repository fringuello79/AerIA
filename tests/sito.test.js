// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Pagina di presentazione (sito/): scelta dell'APK dai rilasci, novità dal registro, collegamenti e immagini veri,
// impronta della firma uguale a quella dell'app, avvertenza presente; guasti messi apposta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sceltaRilascio, impronta, novita, dataItaliana, pesoMB, esc, APK_RAMO, avanzamento, soloBrowser } from '../sito/sito.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITO = join(ROOT, 'sito');
const html = readFileSync(join(SITO, 'index.html'), 'utf8');
const H = 'a'.repeat(64);
const apk = (v, extra = {}) => ({
  name: `AerIA-VFR-${v}.apk`, size: 89400000,
  browser_download_url: `https://github.com/fringuello79/AerIA/releases/download/v${v}/AerIA-VFR-${v}.apk`, ...extra,
});

test('sceglie il rilascio più recente con un APK, saltando bozze e rilasci senza APK', () => {
  const r = sceltaRilascio([
    { draft: true, tag_name: 'v0.30.0', assets: [apk('0.30.0')] },
    { tag_name: 'v0.29.1', assets: [{ name: 'note.txt', browser_download_url: 'https://github.com/fringuello79/AerIA/releases/download/v0.29.1/note.txt' }] },
    { tag_name: 'v0.29.0', published_at: '2026-12-20T09:00:00Z', body: `x\nAerIA-VFR-0.29.0.apk SHA-256: ${H}\n`, assets: [apk('0.29.0')] },
    { tag_name: 'v0.28.0', assets: [apk('0.28.0')] },
  ]);
  assert.equal(r.versione, '0.29.0');
  assert.equal(r.apk, apk('0.29.0').browser_download_url);
  assert.equal(r.sha, H);
  assert.equal(dataItaliana(r.data), '20 dicembre 2026');
  assert.equal(pesoMB(r.peso), '85,3 MB');
});

test('guasto: APK fuori dai rilasci del progetto, risposte rotte o vuote non danno un download', () => {
  assert.equal(sceltaRilascio([{ tag_name: 'v9.9.9', assets: [apk('9.9.9', { browser_download_url: 'https://esempio.it/AerIA.apk' })] }]), null);
  for (const x of [null, undefined, {}, 'errore', [], [null], [{ message: 'API rate limit exceeded' }]]) {
    assert.equal(sceltaRilascio(x), null, JSON.stringify(x));
  }
  assert.equal(impronta('SHA-256: 1234'), '');
  assert.equal(dataItaliana('non è una data'), '');
  assert.equal(pesoMB(0), '');
});

test('le novità arrivano dal registro, brevi e senza codice eseguibile', () => {
  const note = [
    'Introduzione.', '',
    '- **Ostacoli da OpenStreetMap** (`tools/make_ostacoli.py`). Entrano pale e torri. Seconda frase.',
    '- **Margine verticale** (`margine.js`): striscia a sinistra della carta',
    '  con lo spazio libero sotto e sopra.',
    '- **<img src=x onerror=alert(1)>** testo <script>x</script>.',
    '- riga senza titolo', '- **Quinta** a.', '- **Sesta** b.',
  ].join('\n');
  const n = novita(note);
  assert.equal(n.length, 4);
  assert.deepEqual(n[0], { titolo: 'Ostacoli da OpenStreetMap', testo: 'Entrano pale e torri' });
  assert.equal(n[1].testo, 'Striscia a sinistra della carta con lo spazio libero sotto e sopra');
  assert.ok(!esc(n[2].titolo).includes('<'), 'titolo non escapato');
  assert.ok(!esc(n[2].testo).includes('<script'), 'testo non escapato');
  assert.deepEqual(novita(''), []);
});

test('il registro vero dà almeno una novità per la versione in cima', () => {
  const reg = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const cima = reg.split(/\n## \[/)[1];
  assert.ok(novita(cima).length >= 1, 'nessuna riga «- **Titolo**» nella voce in cima del registro');
});

test('download, avvertenza e impronta della firma sono nella pagina', () => {
  assert.ok(html.includes(`href="${APK_RAMO}"`), 'manca il download di riserva dal ramo «apk»');
  assert.ok((html.match(/data-apk/g) || []).length >= 3, 'pulsanti di download');
  assert.match(html, /non mezzo primario di navigazione/);
  assert.match(html, /non usarlo per navigare/);
  const firma = readFileSync(join(ROOT, 'android/firma-sha256.txt'), 'utf8').trim().toUpperCase();
  assert.ok(html.includes(firma), 'l\'impronta della firma nella pagina non è quella di android/firma-sha256.txt');
  // guasto: un'impronta diversa viene vista
  assert.ok(!html.replace(firma, 'AD:00').includes(firma));
});

test('immagini e script citati dalla pagina esistono', () => {
  const rif = [...html.matchAll(/(?:src|href)="((?:img\/)?[\w.-]+\.(?:png|webp|svg|js))"/g)].map((m) => m[1]);
  assert.ok(rif.length >= 7, rif.join(', '));
  for (const f of rif) assert.ok(existsSync(join(SITO, f)), `manca sito/${f}`);
});


test('la pagina dice in ogni parte che AerIA è in fase di studio e che valgono gli strumenti ufficiali', () => {
  assert.match(html, /<div class="studio"[^>]*>.*In fase di studio/s, 'avviso fisso in cima');
  assert.ok((html.match(/fase di studio/g) || []).length >= 6);
  assert.ok((html.match(/strumenti (e alla documentazione )?ufficiali/g) || []).length >= 6);
  // apertura, sicurezza, dati, installazione e piede hanno ciascuno il suo avviso
  for (const id of ['funzioni', 'sicurezza', 'dati', 'scarica', 'web']) {
    const parte = html.split(`id="${id}"`)[1].split('</section>')[0];
    assert.match(parte, /fase di studio|fanno fede|strumenti ufficiali/, `sezione ${id} senza avviso`);
  }
  assert.match(html.split('<footer>')[1], /fase di studio/);
  assert.match(html.split('class="hero"')[1].split('</section>')[0], /non va considerato uno strumento affidabile/);
});

test('la versione nel browser è proposta con i suoi limiti, e in primo piano fuori da Android', () => {
  assert.ok((html.match(/data-web href="app\/"/g) || []).length >= 2, 'collegamenti alla versione web');
  const web = html.split('id="web"')[1].split('</section>')[0];
  assert.match(web, /schermo acceso/);
  assert.match(web, /Aggiungi alla schermata Home/);
  assert.match(html, /href="#web"/);
  assert.ok(existsSync(join(ROOT, 'tools/sito_app.mjs')) && readFileSync(join(ROOT, '.github/workflows/sito.yml'), 'utf8').includes('sito_app.mjs sito/app'), 'la versione web si pubblica in app/');
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
  assert.equal(soloBrowser(iphone), true);
  assert.equal(soloBrowser('Mozilla/5.0 (Linux; Android 13; Tablet) AppleWebKit/537.36 Chrome/140.0 Safari/537.36'), false);
  assert.equal((html.match(/data-testa/g) || []).length, 1);
});

test('i tratti di rotta si disegnano scorrendo, senza uscire da 0…1', () => {
  assert.equal(avanzamento(2000, 800), 0);
  assert.equal(avanzamento(-500, 800), 1);
  const meta = avanzamento(800 * 0.92 - 200, 800);
  assert.ok(meta > 0 && meta < 1, String(meta));
  assert.ok((html.match(/data-leg/g) || []).length >= 4);
});
