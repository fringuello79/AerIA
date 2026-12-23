# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova in Chrome del controllo «Sottovento» (0.29.0) sugli avvisi di pianificazione.

1. Server locale:      cd web-prototype && python3 -m http.server 8765
2. Prova:              python3 tools/shot_029.py

Rotta Celano → Velino → Rieti sul terreno del pacchetto incluso. Tre casi: senza previsione (creste «non controllate»),
con la previsione vera salvata del 6/11/2026 09 UTC, con lo stesso campione a vento per cinque (INVENTATO, solo per
avere di sicuro un avviso). Esce con codice 1 se una verifica non passa.
"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
FX = json.loads((ROOT / "tests/fixtures/icon2i-2026-11-06T09.json").read_text())
ROUTE = [[13.55778, 42.05167], [13.40, 42.15], [13.25, 42.30], [13.02, 42.40]]
ok = []


def check(name, cond, extra=""):
    ok.append(bool(cond))
    print(("OK   " if cond else "NO   ") + name + (f" — {extra}" if extra else ""))


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1280, "height": 800})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it"):
            await pg.route(f"**/{host}/**", lambda r: r.abort())
        await pg.goto("http://localhost:8765/index.html")
        await pg.wait_for_function("document.querySelector('#chips').innerText.includes('Terreno')", timeout=60000)
        await pg.wait_for_timeout(1500)
        await pg.evaluate(f"window.__airplanning.setRoute({ROUTE})")
        await pg.wait_for_timeout(2000)
        w0 = await pg.inner_text("#warnings")
        check("senza previsione: creste segnalate come non controllate", "Sottovento non controllato" in w0)

        await pg.evaluate(f"window.__airplanning.setForecast({json.dumps(FX)})")
        await pg.wait_for_timeout(2500)
        w1 = await pg.inner_text("#warnings")
        check("con la previsione vera: nessuna cresta «non controllata»", "Sottovento non controllato" not in w1)
        print("     avvisi sottovento con il vento vero:", [l for l in w1.splitlines() if "ottovento" in l or "cresta" in l.lower()][:6])

        strong = json.loads(json.dumps(FX))
        for k, v in strong["v"].items():
            if k.startswith("wind_speed_"):
                strong["v"][k] = [x * 5 if isinstance(x, (int, float)) else x for x in v]
        await pg.evaluate(f"window.__airplanning.setForecast({json.dumps(strong)})")
        await pg.wait_for_timeout(2500)
        w2 = await pg.inner_text("#warnings")
        check("vento per cinque (INVENTATO): avviso di sottovento sulla rotta", "sottovento" in w2.lower() and "Cresta a" in w2)
        check("vento per cinque (INVENTATO): vento in cresta forte", "Vento in cresta forte" in w2)
        await pg.screenshot(path=str(ROOT / "tools/out_029.png"))
        check("nessun errore JavaScript", not errors, "; ".join(errors[:3]))
        await b.close()
    print(f"\n{sum(ok)} verifiche su {len(ok)}")
    sys.exit(0 if all(ok) else 1)


asyncio.run(main())
