// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Prepara la versione web di AerIA per GitHub Pages: copia l'app (web-prototype/, che resta com'è per Android),
// aggiunge i file di sito-app/ e scrive l'elenco dei file con le impronte per l'uso senza rete.
// Uso: node tools/sito_app.mjs <cartella di uscita>   (prima: pacchetto «centro» in web-prototype/data/centro)
import { cpSync, readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const impronta = buf => createHash('sha256').update(buf).digest('hex').slice(0, 20);

const VISTA = '<meta name="viewport" content="width=device-width, initial-scale=1">';
const ICONA = '<link rel="apple-touch-icon" href="./icona.png">';
const FINE = '<script type="module" src="./src/app.js"></script>';
const RADICE = '<html lang="it">';
// «maximum-scale=1»: iOS altrimenti ingrandisce la pagina a ogni campo toccato
// «viewport-fit=cover» con i margini dell'area sicura (index.html, html[data-web]): i comandi in basso stanno sopra la
// barra della Home dell'iPhone e fuori dalla tacca, invece di dipendere da come il sistema ritaglia la pagina
const TESTA = `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#1d2833">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="AerIA VFR">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<link rel="manifest" href="./manifest.webmanifest">`;
export function paginaWeb(html) {
  for (const p of [VISTA, ICONA, FINE, RADICE]) if (html.split(p).length !== 2) throw new Error(`index.html: non trovo (una volta sola) ${p}`);
  return html.replace(RADICE, '<html lang="it" data-web="1">').replace(VISTA, TESTA).replace(ICONA, ICONA.replace('icona.png', 'icona-home.png')).replace(FINE, `${FINE}\n<script type="module" src="./web.js"></script>`);
}
export const elencoFile = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
  .map(d => relative(dir, join(d.parentPath, d.name)).replaceAll('\\', '/')).sort();

export function prepara(out, { root = ROOT } = {}) {
  const app = join(root, 'web-prototype'), web = join(root, 'sito-app');
  // senza terreno l'app partirebbe col solo ripiego: meglio non pubblicare
  const reg = join(app, 'data/centro/region.json');
  if (!existsSync(reg)) throw new Error('manca il pacchetto «Italia centrale» (ramo «pacchetti») in web-prototype/data/centro');
  const t = JSON.parse(readFileSync(reg, 'utf8')).terrain;
  for (const f of [t.overview.file, ...t.tiles.map(x => x.file)]) if (!existsSync(join(app, 'data/centro', f))) throw new Error(`manca il terreno ${f}`);
  rmSync(out, { recursive: true, force: true });
  cpSync(app, out, { recursive: true });
  writeFileSync(join(out, 'index.html'), paginaWeb(readFileSync(join(app, 'index.html'), 'utf8')));
  for (const f of ['web.js', 'icona-home.png']) cpSync(join(web, f), join(out, f));   // icona senza trasparenze: iOS le farebbe nere
  const png = readFileSync(join(out, 'icona.png'));
  writeFileSync(join(out, 'manifest.webmanifest'), readFileSync(join(web, 'manifest.webmanifest'), 'utf8').replace('MISURA', `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`));
  const elenco = Object.fromEntries(elencoFile(out).map(f => [f, impronta(readFileSync(join(out, f)))]));
  writeFileSync(join(out, 'sw.js'), readFileSync(join(web, 'sw.js'), 'utf8').replace('/*ELENCO*/{}/*FINE*/', () => JSON.stringify(elenco)));
  return elenco;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('uso: node tools/sito_app.mjs <cartella di uscita>'); process.exit(1); }
  console.log(`versione web pronta: ${Object.keys(prepara(process.argv[2])).length} file`);
}
