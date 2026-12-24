// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Registro dei passaggi (dalla 0.29.0): ora vera su ogni punto della rotta contro quella del piano, ritardo e nuova stima
// dei punti seguenti e dell'arrivo. Regole pure, senza disegno. Codice originale di fringuello79 di Avezzano.
//
// Il piano dà i minuti dal decollo a ogni punto (piano di volo, con vento, salite e soste); il decollo è quello vero,
// riconosciuto dal GPS. Per i punti seguenti si aggiunge il ritardo misurato sull'ultimo punto passato: è una stima, e
// si dice «stima». Senza un punto passato la stima è il piano.

export const newPassages = () => ({ sig: '', leg: null, takeoffAt: null, ato: [] });   // ato[i] = ora (ms) sul punto i

// Un passo. leg = tratto attivo (navseq.js), sig = firma della rotta: se la rotta cambia si ricomincia, perché le ore
// prese sui punti di prima non valgono più. Si registra solo il passaggio al tratto subito dopo: un salto (rotta
// riagganciata, «diretto a») non è un passaggio.
export function passStep(st, { t, leg, sig, takeoffAt, landedAt = null, lastIndex }) {
  if (!Number.isFinite(takeoffAt)) return st;
  if (st.takeoffAt !== takeoffAt || st.sig !== sig) Object.assign(st, { sig, takeoffAt, leg, ato: [takeoffAt] });
  if (Number.isInteger(leg)) {
    if (Number.isInteger(st.leg) && leg === st.leg + 1) st.ato[leg] = t;
    st.leg = leg;
  }
  if (Number.isFinite(landedAt) && st.leg === lastIndex - 1 && st.ato[lastIndex] === undefined) st.ato[lastIndex] = landedAt;
  return st;
}

// Tabella: cum[i] = minuti previsti dal decollo al punto i (cum[0] = 0), NaN se il piano non li sa.
// Riga: { i, name, planAt, at, delayMin, estAt, state: 'passato' | 'prossimo' | 'dopo' }; ore in ms.
export function passTable(st, { names, cum }) {
  const rows = [];
  let delay = 0, last = -1;
  for (let i = 0; i < names.length; i++) if (Number.isFinite(st.ato[i]) && Number.isFinite(cum[i])) { last = i; delay = (st.ato[i] - st.takeoffAt) / 60000 - cum[i]; }
  const next = Number.isInteger(st.leg) ? st.leg + 1 : last + 1;
  for (let i = 0; i < names.length; i++) {
    const planAt = Number.isFinite(cum[i]) ? st.takeoffAt + cum[i] * 60000 : NaN, at = Number.isFinite(st.ato[i]) ? st.ato[i] : null;
    rows.push({ i, name: names[i], planAt, at, delayMin: at !== null && Number.isFinite(planAt) ? Math.round((at - planAt) / 60000) : null,
      estAt: at === null && i >= next && Number.isFinite(planAt) ? planAt + delay * 60000 : NaN,
      state: at !== null ? 'passato' : i === next ? 'prossimo' : i < next ? 'saltato' : 'dopo' });
  }
  return { rows, delayMin: Math.round(delay), arrivalAt: rows.length ? (rows.at(-1).at ?? rows.at(-1).estAt) : NaN };
}

// Avvisi: arrivo stimato dopo la fine del giorno aeronautico (grave) o negli ultimi 30 minuti; ritardo oltre 10 minuti
export function passWarnings(tab, { dayEnd = NaN, hm }) {
  const W = [], a = tab.arrivalAt, arrived = tab.rows.at(-1)?.state === 'passato';
  if (arrived || !Number.isFinite(a)) return W;
  if (Number.isFinite(dayEnd) && a > dayEnd) W.push({ lvl: 'crit', title: 'Arrivo stimato dopo la fine del giorno', text: `Con il ritardo attuale arrivi verso le ${hm(a)}; il giorno aeronautico finisce alle ${hm(dayEnd)}. Scegli un campo più vicino.` });
  else if (Number.isFinite(dayEnd) && dayEnd - a < 30 * 60000) W.push({ lvl: 'warn', title: 'Arrivo stimato vicino alla fine del giorno', text: `Arrivo verso le ${hm(a)}, fine del giorno aeronautico alle ${hm(dayEnd)}.` });
  if (tab.delayMin >= 10) W.push({ lvl: 'warn', title: `Ritardo di ${tab.delayMin} minuti sul piano`, text: 'Ricontrolla il carburante e avvisa chi ti aspetta o l’ente con cui sei in contatto.' });
  return W;
}
