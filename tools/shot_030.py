# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prove della 0.30.0 in Chrome (Playwright): comandi rapidi in volo, automatismi, ripresa dopo una chiusura.
- Emergenza, Campi, Radio e Tempi compaiono con un tocco su ogni misura di schermo e la carta resta visibile;
- il GPS in volo non si spegne con un tocco solo; la simulazione non parte in volo;
- contatore e barra dicono il volo, non il piano; un tocco sugli avvisi non si perde mentre si riscrivono;
- frequenza giusta del campo, QNH in due tocchi, rientro alla partenza;
- rotta, «diretto», ora di decollo e GPS tornano dopo una chiusura; rotte salvate e rotta al contrario.
Meteo e posizioni sono INVENTATI. Server: cd web-prototype && python3 -m http.server 8765. Schermate: tools/v030-*.png
Codice originale di fringuello79 di Avezzano.
"""
import asyncio, json, sys, time
from pathlib import Path
from playwright.async_api import async_playwright

A = "window.__airplanning"
HERE = Path(__file__).parent
ok = tot = 0


def check(name, cond, extra=""):
    global ok, tot
    tot += 1
    ok += bool(cond)
    print(("OK  " if cond else "NO  ") + name, "" if cond else extra)


VIS = """s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null;
  const h = document.elementFromPoint(r.left + Math.min(r.width, 200) / 2, r.top + 20); return !!(h && (h === e || e.contains(h))); }"""
# ricevitore finto dell'app Android: le posizioni si mandano a mano
FINTO = """window.__ev = {}; window.Capacitor = { isNativePlatform: () => true, Plugins: { Posizione: {
  addListener: (n, f) => { (window.__ev[n] ||= []).push(f); return Promise.resolve({ remove() { window.__ev[n] = window.__ev[n].filter(x => x !== f); } }); },
  avvia: () => { window.__avvii = (window.__avvii || 0) + 1; return Promise.resolve({ permesso: true, precisa: true, gpsPresente: true, gpsAttivo: true, attivo: true, servizio: true }); },
  ferma: () => Promise.resolve(), stato: () => Promise.resolve({ permesso: true, precisa: true, gpsPresente: true, gpsAttivo: true, attivo: true, servizio: true }), arretrato: () => Promise.resolve({ punti: [] }) } } };
