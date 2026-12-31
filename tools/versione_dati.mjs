// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Versione di soli dati (dalla 0.27.0), dal workflow «Accetta i dati aeronautici».
//
// I dati aeronautici arrivano sui tablet solo dentro l'app: accettarli senza una versione nuova lasciava sul tablet
// i dati vecchi, e il semaforo «Dati» giallo. Questo strumento alza la versione di correzione (0.27.0 → 0.27.1),
// la scrive in package.json, version.js e README, e apre la voce del registro con il riepilogo del confronto.
// Uso: node tools/versione_dati.mjs --data AAAA-MM-GG --riepilogo FILE [--oggi AAAA-MM-GG] [--commit SHA]
// Firma: fringuello79 di Avezzano.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseChangelog } from './rilascio.mjs';

export function bumpPatch(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) throw new Error(`versione non valida: ${v}`);
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

// Dal rapporto di confronto (Markdown) le righe di riepilogo: categorie scartate e conteggi
export function summary(report) {
  const L = String(report || '').split('\n'), out = [];
  const disc = L.filter(l => /^- \*\*[^*]+\*\*: da \d+ a \d+/.test(l)).map(l => l.replace(/^- /, ''));
  if (disc.length) out.push(`- Scartati per un calo anomalo nell'export, tenuti quelli di prima: ${disc.join('; ')}.`);
  const asp = L.find(l => /^Prima \d+, dopo \d+:/.test(l));
  if (asp) out.push(`- Spazi aerei: ${asp.replace(/^Prima /, 'prima ')}`);
  for (const l of L.filter(l => /^- \*\*(airports|navaids|reportingPoints|obstacles)\*\*: prima/.test(l))) {
    const name = { airports: 'Campi', navaids: 'Radioassistenze', reportingPoints: 'Punti di riporto', obstacles: 'Ostacoli' }[/\*\*(\w+)\*\*/.exec(l)[1]];
    out.push(`- ${name}: ${l.replace(/^- \*\*\w+\*\*: /, '')}`);
  }
  return out;
}

export function apply({ root = '.', date, report, today, commit }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('serve --data AAAA-MM-GG (data dei dati openAIP)');
  const pkgP = `${root}/package.json`, verP = `${root}/web-prototype/src/version.js`, readP = `${root}/README.md`, logP = `${root}/CHANGELOG.md`;
  const pkg = JSON.parse(readFileSync(pkgP, 'utf8')), from = pkg.version, to = bumpPatch(from);
  const log = readFileSync(logP, 'utf8'), top = parseChangelog(log)[0];
  if (!top || top.version !== from) throw new Error(`il registro comincia con ${top?.version}, package.json dice ${from}`);
  pkg.version = to;
  writeFileSync(pkgP, JSON.stringify(pkg, null, 2) + '\n');
  writeFileSync(verP, readFileSync(verP, 'utf8').replace(`VERSION = '${from}'`, `VERSION = '${to}'`));
  writeFileSync(readP, readFileSync(readP, 'utf8').replace(`Versione attuale: **${from}**`, `Versione attuale: **${to}**`));
  const head = `## [${from}] - ${top.date}`;
  const i = log.indexOf(head);
  const lines = summary(report);
  const entry = [`## [${to}] - ${today}`, '',
    `Solo dati aeronautici, accettati con il workflow «Accetta i dati aeronautici» (scheda di revisione nella segnalazione`,
    `della proposta). Il programma è quello della ${from}.`, '',
    // la riga «- **Titolo**» serve alle novità della pagina e dell'app: senza, la versione non si pubblica
    `- **Dati aeronautici aggiornati**: export openAIP del ${date.split('-').reverse().join('/')}.`, ...lines, '', ''].join('\n');
  const old = top.commit ? head : `${head}${commit ? ` · commit ${commit}` : ''}`;
  const rest = log.slice(i).replace(new RegExp(`^## \\[${from.replace(/\./g, '\\.')}\\] - ${top.date}(?: · commit [0-9a-f]{40})?`), top.commit ? `${head} · commit ${top.commit}` : old);
  writeFileSync(logP, log.slice(0, i) + entry + rest);
  return { from, to };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const commit = arg('--commit') || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const today = arg('--oggi') || new Date().toISOString().slice(0, 10);
  const report = arg('--riepilogo') ? readFileSync(arg('--riepilogo'), 'utf8') : '';
  const r = apply({ date: arg('--data'), report, today, commit });
  console.log(`${r.from} → ${r.to}`);
}
