// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Chiamate radio da stampare (0.31.0). Nominativo, campi e frequenze INVENTATI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRadioCards } from '../web-prototype/src/radio.js';
import { conApertura, blocchi, foglietti, htmlCosciale, htmlElenco, altezzaMm, APERTURE, ALTO_MM, ISTRUZIONI } from '../web-prototype/src/cosciale.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cards = () => buildRadioCards({ profile: { callsign: 'I-XXXX', acType: 'Prova', category: 'vds' }, from: 'Campo <uno>', to: 'Campo due', cruiseFt: 3500, qnh: 1018,
  fields: [{ role: 'partenza', a: { id: 1, name: 'CAMPO UNO', icao: '', freqs: [], rwy: ['08', '26'] } }] });
const META = { rotta: 'Campo <uno> – Campo due', data: '31/12/2026', nominativo: 'I-XXXX' };

test('apertura: «Chiamata all’aria» solo nelle chiamate senza ente, a scelta', () => {
  const C = cards(), aria = C.filter(c => c.unit === APERTURE.stazioni);
  assert.ok(aria.length > 0, 'l’assistente prepara chiamate senza ente');
  assert.equal(conApertura(C, 'stazioni'), C);
  const D = conApertura(C, 'aria');
  assert.equal(D.filter(c => c.unit === APERTURE.aria).length, aria.length);
  assert.ok(!JSON.stringify(D.filter(c => c.unit === APERTURE.aria).map(c => c.steps)).includes(APERTURE.stazioni));
  const altre = i => JSON.stringify(C[i]) === JSON.stringify(D[i]);
  assert.ok(C.every((c, i) => c.unit === APERTURE.stazioni || altre(i)), 'le chiamate a un ente non cambiano');
});
test('foglietti: solo frasi del pilota, quattro per foglio, istruzioni in fondo, nessuna fonte', () => {
  const B = blocchi(cards()), F = foglietti(B);
  assert.ok(B.length >= 2);
  assert.equal(F.at(-1).istruzioni, true); assert.deepEqual(F.at(-1).frasi, ISTRUZIONI);
  const tutte = cards().flatMap(c => c.steps), ente = tutte.filter(s => s.who !== 'pilota').map(s => s.text);
  const stampate = F.slice(0, -1).flatMap(f => f.frasi);
  assert.deepEqual(stampate, tutte.filter(s => s.who === 'pilota').map(s => s.text), 'tutte le frasi del pilota, nell’ordine, senza aggiunte');
  for (const e of ente) assert.ok(!stampate.includes(e));
  const h = htmlCosciale(B, META, esc);
  assert.equal(h.split('class="cs-foglio"').length - 1, Math.ceil(F.length / 4));
  assert.equal(h.split('<section class="cs').length - 1, F.length);
  assert.ok(!/Fonte:|RAIT/.test(h)); assert.ok(h.includes('Campo &lt;uno&gt;') && !h.includes('<uno>'));
  assert.match(h, new RegExp(`${F.length}/${F.length}`));
});
test('blocco lungo: continua sul foglietto dopo, carattere secondo la lunghezza', () => {
  const lungo = [{ titolo: 'Prova', ente: 'Ente', freq: '130.000', pericolo: false, passi: Array.from({ length: 12 }, (_, i) => ({ pilota: true, testo: `${i} ${'parola '.repeat(28)}` })) }];
  const F = foglietti(lungo);
  assert.ok(F.length > 2); assert.equal(F[1].titolo, 'Prova (segue)');
  for (const f of F.slice(0, -1)) assert.ok(altezzaMm(f.frasi, f.pt) <= ALTO_MM && f.pt >= 9.5);
  assert.deepEqual(F.slice(0, -1).flatMap(f => f.frasi), lungo[0].passi.map(p => p.testo), 'nessuna frase persa o ripetuta');
  assert.ok(altezzaMm(['x'.repeat(300)], 15) > altezzaMm(['x'.repeat(300)], 11));
  assert.equal(foglietti([{ titolo: 'x', ente: '', freq: '', passi: [{ pilota: true, testo: 'breve' }] }])[0].pt, 15);
});
test('elenco A4: frasi del pilota con casella, risposte dell’ente distinte', () => {
  const h = htmlElenco(blocchi(cards()), META, esc);
  assert.ok(h.includes('class="ce-ente"') && h.includes('class="cs-q"') && h.includes('Istruzioni'));
  assert.ok(!/Fonte:/.test(h));
});
