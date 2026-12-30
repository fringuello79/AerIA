// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Codice originale di fringuello79 di Avezzano.
// Pagina di presentazione: legge dai rilasci di GitHub l'APK più recente (versione, data, peso, impronta SHA-256,
// novità) e lo mette nei pulsanti di download. Senza rete o senza risposta resta il collegamento al ramo «apk».

export const REPO = 'fringuello79/AerIA';
export const API = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
export const APK_RAMO = `https://raw.githubusercontent.com/${REPO}/apk/AerIA-VFR-prova.apk`;
export const PAGINA_RILASCI = `https://github.com/${REPO}/releases`;

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre',
  'novembre', 'dicembre'];

/** Il rilascio più recente (non bozza) con un APK allegato da GitHub: { versione, data, apk, peso, sha, note }. */
export function sceltaRilascio(lista) {
  for (const rel of Array.isArray(lista) ? lista : []) {
    if (!rel || rel.draft) continue;
    const apk = (rel.assets || []).find((a) => a && /\.apk$/i.test(a.name || '')
      && /^https:\/\/github\.com\/fringuello79\/[^/]+\/releases\/download\//.test(a.browser_download_url || ''));
    if (!apk) continue;
    return {
      versione: String(rel.tag_name || '').replace(/^v/, ''),
      data: rel.published_at || rel.created_at || '',
      apk: apk.browser_download_url,
      nome: apk.name,
      peso: apk.size || 0,
      sha: impronta(rel.body),
      note: rel.body || '',
    };
  }
  return null;
}

/** Impronta SHA-256 dell'APK scritta in fondo alle note del rilascio. */
export function impronta(testo) {
  const m = String(testo || '').match(/SHA-256:\s*([0-9a-f]{64})\b/i);
  return m ? m[1].toLowerCase() : '';
}

/** 19 dicembre 2026 */
export function dataItaliana(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${MESI[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** 85,3 MB */
export function pesoMB(byte) {
  return byte > 0 ? `${(byte / 1048576).toFixed(1).replace('.', ',')} MB` : '';
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const pulito = (s) => s.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();

/** Le novità del registro: [{ titolo, testo }] dalle righe «- **Titolo** testo…», al massimo `max` (le prime del registro). */
export function novita(note, max = 4) {
  const out = [];
  const righe = String(note || '').split(/\r?\n/);
  for (let i = 0; i < righe.length && out.length < max; i++) {
    const m = righe[i].match(/^\s*-\s+\*\*(.+?)\*\*\s*(.*)$/);
    if (!m) continue;
    let testo = m[2];
    for (let j = i + 1; j < righe.length && /^\s{2,}\S/.test(righe[j]); j++) testo += ` ${righe[j].trim()}`;
    // senza la parentesi iniziale con i nomi dei file e senza la punteggiatura che la segue
    testo = pulito(testo.trim().replace(/^\([^)]*\)/, '').replace(/^[\s.:;,–-]+/, ''));
    const frase = testo.match(/^.*?[.;](?=\s|$)/);
    let breve = (frase ? frase[0] : testo).replace(/[.;]$/, '');
    if (breve.length > 160) breve = `${breve.slice(0, 157).replace(/\s+\S*$/, '')}…`;
    if (breve) breve = breve[0].toUpperCase() + breve.slice(1);
    out.push({ titolo: pulito(m[1]).replace(/[.:]$/, ''), testo: breve });
  }
  return out;
}

// ---------------------------------------------------------------- pagina
function mostra(r) {
  const info = [r.versione && `Versione ${r.versione}`, dataItaliana(r.data), pesoMB(r.peso)].filter(Boolean).join(' · ');
  for (const a of document.querySelectorAll('[data-apk]')) {
    a.href = r.apk;
    a.setAttribute('download', r.nome);
  }
  for (const el of document.querySelectorAll('[data-info]')) el.textContent = info;
  for (const el of document.querySelectorAll('[data-versione]')) el.textContent = r.versione;
  const sha = document.getElementById('sha-apk');
  if (sha && r.sha) {
    sha.textContent = r.sha;
    sha.closest('[hidden]')?.removeAttribute('hidden');
  }
  const lista = document.getElementById('novita-lista');
  const n = novita(r.note);
  if (lista && n.length) {
    lista.innerHTML = n.map((x) => `<li><strong>${esc(x.titolo)}</strong>${x.testo ? `<span>${esc(x.testo)}</span>` : ''}</li>`).join('');
    document.getElementById('novita')?.removeAttribute('hidden');
  }
}

/** Avanzamento di un tratto: 0 quando entra dal basso, 1 quando arriva a metà schermo. */
export function avanzamento(top, altezzaSchermo) {
  const t = (altezzaSchermo * 0.92 - top) / (altezzaSchermo * 0.5);
  return Math.max(0, Math.min(1, t));
}

// tratti di rotta fra le sezioni: si disegnano scorrendo la pagina, con l'aereo in testa
function rotte() {
  const ridotto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tratti = [...document.querySelectorAll('[data-leg]')].map((el) => {
    const p = el.querySelector('.r');
    const L = p.getTotalLength();
    p.style.strokeDasharray = `${L}`;
    return { el, p, L, aereo: el.querySelector('.aereo') };
  });
  const barra = document.querySelector('.progress i');
  let atteso = false;
  const disegna = () => {
    atteso = false;
    const h = window.innerHeight;
    for (const d of tratti) {
      const t = ridotto ? 1 : avanzamento(d.el.getBoundingClientRect().top, h);
      d.p.style.strokeDashoffset = `${d.L * (1 - t)}`;
      const a = d.p.getPointAtLength(d.L * t);
      const b = d.p.getPointAtLength(Math.min(d.L, d.L * t + 2));
      const c = t >= 1 ? d.p.getPointAtLength(d.L - 2) : a;
      const ang = Math.atan2(b.y - c.y, b.x - c.x) * 180 / Math.PI;
      d.aereo.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
      d.aereo.style.opacity = t > 0.01 ? 1 : 0;
      d.el.classList.toggle('arrivato', t >= 0.99);
    }
    if (barra) {
      const tot = document.documentElement.scrollHeight - h;
      barra.style.transform = `scaleX(${tot > 0 ? Math.min(1, window.scrollY / tot) : 0})`;
    }
  };
  const chiedi = () => { if (!atteso) { atteso = true; requestAnimationFrame(disegna); } };
  addEventListener('scroll', chiedi, { passive: true });
  addEventListener('resize', chiedi);
  disegna();
}

/** L'APK serve solo su Android: altrove va in primo piano la versione nel browser. */
export const soloBrowser = (ua) => !/Android/i.test(String(ua || ''));

async function avvia() {
  rotte();
  if (soloBrowser(navigator.userAgent)) {
    for (const a of document.querySelectorAll('.cta [data-apk]')) a.classList.replace('btn-primary', 'btn-ghost');
    for (const a of document.querySelectorAll('.cta [data-web]')) a.classList.replace('btn-ghost', 'btn-primary');
    const t = document.querySelector('[data-testa]');
    if (t) { t.removeAttribute('data-apk'); t.setAttribute('href', 'app/'); t.textContent = 'Apri'; }
  }
  // anteprima del prodotto: schede
  const schede = [...document.querySelectorAll('.tour-tab')];
  const scegli = (t) => {
    for (const x of schede) {
      const on = x === t;
      x.setAttribute('aria-selected', on);
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
    }
  };
  schede.forEach((t, i) => {
    t.addEventListener('click', () => scegli(t));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const n = schede[(i + d + schede.length) % schede.length];
      scegli(n);
      n.focus();
    });
  });
  // comparsa morbida delle sezioni
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver((voci) => voci.forEach((v) => {
      if (v.isIntersecting) { v.target.classList.add('in'); io.unobserve(v.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
  } else {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
  }
  try {
    const risposta = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!risposta.ok) return;
    const r = sceltaRilascio(await risposta.json());
    if (r) mostra(r);
  } catch {
    // resta il collegamento al ramo «apk»
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia);
  else avvia();
}
