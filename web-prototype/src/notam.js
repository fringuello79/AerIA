// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// NOTAM dal bollettino di briefing (PIB) di ENAV Self Briefing (0.25.0). Il pilota scarica il bollettino ufficiale e lo
// condivide con AerIA (o lo apre da file): nessun contratto e nessuna fonte non ufficiale. Il codice a regole legge
// ogni NOTAM nel formato ICAO (PANS-AIM, Doc 10066, appendice 3):
//
//   A1234/26 NOTAMN
//   Q) LIRR/QRTCA/IV/BO/W/000/045/4203N01326E005
//   A) LIRR B) 2612041000 C) 2612041600 D) … E) testo F) SFC G) 4500FT AMSL
//
// Prudenza, sempre nello stesso verso:
//  - l'area è il cerchio della riga Q (centro e raggio), di solito più grande della zona vera: un avviso in più, mai
//    uno in meno;
//  - l'orario D) (giorni e fasce) non si interpreta: il NOTAM vale da B) a C) per intero;
//  - un NOTAM che non si riesce a leggere resta in elenco come testo, con l'avviso di leggerlo;
//  - i NOTAM su tutta la FIR (raggio 999 o oltre 100 NM) restano in elenco, senza area sulla carta.
// Codice di fringuello79 di Avezzano.
import { parseAlt } from './airspace.js';
import { arcPoints } from './geo.js';

const ID_RE = /\b([A-Z])(\d{4})\/(\d{2})\s*(NOTAM[NRC])?(?:\s+([A-Z]\d{4}\/\d{2}))?/g;
const Q_RE = /Q\)\s*([A-Z]{4})\s*\/\s*Q([A-Z]{2})([A-Z]{2})\s*\/\s*([IVK ]*)\s*\/\s*([NBOMK ]*)\s*\/\s*([AEWK ]*)\s*\/\s*(\d{3})\s*\/\s*(\d{3})\s*\/\s*(\d{4})([NS])(\d{5})([EW])(\d{3})/;

// «2612041000» → istante UTC (ms); NaN se non è una data
export function notamTime(s) {
  const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(s || '').trim());
  if (!m) return NaN;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return NaN;
  return Date.UTC(2000 + y, mo - 1, d, h, mi);
}

// Argomento del codice NOTAM (2ª e 3ª lettera) → categoria sulla carta: P proibita, R regolamentata o riservata,
// Q pericolosa o avviso; '' = nessuna area (campi, radioaiuti, procedure: restano in elenco)
export function notamCategory(subject) {
  const s = String(subject || '').toUpperCase();
  if (s === 'RP') return 'P';
  if (['RR', 'RT', 'RA', 'RM', 'RO'].includes(s)) return 'R';
  if (s === 'RD' || s[0] === 'W' || s === 'OB') return 'Q';
  return '';
}
const SUBJECT_IT = { RP: 'zona proibita', RR: 'zona regolamentata', RT: 'zona regolamentata temporanea', RA: 'spazio riservato', RM: 'area militare', RO: 'sorvolo', RD: 'zona pericolosa', OB: 'ostacolo', WA: 'manifestazione aerea', WB: 'acrobazia', WE: 'esercitazione', WG: 'volo a vela', WJ: 'traino striscioni o bersagli', WL: 'lancio di palloni', WM: 'tiri', WP: 'lancio di paracadutisti', WU: 'aeromobili senza pilota (droni)', WV: 'volo in formazione', WZ: 'aeromodelli', MR: 'pista', FA: 'aeroporto', MX: 'via di rullaggio', NA: 'radioassistenze' };
export const subjectText = s => SUBJECT_IT[s] || (s?.[0] === 'W' ? 'avviso di attività' : s?.[0] === 'R' ? 'spazio aereo' : 'altro');

