// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Controllo delle posizioni del GPS prima di usarle (0.30.1). Regole pure, verificate dai test (tests/filtrogps.test.js).
// Codice originale di fringuello79 di Avezzano.
//
// Qui non si corregge e non si smussa niente: una posizione si usa com'è oppure si scarta, e lo scarto finisce nel
// registro del GPS con il motivo. Si scarta ciò che è vecchio, impreciso o impossibile rispetto alla posizione prima. Un
// salto confermato dalle posizioni successive si accetta sempre: il programma non resta mai fermo su un punto superato.
import { distM } from './geo.js';

export const F = {
  etaMaxMs: 5000,       // più vecchia di 5 s: non è la posizione di adesso
  precMaxM: 100,        // incertezza dichiarata oltre 100 m
  velMaxMs: 300 / 3.6,  // senza velocità dal GPS: spostamento oltre 300 km/h impossibile per questi aerei
  margineM: 15,         // scarto ammesso dal punto previsto con velocità e rotta, oltre alla precisione…
  accMs2: 6,            // …e a virate e cambi di velocità (6 m/s²: virata di circa 30°)
  salitaMs: 15,         // salita o discesa massima (circa 3000 ft/min)…
  margineQuotaM: 10,    // …più 10 m e la precisione della quota
  pausaMs: 10000,       // dopo 10 s senza posizioni si ricomincia da capo, come all'avvio
  confermaMs: 8000,     // la prima posizione vale per la traccia se la seconda arriva entro 8 s ed è coerente
  conferme: 3,          // posizioni coerenti fra loro che confermano un salto
};
export const MOTIVI = {
  'non-valida': 'coordinate non valide', vecchia: 'posizione vecchia', imprecisa: 'posizione imprecisa',
  salto: 'salto impossibile', 'non-confermata': 'prima posizione non confermata', quota: 'quota: salto impossibile',
};

// iPhone, iPad e Mac danno la quota già sul livello del mare; Android e gli altri browser quella sull'ellissoide WGS84
// (norma W3C). Togliere a tutti l'ondulazione del geoide abbassava la quota di circa 50 m sugli apparecchi Apple.
export const quotaGiaSulMare = ua => /iPhone|iPad|iPod|Macintosh/.test(String(ua || ''));
export function quotaMareM(altM, geoideM, giaSulMare) {
  if (!Number.isFinite(altM)) return NaN;
  return giaSulMare ? altM : altM - (Number.isFinite(geoideM) ? geoideM : 0);
}

const vett = p => {
  if (!Number.isFinite(p.v) || p.v < 0) return null;
  if (Number.isFinite(p.rot)) return [p.v * Math.sin(p.rot * Math.PI / 180), p.v * Math.cos(p.rot * Math.PI / 180)];
  return p.v < 3 ? [0, 0] : null;
};
const pos = n => (Number.isFinite(n) && n > 0 ? n : 0);

// b può venire dopo a? Con velocità e rotta del GPS si confronta col punto previsto, altrimenti con la velocità massima
export function coerente(a, b) {
  const dt = (b.t - a.t) / 1000;
  if (!(dt > 0)) return false;
  const va = vett(a), vb = vett(b), prec = (pos(a.prec) + pos(b.prec)) / 2;
  if (!va || !vb) return distM(a, b) <= F.velMaxMs * dt + prec;
  const est = distM(a, { lat: a.lat, lon: b.lon }) * Math.sign(b.lon - a.lon), nord = distM(a, { lat: b.lat, lon: a.lon }) * Math.sign(b.lat - a.lat);
  return Math.hypot(est - (va[0] + vb[0]) / 2 * dt, nord - (va[1] + vb[1]) / 2 * dt) <= F.margineM + prec + F.accMs2 * dt * dt / 2;
}
export function quotaCoerente(a, b) {
  if (!Number.isFinite(a.altM) || !Number.isFinite(b.altM)) return true;
  return Math.abs(b.altM - a.altM) <= F.salitaMs * Math.max(0, (b.t - a.t) / 1000) + F.margineQuotaM + Math.max(pos(a.precAlt), pos(b.precAlt));
}

