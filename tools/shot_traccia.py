# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Traccia, quota e registro del GPS in Chrome, con un GPS finto che ripete una traccia vera (posizione e ora spostate).

Uso: python3 tools/shot_traccia.py   (server: cd web-prototype && python3 -m http.server 8765)"""
import asyncio, json, pathlib, re
from playwright.async_api import async_playwright

V = json.loads((pathlib.Path(__file__).parent.parent / "tests/fixtures/traccia-iphone.json").read_text())
A = "window.__airplanning"
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
ANDROID = "Mozilla/5.0 (Linux; Android 13; Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"
# ora finta che avanza con le posizioni, GPS comandato dalla prova, pagina che si può nascondere
MOCK = """(() => {
  const vera = Date.now; let sposta = Number(sessionStorage.getItem('sposta') || 0); Date.now = () => vera() + sposta;
  const cb = new Map(); let n = 0, nascosta = false;
  window.__gps = { avvii: 0, vai: ms => { sposta += ms; sessionStorage.setItem('sposta', sposta); }, invia: (la, lo, alt, eta = 0, prec = 5) => { for (const f of cb.values()) f({ coords: { latitude: la, longitude: lo, altitude: alt, accuracy: prec, altitudeAccuracy: 6, speed: null, heading: null }, timestamp: Date.now() - eta }); },
    nascondi: v => { nascosta = v; document.dispatchEvent(new Event('visibilitychange')); } };
  Object.defineProperty(document, 'hidden', { get: () => nascosta });
  Object.defineProperty(document, 'visibilityState', { get: () => (nascosta ? 'hidden' : 'visible') });
  Object.defineProperty(navigator, 'geolocation', { value: { watchPosition: ok => { window.__gps.avvii++; cb.set(++n, ok); return n; }, clearWatch: i => cb.delete(i), getCurrentPosition() {} } });
})()"""
esiti = []
def ok(v, nome, extra=""):
    esiti.append(bool(v)); print("ok " if v else "NO ", nome, extra)

async def apri(pg):
    await pg.goto("http://localhost:8765/index.html")
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10", timeout=180000)
    await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(400)
    if not await pg.evaluate(f"{A}.state.fly.active"): await pg.evaluate("document.getElementById('gpsBtn').click()")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        async def nuova(ua):
            cx = await b.new_context(viewport={"width": 390, "height": 800}, user_agent=ua, locale="it-IT", accept_downloads=True)
            await cx.add_init_script(MOCK); pg = await cx.new_page(); err = []; pg.on("pageerror", lambda e: err.append(str(e))); return pg, err
        for nome, ua, dentro in (("iPhone", IPHONE, 683), ("Android", ANDROID, 683 + V["geoideM"])):
            pg, _ = await nuova(ua); await apri(pg)
            await pg.evaluate("a => __gps.invia(42.05167, 13.55778, a)", dentro); await pg.wait_for_timeout(200)
            q = await pg.evaluate(f"{A}.state.fly.altFt / 3.28084"); ok(abs(q - 683) < 2, f"{nome}: quota sul mare al campo", f"{q:.0f} m"); await pg.context.close()
        pg, err = await nuova(IPHONE); await apri(pg)
        n0 = await pg.evaluate(f"{A}.state.track.length"); prec = 0
        async def ripeti(punti):
            nonlocal prec
            for ms, la, lo, q in punti:
                await pg.evaluate("([d, la, lo, q]) => { __gps.vai(d); __gps.invia(la, lo, q); }", [ms - prec, la, lo, q + V["geoideM"]]); prec = ms
        P = V["punti"]; await ripeti(P[:120])
        await pg.evaluate("__gps.invia(42, 13, 900, 60000)")
        await pg.evaluate("__gps.invia(41.75, 13.8, 900, 0, 1500)")
        n1 = await pg.evaluate(f"{A}.state.track.length"); ok(115 <= n1 <= 120, "traccia registrata, posizioni vecchie e imprecise fuori", str(n1))
        av = await pg.evaluate("__gps.avvii"); await pg.evaluate("__gps.nascondi(true)"); await pg.evaluate("__gps.vai(57000)"); await pg.evaluate("__gps.nascondi(false)")
        ok(await pg.evaluate("__gps.avvii") == av + 1, "al ritorno il GPS riparte subito")
        ok("rimasta ferma" in await pg.evaluate("document.body.innerText"), "al ritorno dice per quanto è mancato")
        await apri(pg); ok(await pg.evaluate(f"{A}.state.track.length") == n1, "riaprendo l'app la traccia c'è tutta")
        prec = P[120][0] - 60000; await ripeti(P[120:])
        await pg.wait_for_timeout(500)
        async with pg.expect_download() as d: await pg.evaluate("document.getElementById('trackBtn').click()")
        g = pathlib.Path(await (await d.value).path()).read_text(); n = len(re.findall("<trkpt ", g))
        ok(n >= len(P) - 8, "GPX: tutta la traccia dopo la riapertura", f"{n} punti su {len(P)}")
        ok(len(re.findall("<trkseg>", g)) >= 4, "GPX: tratti separati", str(len(re.findall("<trkseg>", g))))
        ele = [float(x) for x in re.findall("<ele>([^<]+)", g)]; ok(abs(ele[-1] - 685) < 5, "GPX: quota a terra uguale al terreno", f"{ele[-1]} m")
        ok("aeria:accuracy" in g, "GPX: precisione scritta")
        async with pg.expect_download() as d: await pg.evaluate("document.getElementById('regGpsBtn').click()")
        c = pathlib.Path(await (await d.value).path()).read_text()
        for s in ("posizione vecchia", "posizione imprecisa", "secondo piano", "di nuovo davanti", "traccia ripresa"): ok(s in c, f"registro: {s}")
        # GPS fermato e riavviato dopo 20 minuti: la domanda, poi «Nuova traccia» e «Continua»
        async def riavvia():
            await pg.evaluate("document.getElementById('gpsStopBtn').click()"); await pg.wait_for_timeout(200)
            if await pg.evaluate(f"{A}.state.fly.active"): await pg.evaluate("document.getElementById('gpsStopBtn').click()")
            await pg.evaluate("__gps.vai(20 * 60000)"); await pg.evaluate("document.getElementById('gpsBtn').click()"); await pg.wait_for_timeout(200)
        vista = "!document.getElementById('tracciaDomanda').hidden"
        prima = await pg.evaluate(f"{A}.state.track.length"); await riavvia()
        ok(await pg.evaluate(vista) and "punti" in await pg.inner_text("#tracciaTesto"), "GPS riavviato dopo 20 min: chiede se continuare", (await pg.inner_text("#tracciaTesto"))[:70])
        r = await pg.evaluate("(() => { const q = document.getElementById('tracciaDomanda').getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.width > 200 && [...document.querySelectorAll('#tracciaDomanda .btn')].every(b => b.getBoundingClientRect().height >= 40); })()")
        ok(r, "la domanda sta nello schermo del telefono, con pulsanti da dito")
        if len(__import__("sys").argv) > 1: await pg.screenshot(path=__import__("sys").argv[1])
        for k in range(4): await pg.evaluate("k => { __gps.vai(2000); __gps.invia(42.30 + k * 0.0004, 13.20, 900); }", k)
        ok(await pg.evaluate(f"{A}.state.track.length") > prima, "in attesa della risposta la traccia continua")
        await pg.evaluate("document.getElementById('tracciaNuova').click()")
        n = await pg.evaluate(f"{A}.state.track.length"); ok(1 <= n <= 4 and not await pg.evaluate(vista), "«Nuova traccia»: restano solo i punti nuovi", str(n))
        ok(len(await pg.evaluate("JSON.parse(localStorage.getItem('airplanning.traccia') || '[]').concat(JSON.parse(localStorage.getItem('airplanning.traccia.coda') || '[]'))")) == n, "anche nel dispositivo resta solo la nuova")
        await riavvia(); ok(await pg.evaluate(vista), "di nuovo dopo 20 min: chiede ancora")
        await pg.evaluate("document.getElementById('tracciaContinua').click()")
        await pg.evaluate("__gps.vai(2000); __gps.invia(42.31, 13.20, 900); __gps.vai(2000); __gps.invia(42.3104, 13.20, 900)")
        ok(await pg.evaluate(f"{A}.state.track.length") > n and not await pg.evaluate(vista), "«Continua»: la traccia prosegue")
        await pg.evaluate("document.getElementById('diagBtn')?.click()"); await pg.wait_for_timeout(1500)
        rap = await pg.evaluate("document.getElementById('diagOut').value")
        ok("Dispositivo: iPhone" in rap and "Android API" not in rap and "tablet" not in rap, "rapporto di diagnosi: «iPhone», non «tablet» o «Android»", rap.split("\n")[1][:80] if rap else "vuoto")
        ok(not err, "nessun errore", "; ".join(err[:2])); await b.close()
    print(f"{sum(esiti)}/{len(esiti)}"); raise SystemExit(0 if all(esiti) else 1)
asyncio.run(main())
