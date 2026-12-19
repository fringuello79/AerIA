// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Prova del GPS del tablet (dalla 0.27.3): risponde alla domanda di Ale «il GPS va male per colpa del tablet?».
// Tre minuti di misure, una al secondo, e un giudizio a regole verificabili (tests/gpsprova.test.js).
// Si fa due volte: all'aperto con il cielo libero (misura il tablet) e nell'aereo al posto di volo (misura la
// posizione del tablet). Buono all'aperto e scarso nell'aereo → è la posizione; scarso anche all'aperto → è il tablet.
// Codice di fringuello79 di Avezzano.

export const PROVA_S = 180;          // durata della prova
export const MIN_S = 60;             // dopo la prima posizione servono almeno 60 s di misure per un giudizio
export const FRESCO_S = 1.5;         // una posizione vale per il secondo se è arrivata da meno di 1,5 s
export const PAUSA_S = 3;            // una pausa oltre 3 s è un'interruzione (come nel modulo nativo)

// Soglie del giudizio. Continuità e precisione decidono, perché sono ciò che conta in volo; satelliti e segnale
// spiegano il perché. Segnale: media dei 4 satelliti più forti usati (dB-Hz); all'aperto un buon ricevitore da
// telefono o tablet sta di solito tra 35 e 45, al chiuso o con antenna scarsa sotto 30.
export const SOGLIE = {
  buono: { continuita: 0.98, pause: 0, precM: 10, usati: 6 },
  sufficiente: { continuita: 0.90, pausaMaxS: 5, precM: 25, usati: 4 },
  segnaleDebole: 32,
};

const mediana = a => {
  const v = a.filter(Number.isFinite).sort((x, y) => x - y);
  if (!v.length) return NaN;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const fmt = (x, d = 0) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '—');

