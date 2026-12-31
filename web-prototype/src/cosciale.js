// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Chiamate radio da stampare (0.31.0): elenco su A4 e foglietti da cosciale, quattro per foglio A4 da ritagliare.
// Parte dalle schede dell'assistente radio (radio.js) e non aggiunge frasi né frequenze: solo impaginazione.
// Regole pure, verificate dai test (tests/cosciale.test.js). Codice originale di fringuello79 di Avezzano.

// Apertura delle chiamate senza ente: quella dell'assistente oppure, a scelta del pilota, «Chiamata all'aria»
export const APERTURE = { stazioni: 'A tutte le stazioni', aria: 'Chiamata all’aria' };
export function conApertura(cards, quale) {
  if (quale !== 'aria') return cards;
  return cards.map(c => (c.unit === APERTURE.stazioni
    ? { ...c, unit: APERTURE.aria, steps: c.steps.map(s => ({ ...s, text: s.text.replaceAll(APERTURE.stazioni, APERTURE.aria) })) } : c));
}

// Una scheda con almeno una frase del pilota diventa un blocco: titolo, ente, frequenza, frasi in ordine
export function blocchi(cards) {
  return cards.filter(c => c.steps?.some(s => s.who === 'pilota')).map(c => ({ titolo: c.title, ente: c.unit || '', freq: c.freq || '', pericolo: !!c.danger,
    passi: c.steps.map(s => ({ pilota: s.who === 'pilota', testo: s.text })) }));
}

// Foglietti: solo le frasi del pilota, col carattere più grande che entra (15, 13, 11 o 9,5 punti). Quanto spazio
// prende una frase si stima con prudenza dalla larghezza delle lettere; tools/shot_031.py verifica sul foglio vero che nulla esca.
// Un blocco che non entra nemmeno a 9,5 punti continua sul foglietto dopo. In fondo le istruzioni.
export const ISTRUZIONI = ['Leggi la frase, completa a voce le parti tra parentesi quadre (pista, QNH, vento, punto).',
  'Ascolta sempre l’ente e ripeti autorizzazioni, quote, QNH, pista e codice transponder.',
  'Sono modelli: vale quello che l’ente dice davvero. Se non capisci: «Ripetete».',
  'Frequenze non ufficiali: prima del volo confrontale con l’AIP o la carta e correggile a penna.'];
export const CORPI = [15, 13, 11, 9.5], LARGO_MM = 89, ALTO_MM = 98;   // spazio per le frasi in un foglietto di 105 × 148 mm
const MM_PT = 25.4 / 72;
// larghezza stimata di un testo, in «em» (Arial): maiuscole e cifre più larghe, punteggiatura e spazi più stretti
export function larghezzaEm(t) {
  let w = 0;
  for (const c of t) w += /[WM]/.test(c) ? 0.96 : /[mw@%]/.test(c) ? 0.85 : /[A-ZÀ-Ý]/.test(c) ? 0.72 : /[ .,;:'’!|ilIjt()[\]/-]/.test(c) ? 0.33 : 0.57;
  return w;
}
// altezza stimata (mm) delle frasi a un dato carattere: righe dalla larghezza (più il 12 % per gli a capo), interlinea 1,28
export function altezzaMm(frasi, pt) {
  const em = pt * MM_PT, riga = LARGO_MM / em - 1.5;
  return frasi.reduce((h, f) => h + Math.ceil(larghezzaEm(f) * 1.12 / riga) * 1.28 * em + 0.5 * em, 0);
}
export const corpo = frasi => CORPI.find(pt => altezzaMm(frasi, pt) <= ALTO_MM) ?? null;
export function foglietti(B) {
  const out = [], piccolo = CORPI.at(-1);
  for (const b of B) {
    const frasi = b.passi.filter(p => p.pilota).map(p => p.testo);
    let parte = [], k = 0;
    const chiudi = () => { if (parte.length) out.push({ titolo: b.titolo + (k ? ' (segue)' : ''), ente: b.ente, freq: b.freq, pericolo: b.pericolo, frasi: parte, pt: corpo(parte) ?? piccolo }); k++; parte = []; };
    for (const f of frasi) { if (parte.length && altezzaMm([...parte, f], piccolo) > ALTO_MM) chiudi(); parte.push(f); }
    chiudi();
  }
  out.push({ titolo: 'Istruzioni', ente: '', freq: '', pericolo: false, frasi: ISTRUZIONI, pt: 11, istruzioni: true });
  return out;
}

// meta: { rotta, data, nominativo }; esc: funzione che rende sicuro il testo per l'HTML
export function htmlCosciale(B, meta, esc) {
  const F = foglietti(B), pagine = [];
  for (let i = 0; i < F.length; i += 4) pagine.push(F.slice(i, i + 4));
  return pagine.map(p => `<div class="cs-foglio">${p.map(f => `<section class="cs${f.pericolo ? ' cs-sos' : ''}" style="font-size:${f.pt}pt">
    <div class="cs-t"><b>${esc(f.titolo)}</b>${f.freq ? `<span class="cs-freq">${esc(f.freq)}</span>` : ''}${f.ente ? `<i>${esc(f.ente)}</i>` : ''}</div>
    ${f.istruzioni ? `<ol>${f.frasi.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : f.frasi.map(t => `<p><span class="cs-q"></span>${esc(t)}</p>`).join('')}
    <div class="cs-p">${esc([meta.nominativo, meta.rotta, meta.data].filter(Boolean).join(' · '))} · ${F.indexOf(f) + 1}/${F.length} · promemoria, non documento ufficiale</div>
  </section>`).join('')}</div>`).join('');
}
export function htmlElenco(B, meta, esc) {
  return `<div class="ce"><h1>Chiamate radio · ${esc(meta.rotta || '')}</h1><p class="ce-meta">${esc([meta.nominativo, meta.data].filter(Boolean).join(' · '))} · promemoria, non documento ufficiale: vale quello che l’ente dice davvero. Frequenze non ufficiali, da confrontare con l’AIP.</p>
  ${B.map(b => `<section class="ce-b${b.pericolo ? ' cs-sos' : ''}"><h2>${esc(b.titolo)}${b.freq || b.ente ? `<span>${esc([b.freq, b.ente].filter(Boolean).join(' · '))}</span>` : ''}</h2>
    ${b.passi.map(p => (p.pilota ? `<p><span class="cs-q"></span>${esc(p.testo)}</p>` : `<p class="ce-ente">${esc(p.testo)}</p>`)).join('')}</section>`).join('')}
  <section class="ce-b"><h2>Istruzioni</h2><ol>${ISTRUZIONI.map(t => `<li>${esc(t)}</li>`).join('')}</ol></section></div>`;
}
