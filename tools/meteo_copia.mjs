// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Copia di METAR, TAF e SIGMET per la versione nel browser (0.31.0): li scarica dall'Aviation Weather Center e li
// scrive, uguali, in un file che il workflow «Meteo» pubblica nel ramo «meteo». Il servizio non accetta richieste dalle
// pagine web; i suoi dati sono di pubblico dominio (vedi docs/fonti-dati.md) e qui non si modificano.
// Uso: node tools/meteo_copia.mjs <file di uscita>     Codice originale di fringuello79 di Avezzano.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AWC, bboxMeteo } from '../web-prototype/src/weather.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MIN_STAZIONI = 5;      // meno stazioni di così nel rettangolo: risposta monca, la copia di prima resta
export const MARGINE_SIGMET = 3;    // gradi attorno all'area: l'app tiene quelli entro 1°

export const areaPacchetto = (root = ROOT) => {
  const b = JSON.parse(readFileSync(join(root, 'web-prototype/data/centro/pack.json'), 'utf8')).bounds;
  for (const k of ['latMin', 'latMax', 'lonMin', 'lonMax']) if (!Number.isFinite(b?.[k])) throw new Error(`pack.json: manca ${k}`);
  return b;
};
// Controlla le risposte e compone la copia. I bollettini restano come li dà il servizio; dei SIGMET del mondo si
// tengono quelli vicini all'area. isigmet = null se la richiesta non è riuscita: l'app dirà che non sono disponibili.
export function componi(metar, isigmet, area, adesso) {
  if (!Array.isArray(metar)) throw new Error('METAR: risposta non valida');
  const buoni = metar.filter(m => m && typeof m.icaoId === 'string' && Number.isFinite(m.lat) && Number.isFinite(m.lon) && Number.isFinite(m.obsTime));
  if (new Set(buoni.map(m => m.icaoId)).size < MIN_STAZIONI) throw new Error(`METAR: solo ${buoni.length} bollettini validi`);
  const g = MARGINE_SIGMET, vicino = c => c && c.lon >= area.lonMin - g && c.lon <= area.lonMax + g && c.lat >= area.latMin - g && c.lat <= area.latMax + g;
  return { fatto: new Date(adesso).toISOString(), fonte: 'aviationweather.gov (Aviation Weather Center, NOAA): bollettini non modificati', area,
    metar: buoni, isigmet: Array.isArray(isigmet) ? isigmet.filter(s => Array.isArray(s?.coords) && s.coords.some(vicino)) : null };
}

const UA = { 'User-Agent': 'AerIA-VFR (https://github.com/fringuello79/AerIA)' };
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function chiedi(url, tentativi = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (r.status === 204) return [];
      if (!r.ok) throw new Error(`errore ${r.status}`);
      return await r.json();
    } catch (e) { if (i >= tentativi) throw e; await pausa(20000); }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) { console.error('uso: node tools/meteo_copia.mjs <file di uscita>'); process.exit(1); }
  const area = areaPacchetto();
  const metar = await chiedi(`${AWC}/metar?bbox=${bboxMeteo(area)}&format=json&taf=true`);
  await pausa(2000);
  const isigmet = await chiedi(`${AWC}/isigmet?format=json`).catch(e => { console.error(`SIGMET non scaricati: ${e.message}`); return null; });
  const copia = componi(metar, isigmet, area, Date.now());
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(copia));
  console.log(`copia del meteo: ${copia.metar.length} METAR, ${copia.isigmet ? copia.isigmet.length : 'nessun'} SIGMET, ${copia.fatto}`);
}
