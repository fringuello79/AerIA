// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Sottovento (dalla 0.29.0): con il vento previsto in quota e il terreno, stima dove l'aria è spinta in su dal pendio
// (sopravento) e dove scende (sottovento), e controlla ogni cresta attraversata dalla rotta.
// Codice originale di fringuello79 di Avezzano.
//
// Modello, semplice e dichiarato: aria verticale forzata dal terreno al suolo w = U · ∇h (vento orizzontale per
// pendenza del terreno, lisciata su SLOPE_M). È il valore sul pendio: lontano dal pendio l'aria si muove meno, quindi
// serve solo ad avvisare, mai a promettere salita. Fuori dal modello: onde e rotori lontano dal versante, termiche,
// brezze di valle, effetto imbuto nei valichi, turbolenza in aria chiara.
//
// Soglie (componente del vento perpendicolare alla cresta, alla quota della cresta) dalle guide pubbliche sul volo in
// montagna (FAA «Tips on Mountain Flying», NWCG «Mountain Flying» parti 1 e 2): onde possibili da 15 kt, turbolenza da
// moderata a forte da 25 kt; attraversare a quota cresta + 1000 ft, + 2000 ft con vento in cresta oltre 20 kt;
// arrivando dal lato sottovento, quota presa prima e cresta a 45°. Da 30 kt volo in montagna sconsigliato agli aerei
// leggeri. Decisioni a regole: niente qui decide che un punto sia «sicuro».
import { FT, KT, degLengths, distM, bearingDeg } from './geo.js';

export const SOGLIE = { warnKt: 15, critKt: 25, forteKt: 30, margineFt: 1000, margineForteFt: 2000, ventoMargineKt: 20 };
export const SLOPE_M = 600;          // metà della base della differenza centrale: pendenza media su 1,2 km
export const RIDGE_PROM_FT = 500;    // una cresta deve stare almeno 500 ft sopra il punto più basso entro RIDGE_WIN_M su entrambi i lati
export const RIDGE_WIN_M = 4000;
export const LEE_STEPS_M = [500, 1000, 1500, 2000];   // punti del versante sottovento dove si stima la discesa
const FPM_PER_MS = FT * 60;          // da m/s a ft/min (196,85)

// Pendenza del terreno (adimensionale: metri per metro) verso est (gx) e verso nord (gy); null se manca un dato
export function slopeAt(elevM, lon, lat, sM = SLOPE_M) {
  const L = degLengths(lat), dLon = sM / L.lon, dLat = sM / L.lat;
  const e = elevM(lon + dLon, lat), w = elevM(lon - dLon, lat), n = elevM(lon, lat + dLat), s = elevM(lon, lat - dLat);
  if (![e, w, n, s].every(Number.isFinite)) return null;
  return { gx: (e - w) / (2 * sM), gy: (n - s) / (2 * sM) };
}

// Vento (direzione da cui soffia, gradi; velocità kt) → componenti verso cui soffia: u verso est, v verso nord (kt)
export function windVec(w) {
  const a = w.dir * Math.PI / 180;
  return { u: -w.kt * Math.sin(a), v: -w.kt * Math.cos(a) };
}

// Aria verticale forzata dal pendio (ft/min): positiva sale (sopravento), negativa scende (sottovento)
export function verticalAir(w, g) {
  if (!w || !g || !Number.isFinite(w.kt) || !Number.isFinite(w.dir)) return NaN;
  const { u, v } = windVec(w);
  return (u * g.gx + v * g.gy) * KT * FPM_PER_MS;
}

// Livello del versante sottovento dalla componente perpendicolare alla cresta (kt)
export function crossLevel(perpKt) {
  const k = Math.abs(perpKt);
  if (!Number.isFinite(k)) return 'off';
  return k >= SOGLIE.critKt ? 'crit' : k >= SOGLIE.warnKt ? 'warn' : 'ok';
}

// Margine consigliato sopra la cresta (ft) dal vento in cresta (velocità totale, kt)
export function crestMarginFt(windKt) {
  return Number.isFinite(windKt) && windKt > SOGLIE.ventoMargineKt ? SOGLIE.margineForteFt : SOGLIE.margineFt;
}

