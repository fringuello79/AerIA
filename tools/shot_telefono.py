# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Adattamento ai telefoni (dalla 0.27.1): ogni vista e ogni finestra a varie misure di telefono, in verticale e in
orizzontale, con il tocco (Chrome headless, Playwright). Per ogni stato misura:
- comandi irraggiungibili: un pulsante, un campo o un collegamento fuori dallo schermo che non si può portare in vista
  scorrendo (l'intestazione e le finestre fisse non scorrono);
- comandi coperti da un altro elemento nel loro centro;
- comandi attaccati a uno spigolo (entro 12 px da due bordi dell'area libera: nell'app Capacitor tiene la pagina sotto la barra di stato
  e sopra la barra di navigazione, dal 0.27.1);
- bersagli più piccoli di 24 × 24 px (WCAG 2.5.8);
- pagina più larga dello schermo.
L'app sul telefono sta dentro l'area libera (barra di stato, fotocamera e barra dei tasti esclusi: da 0.27.1 Capacitor
lo fa in modo nativo), quindi qui lo schermo è la finestra del browser.
Uso: python3 tools/shot_telefono.py [--foto]   (server: cd web-prototype && python3 -m http.server 8765)
Esce con 1 se c'è un comando irraggiungibile, coperto o in un angolo, o una pagina più larga dello schermo.
Codice di fringuello79 di Avezzano.
"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright

A = "window.__airplanning"
URL = "http://localhost:8765/index.html"
HERE = Path(__file__).parent
FOTO = "--foto" in sys.argv
PHONES = [  # misure CSS dei telefoni più diffusi (area libera, senza barre di sistema)
    ("minimo 340×600", 340, 600), ("piccolo 360×640", 360, 640), ("medio 360×780", 360, 780), ("grande 412×860", 412, 860),
    ("orizzontale 780×360", 780, 360), ("orizzontale 860×412", 860, 412), ("tablet verticale 800×1280", 800, 1280), ("tablet orizzontale 1280×800", 1280, 800),
]
NOTES = json.loads((Path("/tmp/notes027.json")).read_text()) if Path("/tmp/notes027.json").exists() else [
    "Novità di prova INVENTATA con un testo abbastanza lungo da andare a capo più volte su un telefono stretto"] * 6

MEASURE = r"""
(scope) => {
  const W = innerWidth, H = innerHeight, out = { irr: [], cov: [], corner: [], small: [], hscroll: document.documentElement.scrollWidth > W + 1 };
  // ambito: uno o più contenitori (selettore con virgole), per esempio il pannello aperto e la striscia del volo
  const roots = scope ? [...document.querySelectorAll(scope)] : [document.body];
  if (!roots.length) return out;
  const vis = e => { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const shown = e => { for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden') return false; if (x.hidden) return false; } return true; };
  // un contenitore che scorre e che sta tutto dentro lo schermo può portare in vista il comando (anche attraverso un
  // contenitore interno che scorre a sua volta)
  const scroller = e => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1)) { const r = x.getBoundingClientRect(); if (r.top >= -1 && r.bottom <= H + 1 && r.left >= -1 && r.right <= W + 1) return x; } } return null; };
  const label = e => (e.id ? '#' + e.id + ' ' : '') + ((e.getAttribute('aria-label') || e.textContent || e.value || e.title || e.tagName) + '').trim().replace(/\s+/g, ' ').slice(0, 30);
  const els = [...roots.flatMap(root => [...root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]')])].filter(e => shown(e) && vis(e) && !e.closest('[aria-hidden="true"]') && !(e.closest('details:not([open])') && e.tagName !== 'SUMMARY'));
  for (const e of els) {
    const r = e.getBoundingClientRect();
    if (e.type === 'range' || e.type === 'checkbox' || e.type === 'radio') { /* misurati dal contenitore */ } else if (Math.min(r.width, r.height) < 24) out.small.push(`${label(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    const inView = r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1;
    if (!inView) {
      const sc = scroller(e);
      let ok = !!sc;
      if (sc) { /* raggiungibile scorrendo */ }
      else if (getComputedStyle(document.documentElement).overflowY !== 'hidden' && document.scrollingElement.scrollHeight > H + 1 && !e.closest('header, [style*="fixed"]')) ok = getComputedStyle(e).position !== 'fixed';
      if (!ok) out.irr.push(`${label(e)} (${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)})`);
      continue;
    }
    // coperto: al centro, oppure in almeno due dei quattro angoli (4 px all'interno): un comando mezzo nascosto non si legge
    const mine = h => !h || h === e || e.contains(h) || h.contains(e) || (e.labels && [...e.labels].some(l => l.contains(h)));
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, hit = document.elementFromPoint(cx, cy);
    // dentro un contenitore che scorre e tagliato dal suo bordo: si porta in vista scorrendo, non è coperto
    const sc = scroller(e); if (sc) { const q = sc.getBoundingClientRect(); if (r.top < q.top - 1 || r.bottom > q.bottom + 1 || r.left < q.left - 1 || r.right > q.right + 1) continue; }
    const k = Math.max(4, parseFloat(getComputedStyle(e).borderTopLeftRadius) * 0.35 + 1);   // dentro gli angoli arrotondati
    const pts = [[r.left + k, r.top + k], [r.right - k, r.top + k], [r.left + k, r.bottom - k], [r.right - k, r.bottom - k]].filter(([x, y]) => x >= 0 && y >= 0 && x < W && y < H);
    const bad = pts.map(([x, y]) => document.elementFromPoint(x, y)).filter(h => !mine(h));
    if (!mine(hit)) out.cov.push(`${label(e)} sotto ${label(hit)}`);
    else if (bad.length >= 2) out.cov.push(`${label(e)} in parte sotto ${label(bad[0])}`);
    const nx = Math.min(r.left, W - r.right), ny = Math.min(r.top, H - r.bottom);
    const ncx = Math.min(r.left + r.width / 2, W - r.left - r.width / 2), ncy = Math.min(r.top + r.height / 2, H - r.top - r.height / 2);
    if (Math.max(nx, ny) < 12 && Math.max(ncx, ncy) < 40) out.corner.push(`${label(e)} a ${Math.round(nx)},${Math.round(ny)} px dai bordi`);
  }
  return out;
};
"""

async def boot(b, w, h):
    ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="it-IT")
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it", "api.github.com"):
        await pg.route(f"**/{host}/**", lambda r: r.abort())
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
    return ctx, pg, errs

