// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Impatto di una modifica: chi usa un file e quali prove lo controllano. Codice originale di fringuello79 di Avezzano.
//
// Legge gli import di web-prototype/src, tools e tests, i moduli nativi Android (Capacitor) e gli script Python
// lanciati dalle prove (non esegue niente). Uso:
//   node tools/impatto.mjs web-prototype/src/vprofile.js     (uno o più file; basta il nome: vprofile, PosizionePlugin)
//   node tools/impatto.mjs --nome verticalProfile             (dove compare un nome: funzione, costante)
//   node tools/impatto.mjs --tutti                            (i file più usati)
//   node tools/impatto.mjs --mappa                            (docs/architettura.md cita ogni file e solo file veri)
// Le prove: «npm test» (tutte, pochi secondi). L'interfaccia: tools/shot*.py (Chrome headless).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'web-prototype/src';
const JAVA = 'android/app/src/main/java/it/airplanning/nav';
// prove dell'interfaccia da rifare quando cambia ciò che si vede (docs/rilasci.md)
export const SHOT = ['tools/shot.py', 'tools/shot_centro.py', 'tools/shot_tocchi.py', 'tools/shot_telefono.py'];

const rel = (p) => relative(ROOT, p).split('\\').join('/');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const list = (d, re) => (existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d)).filter((n) => re.test(n)).sort().map((n) => `${d}/${n}`) : []);

/** Tutti i file del codice di AerIA (senza le librerie di altri). */
export function files() {
  return [
    ...list(SRC, /\.js$/), ...list('tools', /\.(mjs|py)$/), ...list('tests', /\.test\.js$/), ...list(JAVA, /\.java$/),
  ];
}

