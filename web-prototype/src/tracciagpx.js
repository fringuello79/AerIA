// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Traccia del volo (0.30.1): salvataggio di ogni punto, ripresa dopo una chiusura, file GPX a tratti, registro del GPS.
// Regole pure, verificate dai test (tests/tracciagpx.test.js). Codice originale di fringuello79 di Avezzano.
import { FT } from './geo.js';
import { MOTIVI } from './filtrogps.js';

export const PAUSA_TRATTO_MS = 15000;      // oltre 15 s senza punti il GPX apre un nuovo tratto: nessuna linea inventata
export const RIPRENDI_MS = 3 * 3600e3;     // riaprendo l'app entro 3 ore dall'ultimo punto la traccia continua
export const LS_TRACCIA = 'airplanning.traccia', LS_CODA = 'airplanning.traccia.coda';
const OGNI = 60, MAX = 20000;

const leggi = (ls, k) => { try { const v = JSON.parse(ls.getItem(k)); return Array.isArray(v) ? v.filter(p => p && Number.isFinite(p.t) && Number.isFinite(p.lat) && Number.isFinite(p.lon)) : []; } catch { return []; } };
export function leggiTraccia(ls) {
  const T = leggi(ls, LS_TRACCIA), fine = T.length ? T.at(-1).t : -Infinity;
  return [...T, ...leggi(ls, LS_CODA).filter(p => p.t > fine)];
}
export const vero = p => p.src !== 'sim' && p.src !== 'prova';   // posizione vera, non simulata
// si riprendono solo le posizioni vere in fondo alla traccia: una simulazione non si mescola con un volo
export function tracciaDaRiprendere(T, adesso) {
  if (!T.length || Math.abs(adesso - T.at(-1).t) > RIPRENDI_MS) return [];
  let i = T.length;
  while (i > 0 && vero(T[i - 1])) i--;
  return T.slice(i);
}

// GPS riavviato con una traccia vera in memoria. Entro 10 minuti dall'ultimo punto si continua senza chiedere (app chiusa
// e riaperta in volo); oltre si chiede al pilota se continuare o cominciarne una nuova, e intanto si continua.
export const CHIEDI_DOPO_MS = 10 * 60e3;
export function domandaTraccia(T, adesso) {
  const u = T.at(-1);
  if (!u || !vero(u) || adesso - u.t <= CHIEDI_DOPO_MS) return null;
  return { punti: T.length, dalle: T[0].t, alle: u.t };
}
// «Nuova traccia»: restano i punti arrivati dopo la domanda (n = punti che c'erano quando è stata fatta)
export const tracciaNuova = (T, n) => T.slice(Math.max(0, Math.min(n, T.length)));

// Salva subito l'ultimo punto riscrivendo solo la «coda»; ogni 60 punti (o con tutto = true) l'intera traccia.
// Lancia l'errore del dispositivo se la memoria è piena: lo dice chi chiama.
export function salvaTraccia(ls, stato, T, tutto = false) {
  if (tutto || !(stato.base <= T.length) || T.length - stato.base >= OGNI) {
    try {
      ls.setItem(LS_TRACCIA, JSON.stringify(T.slice(-MAX)));
      stato.base = T.length;
      ls.setItem(LS_CODA, '[]');
      return;
    } catch { /* memoria quasi piena: può bastare per la sola coda */ }
  }
  ls.setItem(LS_CODA, JSON.stringify(T.slice(stato.base || 0)));
}

// Tratti: uno nuovo dopo una pausa o dopo uno spostamento confermato (punto con «nuovo»)
export function tratti(T) {
  const out = [];
  for (const [i, p] of T.entries()) {
    if (!i || p.nuovo || p.t - T[i - 1].t > PAUSA_TRATTO_MS) out.push([]);
    out.at(-1).push(p);
  }
  return out;
}
const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function gpxTraccia(T, { versione, autore }) {
  const pt = p => {
    const e = [['speed', p.v, 1], ['course', p.rot, 1], ['accuracy', p.prec, 1], ['verticalAccuracy', p.precAlt, 1]].filter(q => Number.isFinite(q[1]));
    return `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${Number.isFinite(p.altFt) ? `<ele>${(p.altFt / FT).toFixed(1)}</ele>` : ''}<time>${new Date(p.t).toISOString()}</time>`
      + `${e.length ? `<extensions>${e.map(([k, v, n]) => `<aeria:${k}>${v.toFixed(n)}</aeria:${k}>`).join('')}</extensions>` : ''}</trkpt>`;
  };
  // aeria: velocità in m/s, rotta vera in gradi, precisione orizzontale e verticale in metri
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="AerIA VFR ${x(versione)}" xmlns="http://www.topografix.com/GPX/1/1" xmlns:aeria="https://fringuello79.github.io/AerIA/gpx/1">\n<metadata><author><name>${x(autore)}</name></author></metadata>\n<trk><name>Volo ${new Date(T[0].t).toISOString().slice(0, 16).replace('T', ' ')} UTC</name>\n`
    + tratti(T).map(s => `<trkseg>\n${s.map(pt).join('\n')}\n</trkseg>`).join('\n') + '\n</trk>\n</gpx>\n';
}

// ---- registro del GPS: che cosa è successo e quando, separato dalla traccia
export const LS_REGISTRO = 'airplanning.registrogps', MAX_REGISTRO = 1500;
// e: { t, tipo, motivo?, p? (posizione scartata), durataS?, nota? }
export function annota(R, e) { R.push(e); if (R.length > MAX_REGISTRO) R.splice(0, R.length - MAX_REGISTRO); return R; }
export const EVENTI = {
  avvio: 'GPS avviato', fermo: 'GPS fermato', perso: 'GPS perso', ripreso: 'GPS ripreso', secondo: 'app in secondo piano o schermo spento',
  primo: 'app di nuovo davanti', scarto: 'posizione scartata', quota: 'quota scartata', spostata: 'salto confermato: nuovo tratto',
  recuperati: 'punti recuperati dal ricevitore', nota: 'nota', ripresa: 'traccia ripresa dopo la chiusura dell’app',
};
export function csvRegistro(R, versione, ua = '') {
  const c = v => (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? '' : /[";\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const n = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '');
  return `# AerIA VFR ${versione}; registro del GPS; orari UTC; ${String(ua).replace(/[;\n]/g, ',')}\nora;evento;motivo;durata_s;ora_posizione;lat;lon;quota_m;precisione_m;precisione_quota_m;velocita_ms;rotta;nota\n`
    + R.map(e => [new Date(e.t).toISOString(), EVENTI[e.tipo] || e.tipo, MOTIVI[e.motivo] || e.motivo || '', n(e.durataS, 1),
      ...(e.p ? [Number.isFinite(e.p.t) ? new Date(e.p.t).toISOString() : '', n(e.p.lat, 6), n(e.p.lon, 6), n(e.p.altM, 1), n(e.p.prec, 1), n(e.p.precAlt, 1), n(e.p.v, 1), n(e.p.rot, 0)] : ['', '', '', '', '', '', '', '']), e.nota || ''].map(c).join(';')).join('\n') + '\n';
}