window.__fix = o => (window.__ev.fix || []).forEach(f => f({ lat: 42.08, lon: 13.50, alt: 2000, prec: 5, precAlt: 8, vel: 48, rotta: 306, fonte: 'gps', tempo: Date.now(), inviato: Date.now(), etaS: 0, ...o }));"""
ROTTA = "[[13.55778, 42.05167], [13.40, 42.15], [13.25, 42.30]]"
NOMI = f"['Partenza prova', 'Mezzo', 'Arrivo prova'].forEach((n, i) => {{ {A}.state.route[i].name = n; }}); {A}.refresh()"


async def carica(pg):
    await pg.goto("http://localhost:8765/index.html")
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10 && {A}.state.feats", timeout=120000)
    await pg.wait_for_timeout(1500)


async def pagina(b, errs, w=1280, h=800, finto=False, ctx=None):
    ctx = ctx or await b.new_context(viewport={"width": w, "height": h}, locale="it-IT", timezone_id="Europe/Rome", has_touch=True)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it", "api.github.com"):
        await pg.route(f"**/{host}/**", lambda r: r.abort())
    if finto:
        await pg.add_init_script(FINTO)
    await carica(pg)
    return ctx, pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        errs = []
        # 1. un tocco, su ogni schermo
        for w, h in ((1280, 800), (800, 1280), (412, 860), (360, 640), (860, 412)):
            ctx, pg = await pagina(b, errs, w, h)
            await pg.evaluate(f"{A}.setRoute({ROTTA}); {NOMI}; {A}.setView('fly'); {A}.state.fly.ph.phase = 'volo'")
            fix = f"{A}.fix({{ lon: 13.50, lat: 42.09, altFt: 6500, gsKt: 95, trk: 315, t: Date.now() }})"
            await pg.evaluate(fix); await pg.wait_for_timeout(500)
            for btn, box in (("#emergBtn", "#emerg"), ("#nearBtn", "#nearest")):
                await pg.tap(btn); await pg.wait_for_timeout(500)
                check(f"{w}×{h}: un tocco su {btn} e {box} si vede", await pg.evaluate(VIS, box))
                if btn == "#emergBtn":
                    await pg.evaluate(fix); await pg.wait_for_timeout(900)
                    q = await pg.evaluate(f"""(() => {{ const P = document.querySelector('.panel.right').getBoundingClientRect(), I = document.querySelector('.instruments').getBoundingClientRect(), M = document.querySelector('.main').getBoundingClientRect(), v = {A}.planeScreen?.();
                      const chiusa = [...document.querySelectorAll('.mapctl button')].filter(b => b.offsetWidth).filter(b => {{ const r = b.getBoundingClientRect(); return r.right > P.left + 1 && r.left < P.right - 1 && r.bottom > P.top + 1 && r.top < P.bottom - 1; }}).length;
                      return {{ libera: innerWidth > innerHeight ? P.left / innerWidth : (P.top - I.bottom) / innerHeight, chiusa, plane: v && {{ x: v.x, y: v.y, dentro: innerWidth > innerHeight ? v.x < P.left : v.y < P.top && v.y > I.bottom }} }}; }})()""")
                    check(f"{w}×{h}: con Emergenza aperta la carta e l'aereo restano in vista, comandi della carta scoperti", q["libera"] > 0.15 and q["chiusa"] == 0 and (q["plane"] is None or q["plane"]["dentro"]), q)
                    await pg.screenshot(path=str(HERE / f"v030-emergenza-{w}.png"))
                await pg.evaluate("s => document.querySelector(s).click()", btn); await pg.wait_for_timeout(200)
            chiuso = await pg.evaluate("document.body.classList.contains('right-closed')")
            check(f"{w}×{h}: richiuso, il pannello torna com'era", chiuso == (w <= 900), chiuso)
            if w <= 900:
                await pg.tap("#openRight"); await pg.wait_for_timeout(300)
                check(f"{w}×{h}: linguetta «Avvisi»", await pg.evaluate(VIS, "#warnings"))
            await ctx.close()

        # 2. volo vero col ricevitore finto
        ctx, pg = await pagina(b, errs, finto=True)
        await pg.evaluate(f"{A}.setRoute({ROTTA}); {NOMI}"); await pg.wait_for_timeout(800)
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(400)
        check("prima volta: il GPS non parte senza che lo chieda il pilota", not await pg.evaluate(f"{A}.state.fly.active"))
        await pg.tap("#gpsBtn"); await pg.wait_for_timeout(300)
        # posizioni ogni 5 s: avanza anche l'ora del dispositivo, altrimenti sarebbero posizioni vecchie
        await pg.evaluate("window.__ora = Date.now")
        for k in range(4):
            await pg.evaluate(f"Date.now = () => __ora() + {(k - 3) * 5000}; __fix({{ lat: 42.0517 + {k} * 0.002, lon: 13.5578 - {k} * 0.0025, alt: 1100 }})"); await pg.wait_for_timeout(250)
        check("decollo riconosciuto, rotta tra le recenti", await pg.evaluate(f"{A}.state.fly.ph.phase === 'volo' && {A}.state.rotte.length === 1"))
        await pg.evaluate("window.__giro = setInterval(() => __fix({}), 1000); __fix({})"); await pg.wait_for_timeout(1300)
        # il ricevitore finto salta di colpo a un altro punto: il controllo lo accetta dopo la conferma (0.30.1)
        await pg.wait_for_function(f"Math.abs({A}.state.fly.pos.lat - 42.08) < 1e-6", timeout=20000)
        v = await pg.evaluate("[...document.querySelectorAll('.flybar .btn')].filter(b => b.offsetWidth).map(b => b.id)")
        check("GPS acceso: al suo posto la radio", v == ["emergBtn", "radioBtn", "nearBtn", "voiceBtn", "moreBtn"], v)
        await pg.tap("#moreBtn"); await pg.tap("#gpsStopBtn"); await pg.wait_for_timeout(200)
        check("in volo un tocco non spegne il GPS", await pg.evaluate(f"{A}.state.fly.active && !document.querySelector('#flyMore').hidden && /ancora/.test(document.querySelector('#gpsStopLbl').textContent)"))
        await pg.tap("#simBtn"); await pg.wait_for_timeout(200)
        check("in volo la simulazione non parte", await pg.evaluate(f"{A}.state.fly.source") == "gps")
        # contatore e barra
        q = await pg.evaluate(f"(() => {{ const f = {A}.state.fly, n = f.events.filter(e => !e.acked && e.lvl !== 'info').length + f.extra.filter(e => e.lvl !== 'info').length; return {{ t: document.querySelector('#bubble').innerText, c: [...document.querySelectorAll('#warnCount .badge.crit, #warnCount .badge.warn')].reduce((s, e) => s + Number(e.textContent), 0), n }}; }})()")
        check("barra: miglia che restano e ora d'arrivo; contatore degli avvisi di volo", "RESTANO" in q["t"] and "ARRIVO" in q["t"] and q["c"] == q["n"], q)
        # tocco lento sugli avvisi: il dito resta giù mentre arriva una posizione
        await pg.evaluate("clearInterval(window.__giro)"); await pg.wait_for_timeout(300)
        await pg.evaluate(f"(() => {{ const f = {A}.state.fly, a = {A}.state.airspaces.find(x => x.type === 'CTR'); f.__a = a.id; const w = document.querySelector('#warnings'); w.insertAdjacentHTML('afterbegin', `<button data-ack=\"${{a.id}}\" id=\"provaAck\" style=\"height:60px;width:200px\">Prova</button>`); }})()")
        r = await pg.evaluate("(() => { const r = document.querySelector('#provaAck').getBoundingClientRect(); return [r.left + 20, r.top + 20]; })()")
        await pg.mouse.move(*r); await pg.mouse.down(); await pg.evaluate("__fix({})"); await pg.wait_for_timeout(1300); await pg.mouse.up(); await pg.wait_for_timeout(200)
        await pg.evaluate("window.__giro = setInterval(() => __fix({}), 1000)")
        check("un tocco lungo sugli avvisi non si perde mentre arrivano posizioni", await pg.evaluate(f"{A}.state.fly.acked.has({A}.state.fly.__a)"))
        await pg.evaluate("__fix({})"); await pg.wait_for_timeout(1000)
        check("tolto il dito, l'elenco si riscrive", not await pg.evaluate("!!document.querySelector('#provaAck')"))
        # radio e QNH
        metar = [{"icaoId": "XXPR", "name": "Prova INVENTATA", "lat": 42.1, "lon": 13.6, "elev": 600, "altim": 1021, "wdir": 300, "wspd": 5, "visib": "6+", "clouds": [], "obsTime": int(time.time()) - 720, "rawOb": "METAR XXPR 000000Z 30005KT 9999 Q1021", "metarType": "METAR"}]
        await pg.evaluate(f"{A}.setWeather({{ metar: {json.dumps(metar)} }}, Date.now())")
        await pg.wait_for_timeout(1200)
        await pg.tap("#radioBtn"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("#freqs")
        check("Radio: chi chiamare, soccorso, QNH dell'aeroporto vicino", "121.5" in t and "Usa 1021" in t and "XXPR" in t, t)
        await pg.screenshot(path=str(HERE / "v030-radio.png"))
        await pg.tap("#freqs [data-fq=usa]"); await pg.wait_for_timeout(300)
        await pg.tap("#freqs [data-fq='1']"); await pg.wait_for_timeout(300)
        check("QNH proposto e corretto coi tasti", await pg.input_value("#qnh") == "1022" and "1022" in await pg.inner_text("#freqs output"))
        # rientro
        await pg.evaluate("__fix({ lat: 42.4, lon: 13.0 }); clearInterval(window.__giro); window.__giro = setInterval(() => __fix({ lat: 42.4, lon: 13.0 }), 1000)"); await pg.wait_for_timeout(1200)
        await pg.tap("#nearBtn"); await pg.wait_for_timeout(500)
        check("Campi: aperto da solo, la Radio si chiude; partenza in cima anche se lontana", "Partenza" in (await pg.inner_text("#nearest .row2")) and not await pg.evaluate("document.querySelector('#freqs').classList.contains('on')"))
        await pg.tap("#nearest .row2 [data-direct]"); await pg.wait_for_timeout(1300)
        dn = await pg.evaluate(f"{A}.state.direct && {A}.state.direct.name")
        check("rientro in due tocchi", bool(dn), dn)
        # chiusura improvvisa
        await pg.evaluate("clearInterval(window.__giro)")
        prima = await pg.evaluate(f"({{ t: {A}.state.fly.ph.takeoffAt, r: {A}.state.route.length }})")
        await pg.close()
        _, pg = await pagina(b, errs, finto=True, ctx=ctx)
        await pg.wait_for_timeout(1500)
        d = await pg.evaluate(f"(() => {{ const s = {A}.state; return {{ v: s.view, g: s.fly.active && s.fly.source, f: s.fly.ph.phase, t: s.fly.ph.takeoffAt, r: s.route.length, d: s.direct && s.direct.name, q: document.querySelector('#qnh').value }}; }})()")
        check("app chiusa in volo e riaperta: rotta, GPS, ora di decollo, «Diretto» e QNH", d == {"v": "fly", "g": "gps", "f": "volo", "t": prima["t"], "r": prima["r"], "d": dn, "q": "1022"}, d)
        # guasto: sessione rovinata
        await pg.close()
        pg = await ctx.new_page(); await pg.add_init_script("localStorage.setItem('airplanning.sessione', '{\"t\":1,\"route\":[{\"lon\":\"x\"}]'); localStorage.setItem('airplanning.rotte', '[1,null,{\"route\":3}]')")
        pg.on("pageerror", lambda e: errs.append(str(e)[:200])); await carica(pg)
        check("dati salvati guasti: l'app parte lo stesso, senza rotta", await pg.evaluate(f"{A}.state.route.length === 0 && {A}.state.rotte.length === 0"))
        await ctx.close()

        # 3. pianificazione: rotte salvate, al contrario, voce ricordata, GPS automatico
        ctx, pg = await pagina(b, errs, finto=True)
        await pg.evaluate(f"{A}.setRoute({ROTTA}); {NOMI}"); await pg.wait_for_timeout(600)
        await pg.click("#rottaSalva"); await pg.fill("#rotteList [data-r=nome]", "Giro <b>prova</b>"); await pg.press("#rotteList [data-r=nome]", "Enter"); await pg.wait_for_timeout(200)
        await pg.click("#rottaInverti"); await pg.wait_for_timeout(600)
        check("rotta al contrario", await pg.evaluate(f"{A}.state.route[0].name") == "Arrivo prova")
        await pg.screenshot(path=str(HERE / "v030-rotte.png"))
        await pg.click("#rotteList [data-r=apri]"); await pg.wait_for_timeout(600)
        check("rotta salvata riaperta con un tocco, nome senza codice", await pg.evaluate(f"{A}.state.route[0].name === 'Partenza prova' && {A}.state.rotte[0].nome === 'Giro <b>prova</b>' && !document.querySelector('#rotteList b')"))
        await pg.evaluate("document.querySelector('#voiceBtn').click(); localStorage.setItem('airplanning.gpsok', '1')")
        await pg.close(); _, pg = await pagina(b, errs, finto=True, ctx=ctx)
        check("riaperta: ultima rotta sulla carta, voce ancora accesa, GPS spento", await pg.evaluate(f"{A}.state.route.length === 3 && {A}.state.voice === true && !{A}.state.fly.active"))
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(400)
        check("entrando in «Volo» il GPS parte da solo", await pg.evaluate(f"{A}.state.fly.active && {A}.state.fly.source === 'gps'"))
        await pg.tap("#moreBtn"); await pg.tap("#gpsStopBtn"); await pg.wait_for_timeout(300)
        await pg.evaluate(f"{A}.setView('plan'); {A}.setView('fly')"); await pg.wait_for_timeout(400)
        check("spento dal pilota a terra (un tocco), non si riaccende da solo", not await pg.evaluate(f"{A}.state.fly.active"))
        await pg.evaluate("document.querySelector('#emergBtn').click()"); await pg.wait_for_timeout(300)
        t = await pg.inner_text("#emerg")
        check("Emergenza senza posizione: 121.5, 7700 e messaggio", all(x in t for x in ("121.5", "7700", "MAYDAY")), t)
        await ctx.close()
        check("nessun errore JavaScript", not errs, errs)
        await b.close()
    print(f"{ok}/{tot} verifiche superate")
    sys.exit(0 if ok == tot else 1)

asyncio.run(main())
