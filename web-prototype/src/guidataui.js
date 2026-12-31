// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Pianificazione guidata (0.31.0): la finestra con le domande. Le regole stanno in guidata.js; ricerca, rotta, quote e
// avvisi arrivano da app.js attraverso «ctx». Pensata per chi non ha mai visto un programma del genere: una domanda per
// schermata, parole comuni, nessun errore senza dire che cosa fare. Codice originale di fringuello79 di Avezzano.
import { PASSI, TIPI, SOSTE, MAX_TAPPE, bozzaNuova, pulisciBozza, vuota, tappa, manca, nonAtterro, sposta, rottaDaBozza } from './guidata.js';

const LS = 'airplanning.guidata';
export function creaGuida(ctx) {
  const { $, esc, ic } = ctx, dlg = $('pianoDlg'), box = $('pianoBody'), barra = $('pianoTap');
  let b = null, aperta = false, sceglie = false, nuovaTappa = false, cambia = false, msg = '', cerca = '', trovati = [], html = '', prova = false;
  try { b = pulisciBozza(JSON.parse(localStorage.getItem(LS) || 'null')); } catch { b = bozzaNuova(); }
  const salva = () => { try { if (vuota(b)) localStorage.removeItem(LS); else localStorage.setItem(LS, JSON.stringify(b)); } catch { /* memoria piena: la bozza vale finché l'app è aperta */ } };

  const avviso = () => (msg ? `<p class="gmsg" role="alert">${esc(msg)}</p>` : '');
  const piede = (avanti, dietro = true) => `<div class="gfoot">${dietro ? `<button type="button" class="btn" data-g="indietro">Indietro</button>` : ''}${avanti ? `<button type="button" class="btn primary" data-g="avanti">${avanti}</button>` : ''}</div>`;
  const elenco = () => (cerca.trim().length < 2 ? '' : trovati.length
    ? trovati.map((h, i) => `<button type="button" class="btn ghit" data-g="trovato" data-i="${i}"><b>${esc(h.name)}</b><small>${esc(h.che)}</small></button>`).join('')
    : `<p class="note">Non trovo «${esc(cerca.trim())}». Controlla come è scritto, prova con un paese vicino, oppure scegli sulla carta.</p>`);
  const cercaHtml = () => `<label class="gcerca">Scrivi il nome del campo o del paese
      <input type="search" id="pianoQ" autocomplete="off" autocapitalize="words" enterkeyhint="search" placeholder="per esempio Celano" value="${esc(cerca)}"></label>
    <div id="pianoHits">${elenco()}</div><button type="button" class="btn gwide" data-g="carta">${ic('pin')}Scegli sulla carta</button>`;
  const scheda = p => `<div class="gsel">${ic(p.campo ? 'field' : 'pin')}<div><b>${esc(p.name)}</b><small>${esc(p.che)}</small></div><button type="button" class="btn" data-g="cambia">Cambia</button></div>`;
  // a terra dove nei dati non c'è un campo: lo si dice e si propone il campo più vicino, senza impedirlo
  const senzaCampo = (p, i = '') => {
    if (p.campo) return '';
    const v = ctx.campoVicino(p);
    return `<div class="warn warn"><b>Qui non risulta un campo di volo</b><span class="wt">Vai avanti solo se sai di poterci decollare e atterrare.</span></div>${v ? `<button type="button" class="btn gwide" data-g="vicino" data-i="${i}">Usa il campo più vicino: ${esc(v.name)}, a ${v.km} km</button>` : ''}`;
  };
  const spunta = (id, on, testo) => `<label class="gtick"><input type="checkbox" data-gt="${id}" ${on ? 'checked' : ''}><span>${testo}</span></label>`;

  const pagine = {
    partenza() {
      const p = cambia ? null : b.partenza;
      return `<h3>Da dove parti?</h3>${avviso()}${p ? `${scheda(p)}${spunta('decollo', b.decollo, 'Decollo da qui')}
        ${b.decollo ? senzaCampo(p) : '<p class="note">Allora sei già in volo: il piano comincia da qui, senza decollo.</p>'}` : cercaHtml()}${piede('Avanti', false)}`;
    },
    arrivo() {
      const p = cambia ? null : b.arrivo;
      return `<h3>Dove atterri alla fine?</h3>${avviso()}${p ? `${scheda(p)}${spunta('atterro', true, 'Atterro qui')}${senzaCampo(p)}`
        : `${b.decollo ? `<button type="button" class="btn gwide" data-g="torno">${ic('back')}Torno da dove sono partito (${esc(b.partenza.name)})</button>` : ''}${cercaHtml()}`}${piede('Avanti')}`;
    },
    tappe() {
      if (nuovaTappa) return `<h3>Dove passi?</h3>${avviso()}${cercaHtml()}${piede('')}`;
      const n = b.tappe.length;
      return `<h3>${n ? 'Le tue tappe' : 'Passi da qualche altra parte?'}</h3>${avviso()}<ol class="gtappe">
        <li class="gcapo"><b>${esc(b.partenza.name)}</b><small>${b.decollo ? 'decollo' : 'già in volo'}</small></li>
        ${b.tappe.map((t, i) => `<li><div class="gt1"><b>${esc(t.name)}</b><small>${esc(t.che)}</small>
            ${i ? `<button type="button" class="btn icon" data-g="su" data-i="${i}" aria-label="Metti ${esc(t.name)} prima" title="Mettila prima">${ic('up')}</button>` : ''}<button type="button" class="btn icon danger" data-g="togli" data-i="${i}" aria-label="Togli ${esc(t.name)}" title="Togli">${ic('bin')}</button></div>
          <div class="gtipi" role="group" aria-label="Che cosa fai a ${esc(t.name)}">${Object.entries(TIPI).map(([k, v]) => `<button type="button" class="btn ${t.tipo === k ? 'on' : ''}" data-g="tipo" data-k="${k}" data-i="${i}" aria-pressed="${t.tipo === k}">${t.tipo === k ? ic('check') : ''}${v}</button>`).join('')}</div>
          ${t.tipo === 'fermo' ? `<label class="gsosta">Quanto ti fermi? <select data-gs="${i}">${[...new Set([...SOSTE, t.sosta])].sort((x, y) => x - y).map(m => `<option value="${m}" ${m === t.sosta ? 'selected' : ''}>${ctx.durata(m)}</option>`).join('')}</select></label>` : ''}
          ${t.tipo && t.tipo !== 'passo' ? senzaCampo(t, i) : ''}</li>`).join('')}
        <li class="gcapo"><b>${esc(b.arrivo.name)}</b><small>atterraggio finale</small></li></ol>
        ${n < MAX_TAPPE ? `<button type="button" class="btn gwide" data-g="aggiungi">${ic('plus')}Aggiungi ${n ? 'un’altra' : 'una'} tappa</button>` : ''}${piede(n ? 'Basta così, avanti' : 'No, vado diretto')}`;
    },
    riepilogo() {
      const r = ctx.riepilogo();
      const q = r.attesa ? '<p class="note">Sto controllando montagne e spazi aerei…</p>'
        : `<label class="gsosta">Quota di volo <select data-gs="quota">${r.quote.map(x => `<option value="${x.alt}" ${x.alt === r.crociera ? 'selected' : ''}>${ctx.piedi(x.alt)} ft${x.nota ? ` · ${x.nota}` : ''}</option>`).join('')}</select></label>
           ${r.sale ? `<div class="warn warn"><b>Per superare le montagne salirai fino a ${ctx.piedi(r.sale)} ft</b><span class="wt">In quei punti la quota scelta non basta: il programma l’ha già alzata.</span></div>` : ''}
           ${r.senzaTerreno ? '<div class="warn warn"><b>Terreno non caricato</b><span class="wt">Non posso controllare le montagne: scegli tu la quota e verificala.</span></div>' : r.nessuna ? '<div class="warn crit"><b>Nessuna quota va bene per tutto il volo</b><span class="wt">Torna indietro e prova ad aggiungere una tappa che giri intorno alle montagne o alle zone da evitare.</span></div>' : ''}`;
      return `<h3>Controlla il tuo volo</h3>${avviso()}<ol class="gtappe">${r.punti.map(p => `<li class="gcapo"><b>${esc(p.name)}</b><small>${esc(p.fa)}</small></li>`).join('')}</ol>
        <div class="gdati"><label class="gsosta">Voli con <select data-gs="pilota">${r.piloti.map(p => `<option value="${esc(p.v)}" ${p.on ? 'selected' : ''}>${esc(p.t)}</option>`).join('')}</select></label>
          <label class="gsosta">Giorno <input type="date" data-gs="giorno" value="${esc(r.giorno)}"></label>${q}</div>
        <p class="gtot"><b>${esc(r.distanza)}</b>${r.tempo ? ` · <b>${esc(r.tempo)}</b>${r.soste ? ' soste comprese' : ''}` : ''}<br><small>Tempo e carburante con ${esc(r.aereo)}${r.litri ? `: ${esc(r.litri)}` : ''}. L’aereo si cambia in «Piano».</small></p>
        ${r.attesa ? '' : r.gravi.length ? `<div class="wgroup">${r.gravi.length === 1 ? 'Un problema da risolvere' : `${r.gravi.length} problemi da risolvere`}</div>${r.gravi.map(ctx.avvisoHtml).join('')}` : '<div class="warn ok"><b>Nessun problema grave nei dati caricati</b></div>'}
        ${!r.attesa && r.altri.length ? `<details class="galtri"><summary>${r.altri.length === 1 ? 'Una cosa da controllare' : `${r.altri.length} cose da controllare`}</summary>${r.altri.map(ctx.avvisoHtml).join('')}</details>` : ''}
        <p class="note">AerIA ti aiuta, non decide. Prima di partire controlla meteo, NOTAM e carte ufficiali.</p>
        <div class="gfoot"><button type="button" class="btn" data-g="indietro">Cambia qualcosa</button><button type="button" class="btn primary" data-g="usa" ${r.attesa ? 'disabled' : ''}>${r.gravi.length ? 'Ho letto, usa questa rotta' : 'Va bene, usa questa rotta'}</button></div>`;
    },
  };
  function disegna(inCima = false) {
    const mostra = aperta && !sceglie;
    dlg.hidden = !mostra; barra.hidden = !(aperta && sceglie);
    if (!mostra) { html = ''; return; }
    $('pianoPasso').textContent = `Passo ${PASSI.indexOf(b.passo) + 1} di ${PASSI.length}`;
    $('pianoDaCapo').hidden = vuota(b);
    const h = pagine[b.passo]();
    if (h !== html) { const giu = box.querySelector('details.galtri')?.open; html = h; box.innerHTML = h; if (giu && box.querySelector('details.galtri')) box.querySelector('details.galtri').open = true; }
    if (inCima) dlg.querySelector('.sbox').scrollTop = 0;
  }
  function vai(passo) {
    if (passo !== 'riepilogo' && prova) { prova = false; ctx.fineProva(false); }
    b.passo = passo; msg = ''; cerca = ''; trovati = []; nuovaTappa = cambia = false; salva();
    if (passo === 'riepilogo') { prova = true; ctx.prova(rottaDaBozza(b)); }
    disegna(true);
  }
  function dai(p) {   // un punto scelto dall'elenco, sulla carta o con i tasti pronti
    if (b.passo === 'partenza') b.partenza = p;
    else if (b.passo === 'arrivo') b.arrivo = p;
    else if (b.passo === 'tappe') b.tappe.push(tappa(p));
    msg = ''; cerca = ''; trovati = []; nuovaTappa = cambia = sceglie = false; salva(); disegna(true);
  }
  function avanti() {
    if (cambia) { msg = cerca.trim().length >= 2 && trovati.length ? 'Tocca un nome dell’elenco per sceglierlo.' : 'Scegli il punto nuovo, oppure tocca «Indietro» per tenere quello di prima.'; disegna(true); return; }
    const m = manca(b, b.passo);
    if (m) { msg = cerca.trim().length >= 2 && trovati.length ? 'Tocca un nome dell’elenco per sceglierlo.' : m; disegna(true); return; }
    vai(PASSI[PASSI.indexOf(b.passo) + 1]);
  }
  function indietro() {
    if (sceglie) { sceglie = false; disegna(); return; }
    if (nuovaTappa || cambia) { nuovaTappa = cambia = false; msg = cerca = ''; trovati = []; disegna(true); return; }
    const i = PASSI.indexOf(b.passo);
    if (i > 0) vai(PASSI[i - 1]); else chiudi();
  }
  function chiudi() {
    if (prova) { prova = false; ctx.fineProva(false); }
    aperta = sceglie = false; salva(); disegna();
  }
  function apri() {
    const no = ctx.impedito(); if (no) { ctx.toast(no, 6000); return; }
    aperta = true; sceglie = false; msg = '';
    if (vuota(b)) { b = bozzaNuova(); vai('partenza'); } else vai(b.passo);
  }
  dlg.addEventListener('click', e => {
    const t = e.target.closest('[data-g]'); if (!t) return;
    const i = Number(t.dataset.i), k = t.dataset.g;
    if (k === 'chiudi') chiudi();
    else if (k === 'dacapo') { if (prova) { prova = false; ctx.fineProva(false); } b = bozzaNuova(); vai('partenza'); }
    else if (k === 'avanti') avanti();
    else if (k === 'indietro') indietro();
    else if (k === 'trovato' && trovati[i]) dai(trovati[i].p);
    else if (k === 'carta') { sceglie = true; $('pianoTapTxt').textContent = b.passo === 'partenza' ? 'Tocca sulla carta il punto da cui parti' : b.passo === 'arrivo' ? 'Tocca sulla carta il punto dove atterri' : 'Tocca sulla carta il punto dove passi'; disegna(); ctx.liberaCarta(); }
    else if (k === 'cambia') { cambia = true; msg = ''; disegna(true); }
    else if (k === 'torno') dai({ ...b.partenza });
    else if (k === 'aggiungi') { nuovaTappa = true; msg = ''; disegna(true); }
    else if (k === 'vicino') {
      const v = ctx.campoVicino(b.passo === 'tappe' ? b.tappe[i] : b[b.passo]); if (!v) return;
      if (b.passo === 'tappe') { const q = b.tappe[i]; b.tappe[i] = tappa(v.p, q.tipo, q.sosta); salva(); disegna(); } else dai(v.p);
    } else if (k === 'tipo') { b.tappe[i].tipo = t.dataset.k; msg = ''; salva(); disegna(); }
    else if (k === 'togli') { b.tappe.splice(i, 1); msg = ''; salva(); disegna(); }
    else if (k === 'su') { sposta(b, i); msg = ''; salva(); disegna(); }
    else if (k === 'usa' && prova) { prova = false; b = bozzaNuova(); aperta = false; salva(); disegna(); ctx.fineProva(true); }
  });
  dlg.addEventListener('input', e => {
    if (e.target.id !== 'pianoQ') return;
    cerca = e.target.value; trovati = ctx.cerca(cerca, b.passo !== 'tappe'); $('pianoHits').innerHTML = elenco(); html = '';
  });
  dlg.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.id !== 'pianoQ') return; e.preventDefault(); if (trovati.length === 1) dai(trovati[0].p); else e.target.blur(); });
  dlg.addEventListener('change', e => {
    const t = e.target, s = t.dataset.gs;
    if (t.dataset.gt === 'decollo') { b.decollo = t.checked; salva(); disegna(); }
    else if (t.dataset.gt === 'atterro' && !t.checked) { const n = b.arrivo.name; nonAtterro(b); vai('arrivo'); msg = `Va bene: a ${n} ci passi sopra. E dove atterri?`; disegna(true); }
    else if (s === 'quota' || s === 'pilota' || s === 'giorno') { if (t.value) ctx.imposta(s, t.value); disegna(); }
    else if (s !== undefined) { b.tappe[Number(s)].sosta = Number(t.value); salva(); disegna(); }
  });
  $('pianoTapNo').addEventListener('click', () => { sceglie = false; disegna(); });
  return { apri, chiudi, indietro, aperta: () => aperta, sceglie: () => aperta && sceglie, inProva: () => prova, toccato: dai, aggiorna: () => { if (prova) disegna(); } };
}
