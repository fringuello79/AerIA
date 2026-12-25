# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova automatica delle novità della 0.25.0 (Chrome headless, Playwright):
- barra di volo a 4 azioni + «Altro», Esc, simulazione dal menu, rilievo colorato solo davanti;
- taratura della quota a terra (scarto noto di +50 ft su un campo del pacchetto);
- rotta con codice QR: codice creato, letto da una foto e dalla fotocamera (finta, con il codice come video);
- bollettino NOTAM di prova (INVENTATO, tests/fixtures/pib-prova-INVENTATO.txt) in testo e in PDF: aree sulla carta,
  controllo della rotta, NOTAM del campo, giorno sbagliato.
Serve il server locale: cd web-prototype && python3 -m http.server 8765
"""
import asyncio, datetime, subprocess, sys, tempfile
from pathlib import Path
from playwright.async_api import async_playwright
A = "window.__airplanning"
URL = "http://localhost:8765/index.html"
HERE = Path(__file__).parent
PIB = HERE.parent / "tests" / "fixtures" / "pib-prova-INVENTATO.txt"
TMP = Path(tempfile.mkdtemp(prefix="aeria025-"))
# Il bollettino di prova vale «oggi» (e un'area tra 6 giorni): in volo contano i NOTAM del giorno vero, non della data del piano
TODAY = datetime.date.today(); LATER = TODAY + datetime.timedelta(days=6)
DAY, DAY2 = TODAY.isoformat(), LATER.isoformat()
PIB_TXT = TMP / "pib-prova-INVENTATO.txt"
PIB_TXT.write_text(PIB.read_text().replace("261204", TODAY.strftime("%y%m%d")).replace("261210", LATER.strftime("%y%m%d")))
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "KO  ") + name + (f"  [{info}]" if info else ""))

async def boot(b, w=1334, h=800, perms=None):
    ctx = await b.new_context(viewport={"width": w, "height": h}, locale="it-IT", permissions=perms or [])
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
    await pg.evaluate("document.querySelector('#date').value = '" + DAY + "'; document.querySelector('#date').dispatchEvent(new Event('input'))")
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        ctx, pg, errs = await boot(b)

        # ------------------------------------------------ 1. bollettino NOTAM (testo)
        await pg.evaluate(f"{A}.setRoute([[13.30, 42.05], [13.62, 42.05]])")
        await pg.evaluate(f"{A}.state.route[1].name = 'PROV'; {A}.refresh()")
        await pg.set_input_files("#pibFile", str(PIB_TXT))
        await pg.wait_for_function(f"{A}.pib()", timeout=20000); await pg.wait_for_timeout(800)
        m = await pg.evaluate(f"{A}.pib()")
        check("bollettino letto: 6 NOTAM, 1 da leggere a mano", m["n"] == 6 and m["unread"] == 1, m)
        check("nel giorno del volo 2 aree sulla carta (X9901, X9902; non la FIR, non l'altro giorno)", m["areas"] == 2, m)
        ids = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        check("spazi NOTAM attivi nel giorno", sorted(ids) == ["NOTAM:X9901/26", "NOTAM:X9902/26"], ids)
        body = await pg.inner_text("body")
        check("controllo della rotta: NOTAM X9901 attraversato", "NOTAM X9901/26" in body)
        rd = await pg.evaluate(f"{A}.ready()")
        nt = [x for x in rd if x["k"].startswith("NOTAM")]
        check("pronto al volo: con un NOTAM non letto dal programma non c'è il via libera", any(x["k"] == "NOTAM" and x["lvl"] == "warn" and "non letti" in x["text"] for x in nt), [(x["k"], x["lvl"]) for x in nt])
        check("pronto al volo: NOTAM senza area nella zona della rotta (ATZ temporanea X9906)", any(x["k"] == "NOTAM in rotta" and "X9906/26" in x["text"] for x in nt), [x["k"] for x in nt])
        lst = await pg.inner_text("#notamList")
        check("elenco: il NOTAM non letto è in cima; il testo E) con l'elenco A) B) è intero", lst.find("X9907/26") < lst.find("X9901/26") and "B) SECONDA PARTE." in await pg.evaluate("document.querySelector('#notamList').textContent"))
        check("pronto al volo: NOTAM della pista all'arrivo (PROV)", any(x["k"] == "NOTAM arrivo" and "X9903" in x["text"] for x in nt))
        await pg.screenshot(path=str(HERE / "v025-notam.png"))
        # giorno diverso: l'area del 10/12 entra, quelle del 4/12 escono
        await pg.evaluate("document.querySelector('#date').value = '" + DAY2 + "'; document.querySelector('#date').dispatchEvent(new Event('input'))")
        await pg.wait_for_timeout(600)
        ids = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        check("cambiando la data cambiano i NOTAM sulla carta", ids == ["NOTAM:X9905/26"], ids)
        await pg.evaluate("document.querySelector('#date').value = '" + DAY + "'; document.querySelector('#date').dispatchEvent(new Event('input'))")
        # bollettino salvato: dopo il riavvio c'è ancora
        await pg.reload(); await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
        await pg.evaluate("document.querySelector('#date').value = '" + DAY + "'; document.querySelector('#date').dispatchEvent(new Event('input'))")
        await pg.wait_for_timeout(500)
        check("dopo il riavvio il bollettino resta", (await pg.evaluate(f"{A}.pib()") or {}).get("n") == 6)
        check("dopo il riavvio le aree tornano sulla carta", await pg.evaluate(f"{A}.state.airspaces.some(a => a.id === 'NOTAM:X9901/26')"))

        # ------------------------------------------------ 2. bollettino in PDF (creato da Chrome con lo stesso testo)
        pp = await ctx.new_page()
        await pp.set_content("<pre style='font:11px monospace'>" + PIB_TXT.read_text().replace("&", "&amp;").replace("<", "&lt;") + "</pre>")
        pdf = TMP / "pib-prova.pdf"; await pp.pdf(path=str(pdf)); await pp.close()
        await pg.click("#pibClear"); await pg.wait_for_timeout(300)
        check("bollettino tolto", await pg.evaluate(f"{A}.pib()") is None)
        await pg.set_input_files("#pibFile", str(pdf))
        await pg.wait_for_function(f"{A}.pib()", timeout=30000)
        m2 = await pg.evaluate(f"{A}.pib()")
        check("bollettino PDF letto come il testo", m2["n"] == 6 and m2["areas"] == 2 and m2["unread"] == 1, m2)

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
        await pg.click("#undoWp"); await pg.wait_for_timeout(400)
        r0 = await pg.evaluate(f"{A}.state.route.map(p => [p.lon, p.lat])")
        check("«Annulla» riporta la rotta che c'era prima di riceverla", len(r0) == 2 and abs(r0[0][0] - 13.0) < 1e-6, r0)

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
        check("in simulazione la barra mostra la radio e il menu dice «Ferma sim.» (0.30.0)", await pg.evaluate("document.querySelector('#radioBtn').offsetWidth > 0 && document.querySelector('#simLbl').textContent === 'Ferma sim.'"))
        check("pallino su «Altro» con la simulazione accesa", await pg.evaluate("document.querySelector('#moreBtn').classList.contains('dot')"))
        await pg.click("#moreBtn"); await pg.click("#simBtn"); await pg.wait_for_timeout(400)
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
        check("in volo: rilievo colorato nel settore davanti (5 min) e nel disco di 3 km attorno", hz[3] == 1 and fw[1] == 1 and 14 < fw[0] < 15.5 and abs(fw[2] - 3) < 0.05 and abs(fw[3] - 0.6) < 1e-6, [hz[3], fw])
        await pg.screenshot(path=str(HERE / "v025-davanti.png"))
        # piano per un altro giorno, ma si vola oggi col GPS: valgono i NOTAM di oggi (come per le regole del giorno)
        await pg.evaluate(f"{A}.stopFly ? {A}.stopFly() : null")
        await pg.evaluate("document.querySelector('#date').value = '" + DAY2 + "'; document.querySelector('#date').dispatchEvent(new Event('input'))"); await pg.wait_for_timeout(400)
        await pg.evaluate(f"{A}.setRoute([[13.20, 42.05], [13.62, 42.05]])"); await pg.wait_for_timeout(300)   # la previsione segue la rotta
        plan_ids = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        await pg.evaluate(f"{A}.fix({{ lon: 13.27, lat: 42.05, altFt: 5000, gsKt: 95, trk: 90, t: {T0 + 4500} }})"); await pg.wait_for_timeout(300)
        fly_ids = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        check("piano per un altro giorno, volo oggi: in volo valgono i NOTAM di oggi", plan_ids == ["NOTAM:X9905/26"] and sorted(fly_ids) == ["NOTAM:X9901/26", "NOTAM:X9902/26"], [plan_ids, fly_ids])
        await pg.evaluate(f"{A}.state.fly.ph.phase = 'volo'")
        # verso l'area del NOTAM X9901 (centro 42°03'N 013°26'E, 5 NM, fino a 6000 ft): avviso prima di entrare, poi «Sei dentro»
        for k in range(5, 9):
            await pg.evaluate(f"{A}.fix({{ lon: 13.27, lat: 42.05, altFt: 5000, gsKt: 95, trk: 90, t: {T0 + k * 1000} }})")
        await pg.wait_for_timeout(400)
        w = await pg.inner_text("#warnings")
        check("in volo verso l'area di un NOTAM: avviso con il nome e la natura", "NOTAM X9901/26 zona temporanea" in w and "tra " in w, w[:160].replace("\n", " "))
        for k in range(9, 12):
            await pg.evaluate(f"{A}.fix({{ lon: 13.4333, lat: 42.05, altFt: 5000, gsKt: 95, trk: 90, t: {T0 + k * 1000} }})")
        await pg.wait_for_timeout(400)
        check("in volo dentro l'area: «Sei dentro: NOTAM X9901/26 zona temporanea»", "Sei dentro: NOTAM X9901/26 zona temporanea" in await pg.inner_text("#warnings"))
        await pg.evaluate(f"{A}.stopFly ? {A}.stopFly() : null")
        check("a fine volo la taratura della quota si azzera", await pg.evaluate(f"{A}.state.fly.gcal == null"))
        back = await pg.evaluate(f"{A}.state.airspaces.filter(a => a.type === 'NOTAM').map(a => a.id)")
        check("a fine volo tornano i NOTAM della data del piano", back == ["NOTAM:X9905/26"], back)
        await pg.evaluate("document.querySelector('#date').value = '" + DAY + "'; document.querySelector('#date').dispatchEvent(new Event('input'))"); await pg.wait_for_timeout(300)

        # liste di controllo: salto a una pagina lontana e spunta immediata, mentre le pagine scorrono ancora
        await pg.click("#moreBtn"); await pg.click("#checkBtn"); await pg.wait_for_timeout(500)
        npg = await pg.evaluate("document.querySelectorAll('#checks .ckpage').length")
        far = min(npg - 1, 7)
        await pg.click(f"#checks .ckseg[data-p='{far}']")
        await pg.click(f"#checks .ckpage[data-p='{far}'] [data-c='item'][data-i='0']")
        cnt = await pg.evaluate("[...document.querySelectorAll('#checks [data-cnt]')].map(e => e.textContent.split('/')[0].trim())")
        check("liste: la spunta va sulla pagina toccata anche mentre le pagine scorrono", len(cnt) > far and cnt[far] == "1" and sum(c == "0" for c in cnt) == len(cnt) - 1, [far, cnt])
        await pg.click("#checks [data-c='reset']"); await pg.click("#checks [data-c='close']")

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
        await b2.close()

        # ------------------------------------------------ 7. telefono 412×860: barra di volo senza scritte tagliate
        ctx, pg, errs = await boot(b, 412, 860)
        await pg.evaluate(f"{A}.setRoute([[13.30, 42.05], [13.45, 42.10], [13.62, 42.05]])")
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(1000)
        bx = await pg.evaluate("[...document.querySelectorAll('.flybar > .btn')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return [b.id, Math.round(r.left), Math.round(r.right), Math.round(r.width), b.scrollWidth > b.clientWidth + 1] })")
        check("telefono: 5 pulsanti dentro lo schermo, larghi almeno 48 px", len(bx) == 5 and all(x[1] >= 0 and x[2] <= 412 and x[3] >= 48 for x in bx), bx)
        check("telefono: nessuna scritta tagliata (Emergenza, Avvia GPS)", not any(x[4] for x in bx), bx)
        await pg.click("#moreBtn"); await pg.click("#simBtn"); await pg.wait_for_timeout(500)
        cut = await pg.evaluate("(() => { const b = document.querySelector('#simBtn'); return [b.textContent.trim(), b.scrollWidth > b.clientWidth + 1] })()")
        check("telefono: «Ferma sim.» intero", cut[0] == "Ferma sim." and not cut[1], cut)
        await pg.click("#moreBtn"); await pg.click("#simBtn"); await pg.click("#moreBtn"); await pg.wait_for_timeout(300)
        mb = await pg.evaluate("(() => { const r = document.querySelector('#flyMore').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top)] })()")
        check("telefono: menu «Altro» dentro lo schermo", mb[0] >= 0 and mb[1] <= 412 and mb[2] >= 0, mb)
        await pg.screenshot(path=str(HERE / "v025-telefono.png"))
        check("nessun errore JavaScript (telefono)", not errs, errs[:2])
        await ctx.close(); await b.close()
    print(f"\n{sum(ok)}/{len(ok)} verifiche superate")
    sys.exit(0 if all(ok) else 1)

asyncio.run(main())
