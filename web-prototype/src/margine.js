// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Margine verticale (dalla 0.28.0): quanto spazio libero c'è sotto e sopra l'aereo, nel punto in cui si trova.
// Sotto: terreno, ostacoli entro 600 m, zone sotto di te da non toccare (tetto di un'area protetta, di una zona
// vietata o regolamentata). Sopra: limite VDS del giorno, base degli spazi da non toccare. Regole pure, verificate dai
// test (tests/margine.test.js): la striscia le disegna e basta. Codice di fringuello79 di Avezzano.
//
// Non sostituisce gli avvisi (rules.js), che guardano avanti lungo la rotta: qui c'è solo la verticale del punto.

export const WARN_EXTRA_FT = 200;     // sotto il margine dal terreno + 200 ft: attenzione; sotto il margine: grave
export const OBST_WARN_FT = 500;     // dall'ostacolo attenzione sotto 500 ft, come l'avviso di rules.js (lookahead)
const RANK = { ok: 0, warn: 1, crit: 2 };

// spaces: spazi che contengono la posizione in pianta, ciascuno { name, cat, need, lo, hi } con lo/hi in ft AMSL già
// calcolati col terreno del punto (airspace.js limitFt); sfc: parte dal suolo, quindi non sta mai «sopra» l'aereo. need come in entryRule: 'nessuno' non conta.
// marginFt: margine dal terreno scelto dal pilota (alerts.js terrainAlertConfig). airborne: in volo (a terra niente
// livelli di allarme sul terreno).
export function verticalPicture({ altFt, terrFt, obstFt = NaN, vdsLimFt = NaN, spaces = [], marginFt = 300, airborne = true }) {
  if (!Number.isFinite(altFt) || !Number.isFinite(terrFt)) return null;
  const S = spaces.filter(s => s && s.need !== 'nessuno' && Number.isFinite(s.lo) && Number.isFinite(s.hi) && s.hi > s.lo);
  // sotto: terreno, ostacolo e tetto delle zone da non toccare che stanno sotto l'aereo, ciascuno con il suo livello.
  // Si mostra quello col livello peggiore e, a pari livello, il più alto: così una zona sotto l'aereo non nasconde mai
  // un ostacolo o un terreno troppo vicini (prima della correzione del controllo 0.28.0 accadeva).
  const lvBelow = (clear, solid) => {
    if (!solid) return clear < 0 ? 'crit' : clear < WARN_EXTRA_FT ? 'warn' : 'ok';
    if (!airborne) return 'ok';
    if (clear < marginFt) return 'crit';
    return clear < (solid === 'ostacolo' ? Math.max(marginFt + WARN_EXTRA_FT, OBST_WARN_FT) : marginFt + WARN_EXTRA_FT) ? 'warn' : 'ok';
  };
  const cands = [{ ft: terrFt, what: 'terreno' }];
  if (Number.isFinite(obstFt)) cands.push({ ft: obstFt, what: 'ostacolo' });
  for (const s of S) if (s.hi <= altFt && ['P', 'R', 'PARK'].includes(s.cat)) cands.push({ ft: s.hi, what: s.name, cat: s.cat, space: true });
  for (const c of cands) { c.clear = altFt - c.ft; c.lvl = lvBelow(c.clear, c.space ? null : c.what); }
  const below = cands.reduce((a, c) => (RANK[c.lvl] > RANK[a.lvl] || (RANK[c.lvl] === RANK[a.lvl] && c.ft > a.ft) ? c : a));
  // sopra: il più basso fra limite VDS e base delle zone da non toccare sopra l'aereo
  let above = null;
  if (Number.isFinite(vdsLimFt)) above = { ft: vdsLimFt, what: 'limite VDS' };
  for (const s of S) {
    if (s.lo > altFt && !s.sfc && (!above || s.lo < above.ft)) above = { ft: s.lo, what: s.name, cat: s.cat, space: true };
  }
  if (above) { above.clear = above.ft - altFt; above.lvl = above.clear < 0 ? 'crit' : above.clear < WARN_EXTRA_FT ? 'warn' : 'ok'; }
  const inside = S.filter(s => (s.sfc || s.lo <= altFt) && altFt <= s.hi);
  // dentro una zona: vietata, regolamentata o proibita per te → grave; le altre (area protetta, controllato con
  // autorizzazione, radio) → attenzione, come nella regola d'ingresso (airspace.js entryRule)
  const insideLvl = inside.some(s => ['P', 'R'].includes(s.cat) || s.need === 'vietato') ? 'crit' : inside.length ? 'warn' : 'ok';
  const lvl = [below.lvl, above?.lvl || 'ok', insideLvl].reduce((a, b) => (RANK[b] > RANK[a] ? b : a));
  return { altFt, terrFt, obstFt, below, above, inside, lvl, scale: tapeScale(altFt, below.ft, above?.ft) };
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
