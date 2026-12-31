// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Versione web di AerIA (iPhone, iPad, computer): installazione sulla schermata Home, uso senza rete, versioni nuove.
// Nell'app Android questo file non c'è. Codice originale di fringuello79 di Avezzano.
import { VERSION } from './src/version.js';

const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installata = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const inVolo = () => document.body.classList.contains('fly-on');

// ---------------------------------------------------------------- riquadro dei messaggi
const box = document.createElement('div');
box.id = 'webmsg'; box.setAttribute('role', 'status'); box.hidden = true;
const stile = document.createElement('style');
stile.textContent = `#webmsg { position: fixed; z-index: 9000; left: 50%; top: calc(var(--head, 52px) + 8px); transform: translateX(-50%);
  width: max-content; max-width: min(92vw, 440px); box-sizing: border-box; padding: 10px 12px; border-radius: 6px; display: flex; gap: 10px;
  align-items: center; font: 14px/1.35 system-ui, -apple-system, sans-serif; color: #eef2f6; background: #1d2833; box-shadow: 0 3px 14px rgba(0,0,0,.35); }
#webmsg[hidden] { display: none; }
#webmsg button { flex: none; min-height: 44px; min-width: 44px; padding: 0 12px; border: 0; border-radius: 4px; font: inherit; font-weight: 600; color: #fff; background: #0a5fb4; }`;
document.head.append(stile); document.body.append(box);
let nascondi = 0;
function mostra(testo, { tasto = '', fai = null, ms = 0 } = {}) {
  clearTimeout(nascondi);
  box.replaceChildren(Object.assign(document.createElement('span'), { textContent: testo }));
  if (tasto) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: tasto });
    b.onclick = () => { box.hidden = true; fai?.(); };
    box.append(b);
  }
  box.hidden = false;
  if (ms) nascondi = setTimeout(() => { box.hidden = true; }, ms);
}

// ---------------------------------------------------------------- voce: iOS la concede solo dopo un tocco
addEventListener('pointerup', () => {
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { /* senza voce restano i suoni */ }
}, { once: true });