// Creste nel profilo del terreno lungo la rotta: samples = [{ d (m dall'inizio), t (ft) }] a passo regolare.
// Una cresta è il punto più alto di un tratto che scende di almeno promFt su entrambi i lati entro winM.
export function findRidges(samples, { promFt = RIDGE_PROM_FT, winM = RIDGE_WIN_M } = {}) {
  const S = samples.filter(q => Number.isFinite(q.d) && Number.isFinite(q.t));
  const out = [];
  for (let i = 1; i < S.length - 1; i++) {
    const q = S[i];
    let top = true, minB = Infinity, minA = Infinity;
    for (let j = i - 1; j >= 0 && q.d - S[j].d <= winM; j--) { if (S[j].t > q.t) { top = false; break; } minB = Math.min(minB, S[j].t); }
    if (!top) continue;
    for (let j = i + 1; j < S.length && S[j].d - q.d <= winM; j++) { if (S[j].t > q.t) { top = false; break; } minA = Math.min(minA, S[j].t); }
    if (!top || q.t - minB < promFt || q.t - minA < promFt) continue;
    // cime piatte: un solo punto per cresta (il primo dei punti alla stessa quota entro la finestra)
    if (out.length && q.d - out.at(-1).d <= winM) continue;
    out.push({ d: q.d, t: q.t });
  }
  return out;
}

// Analisi di ogni cresta della rotta. Funzioni fornite dall'app (così il modulo resta senza disegno e si prova da solo):
//   pointAt(d) → { lon, lat }; elevM(lon, lat) → m; windAt(lon, lat, altFt) → { kt, dir } o null;
//   altAt(d) → quota pianificata (ft) o NaN; climbFpmAt(altFt) → rateo di salita dell'aereo (ft/min) o NaN.
export function analyzeRidges({ samples, total, pointAt, elevM, windAt, altAt = () => NaN, climbFpmAt = () => NaN, opt = {} }) {
  const ridges = findRidges(samples, opt);
  return ridges.map(r => {
    const P = pointAt(r.d), dB = Math.max(0, r.d - 1000), dA = Math.min(total, r.d + 1000);
    const pB = pointAt(dB), pA = pointAt(dA), track = bearingDeg(pB, pA) * Math.PI / 180;
    // normale alla cresta, verso il lato d'uscita: dalla pendenza prima (in su verso la cresta) e dopo (in giù)
    const gB = slopeAt(elevM, pB.lon, pB.lat), gA = slopeAt(elevM, pA.lon, pA.lat);
    let nx = Math.sin(track), ny = Math.cos(track);
    if (gB && gA) {
      const x = gB.gx - gA.gx, y = gB.gy - gA.gy, m = Math.hypot(x, y);
      if (m > 0.02) { nx = x / m; ny = y / m; }
    }
    const planFt = altAt(r.d), marginFt = planFt - r.t;
    const base = { d: r.d, lon: P.lon, lat: P.lat, crestFt: Math.round(r.t), planFt, marginFt };
    const w = windAt(P.lon, P.lat, r.t);
    if (!w || !Number.isFinite(w.kt) || !Number.isFinite(w.dir)) return { ...base, level: 'off', reason: 'vento' };
    const { u, v } = windVec(w), perpKt = u * nx + v * ny;
    // perpKt > 0: il vento attraversa la cresta nel verso del volo → si arriva da sopravento, il sottovento è dopo;
    // perpKt < 0: si arriva dal lato sottovento (si vola contro vento verso la cresta)
    const fromLee = perpKt < 0, sign = fromLee ? -1 : 1;
    let sinkFpm = 0;
    for (const s of LEE_STEPS_M) {
      const d = Math.max(0, Math.min(total, r.d + sign * s)), q = pointAt(d), g = slopeAt(elevM, q.lon, q.lat);
      const wa = verticalAir(w, g);
      if (Number.isFinite(wa)) sinkFpm = Math.max(sinkFpm, -wa);
    }
    const needFt = crestMarginFt(w.kt), climbFpm = climbFpmAt(r.t), level = crossLevel(perpKt);
    return { ...base, level, windKt: w.kt, windDir: w.dir, perpKt: Math.abs(perpKt), fromLee, sinkFpm: Math.round(sinkFpm), needFt,
      lowMargin: Number.isFinite(marginFt) && marginFt < needFt,
      climbShort: fromLee && level !== 'ok' && Number.isFinite(climbFpm) && climbFpm <= sinkFpm, climbFpm };
  });
}

const nmTxt = m => (m / 1852).toFixed(1).replace('.', ',');
const r100 = ft => Math.round(ft / 100) * 100;