def states():
    """(nome, ambito da misurare o None per tutta la pagina, azione JS che porta allo stato da un'app appena aperta)"""
    R = "[[13.54,42.07],[13.43,42.03],[13.30,42.10],[13.20,42.15]]"
    route = f"{A}.setRoute({R});"
    fly = f"{route} {A}.setView('fly'); {A}.fix({{ lon: 13.43, lat: 42.03, altFt: 4500, gsKt: 95, trk: 300, t: 1765400000000 }});"
    return [
        ("Pianifica, senza rotta", None, f"{A}.setView('plan')"),
        ("Pianifica, con rotta", None, f"{route} {A}.setView('plan')"),
        ("Pianifica, pannello Rotta", "#left", f"{route} document.querySelector('#openLeft')?.click()"),
        ("Impostazioni", "#settings", "document.querySelector('#settingsBtn').click()"),
        ("Nuova versione (app)", "#updBanner", f"globalThis.Capacitor = {{ isNativePlatform: () => true, Plugins: {{ Aggiornamenti: {{}} }} }}; import('./src/update.js').then(m => {A}.showUpdate({{ version: '9.9.9', notes: {json.dumps(NOTES)}.map(m.noteTitle), size: 30000000, sha256: 'a'.repeat(64), url: 'https://github.com/fringuello79/AerIA/releases/download/v9.9.9/AerIA.apk' }}))"),
        ("Nuova versione", "#updBanner", f"{A}.showUpdate({{ version: '9.9.9', notes: {json.dumps(NOTES)}, size: 30000000, sha256: 'a'.repeat(64), url: 'https://github.com/fringuello79/AerIA/releases/download/v9.9.9/AerIA.apk' }})"),
        ("Sostieni AerIA", "#supportDlg", "const b = [...document.querySelectorAll('#supportTop, #supportSet')]; b.forEach(x => x.hidden = false); if (!b[0].offsetParent) document.querySelector('#settingsBtn').click(); b.find(x => x.offsetParent).click()"),
        ("Rotta con QR", "#qrDlg", f"{route} document.querySelector('#qrShow')?.click()"),
        ("Guida", "#guide", "document.querySelector('#guideBtn').click()"),
        ("Consigliere di quota", "#advisor", f"{route} document.querySelector('#advBtn')?.click()"),
        ("Volo", None, fly),
        ("Volo, stato (semaforo)", "#integD", f"{fly} document.querySelector('#integ').click()"),
        ("Volo, avvisi aperti", ".panel.right, .flybar", f"{fly} document.querySelector('#bubble')?.click() || document.body.classList.remove('right-closed')"),
        ("Volo, menu Altro", "#flyMore", f"{fly} document.querySelector('#moreBtn').click()"),
        ("Volo, Liste", "#checks", f"{fly} document.querySelector('#moreBtn').click(); document.querySelector('#checkBtn').click()"),
        ("Volo, Tempi", None, f"{fly} document.querySelector('#moreBtn').click(); document.querySelector('#timerBtn').click()"),
        ("Liste dalla barra in alto", "#checks", "document.querySelector('#checkTop').click()"),
        ("Radio", None, f"{route} {A}.setView('radio')"),
        ("Piano", None, f"{route} {A}.setView('navlog')"),
    ]

