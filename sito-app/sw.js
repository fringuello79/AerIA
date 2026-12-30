// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Uso senza rete della versione web: conserva programma, carte e dati con la loro impronta SHA-256. L'elenco dei file
// lo scrive tools/sito_app.mjs: se cambia un file cambia questo servizio, e si riscarica solo ciò che è cambiato.
// Codice originale di fringuello79 di Avezzano.
const FILE = /*ELENCO*/{}/*FINE*/;
const DEPOSITO = 'aeria-web';
const base = new URL('./', self.location).href;
const chiave = f => `${base}${f}?h=${FILE[f]}`;
// programma: serve tutto per partire; carte e dati arrivano dopo, chiesti dalla pagina
const programma = f => !/^(data|pdfjs)\//.test(f);

async function impronta(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...d.slice(0, 10)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// scarica un file e lo conserva solo se è proprio quello dell'elenco
async function prendi(f) {
  const r = await fetch(chiave(f), { cache: 'no-cache' });
  if (!r.ok) return { r, buono: false };
  const buf = await r.clone().arrayBuffer(), buono = (await impronta(buf)) === FILE[f];
  if (buono) await (await caches.open(DEPOSITO)).put(chiave(f), r.clone()).catch(() => {});
  return { r, buono };
}
async function mancanti() {
  const c = await caches.open(DEPOSITO), ho = new Set((await c.keys()).map(k => k.url));
  return Object.keys(FILE).filter(f => !ho.has(chiave(f)));
}
// si butta il vecchio solo quando il nuovo c'è tutto: senza rete, dati vecchi sono meglio di nessun dato
async function pulisci() {
  const c = await caches.open(DEPOSITO), buone = new Set(Object.keys(FILE).map(chiave));
  for (const k of await c.keys()) if (!buone.has(k.url)) await c.delete(k);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const lista = (await mancanti()).filter(programma);
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (lista.length) { const f = lista.shift(); if (!(await prendi(f)).buono) throw new Error(`file non valido: ${f}`); }
  }));
})()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => {
  if (e.data?.tipo === 'attiva') self.skipWaiting();
  else if (e.data?.tipo === 'mancano') e.waitUntil((async () => {
    const m = await mancanti();
    if (!m.length) await pulisci();
    e.ports[0].postMessage({ mancano: m });
  })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(base)) return;   // meteo e altri siti: sempre dalla rete
  const f = decodeURIComponent(u.href.slice(base.length).split(/[?#]/)[0]) || 'index.html';
  if (!Object.hasOwn(FILE, f)) return;
  e.respondWith((async () => {
    const c = await caches.open(DEPOSITO), ho = await c.match(chiave(f));
    if (ho) return ho;
    try { const { r } = await prendi(f); if (r.ok) return r; } catch { /* senza rete */ }
    return (await c.match(`${base}${f}`, { ignoreSearch: true })) || Response.error();
  })());
});
