// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Margine verticale (dalla 0.28.0): quanto spazio libero c'è sotto e sopra l'aereo, nel punto in cui si trova.
// Sotto: terreno, ostacoli entro 600 m, zone sotto di te da non toccare (tetto di un'area protetta, di una zona
// vietata o regolamentata). Sopra: limite VDS del giorno, base degli spazi da non toccare. Regole pure, verificate dai
// test (tests/margine.test.js): la striscia le disegna e basta. Codice di fringuello79 di Avezzano.
//
// Non sostituisce gli avvisi (rules.js), che guardano avanti lungo la rotta: qui c'è solo la verticale del punto.

export const WARN_EXTRA_FT = 200;     // sotto il margine dal terreno + 200 ft: attenzione; sotto il margine: grave

// spaces: spazi che contengono la posizione in pianta, ciascuno { name, cat, need, lo, hi } con lo/hi in ft AMSL già
// calcolati col terreno del punto (airspace.js limitFt). need come in entryRule: 'nessuno' non conta.
// marginFt: margine dal terreno scelto dal pilota (alerts.js terrainAlertConfig). airborne: in volo (a terra niente
// livelli di allarme sul terreno).
export function verticalPicture({ altFt, terrFt, obstFt = NaN, vdsLimFt = NaN, spaces = [], marginFt = 300, airborne = true }) {
  if (!Number.isFinite(altFt) || !Number.isFinite(terrFt)) return null;
  const S = spaces.filter(s => s && s.need !== 'nessuno' && Number.isFinite(s.lo) && Number.isFinite(s.hi) && s.hi > s.lo);
  // sotto: il più alto fra terreno, ostacolo e tetto delle zone da non toccare che stanno sotto l'aereo
  let below = { ft: terrFt, what: 'terreno' };
  if (Number.isFinite(obstFt) && obstFt > below.ft) below = { ft: obstFt, what: 'ostacolo' };
  for (const s of S) {
    if (s.hi <= altFt && ['P', 'R', 'PARK'].includes(s.cat) && s.hi > below.ft) below = { ft: s.hi, what: s.name, cat: s.cat, space: true };
  }
  below.clear = altFt - below.ft;
  // sopra: il più basso fra limite VDS e base delle zone da non toccare sopra l'aereo
  let above = null;
  if (Number.isFinite(vdsLimFt)) above = { ft: vdsLimFt, what: 'limite VDS' };
  for (const s of S) {
    if (s.lo > altFt && (!above || s.lo < above.ft)) above = { ft: s.lo, what: s.name, cat: s.cat, space: true };
  }
  if (above) above.clear = above.ft - altFt;
  const inside = S.filter(s => s.lo <= altFt && altFt <= s.hi);
  // livello: dal terreno o dall'ostacolo conta il margine del pilota; dalle zone e dal limite VDS conta stare fuori
  let lvl = 'ok';
  const terrLike = !below.space;
  if (airborne && terrLike && below.clear < marginFt) lvl = 'crit';
  else if (airborne && terrLike && below.clear < marginFt + WARN_EXTRA_FT) lvl = 'warn';
  if (below.space && below.clear < 0) lvl = 'crit';
  if (above && above.clear < 0) lvl = 'crit';
  else if (above && above.clear < WARN_EXTRA_FT && lvl === 'ok') lvl = 'warn';
  // dentro una zona: vietata, regolamentata o proibita per te → grave; le altre (area protetta, controllato con
  // autorizzazione, radio) → attenzione, come nella regola d'ingresso (airspace.js entryRule)
  if (inside.some(s => ['P', 'R'].includes(s.cat) || s.need === 'vietato')) lvl = 'crit';
  else if (inside.length && lvl === 'ok') lvl = 'warn';
  return { altFt, below, above, inside, lvl, scale: tapeScale(altFt, below.ft, above?.ft) };
}

// Finestra di quote da disegnare: l'aereo dentro, il pavimento e (se non lontanissimo) il soffitto visibili.
// Almeno 1500 ft, al massimo 8000 ft; arrotondata a 100 ft.
export function tapeScale(altFt, floorFt, ceilFt = NaN) {
  let lo = Math.min(altFt, floorFt) - 300, hi = altFt + 600;
  if (Number.isFinite(ceilFt) && ceilFt - altFt <= 4000) hi = Math.max(hi, ceilFt + 300);
  if (hi - lo < 1500) { const c = (hi + lo) / 2; lo = c - 750; hi = c + 750; }
  if (hi - lo > 8000) lo = hi - 8000;
  return { lo: Math.floor(lo / 100) * 100, hi: Math.ceil(hi / 100) * 100 };
}

// Testi brevi per la striscia (numeri arrotondati a 10 ft, come gli strumenti)
const r10 = x => Math.round(x / 10) * 10;
export function marginTexts(p) {
  if (!p) return null;
  const b = p.below, a = p.above;
  return {
    below: b.clear >= 0 ? `${r10(b.clear)} ft sopra ${b.space ? b.what : b.what === 'ostacolo' ? 'l’ostacolo' : 'il terreno'}` : `${r10(-b.clear)} ft dentro ${b.space ? b.what : b.what === 'ostacolo' ? 'l’ostacolo' : 'il terreno'}`,
    above: !a ? 'niente sopra' : a.clear >= 0 ? `${r10(a.clear)} ft sotto ${a.space ? a.what : 'il limite VDS'}` : `${r10(-a.clear)} ft oltre ${a.space ? a.what : 'il limite VDS'}`,
  };
}