async def main():
    tot = {"irr": 0, "cov": 0, "corner": 0, "hscroll": 0, "small": 0}
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        for name, w, h in PHONES:
            ctx, pg, errs = await boot(b, w, h)
            print(f"\n=== {name}")
            for st, scope, js in states():
                if '--solo' in sys.argv and st != sys.argv[sys.argv.index('--solo') + 1]:
                    continue
                await pg.goto(URL)
                await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(600)
                try:
                    await pg.evaluate(f"(() => {{ {js} }})()")
                except Exception as e:
                    print(f"  ?? {st}: {str(e)[:100]}"); continue
                await pg.wait_for_timeout(800)
                m = await pg.evaluate(MEASURE, scope)
                bad = m["irr"] or m["cov"] or m["corner"] or m["hscroll"]
                for k in ("irr", "cov", "corner", "small"): tot[k] += len(m[k])
                tot["hscroll"] += 1 if m["hscroll"] else 0
                print(("KO  " if bad else "OK  ") + st + ("  [pagina più larga dello schermo]" if m["hscroll"] else ""))
                for k, t in (("irr", "irraggiungibile"), ("cov", "coperto"), ("corner", "in un angolo"), ("small", "piccolo")):
                    if m[k]: print(f"      {t}: " + "; ".join(m[k][:6]) + (f" … (+{len(m[k]) - 6})" if len(m[k]) > 6 else ""))
                if FOTO: await pg.screenshot(path=str(HERE / f"tel-{w}x{h}-{st.split(',')[0].replace(' ', '_')}{'-' + st.split(', ')[1].replace(' ', '_') if ', ' in st else ''}.png"))
            if errs: print("  errori JavaScript:", errs[:3]); tot["irr"] += len(errs)
            await ctx.close()
        await b.close()
    print(f"\nTotale: {tot['irr']} irraggiungibili, {tot['cov']} coperti, {tot['corner']} negli angoli, {tot['hscroll']} pagine più larghe, {tot['small']} bersagli piccoli")
    sys.exit(1 if tot["irr"] or tot["cov"] or tot["corner"] or tot["hscroll"] else 0)

if __name__ == "__main__":
    asyncio.run(main())
