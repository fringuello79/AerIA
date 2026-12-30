# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Versione web in Chrome con le misure di un iPhone: avvio, dati per l'uso senza rete, riapertura senza rete, GPS,
messaggio d'installazione, file alterato mai conservato.

Uso: node tools/sito_app.mjs /tmp/pag/AerIA/app && python3 tools/shot_web.py /tmp/pag [cartella foto]"""
import asyncio, functools, http.server, pathlib, sys, threading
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
        await pg.wait_for_timeout(2500); await foto(pg, "4-volo")
        ok("nessun errore", not err, "; ".join(err[:3]))
        await b.close()
    print(f"{sum(esiti)}/{len(esiti)}"); sys.exit(0 if all(esiti) else 1)
asyncio.run(main())