// Testo del bollettino → { notams, unread }. unread: pezzi con un identificativo ma senza riga Q leggibile.
export function parseNotams(text) {
  const src = String(text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ');
  const ids = [...src.matchAll(ID_RE)].filter(m => /Q\)/.test(src.slice(m.index, m.index + 400)) || m[4]);
  const notams = [], unread = [], cancelled = new Set();
  ids.forEach((m, k) => {
    const end = k + 1 < ids.length ? ids[k + 1].index : src.length, raw = src.slice(m.index, end).trim();
    const id = `${m[1]}${m[2]}/${m[3]}`, kind = m[4] || '';
    if (kind === 'NOTAMC') { if (m[5]) cancelled.add(m[5]); return; }
    if (kind === 'NOTAMR' && m[5]) cancelled.add(m[5]);
    const q = Q_RE.exec(raw);
    if (!q) { unread.push({ id, raw: raw.slice(0, 600) }); return; }
    const field = L => { const r = new RegExp(`(?:^|\\s)${L}\\)\\s*([\\s\\S]*?)(?=\\s[A-G]\\)\\s|$)`).exec(raw.slice(raw.indexOf('Q)') + 2)); return r ? r[1].trim() : ''; };
    const lat = (Number(q[9].slice(0, 2)) + Number(q[9].slice(2)) / 60) * (q[10] === 'S' ? -1 : 1);
    const lon = (Number(q[11].slice(0, 3)) + Number(q[11].slice(3)) / 60) * (q[12] === 'W' ? -1 : 1);
    const radiusNm = Number(q[13]);
    const cRaw = field('C'), from = notamTime(field('B').slice(0, 10)), perm = /PERM/.test(cRaw);
    const to = perm ? Infinity : notamTime(cRaw.slice(0, 10));
    const qLo = Number(q[7]), qHi = Number(q[8]);
    const lower = parseAlt(field('F')) || (qLo === 0 ? { value: 0, unit: 'FT', ref: 'GND' } : { value: qLo, unit: 'FL', ref: 'STD' });
    const upper = parseAlt(field('G')) || (qHi >= 999 ? { value: 99999, unit: 'FT', ref: 'MSL' } : { value: qHi, unit: 'FL', ref: 'STD' });
    notams.push({
      id, kind, fir: q[1], subject: q[2], condition: q[3], traffic: q[4].trim(), purpose: q[5].trim(), scope: q[6].trim(),
      lat, lon, radiusNm, wide: radiusNm >= 100, cat: notamCategory(q[2]), locations: field('A').split(/\s+/).filter(x => /^[A-Z]{4}$/.test(x)),
      from, to, perm, est: /EST/.test(cRaw), schedule: field('D'), text: field('E'), lower, upper, raw,
      ok: Number.isFinite(from) && (perm || Number.isFinite(to)) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180,
    });
  });
  return { notams: notams.filter(n => !cancelled.has(n.id)), unread };
}

// Vale (anche solo in parte) tra fromMs e toMs? Un NOTAM senza date leggibili vale sempre: prudenza.
export function notamActive(n, fromMs, toMs) {
  if (!n.ok) return true;
  return n.from <= toMs && n.to >= fromMs;
}

// NOTAM → spazio aereo (stessa forma di airspace.js) da usare in carta, profilo, controlli della rotta e avvisi in
// volo. Solo per le categorie con un'area e un raggio sotto 100 NM.
export function notamAirspace(n, source) {
  if (!n.cat || n.wide || !n.ok || !(n.radiusNm > 0)) return null;
  const ring = arcPoints([n.lon, n.lat], n.radiusNm, 0, 360, 1);
  return {
    id: `NOTAM:${n.id}`, name: `NOTAM ${n.id}`, cls: '', type: 'NOTAM', notamCat: n.cat, typeCode: null, lower: n.lower, upper: n.upper,
    rings: [ring], freqs: [], remarks: n.text, transponder: [], updatedAt: '', source, notam: n,
  };
}

// Data e ora brevi in UTC per l'elenco: «04/12 10:00Z»
export function fmtNotamTime(ms) {
  if (ms === Infinity) return 'permanente';
  if (!Number.isFinite(ms)) return '?';
  const d = new Date(ms), p = x => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}Z`;
}
