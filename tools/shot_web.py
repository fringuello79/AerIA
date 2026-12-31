# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Versione web in Chrome con le misure di un iPhone: avvio, dati per l'uso senza rete, riapertura senza rete, GPS,
messaggio d'installazione, file alterato mai conservato.

Uso: node tools/sito_app.mjs /tmp/pag/AerIA/app && python3 tools/shot_web.py /tmp/pag [cartella foto]"""
import asyncio, functools, hashlib, http.server, json, pathlib, re, sys, threading, time
from playwright.async_api import async_playwright

RADICE = sys.argv[1]
FOTO = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else None
GUASTO = "data/centro/geoid.json"
stato = {"guasto": True}

class S(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if stato["guasto"] and self.path.split("?")[0].endswith(GUASTO) and "h=" in self.path:
            self.send_response(200); self.end_headers(); self.wfile.write(b'{"alterato":1}'); return
        super().do_GET()

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(S, directory=RADICE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://localhost:{srv.server_port}/AerIA/app/"
esiti = []
def ok(nome, v, extra=""):
    esiti.append(bool(v)); print("ok " if v else "NO ", nome, extra)
IPHONE = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) "
          "Version/18.0 Mobile/15E148 Safari/604.1")
# copia del meteo con bollettini INVENTATI, come la pubblica tools/meteo_copia.mjs
def copia_meteo(eta_min=10):
    t = time.time() - eta_min * 60
    return json.dumps({"fatto": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(t)), "metar": [
        {"icaoId": f"XX{c}P", "name": f"Prova {c} INVENTATA", "lat": 42.0 + i / 5, "lon": 13.4, "elev": 600, "altim": 1019, "wdir": 300, "wspd": 6, "visib": "6+", "clouds": [],
         "obsTime": int(t) - 600, "rawOb": f"METAR XX{c}P INVENTATO 30006KT 9999 Q1019", "rawTaf": "TAF INVENTATO"} for i, c in enumerate("ABCDEF")], "isigmet": []})
# cambia un file della versione web e la sua impronta nell'elenco: per il browser è una versione nuova
def versione_nuova(segno):
    app = pathlib.Path(RADICE) / "AerIA/app"; g = app / "guida.html"; g.write_text(g.read_text() + f"<!-- {segno} -->")
    sw = app / "sw.js"; sw.write_text(re.sub(r'"guida\.html":"[0-9a-f]+"', f'"guida.html":"{hashlib.sha256(g.read_bytes()).hexdigest()[:20]}"', sw.read_text()))
SCHERMO_NO = "window.__wl = 'no'; Object.defineProperty(navigator, 'wakeLock', { get: () => ({ request: () => (window.__wl === 'no' ? Promise.reject(new DOMException('no', 'NotAllowedError')) : Promise.resolve({ addEventListener() {}, release: async () => {} })) }) })"
CONTA = "caches.open('aeria-web').then(c=>c.keys()).then(k=>k.map(x=>x.url))"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        opz = dict(viewport={"width": 390, "height": 760}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=IPHONE,
                   permissions=["geolocation"], geolocation={"latitude": 42.05, "longitude": 13.52, "accuracy": 8})
        async def foto(pg, n):
            if FOTO: FOTO.mkdir(exist_ok=True, parents=True); await pg.screenshot(path=str(FOTO / f"{n}.png"))
        # Safari: solo l'invito a installare, nessuno scarico pesante
        cx = await b.new_context(**opz); pg = await cx.new_page()
        await pg.goto(URL); await pg.wait_for_selector("#webmsg:not([hidden])", timeout=60000)
        ok("in Safari propone la schermata Home", "schermata Home" in await pg.inner_text("#webmsg")); await foto(pg, "1-safari")
        await pg.wait_for_timeout(5000)
        # la carta che si guarda può restare conservata; lo scarico di tutto il pacchetto parte solo dalla schermata Home
        ok("in Safari non scarica tutto il pacchetto", "Scarico" not in await pg.inner_text("#webmsg") and len(await pg.evaluate(CONTA)) < 100)
        await cx.close()
        # dalla schermata Home
        cx = await b.new_context(**opz); await cx.add_init_script("Object.defineProperty(navigator,'standalone',{get:()=>true})")
        await cx.add_init_script(SCHERMO_NO)
        meteo = {"eta": 10}
        await cx.route("https://raw.githubusercontent.com/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=copia_meteo(meteo["eta"])))
        pg = await cx.new_page(); err = []; pg.on("pageerror", lambda e: err.append(str(e)))
        await pg.goto(URL)
        await pg.wait_for_function("document.querySelector('#webmsg')?.innerText.includes('Scarico')", timeout=90000); await foto(pg, "2-scarico")
        await pg.wait_for_function("document.querySelector('#webmsg')?.innerText.includes('incompleti')", timeout=240000)
        ok("file alterato non conservato", not any(GUASTO in u for u in await pg.evaluate(CONTA)))
        stato["guasto"] = False
        await pg.click("#webmsg button")
        await pg.wait_for_function("document.querySelector('#webmsg')?.innerText.includes('anche senza rete')", timeout=60000)
        n = len(await pg.evaluate(CONTA)); ok("tutti i file conservati", n > 100, str(n))
        # «Controlla ora» sul web: guarda questa pagina, non il pacchetto per Android
        await pg.evaluate("document.querySelector('#updCheck').click()")
        await pg.wait_for_function("document.querySelector('#updStatus').textContent.includes('ultima versione')", timeout=20000)
        ok("«Controlla ora» risponde per la versione web", "Hai" in await pg.inner_text("#webmsg"))
        # meteo dalla copia (0.31.0): il servizio non si può chiedere dal browser
        A = "window.__airplanning"
        await pg.wait_for_function(f"{A}.state.wx && {A}.state.wx.stations.length", timeout=30000)
        w = await pg.evaluate(f"({{ c: {A}.state.wx.copia, n: {A}.state.wx.stations.length, eta: Math.round((Date.now() - {A}.state.wx.fetched) / 60000), err: {A}.state.wxErr }})")
        ok("meteo dalla copia, con l'ora della copia", w["c"] is True and w["n"] == 6 and 9 <= w["eta"] <= 12 and not w["err"], str(w))
        meteo["eta"] = 200
        await pg.evaluate(f"{A}.state.wx = null; {A}.loadWeather()"); await pg.wait_for_timeout(2500)
        w = await pg.evaluate(f"({{ wx: !!{A}.state.wx && !{A}.state.wx.cached, err: {A}.state.wxErr }})")
        ok("copia ferma da ore: non si usa come meteo di adesso e lo si dice", not w["wx"] and "ferma da 3 ore" in w["err"], str(w))
        meteo["eta"] = 10
        # area sicura dell'iPhone e nome dell'apparecchio
        q = await pg.evaluate("""(() => { const h = document.documentElement; h.style.setProperty('--sab', '34px'); h.style.setProperty('--sat', '47px');
          const top = document.querySelector('header').getBoundingClientRect().top, a = document.querySelector('.app').getBoundingClientRect(), m = document.querySelector('.main').getBoundingClientRect();
          const r = { web: h.dataset.web, vista: document.querySelector('meta[name=viewport]').content, top, fondo: innerHeight - m.bottom, largo: h.scrollWidth <= innerWidth, alto: a.height };
          h.style.removeProperty('--sab'); h.style.removeProperty('--sat'); return r; })()""")
        ok("area sicura: testata sotto la tacca, comandi sopra la barra della Home", q["web"] == "1" and "viewport-fit=cover" in q["vista"] and abs(q["top"] - 47) < 1 and abs(q["fondo"] - 34) < 1 and q["largo"], str(q))
        # versione nuova: a lavoro iniziato si propone, altrimenti si applica da sola
        await pg.mouse.click(200, 300); versione_nuova("uno")
        await pg.evaluate("window.__marca = 1; navigator.serviceWorker.getRegistration().then(r => r.update())")
        await pg.wait_for_function("document.querySelector('#webmsg')?.innerText.includes('pronta una versione')", timeout=60000)
        await pg.wait_for_timeout(1500)
        ok("versione nuova a lavoro iniziato: proposta col tasto, nessun ricarico", await pg.evaluate("window.__marca === 1 && !!document.querySelector('#webmsg button')"))
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        await pg.wait_for_function("window.__marca === undefined && window.__airplanning?.state?.packInfo?.name", timeout=90000)
        ok("versione nuova senza aver toccato nulla: applicata da sola", "<!-- uno -->" in await pg.evaluate("fetch('./guida.html').then(r => r.text())"))
        await pg.wait_for_timeout(3000)
        # senza rete: server spento e rete tolta
        srv.shutdown(); srv.server_close(); await cx.set_offline(True)
        await pg.reload(); await pg.wait_for_function("window.__airplanning?.state?.packInfo?.name", timeout=90000)
        ok("senza rete: Italia centrale", await pg.evaluate("window.__airplanning.state.packInfo.name") == "Italia centrale")
        ok("senza rete: spazi veri", await pg.evaluate("!window.__airplanning.state.airDemo && window.__airplanning.state.airspaces.length > 500"))
        await pg.wait_for_timeout(4000); await foto(pg, "3-senza-rete")
        ok("niente scorrimento orizzontale", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        await pg.evaluate("document.querySelector('#gpsBtn').click()")
        # la posizione finta di Chrome porta l'ora in cui è stata impostata: se ne dà una fresca
        await cx.set_geolocation({"latitude": 42.05, "longitude": 13.52, "accuracy": 8})
        await pg.wait_for_function("window.__airplanning.state.fly.pos", timeout=30000)
        pos = await pg.evaluate("window.__airplanning.state.fly.pos"); ok("GPS del dispositivo", abs(pos["lat"] - 42.05) < 1e-6)
        ok("in volo avvisa dello schermo spento", "schermo spento" in await pg.inner_text("#webmsg"))
        await pg.wait_for_timeout(800); t = await pg.inner_text("#integ")
        ok("schermo non garantito: voce rossa nel semaforo, apparecchio chiamato col suo nome", "Schermo" in t and "iPhone" in t and "Tablet" not in t, t)
        await pg.evaluate("window.__wl = 'si'"); await pg.mouse.click(200, 300); await pg.wait_for_timeout(800)
        ok("schermo garantito: la voce sparisce", "Schermo" not in await pg.inner_text("#integ"))
        await pg.wait_for_timeout(2500); await foto(pg, "4-volo")
        ok("nessun errore", not err, "; ".join(err[:3]))
        await b.close()
    print(f"{sum(esiti)}/{len(esiti)}"); sys.exit(0 if all(esiti) else 1)
asyncio.run(main())
