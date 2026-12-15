# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova automatica di salite, discese e scali (0.27.0), Chrome headless con Playwright.

Apre nell'app il giro vero del 15/12/2026 (Celano – Carsoli – Rieti – Perugia – Foligno – Celano, P96 Golf, tre scali)
e confronta tempi, orari e profilo con il piano ricalcolato a mano con strumenti indipendenti (pyproj, pygeomag).
Serve il server locale con il pacchetto «Italia centrale» in data/centro:
  cd web-prototype && python3 -m http.server 8765
Uso: python3 tools/shot_scali.py
"""
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright
A = "window.__airplanning"
PIANO = Path(__file__).parent.parent / "tests" / "fixtures" / "giro-scali-2026-12-15.json"
# piano ricalcolato a mano: minuti di ogni tratto (salita compresa, vento anche in salita) e decolli
MANO = [15.5, 14.4, 28.4, 8.5, 41.2]
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "KO  ") + name + (f"  [{info}]" if info != "" else ""))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox"])
        pg = await (await b.new_context(viewport={"width": 1334, "height": 800}, locale="it-IT", timezone_id="Europe/Rome")).new_page()
        pg.set_default_timeout(180000); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it", "api.github.com", "github.com", "raw.githubusercontent.com"):
            await pg.route(f"**/{host}/**", lambda r: r.abort())
        await pg.goto("http://localhost:8765/index.html")
        await pg.wait_for_function("document.querySelector('#chips').innerText.includes('Italia centrale')")
        await pg.select_option("#pilot", "avanzato"); await pg.fill("#date", "2026-12-15"); await pg.dispatch_event("#date", "change")
        await pg.evaluate(f"{A}.setView('navlog')"); await pg.wait_for_timeout(500)
        await pg.set_input_files('[data-act="open"]', str(PIANO)); await pg.wait_for_timeout(2000)
        # carica il rilievo fine lungo la rotta, poi ricalcola
        await pg.evaluate(f"(async () => {{ const A = {A}; for (const p of A.state.route) {{ A.lookAt(p.lon, p.lat); await new Promise(r => setTimeout(r, 1300)); }} for (let i = 0; i < 8; i++) {{ A.refresh(); await new Promise(r => setTimeout(r, 400)); }} }})()")
        await pg.evaluate(f"{A}.setView('navlog')"); await pg.wait_for_timeout(1000)
        r = await pg.evaluate(f"""(() => {{ const A = {A}, s = A.state, p = s.profile, n = s.nav;
          return {{ land: s.route.map(q => !!q.land), alt: s.route.map(q => q.altFt ?? null), voli: p.flights.length,
            legs: n.legs.map(l => ({{ t: l.timeMin, c: l.cruiseMin, up: l.climbMin, dep: l.dep || '', eto: l.eto || '', stop: l.stopMin ?? null }})),
            tot: n.totalMin, elapsed: n.elapsedMin,
            campi: p.flights.map(f => [f.arrElevFt, Math.round(Math.min(...p.pts.filter(q => Math.abs(q.d - f.d1) < 1).map(q => q.alt)))]), partenze: p.flights.map(f => [f.depElevFt, Math.round(Math.min(...p.pts.filter(q => Math.abs(q.d - f.d0) < 1).map(q => q.alt)))]),
            ev: p.events.map(e => e.kind), warn: s.analysis.warnings.map(w => w.title),
            tab: [...document.querySelectorAll('.nl-climb tbody tr')].length, righe: [...document.querySelectorAll('.nl-climb tbody tr')].map(tr => tr.innerText.replace(/\\s+/g, ' ').trim()), testo: document.querySelector('.nl-climb')?.innerText || '' }}; }})()""")
        check("il piano si apre con i tre scali", r["land"] == [False, False, True, True, True, False], r["land"])
        check("la rotta è divisa in quattro voli", r["voli"] == 4, r["voli"])
        check("la quota di Perugia resta quella del pilota (2500 ft), non alzata come un sorvolo", r["alt"][3] == 2500 and not any("alzata" in w for w in r["warn"]), r["alt"])
        check("a ogni scalo il profilo arriva alla quota del campo", all(abs(a - e) <= 1 for e, a in r["campi"]), r["campi"])
        check("da ogni scalo il profilo riparte dalla quota del campo", all(abs(a - e) <= 1 for e, a in r["partenze"]), r["partenze"])
        check("ogni volo ha la sua fine salita e il suo inizio discesa", r["ev"].count("TOC") == 4 and r["ev"].count("TOD") == 4, r["ev"])
        t = [round(l["t"], 1) for l in r["legs"]]
        check("il primo tratto di ogni volo comprende la salita", all(r["legs"][i]["up"] > 1 and r["legs"][i]["t"] > r["legs"][i]["c"] for i in (0, 2, 3, 4)), [round(l["up"], 1) for l in r["legs"]])
        check("tempi dei tratti entro 2 minuti dal piano ricalcolato a mano", all(abs(a - m) <= 2 for a, m in zip(t, MANO)), f"app {t} · a mano {MANO}")
        check("tempo di volo entro 2 minuti su 108", abs(r["tot"] - 108) <= 2, round(r["tot"], 1))
        check("decolli dopo le soste di 25 minuti: 10:45, 11:40, 12:33, 13:06", [l["dep"] for l in r["legs"]] == ["10:45", "", "11:40", "12:33", "13:06"], [l["dep"] for l in r["legs"]])
        check("la sosta sposta gli orari, non il tempo di volo", abs(r["elapsed"] - r["tot"] - 75) < 0.01, [round(r["elapsed"], 1), round(r["tot"], 1)])
        check("tabella «Salite e discese» con una riga per ogni evento", r["tab"] >= 8 and "LIAF Foligno → LIAH Celano" in r["testo"], r["tab"])
        ora = lambda testo: next((x.split()[-1] for x in reversed(r["righe"]) if testo in x), "")
        check("ore della tabella: discesa sul campo di Celano quando comincia (5 minuti prima), circuito all'ora di arrivo del log", ora("circuito a") == r["legs"][-1]["eto"] and ora("discesa sul campo da 5600") == "13:44", [ora("discesa sul campo da 5600"), ora("circuito a"), r["legs"][-1]["eto"]])
        check("avvisi di salita e discesa sul campo col nome del campo", any(w.startswith("LIAF Foligno: sali sul campo") for w in r["warn"]) and any(w.startswith("LIAH Celano: arriva sul campo") for w in r["warn"]), [w for w in r["warn"] if "campo" in w])
        # stampa
        await pg.evaluate("window.print = () => {}"); await pg.click('[data-act="print"]'); await pg.wait_for_timeout(300)
        st = await pg.evaluate("document.querySelector('#printForm .pf.log').innerText")
        check("la stampa riporta decolli, atterraggi e soste", all(x in st for x in ("T/O 11:40", "T/O 13:06", "ATTERRAGGIO · sosta 25′")))
        # togli e rimetti uno scalo
        await pg.evaluate(f"{A}.setView('plan'); {A}.setDim('2d')"); await pg.wait_for_timeout(3000)
        li = await pg.evaluate(f"({{ lista: [...document.querySelectorAll('#wpList .leg')].map(e => Number((e.innerText.match(/· (\\d+) min/) || [])[1])), log: {A}.state.nav.legs.map(l => Math.round(l.timeMin)) }})")
        check("l'elenco dei punti mostra gli stessi minuti del log", li["lista"] == li["log"], li)
        await pg.uncheck('[data-land="3"]'); await pg.wait_for_timeout(2500)
        a = await pg.evaluate(f"({{ alt: {A}.state.route[3].altFt, voli: {A}.state.profile.flights.length }})")
        check("senza lo scalo Perugia è un sorvolo: tre voli e quota alzata sopra il rilievo", a["voli"] == 3 and a["alt"] > 2500, a)
        await pg.check('[data-land="3"]'); await pg.wait_for_timeout(2500)
        a = await pg.evaluate(f"({{ alt: {A}.state.route[3].altFt, voli: {A}.state.profile.flights.length }})")
        check("rimesso lo scalo torna la quota del pilota", a["voli"] == 4 and a["alt"] == 2500, a)
        # rotta corta: nessun errore con zero o un punto
        await pg.evaluate(f"{A}.setRoute([])"); await pg.wait_for_timeout(800)
        await pg.evaluate(f"{A}.setRoute([[13.55778, 42.05167]])"); await pg.wait_for_timeout(800)
        check("nessun errore JavaScript (anche con rotta vuota o di un solo punto)", not errs, errs)
        await b.close()
    print(f"\n{sum(ok)}/{len(ok)} verifiche superate"); sys.exit(0 if all(ok) else 1)
asyncio.run(main())
