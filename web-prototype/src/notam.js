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

const ID_RE = /\b([A-Z])(\d{4})\/(\d{2})\b(?:[ \t]*(NOTAM[NRC])(?:[ \t]+([A-Z]\d{4}\/\d{2}))?)?/g;
const Q_RE = /Q\)\s*([A-Z]{4})\s*\/\s*Q([A-Z]{2})([A-Z]{2})\s*\/\s*([IVK ]*)\s*\/\s*([NBOMK ]*)\s*\/\s*([AEWK ]*)\s*\/\s*(\d{3})\s*\/\s*(\d{3})\s*\/\s*(\d{4})([NS])\s*(\d{5})([EW])\s*(\d{3})/;
// Limite verticale dei campi F) e G): solo le forme previste (SFC, GND, UNL, FL095, 4500FT AMSL, 300M AGL)
const ALT = String.raw`(SFC|GND|UNL|FL\s?\d{2,3}|\d{1,5}\s?(?:FT|M)(?:\s?(?:AMSL|AGL|MSL|SFC|GND))?)`;
const FG_RE = new RegExp(String.raw`(?:^|\s)F\)\s*${ALT}\s*G\)\s*${ALT}`, 'g');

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
// Nome breve per carta, avvisi e voce: «NOTAM X1234/26 paracadutisti»
const SUBJECT_SHORT = { RP: 'zona proibita', RR: 'zona regolamentata', RT: 'zona temporanea', RA: 'spazio riservato', RM: 'area militare', RO: 'sorvolo vietato o limitato', RD: 'zona pericolosa', OB: 'ostacolo', WA: 'manifestazione aerea', WB: 'acrobazia', WE: 'esercitazione', WG: 'alianti', WJ: 'traino', WL: 'palloni', WM: 'tiri', WP: 'paracadutisti', WU: 'droni', WV: 'formazione', WZ: 'aeromodelli' };
export const subjectShort = s => SUBJECT_SHORT[s] || (s?.[0] === 'W' ? 'avviso' : 'zona');
export const subjectText = s => SUBJECT_IT[s] || (s?.[0] === 'W' ? 'avviso di attività' : s?.[0] === 'R' ? 'spazio aereo' : 'altro');

// Campi del NOTAM dopo la riga Q, nell'ordine fisso A) B) C) D) E) F) G). Il testo E) è libero e può contenere elenchi
// «A) … B) …»: per questo E) arriva fino alla coppia F) G) finale (o alla fine), e F) e G) valgono solo nelle forme
// previste. Così un elenco nel testo o una coda di pagina non cambiano mai limiti e testo.
function notamFields(rest) {
  const a = /(?:^|\s)A\)\s*([A-Z0-9 ]*?)\s*(?=B\)|C\)|D\)|E\)|$)/.exec(rest);
  const b = /(?:^|\s)B\)\s*(\d{10}|[A-Z]{3})/.exec(rest);
  const c = /(?:^|\s)C\)\s*(\d{10})?\s*(EST|PERM|[A-Z]{3})?/.exec(rest.slice(b ? b.index + b[0].length : 0));
  const head = (b ? b.index + b[0].length : 0) + (c ? c.index + c[0].length : 0);
  const e = /(?:^|\s)E\)\s*/.exec(rest.slice(head)), eAt = e ? head + e.index + e[0].length : -1;
  const d = e && /(?:^|\s)D\)\s*([\s\S]*)$/.exec(rest.slice(head, head + e.index));
  let fg = null;
  if (eAt >= 0) for (const m of rest.slice(eAt).matchAll(FG_RE)) fg = m;
  const text = eAt < 0 ? '' : rest.slice(eAt, fg ? eAt + fg.index : undefined).trim();
  return { A: a ? a[1].trim() : '', B: b ? b[1] : '', C: c ? (c[1] || '') : '', cFlag: c ? (c[2] || '') : '', D: d ? d[1].trim() : '', E: text, F: fg ? fg[1] : '', G: fg ? fg[2] : '' };
}

