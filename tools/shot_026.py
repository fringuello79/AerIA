# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova automatica della 0.26.0 (Chrome headless, Playwright), pacchetto Marsica incluso nell'app:
- volumi 3D degli spazi aerei MISURATI (quelli costruiti, attorno al punto guardato): un raggio verticale su punti
  interni di ogni spazio legge la quota disegnata e
  la confronta con quella del dato (tetti assoluti esatti; tetti AGL entro la risoluzione del rilievo; nessun tetto
  disegnato dove lo spazio continua sopra la quota «Spazi fino a»);
- tetto AGL leggibile (Monte Velino: cielo più pieno, maglia di linee, etichetta in cima); bordo del pacchetto (Le Marane);
- aree protette con il tetto MSL in parte sotto il terreno lette AGL (Bosco Faito); tocco in 2D su uno spazio aperto in alto;
- voce dei NOTAM senza codice; icone della barra di volo; memoria del dispositivo piena; bollettino troppo grande.
Serve il server locale: cd web-prototype && python3 -m http.server 8765
"""
import asyncio, datetime, statistics as st, sys, tempfile
from pathlib import Path
from playwright.async_api import async_playwright
A = "window.__airplanning"
URL = "http://localhost:8765/index.html"
HERE = Path(__file__).parent
PIB = HERE.parent / "tests" / "fixtures" / "pib-prova-INVENTATO.txt"
TMP = Path(tempfile.mkdtemp(prefix="aeria026-"))
TODAY = datetime.date.today()
PIB_TXT = TMP / "pib-prova-INVENTATO.txt"
PIB_TXT.write_text(PIB.read_text().replace("261204", TODAY.strftime("%y%m%d")))
ok = []
def check(name, cond, info=""):
    ok.append(bool(cond)); print(("OK  " if cond else "KO  ") + name + (f"  [{info}]" if info != "" else ""))

# punti interni di ogni spazio in vista: terreno del modello, quota disegnata più alta e più bassa, attese dal dato
MEAS = r"""
(n) => {
  const A = window.__airplanning, S = A.state, FT = 3.28084;
  const inR = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const lim = (l, t) => l.value >= 99999 ? 99999 : (l.unit === 'M' ? l.value * FT : l.unit === 'FL' ? l.value * 100 : l.value) + (l.ref === 'GND' ? t : 0);
  const names = new Set((A.builtNames || A.visibleNames)()), out = [];   // solo i volumi costruiti (attorno al punto guardato)
  for (const a of S.airspaces) { if (!names.has(a.name)) continue;
    const agl = a.upper.ref === 'GND' && a.upper.value > 0 && a.upper.value < 99999, floating = !(a.lower.ref === 'GND' && a.lower.value === 0), rows = [];
    for (const ring of a.clipped) { let lo0 = 1e9, lo1 = -1e9, la0 = 1e9, la1 = -1e9; for (const p of ring) { lo0 = Math.min(lo0, p[0]); lo1 = Math.max(lo1, p[0]); la0 = Math.min(la0, p[1]); la1 = Math.max(la1, p[1]); }
      for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) { const lon = lo0 + (lo1 - lo0) * (i + 0.37) / n, lat = la0 + (la1 - la0) * (j + 0.41) / n; if (!inR(ring, lon, lat)) continue;
        const t = A.elevM(lon, lat) * FT, R = A.airTopFtAt(lon, lat), h = R.hits.filter(x => x.a === a.name).map(x => x.ft), open = R.open.includes(a.name);
        rows.push({ open, top: open || !h.length ? null : Math.max(...h) - lim(a.upper, t), bot: floating && h.length ? Math.min(...h) - Math.max(lim(a.lower, t), t) : null, none: !open && !h.length }); } }
    out.push({ name: a.name, agl, fl: a.upper.unit === 'FL', unl: lim(a.upper, 0) >= 60000, real: lim(a.upper, 0), rows });
  }
  return { ceil: A.airCeil(), out };
}
"""
INSIDE = r"""
(name) => { const A = window.__airplanning, a = A.state.airspaces.find(x => x.name === name), ring = a.clipped[0];
  const inR = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const p = ring[i], q = ring[j]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
  let lo0 = 1e9, lo1 = -1e9, la0 = 1e9, la1 = -1e9; for (const p of ring) { lo0 = Math.min(lo0, p[0]); lo1 = Math.max(lo1, p[0]); la0 = Math.min(la0, p[1]); la1 = Math.max(la1, p[1]); }
  for (let k = 0; k < 400; k++) { const lon = lo0 + (lo1 - lo0) * (0.5 + 0.31 * Math.sin(k * 1.7)), lat = la0 + (la1 - la0) * (0.5 + 0.31 * Math.cos(k * 2.3)); if (inR(ring, lon, lat)) return [lon, lat]; }
  return null; }
