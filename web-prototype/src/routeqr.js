// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Rotta in un codice QR (0.25.0): istruttore e allievo, o due piloti, si passano la rotta da tablet a tablet senza
// rete. Il testo è corto e controllato: intestazione con la versione del formato, quota di crociera, punti con
// coordinate a 5 decimali (circa 1 m), nome e quota del tratto, e una somma di controllo CRC-32 in fondo. Un codice
// che non è di AerIA, letto male o modificato si rifiuta con un messaggio in italiano: la rotta non cambia mai da sola.
//
//   AERIA-R1|C3500|42.03050,13.42610,LIAP,,A|42.06000,13.45000,P2,4500,|42.10000,13.50000,SCALO,3500,L25|…|K1a2b3c4d
//
// Si usa la sola parte ASCII: i nomi perdono gli accenti (CELANO resta CELANO, «Città» diventa «Citta»).
// Codice di fringuello79 di Avezzano.

export const HEAD = 'AERIA-R1';
export const MAX_POINTS = 40;
export const MAX_CHARS = 1400;   // oltre, il codice diventa troppo fitto per una fotocamera a distanza di braccio

const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(s) { let c = 0xffffffff; for (let i = 0; i < s.length; i++) c = CRC_T[(c ^ s.charCodeAt(i)) & 0xff] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0'); }

export const cleanName = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .'/()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);

// Ultimo campo di un punto: «A» sul primo se il volo è già iniziato; «L» su un punto intermedio dove si atterra
// (scalo, 0.27.0), seguita dai minuti di sosta se scritti («L25»). Una versione precedente che legge il codice ignora
// la «L» e apre la rotta con quel punto sorvolato.
const flagOf = (p, i, n) => (i === 0 ? (p.airborne ? 'A' : '') : i < n - 1 && p.land ? `L${Number.isFinite(p.stopMin) ? Math.round(p.stopMin) : ''}` : '');

// route: [{ lon, lat, name, altFt?, airborne?, land?, stopMin? }]; cruiseFt: quota di crociera. Errore se la rotta non entra.
export function encodeRoute(route, cruiseFt) {
  if (!Array.isArray(route) || route.length < 2) throw new Error('servono almeno due punti di rotta');
  if (route.length > MAX_POINTS) throw new Error(`la rotta ha ${route.length} punti: nel codice ne entrano al massimo ${MAX_POINTS}. Usa il file del piano`);
  const parts = [HEAD, `C${Number.isFinite(cruiseFt) ? Math.round(cruiseFt) : ''}`];
  route.forEach((p, i) => {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) throw new Error(`coordinate mancanti nel punto ${i + 1}`);
    parts.push([p.lat.toFixed(5), p.lon.toFixed(5), cleanName(p.name), Number.isFinite(p.altFt) ? Math.round(p.altFt) : '', flagOf(p, i, route.length)].join(','));
  });
  const body = parts.join('|'), text = `${body}|K${crc32(body)}`;
  if (text.length > MAX_CHARS) throw new Error('la rotta è troppo lunga per un codice leggibile: usa il file del piano o accorcia i nomi');
  return text;
}

// Testo letto dalla fotocamera → { route, cruiseFt }. Ogni errore ha un messaggio comprensibile.
export function decodeRoute(text) {
  const s = String(text ?? '').trim();
  if (!s.startsWith(HEAD + '|')) throw new Error(s.startsWith('AERIA-') ? 'codice di una versione di AerIA più nuova: aggiorna il programma' : 'non è un codice di rotta AerIA VFR');
  const k = s.lastIndexOf('|K');
  if (k < 0 || !/^[0-9a-f]{8}$/.test(s.slice(k + 2))) throw new Error('codice incompleto: inquadralo di nuovo');
  const body = s.slice(0, k);
  if (crc32(body) !== s.slice(k + 2)) throw new Error('codice letto male (somma di controllo diversa): inquadralo di nuovo');
  const [, c, ...pts] = body.split('|');
  if (!/^C\d*$/.test(c)) throw new Error('codice non valido');
  const cruiseFt = c.length > 1 ? Number(c.slice(1)) : NaN;
  if (pts.length < 2 || pts.length > MAX_POINTS) throw new Error('il codice non contiene una rotta valida');
  const route = pts.map((q, i) => {
    const [lat, lon, name, alt, flag] = q.split(',');
    const p = { lat: Number(lat), lon: Number(lon), name: cleanName(name) || `P${i + 1}` };
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new Error(`coordinate non valide nel punto ${i + 1}`);
    if (alt !== '' && alt !== undefined) { const a = Number(alt); if (Number.isFinite(a) && a > 0 && a <= 30000) p.altFt = a; }
    if (i === 0 && flag === 'A') p.airborne = true;
    if (i > 0 && i < pts.length - 1 && /^L\d{0,3}$/.test(flag || '')) { p.land = true; if (flag.length > 1 && Number(flag.slice(1)) <= 600) p.stopMin = Number(flag.slice(1)); }
    return p;
  });
  return { route, cruiseFt: Number.isFinite(cruiseFt) && cruiseFt >= 0 && cruiseFt <= 30000 ? cruiseFt : NaN };
}

// Rotta in un collegamento (0.31.0): lo stesso codice del QR, dopo «#r=», da mandare con un messaggio. La parte dopo «#»
// resta nell'apparecchio: il browser non la invia a nessun server.
export const LINK_BASE = 'https://fringuello79.github.io/AerIA/app/';
export const linkRotta = (route, cruiseFt, base = LINK_BASE) => `${base}#r=${encodeURIComponent(encodeRoute(route, cruiseFt))}`;
// Indirizzo della pagina o testo incollato (anche dentro un messaggio) → codice della rotta; null se non ce n'è
export function codiceDaLink(text) {
  const s = String(text ?? ''), i = s.indexOf('#r=');
  if (i >= 0) { try { return decodeURIComponent(s.slice(i + 3).split(/\s/)[0]) || null; } catch { return null; } }
  const k = s.indexOf(`${HEAD}|`);
  return k >= 0 ? s.slice(k).split(/[\r\n]/)[0].trim() : null;
}
