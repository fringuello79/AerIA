// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Frequenze a portata di mano (dalla 0.30.0): quale frequenza vale per un campo e chi si può chiamare adesso, in volo.
// Regole pure, senza disegno; solo frequenze presenti nei dati caricati, mai inventate.
// Codice originale di fringuello79 di Avezzano.

// I dati di un aeroporto elencano insieme torre, avvicinamento, terra, ATIS e centri regionali, senza un ordine. Fino
// alla 0.29.0 si mostrava la prima della lista: a Pescara il centro di Brindisi al posto della torre. Peso più basso =
// più adatta a chi arriva in VFR: torre, poi radio o informazioni del campo, avvicinamento, terra, enti regionali.
const parole = t => String(t || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Z0-9]+/).filter(w => w.length > 2);
export function pesoFreq(nome, campo = '') {
  const n = String(nome || '').toUpperCase();
  if (/ATIS|VOLMET|METEO/.test(n)) return 9;
  if (/\bACC\b|CONTROL/.test(n)) return 8;
  if (/DELIVERY|\bCLR\b/.test(n)) return 7;
  if (/\b(TOWER|TWR|TORRE)\b/.test(n)) return 0;
  if (/AERODROME|AFIS|RADIO|UNICOM/.test(n)) return 1;
  if (/ARRIVAL|DEPARTURE|DIRECTOR|RADAR|\bAPP\b|APPRO/.test(n)) return 3;
  if (/\bFIS\b/.test(n)) return 6;
  if (/\bINFO(RMATION)?\b/.test(n)) {
    // «INFO» o «MARINA DI CAMPO INFORMATION» sono del campo; «ROMA INFO» a Firenze è l'ente regionale
    const ente = parole(n.replace(/\bINFO(RMATION)?\b/, ''));
    return !ente.length || ente.some(w => parole(campo).includes(w)) ? 1 : 6;
  }
  if (/GROUND|\bGND\b/.test(n)) return 4;
  return 2;   // nome del campo o nessun nome
}
// La frequenza da mostrare per un campo: { mhz, name } oppure undefined. Mai ATIS (non ci si parla) né un centro di
// controllo d'area: meglio nessuna frequenza che una sbagliata.
export function freqCampo(a) {
  let best, peso = 6;
  for (const f of a?.freqs || []) { if (!f.mhz) continue; const p = pesoFreq(f.name, a.name); if (p < peso) { peso = p; best = f; } }
  return best;
}

// Regione informazioni di volo: tra le frequenze dello spazio quella col suo stesso nome («FIR ROMA» → «ROMA
// INFORMATION»); se nessuna corrisponde, la prima. Il settore di competenza va verificato sull'AIP.
export function freqRegione(a) {
  const F = (a?.freqs || []).filter(f => f.value), w = parole(String(a?.name || '').replace(/\b(FIR|UIR|FIS)\b/gi, ''));
  return F.find(f => parole(f.name).some(x => w.includes(x))) || F[0];
}

export const CAMPO_NM = 8, CAMPO_FT = 3000, ARRIVO_NM = 20;
// Chi chiamare: elenco in ordine d'uso, il primo è «adesso».
// campi: [{ a, dNm, sopraFt }] vicini all'aereo; dentro: spazi in cui si è; regioni: FIR/FIS in cui si è; arrivo: { a, dNm }
// 1) spazio controllato o radio in cui si è, se i dati ne danno la frequenza; 2) il campo entro 8 NM e 3000 ft (il più
// vicino); 3) il campo d'arrivo entro 20 NM; 4) informazioni di volo; 5) soccorso 121.5, sempre in fondo.
export function chiChiamare({ campi = [], dentro = [], regioni = [], arrivo = null } = {}) {
  const out = [], visti = new Set();
  const add = (mhz, ente, perche, tipo, id) => {
    if (!mhz || visti.has(`${mhz}`)) return;
    visti.add(`${mhz}`); out.push({ mhz: `${mhz}`, ente, perche, tipo, id });
  };
  for (const s of dentro) { const f = (s.freqs || []).find(x => x.primary && x.value) || (s.freqs || []).find(x => x.value); if (f) add(f.value, f.name || s.name, `sei dentro ${s.name}`, 'spazio', s.id); }
  // «INFO», «RADIO», «APP» da soli non dicono di chi: si mette il nome del campo
  const nome = (f, a) => (!f.name || /^(INFO(RMATION)?|RADIO|APP|FIS|GND|TOWER)$/i.test(f.name.trim()) ? `${a.icao || a.name}${f.name ? ` ${f.name}` : ''}`.trim() : f.name);
  for (const c of campi.filter(c => c.dNm <= CAMPO_NM && !(c.sopraFt > CAMPO_FT)).sort((p, q) => p.dNm - q.dNm).slice(0, 2)) {
    const f = freqCampo(c.a); if (f) add(f.mhz, nome(f, c.a), `campo a ${c.dNm.toFixed(1).replace('.', ',')} NM`, 'campo', c.a.id);
  }
  if (arrivo && arrivo.dNm <= ARRIVO_NM) { const f = freqCampo(arrivo.a); if (f) add(f.mhz, nome(f, arrivo.a), `arrivo a ${Math.round(arrivo.dNm)} NM`, 'arrivo', arrivo.a.id); }
  for (const r of regioni) { const f = freqRegione(r); if (f) add(f.value, f.name || r.name, 'informazioni di volo: verifica il settore', 'fis', r.id); }
  if (arrivo) { const f = freqCampo(arrivo.a); if (f) add(f.mhz, nome(f, arrivo.a), `arrivo a ${Math.round(arrivo.dNm)} NM`, 'arrivo', arrivo.a.id); }
  add('121.5', 'Soccorso', 'frequenza di emergenza', 'soccorso', 'sos');
  return out;
}

// QNH: l'aeroporto più vicino dice un valore diverso da quello impostato? Si propone (mai si cambia da solo) da 2 hPa
// in su: circa 55 ft di quota. q = { station, qnh, distKm } da weather.js.
export const QNH_SCARTO = 2;
export function propostaQnh(impostato, q) {
  if (!q || !Number.isFinite(q.qnh) || !Number.isFinite(impostato)) return null;
  const d = q.qnh - impostato;
  return Math.abs(d) < QNH_SCARTO ? null : { qnh: Math.round(q.qnh), id: q.station?.id || '', km: Math.round(q.distKm), etaMin: Math.round(q.station?.ageMin ?? NaN), scartoFt: Math.round(Math.abs(d) * 27 / 10) * 10 };
}
