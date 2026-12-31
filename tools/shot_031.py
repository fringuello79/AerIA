# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prove della 0.31.0 in Chrome (Playwright), sulla pagina di prova:
- GPS esterno: un salto impossibile si scarta e finisce nel registro; confermato da tre posizioni si accetta;
- rotta in un collegamento: aperta dal link, copiata da «Passa rotta», incollata in «Ricevi rotta»;
- chiamate radio: apertura a scelta, stampa dei foglietti da cosciale (quattro per A4, niente fuori dal foglietto) e dell'elenco.
Posizioni, nomi e frequenze sono INVENTATI. Server: cd web-prototype && python3 -m http.server 8765. Foto: tools/v031-*.png
Codice originale di fringuello79 di Avezzano.
"""
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright

A = "window.__airplanning"
HERE = Path(__file__).parent
URL = "http://localhost:8765/index.html"
ok = tot = 0


def check(name, cond, extra=""):
    global ok, tot
    tot += 1
    ok += bool(cond)
    print(("OK  " if cond else "NO  ") + name, "" if cond else extra)


# frasi NMEA con la somma di controllo: posizione ferma (velocità 0) alla latitudine data, 13°27' E, quota 800 m
NMEA = """window.__nmea = lat => { const g = Math.floor(lat), m = ((lat - g) * 60).toFixed(4).padStart(7, '0'), la = `${g}${m},N,01327.0000,E`;
  const cs = s => `$${s}*${[...s].reduce((c, ch) => c ^ ch.charCodeAt(0), 0).toString(16).toUpperCase().padStart(2, '0')}`;
  window.__airplanning.extLine(cs(`GPRMC,100000,A,${la},0.0,,311226,,`)); window.__airplanning.extLine(cs(`GPGGA,100000,${la},1,09,0.9,800.0,M,45.0,M,,`)); }"""


async def pagina(b, errs, url=URL, w=1280, h=800):
    ctx = await b.new_context(viewport={"width": w, "height": h}, locale="it-IT", timezone_id="Europe/Rome", permissions=["clipboard-read", "clipboard-write"])
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it", "api.github.com", "raw.githubusercontent.com"):
        await pg.route(f"**/{host}/**", lambda r: r.abort())
    await pg.goto(url)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10 && {A}.state.feats", timeout=120000)
    await pg.wait_for_timeout(1500)
    return ctx, pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        errs = []
        # 1. GPS esterno controllato
        ctx, pg = await pagina(b, errs)
        await pg.evaluate(NMEA); await pg.evaluate(f"{A}.setView('fly')")
        for _ in range(3):
            await pg.evaluate("__nmea(42.05)"); await pg.wait_for_timeout(1000)
        q = await pg.evaluate(f"({{ s: {A}.state.fly.source, lat: {A}.state.fly.pos?.lat, alt: Math.round({A}.state.fly.gpsAltFt) }})")
        check("GPS esterno: posizione e quota usate", q["s"] == "ext" and abs(q["lat"] - 42.05) < 1e-4 and q["alt"] == 2625, q)
        await pg.evaluate("__nmea(42.15)"); await pg.wait_for_timeout(1000)   # 11 km in un secondo
        q = await pg.evaluate(f"({{ lat: {A}.state.fly.pos.lat, reg: {A}.registroGps().filter(e => e.tipo === 'scarto').map(e => e.motivo) }})")
        check("GPS esterno: salto impossibile scartato e scritto nel registro", abs(q["lat"] - 42.05) < 1e-4 and q["reg"] == ["salto"], q)
        await pg.evaluate("__nmea(42.05)"); await pg.wait_for_timeout(1000)
        check("GPS esterno: tornato dov'era, si prosegue", await pg.evaluate(f"{A}.registroGps().filter(e => e.tipo === 'scarto').length") == 1)
        for _ in range(3):
            await pg.evaluate("__nmea(42.15)"); await pg.wait_for_timeout(1000)
        q = await pg.evaluate(f"({{ lat: {A}.state.fly.pos.lat, sp: {A}.registroGps().filter(e => e.tipo === 'spostata').length }})")
        check("GPS esterno: salto confermato da tre posizioni, accettato", abs(q["lat"] - 42.15) < 1e-4 and q["sp"] == 1, q)
        await ctx.close()

        # 2. rotta in un collegamento
        ctx, pg = await pagina(b, errs)
        await pg.evaluate(f"{A}.setRoute([[13.55778, 42.05167], [13.40, 42.15], [13.25, 42.30]]); ['Partenza prova', \"Punto d'uno\", 'Arrivo prova'].forEach((n, i) => {{ {A}.state.route[i].name = n; }}); {A}.refresh()")
        await pg.wait_for_timeout(600)
        await pg.evaluate("document.querySelector('#qrShow').click()"); await pg.wait_for_selector("#qrDlg:not([hidden]) #qrImg svg", timeout=20000)
        link = await pg.input_value("#qrLink")
        check("«Passa rotta»: link della versione nel browser, senza spazi", link.startswith("https://fringuello79.github.io/AerIA/app/#r=AERIA-R1") and " " not in link, link[:90])
        await pg.click("#qrDlg [data-q=copia]"); await pg.wait_for_timeout(300)
        check("«Copia link»: negli appunti", await pg.evaluate("navigator.clipboard.readText()") == link)
        await pg.screenshot(path=str(HERE / "v031-link.png"))
        await ctx.close()
        coda = link.split("#", 1)[1]
        ctx, pg = await pagina(b, errs, URL + "#" + coda)
        await pg.wait_for_selector("#qrDlg:not([hidden]) [data-qp=confirm]", timeout=20000)
        t = await pg.inner_text("#qrSum")
        check("aperta dal link: chiede conferma e toglie il codice dall'indirizzo", "3 punti" in t and "Partenza prova" in t and "#r=" not in pg.url, t[:80] + " " + pg.url[-30:])
        await pg.click("#qrDlg [data-q=use]"); await pg.wait_for_timeout(600)
        check("rotta del link sulla carta, nomi compresi", await pg.evaluate(f"{A}.state.route.map(p => p.name).join('|')") == "Partenza prova|Punto d'uno|Arrivo prova")
        await pg.evaluate(f"{A}.setRoute([])"); await pg.evaluate("document.querySelector('#qrScan').click()"); await pg.wait_for_timeout(500)
        await pg.fill("#qrPaste", f"Ecco la rotta di sabato: {link}"); await pg.wait_for_timeout(400)
        check("«Ricevi rotta»: link incollato dentro un messaggio", await pg.evaluate("document.querySelector('#qrDlg').dataset.mode") == "confirm")
        await pg.evaluate("document.querySelector('#qrDlg [data-q=close]').click(); document.querySelector('#qrScan').click()"); await pg.wait_for_timeout(300)
        await pg.fill("#qrPaste", "https://example.com/pagina-qualunque"); await pg.wait_for_timeout(300)
        check("testo senza rotta: detto, nessuna rotta inventata", "non c’è una rotta" in await pg.inner_text("#qrMsg") and await pg.evaluate(f"{A}.state.route.length") == 0)
        await ctx.close()
        ctx, pg = await pagina(b, errs, URL + "#r=AERIA-R1%7CC3500%7Crotto")
        await pg.wait_for_timeout(800)
        check("link guasto: nessuna rotta, nessun errore", await pg.evaluate(f"{A}.state.route.length") == 0 and await pg.evaluate("document.querySelector('#qrDlg').hidden"))
        await ctx.close()

        # 3. chiamate radio da stampare
        ctx, pg = await pagina(b, errs)
        await pg.evaluate(f"{A}.setRoute([[13.55778, 42.05167], [13.40, 42.15], [13.25, 42.30]]); {A}.setView('radio'); window.__stampe = 0; window.print = () => {{ window.__stampe++; }}; 0")
        await pg.wait_for_timeout(600)
        prima = await pg.evaluate("document.querySelector('#cards').innerText.includes('A tutte le stazioni')")
        await pg.select_option("#aperturaSel", "aria"); await pg.wait_for_timeout(300)
        t = await pg.inner_text("#cards")
        check("apertura a scelta: «Chiamata all’aria», ricordata", prima and "A tutte le stazioni," not in t and "Chiamata all’aria," in t and await pg.evaluate("JSON.parse(localStorage.getItem('airplanning.prefs')).apertura") == "aria")
        await pg.click("[data-stampa=cosciale]"); await pg.emulate_media(media="print"); await pg.wait_for_timeout(300)
        q = await pg.evaluate("""(() => { const F = [...document.querySelectorAll('#printForm .cs-foglio')], S = [...document.querySelectorAll('#printForm .cs')], r = F[0].getBoundingClientRect(), mm = 96 / 25.4;
          return { stampe: window.__stampe, fogli: F.length, n: S.length, perFoglio: F[0].children.length, w: r.width / mm, h: r.height / mm, cw: S[0].getBoundingClientRect().width / mm,
            fuori: S.filter(s => s.scrollHeight > s.clientHeight + 1).length, ultimo: S.at(-1).querySelector('b').textContent, fonti: /Fonte:/.test(document.querySelector('#printForm').innerText),
            ente: [...document.querySelectorAll('#printForm .cs p')].length, pagina: !!document.querySelector('#stampaPagina'), visibili: [...document.body.children].filter(e => e.offsetHeight > 0).map(e => e.id) }; })()""")
        check("cosciale: quattro foglietti da un quarto di A4 per foglio, niente fuori, istruzioni in fondo, senza fonti",
              q["stampe"] == 1 and q["perFoglio"] == min(4, q["n"]) and q["fogli"] == -(-q["n"] // 4) and abs(q["w"] - 210) < 0.5 and abs(q["h"] - 296.5) < 0.5 and abs(q["cw"] - 105) < 0.5
              and q["fuori"] == 0 and q["ultimo"] == "Istruzioni" and not q["fonti"] and q["pagina"] and q["visibili"] == ["printForm"], q)
        await pg.screenshot(path=str(HERE / "v031-cosciale.png"), full_page=True)
        # casi difficili: tante frasi corte, poche lunghe, parole lunghe, titolo su due righe; niente deve uscire dal foglietto
        q = await pg.evaluate("""import('/src/cosciale.js').then(m => { const mk = (n, len, par) => ({ titolo: 'Prova lunga con un titolo che va su due righe', ente: 'Ente di prova INVENTATO', freq: '130.005', pericolo: false,
            passi: Array.from({ length: n }, (_, i) => ({ pilota: true, testo: `${i} ${par.repeat(60)}`.slice(0, len) })) });
          const B = [mk(3, 60, 'parola '), mk(7, 50, 'parola '), mk(12, 50, 'parola '), mk(18, 50, 'parola '), mk(40, 50, 'parola '), mk(4, 300, 'parola '), mk(9, 140, 'WWWWWWWW MMMMMM '), mk(6, 90, 'avvicinamento ')];
          const d = document.querySelector('#printForm'), prima = d.innerHTML; d.innerHTML = m.htmlCosciale(B, { rotta: 'Prova', data: '31/12/2026', nominativo: 'I-XXXX' }, s => s);
          const r = [...d.querySelectorAll('.cs')].map(s => [parseFloat(s.style.fontSize), s.scrollHeight - s.clientHeight, s.scrollWidth - s.clientWidth]); d.innerHTML = prima; return r; })""")
        check("cosciale: frasi corte, lunghe e larghe stanno sempre nel foglietto, col carattere più grande possibile", q[0][0] == 15 and len({x[0] for x in q}) >= 3 and all(x[1] <= 1 and x[2] <= 1 for x in q), q)
        await pg.emulate_media(media="screen"); await pg.click("[data-stampa=elenco]"); await pg.wait_for_timeout(200)
        q = await pg.evaluate("({ s: window.__stampe, b: document.querySelectorAll('#printForm .ce-b').length, ente: document.querySelectorAll('#printForm .ce-ente').length, pagina: !!document.querySelector('#stampaPagina') })")
        check("elenco A4: un blocco per chiamata, margini normali", q["s"] == 2 and q["b"] >= 3 and not q["pagina"], q)
        await ctx.close()
        check("nessun errore JavaScript", not errs, errs)
        await b.close()
    print(f"{ok}/{tot} verifiche superate")
    sys.exit(0 if ok == tot else 1)

asyncio.run(main())