// ---------------------------------------------------------------- in volo: una pagina web si ferma a schermo spento
let detto = false;
new MutationObserver(() => {
  if (!inVolo() || detto) return;
  detto = true;
  mostra('Tieni AerIA davanti e lo schermo acceso: a schermo spento, o passando a un’altra app, GPS e avvisi si fermano.', { tasto: 'Ho capito', ms: 12000 });
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// ---------------------------------------------------------------- uso senza rete e versioni nuove
const chiedi = (sw, tipo) => new Promise((ok, no) => {
  const c = new MessageChannel(), t = setTimeout(() => no(new Error('nessuna risposta')), 8000);
  c.port1.onmessage = e => { clearTimeout(t); ok(e.data); };
  sw.postMessage({ tipo }, [c.port2]);
});
let scarico = false;
async function scaricaDati() {
  const sw = navigator.serviceWorker.controller;
  if (!sw || scarico || navigator.onLine === false) return;
  scarico = true;
  try {
    const { mancano } = await chiedi(sw, 'mancano');
    if (!mancano.length) return;
    let fatti = 0;
    const coda = [...mancano], avanza = () => { if (!inVolo()) mostra(`Scarico carte e dati per l’uso senza rete: ${Math.round((fatti / mancano.length) * 100)}%. Lascia aperta AerIA.`); };
    avanza();
    // tre alla volta: ogni file passa dal servizio della pagina, che ne controlla l'impronta e lo conserva
    await Promise.all([0, 1, 2].map(async () => {
      while (coda.length) {
        const f = coda.shift();
        try { await (await fetch(f)).arrayBuffer(); } catch { /* si riprova alla prossima apertura */ }
        fatti++; avanza();
      }
    }));
    const dopo = await chiedi(sw, 'mancano');
    if (inVolo()) return;
    if (!dopo.mancano.length) mostra('Carte e dati scaricati: AerIA funziona anche senza rete.', { ms: 7000 });
    else mostra('Dati per l’uso senza rete incompleti.', { tasto: 'Riprova', fai: scaricaDati });
  } catch { if (!inVolo()) mostra('Dati per l’uso senza rete non scaricati.', { tasto: 'Riprova', fai: scaricaDati }); }
  finally { scarico = false; }
}
let voluto = false;
// La versione nuova si applica da sola (0.31.0) se dall'apertura, o dal ritorno in primo piano, non si è ancora toccato
// nulla: la rotta è salvata e torna dopo il ricarico. A lavoro iniziato si propone col tasto; in volo mai. Una sola
// volta al minuto, perché un errore non faccia ricaricare la pagina di continuo.
let toccato = false;
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { toccato = true; }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') toccato = false; });
const applica = reg => { voluto = true; reg.waiting?.postMessage({ tipo: 'attiva' }); };
function daSola() {
  try {
    const k = 'aeria.aggiornata', prima = Number(sessionStorage.getItem(k) || 0);
    if (toccato || Date.now() - prima < 60000) return false;
    sessionStorage.setItem(k, String(Date.now()));
    return true;
  } catch { return false; }
}
function versioneNuova(reg) {
  if (!reg.waiting || !navigator.serviceWorker.controller || inVolo()) return;
  if (daSola()) { mostra('Aggiorno AerIA alla versione nuova…', { ms: 4000 }); applica(reg); return; }
  mostra('È pronta una versione aggiornata di AerIA.', { tasto: 'Aggiorna', fai: () => applica(reg) });
}
async function avvia() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (voluto) location.reload(); });
  const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  reg.addEventListener('updatefound', () => {
    const n = reg.installing;
    n?.addEventListener('statechange', () => { if (n.state === 'installed') versioneNuova(reg); });
  });
  versioneNuova(reg);
  // «Controlla ora» (Impostazioni): qui la versione nuova è quella di questa pagina, non il pacchetto per Android
  document.addEventListener('click', async e => {
    if (!e.target.closest?.('#updCheck')) return;
    e.stopPropagation();
    const dici = (testo, opz) => { const s = document.getElementById('updStatus'); if (s) s.textContent = testo; mostra(testo, opz); };
    if (inVolo()) { dici('In volo non controllo gli aggiornamenti.', { ms: 5000 }); return; }
    if (navigator.onLine === false) { dici('Nessuna connessione: riprova quando c’è rete.', { ms: 5000 }); return; }
    dici('Controllo in corso…');
    try {
      await reg.update();
      const n = reg.installing;
      if (n) {
        dici('Scarico la versione nuova…');
        await new Promise(r => { const t = setTimeout(r, 120000); n.addEventListener('statechange', () => { if (n.state !== 'installing') { clearTimeout(t); r(); } }); });
      }
      if (reg.waiting) { dici('È pronta una versione aggiornata di AerIA.'); versioneNuova(reg); }
      else dici(`Hai l’ultima versione (${VERSION}).`, { ms: 6000 });
    } catch { dici('Controllo non riuscito: riprova tra poco.', { ms: 6000 }); }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !inVolo()) { reg.update().catch(() => {}); versioneNuova(reg); } });
  await navigator.serviceWorker.ready;
  // iOS tiene separati i dati di Safari e quelli dell'icona sulla Home: prima si installa, poi si scarica
  if (ios() && !installata()) {
    mostra('Per usare AerIA a schermo intero e senza rete: tocca Condividi, poi «Aggiungi alla schermata Home», e aprila da lì.', { tasto: 'Ho capito' });
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
  if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  setTimeout(() => { if (!reg.waiting) scaricaDati(); }, 4000);
}
avvia().catch(() => mostra('In questo browser AerIA funziona solo con la rete.', { ms: 7000 }));