"""

async def boot(b, init=None):
    ctx = await b.new_context(viewport={"width": 1334, "height": 800}, locale="it-IT")
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    if init: await pg.add_init_script(init)
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000); await pg.wait_for_timeout(1200)
    return ctx, pg, errs

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        ctx, pg, errs = await boot(b)
        await pg.evaluate(f"{A}.setDim('3d')"); await pg.wait_for_timeout(3000)

        # ------------------------------------------------ 1. misura di tutti i volumi (quota «Spazi fino a»: crociera + 2500)
        r = await pg.evaluate(MEAS, 10)
        sp = r["out"]; check("spazi in vista misurati", len(sp) >= 60, len(sp))
        flat = [x for x in sp if not x["agl"]]
        opened = [x for x in flat if x["real"] > r["ceil"]]
        closed = [x for x in flat if x["real"] <= r["ceil"]]
        worst = max((abs(q["top"]) for x in closed for q in x["rows"] if q["top"] is not None), default=None)
        check("tetti in quota assoluta: disegnati alla quota del dato (scarto massimo ≤ 5 ft)", worst is not None and worst <= 5, f"{len(closed)} spazi, scarto massimo {worst} ft")
        check("spazi che continuano sopra la quota disegnata: nessun tetto disegnato, in nessun punto", len(opened) >= 6 and all(q["open"] and q["top"] is None for x in opened for q in x["rows"]), [x["name"] for x in opened])
        check("nessun punto interno senza superficie (tetto o apertura dichiarata)", not any(q["none"] for x in sp for q in x["rows"]))
        bots = [abs(q["bot"]) for x in sp for q in x["rows"] if q["bot"] is not None]
        check("fondi degli spazi sospesi alla quota del dato (≤ 20 ft, AGL compresi nella mediana)", bots and st.median(bots) <= 20, f"{len(bots)} punti, mediana {st.median(bots) if bots else None}")
        d = sorted(q["top"] for x in sp if x["agl"] for q in x["rows"] if q["top"] is not None)
        q = lambda pc: d[min(len(d) - 1, int(pc * len(d)))]
        check("tetti AGL: mediana entro 20 ft, 90 % dei punti entro ±200 ft, nessuno oltre −650 ft", abs(q(.5)) <= 20 and q(.05) >= -200 and q(.95) <= 200 and d[0] >= -650,
              f"{len(d)} punti: min {d[0]:.0f}, 5° {q(.05):.0f}, mediana {q(.5):.0f}, 95° {q(.95):.0f}, max {d[-1]:.0f} ft")
        mar = [q["top"] for x in sp if x["name"].startswith("LE MARANE") for q in x["rows"] if q["top"] is not None]
        check("bordo del pacchetto (Le Marane): il tetto non crolla più (era fino a −2.765 ft)", mar and min(mar) > -400, f"min {min(mar):.0f} ft" if mar else "assente")

        # ------------------------------------------------ 2. tetto AGL leggibile: Monte Velino
        s = await pg.evaluate(f"{A}.airStyle('MONTE VELINO(PARK)')")
        check("Velino: cielo drappeggiato visibile (trasparenza ≥ 0,2; era 0,09)", s["roofCap"] and min(s["roofCap"]) >= 0.2, s["roofCap"])
        check("Velino: maglia di linee sul tetto, visibile in 3D", s["roofLines"] >= 20 and s["roofVisible"] and s["roofLineAlpha"] >= 0.5, [s["roofLines"], s["roofLineAlpha"]])
        t = await pg.evaluate(f"{A}.airTopFtAt(13.3811, 42.1478)")
        vel = max(h["ft"] for h in t["hits"] if h["a"] == "MONTE VELINO(PARK)")
        check("Velino: tetto sulla vetta a terreno + 3300 ft (±400)", abs(vel - t["terrFt"] - 3300) <= 400, f"tetto {vel}, terreno {t['terrFt']}")
        check("Velino: etichetta sopra il punto più alto del tetto, non all'altezza del bordo", s["labelFt"] >= t["terrFt"] + 2500 and "3300 ft AGL" in s["label"], [s["labelFt"], s["label"]])
        pz = await pg.evaluate(f"{A}.airStyle('PESCARA CTR Z2')")
        check("spazio aperto in alto (Pescara CTR Z2, 4500 ft–FL 135): pareti a zero in cima, piene in basso, niente cielo né bordo superiore",
              pz["cut"] and pz["wallTop"] == [0] and min(pz["wallBot"]) >= 0.3 and pz["cutCap"] == [0] and pz["topLine"] == [0] and "FL 135" in pz["label"], pz)
        await pg.evaluate(f"{A}.camView(13.385, 42.155, 26, 0, 14)"); await pg.wait_for_timeout(3000)
        await pg.screenshot(path=str(HERE / "v026-velino.png"))

        # ------------------------------------------------ 3. aree protette con il tetto MSL in parte sotto il terreno
        bf = await pg.evaluate(f"(() => {{ const a = {A}.state.airspaces.find(x => x.name.startsWith('MONUMENTO NATURALE BOSCO FAITO')); return [a.upper, a.doubt, a.upperSource] }})()")
        check("Bosco Faito («500 ft AMSL», terreno più alto in parte): letto 500 ft AGL e segnalato", bf[0]["ref"] == "GND" and bf[0]["value"] == 500 and "% dell'area" in (bf[1] or "") and bf[2]["ref"] == "MSL", bf[:2])
        fr = await pg.evaluate(f"(() => {{ const a = {A}.state.airspaces.find(x => x.name === 'FROSINONE CTR Z2'); return [a.upper, a.doubt] }})()")
        check("Frosinone CTR Z2 (5000 ft AMSL, un monte più alto): resta MSL, nessun dubbio", fr[0]["ref"] == "MSL" and not fr[1], fr)

        # ------------------------------------------------ 4. 2D: tutto come prima, il tocco funziona anche sugli spazi aperti in alto
        pt = await pg.evaluate(INSIDE, "LI-R314-SABINA")
        pk = await pg.evaluate(f"{A}.pickTest({pt[0]}, {pt[1]})")
        check("2D: tocco dentro LI-R314 (GND–FL 70, aperto in alto in 3D) lo seleziona", pk["n"] >= 1 and "LI-R314-SABINA" in (pk["first"], pk["second"]), pk)
        await pg.evaluate(f"{A}.state.selected = null; {A}.state.pickAt = null; {A}.setDim('2d')"); await pg.wait_for_timeout(600)
        s2, p2 = await pg.evaluate(f"[{A}.airStyle('MONTE VELINO(PARK)'), {A}.airStyle('PESCARA CTR Z2')]")
        check("2D: niente maglia, cieli e bordi come prima", not s2["roofVisible"] and s2["roofCap"] == p2["cutCap"] == p2["flatCap"] and p2["topLine"] == [1] and max(p2["wallTop"]) > 0.3, [s2["roofCap"], p2["cutCap"], p2["topLine"]])
        await pg.evaluate(f"{A}.setDim('3d')"); await pg.wait_for_timeout(600)
        check("tornando in 3D lo spazio è di nuovo aperto in alto", (await pg.evaluate(f"{A}.airStyle('PESCARA CTR Z2')"))["cutCap"] == [0])
        # «Spazi fino a: tutti»: i tetti veri sono tutti in vista, tranne quelli «senza limite» (aperti in alto a 20.000 ft)
        await pg.evaluate("(() => { const s = document.querySelector('#ceiling'); s.value = 'all'; s.dispatchEvent(new Event('change')); })()"); await pg.wait_for_timeout(2500)
        r = await pg.evaluate(MEAS, 8)
        flat = [x for x in r["out"] if not x["agl"]]
        op = [x["name"] for x in flat if any(q["open"] for q in x["rows"])]
        dev = lambda fl: max((abs(q["top"]) for x in flat if x["fl"] == fl for q in x["rows"] if q["top"] is not None), default=None)
        # i livelli di volo si convertono in quota con il QNH impostato (1013 hPa di partenza: 7 ft sotto FL × 100)
        check("«tutti»: ogni tetto in quota assoluta è alla quota del dato (ft: ≤ 5 ft; FL al QNH 1013: ≤ 10 ft); aperto in alto solo lo spazio senza limite",
              dev(False) is not None and dev(False) <= 5 and dev(True) is not None and dev(True) <= 10 and "L'AQUILA - COPPITO(LASERBEAM)" in op and sorted(op) == sorted(x["name"] for x in flat if x["unl"] and x["rows"]), [len(flat), dev(False), dev(True), op])
        cp = await pg.evaluate(f"{A}.airStyle(\"L'AQUILA - COPPITO(LASERBEAM)\")")
        check("«tutti»: lo spazio senza limite (GND–FL 999) si ferma a 20.000 ft, non a 99.900", cp["cut"] and 19000 <= cp["labelFt"] <= 21000, [cp["labelFt"], cp["label"]])
        check("nessun errore JavaScript (volumi)", not errs, errs[:2])
        await ctx.close()

        # ------------------------------------------------ 5. voce dei NOTAM, icone, memoria piena, bollettino enorme
        spy = "window.__voce=[]; if (window.speechSynthesis) window.speechSynthesis.speak = u => window.__voce.push(u.text);"
        ctx, pg, errs = await boot(b, spy)
        await pg.set_input_files("#pibFile", str(PIB_TXT)); await pg.wait_for_function(f"{A}.pib()")
        await pg.evaluate(f"{A}.setRoute([[13.20, 42.05], [13.62, 42.05]])"); await pg.evaluate(f"{A}.setView('fly')"); await pg.wait_for_timeout(500)
        ic = await pg.evaluate("[...document.querySelectorAll('.flybar > .btn, #flyMore > button.btn')].map(b => [b.id, !!b.querySelector('svg.ic'), b.textContent.trim()])")
        check("barra di volo e menu «Altro»: ogni pulsante ha la sua icona", len(ic) == 13 and all(x[1] or x[0] == "radioBtn" for x in ic), [x[0] for x in ic if not x[1]])   # la radio mostra la frequenza (0.30.0)
        await pg.evaluate(f"{A}.state.voice = true")
        T0 = 1764835200000
        for k in range(8):
            await pg.evaluate(f"{A}.fix({{ lon: 13.27, lat: 42.05, altFt: 5000, gsKt: 95, trk: 90, t: {T0 + k * 1000} }})")
            if k == 1: await pg.evaluate(f"{A}.state.fly.ph.phase = 'volo'")
        await pg.wait_for_timeout(400)
        voce = await pg.evaluate("window.__voce")
        said = [v for v in voce if "NOTAM" in v]
        check("voce: «NOTAM, zona temporanea, tra …» senza il codice", said and said[0].startswith("NOTAM, zona temporanea, tra ") and not any("X99" in v or "/26" in v for v in voce), voce[:3])
        check("sullo schermo il codice resta", "NOTAM X9901/26 zona temporanea" in await pg.inner_text("#warnings"))
        # memoria piena: la traccia non si salva → un solo avviso
        await pg.evaluate("(() => { const o = Storage.prototype.setItem; window.__tent = 0; Storage.prototype.setItem = function (k, v) { if (k.startsWith('airplanning.traccia')) { window.__tent++; throw new DOMException('pieno', 'QuotaExceededError'); } return o.call(this, k, v); }; })()")
        await pg.evaluate("window.__toasts = []; new MutationObserver(() => { const t = document.querySelector('#toast').textContent; if (t && window.__toasts.at(-1) !== t) window.__toasts.push(t); }).observe(document.querySelector('#toast'), { childList: true, characterData: true, subtree: true })")
        for k in range(8, 40):
            await pg.evaluate(f"{A}.fix({{ lon: {13.27 + (k - 7) * 0.004}, lat: 42.05, altFt: 5000, gsKt: 95, trk: 90, t: {T0 + k * 6000} }})")
        await pg.wait_for_timeout(300)
        tent, toasts = await pg.evaluate("[window.__tent, window.__toasts]")
        full = [x for x in toasts if "memoria piena" in x]
        check("memoria del dispositivo piena: la traccia lo dice, una volta sola", tent >= 2 and len(full) == 1 and "GPX" in full[0], [tent, len(full)])
        check("la traccia resta nell'app anche se non si salva", await pg.evaluate(f"{A}.state.track.length") >= 20)
        await pg.evaluate(f"{A}.stopFly && {A}.stopFly()")
        big = TMP / "pib-enorme.txt"; big.write_text(PIB_TXT.read_text() + "\n" + ("RIGA DI RIEMPIMENTO INVENTATA\n" * 40000))
        await pg.evaluate(f"{A}.setView('plan')"); await pg.click("#pibClear"); await pg.evaluate("localStorage.removeItem('airplanning.pib'); window.__toasts.length = 0")
        await pg.set_input_files("#pibFile", str(big)); await pg.wait_for_function(f"{A}.pib()"); await pg.wait_for_timeout(300)
        saved, toasts = await pg.evaluate("[localStorage.getItem('airplanning.pib'), window.__toasts]")
        check("bollettino oltre 1 milione di caratteri: letto ma non salvato, e lo dice", saved is None and (await pg.evaluate(f"{A}.pib()"))["n"] == 6 and any("non resta salvato" in x for x in toasts), toasts[:2])
        check("nessun errore JavaScript (voce, memoria)", not errs, errs[:2])
        await ctx.close(); await b.close()
    print(f"\n{sum(ok)}/{len(ok)} verifiche superate")
    sys.exit(0 if all(ok) else 1)

asyncio.run(main())
