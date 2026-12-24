// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Scadenze del pilota e dell'aereo (dalla 0.29.0): il pilota scrive il nome e la data, il programma dice che cosa è
// scaduto o sta per scadere nel giorno del volo. Le durate di legge non si calcolano: vale la data sul documento.
// I dati restano nel dispositivo. Codice originale di fringuello79 di Avezzano.

export const PREAVVISO_G = 30;
// nomi proposti, modificabili: senza data non producono nessun avviso
export const PROPOSTE = ['Visita medica', 'Attestato o licenza', 'Assicurazione dell’aereo', 'Manutenzione dell’aereo'];

const giorno = s => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? Date.parse(`${s}T00:00:00Z`) / 86400000 : NaN);

// { id, nome, data } + giorno del volo → stato. Il giorno scritto sul documento è ancora valido.
export function statoScadenza(x, giornoVolo) {
  const g = giorno(x.data) - giorno(giornoVolo);
  if (!Number.isFinite(g)) return { ...x, giorni: NaN, lvl: 'off', testo: 'data da scrivere' };
  if (g < 0) return { ...x, giorni: g, lvl: 'crit', testo: `scaduta da ${-g} ${g === -1 ? 'giorno' : 'giorni'}` };
  if (g <= PREAVVISO_G) return { ...x, giorni: g, lvl: 'warn', testo: g === 0 ? 'scade nel giorno del volo' : `scade tra ${g} ${g === 1 ? 'giorno' : 'giorni'}` };
  return { ...x, giorni: g, lvl: 'ok', testo: 'valida' };
}

// Riga per «Pronto al volo»: null se il pilota non ha scritto nessuna data (niente avvisi non richiesti)
export function riepilogoScadenze(elenco, giornoVolo) {
  const s = elenco.map(x => statoScadenza(x, giornoVolo)).filter(x => x.lvl !== 'off');
  if (!s.length) return null;
  const male = s.filter(x => x.lvl !== 'ok').sort((a, b) => a.giorni - b.giorni);
  return { lvl: male.some(x => x.lvl === 'crit') ? 'crit' : male.length ? 'warn' : 'ok',
    text: male.length ? male.map(x => `${x.nome}: ${x.testo}`).join(' · ') : `${s.length === 1 ? 'La scadenza scritta è valida' : `Le ${s.length} scadenze scritte sono valide`} nel giorno del volo.` };
}

// Dati salvati o modificati a mano: solo voci ben fatte
export const pulisciScadenze = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x.nome === 'string').slice(0, 20)
  .map((x, i) => ({ id: String(x.id ?? i), nome: x.nome.slice(0, 60), data: Number.isFinite(giorno(x.data)) ? x.data : '' }));
