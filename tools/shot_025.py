# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova automatica delle novità della 0.25.0 (Chrome headless, Playwright):
- barra di volo a 4 azioni + «Altro», Esc, simulazione dal menu, rilievo colorato solo davanti;
- taratura della quota a terra (scarto noto di +50 ft su un campo del pacchetto);
- rotta con codice QR: codice creato, letto da una foto e dalla fotocamera (finta, con il codice come video);
- bollettino NOTAM di prova (INVENTATO, tests/fixtures/pib-prova-INVENTATO.txt) in testo e in PDF: aree sulla carta,
  controllo della rotta, NOTAM del campo, giorno sbagliato.
Serve il server locale: cd web-prototype && python3 -m http.server 8765
"""
import asyncio, subprocess, sys, tempfile
from pathlib import Path
from playwright.async_api import async_playwright
A = "window.__airplanning"
URL = "http://localhost:8765/index.html"
HERE = Path(__file__).parent
PIB = HERE.parent / "tests" / "fixtures" / "pib-prova-INVENTATO.txt"
TMP = Path(tempfile.mkdtemp(prefix="aeria025-"))
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "KO  ") + name + (f"  [{info}]" if info else ""))

async def boot(b, w=1334, h=800, perms=None):
    ctx = await b.new_context(viewport={"width": w, "height": h}, locale="it-IT", permissions=perms or [])
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
    await pg.evaluate("document.querySelector('#date').value = '2026-12-04'; document.querySelector('#date').dispatchEvent(new Event('input'))")
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        ctx, pg, errs = await boot(b)

        # ------------------------------------------------ 1. bollettino NOTAM (testo)
        await pg.evaluate(f"{A}.setRoute([[13.30, 42.05], [13.62, 42.05]])")
        await pg.evaluate(f"{A}.state.route[1].name = 'PROV'; {A}.refresh()")
        await pg.set_input_files("#pibFile", str(PIB))
        await pg.wait_for_function(f"{A}.pib()", timeout=20000); await pg.wait_for_timeout(800)
        m = await pg.evaluate(f"{A}.pib()")
        check("bollettino letto: 5 NOTAM", m["n"] == 5, m)
        check("nel giorno del volo 2 aree sulla carta (X9901, X9902; non la FIR, non l'altro giorno)", m["areas"] == 2, m)
        ids = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        check("spazi NOTAM attivi nel giorno", sorted(ids) == ["NOTAM:X9901/26", "NOTAM:X9902/26"], ids)
        body = await pg.inner_text("body")
        check("controllo della rotta: NOTAM X9901 attraversato", "NOTAM X9901/26" in body)
        rd = await pg.evaluate(f"{A}.ready()")
        nt = [x for x in rd if x["k"].startswith("NOTAM")]
        check("pronto al volo: bollettino del giorno", any(x["k"] == "NOTAM" and x["lvl"] == "ok" for x in nt), [x["k"] for x in nt])
        check("pronto al volo: NOTAM della pista all'arrivo (PROV)", any(x["k"] == "NOTAM arrivo" and "X9903" in x["text"] for x in nt))
        await pg.screenshot(path=str(HERE / "v025-notam.png"))
        # giorno diverso: l'area del 10/12 entra, quelle del 4/12 escono
        await pg.evaluate("document.querySelector('#date').value = '2026-12-10'; document.querySelector('#date').dispatchEvent(new Event('input'))")
        await pg.wait_for_timeout(600)
        ids = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        check("cambiando la data cambiano i NOTAM sulla carta", ids == ["NOTAM:X9905/26"], ids)
        await pg.evaluate("document.querySelector('#date').value = '2026-12-04'; document.querySelector('#date').dispatchEvent(new Event('input'))")
        # bollettino salvato: dopo il riavvio c'è ancora
        await pg.reload(); await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
        await pg.evaluate("document.querySelector('#date').value = '2026-12-04'; document.querySelector('#date').dispatchEvent(new Event('input'))")
        await pg.wait_for_timeout(500)
        check("dopo il riavvio il bollettino resta", (await pg.evaluate(f"{A}.pib()") or {}).get("n") == 5)
        check("dopo il riavvio le aree tornano sulla carta", await pg.evaluate(f"{A}.state.airspaces.some(a => a.id === 'NOTAM:X9901/26')"))

        # ------------------------------------------------ 2. bollettino in PDF (creato da Chrome con lo stesso testo)
        pp = await ctx.new_page()
        await pp.set_content("<pre style='font:11px monospace'>" + PIB.read_text().replace("&", "&amp;").replace("<", "&lt;") + "</pre>")
        pdf = TMP / "pib-prova.pdf"; await pp.pdf(path=str(pdf)); await pp.close()
        await pg.click("#pibClear"); await pg.wait_for_timeout(300)
        check("bollettino tolto", await pg.evaluate(f"{A}.pib()") is None)
        await pg.set_input_files("#pibFile", str(pdf))
        await pg.wait_for_function(f"{A}.pib()", timeout=30000)
        m2 = await pg.evaluate(f"{A}.pib()")
        check("bollettino PDF letto come il testo", m2["n"] == 5 and m2["areas"] == 2, m2)

        # ------------------------------------------------ 3. rotta con codice QR
        await pg.evaluate(f"{A}.setRoute([[13.30, 42.05], [13.45, 42.10], [13.62, 42.05]])")
        await pg.evaluate(f"{A}.state.route[0].name = 'Partenza di prova'; {A}.refresh()")
        await pg.click("#qrShow"); await pg.wait_for_selector("#qrImg svg", timeout=10000)
        png = TMP / "qr.png"; await (await pg.query_selector("#qrImg")).screenshot(path=str(png))
        check("codice QR mostrato", png.stat().st_size > 2000)
        await pg.screenshot(path=str(HERE / "v025-qr.png"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        check("Esc chiude la finestra del codice", await pg.evaluate("document.querySelector('#qrDlg').hidden"))
        await pg.evaluate(f"{A}.setRoute([[13.0, 42.0], [13.1, 42.1]])")
        await pg.click("#qrScan"); await pg.wait_for_timeout(800)
        await pg.set_input_files("#qrFile", str(png))
        await pg.wait_for_selector("#qrDlg[data-mode='confirm']", timeout=10000)
        sm = await pg.inner_text("#qrSum")
        check("codice letto da una foto: riepilogo", "3 punti" in sm and "Partenza di prova" in sm, sm[:80])
        await pg.click("[data-q='use']"); await pg.wait_for_timeout(500)
        r = await pg.evaluate(f"{A}.state.route.map(p => [p.lon, p.lat, p.name])")
        check("rotta ricevuta uguale all'originale", len(r) == 3 and abs(r[1][0] - 13.45) < 1e-6 and r[0][2] == "Partenza di prova", r)
        check("la rotta ricevuta si annulla con «Annulla»", not await pg.evaluate("document.querySelector('#undoWp').disabled"))

        # ------------------------------------------------ 4. barra di volo, menu «Altro», rilievo davanti
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(800)
        vis = await pg.evaluate("[...document.querySelectorAll('.flybar > .btn')].filter(b => b.offsetParent).map(b => b.id)")
        check("barra di volo: 4 azioni + Altro", vis == ["emergBtn", "gpsBtn", "nearBtn", "voiceBtn", "moreBtn"], vis)
        hgt = await pg.evaluate("document.querySelector('#gpsBtn').getBoundingClientRect().height")
        check("pulsanti alti almeno 52 px", hgt >= 52, hgt)
        bg = await pg.evaluate("getComputedStyle(document.querySelector('#emergBtn')).backgroundColor")
        rgb = [int(x) for x in bg[bg.index("(") + 1:bg.index(")")].split(",")[:3]]
        check("Emergenza a riposo non è piena di rosso", not (rgb[0] > 150 and rgb[1] < 90), bg)
        await pg.click("#moreBtn"); await pg.wait_for_timeout(200)
        check("«Altro» apre il menu", not await pg.evaluate("document.querySelector('#flyMore').hidden"))
        await pg.screenshot(path=str(HERE / "v025-altro.png"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        check("Esc chiude il menu", await pg.evaluate("document.querySelector('#flyMore').hidden"))
        await pg.click("#moreBtn"); await pg.click("#simBtn"); await pg.wait_for_timeout(600)
        check("Simula dal menu: il menu si chiude", await pg.evaluate("document.querySelector('#flyMore').hidden"))
        check("in simulazione il pulsante principale dice «Ferma sim.»", (await pg.inner_text("#gpsBtn")).strip() == "Ferma sim.")
        check("pallino su «Altro» con la simulazione accesa", await pg.evaluate("document.querySelector('#moreBtn').classList.contains('dot')"))
        await pg.click("#gpsBtn"); await pg.wait_for_timeout(400)
        check("«Ferma sim.» ferma la simulazione", not await pg.evaluate(f"{A}.state.fly.active"))
        # in volo tra i monti: colore solo nel cono davanti
        T0 = 1764835200000
        for k in range(3):
            await pg.evaluate(f"{A}.fix({{ lon: 13.42, lat: 42.12, altFt: 6500, gsKt: 95, trk: 315, t: {T0 + k * 1000} }})")
        ph = await pg.evaluate(f"{A}.state.fly.ph.phase")
        await pg.evaluate(f"{A}.state.fly.ph.phase = 'volo'")
        for k in range(3, 5):
            await pg.evaluate(f"{A}.fix({{ lon: 13.42, lat: 42.12, altFt: 6500, gsKt: 95, trk: 315, t: {T0 + k * 1000} }})")
        await pg.evaluate(f"{A}.setDim('3d')"); await pg.wait_for_timeout(2500)
        hz, fw = await pg.evaluate(f"[{A}.hazard(), {A}.hazardAhead()]")
        check("in volo: rilievo colorato solo nel cono davanti", hz[3] == 1 and fw[1] == 1 and fw[0] > 0, [hz[3], fw])
        await pg.screenshot(path=str(HERE / "v025-davanti.png"))
        await pg.evaluate(f"{A}.stopFly ? {A}.stopFly() : null")

        # ------------------------------------------------ 5. taratura della quota a terra
        fld = (await pg.evaluate(f"{A}.fieldsNear(13.5578, 42.0517)"))[0]
        alt = round(fld["elevM"] * 3.28084) + 50
        await pg.evaluate(f"{A}.state.fly.gcal = null; {A}.state.fly.ph.phase = 'terra'")
        for k in range(20):
            await pg.evaluate(f"{A}.fix({{ lon: {fld['lon']}, lat: {fld['lat']}, altFt: {alt}, gsKt: 0, trk: 0, t: {T0 + 3600e3 + k * 1000} }})")
        q = [x for x in await pg.evaluate(f"{A}.integrity()") if x["k"] == "Quota"][0]
        check(f"taratura a terra su {fld['icao'] or fld['name']}: scarto +50 ft", "+50 ft" in q["short"] and q["lvl"] != "crit", [q["short"], q["lvl"]])
        check("taratura: il testo dice che la quota non è corretta", "non è corretta" in q["text"])
        check("nessun errore JavaScript (tablet)", not errs, errs[:2])
        await ctx.close()

        # ------------------------------------------------ 6. fotocamera finta che inquadra il codice
        y4m = TMP / "qr.y4m"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-loop", "1", "-i", str(png), "-vf",
                        "scale=480:480:force_original_aspect_ratio=decrease,pad=640:480:(ow-iw)/2:(oh-ih)/2:white", "-t", "3", "-pix_fmt", "yuv420p", str(y4m)], check=True)
        b2 = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={y4m}"])
        ctx, pg, errs = await boot(b2, perms=["camera"])
        await pg.click("#qrScan")
        try:
            await pg.wait_for_selector("#qrDlg[data-mode='confirm']", timeout=20000); got = True
        except Exception:
            got = False
        check("fotocamera: codice letto dal video", got, await pg.inner_text("#qrMsg"))
        check("fotocamera spenta dopo la lettura", await pg.evaluate("!document.querySelector('#qrVideo').srcObject"))
        check("nessun errore JavaScript (fotocamera)", not errs, errs[:2])
        await b2.close(); await b.close()
    print(f"\n{sum(ok)}/{len(ok)} verifiche superate")
    sys.exit(0 if all(ok) else 1)

asyncio.run(main())