export const nuovoFiltro = () => ({ buona: null, attesa: null, rade: 0, cand: [], ritardo: null, scarti: [], quota: null, quote: [] });

// p: { t (ora della posizione, ms), lat, lon, altM, prec, precAlt, v (m/s), rot (gradi), rete }; adesso: ora del dispositivo.
// Restituisce { usa, quota, stato, motivo, superata }:
//  usa: la posizione si può usare per navigare; quota: si può usare la sua quota;
//  stato: 'rete' | 'attesa' (nella traccia solo se la prossima la conferma) | 'confermata' | 'normale' | 'spostata'
//         (salto confermato: la traccia apre un nuovo tratto); superata: posizione in attesa che non è stata confermata.
export function valuta(S, p, adesso) {
  const no = motivo => ({ usa: false, quota: false, motivo });
  if (!p || !Number.isFinite(p.t) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) return no('non-valida');
  if (p.rete) return { usa: true, quota: true, stato: 'rete' };   // posizione dalla rete: già segnalata a parte, mai nella traccia
  const rit = adesso - p.t, prima = S.buona || S.attesa;
  if ((prima && p.t <= prima.t) || rit - (S.ritardo ?? 0) > F.etaMaxMs) {
    // l'orologio del dispositivo può essere sbagliato: tre scarti di fila che avanzano al suo passo sono posizioni fresche
    const u = S.scarti.at(-1);
    if (u && !(p.t > u.t && Math.abs((p.t - u.t) - (adesso - u.adesso)) < 1500)) S.scarti = [];
    S.scarti.push({ t: p.t, adesso });
    if (S.scarti.length < F.conferme) return no('vecchia');
    Object.assign(S, nuovoFiltro(), { ritardo: rit });
  }
  S.scarti = [];
  if (p.prec > F.precMaxM) return no('imprecisa');
  S.ritardo = S.ritardo === null ? rit : Math.min(S.ritardo, rit);
  if (S.buona && p.t - S.buona.t > F.pausaMs) Object.assign(S, { buona: null, attesa: null, rade: 0, cand: [], quota: null, quote: [] });

  if (!S.buona) {
    const a = S.attesa;
    if (a && coerente(a, p) && quotaCoerente(a, p)) {
      S.rade++;
      if (p.t - a.t <= F.confermaMs || S.rade >= F.conferme) {   // un ricevitore lento (una posizione ogni tanto) si accetta alla terza
        Object.assign(S, { buona: p, attesa: null, rade: 0, quota: Number.isFinite(p.altM) ? p : a, quote: [] });
        return { usa: true, quota: true, stato: 'confermata' };
      }
    } else S.rade = 0;
    S.attesa = p;
    return { usa: true, quota: true, stato: 'attesa', superata: a };
  }

  let stato = 'normale';
  if (coerente(S.buona, p)) S.cand = [];
  else {
    const c = S.cand.at(-1);
    S.cand = c && coerente(c, p) ? [...S.cand, p] : [p];
    if (S.cand.length < F.conferme) return no('salto');
    stato = 'spostata'; S.cand = []; S.quota = null; S.quote = [];
  }
  S.buona = p;
  return { usa: true, quota: quotaBuona(S, p), stato };
}
// la quota ha la sua storia: può essere sbagliata anche con la posizione giusta
function quotaBuona(S, p) {
  if (!Number.isFinite(p.altM)) return false;
  if (!S.quota || quotaCoerente(S.quota, p)) { S.quota = p; S.quote = []; return true; }
  const c = S.quote.at(-1);
  S.quote = c && quotaCoerente(c, p) ? [...S.quote, p] : [p];
  if (S.quote.length < F.conferme) return false;
  S.quota = p; S.quote = [];
  return true;
}
