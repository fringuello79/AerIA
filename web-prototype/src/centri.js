// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Centri abitati (dalla 0.27.0). Regole pure, verificate dai test (tests/centri.test.js). Codice di fringuello79 di
// Avezzano.
//
// Norma: SERA.5005 f)1) (Reg. (UE) 923/2012), per tutti i voli VFR: salvo decollo e atterraggio o permesso
// dell'autorità, sopra le aree congestionate di città, paesi e insediamenti non si vola a meno di 1000 ft (300 m)
// sopra l'ostacolo più alto entro 600 m dall'aereo. Per il VDS esistono anche disposizioni nazionali sul sorvolo dei
// centri abitati: il loro testo vigente va riscontrato e non è ancora nel programma.
//
// Dati: maschera a celle (circa 280 × 200 m) delle aree residenziali, commerciali e di vendita di OpenStreetMap
// (landuse = residential, commercial, retail; ODbL), costruita da tools/make_centri.py nel pacchetto «Italia
// centrale». OpenStreetMap non è una fonte ufficiale e i confini dei paesi sono approssimati: l'avviso è un aiuto.
//
// Ostacolo più alto: il programma conosce solo il rilievo e gli ostacoli del pacchetto; per gli edifici, che non sono
// nei dati, aggiunge 100 ft al rilievo più alto entro 600 m (criterio del programma: un campanile o un palazzo di 30 m).

export const SERA_CONGESTED_FT = 1000, SERA_RADIUS_M = 600, UNKNOWN_BUILDING_FT = 100;

function b64bytes(s) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
  const b = atob(s), u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}
async function gunzip(u8) {
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

// json: { lon0, lat0 (angolo sud-ovest), step (gradi), w, h, encoding: 'bits-base64' | 'bits-gzip-base64', data }.
// Cella (i, j) = colonna i da ovest, riga j da sud; bit k = j * w + i, il più significativo per primo in ogni byte.
export async function decodeCentri(json) {
  if (!json || !Number.isFinite(json.w) || !Number.isFinite(json.h) || !(json.step > 0)) throw new Error('maschera dei centri abitati non valida');
  const raw = b64bytes(json.data || '');
  const bits = json.encoding === 'bits-gzip-base64' ? await gunzip(raw) : json.encoding === 'bits-base64' ? raw : null;
  if (!bits) throw new Error(`codifica sconosciuta: ${json.encoding}`);
  if (bits.length < Math.ceil(json.w * json.h / 8)) throw new Error('maschera dei centri abitati incompleta');
  return { lon0: json.lon0, lat0: json.lat0, step: json.step, w: json.w, h: json.h, bits, source: json.source || 'OpenStreetMap' };
}

const cell = (m, i, j) => {
  if (i < 0 || j < 0 || i >= m.w || j >= m.h) return false;
  const k = j * m.w + i;
  return (m.bits[k >> 3] & (0x80 >> (k & 7))) !== 0;
};

export function congestedAt(m, lon, lat) {
  if (!m) return false;
  return cell(m, Math.floor((lon - m.lon0) / m.step), Math.floor((lat - m.lat0) / m.step));
}

// C'è un centro abitato entro rM metri? (una cella conta se il suo punto più vicino è entro rM)
export function congestedNear(m, lon, lat, rM = SERA_RADIUS_M) {
  if (!m) return false;
  const kLat = 111200, kLon = 111320 * Math.cos(lat * Math.PI / 180);
  const di = Math.ceil(rM / kLon / m.step) + 1, dj = Math.ceil(rM / kLat / m.step) + 1;
  const ic = Math.floor((lon - m.lon0) / m.step), jc = Math.floor((lat - m.lat0) / m.step);
  for (let j = jc - dj; j <= jc + dj; j++) for (let i = ic - di; i <= ic + di; i++) {
    if (!cell(m, i, j)) continue;
    const x0 = m.lon0 + i * m.step, y0 = m.lat0 + j * m.step;
    const dx = Math.max(x0 - lon, 0, lon - (x0 + m.step)) * kLon, dy = Math.max(y0 - lat, 0, lat - (y0 + m.step)) * kLat;
    if (dx * dx + dy * dy <= rM * rM) return true;
  }
  return false;
}

// Quota minima (ft) sopra un centro abitato, o null se entro 600 m non c'è un centro abitato.
// terrMaxFt: rilievo più alto entro 600 m; obstTopFt: sommità dell'ostacolo noto più alto entro 600 m (o -Infinity).
export function congestedMinFt(m, lon, lat, terrMaxFt, obstTopFt = -Infinity) {
  if (!congestedNear(m, lon, lat) || !Number.isFinite(terrMaxFt)) return null;
  return Math.max(terrMaxFt + UNKNOWN_BUILDING_FT, Number.isFinite(obstTopFt) ? obstTopFt : -Infinity) + SERA_CONGESTED_FT;
}

// Il primo punto di un tratto da a a b in cui la quota (altAtM(d), d in metri dall'inizio) è sotto la minima sopra un
// centro abitato. minAt(lon, lat) restituisce la quota minima o null. Passo stepM. null se il tratto va bene.
export function legCongested(a, b, lenM, altAtM, minAt, stepM = 200) {
  const n = Math.max(1, Math.ceil(lenM / stepM));
  let worst = null;
  for (let k = 0; k <= n; k++) {
    const f = k / n, lon = a.lon + (b.lon - a.lon) * f, lat = a.lat + (b.lat - a.lat) * f, d = lenM * f;
    const req = minAt(lon, lat);
    if (req === null) continue;
    const alt = altAtM(d);
    if (Number.isFinite(alt) && alt < req && (!worst || req - alt > worst.shortFt)) worst = { lon, lat, d, reqFt: req, altFt: alt, shortFt: req - alt };
  }
  return worst;
}
