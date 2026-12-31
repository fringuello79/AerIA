# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Versione web col motore di Safari (WebKit di Playwright), con le misure di un iPhone (0.31.0): avvio, carte, meteo
dalla copia, GPS, semaforo, stampa delle chiamate. Le altre prove girano in Chrome e non vedono i difetti di Safari.
Il WebKit di Playwright non è Safari dell'iPhone: questa prova trova gli errori del motore, non quelli del telefono.
Meteo e posizione sono INVENTATI.

Uso: node tools/sito_app.mjs /tmp/pag/AerIA/app && python3 tools/shot_webkit.py /tmp/pag [chromium]
Codice originale di fringuello79 di Avezzano."""
import asyncio, functools, http.server, json, sys, threading, time
from playwright.async_api import async_playwright

RADICE = sys.argv[1]
MOTORE = sys.argv[2] if len(sys.argv) > 2 else "webkit"
A = "window.__airplanning"
IPHONE = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) "
          "Version/18.0 Mobile/15E148 Safari/604.1")


class S(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(S, directory=RADICE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://localhost:{srv.server_port}/AerIA/app/"
esiti = []


def ok(nome, v, extra=""):
    esiti.append(bool(v)); print("ok " if v else "NO ", nome, "" if v else extra)


def copia_meteo():
    t = time.time() - 600
    return json.dumps({"fatto": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(t)), "metar": [
        {"icaoId": f"XX{c}P", "name": f"Prova {c} INVENTATA", "lat": 42.0 + i / 5, "lon": 13.4, "elev": 600, "altim": 1019, "wdir": 300, "wspd": 6, "visib": "6+", "clouds": [],
         "obsTime": int(t) - 600, "rawOb": f"METAR XX{c}P INVENTATO 30006KT 9999 Q1019", "rawTaf": "TAF INVENTATO"} for i, c in enumerate("ABCDEF")], "isigmet": []})


async def main():
    async with async_playwright() as p:
        b = await getattr(p, MOTORE).launch(**({"args": ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]} if MOTORE == "chromium" else {}))
        cx = await b.new_context(viewport={"width": 390, "height": 760}, device_scale_factor=2, is_mobile=MOTORE != "firefox", has_touch=True, user_agent=IPHONE,
                                 permissions=["geolocation"], geolocation={"latitude": 42.05, "longitude": 13.52, "accuracy": 8}, locale="it-IT")
        await cx.route("https://raw.githubusercontent.com/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=copia_meteo()))
        for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it", "api.github.com"):
            await cx.route(f"https://{host}/**", lambda r: r.abort())
        pg = await cx.new_page(); err = []; pg.on("pageerror", lambda e: err.append(str(e)[:300]))
        cons = []; pg.on("console", lambda m: cons.append(m.text[:200]) if m.type == "error" else None)
        await pg.goto(URL)
        try:
            await pg.wait_for_function(f"{A}?.state?.packInfo?.name", timeout=120000)
        except Exception as e:
            ok("il programma parte", False, f"{str(e)[:120]} · errori: {err[:3]} · console: {cons[:5]}")
            await b.close(); print(f"{sum(esiti)}/{len(esiti)}"); sys.exit(1)
        q = await pg.evaluate(f"({{ nome: {A}.state.packInfo.name, spazi: {A}.state.airspaces.length, demo: !!{A}.state.airDemo, tela: [...document.querySelectorAll('canvas')].some(c => c.width > 100), web: document.documentElement.dataset.web }})")
        ok("parte con le carte vere", q["nome"] == "Italia centrale" and q["spazi"] > 500 and not q["demo"] and q["tela"] and q["web"] == "1", str(q))
        await pg.wait_for_function(f"{A}.state.wx || {A}.state.wxErr", timeout=40000)
        w = await pg.evaluate(f"({{ c: {A}.state.wx?.copia, n: {A}.state.wx?.stations.length, err: {A}.state.wxErr }})")
        ok("meteo dalla copia", w["c"] is True and w["n"] == 6, str(w))
        ok("pagina non più larga dello schermo", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        await pg.evaluate(f"{A}.setRoute([[13.55778, 42.05167], [13.40, 42.15], [13.25, 42.30]]); {A}.setView('fly'); 0"); await pg.wait_for_timeout(800)
        await pg.evaluate("document.querySelector('#gpsBtn').click()")
        await cx.set_geolocation({"latitude": 42.05, "longitude": 13.52, "accuracy": 8})
        try:
            await pg.wait_for_function(f"{A}.state.fly.pos", timeout=30000)
            pos = await pg.evaluate(f"{A}.state.fly.pos"); ok("GPS dell'apparecchio", abs(pos["lat"] - 42.05) < 1e-5, str(pos))
        except Exception:
            ok("GPS dell'apparecchio", False, await pg.evaluate("document.querySelector('#flyMsg, .flymsg')?.innerText || ''"))
        await pg.wait_for_timeout(1500)
        t = await pg.inner_text("#integ")
        ok("semaforo con il nome dell'apparecchio", "iPhone" in t and "Posizione" in t, t)
        v = await pg.evaluate("[...document.querySelectorAll('.flybar .btn')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.height >= 44; })")
        ok("comandi del volo interi e dentro lo schermo", len(v) >= 4 and all(v), str(v))
        await pg.evaluate(f"window.__stampe = 0; window.print = () => {{ window.__stampe++; }}; {A}.setView('radio'); 0"); await pg.wait_for_timeout(500)
        await pg.evaluate("document.querySelector('[data-stampa=cosciale]').click()"); await pg.wait_for_timeout(300)
        q = await pg.evaluate("({ s: window.__stampe, n: document.querySelectorAll('#printForm .cs').length })")
        ok("stampa delle chiamate preparata", q["s"] == 1 and q["n"] >= 2, str(q))
        ok("rotta e sessione salvate nell'apparecchio", await pg.evaluate("JSON.parse(localStorage.getItem('airplanning.sessione') || '{}').route?.length") == 3)
        ok("nessun errore del programma", not err, "; ".join(err[:3]))
        await b.close()
    print(f"{sum(esiti)}/{len(esiti)} ({MOTORE})"); sys.exit(0 if all(esiti) else 1)

asyncio.run(main())
