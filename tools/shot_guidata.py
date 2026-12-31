# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Pianificazione guidata a prova di errore, in Chrome a larghezza telefono: si sbaglia apposta a ogni schermata.
Server: cd web-prototype && python3 -m http.server 8765. Con un argomento salva le foto in quella cartella.
Codice originale di fringuello79 di Avezzano.
"""
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright

A = "window.__airplanning"
FOTO = Path(sys.argv[1]) if len(sys.argv) > 1 else None
URL = "http://localhost:8765/index.html"
ok = tot = 0


def check(name, cond, extra=""):
    global ok, tot
    tot += 1
    ok += bool(cond)
    print(("OK  " if cond else "NO  ") + name, "" if cond else extra)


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
        ctx, pg = await pagina(b, errs, w=390, h=800)
        n = 0

        async def foto():
            nonlocal n
            n += 1
            if FOTO: await pg.screenshot(path=str(FOTO / f"guida-{n}.png"))

        async def g(k, extra=""): await pg.click(f"#pianoDlg [data-g='{k}']{extra}")
        async def testo(): return await pg.inner_text("#pianoBody")
        async def scrivi(q): await pg.fill("#pianoQ", q)
        async def scegli(q): await scrivi(q); await pg.click("#pianoHits .ghit >> nth=0")
        rotta = f"{A}.state.route.map(p => [p.name, !!p.land, p.stopMin ?? null, !!p.airborne])"
        quota = "document.getElementById('cruise').value"

        # una rotta e una quota di prima, da ritrovare se si rinuncia
        check("senza rotta il tasto si vede sulla carta", await pg.is_visible("#pianoInizio"))
        await foto()
        await pg.evaluate(f"{A}.setRoute([[13.40, 42.05], [13.60, 42.10]])")
        prima, q0 = await pg.evaluate(rotta), await pg.evaluate(quota)
        check("con una rotta il tasto lascia libera la carta", not await pg.is_visible("#pianoInizio"))
        await pg.click("#openLeft"); await pg.click("#pianoApri")
        check("si apre dal pannello «Rotta»: 1 di 4", await pg.inner_text("#pianoPasso") == "Passo 1 di 4")
        # partenza
        await g("avanti")
        check("avanti senza niente: dice che cosa fare", "Prima scegli da dove parti" in await testo())
        await scrivi("zzqqxx")
        check("nome che non esiste: lo dice", "Non trovo «zzqqxx»" in await testo())
        await scrivi("<b>x</b>")
        check("caratteri strani: scritti come testo", "Non trovo «<b>x</b>»" in await testo())
        await scrivi("celano"); await g("avanti")
        check("scritto ma non toccato: chiede di toccare un nome", "Tocca un nome" in await testo())
        await foto()
        h = await pg.evaluate("Math.min(...[...document.querySelectorAll('#pianoDlg button')].filter(b => b.offsetParent).map(b => b.offsetHeight))")
        check("tasti da dito", h >= 40, h)
        await scegli("celano")
        s = await testo()
        check("la spunta «Decollo da qui» è già messa", "Decollo da qui" in s and await pg.is_checked("[data-gt=decollo]") and "Qui non risulta" not in s, s)
        await foto()
        await pg.uncheck("[data-gt=decollo]")
        check("tolta: spiega che si è già in volo", "già in volo" in await testo())
        await pg.check("[data-gt=decollo]"); await g("avanti")
        # arrivo: una città, senza campo
        await scrivi("avezzano"); i = await pg.evaluate("[...document.querySelectorAll('#pianoHits .ghit')].findIndex(b => /città|paese/.test(b.innerText))")
        await pg.click(f"#pianoHits .ghit >> nth={i}")
        s = await testo()
        check("arrivo in una città: avvisa e propone il campo più vicino", "Qui non risulta un campo" in s and "Usa il campo più vicino" in s, s)
        await foto()
        await pg.click("[data-gt=atterro]")
        s = await testo()
        check("«Atterro qui» tolta: diventa una tappa e chiede dove si atterra", "ci passi sopra. E dove atterri?" in s, s)
        await pg.click("#pianoDlg [data-g=torno]"); await g("avanti")
        s = await testo()
        check("tappe: la città da sorvolare c'è già", "Avezzano" in s and "atterraggio finale" in s, s)
        await g("aggiungi"); await scegli("LIAP"); await g("avanti")
        check("campo tra le tappe: chiede se ci si atterra", "che cosa fai a" in await testo(), await testo())
        await foto()
        # chiusura dell'app a metà
        await pg.reload(); await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10 && {A}.state.feats", timeout=120000); await pg.wait_for_timeout(1500)
        if not await pg.is_visible("#pianoApri"): await pg.click("#openLeft")
        await pg.click("#pianoApri")
        check("app chiusa a metà: si riprende da lì", await pg.inner_text("#pianoPasso") == "Passo 3 di 4" and "Avezzano" in await testo())
        await pg.click("#pianoDlg [data-k=tocco] >> nth=1")
        # doppione
        await g("aggiungi"); await scegli("LIAP"); await pg.click("#pianoDlg [data-k=fermo] >> nth=2"); await g("avanti")
        check("stesso campo due volte di fila: si ferma", "due volte di fila" in await testo(), await testo())
        await pg.click("#pianoDlg [data-g=togli] >> nth=2")
        # sulla carta
        await g("aggiungi"); await g("carta")
        check("scelta sulla carta: la finestra si toglie e resta l'istruzione", not await pg.is_visible("#pianoDlg") and await pg.is_visible("#pianoTap"))
        await foto()
        await pg.evaluate(f"{A}.back ? {A}.back() : window.aeriaIndietro()")
        check("«indietro» torna alla guida", await pg.is_visible("#pianoDlg"))
        await g("carta"); await pg.wait_for_timeout(300); await pg.mouse.click(150, 420); await pg.wait_for_timeout(500)
        check("tocco sulla carta: tappa aggiunta", await pg.is_visible("#pianoDlg") and await pg.locator("#pianoDlg .gtipi").count() == 3, await testo())
        await pg.click("#pianoDlg [data-g=togli] >> nth=2")
        check("finora la rotta di prima non è cambiata", await pg.evaluate(rotta) == prima)
        # riepilogo
        await g("avanti"); await pg.wait_for_function("!document.querySelector('#pianoDlg [data-g=usa]')?.disabled", timeout=40000); await pg.wait_for_timeout(1200)
        s = await testo(); await foto()
        check("riepilogo: tappe, distanza e avvertenza", "tocchi e riparti" in s and "ci passi sopra" in s and "miglia" in s and "NOTAM" in s, s)
        o = await pg.evaluate("(() => { const s = document.querySelector('[data-gs=quota]'); return { v: s.value, best: [...s.options].find(o => /consigliata/.test(o.text))?.value ?? null, c: document.getElementById('cruise').value }; })()")
        check("quota consigliata già scelta, oppure si dice che nessuna va bene", (o["best"] == o["v"] == o["c"]) if o["best"] else "Nessuna quota va bene" in s, o)
        await pg.select_option("[data-gs=pilota]", "ag"); await pg.wait_for_timeout(1500)
        check("cambia l'apparecchio: conta davvero", await pg.evaluate("document.getElementById('pilot').value") == "ag")
        # la quota mostrata deve essere quella vera: consigliata = scelta = crociera, e se la rotta sale di più lo si dice
        o = await pg.evaluate("(() => { const s = document.querySelector('[data-gs=quota]'); return { v: s.value, best: [...s.options].find(o => /consigliata/.test(o.text))?.value ?? null, c: document.getElementById('cruise').value, cima: Math.max(...window.__airplanning.state.analysis.samples.map(x => x.alt)) }; })()")
        check("con PPL la quota consigliata esiste ed è applicata", o["best"] and o["best"] == o["v"] == o["c"], o)
        check("la rotta non sale oltre la quota mostrata senza dirlo", o["cima"] <= int(o["c"]) + 50 or "salirai fino a" in await testo(), o)
        await pg.select_option("[data-gs=quota]", index=0); await pg.wait_for_timeout(1500)
        o = await pg.evaluate("({ c: Number(document.getElementById('cruise').value), cima: Math.max(...window.__airplanning.state.analysis.samples.map(x => x.alt)) })")
        check("scelta una quota troppo bassa: dice fin dove si salirà davvero", o["cima"] > o["c"] + 50 and "salirai fino a" in await testo(), o)
        await pg.screenshot(path=str(FOTO / "guida-bassa.png")) if FOTO else None
        await pg.screenshot(path=str(FOTO / "guida-ppl.png")) if FOTO else None
        # chiusa dal riepilogo senza confermare
        await g("chiudi"); await pg.wait_for_timeout(1500)
        check("chiusa senza confermare: rotta, quota e apparecchio di prima", await pg.evaluate(rotta) == prima and await pg.evaluate(quota) == q0 and await pg.evaluate("document.getElementById('pilot').value") == "basico",
              [await pg.evaluate(rotta), await pg.evaluate(quota), q0])
        if not await pg.is_visible("#pianoApri"): await pg.click("#openLeft")
        await pg.click("#pianoApri"); await pg.wait_for_timeout(300)
        # app chiusa al riepilogo: la rotta di prova non deve prendere il posto di quella vera
        await pg.wait_for_timeout(1500)
        r = await pg.evaluate("JSON.parse(localStorage.getItem('airplanning.sessione')).route.map(p => p.name)")
        check("app chiusa al riepilogo: in memoria resta la rotta vera", r == [x[0] for x in prima], r)
        await pg.wait_for_function("!document.querySelector('#pianoDlg [data-g=usa]')?.disabled", timeout=40000); await pg.wait_for_timeout(800)
        await g("usa"); await pg.wait_for_timeout(1200)
        r = await pg.evaluate(rotta)
        check("confermata: partenza, sorvolo, tocca e riparti, arrivo", len(r) == 4 and [x[1:3] for x in r] == [[False, None], [False, None], [True, 0], [False, None]] and r[0][0] == r[3][0], r)
        await foto()
        await pg.click("#mapUndo"); await pg.wait_for_timeout(500)
        check("un solo «Annulla» torna alla rotta di prima", await pg.evaluate(rotta) == prima, await pg.evaluate(rotta))
        # dopo la conferma si ricomincia da zero; con la simulazione accesa non si apre
        if not await pg.is_visible("#pianoApri"): await pg.click("#openLeft")
        await pg.click("#pianoApri")
        check("la volta dopo si parte puliti", await pg.inner_text("#pianoPasso") == "Passo 1 di 4" and await pg.is_visible("#pianoQ"))
        await g("indietro") if await pg.locator("#pianoDlg [data-g=indietro]").count() else await g("chiudi")
        await pg.evaluate(f"{A}.state.fly.active = true"); await pg.click("#pianoApri")
        check("GPS acceso: non si apre e dice perché", not await pg.is_visible("#pianoDlg") and "fermali prima" in await pg.inner_text("#toast"))
        check("nessun errore", not errs, errs)
        await b.close()
    print(f"{ok}/{tot} verifiche superate")
    sys.exit(0 if ok == tot else 1)

asyncio.run(main())
