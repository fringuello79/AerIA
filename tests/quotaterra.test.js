// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Quota con il terreno come riferimento: misure vere di un iPhone a piedi, in auto e sulla pista (altezza sul terreno
// nota). La quota sul mare calcolata dal programma deve coincidere col terreno; la vecchia formula no.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quotaMareM } from '../web-prototype/src/filtrogps.js';

const G = JSON.parse(readFileSync(new URL('./fixtures/quote-a-terra.json', import.meta.url))).gruppi;
const mediana = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const scarti = (g, giaSulMare) => g.campioni.map(([q, terreno, N]) => quotaMareM(q, N, giaSulMare) - terreno);
// a piedi il telefono sta a circa 1 m dal suolo, in auto poco di più e con precisione dichiarata di 19 m
const LIMITI = { 'a piedi': [2, 8], 'in auto': [6, 12], pista: [2, 8] };

test('a terra la quota su iPhone coincide col terreno: nessuna compensazione da aggiungere', () => {
  assert.deepEqual(G.map(g => g.nome), Object.keys(LIMITI));
  for (const g of G) {
    const s = scarti(g, true), [med, max] = LIMITI[g.nome];
    assert.ok(g.campioni.length >= 15, g.nome);
    assert.ok(Math.abs(mediana(s)) <= med, `${g.nome}: scarto tipico ${mediana(s).toFixed(1)} m`);
    assert.ok(s.every(x => Math.abs(x) <= max), `${g.nome}: scarto massimo ${Math.max(...s.map(Math.abs)).toFixed(1)} m`);
  }
});

test('guasto: togliendo di nuovo il geoide (errore della 0.30.0) la quota finisce 45–50 m sotto terra', () => {
  for (const g of G) {
    const m = mediana(scarti(g, false));
    assert.ok(m < -40 && m > -55, `${g.nome}: ${m.toFixed(1)} m`);
    assert.ok(Math.abs(m) > LIMITI[g.nome][0], 'i limiti della prova sopra devono accorgersene');
  }
});

test('Android dà la quota sull’ellissoide: tolto il geoide si torna alla stessa quota sul mare', () => {
  for (const [q, , N] of G[0].campioni.slice(0, 10)) assert.ok(Math.abs(quotaMareM(q + N, N, false) - quotaMareM(q, N, true)) < 1e-9);
});
