// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Rotta nel codice QR. Punti di prova INVENTATI (non sono punti aeronautici reali), solo per i test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeRoute, decodeRoute, crc32, cleanName, MAX_POINTS, HEAD, linkRotta, codiceDaLink, LINK_BASE } from '../web-prototype/src/routeqr.js';

const R = [{ lon: 13.4261, lat: 42.0305, name: 'Prova Partenza', airborne: true }, { lon: 13.5, lat: 42.1, name: 'Città d’Arrivo', altFt: 4500 }, { lon: 13.6, lat: 42.2, name: 'P|3,x' }];

test('andata e ritorno: coordinate, nomi, quote, volo già iniziato', () => {
  const t = encodeRoute(R, 3500);
  assert.ok(t.startsWith(HEAD + '|C3500|'));
  const { route, cruiseFt } = decodeRoute(t);
  assert.equal(cruiseFt, 3500);
  assert.equal(route.length, 3);
  assert.equal(route[0].lat, 42.0305); assert.equal(route[0].lon, 13.4261);
  assert.equal(route[0].airborne, true);
  assert.equal(route[1].name, 'Citta d Arrivo');
  assert.equal(route[1].altFt, 4500);
  assert.equal(route[2].name, 'P 3 x');          // i separatori non passano
  assert.equal(route[2].altFt, undefined);
});

test('controllo CRC-32 (valore noto) e codice alterato rifiutato', () => {
  assert.equal(crc32('123456789'), 'cbf43926');  // valore di riferimento del CRC-32
  const t = encodeRoute(R, 3500);
  assert.throws(() => decodeRoute(t.replace('42.03050', '42.03051')), /letto male/);
  assert.throws(() => decodeRoute(t.slice(0, -3)), /incompleto/);
});

test('codici estranei o di versioni future', () => {
  assert.throws(() => decodeRoute('https://example.com'), /non è un codice di rotta/);
  assert.throws(() => decodeRoute('AERIA-R2|C1|x'), /più nuova/);
  assert.throws(() => decodeRoute(''), /non è un codice/);
});

test('limiti: almeno 2 punti, al massimo 40, coordinate valide', () => {
  assert.throws(() => encodeRoute([R[0]], 3000), /almeno due/);
  const many = Array.from({ length: MAX_POINTS + 1 }, (_, i) => ({ lon: 13 + i / 100, lat: 42, name: `P${i}` }));
  assert.throws(() => encodeRoute(many, 3000), /al massimo 40/);
  const ok = encodeRoute(many.slice(0, MAX_POINTS), 3000);
  assert.equal(decodeRoute(ok).route.length, MAX_POINTS);
  const body = `${HEAD}|C3000|95.00000,13.00000,X,,|42.00000,13.00000,Y,,`;
  assert.throws(() => decodeRoute(`${body}|K${crc32(body)}`), /coordinate non valide/);
});

test('quote fuori scala ignorate, nomi puliti', () => {
  const body = `${HEAD}|C99999|42.00000,13.00000,,-5,|42.10000,13.10000,Y,40000,`;
  const { route, cruiseFt } = decodeRoute(`${body}|K${crc32(body)}`);
  assert.ok(Number.isNaN(cruiseFt));
  assert.equal(route[0].name, 'P1');
  assert.equal(route[0].altFt, undefined); assert.equal(route[1].altFt, undefined);
  assert.equal(cleanName('  Pòrto   Sant’Elpìdio  '), 'Porto Sant Elpidio');
});

test('scali (0.27.0): «atterro qui» e minuti di sosta passano nel codice, solo sui punti intermedi', () => {
  const S = [{ lon: 13.4, lat: 42.0, name: 'Prova A', land: true }, { lon: 13.5, lat: 42.1, name: 'Prova B', altFt: 4500, land: true, stopMin: 25 },
    { lon: 13.6, lat: 42.2, name: 'Prova C', land: true }, { lon: 13.7, lat: 42.3, name: 'Prova D', land: true, stopMin: 10 }];
  const t = encodeRoute(S, 3500);
  assert.ok(t.includes(',4500,L25|') && /Prova C,,L\|/.test(t), t);
  const { route } = decodeRoute(t);
  assert.deepEqual(route.map(p => [!!p.land, p.stopMin]), [[false, undefined], [true, 25], [true, undefined], [false, undefined]]);
  // una rotta senza scali resta identica a prima (stesso testo della 0.25.0)
  assert.ok(!/,L\d*\|/.test(encodeRoute(R, 3500)));
});

test('rotta in un collegamento: andata e ritorno, anche dentro un messaggio; testo qualunque rifiutato', () => {
  const R = [{ lat: 42.05167, lon: 13.55778, name: "Campo d'Uno (A)", altFt: 3500 }, { lat: 42.4, lon: 13.2, name: 'Punto / due' }, { lat: 42.9, lon: 12.9, name: 'Arrivo' }];
  const link = linkRotta(R, 4500);
  assert.ok(link.startsWith(`${LINK_BASE}#r=AERIA-R1`) && !/[\s|]/.test(link), 'niente spazi né barre nel collegamento');
  for (const testo of [link, `Guarda questa rotta: ${link}\nci vediamo sabato`, new URL(link).hash]) {
    const d = decodeRoute(codiceDaLink(testo));
    assert.equal(d.cruiseFt, 4500); assert.equal(d.route.length, 3); assert.equal(d.route[0].name, "Campo d'Uno (A)"); assert.equal(d.route[0].altFt, 3500);
  }
  assert.equal(decodeRoute(codiceDaLink(`ecco: ${encodeRoute(R, 4500)}\naltro`)).route.length, 3, 'anche il codice incollato com’è');
  for (const no of ['', 'https://example.com/#x=1', 'ciao', '#r=', '#r=%E0%A4%A']) assert.equal(codiceDaLink(no), null);
  assert.throws(() => decodeRoute(codiceDaLink(link.slice(0, -3))), /incompleto|letto male/);
});