// Testo del bollettino → { notams, unread }. unread: NOTAM riconosciuti ma senza riga Q leggibile (da leggere a mano).
// Un identificativo è l'inizio di un NOTAM se ha la parola NOTAMN/R/C, oppure è seguito subito dalla riga Q, oppure
// sta a inizio riga ed è seguito dai campi A), B) o E). I riferimenti ad altri NOTAM dentro il testo non contano.
export function parseNotams(text) {
  const src = String(text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ');
  const all = [...src.matchAll(ID_RE)];
  const ids = all.filter((m, k) => {
    if (m[4]) return true;
    const after = src.slice(m.index + m[0].length, k + 1 < all.length ? all[k + 1].index : src.length);
    if (/^[^)]{0,60}Q\)/.test(after)) return true;
    const lineStart = /(^|\n)[ (]*$/.test(src.slice(Math.max(0, m.index - 4), m.index));
    return lineStart && /(?:^|\s)[ABE]\)/.test(after.slice(0, 300));
  });
  const notams = [], unread = [], cancelled = new Set();
  ids.forEach((m, k) => {
    const end = k + 1 < ids.length ? ids[k + 1].index : src.length, raw = src.slice(m.index, end).trim();
    const id = `${m[1]}${m[2]}/${m[3]}`, kind = m[4] || '';
    if (kind === 'NOTAMC') { if (m[5]) cancelled.add(m[5]); return; }
    if (kind === 'NOTAMR' && m[5]) cancelled.add(m[5]);
    const q = Q_RE.exec(raw);
    if (!q) { unread.push({ id, raw: raw.slice(0, 1500) }); return; }
    const f = notamFields(raw.slice(q.index + q[0].length));
    const lat = (Number(q[9].slice(0, 2)) + Number(q[9].slice(2)) / 60) * (q[10] === 'S' ? -1 : 1);
    const lon = (Number(q[11].slice(0, 3)) + Number(q[11].slice(3)) / 60) * (q[12] === 'W' ? -1 : 1);
    const radiusNm = Number(q[13]);
    const from = notamTime(f.B), perm = f.cFlag === 'PERM', to = perm ? Infinity : notamTime(f.C);
    const qLo = Number(q[7]), qHi = Number(q[8]);
    const lower = (f.F && parseAlt(f.F)) || (qLo === 0 ? { value: 0, unit: 'FT', ref: 'GND' } : { value: qLo, unit: 'FL', ref: 'STD' });
    const upper = (f.G && parseAlt(f.G)) || (qHi >= 999 ? { value: 99999, unit: 'FT', ref: 'MSL' } : { value: qHi, unit: 'FL', ref: 'STD' });
    const geoOk = Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && Number(q[9].slice(2)) < 60 && Number(q[11].slice(3)) < 60;
    const timeOk = Number.isFinite(from) && (perm || Number.isFinite(to)) && (perm || to >= from);
    notams.push({
      id, kind, fir: q[1], subject: q[2], condition: q[3], traffic: q[4].trim(), purpose: q[5].trim(), scope: q[6].trim(),
      lat, lon, radiusNm, wide: radiusNm >= 100, cat: notamCategory(q[2]), locations: f.A.split(/\s+/).filter(x => /^[A-Z]{4}$/.test(x)),
      from, to, perm, est: f.cFlag === 'EST', schedule: f.D, text: f.E, lower, upper, raw, geoOk, timeOk, ok: geoOk && timeOk,
    });
  });
  return { notams: notams.filter(n => !cancelled.has(n.id)), unread };
}

// Vale (anche solo in parte) tra fromMs e toMs? Un NOTAM senza date leggibili vale sempre: prudenza.
export function notamActive(n, fromMs, toMs) {
  if (!n.timeOk) return true;
  return n.from <= toMs && n.to >= fromMs;
}

// NOTAM → spazio aereo (stessa forma di airspace.js) da usare in carta, profilo, controlli della rotta e avvisi in
// volo. Solo per le categorie con un'area e un raggio sotto 100 NM. Le date non leggibili non tolgono l'area: vale sempre.
export function notamAirspace(n, source) {
  if (!n.cat || n.wide || !n.geoOk || !(n.radiusNm > 0)) return null;
  const ring = arcPoints([n.lon, n.lat], n.radiusNm, 0, 360, 1);
  return {
    id: `NOTAM:${n.id}`, name: `NOTAM ${n.id} ${subjectShort(n.subject)}`, cls: '', type: 'NOTAM', notamCat: n.cat, typeCode: null, lower: n.lower, upper: n.upper,
    // a voce il codice letto cifra per cifra non serve e copre l'essenziale: si dice solo «NOTAM» e di che cosa si tratta
    spoken: `NOTAM, ${subjectShort(n.subject)},`, rings: [ring], freqs: [], remarks: n.text, transponder: [], updatedAt: '', source, notam: n,
  };
}

// Data e ora brevi in UTC per l'elenco: «04/12 10:00Z»
export function fmtNotamTime(ms) {
  if (ms === Infinity) return 'permanente';
  if (!Number.isFinite(ms)) return '?';
  const d = new Date(ms), p = x => String(x).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}Z`;
}
