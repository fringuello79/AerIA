// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Pianificazione guidata (0.31.0): regole della bozza, senza disegno. Una domanda per volta: da dove parti, dove arrivi,
// dove passi (sopra, con sosta, tocca e riparti). Alla fine la bozza diventa una rotta come le altre: «tocca e riparti»
// è uno scalo con sosta di zero minuti. Nessun calcolo nuovo: quote, tempi e avvisi restano quelli del programma.
// Codice originale di fringuello79 di Avezzano.
import { distM } from './geo.js';

export const PASSI = ['partenza', 'arrivo', 'tappe', 'riepilogo'];
export const TIPI = { passo: 'Ci passo sopra', fermo: 'Atterro e mi fermo', tocco: 'Tocco e riparto' };
export const SOSTE = [10, 20, 30, 45, 60, 90, 120, 180, 240], SOSTA = 30, MAX_TAPPE = 30;
export const VICINI_M = 300;   // due punti di fila più vicini di così sono lo stesso posto

export const bozzaNuova = () => ({ passo: 'partenza', partenza: null, arrivo: null, tappe: [], decollo: true });

const num = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
const punto = p => (p && num(p.lon, -180, 180) && num(p.lat, -90, 90)
  ? { lon: p.lon, lat: p.lat, name: String(p.name || 'Punto').slice(0, 60), che: String(p.che || '').slice(0, 120), campo: p.campo === true } : null);
// Bozza letta dalla memoria: si tiene solo ciò che ha senso, e non si riparte mai più avanti di quanto è compilato
export function pulisciBozza(v) {
  const b = bozzaNuova();
  if (!v || typeof v !== 'object') return b;
  b.partenza = punto(v.partenza); b.arrivo = punto(v.arrivo); b.decollo = v.decollo !== false;
  b.tappe = (Array.isArray(v.tappe) ? v.tappe : []).slice(0, MAX_TAPPE).map(t => { const p = punto(t); return p && tappa(p, t.tipo, t.sosta); }).filter(Boolean);
  b.passo = PASSI.includes(v.passo) ? v.passo : 'partenza';
  while (b.passo !== 'partenza' && PASSI.slice(0, PASSI.indexOf(b.passo)).some(x => manca(b, x))) b.passo = PASSI[PASSI.indexOf(b.passo) - 1];
  return b;
}
export const vuota = b => !b.partenza && !b.arrivo && !b.tappe.length;

// Una tappa nuova: su un campo si chiede sempre che cosa si fa (tipo null finché non si sceglie); altrove si passa sopra
export const tappa = (p, tipo = null, sosta = SOSTA) => ({ ...punto(p), tipo: TIPI[tipo] ? tipo : p.campo ? null : 'passo', sosta: num(sosta, 1, 600) ? Math.round(sosta) : SOSTA });

const stesso = (a, b) => !!a && !!b && distM(a, b) < VICINI_M;
// Che cosa manca per lasciare un passo: testo da mostrare, oppure null se si può andare avanti
export function manca(b, passo) {
  if (passo === 'partenza') return b.partenza ? null : 'Prima scegli da dove parti.';
  if (passo === 'arrivo') return b.arrivo ? null : 'Prima scegli dove atterri alla fine.';
  if (passo === 'tappe') {
    const t = b.tappe.find(x => !x.tipo);
    if (t) return `Dimmi che cosa fai a ${t.name}: ci passi sopra, ti fermi o tocchi e riparti?`;
    if (!b.tappe.length && stesso(b.partenza, b.arrivo)) return 'Parti e torni nello stesso posto: aggiungi almeno una tappa, così so dove vuoi andare.';
    const P = [b.partenza, ...b.tappe, b.arrivo], i = P.findIndex((p, k) => k > 0 && stesso(P[k - 1], p));
    if (i > 0) return P[i].name === P[i - 1].name ? `${P[i].name} compare due volte di fila: togline una.` : `${P[i - 1].name} e ${P[i].name} sono lo stesso posto: togline uno.`;
  }
  return null;
}
// «Atterro qui» tolto dall'arrivo: un volo finisce sempre a terra, quindi quel punto diventa una tappa da sorvolare e si
// chiede di nuovo dove si atterra
export function nonAtterro(b) {
  if (b.arrivo) b.tappe.push(tappa(b.arrivo, 'passo'));
  b.arrivo = null; b.passo = 'arrivo';
  return b;
}
export function sposta(b, i) {
  if (i > 0 && i < b.tappe.length) [b.tappe[i - 1], b.tappe[i]] = [b.tappe[i], b.tappe[i - 1]];
  return b;
}
// La rotta come la usa il programma. null se manca qualcosa
export function rottaDaBozza(b) {
  if (PASSI.slice(0, 3).some(x => manca(b, x))) return null;
  const p = x => ({ lon: x.lon, lat: x.lat, name: x.name });
  return [{ ...p(b.partenza), ...(b.decollo ? {} : { airborne: true }) },
    ...b.tappe.map(t => ({ ...p(t), ...(t.tipo === 'passo' ? {} : { land: true, stopMin: t.tipo === 'tocco' ? 0 : t.sosta }) })), p(b.arrivo)];
}
