// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Rotte salvate e ripresa dopo una chiusura (dalla 0.30.0). Regole pure, senza disegno; i dati restano sul dispositivo.
// Fino alla 0.29.0 chiudendo l'app la rotta andava persa, anche in volo. Codice originale di fringuello79 di Avezzano.

const num = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
// Punti letti dalla memoria: si tengono solo i campi noti e sensati. null se non è una rotta (meno di minPunti punti).
export function pulisciRotta(pts, minPunti = 2) {
  if (!Array.isArray(pts) || pts.length < minPunti || pts.length > 200) return null;
  const out = [];
  for (const [i, p] of pts.entries()) {
    if (!p || !num(p.lon, -180, 180) || !num(p.lat, -90, 90)) return null;
    out.push({ lon: p.lon, lat: p.lat, name: String(p.name ?? '').slice(0, 60) || `P${i + 1}`,
      ...(num(p.altFt, 1, 30000) ? { altFt: p.altFt } : {}), ...(p.airborne === true && i === 0 ? { airborne: true } : {}),
      ...(p.land === true && i > 0 && i < pts.length - 1 ? { land: true, ...(num(p.stopMin, 0, 600) ? { stopMin: p.stopMin } : {}) } : {}) });
  }
  return out;
}
export const firmaRotta = pts => pts.map(p => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`).join(';');
export const nomeRotta = pts => `${pts[0].name} – ${pts.at(-1).name}`;

// Elenco delle rotte: { id, nome, route, cruiseFt, t, fissa }. «fissa» = salvata dal pilota; le altre sono le ultime
// volate, aggiunte da sole al decollo. La stessa rotta non compare due volte: torna in cima e resta fissa se lo era.
export const MAX_RECENTI = 8, MAX_FISSE = 60;
export function aggiungiRotta(lista, { route, cruiseFt, t, nome, fissa = false }) {
  const r = pulisciRotta(route); if (!r) return lista;
  const f = firmaRotta(r), old = lista.find(x => firmaRotta(x.route) === f);
  const v = { id: old?.id || `r${t}`, nome: String(nome || (old?.fissa ? old.nome : '') || nomeRotta(r)).slice(0, 60), route: r, cruiseFt: num(cruiseFt, 0, 30000) ? cruiseFt : null, t, fissa: fissa || !!old?.fissa };
  return ordina([v, ...lista.filter(x => x !== old)]);
}
function ordina(l) {
  const s = [...l].sort((a, b) => b.t - a.t);
  return [...s.filter(x => x.fissa).slice(0, MAX_FISSE), ...s.filter(x => !x.fissa).slice(0, MAX_RECENTI)];
}
export function pulisciElenco(v) {
  if (!Array.isArray(v)) return [];
  return ordina(v.map(x => { const r = pulisciRotta(x?.route); return r && num(x.t, 0, 1e14) ? { id: String(x.id || `r${x.t}`), nome: String(x.nome || nomeRotta(r)).slice(0, 60), route: r, cruiseFt: num(x.cruiseFt, 0, 30000) ? x.cruiseFt : null, t: x.t, fissa: x.fissa === true } : null; }).filter(Boolean));
}

// Rotta al contrario. La quota scritta su un punto è quella del tratto che comincia lì: al ritorno lo stesso tratto
// comincia dall'altro capo, quindi la quota si sposta sull'altro punto. Le soste restano dove sono.
export function invertiRotta(pts) {
  const n = pts.length;
  return pulisciRotta(pts.map((_, k) => {
    const p = pts[n - 1 - k], leg = pts[n - 2 - k];
    return { ...p, airborne: false, altFt: null, ...(leg && num(leg.altFt, 1, 30000) ? { altFt: leg.altFt } : {}) };
  }), 1) || pts;
}

// ---------------------------------------------------------------- ripresa dopo una chiusura
// Quello che serve per ricominciare da dove si era: rotta, crociera, «diretto», volo in corso. Il volo riprende (GPS
// acceso, vista «Volo», avvisi attivi) solo se l'ultima posizione ha meno di 20 minuti; il QNH vale un'ora, il «diretto»
// solo col volo. Tutto il resto torna ai valori normali: meglio un dato mancante che uno vecchio.
export const VOLO_MIN = 20, QNH_MIN = 60;
export function daRiprendere(s, now) {
  if (!s || typeof s !== 'object') return null;
  const eta = (now - s.t) / 60000;
  if (!Number.isFinite(eta) || eta < 0) return null;
  const route = pulisciRotta(s.route, 1), volo = s.gps === true && eta <= VOLO_MIN;
  const out = { route: route || [], cruiseFt: num(s.cruiseFt, 0, 30000) ? s.cruiseFt : null, qnh: num(s.qnh, 940, 1060) && (now - s.qnhT) / 60000 <= QNH_MIN && s.qnhT <= now ? s.qnh : null, qnhT: s.qnhT, volo, inVolo: false, direct: null };
  if (volo) {
    out.inVolo = s.inVolo === true && num(s.takeoffAt, now - 24 * 3600e3, now);
    if (out.inVolo) { out.takeoffAt = s.takeoffAt; out.fuelL = num(s.fuelL, 0, 2000) ? s.fuelL : NaN; out.ato = Array.isArray(s.ato) ? s.ato.map(x => (num(x, 0, now) ? x : undefined)) : null; out.leg = Number.isInteger(s.leg) && s.leg >= 0 ? s.leg : null; }
    const d = s.direct;
    if (d && num(d.lon, -180, 180) && num(d.lat, -90, 90) && num(d.elevM, -500, 9000)) out.direct = { id: d.id ?? null, lon: d.lon, lat: d.lat, elevM: d.elevM, name: String(d.name || 'punto scelto').slice(0, 60) };
  }
  return out.route.length || out.volo || out.qnh !== null ? out : null;
}