// samples: una misura al secondo { t (s dall'inizio), fixAgeS (età dell'ultima posizione GPS, Infinity se nessuna),
// prec (m), usati, visti, cn0 (media dei 4 più forti, o il più forte se manca) }. info: { gpsPresente, luogo:
// 'aperto' | 'aereo', nativo }. Restituisce { lvl, titolo, righe[], consiglio, numeri }.
export function gpsTestVerdict(samples, info = {}) {
  const luogo = info.luogo === 'aereo' ? 'aereo' : 'aperto';
  if (info.gpsPresente === false) {
    return { lvl: 'scarso', titolo: 'Questo tablet non ha il ricevitore GPS', numeri: {},
      righe: ['Android dice che manca il ricevitore satellitare: la posizione arriva solo dalla rete Wi-Fi.'],
      consiglio: 'Per volare serve un GPS esterno Bluetooth (Impostazioni → Strumenti esterni).' };
  }
  const S = Array.isArray(samples) ? samples : [];
  const i0 = S.findIndex(s => s.fixAgeS <= FRESCO_S);
  if (i0 < 0) {
    return { lvl: 'scarso', titolo: 'Nessuna posizione in tutta la prova', numeri: {},
      righe: [`In ${S.length} s il GPS non ha mai dato la posizione (${fmt(Math.max(0, ...S.map(s => s.visti || 0)))} satelliti visti al massimo).`],
      consiglio: luogo === 'aperto'
        ? 'Se eri davvero all’aperto con il cielo libero, il GPS del tablet non funziona a dovere: serve un GPS esterno Bluetooth. Prima riprova dopo aver riavviato il tablet.'
        : 'Nell’aereo il tablet non riceve: riprova all’aperto per capire se è il tablet o la posizione.' };
  }
  const W = S.slice(i0), ttff = S[i0].t;
  if (W.length < MIN_S) {
    return { lvl: 'incompleta', titolo: 'Prova troppo corta', numeri: { ttff },
      righe: [`Servono almeno ${MIN_S} s di misure dopo la prima posizione; ce ne sono ${W.length}.`], consiglio: 'Ripeti la prova senza fermarla.' };
  }
  const ok = W.filter(s => s.fixAgeS <= FRESCO_S).length;
  // interruzioni: tratti di secondi consecutivi con la posizione più vecchia di PAUSA_S
  let pause = 0, pausaMax = 0, run = 0;
  for (const s of W) {
    if (s.fixAgeS > PAUSA_S) { run++; } else { if (run) { pause++; pausaMax = Math.max(pausaMax, run + PAUSA_S); } run = 0; }
  }
  if (run) { pause++; pausaMax = Math.max(pausaMax, run + PAUSA_S); }
  const n = {
    ttff, durata: W.length, continuita: ok / W.length, pause, pausaMaxS: pausaMax,
    precM: mediana(W.map(s => s.prec)), usati: mediana(W.map(s => s.usati)), visti: mediana(W.map(s => s.visti)),
    cn0: mediana(W.map(s => s.cn0)), sistemi: mediana(W.map(s => s.sistemi)),
  };
  const B = SOGLIE.buono, U = SOGLIE.sufficiente, sat = Number.isFinite(n.usati), pr = Number.isFinite(n.precM);
  const buono = n.continuita >= B.continuita && n.pause <= B.pause && (!pr || n.precM <= B.precM) && (!sat || n.usati >= B.usati);
  const suff = n.continuita >= U.continuita && n.pausaMaxS <= U.pausaMaxS && (!pr || n.precM <= U.precM) && (!sat || n.usati >= U.usati);
  const lvl = buono ? 'buono' : suff ? 'sufficiente' : 'scarso';
  const righe = [
    `Posizione continua per il ${fmt(n.continuita * 100)} % del tempo${n.pause ? `, ${n.pause} ${n.pause === 1 ? 'interruzione' : 'interruzioni'} (la più lunga ${fmt(n.pausaMaxS)} s)` : ', nessuna interruzione'}.`,
    pr ? `Precisione dichiarata: ${fmt(n.precM)} m (mediana).` : 'Precisione: dato non disponibile.',
    sat ? `Satelliti usati: ${fmt(n.usati)} su ${fmt(n.visti)} visti${Number.isFinite(n.sistemi) && n.sistemi > 0 ? `, ${fmt(n.sistemi)} ${n.sistemi === 1 ? 'sistema' : 'sistemi'} (GPS, Galileo…)` : ''}.` : 'Satelliti: dato non disponibile (serve l’app Android).',
    Number.isFinite(n.cn0) ? `Forza del segnale: ${fmt(n.cn0)} dB-Hz (media dei 4 satelliti più forti).` : '',
    `Prima posizione dopo ${fmt(ttff)} s.`,
  ].filter(Boolean);
  const debole = Number.isFinite(n.cn0) && n.cn0 < SOGLIE.segnaleDebole;
  // scarso solo per la precisione (posizione continua ma larga): il consiglio è diverso da quello delle interruzioni
  const soloPrec = lvl === 'scarso' && n.continuita >= U.continuita && n.pausaMaxS <= U.pausaMaxS && pr && n.precM > U.precM;
  let consiglio;
  if (lvl === 'buono') consiglio = luogo === 'aperto'
    ? 'Il GPS del tablet funziona bene. Se in volo va e viene, il problema è la posizione nell’aereo: fai la prova anche nell’aereo, al posto di volo.'
    : 'Nell’aereo, in questa posizione, il GPS riceve bene.';
  else if (soloPrec && !debole) consiglio = luogo === 'aperto'
    ? 'La posizione è continua ma poco precisa: aspetta qualche minuto in più all’aperto e ripeti la prova. Se resta larga, il ricevitore del tablet è debole: meglio un GPS esterno Bluetooth.'
    : 'La posizione è continua ma poco precisa in questo punto: spostalo vicino al parabrezza o alla capottina e confronta con la prova all’aperto.';
  else if (luogo === 'aperto') consiglio = debole
    ? 'Il segnale arriva debole anche all’aperto: è il ricevitore (o l’antenna) del tablet. Per volare tranquilli serve un GPS esterno Bluetooth (Impostazioni → Strumenti esterni).'
    : lvl === 'sufficiente'
      ? 'Il tablet basta, ma con poco margine: in volo, dietro il parabrezza, può perdere la posizione. Tienilo vicino al vetro, con il cielo libero sopra.'
      : 'Il segnale è buono ma la posizione non è continua: è il ricevitore del tablet che si ferma. Serve un GPS esterno Bluetooth.';
  else consiglio = debole
    ? 'In questa posizione il tablet riceve poco: spostalo vicino al parabrezza o alla capottina, mai sotto il cruscotto. Se all’aperto la prova è buona, il problema è solo la posizione.'
    : 'La posizione non è continua: confronta con la prova all’aperto. Se anche lì non va, è il tablet.';
  return { lvl, titolo: { buono: 'GPS buono', sufficiente: 'GPS sufficiente', scarso: 'GPS scarso' }[lvl] + (luogo === 'aereo' ? ' nell’aereo' : ' all’aperto'), righe, consiglio, numeri: n };
}

// Confronto tra l'ultima prova all'aperto e l'ultima nell'aereo: la risposta alla domanda «è il tablet?»
export function gpsTestCompare(aperto, aereo) {
  if (!aperto || !aereo) return '';
  const a = aperto.lvl, b = aereo.lvl;
  if (a === 'scarso') return 'Anche all’aperto il GPS è scarso: il problema è il tablet. Serve un GPS esterno Bluetooth.';
  if (b === 'scarso' || (a === 'buono' && b === 'sufficiente')) return 'All’aperto il tablet va meglio che nell’aereo: il problema è la posizione nell’aereo (parabrezza, cruscotto, corpo del pilota). Prova un altro punto più vicino al vetro.';
  return 'Il GPS va bene sia all’aperto sia nell’aereo: se in volo va e viene, guarda le interruzioni nel rapporto della Diagnosi (app in secondo piano, calore).';
}
