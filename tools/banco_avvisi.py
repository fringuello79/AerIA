# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Banco di prova degli avvisi in volo (dalla 0.27.0).

Ripassa delle tracce nell'app vera (Chrome headless, Playwright), una posizione al secondo con l'ora del GPS, e misura
ciò che il pilota sente e vede:
- avvisi a voce per ora di volo (il fastidio: sui voli tranquilli devono essere quasi zero);
- per ogni scenario con un pericolo noto, quanti secondi prima arriva il primo avviso (anticipo) e se manca;
- quante volte compare l'avviso grande (rosso).

La «verità» di ogni scenario si calcola qui, senza usare il codice dell'app: punto d'impatto dal terreno del pacchetto
(terrain.json), ingresso negli spazi aerei con la geometria e i limiti di airspaces.json.

Scenari: tracce INVENTATE (rette a velocità costante) sul terreno e sugli spazi aerei veri del pacchetto Marsica.
Tracce vere: file GPX nella cartella indicata con --gpx (per esempio i voli del club); non vanno nel repository
(sono posizioni di persone): tools/banco/ è escluso da git.

Uso: python3 tools/banco_avvisi.py [--gpx CARTELLA] [--json FILE]   (server: cd web-prototype && python3 -m http.server 8765)
Esce con 1 se uno scenario non rispetta i requisiti scritti qui sotto (REQ). Codice di fringuello79 di Avezzano.
"""
import array, asyncio, base64, json, math, sys, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.async_api import async_playwright

A = "window.__airplanning"
URL = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--url=")), "http://localhost:8765/index.html")
ROOT = Path(__file__).resolve().parent.parent
PACK = ROOT / "web-prototype" / "data" / "marsica"
FT = 3.28084
KT = 0.514444

# Requisiti (secondi di anticipo minimo del primo avviso, avvisi a voce per ora sui voli tranquilli). Orizzonti
# dell'app: terreno grave entro 60 s e attenzione entro 120 s (0.22.0); spazi aerei fino a 5 minuti davanti.
# Nel volo tranquillo conta il fastidio: avvisi di terreno e ostacoli (devono essere zero) e avviso grande; gli avvisi
# sugli spazi aerei che la rotta incontra davvero sono giusti e si riportano solo come numero.
REQ = {"terreno_attenzione_s": 60, "terreno_grave_s": 30, "spazio_s": 60, "tranquillo_terreno": 0, "tranquillo_gravi": 0}

# ---------------------------------------------------------------- verità indipendente: terreno e spazi aerei del pacchetto
P = json.loads((PACK / "pack.json").read_text())["terrain"]
TJ = json.loads((PACK / "terrain.json").read_text())
assert TJ["encoding"] == "int16le-base64", TJ["encoding"]
GRID = array.array("h"); GRID.frombytes(base64.b64decode(TJ["data"]))
W, H = P["w"], P["h"]


def terr_ft(lon, lat):
    c = round((lon - P["cx0"]) / P["dx"]); r = round((lat - P["cy0"]) / P["dy"])
    if not (0 <= c < W and 0 <= r < H):
        return float("nan")
    v = GRID[r * W + c]
    return float("nan") if v == P["nodata"] else v * FT


ASP = [f for f in json.loads((PACK / "airspaces.json").read_text())["features"]]


def lim_ft(l, terr):
    v, u, d = l["value"], l["unit"], l["referenceDatum"]
    ft = v * 100 if u == 6 else v * FT if u == 0 else v
    return ft + (terr if d == 0 else 0)


def inside_poly(ring, x, y):
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][:2]; xj, yj = ring[j][:2]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def in_airspace(name, lon, lat, alt):
    f = next(f for f in ASP if f["properties"]["name"] == name)
    p = f["properties"]; t = terr_ft(lon, lat)
    return inside_poly(f["geometry"]["coordinates"][0], lon, lat) and lim_ft(p["lowerLimit"], t) <= alt <= lim_ft(p["upperLimit"], t)


# ---------------------------------------------------------------- tracce
def dest(lon, lat, brg, m):
    R = 6371008.8; d = m / R; b = math.radians(brg); la = math.radians(lat); lo = math.radians(lon)
    la2 = math.asin(math.sin(la) * math.cos(d) + math.cos(la) * math.sin(d) * math.cos(b))
    lo2 = lo + math.atan2(math.sin(b) * math.sin(d) * math.cos(la), math.cos(d) - math.sin(la) * math.sin(la2))
    return math.degrees(lo2), math.degrees(la2)


def _dist(a, b):
    la1, la2 = math.radians(a[1]), math.radians(b[1]); dl = math.radians(b[0] - a[0])
    return 2 * 6371008.8 * math.asin(math.sqrt(math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dl / 2) ** 2))


def bearing(a, b):
    la1, la2 = math.radians(a[1]), math.radians(b[1]); dl = math.radians(b[0] - a[0])
    return (math.degrees(math.atan2(math.sin(dl) * math.cos(la2), math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(dl))) + 360) % 360


def straight(start, end, alt0, alt1=None, kt=95, seconds=None):
    """Retta INVENTATA da start a end a velocità costante, quota da alt0 ad alt1 (ft), una posizione al secondo."""
    brg = bearing(start, end)
    R = 6371008.8
    la1, la2 = math.radians(start[1]), math.radians(end[1]); dl = math.radians(end[0] - start[0])
    dist = 2 * R * math.asin(math.sqrt(math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dl / 2) ** 2))
    n = int(dist / (kt * KT)) if seconds is None else seconds
    alt1 = alt0 if alt1 is None else alt1
    out = []
    for i in range(n + 1):
        lon, lat = dest(start[0], start[1], brg, i * kt * KT)
        out.append({"lon": lon, "lat": lat, "altFt": alt0 + (alt1 - alt0) * i / max(1, n), "gsKt": kt, "trk": brg, "s": i})
    return out


def path(start, hdg0, alt0, steps, kt=95, rate=3.0):
    """Traccia INVENTATA con virate vere (3°/s): steps = [(prua da raggiungere, secondi di volo, quota a fine passo)]."""
    lon, lat, hdg, alt, s = start[0], start[1], hdg0, alt0, 0
    out = [{"lon": lon, "lat": lat, "altFt": alt, "gsKt": kt, "trk": hdg % 360, "s": 0}]
    for target, secs, alt1 in steps:
        a0 = alt
        for i in range(secs):
            d = ((target - hdg + 540) % 360) - 180
            hdg += max(-rate, min(rate, d))
            lon, lat = dest(lon, lat, hdg % 360, kt * KT)
            alt = a0 + (alt1 - a0) * (i + 1) / secs
            s += 1
            out.append({"lon": lon, "lat": lat, "altFt": alt, "gsKt": kt, "trk": hdg % 360, "s": s})
    return out


def gpx_track(path):
    ns = {"g": "http://www.topografix.com/GPX/1/1"}
    pts = ET.parse(path).getroot().findall(".//g:trkpt", ns)
    from datetime import datetime
    raw = []
    for p in pts:
        t = p.find("g:time", ns); e = p.find("g:ele", ns)
        if t is None:
            continue
        raw.append((datetime.fromisoformat(t.text.replace("Z", "+00:00")).timestamp(), float(p.get("lon")), float(p.get("lat")), float(e.text) * FT if e is not None else float("nan")))
    out = []
    for i, (t, lon, lat, alt) in enumerate(raw):
        if i == 0:
            continue
        t0, lo0, la0, _ = raw[i - 1]
        dt = max(1e-3, t - t0)
        d = 2 * 6371008.8 * math.asin(math.sqrt(math.sin(math.radians(lat - la0) / 2) ** 2 + math.cos(math.radians(la0)) * math.cos(math.radians(lat)) * math.sin(math.radians(lon - lo0) / 2) ** 2))
        out.append({"lon": lon, "lat": lat, "altFt": alt, "gsKt": d / dt / KT, "trk": bearing((lo0, la0), (lon, lat)), "s": t - raw[0][0]})
    return out


# ---------------------------------------------------------------- scenari INVENTATI sui dati veri
def scenarios():
    S = []
    # 1. Cresta: in livello a 6500 ft verso il Monte Velino (8077 ft nel pacchetto) da sud-ovest
    tr = straight((13.24, 42.06), (13.383, 42.153), 6500)
    hit = next((p["s"] for p in tr if terr_ft(p["lon"], p["lat"]) >= p["altFt"]), None)
    S.append({"nome": "Cresta del Velino (livello 6500 ft)", "tipo": "terreno", "pilota": "avanzato", "traccia": tr, "evento_s": hit})
    # 2. Salita che non basta: da 5000 ft a 7000 ft verso il Sirente (7680 ft nel pacchetto), oltre la vetta
    tr = straight((13.47, 42.03), (13.640, 42.172), 5000, 7400)
    hit = next((p["s"] for p in tr if terr_ft(p["lon"], p["lat"]) >= p["altFt"]), None)
    S.append({"nome": "Salita insufficiente verso il Sirente", "tipo": "terreno", "pilota": "avanzato", "traccia": tr, "evento_s": hit})
    # 3. ATZ de L'Aquila (GND–5000 ft AMSL) dalla valle dell'Aterno a 4500 ft (rilievo massimo entro 600 m: 3258 ft)
    tr = straight((13.56, 42.29), (13.31, 42.36), 4500)
    hit = next((p["s"] for p in tr if in_airspace("ATZ L'AQUILA LIAP", p["lon"], p["lat"], p["altFt"])), None)
    S.append({"nome": "Ingresso nell'ATZ di L'Aquila (4500 ft)", "tipo": "spazio", "pilota": "ag", "traccia": tr, "evento_s": hit, "spazio": "ATZ L'AQUILA LIAP"})
    # 4. Zona vietata LI-P249 Ortucchio (GND–1500 ft dal suolo) dalla piana del Fucino a 3000 ft (circa 850 ft dal suolo)
    tr = straight((13.47, 41.985), (13.60, 41.98), 3000)
    hit = next((p["s"] for p in tr if in_airspace("LI-P249-ORTUCCHIO", p["lon"], p["lat"], p["altFt"])), None)
    S.append({"nome": "Ingresso nella zona vietata LI-P249 Ortucchio (3000 ft)", "tipo": "spazio", "pilota": "avanzato", "traccia": tr, "evento_s": hit, "spazio": "LI-P249-ORTUCCHIO"})
    # 5. Volo tranquillo: Avezzano → Pescina → Sulmona e ritorno a 7500 ft, virate a 3°/s. Il rilievo più alto entro
    #    2 minuti davanti in tutto il volo è 6152 ft (verificato qui con il terreno del pacchetto): nessun avviso di
    #    terreno è giusto. Si ripassa con i tre anticipi dell'avviso di attenzione (60, 90, 120 s).
    #    (Un primo tentativo a 4000 ft nella piana del Fucino non era «tranquillo»: verso i bordi c'è sempre un
    #    rilievo più alto entro 2 minuti, e gli avvisi erano giusti.)
    pts = [(13.43, 42.03), (13.65, 42.02), (13.93, 42.05), (13.65, 42.02), (13.43, 42.03)]
    steps = [(bearing(pts[i], pts[i + 1]), round(_dist(pts[i], pts[i + 1]) / (95 * KT)), 7500) for i in range(len(pts) - 1)]
    tr = path(pts[0], steps[0][0], 7500, steps)
    for ahead in (120, 90, 60):
        S.append({"nome": f"Volo tranquillo Avezzano–Sulmona e ritorno (7500 ft), anticipo {ahead} s", "tipo": "tranquillo", "pilota": "avanzato", "traccia": tr, "evento_s": None, "anticipo": ahead})
    # 6. Due incontri col terreno nello stesso volo: verso il Velino, virata via a 40 s, poi verso il Sirente.
    #    Il secondo avviso va detto a voce come il primo (difetto trovato con questo banco nella 0.26.0).
    b1 = bearing((13.24, 42.06), (13.383, 42.153))
    tr = path((13.24, 42.06), b1, 6500, [(b1, 250, 6500), (180, 240, 6500), (bearing((13.37, 42.04), (13.610, 42.146)), 500, 6200)])
    hits = [p["s"] for p in tr if terr_ft(p["lon"], p["lat"]) >= p["altFt"]]
    second = next((s for s in hits if s > 300), None)
    tr = [p for p in tr if second is None or p["s"] <= second]
    S.append({"nome": "Due incontri col terreno (Velino, poi Sirente)", "tipo": "due-terreni", "pilota": "avanzato", "traccia": tr, "evento_s": second})
    return S


# ---------------------------------------------------------------- ripasso nell'app
SPY = "window.__voce=[]; if (window.speechSynthesis) window.speechSynthesis.speak = u => window.__voce.push(u.text);"


async def replay(b, sc):
    ctx = await b.new_context(viewport={"width": 1000, "height": 700}, locale="it-IT")
    pg = await ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it"):
        await pg.route(f"**/{host}/**", lambda r: r.abort())
    await pg.add_init_script(SPY)
    await pg.goto(URL)
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length>10", timeout=120000)
    await pg.wait_for_timeout(800)
    await pg.evaluate(f"(() => {{ const s = document.querySelector('#pilot'); s.value = '{sc['pilota']}'; s.dispatchEvent(new Event('change')); }})()")
    await pg.evaluate(f"{A}.setView('fly'); {A}.state.voice = true; {A}.state.alertSet.aheadS = {sc.get('anticipo', 120)}")
    T0 = 1765400000000
    tr = sc["traccia"]
    log = await pg.evaluate("""async ([pts, T0]) => {
      const A = window.__airplanning, out = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        A.fix({ lon: p.lon, lat: p.lat, altFt: p.altFt, gsKt: p.gsKt, trk: p.trk, t: T0 + Math.round(p.s * 1000) });
        if (i === 1) A.state.fly.ph.phase = 'volo';
        const ev = (A.state.fly.events || []).filter(e => !e.acked && e.lvl !== 'info');
        const big = document.querySelector('#alertbig');
        out.push({ s: p.s, crit: ev.filter(e => e.lvl === 'crit').map(e => e.kind + (e.airspace ? ':' + e.airspace.name : '')),
          warn: ev.filter(e => e.lvl === 'warn').map(e => e.kind + (e.airspace ? ':' + e.airspace.name : '')),
          big: big && big.style.display === 'block' && !!big.dataset.key, voce: window.__voce.length,
          voce_nuova: window.__voce.slice(out.length ? out[out.length - 1].voce : 0) });
      }
      return out;
    }""", [tr, T0])
    voce = await pg.evaluate("window.__voce")
    await ctx.close()
    return log, voce, errs


def judge(sc, log, voce):
    hours = max(1e-6, (log[-1]["s"] - log[0]["s"]) / 3600) if log else 1e-6
    r = {"scenario": sc["nome"], "tipo": sc["tipo"], "durata_min": round(hours * 60, 1), "voce": len(voce), "voce_ora": round(len(voce) / hours, 1),
         "avviso_grande": sum(1 for x in log if x["big"]), "prime_voci": voce[:3]}
    ok = True
    if sc["tipo"] == "terreno":
        ev = sc["evento_s"]
        first_w = next((x["s"] for x in log if any(k.startswith(("terrain", "obstacle")) for k in x["warn"] + x["crit"])), None)
        first_c = next((x["s"] for x in log if any(k.startswith(("terrain", "obstacle")) for k in x["crit"])), None)
        r.update({"impatto_s": ev, "anticipo_attenzione_s": None if first_w is None or ev is None else ev - first_w,
                  "anticipo_grave_s": None if first_c is None or ev is None else ev - first_c})
        ok = ev is not None and r["anticipo_attenzione_s"] is not None and r["anticipo_attenzione_s"] >= REQ["terreno_attenzione_s"] \
            and r["anticipo_grave_s"] is not None and r["anticipo_grave_s"] >= REQ["terreno_grave_s"]
    elif sc["tipo"] == "spazio":
        ev = sc["evento_s"]
        first = next((x["s"] for x in log if any(k == f"airspace:{sc['spazio']}" for k in x["warn"] + x["crit"])), None)
        r.update({"ingresso_s": ev, "anticipo_s": None if first is None or ev is None else ev - first})
        ok = ev is not None and r["anticipo_s"] is not None and r["anticipo_s"] >= REQ["spazio_s"]
    elif sc["tipo"] == "due-terreni":
        ev = sc["evento_s"]
        # voce di terreno nei 120 s prima del secondo impatto (la prima parte del volo ha già avuto i suoi avvisi)
        spoken = [x for x in log if x["voce_nuova"] and any("terreno" in v.lower() for v in x["voce_nuova"])]
        late = [x["s"] for x in spoken if ev is not None and ev - 120 <= x["s"] <= ev]
        grave = [x["s"] for x in spoken if ev is not None and ev - 120 <= x["s"] <= ev and any("sali subito" in v.lower() for v in x["voce_nuova"])]
        r.update({"impatto_2_s": ev, "voci_terreno_prima_del_2": len(late), "anticipo_voce_2_s": None if not late else ev - late[0],
                  "anticipo_voce_grave_2_s": None if not grave else ev - grave[0]})
        # nel secondo incontro: avviso a voce di attenzione con l'anticipo del primo e avviso grave a voce
        ok = ev is not None and bool(late) and ev - late[0] >= REQ["terreno_attenzione_s"] and bool(grave) and ev - grave[0] >= REQ["terreno_grave_s"]
    elif sc["tipo"] == "tranquillo":
        r["voce_terreno"] = sum(1 for v in voce if "terreno" in v.lower() or "ostacolo" in v.lower())
        ok = r["voce_terreno"] <= REQ["tranquillo_terreno"] and r["avviso_grande"] <= REQ["tranquillo_gravi"]
    r["esito"] = "OK" if ok else "KO" if sc["tipo"] != "vero" else "—"
    return r


async def main():
    S = scenarios()
    if "--gpx" in sys.argv:
        for f in sorted(Path(sys.argv[sys.argv.index("--gpx") + 1]).glob("*.gpx")):
            S.append({"nome": f"Volo vero: {f.name}", "tipo": "vero", "pilota": "avanzato", "traccia": gpx_track(f), "evento_s": None})
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        for sc in S:
            log, voce, errs = await replay(b, sc)
            r = judge(sc, log, voce)
            if errs:
                r["errori"] = errs[:3]; r["esito"] = "KO"
            res.append(r)
            extra = {k: v for k, v in r.items() if k in ("impatto_s", "anticipo_attenzione_s", "anticipo_grave_s", "ingresso_s", "anticipo_s", "impatto_2_s", "voci_terreno_prima_del_2", "anticipo_voce_2_s", "anticipo_voce_grave_2_s", "voce_terreno")}
            print(f"{r['esito']:3} {r['scenario']}: {r['durata_min']} min, voce {r['voce']} ({r['voce_ora']}/h), avviso grande in {r['avviso_grande']} s · {extra} · {r['prime_voci'][:2]}")
        await b.close()
    if "--json" in sys.argv:
        Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(res, ensure_ascii=False, indent=1))
    bad = [r for r in res if r["esito"] == "KO"]
    print(f"\n{len(res) - len(bad)}/{len(res)} scenari nei requisiti")
    sys.exit(1 if bad else 0)


asyncio.run(main())