// La previsione vale per questo volo? tFc = ora della previsione scelta; dates = giorno (AAAA-MM-GG, ora locale) della
// previsione e del volo; '' se vale, altrimenti il motivo da dire al pilota. Una previsione di oggi non dice nulla di un
// volo di domani, e una rimasta in memoria da ore è superata.
export const FC_VECCHIA_H = 2;
export function forecastFit({ tFc, now, fcDate, flightDate }) {
  if (!Number.isFinite(tFc)) return 'mancante';
  if (flightDate && fcDate !== flightDate) return 'altro giorno';
  if (now - tFc > FC_VECCHIA_H * 3600e3) return 'superata';
  return '';
}

// Avvisi di pianificazione (stessa forma degli altri: lvl, kind, title, text, at). when = «ore 09:00 UTC» della previsione.
export function sottoventoWarnings(ridges, { when = '', unfit = '' } = {}) {
  const out = [];
  if (!ridges.length) return out;
  const src = `stima dal vento previsto${when ? ` per le ${when}` : ''} e dal terreno`;
  const missing = ridges.filter(r => r.level === 'off');
  if (missing.length) out.push({ lvl: 'info', kind: 'sottovento', title: 'Sottovento non controllato',
    text: unfit === 'altro giorno' ? `La previsione caricata non è del giorno del volo: ${ridges.length === 1 ? 'la cresta' : `le ${ridges.length} creste`} della rotta non ${ridges.length === 1 ? 'è controllata' : 'sono controllate'}. Ricontrolla il giorno del volo.`
      : unfit === 'superata' ? 'La previsione caricata è superata da più di due ore: ricaricala. Senza dato non vuol dire calma.'
      : `Vento previsto non disponibile per ${missing.length === 1 ? 'una cresta' : `${missing.length} creste`} della rotta: carica la previsione. Senza dato non vuol dire calma.` });
  const strong = ridges.filter(r => r.level !== 'off' && r.windKt >= SOGLIE.forteKt);
  if (strong.length) out.push({ lvl: 'crit', kind: 'sottovento', at: strong[0].d, title: `Vento in cresta forte: ${Math.round(Math.max(...strong.map(r => r.windKt)))} kt`,
    text: `Da ${SOGLIE.forteKt} kt in cresta il volo in montagna è sconsigliato agli aerei leggeri: forti discendenze e turbolenza sul lato sottovento (${src}).` });
  for (const r of ridges) {
    if (r.level !== 'warn' && r.level !== 'crit') continue;
    const where = `Cresta a ${nmTxt(r.d)} NM dalla partenza (${r100(r.crestFt)} ft)`;
    const parts = [`Vento da ${Math.round(r.windDir)}° a ${Math.round(r.windKt)} kt in cresta, ${Math.round(r.perpKt)} kt di traverso alla cresta: probabile aria discendente e turbolenta sul lato sottovento${r.sinkFpm >= 100 ? `, sul pendio fino a circa ${r100(r.sinkFpm)} ft/min` : ''}.`];
    if (r.fromLee) parts.push(`Arrivi dal lato sottovento: prendi la quota prima del versante e avvicinati alla cresta a 45°, così puoi virare via.`);
    else parts.push(`Dopo la cresta entri nel sottovento: tieni quota e una via di fuga verso valle.`);
    if (r.lowMargin) parts.push(`Quota pianificata ${r100(r.planFt)} ft: consigliati almeno ${r.needFt} ft sopra la cresta (${r100(r.crestFt + r.needFt)} ft).`);
    if (r.climbShort) parts.push(`Il rateo di salita dell'aereo a quella quota (${Math.round(r.climbFpm)} ft/min) non supera la discesa stimata: arriva già in quota.`);
    parts.push(`È una ${src}, non una misura.`);
    out.push({ lvl: r.level, kind: 'sottovento', at: r.d, title: `${where}: sottovento${r.lowMargin ? ', quota bassa' : ''}`, text: parts.join(' ') });
  }
  return out;
}

// Campioni del terreno lungo la rotta a passo stepM (per findRidges): route = [{ lon, lat }]
export function routeSamples(route, elevM, stepM = 200) {
  const out = [];
  let acc = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i], b = route[i + 1], L = distM(a, b), n = Math.max(1, Math.ceil(L / stepM));
    for (let s = i ? 1 : 0; s <= n; s++) {
      const t = s / n, lon = a.lon + t * (b.lon - a.lon), lat = a.lat + t * (b.lat - a.lat), m = elevM(lon, lat);
      out.push({ d: acc + t * L, t: Number.isFinite(m) ? m * FT : NaN });
    }
    acc += L;
  }
  return out;
}