/** Grafo: per ogni file, i file di AerIA che usa. */
export function graph() {
  const all = files();
  const set = new Set(all);
  const plugins = {}; // nome Capacitor -> file Java
  for (const f of all.filter((x) => x.endsWith('.java'))) {
    const m = read(f).match(/@CapacitorPlugin\(\s*name\s*=\s*"(\w+)"/);
    if (m) plugins[m[1]] = f;
  }
  const javaClasses = all.filter((x) => x.endsWith('.java')).map((f) => [basename(f, '.java'), f]);
  const pyMods = all.filter((x) => x.startsWith('tools/') && x.endsWith('.py')).map((f) => [basename(f, '.py'), f]);
  const uses = {};
  for (const f of all) {
    const text = read(f);
    const out = new Set();
    if (/\.(m?js)$/.test(f)) {
      for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
        const t = rel(resolve(ROOT, dirname(f), m[1] || m[2]));
        if (set.has(t)) out.add(t);
      }
      for (const m of text.matchAll(/['"](tools\/[\w.-]+\.py)['"]/g)) if (set.has(m[1])) out.add(m[1]); // prove che lanciano Python
      for (const m of text.matchAll(/Plugins\??\.\??(\w+)/g)) if (plugins[m[1]]) out.add(plugins[m[1]]);
    } else if (f.endsWith('.java')) {
      for (const [cls, jf] of javaClasses) if (jf !== f && new RegExp(`\\b${cls}\\b`).test(text)) out.add(jf);
    } else if (f.endsWith('.py')) {
      for (const [mod, pf] of pyMods) {
        if (pf !== f && new RegExp(`^\\s*(?:from|import)\\s+${mod}\\b|["']${mod}\\.py["']`, 'm').test(text)) out.add(pf); // import o runpy
      }
    }
    uses[f] = out;
  }
  const users = {};
  for (const [f, deps] of Object.entries(uses)) for (const d of deps) (users[d] ||= new Set()).add(f);
  return { all, uses, users };
}

function closure(users, start) {
  const seen = new Set();
  const todo = [...start];
  while (todo.length) {
    for (const u of users[todo.pop()] || []) if (!seen.has(u) && !start.has(u)) { seen.add(u); todo.push(u); }
  }
  return seen;
}

export function match(all, arg) {
  const a = arg.split('\\').join('/').replace(/^\.\//, '');
  if (all.includes(a)) return [a];
  const stem = a.replace(/\.test\.js$|\.(m?js|py|java)$/, '');
  const hits = all.filter((f) => basename(f).replace(/\.test\.js$|\.(m?js|py|java)$/, '') === basename(stem));
  const code = hits.filter((f) => !f.startsWith('tests/'));
  if (/\.test\.js$/.test(a)) return hits.filter((f) => f.startsWith('tests/'));
  return code.length ? code : hits; // «vprofile» è il modulo, non la sua prova
}

export function impatto(args, log = console.log) {
  const { all, users } = graph();
  const start = new Set();
  for (const a of args) {
    const h = match(all, a);
    if (!h.length) log(`? «${a}»: nessun file con questo nome`);
    else if (h.length > 1) log(`? «${a}» è ambiguo: ${h.join(', ')}`);
    else start.add(h[0]);
  }
  if (!start.size) return 1;
  const direct = new Set([...start].flatMap((f) => [...(users[f] || [])]).filter((f) => !start.has(f)));
  const indirect = [...closure(users, start)].filter((f) => !direct.has(f));
  const code = (s) => [...s].filter((f) => !f.startsWith('tests/')).sort();
  const tests = [...start, ...direct, ...indirect].filter((f) => f.startsWith('tests/')).sort();
  log(`Modifica a: ${[...start].join(', ')}`);
  log(`\nLo usano direttamente (${code(direct).length}):`);
  for (const f of code(direct)) log(`   ${f}`);
  log(`\nLo usano attraverso altri file (${code(indirect).length}): ${code(indirect).join(', ') || '-'}`);
  log(`\nProve che lo controllano (${tests.length}):`);
  for (const t of tests) log(`   ${t}`);
  const ui = [...start, ...direct, ...indirect].some((f) => f === `${SRC}/app.js` || f.startsWith('android/'));
  log('\nConsiglio: npm test (tutte le prove, pochi secondi)' +
    (ui ? `; cambia ciò che si vede o il volo: anche ${SHOT.map((s) => 'python3 ' + s).join(', ')}` : '') + '.');
  if (!tests.length) log('Attenzione: nessuna prova automatica lo controlla: aggiungerne una in tests/.');
  return 0;
}

export function nome(word, log = console.log) {
  const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  const hits = files().map((f) => [f, read(f).split('\n').filter((l) => re.test(l)).length]).filter(([, n]) => n);
  log(`«${word}» compare in ${hits.length} file:`);
  for (const [f, n] of hits) log(`   ${f}  (${n})`);
  return 0;
}

export function tutti(log = console.log) {
  const { all, users } = graph();
  log('File più usati (una modifica qui tocca molto):');
  for (const f of all.filter((x) => !x.startsWith('tests/')).sort((a, b) => (users[b]?.size || 0) - (users[a]?.size || 0)).slice(0, 15)) {
    log(`   ${String(users[f]?.size || 0).padStart(3)}  ${f}`);
  }
  return 0;
}

/** docs/architettura.md cita ogni file del codice (prove escluse) e nessun file che non esiste? */
export function mappa(text = read('docs/architettura.md'), log = console.log) {
  const cited = new Set();
  for (const m of text.matchAll(/`([^`]+)`/g)) {
    for (const p of m[1].split(/[\s,()+]+/)) if (/\.(m?js|py|java)$|\/$/.test(p)) cited.add(p);
  }
  const globs = [...cited].filter((c) => /[*<]/.test(c)).map((c) => new RegExp('^' + c.replace(/[.]/g, '\\.').replace(/<[^>]+>/g, '[\\w-]+').replace(/\*/g, '[\\w-]*') + '$'));
  const all = files();
  const short = (c) => !c.includes('/') && all.filter((f) => basename(f) === c).length === 1; // «geo.js» basta se è unico
  const bad = [...cited].filter((c) => !/[*<]/.test(c) && !existsSync(join(ROOT, c)) && !short(c)).sort();
  const missing = all.filter((f) => !f.startsWith('tests/') && !cited.has(f) && !globs.some((g) => g.test(f)));
  log(`docs/architettura.md: ${bad.length} file citati che non esistono, ${missing.length} file non citati.`);
  for (const b of bad) log(`   non esiste: ${b}`);
  for (const m of missing) log(`   manca nella mappa: ${m}`);
  return bad.length || missing.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [first, ...rest] = process.argv.slice(2);
  let rc = 0;
  if (!first || first === '-h' || first === '--help') console.log(read('tools/impatto.mjs').split('\n').slice(3, 10).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  else if (first === '--nome' && rest[0]) rc = nome(rest[0]);
  else if (first === '--tutti') rc = tutti();
  else if (first === '--mappa') rc = mappa();
  else rc = impatto([first, ...rest]);
  process.exit(rc);
}
