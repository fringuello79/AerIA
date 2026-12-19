// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Diario del volo (dalla 0.28.0): che cosa il programma ha detto e mostrato in volo (avvisi, posizione persa e
// ritrovata) e dove la traccia ha dei buchi. Serve al ripasso del volo: si rivede in 3D che cosa è successo e quando.
// Regole pure, verificate dai test (tests/diario.test.js). Codice di fringuello79 di Avezzano.

export const RIPETI_S = 120;     // lo stesso avviso si annota di nuovo solo se è sparito da almeno 2 minuti
export const BUCO_S = 8;         // traccia: un buco è un salto di tempo oltre 8 s fra due punti (la traccia ne ha uno ogni 5 s
                                 // o ogni 100 m, quindi conta il tempo fra punti, non il numero)
export const MAX_VOCI = 600;

// mem: Map chiave → ultimo istante (ms) in cui l'avviso c'era; events: [{ key, lvl, text }] presenti adesso.
// Restituisce le voci nuove da annotare: un avviso che compare, o che ricompare dopo RIPETI_S senza esserci stato.
export function logStep(mem, events, now) {
  const out = [];
  for (const e of events) {
    if (!e || !e.key || e.lvl === 'info') continue;
    const last = mem.get(e.key);
    if (last === undefined || now - last > RIPETI_S * 1000) out.push({ t: now, kind: e.kind || 'avviso', lvl: e.lvl, text: e.text });
    mem.set(e.key, now);
  }
  return out;
}

// Aggiunge le voci al diario e lo tiene corto (le più recenti)
export function appendLog(log, voci) {
  const L = [...(Array.isArray(log) ? log : []), ...voci];
  return L.length > MAX_VOCI ? L.slice(-MAX_VOCI) : L;
}

// Buchi della traccia: salti di tempo oltre BUCO_S fra due punti, oppure tratti di punti recuperati dalla memoria del
// modulo nativo (rec: la posizione c'era ma l'app non la riceveva). samples: [{ t, rec? }] in ordine di tempo.
export function trackGaps(samples, minS = BUCO_S) {
  const out = [];
  for (let i = 1; i < samples.length; i++) {
    const dt = (samples[i].t - samples[i - 1].t) / 1000;
    // simulazione: i punti sono a passo di tempo simulato (fino a 16× il reale), non sono buchi della posizione
    if (samples[i].src === 'sim' || samples[i - 1].src === 'sim') continue;
    if (dt > minS + 0.5 && !(samples[i].rec && samples[i - 1].rec)) out.push({ i0: i - 1, i1: i, t0: samples[i - 1].t, t1: samples[i].t, durS: Math.round(dt), kind: 'buco' });
  }
  // tratti recuperati: contigui
  let a = -1;
  for (let i = 0; i <= samples.length; i++) {
    const r = i < samples.length && samples[i].rec;
    if (r && a < 0) a = i;
    // durata: dall'ultimo punto ricevuto prima del tratto all'ultimo recuperato (il tempo in cui l'app non riceveva)
    if (!r && a >= 0) { const s0 = a > 0 ? a - 1 : a; out.push({ i0: s0, i1: i - 1, t0: samples[s0].t, t1: samples[i - 1].t, durS: Math.round((samples[i - 1].t - samples[s0].t) / 1000), kind: 'recuperato' }); a = -1; }
  }
  return out.sort((x, y) => x.t0 - y.t0);
}

// Indice del punto della traccia più vicino nel tempo (ricerca binaria; samples in ordine di tempo)
export function nearestIdx(samples, t) {
  let lo = 0, hi = samples.length - 1;
  if (hi < 0) return -1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (samples[m].t <= t) lo = m; else hi = m; }
  return Math.abs(samples[lo].t - t) <= Math.abs(samples[hi].t - t) ? lo : hi;
}

// Riproduzione: tempo del volo dopo dtMs reali alla velocità «volte»; si ferma alla fine
export function playStep(tNow, dtMs, volte, tEnd) {
  const t = tNow + dtMs * volte;
  return { t: Math.min(t, tEnd), fine: t >= tEnd };
}
