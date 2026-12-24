// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// GPS via Wi-Fi: la classe Java vera, compilata e provata con pacchetti UDP e TCP. Posizioni INVENTATE.
// Codice di fringuello79 di Avezzano.
import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import net from 'node:net';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connectRete, parseIndirizzo, demoNmeaLines, gdl90Crc } from '../web-prototype/src/devices.js';

const JDK = spawnSync('javac', ['-version']).status === 0;
const out = JDK ? mkdtempSync(join(tmpdir(), 'retegps-')) : '';
if (JDK) { const c = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, 'android/app/src/main/java/it/airplanning/nav/ReteGps.java', 'tests/fixtures/ReteGpsProva.java'], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr); }
const avvia = (...a) => { const p = spawn('java', ['-cp', out, 'it.airplanning.nav.ReteGpsProva', ...a.map(String)]); p.testo = ''; p.stdout.on('data', d => { p.testo += d; }); return p; };
const aspetta = async (p, re, ms = 8000) => { const t = Date.now(); while (!re.test(p.testo)) { if (Date.now() - t > ms) throw new Error(`manca ${re}: ${p.testo}`); await new Promise(r => setTimeout(r, 30)); } return re.exec(p.testo); };

test('UDP e TCP: frasi intere anche se arrivano a pezzi, GDL90 come arriva, il resto scartato', { skip: !JDK }, async t => {
  const righe = demoNmeaLines(42.05, 13.55, 3000);
  const srv = net.createServer(c => { c.on('error', () => {}); c.write(righe[0].slice(0, 20)); setTimeout(() => c.write(`${righe[0].slice(20)}\r\nspazzatura\r\n${righe[2]}\n`), 60); });
  const chiudi = []; t.after(() => chiudi.forEach(f => f())); chiudi.push(() => { srv.close(); srv.closeAllConnections?.(); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const p = avvia(srv.address().port), porta = Number((await aspetta(p, /PORTE \[(\d+)\]/))[1]), u = dgram.createSocket('udp4'); chiudi.push(() => u.close(), () => p.kill('SIGKILL'));
  await aspetta(p, /STATO Collegato/); await aspetta(p, /NMEA [$]PGRMZ/);
  u.send(`${righe[1]}\r\n${righe[3]}\r\nciao\r\n`, porta, '127.0.0.1'); u.send(Buffer.from([0x7e, 0, 0x81, 1, 0x7e]), porta, '127.0.0.1');
  await aspetta(p, /GDL 7e0081017e/); await aspetta(p, /NMEA [$]HCHDM/);
  assert.equal((p.testo.match(/^NMEA /gm) || []).length, 4); assert.doesNotMatch(p.testo, /ciao|spazzatura/);
  p.stdin.write('x'); await aspetta(p, /FERMO/);
});

test('indirizzo fuori dalla rete locale: rifiutato, nessun collegamento', { skip: !JDK }, async t => {
  const p = avvia(-80, '8.8.8.8'); t.after(() => p.kill('SIGKILL'));
  await aspetta(p, /ERRORE Indirizzo 8\.8\.8\.8 fuori dalla rete locale/);
});

test('indirizzo scritto dal pilota', () => {
  assert.deepEqual(parseIndirizzo(''), { host: '', porta: 0 }); assert.deepEqual(parseIndirizzo(' 192.168.43.1:11123 '), { host: '192.168.43.1', porta: 11123 });
  for (const x of ['192.168.43.1', '300.1.1.1:80', '1.2.3.4:0', '1.2.3.4:70000', 'telefono:80']) assert.equal(parseIndirizzo(x), null, x);
});

test('collegamento Wi-Fi: righe e GDL90 arrivano alla pagina, la chiusura ferma tutto', async () => {
  const L = {}, visti = { righe: [], gdl: [] }; let fermo = false, tolti = 0, chiesto;
  globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { ReteGps: { addListener: async (k, f) => { L[k] = f; return { remove: async () => { tolti++; } }; },
    avvia: async o => { chiesto = o; return { porte: [4000], indirizzi: ['192.168.1.5'] }; }, ferma: async () => { fermo = true; } } } };
  try {
    await assert.rejects(connectRete(() => {}, () => {}, null, 'boh'), /indirizzo non valido/);
    const c = await connectRete(r => visti.righe.push(r), m => visti.gdl.push(m), null, '192.168.43.1:2000');
    assert.deepEqual(chiesto, { porte: [4000, 10110], host: '192.168.43.1', porta: 2000 });
    L.nmea({ riga: '$GPRMC' });
    const hb = [0, 0x81, 1, 0, 0, 0, 0], k = gdl90Crc(hb), esc = [...hb, k & 255, k >> 8].flatMap(b => (b === 0x7e || b === 0x7d ? [0x7d, b ^ 0x20] : [b]));
    L.gdl90({ esa: Buffer.from([0x7e, ...esc, 0x7e]).toString('hex') });
    assert.deepEqual(visti, { righe: ['$GPRMC'], gdl: [{ type: 'HEARTBEAT', gpsValid: true }] });
    await c.close(); assert.ok(fermo); assert.equal(tolti, 3);
  } finally { delete globalThis.Capacitor; }
});
