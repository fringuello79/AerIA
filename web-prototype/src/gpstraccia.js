// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// GPS in volo (dalla 0.27.0): posizioni recuperate dalla memoria del modulo nativo e cause delle interruzioni.
// Regole pure, verificate dai test (tests/gpstraccia.test.js). Codice di fringuello79 di Avezzano.
//
// Perché: Ale ha visto in volo la posizione «andare e venire». Le cause possibili sono due e vanno distinte con i
// numeri: il ricevitore perde i satelliti (tablet coperto, lontano dal parabrezza, caldo) oppure Android sospende la
// posizione all'app (schermo spento, altra app davanti). Il modulo nativo registra ogni pausa oltre 3 s con i
// satelliti prima e durante, se l'app era in primo piano e lo stato termico; qui la si spiega al pilota.

export const TRACK_MIN_S = 5, TRACK_MIN_M = 100;   // stessa regola della traccia in app.js: un punto ogni 5 s o 100 m
export const PREC_MAX_M = 100;                      // oltre 100 m di incertezza la posizione non entra nella traccia
export const SAT_MIN = 4;                           // sotto 4 satelliti usati il GPS non calcola una posizione 3D
export const THERMAL_SEVERE = 3;                    // PowerManager: 3 = SEVERE, il sistema rallenta per il calore

const R = 6371008.8, rad = Math.PI / 180;
const distM = (a, b) => {
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

// rows: righe del modulo nativo [tempo ms, lat, lon, alt ellissoide m | null, prec m | null, vel m/s | null, rotta | null]
// last: ultimo punto della traccia { t, lat, lon } o null; altFt(lon, lat, altM) → quota in ft (o NaN).
// Restituisce i punti da aggiungere alla traccia, in ordine di tempo, diradati come la traccia normale e segnati
// «recuperato». Righe guaste (coordinate non valide, tempo non crescente) scartate.
export function backlogPoints(last, rows, altFt = () => NaN) {
  const out = [];
  let prev = last && Number.isFinite(last.t) ? last : null;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(r) || r.length < 3) continue;
    const [t, lat, lon, alt] = r;
    if (!Number.isFinite(t) || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    if (Number.isFinite(r[4]) && r[4] > PREC_MAX_M) continue;   // imprecisa: come nel controllo dal vivo (0.30.1)
    if (prev && t <= prev.t) continue;
    const p = { lon, lat, t };
    if (prev && t - prev.t < TRACK_MIN_S * 1000 && distM(prev, p) < TRACK_MIN_M) continue;
    const a = altFt(lon, lat, Number.isFinite(alt) ? alt : NaN);
    out.push({ lon, lat, altFt: Number.isFinite(a) ? Math.round(a) : null, t, src: 'gps', rec: true });
    prev = p;
  }
  return out;
}

// Inserisce i punti recuperati nella traccia (in ordine di tempo, senza doppioni). Restituisce la nuova traccia.
export function mergeTrack(track, pts) {
  if (!pts.length) return track;
  const seen = new Set(track.map(p => p.t));
  return [...track, ...pts.filter(p => !seen.has(p.t))].sort((a, b) => a.t - b.t);
}

// Una interruzione del modulo nativo → cause probabili, dalla più certa. g: { durataS, usatiPrima, usatiMin,
// secondoPiano, termico }. usatiMin = -1 se durante la pausa non è arrivato lo stato dei satelliti.
export function gapCauses(g) {
  if (!g) return [];
  const c = [];
  if (g.secondoPiano) c.push('secondo-piano');
  if ((Number.isFinite(g.usatiMin) && g.usatiMin >= 0 && g.usatiMin < SAT_MIN) || (Number.isFinite(g.usatiPrima) && g.usatiPrima < SAT_MIN)) c.push('segnale');
  if (Number.isFinite(g.termico) && g.termico >= THERMAL_SEVERE) c.push('calore');
  if (!c.length) c.push('sconosciuta');
  return c;
}

export const CAUSE_TEXT = {
  'secondo-piano': 'app in secondo piano o schermo spento',
  segnale: 'satelliti persi (segnale)',
  calore: 'tablet surriscaldato',
  sconosciuta: 'satelliti sufficienti, pausa del ricevitore',
};
export const CAUSE_ADVICE = {
  'secondo-piano': 'Con il servizio «GPS attivo» (notifica) non dovrebbe più succedere: se la notifica manca, consenti le notifiche ad AerIA.',
  segnale: 'Il tablet deve vedere il cielo: vicino al parabrezza o alla capottina, non sotto il cruscotto né sulle gambe coperto dal corpo. La «Prova del GPS» (Impostazioni → Diagnosi) dice se è la posizione o il tablet.',
  calore: 'Il tablet si è scaldato: al sole del parabrezza il ricevitore e il programma rallentano. Riparalo dal sole diretto.',
  sconosciuta: 'Il ricevitore aveva satelliti ma non ha dato la posizione: se si ripete spesso, fai la «Prova del GPS» (Impostazioni → Diagnosi) all’aperto; se è scarsa anche lì, serve un GPS esterno via Bluetooth.',
};

// Riassunto per la diagnosi e per il pilota. st: stato del modulo nativo (nInterruzioni, interruzioneMaxS, interruzioni).
export function gapSummary(st) {
  if (!st || !Number.isFinite(st.nInterruzioni)) return null;
  const n = st.nInterruzioni, list = Array.isArray(st.interruzioni) ? st.interruzioni : [];
  if (!n) return { n: 0, text: 'Nessuna interruzione del GPS oltre 3 s.', causes: {} };
  const causes = {};
  for (const g of list) for (const k of gapCauses(g)) causes[k] = (causes[k] || 0) + 1;
  const max = Number.isFinite(st.interruzioneMaxS) ? st.interruzioneMaxS : Math.max(0, ...list.map(g => g.durataS || 0));
  const parts = Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${CAUSE_TEXT[k]}`);
  const main = Object.entries(causes).sort((a, b) => b[1] - a[1])[0]?.[0];
  const fmt = x => String(Math.round(x * 10) / 10).replace('.', ',');
  return {
    n, max, causes, main,
    text: `${n} ${n === 1 ? 'interruzione' : 'interruzioni'} del GPS oltre 3 s (la più lunga ${fmt(max)} s)`
      + (list.length ? `: ${parts.join(', ')}${list.length < n ? ` (cause delle ultime ${list.length})` : ''}.` : '.'),
    advice: main ? CAUSE_ADVICE[main] : '',
  };
}
