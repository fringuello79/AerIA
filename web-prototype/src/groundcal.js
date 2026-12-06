// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Taratura della quota a terra (0.25.0). Prima del decollo, fermo o in rullaggio sul campo, l'aereo sta a una quota
// nota: l'elevazione del campo. La differenza tra la quota GPS (già corretta per il geoide) e quella elevazione è
// l'errore vero del GPS in quel momento, misurato e non dichiarato. Il programma NON corregge la quota con questo
// scarto: l'errore del GPS cambia con i satelliti e col tempo, e una correzione sbagliata sarebbe peggio di nessuna.
// Lo usa solo per allargare la fascia di incertezza degli avvisi («potresti entrarci») e lo mostra nel semaforo.
// Regole verificabili (tests/groundcal.test.js); nessuna stima da modelli. Codice di fringuello79 di Avezzano.

export const GC = {
  maxDistM: 1500,   // entro 1,5 km dal punto di riferimento del campo
  maxGsKt: 5,       // fermo o a passo d'uomo (in rullaggio veloce la quota GPS ritarda)
  windowS: 60,      // si usano gli ultimi 60 s di campioni
  minN: 10,         // almeno 10 posizioni…
  minSpanS: 15,     // …distribuite su almeno 15 s
  okFt: 100,        // scarto fino a 100 ft: in linea con la precisione abituale del GPS
  warnFt: 250,      // oltre 250 ft: quota GPS da non usare per i limiti
};

const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };

export function newGroundCal() { return { samples: [], field: null, frozen: null }; }

// Aggiunge una posizione. field = { id, name, elevFt, distM } del campo più vicino; airborne = in volo.
// Al decollo il risultato si congela e vale per quel volo; dopo ogni atterraggio (scalo, secondo volo) si misura di
// nuovo: finché la nuova misura non è pronta resta l'ultima, che può solo allargare il margine degli avvisi.
export function groundSample(cal, { t, altFt, gsKt, airborne }, field) {
  if (!cal) return cal;
  if (airborne) {
    const live = liveResult(cal);
    if (live) cal.frozen = live; else if (!cal.frozen) cal.frozen = { lvl: 'none' };
    cal.samples = [];
    return cal;
  }
  if (!field || !Number.isFinite(field.elevFt) || !(field.distM <= GC.maxDistM)) return cal;
  if (!Number.isFinite(altFt) || !Number.isFinite(t) || !(gsKt <= GC.maxGsKt)) return cal;
  if (cal.field && cal.field.id !== field.id) cal.samples = [];   // cambiato campo: si ricomincia
  cal.field = { id: field.id, name: field.name, elevFt: field.elevFt };
  cal.samples.push({ t, altFt });
  const from = t - GC.windowS * 1000;
  while (cal.samples.length && cal.samples[0].t < from) cal.samples.shift();
  return cal;
}

function liveResult(cal) {
  const s = cal.samples;
  if (!cal.field || s.length < GC.minN || s.at(-1).t - s[0].t < GC.minSpanS * 1000) return null;
  const alts = s.map(x => x.altFt), m = median(alts);
  const offsetFt = Math.round(m - cal.field.elevFt), spreadFt = Math.round((pct(alts, 0.9) - pct(alts, 0.1)) / 2);
  const err = Math.abs(offsetFt) + spreadFt;
  const lvl = err <= GC.okFt ? 'ok' : err <= GC.warnFt ? 'warn' : 'crit';
  const sign = offsetFt > 0 ? '+' : offsetFt < 0 ? '−' : '±';
  const where = `${cal.field.name} (${Math.round(cal.field.elevFt).toLocaleString('it-IT')} ft)`;
  const text = lvl === 'crit'
    ? `A terra su ${where} il GPS segna ${sign}${Math.abs(offsetFt)} ft rispetto al campo (oscillazione ±${spreadFt} ft): la quota GPS non è affidabile, usa l'altimetro di bordo.`
    : `Tarata a terra su ${where}: scarto misurato ${sign}${Math.abs(offsetFt)} ft (oscillazione ±${spreadFt} ft). Gli avvisi usano un'incertezza di almeno ${err} ft; la quota mostrata non è corretta.`;
  return { lvl, offsetFt, spreadFt, errFt: err, n: s.length, field: cal.field, text, short: `tarata ${sign}${Math.abs(offsetFt)} ft` };
}

// Risultato: { lvl: ok|warn|crit, offsetFt, spreadFt, n, field, text, short } oppure null se non c'è ancora una misura.
// A terra vale la misura in corso appena è pronta; altrimenti l'ultima congelata al decollo.
export function groundResult(cal) {
  if (!cal) return null;
  return liveResult(cal) || (cal.frozen && cal.frozen.lvl !== 'none' ? cal.frozen : null);
}

// Incertezza da usare negli avvisi: mai più piccola di quella dichiarata, allargata dallo scarto misurato a terra
export function calibratedUncFt(baseFt, res) {
  return res && Number.isFinite(res.errFt) ? Math.max(baseFt, res.errFt) : baseFt;
}
