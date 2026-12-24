# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova automatica della 0.27.0 (Chrome headless, Playwright), pacchetto Marsica incluso nell'app:
- GPS: con un modulo nativo di prova (al posto di quello Android) le posizioni arrivate mentre l'app era in secondo
  piano si recuperano nella traccia al ritorno; il rapporto di diagnosi spiega le interruzioni;
- centri abitati (maschera INVENTATA attorno ad Avezzano): avviso in pianificazione e in volo, VDS «aggiralo»;
- volo calmo: al massimo 15 disegni al secondo, subito di nuovo pieni dopo un tocco;
- comandi della carta in volo da 52 px sul tablet, 44 px sul telefono in orizzontale;
- Content-Security-Policy presente e nessuna violazione; prova d'iniezione nei nomi (spazi aerei, punti);
- voce: avviso grave con parole proprie.
Serve il server locale: cd web-prototype && python3 -m http.server 8765
"""
import asyncio, base64, sys, tempfile
from pathlib import Path
from playwright.async_api import async_playwright
A = "window.__airplanning"
URL = "http://localhost:8765/index.html"
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "KO  ") + name + (f"  [{info}]" if info != "" else ""))

# modulo nativo della posizione INVENTATO: stessa interfaccia di PosizionePlugin.java
FAKE = r"""
(() => {
  const L = {}, buf = [], st = { gpsPresente: true, gpsAcceso: true, reteAccesa: false, precisa: true, approssimativa: true, attivo: false,
    visti: 12, usati: 9, forti: 9, effemeridi: 12, cn0max: 38, fixGps: 0, fixRete: 0, etaGpsS: -1, attesaS: 0, primoFixS: -1, errore: '',
    android: 33, modello: 'Prova INVENTATA', servizio: false, erroreServizio: '', notifiche: true, primoPiano: true, secondoPianoS: 0,
    termico: 0, termicoMax: 0, memoria: 0, nInterruzioni: 0, interruzioneMaxS: 0, interruzioni: [] };
  const P = {
    addListener(n, cb) { (L[n] = L[n] || []).push(cb); return Promise.resolve({ remove() { L[n] = (L[n] || []).filter(x => x !== cb); } }); },
    avvia() { st.attivo = true; st.servizio = true; return Promise.resolve({ ...st }); },
    ferma() { st.attivo = false; st.servizio = false; return Promise.resolve({ ...st }); },
    stato() { return Promise.resolve({ ...st, memoria: buf.length }); },
    arretrati({ dopo }) { return Promise.resolve({ fix: buf.filter(r => r[0] > dopo) }); },
    impostazioni() { return Promise.resolve(); },
  };
  window.__fake = {
    st,
    // una posizione del GPS: in memoria sempre; inviata alla pagina solo se l'app è «in primo piano»
    fix(o, send = true) {
      buf.push([o.tempo, o.lat, o.lon, o.alt, 5, o.vel, o.rotta]); st.fixGps++;
      if (send) for (const cb of L.fix || []) cb({ ...o, fonte: 'gps', prec: 5, visti: 12, usati: 9, inviato: Date.now() });
    },
  };
  window.Capacitor = { isNativePlatform: () => true, Plugins: { Posizione: P } };
})();
"""
# maschera INVENTATA: celle di 0,0025° attorno ad Avezzano (13,415–13,445 E, 42,020–42,040 N)
def mask():
    w, h = 80, 80
    bits = bytearray((w * h + 7) // 8)
    for j in range(8, 16):
        for i in range(6, 18):
            k = j * w + i; bits[k >> 3] |= 0x80 >> (k & 7)
    return {"lon0": 13.40, "lat0": 42.00, "step": 0.0025, "w": w, "h": h, "encoding": "bits-base64", "data": base64.b64encode(bytes(bits)).decode()}

async def boot(b, vp=(1334, 800), init=None):
    ctx = await b.new_context(viewport={"width": vp[0], "height": vp[1]}, locale="it-IT")
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it"):
        await pg.route(f"**/{host}/**", lambda r: r.abort())
    await pg.add_init_script("window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));")
    if init: await pg.add_init_script(init)
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1000)
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])

        # ------------------------------------------------ 1. GPS: recupero delle posizioni e diagnosi delle interruzioni
        ctx, pg, errs = await boot(b, init=FAKE)
        await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(400)
        await pg.click("#gpsBtn"); await pg.wait_for_timeout(500)
        check("GPS avviato con il modulo nativo (servizio «GPS attivo»)", await pg.evaluate(f"{A}.state.fly.active && !!{A}.state.fly.native"))
        T0 = 1765400000000
        for k in range(20):
            await pg.evaluate(f"window.__fake.fix({{ tempo: {T0 + k * 1000}, lat: 42.05, lon: {13.30 + k * 0.0006}, alt: 1500, vel: 50, rotta: 90 }})")
        await pg.wait_for_timeout(300)
        n0 = await pg.evaluate(f"{A}.state.track.length")
        # «schermo spento» per 2 minuti: le posizioni restano nel modulo nativo e non arrivano alla pagina
        for k in range(20, 140):
            await pg.evaluate(f"window.__fake.fix({{ tempo: {T0 + k * 1000}, lat: 42.05, lon: {13.30 + k * 0.0006}, alt: 1500, vel: 50, rotta: 90 }}, false)")
        await pg.evaluate("window.__fake.st.nInterruzioni = 3; window.__fake.st.interruzioneMaxS = 14.2; window.__fake.st.interruzioni = [{ durataS: 14.2, usatiPrima: 8, usatiMin: 1, secondoPiano: false, termico: 0 }, { durataS: 4.1, usatiPrima: 7, usatiMin: 3, secondoPiano: false, termico: 0 }, { durataS: 120, usatiPrima: 9, usatiMin: 9, secondoPiano: true, termico: 0 }]")
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(800)
        tr = await pg.evaluate(f"{A}.state.track")
        rec = [x for x in tr if x.get("rec")]
        gaps = [(b2["t"] - a2["t"]) / 1000 for a2, b2 in zip(tr, tr[1:])]
        check("al ritorno la traccia si completa con le posizioni del modulo nativo (nessun buco oltre 10 s)", len(rec) >= 15 and max(gaps) <= 10, [n0, len(rec), max(gaps)])
        check("punti recuperati in ordine di tempo, con la quota", all(a2["t"] < b2["t"] for a2, b2 in zip(tr, tr[1:])) and all(x["altFt"] for x in rec), rec[0] if rec else None)
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(400)
        check("un secondo ritorno non duplica i punti", await pg.evaluate(f"{A}.state.track.length") == len(tr))
        await pg.evaluate(f"{A}.setView('plan')"); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#diagBtn').click()"); await pg.wait_for_function("document.querySelector('#diagOut').value.includes('Interruzioni')", timeout=10000)
        rep = await pg.evaluate("document.querySelector('#diagOut').value")
        check("diagnosi: servizio «GPS attivo», interruzioni con le cause, punti recuperati", "attivo (notifica «GPS attivo»)" in rep and "3 interruzioni del GPS oltre 3 s (la più lunga 14,2 s): 2 satelliti persi" in rep and f"posizioni recuperate nella traccia: {len(rec)}" in rep,
              [l for l in rep.split("\n") if "GPS" in l or "Interruzioni" in l][:4])
        check("diagnosi: tempo di consegna delle posizioni misurato", "Consegna delle posizioni al programma: 20 misure" in rep)
        check("nessun errore JavaScript (GPS)", not errs, errs[:2])
        await ctx.close()

        # ------------------------------------------------ 2. centri abitati (maschera INVENTATA)
        ctx, pg, errs = await boot(b)
        spoken = "(() => { window.__voce = []; if (window.speechSynthesis) window.speechSynthesis.speak = u => window.__voce.push(u.text); })()"
        await pg.evaluate(spoken)
        await pg.evaluate(f"{A}.setRoute([[13.30, 42.03], [13.55, 42.03]])"); await pg.wait_for_timeout(600)
        w0 = await pg.evaluate(f"{A}.state.analysis.warnings.map(w => w.title)")
        check("pacchetto senza confini dei centri: avviso informativo, nessun controllo inventato", "Centri abitati non controllati" in w0, w0[:3])
        await pg.evaluate(f"{A}.setCentri({mask()!r})"); await pg.wait_for_timeout(300)
        for cr in (3000, 6000):
            await pg.evaluate(f"(() => {{ const c = document.querySelector('#cruise'); c.value = {cr}; c.dispatchEvent(new Event('change')); }})()"); await pg.wait_for_timeout(2000)
            ws = await pg.evaluate(f"{A}.state.analysis.warnings.filter(w => w.kind === 'congested').map(w => w.title + ' | ' + w.text)")
            if cr == 3000:
                check("pianificazione a 3000 ft sopra Avezzano: avviso con la quota minima (SERA.5005 f)1))", len(ws) == 1 and "sopra un centro abitato" in ws[0] and "SERA.5005 f)1)" in ws[0], ws[:1])
            else:
                check("pianificazione a 6000 ft: nessun avviso", ws == [], ws)
        req = await pg.evaluate(f"{A}.congestedReqAt(13.43, 42.03)")
        check("quota minima sopra Avezzano plausibile (rilievo entro 600 m + 1100 ft)", req is not None and 3200 <= req <= 4200, req)
        check("lontano dalla maschera nessuna quota minima", await pg.evaluate(f"{A}.congestedReqAt(13.30, 42.10)") is None)
        # in volo verso Avezzano a 3250 ft: oltre 1000 ft sul campo di Avezzano (fuori dalla zona di decollo e
        # atterraggio, dove la norma non chiede i 1000 ft) ma sotto la quota minima sopra il paese (circa 3390 ft)
        await pg.evaluate("(() => { const s = document.querySelector('#pilot'); s.value = 'avanzato'; s.dispatchEvent(new Event('change')); })()")
        await pg.evaluate(f"{A}.setView('fly'); {A}.state.voice = true")
        T0 = 1765400000000
        for k in range(40):
            await pg.evaluate(f"{A}.fix({{ lon: {13.37 + k * 0.0006}, lat: 42.03, altFt: 3250, gsKt: 95, trk: 90, t: {T0 + k * 1000} }})")
            if k == 1: await pg.evaluate(f"{A}.state.fly.ph.phase = 'volo'")
        ev = await pg.evaluate(f"{A}.state.fly.events.filter(e => e.kind === 'congested').map(e => [e.lvl, e.t, e.reqFt])")
        voce = await pg.evaluate("window.__voce")
        check("in volo: avviso «centro abitato» con la quota da prendere, detto a voce", ev and ev[0][0] == "warn" and any(v.startswith("Centro abitato") and "Sali a" in v for v in voce), [ev, [v for v in voce if "Centro" in v]])
        html = await pg.inner_text("#warnings")
        check("nell'elenco degli avvisi il titolo e la norma", "Centro abitato" in html and "SERA.5005 f)1)" in html)
        await pg.evaluate("(() => { const s = document.querySelector('#pilot'); s.value = 'basico'; s.dispatchEvent(new Event('change')); })()")
        await pg.evaluate("window.__voce.length = 0"); await pg.evaluate(f"{A}.state.fly.voiceMem = new Map()")
        await pg.evaluate(f"{A}.fix({{ lon: {13.37 + 41 * 0.0006}, lat: 42.03, altFt: 3250, gsKt: 95, trk: 90, t: {T0 + 41000} }})")
        voce = await pg.evaluate("window.__voce")
        check("VDS non avanzato: «aggiralo», non «sali»", any(v.startswith("Centro abitato") and "Aggiralo" in v for v in voce), voce)
        check("nessuna violazione della Content-Security-Policy, nessun errore", not await pg.evaluate("window.__csp") and not errs, [await pg.evaluate("window.__csp"), errs[:2]])
        await ctx.close()

        # ------------------------------------------------ 3. comandi in volo, CSP, iniezione
        ctx, pg, errs = await boot(b)
        await pg.evaluate(f"{A}.setRoute([[13.43, 42.05], [13.20, 42.15]]); {A}.setView('fly')"); await pg.wait_for_timeout(600)
        sz = await pg.evaluate("[...document.querySelectorAll('.mapctl button')].filter(b => b.offsetParent).map(b => [b.offsetWidth, b.offsetHeight])")
        check("tablet in volo: comandi della carta 52 × 52 px", sz and all(w == 52 and h == 52 for w, h in sz), sz[:3])
        await pg.evaluate(f"{A}.setView('plan')"); await pg.wait_for_timeout(300)
        sz = await pg.evaluate("[...document.querySelectorAll('.mapctl button')].filter(b => b.offsetParent).map(b => [b.offsetWidth, b.offsetHeight])")
        check("in pianificazione restano 44 × 42 px", sz and all(w == 44 and h == 42 for w, h in sz), sz[:2])
        csp = await pg.evaluate("document.querySelector('meta[http-equiv=\"Content-Security-Policy\"]')?.content || ''")
        check("Content-Security-Policy: oggetti, riquadri e immagini di altri siti, moduli, base bloccati", all(x in csp for x in ("object-src 'none'", "frame-src 'self'", "form-action 'none'", "base-uri 'none'", "img-src 'self' data: blob:")), csp)
        blocked = await pg.evaluate("new Promise(r => { const i = new Image(); i.onload = () => r(false); i.onerror = () => r(true); i.src = 'https://example.com/x.png?d=' + Date.now(); })")
        check("un'immagine verso un altro sito non parte (via di fuga dei dati chiusa)", blocked and any("img-src" in v for v in await pg.evaluate("window.__csp")))
        bad = '<img src=x onerror="window.__xss=(window.__xss||0)+1">'
        tmp = Path(tempfile.mkdtemp()) / "prova-INVENTATO.openair"
        tmp.write_text(f"* Spazio INVENTATO per la prova di iniezione\nAC R\nAN PROVA{bad}\nAL GND\nAH 3000ft MSL\nDP 42:05:00 N 013:20:00 E\nDP 42:05:00 N 013:30:00 E\nDP 42:00:00 N 013:30:00 E\nDP 42:00:00 N 013:20:00 E\n")
        await pg.set_input_files("#file", str(tmp)); await pg.wait_for_timeout(1500)
        await pg.evaluate(f"{A}.setRoute([[13.22, 42.02], [13.6, 42.1]])"); await pg.wait_for_timeout(500)
        await pg.evaluate(f"(() => {{ const r = {A}.state.route; r[0].name = {bad!r}; r[1].name = {bad!r}; }})()")
        for v in ("plan", "fly", "radio", "plan"):
            await pg.evaluate(f"{A}.setView('{v}')"); await pg.wait_for_timeout(500)
        check("prova d'iniezione: nessun codice eseguito dai nomi di spazi aerei e punti", await pg.evaluate("window.__xss || 0") == 0 and await pg.evaluate("document.querySelectorAll('img[src=\"x\"]').length") == 0)
        check("nessun errore JavaScript (comandi, iniezione)", not errs, errs[:2])
        await ctx.close()
        for vp, name in (((880, 412), "telefono in orizzontale"), ((412, 880), "telefono in verticale")):
            ctx, pg, errs = await boot(b, vp=vp)
            await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(500)
            sz = await pg.evaluate("[...document.querySelectorAll('.mapctl button')].filter(b => b.offsetParent).map(b => [b.offsetWidth, b.offsetHeight])")
            check(f"{name}: comandi da 44 px (più grandi andrebbero sotto il menu «Altro»)", sz and all(w == 44 for w, h in sz), sz[:2])
            await ctx.close()

        # ------------------------------------------------ 4. volo calmo: al massimo 15 disegni al secondo
        ctx, pg, errs = await boot(b, vp=(480, 620))
        await pg.evaluate(f"{A}.setRoute([[13.43, 42.05], [13.20, 42.15]]); {A}.setView('fly'); {A}.setDim('2d')"); await pg.wait_for_timeout(800)
        st = {"lon": 13.43, "lat": 42.05, "k": 0}
        async def fly(sec):
            for _ in range(sec):
                st["lon"] -= 0.0026; st["lat"] += 0.0012; k = st["k"]; st["k"] += 1
                await pg.evaluate(f"{A}.fix({{ lon: {st['lon']}, lat: {st['lat']}, altFt: 4500, gsKt: 95, trk: 300, t: {1765000000000 + k * 1000} }})")
                if k == 2: await pg.evaluate(f"{A}.state.fly.ph.phase = 'volo'")
                await pg.wait_for_timeout(1000)
        await fly(12)
        f0 = await pg.evaluate(f"{A}.frames()"); t0 = await pg.evaluate("performance.now()"); await fly(10); f1 = await pg.evaluate(f"{A}.frames()"); t1 = await pg.evaluate("performance.now()")
        calm = (f1 - f0) / ((t1 - t0) / 1000)
        await pg.mouse.click(240, 300)
        f0 = await pg.evaluate(f"{A}.frames()"); t0 = await pg.evaluate("performance.now()"); await fly(4); f1 = await pg.evaluate(f"{A}.frames()"); t1 = await pg.evaluate("performance.now()")
        busy = (f1 - f0) / ((t1 - t0) / 1000)
        check("volo calmo: al massimo 15 disegni al secondo; dopo un tocco di nuovo pieni", 12 <= calm <= 15.5 and busy > 25, [round(calm, 1), round(busy, 1)])
        await ctx.close(); await b.close()
    print(f"\n{sum(ok)}/{len(ok)} verifiche superate")
    sys.exit(0 if all(ok) else 1)

asyncio.run(main())
