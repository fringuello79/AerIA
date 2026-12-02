# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova automatica delle correzioni della 0.24.0 (Chrome headless, Playwright): dati salvati guasti, quota di
crociera, Esc e tasto «indietro», inquadratura 3D, nome della rotta nel GPX, file guasti in italiano, semaforo in
simulazione, pannello degli avvisi sul telefono. Serve il server locale: cd web-prototype && python3 -m http.server 8765
"""
import asyncio, json, sys
from playwright.async_api import async_playwright
A = "window.__airplanning"
URL = "http://localhost:8765/index.html"
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "KO  ") + name + (f"  [{info}]" if info else ""))

async def boot(b, w, h, init=None):
    ctx = await b.new_context(viewport={"width": w, "height": h}, locale="it-IT", accept_downloads=True)
    if init: await ctx.add_init_script(init)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        # 1. dati salvati guasti: l'app parte comunque
        bad = "try{localStorage.setItem('airplanning.prefs','null');localStorage.setItem('airplanning.liste','[1,2]');localStorage.setItem('airplanning.log','{\"a\":1}');localStorage.setItem('airplanning.traccia','null')}catch(e){}"
        try:
            ctx, pg, errs = await boot(b, 1334, 800, bad)
            check("avvio con preferenze «null» e liste/log guasti", not errs, errs[:1])
            await pg.click("#trackBtn") if await pg.is_visible("#trackBtn") else None
            await ctx.close()
        except Exception as e:
            check("avvio con preferenze «null»", False, str(e)[:120])
        # 2. tablet: quota, Esc, framing 3D, nome GPX, errori di importazione
        ctx, pg, errs = await boot(b, 1334, 800)
        await pg.fill("#cruise", "-500"); await pg.dispatch_event("#cruise", "change")
        v = await pg.input_value("#cruise"); check("quota negativa riportata a 0", v == "0", v)
        await pg.fill("#cruise", "99999"); await pg.dispatch_event("#cruise", "change")
        v = await pg.input_value("#cruise"); check("quota enorme riportata a 30000", v == "30000", v)
        await pg.fill("#cruise", "4500"); await pg.dispatch_event("#cruise", "change")
        await pg.evaluate(f"{A}.setRoute([[13.55778,42.05167],[13.309,42.379],[12.85,42.42]])"); await pg.wait_for_timeout(2500)
        await pg.click("#fitBtn"); await pg.wait_for_timeout(1200)
        rs = await pg.evaluate(f"{A}.routeScreen()")
        W, H, ins = rs['W'], rs['H'], rs['ins']
        okfit = all(ins['l'] + 5 <= x <= W - ins['r'] - 5 and 40 <= y <= H - ins['b'] - 5 for x, y in rs['pts'])
        check("3D: tutti i punti della rotta nell'area libera", okfit, f"{rs['pts']} ins={ins} W={W} H={H}")
        out = rs['pts']
        print("   punti della rotta sullo schermo:", out)
        await pg.screenshot(path="/home/claude/rev/fix-fit3d.png")
        # Esc chiude le impostazioni e le liste
        await pg.keyboard.press("Escape")
        check("Esc dentro un campo: esce dal campo", not await pg.evaluate("document.activeElement && document.activeElement.matches('input')"))
        await pg.evaluate("document.body.classList.add('settings-open')"); await pg.keyboard.press("Escape")
        check("Esc chiude le impostazioni", not await pg.evaluate("document.body.classList.contains('settings-open')"))
        await pg.evaluate(f"{A}.state.showChecks || document.getElementById('checkTop').click()"); await pg.wait_for_timeout(200)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        check("Esc chiude le liste di controllo", not await pg.evaluate(f"!!{A}.state.showChecks"))
        # GPX: nome senza « - »
        await pg.evaluate(f"{A}.setView('navlog')"); await pg.wait_for_timeout(800)
        async with pg.expect_download() as d: await pg.click("text=Esporta GPX")
        g = open(await (await d.value).path()).read()
        import re
        nm = re.search(r"<rte><name>(.*?)</name>", g).group(1); check("nome rotta GPX non vuoto", nm.strip() not in ("-", "", "–"), nm)
        # piano guasto: messaggio in italiano
        open("/tmp/rotto.json", "w").write('{"format":')
        open("/tmp/nullo.json", "w").write('null')
        for fn, pat in [("/tmp/rotto.json", "danneggiato"), ("/tmp/nullo.json", "non è un file di piano")]:
            await pg.set_input_files('input[type=file][data-act="open"]', fn); await pg.wait_for_timeout(800)
            txt = await pg.evaluate("document.getElementById('navlog').querySelector('.warn.crit')?.innerText || ''")
            check(f"errore italiano per {fn.split('/')[-1]}", pat in txt and "Cannot read" not in txt and "JSON at position" not in txt, txt[:140].replace('\n', ' '))
        await pg.evaluate(f"{A}.setView('plan')"); await pg.wait_for_timeout(500)
        # indietro: con un dettaglio aperto chiude, altrimenti esce
        r = await pg.evaluate("window.aeriaIndietro()"); check("indietro senza finestre: esci", r == "esci", r)
        await pg.evaluate("document.body.classList.add('settings-open')")
        r = await pg.evaluate("window.aeriaIndietro()"); check("indietro con impostazioni aperte: chiude", r == "chiuso" and not await pg.evaluate("document.body.classList.contains('settings-open')"), r)
        # in volo (simulazione) serve una seconda pressione
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(600)
        await pg.click("#simBtn") if await pg.is_visible("#simBtn") else await pg.evaluate(f"{A}.startSim && {A}.startSim()")
        await pg.wait_for_timeout(1500)
        # carta disegnata fino in alto anche in volo (prima una fascia vuota alta quanto barra e profilo)
        await pg.click("button[data-dim='2d']"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path="/tmp/shot024-volo2d.png")
        from PIL import Image
        im = Image.open("/tmp/shot024-volo2d.png").convert("RGB"); bg = (221, 229, 236)
        col = [im.getpixel((400, y)) for y in (200, 260)]
        check("volo 2D: carta disegnata anche nella parte alta", all(c != bg for c in col), col)
        await pg.click("button[data-dim='3d']"); await pg.wait_for_timeout(800)
        integ = await pg.evaluate("document.getElementById('integ')?.innerText || ''")
        check("semaforo in simulazione non dice «spenta»", "spenta" not in integ, integ[:80].replace('\n', ' '))
        await pg.evaluate("document.body.classList.add('right-closed')")
        r1 = await pg.evaluate("window.aeriaIndietro()"); vis = await pg.evaluate("document.getElementById('toast').classList.contains('on')")
        r2 = await pg.evaluate("window.aeriaIndietro()")
        check("in volo: prima pressione chiede conferma, seconda esce", r1 == "attendi" and vis and r2 == "esci", f"{r1} {vis} {r2}")
        await pg.wait_for_timeout(300); await pg.screenshot(path="/home/claude/rev/fix-toast.png")
        check("nessun errore JavaScript (tablet)", not errs, errs[:2])
        await ctx.close()
        # 3. telefono: entrando in Volo il pannello resta chiuso
        ctx, pg, errs = await boot(b, 412, 860)
        await pg.evaluate("document.body.classList.remove('right-closed')")
        await pg.evaluate(f"{A}.setView('plan')"); await pg.evaluate("document.body.classList.add('right-closed')")
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(800)
        check("telefono: in Volo il pannello avvisi non copre la carta", await pg.evaluate("document.body.classList.contains('right-closed')"))
        await pg.screenshot(path="/home/claude/rev/fix-tel-volo.png")
        check("nessun errore JavaScript (telefono)", not errs, errs[:2])
        await ctx.close(); await b.close()
    print(f"\n{sum(ok)}/{len(ok)} verifiche superate")
    sys.exit(0 if all(ok) else 1)
asyncio.run(main())
