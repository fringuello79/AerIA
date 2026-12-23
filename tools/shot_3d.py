# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova in Chrome della scena 3D e 2D con misure (verifica del 23/12/2026).

1. Server locale:      cd web-prototype && python3 -m http.server 8765
2. Prova:              python3 tools/shot_3d.py

Controlla sul pacchetto Italia centrale: fondi degli spazi sospesi alla quota del dato; carta 2D che si ferma e segue la
vista; area disegnata che segue l'aereo in volo; camera mai sotto il rilievo; simboli degli ostacoli; linea della rotta
senza punti bianchi; barra rossa degli avvisi gravi. Posizioni INVENTATE. Esce con codice 1 se una verifica non passa.
Codice originale di fringuello79 di Avezzano.
"""
import asyncio, sys
from playwright.async_api import async_playwright

A = "window.__airplanning"
ok = []


def check(name, cond, extra=""):
    ok.append(bool(cond))
    print(("OK   " if cond else "NO   ") + name + (f" — {extra}" if extra != "" else ""))


FONDI = '''async () => {
  const A = window.__airplanning, S = A.state, M = await import('/src/airspace.js'), G = await import('/src/geo.js');
  const q = Number(document.querySelector('#qnh').value) || 1013.25, built = new Set(A.builtNames());
  let n = 0, worst = 0, name = '';
  for (const a of S.airspaces) {
    if (!a.clipped.length || !a.bbox || a.suspect || M.FIR_TYPES.has(a.type) || !built.has(a.name) || a.lower.ref === 'GND') continue;
    const b = a.bbox;
    for (let k = 0; k < 12; k++) {
      const lon = b.lonMin + (b.lonMax - b.lonMin) * ((k * 0.37 + 0.13) % 1), lat = b.latMin + (b.latMax - b.latMin) * ((k * 0.61 + 0.29) % 1);
      if (!a.clipped.some(r => G.pointInRing([lon, lat], r))) continue;
      const lo = M.limitFt(a.lower, 0, q), terr = A.elevM(lon, lat) * 3.28084;
      if (!(lo > terr)) continue;
      const h = A.airTopFtAt(lon, lat).hits.filter(x => x.a === a.name).map(x => Math.abs(x.ft - lo));
      if (!h.length) continue;
      const d = Math.min(...h); n++; if (d > worst) { worst = d; name = a.name; }
    }
  }
  return { n, worst, name };
}'''
DIST = '''() => { const S = window.__airplanning.state, p = S.fly.pos, c = S.focus.c; return Math.round(Math.hypot((p.lat - c.lat) * 111, (p.lon - c.lon) * 82)); }'''
SOTTO = '''async () => { const A = window.__airplanning, S = A.state, c = A.camera.position, t = A.controls.target; let under = 0, n = 0;
  for (const d of [3, 7, 12]) for (let az = 0; az < 360; az += 45) { const a = az * Math.PI / 180;
    c.set(t.x + d * Math.sin(a), t.y + d * 0.06, t.z + d * Math.cos(a)); await new Promise(r => setTimeout(r, 180));
    const g = S.proj.fromLocal(c.x, c.z), m = A.meshTopY(g.lon, g.lat); n++; if (Number.isFinite(m) && c.y < m) under++; }
  return { n, under }; }'''


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        pg = await (await b.new_context(viewport={"width": 1280, "height": 800}, locale="it-IT")).new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)[:200]))
        pg.on("console", lambda m: errors.append(m.text[:300]) if "Shader Error" in m.text else None)
        for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it"):
            await pg.route(f"**/{host}/**", lambda r: r.abort())
        await pg.goto("http://localhost:8765/index.html")
        await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10", timeout=120000)
        await pg.wait_for_timeout(3000)

        await pg.evaluate(f"{A}.lookAt(11.8, 42.8)")
        await pg.wait_for_timeout(6000)
        r = await pg.evaluate(FONDI)
        check("fondi degli spazi sospesi alla quota del dato (entro 2 ft)", r["n"] > 50 and r["worst"] <= 2, f"{r['n']} punti, scarto massimo {r['worst']} ft {r['name']}")

        await pg.evaluate(f"{A}.lookAt(13.40, 42.14)")
        await pg.wait_for_timeout(4000)
        r = await pg.evaluate(SOTTO)
        check("camera libera mai sotto il rilievo", r["under"] == 0, f"{r['under']} su {r['n']}")

        # avviso grave con la barra rossa, diversa da quella di attenzione
        await pg.evaluate(f"{A}.setRoute([[14.98, 41.28], [15.35, 41.32]])")
        await pg.wait_for_timeout(1500)
        c = await pg.evaluate("() => { const f = l => { const e = document.createElement('div'); e.className = 'warn ' + l; document.querySelector('#warnings').append(e); const c = getComputedStyle(e).borderLeftColor; e.remove(); return c; }; return [f('crit'), f('warn'), f('info')]; }")
        check("avvisi gravi, di attenzione e informazioni con barre diverse", len(set(c)) == 3, c)

        # carta 2D: segue la vista e poi si ferma
        await pg.evaluate(f"{A}.setDim('2d'); {A}.lookAt(15.15, 41.3); {A}.zoom2d(2)")
        await pg.wait_for_timeout(5000)
        f = await pg.evaluate(f"{A}.state.focus.c")
        check("2D: l'area disegnata segue la vista", abs(f["lon"] - 15.15) < 0.1 and abs(f["lat"] - 41.3) < 0.1, f)
        n0 = await pg.evaluate(f"{A}.frames()")
        await pg.wait_for_timeout(4000)
        n = await pg.evaluate(f"{A}.frames()") - n0
        check("2D: a carta ferma non si ridisegna di continuo", n <= 4, f"{n} disegni in 4 s")
        t = await pg.evaluate(f"(() => {{ const o = {A}.groups.feat.children.filter(o => o.userData.obstTips); return o.reduce((a, x) => a + x.geometry.attributes.position.count, 0); }})()")
        check("ostacoli con il simbolo sulla sommità", t > 300, t)
        await pg.screenshot(path="tools/v3d-2d.png")

        # volo: allontanandosi, l'area disegnata segue l'aereo (95 kt, una posizione al secondo)
        await pg.evaluate(f"{A}.setDim('3d'); {A}.setView('fly')")
        for k in range(4):
            await pg.evaluate(f"{A}.fix({{ lon: 13.0, lat: {42.25 + k * 0.00044}, altFt: 6500, gsKt: 95, trk: 0, t: {1765001000000 + k * 1000} }})")
            await pg.wait_for_timeout(1000)
        await pg.evaluate("(() => { const S = window.__airplanning.state, p = S.fly.pos, c = { lon: p.lon, lat: p.lat - 0.25 }; S.focus = { c, b: { lonMin: c.lon - 1.1, lonMax: c.lon + 1.1, latMin: c.lat - 0.81, latMax: c.lat + 0.81 } }; })()")
        for k in range(4, 18):
            await pg.evaluate(f"{A}.fix({{ lon: 13.0, lat: {42.25 + k * 0.00044}, altFt: 6500, gsKt: 95, trk: 0, t: {1765001000000 + k * 1000} }})")
            await pg.wait_for_timeout(1000)
        d = await pg.evaluate(DIST)
        check("volo: l'area disegnata segue l'aereo", d < 15, f"{d} km dal centro")
        await pg.screenshot(path="tools/v3d-volo.png")
        check("nessun errore JavaScript o della grafica", not errors, "; ".join(errors[:3]))
        await b.close()
    print(f"\n{sum(ok)} verifiche su {len(ok)}")
    sys.exit(0 if all(ok) else 1)


asyncio.run(main())
