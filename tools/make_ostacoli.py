# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Ostacoli del pacchetto «Italia centrale» presi direttamente da OpenStreetMap (dalla 0.28.0).

Uso: python3 tools/make_ostacoli.py CARTELLA_PACCHETTO --base CARTELLA_DI_PRIMA [--osm FILE.json] [--rapporto FILE.md]

Perché: gli ostacoli di openAIP sono importati da OpenStreetMap, e dall'11/12/2026 l'export openAIP Italia ne ha persi
il 79 % di ogni tipo (anche un ripetitore di 269 m). Qui si va alla fonte con Overpass, una volta alla settimana.

Che cosa entra (scelta dichiarata, vedi docs/fonti-dati.md):
- pale eoliche (power=generator + generator:source=wind) sempre: senza altezza il programma le considera di 200 m;
- tralicci, torri, antenne, ciminiere ed edifici solo con l'altezza scritta in OpenStreetMap e di almeno 30 m (60 m per
  gli edifici): senza altezza diventerebbero di 300 m ciascuno, migliaia di avvisi falsi per antenne di pochi metri.
Altezza: «height»; per le pale il più alto fra «height» e mozzo + metà del diametro del rotore (sotto 30 m: ignota).
Quota del piede: dal terreno del pacchetto (Copernicus GLO-30, massimo del blocco di 3": un po' alta, quindi prudente).

Regole prudenti: nessun ostacolo di prima sparisce (se OpenStreetMap non lo ha più, resta e si conta nel rapporto);
uno uguale (entro 40 m) tiene il dato di prima e prende l'altezza da OpenStreetMap solo se prima mancava o era più
bassa. Se Overpass risponde con meno di MIN_PALE pale eoliche (risposta troncata) non scrive nulla ed esce con errore.
Licenza: ODbL 1.0, «© OpenStreetMap contributors». Firma: fringuello79 di Avezzano.
"""
import base64, datetime, gzip, json, math, re, sys, time
from pathlib import Path

LON0, LON1, LAT0, LAT1 = 9.5, 16.0, 40.0, 45.0
MIN_PALE = 1500          # nel riquadro ce ne sono circa 3700 (6/11/2026): sotto 1500 la risposta è incompleta
MIN_ALTO_M, MIN_EDIFICIO_M, STESSO_M = 30, 60, 40
UA = {"User-Agent": "AerIA-VFR/0.28 (navigatore VFR, github.com/fringuello79/AerIA)"}
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter"]


def metri(v):
    """«123», «123 m», «123,5», «400 ft» → metri; altrimenti None."""
    if v is None:
        return None
    m = re.match(r"^\s*([0-9]+(?:[.,][0-9]+)?)\s*(m|ft|')?\s*$", str(v))
    if not m:
        return None
    x = float(m.group(1).replace(",", "."))
    return round(x * 0.3048 if m.group(2) in ("ft", "'") else x, 1)


def tipo(t):
    if t.get("power") == "generator" and t.get("generator:source") == "wind":
        return "pala eolica"
    mm = t.get("man_made")
    if mm == "chimney":
        return "ciminiera"
    if mm in ("mast", "tower", "communications_tower"):
        return "torre o antenna"
    if "building" in t:
        return "edificio"
    return None


def ostacolo(el):
    t = el.get("tags") or {}
    k = tipo(t)
    if not k:
        return None
    lon, lat = (el["lon"], el["lat"]) if "lon" in el else (el.get("center", {}).get("lon"), el.get("center", {}).get("lat"))
    if lon is None or not (LON0 <= lon < LON1 and LAT0 <= lat < LAT1):
        return None
    h = metri(t.get("height"))
    if k == "pala eolica":
        # punta della pala: il più alto fra «height» e mozzo + metà rotore (c'è chi scrive in «height» la sola torre);
        # mozzo senza rotore non dice la punta, e sotto 30 m il dato è sbagliato: in entrambi i casi altezza ignota,
        # cioè i 200 m prudenti del programma (controllo generale 0.28.0)
        hub, rot = metri(t.get("generator:hub_height") or t.get("hub_height")), metri(t.get("rotor:diameter") or t.get("generator:rotor_diameter"))
        tip = round(hub + rot / 2, 1) if hub is not None and rot is not None else None
        h = max(x for x in (h, tip) if x is not None) if (h is not None or tip is not None) else None
        if h is not None and h < MIN_ALTO_M:
            h = None
    if k != "pala eolica" and (h is None or h < (MIN_EDIFICIO_M if k == "edificio" else MIN_ALTO_M)):
        return None
    return {"lon": round(lon, 6), "lat": round(lat, 6), "heightM": h, "kind": k, "name": (t.get("name") or "")[:60]}


# Altezze credibili (controllo dei dati del 19/12/2026): in OpenStreetMap c'è chi scrive in «height» la quota sul mare
# (un rifugio «alto» 1864 m sui suoi 1866 m di terreno). Nel riquadro il palazzo più alto supera di poco i 150 m e il
# traliccio più alto è di 269 m (Borgo Tossignano). Oltre questi limiti, o con un edificio «alto» quanto la quota del
# suo terreno, il dato è sbagliato: l'edificio o la torre non entrano (senza altezza non entrerebbero comunque) e si
# elencano nella scheda; la pala resta, con l'altezza ignota (200 m prudenti).
MAX_M = {"edificio": 200, "torre o antenna": 320, "ciminiera": 300, "pala eolica": 260}
QUOTA_COME_ALTEZZA_M, QUOTA_TOLLERANZA_M = 150, 60


def credibile(o, quota):
    """(ostacolo da usare o None, motivo dello scarto o None)."""
    h, k = o["heightM"], o["kind"]
    if h is None:
        return o, None
    if k == "edificio" and h > QUOTA_COME_ALTEZZA_M and abs(h - quota(o["lon"], o["lat"])) <= QUOTA_TOLLERANZA_M:
        why = f"{h:g} m: è la quota del terreno, non l'altezza"
    elif h > MAX_M[k]:
        why = f"{h:g} m: oltre {MAX_M[k]} m"
    else:
        return o, None
    return (dict(o, heightM=None), why) if k == "pala eolica" else (None, why)


def overpass_all():
    q = (f'[out:json][timeout:300];('
         f'node["power"="generator"]["generator:source"="wind"]({LAT0},{LON0},{LAT1},{LON1});'
         f'nwr["man_made"~"^(mast|tower|communications_tower|chimney)$"]["height"]({LAT0},{LON0},{LAT1},{LON1});'
         f'nwr["building"]["height"~"^([6-9][0-9]|[1-9][0-9][0-9])"]({LAT0},{LON0},{LAT1},{LON1});'
         f');out center tags;')
    import requests
    last = None
    for url in OVERPASS:
        for k in range(2):
            try:
                r = requests.post(url, data={"data": q}, headers=UA, timeout=330)
                if r.status_code == 200:
                    j = r.json()
                    # Overpass a tempo scaduto risponde 200 con «remark» e dati parziali: non vanno usati
                    if j.get("remark"):
                        raise requests.RequestException(f"risposta parziale: {j['remark'][:200]}")
                    return j["elements"]
                last = f"{url}: {r.status_code} {r.text[:200]}"
            except requests.RequestException as e:
                last = f"{url}: {e}"
            print("  Overpass, nuovo tentativo:", last, flush=True)
            time.sleep(20 * (k + 1))
    raise RuntimeError(last)


class Terreno:
    """Quota del terreno dalle tessere del pacchetto (int16, differenze per riga, gzip, base64)."""
    def __init__(self, cartella):
        self.c = Path(cartella)
        reg = json.loads((self.c / "region.json").read_text())
        self.idx, self.cache = reg["terrain"]["tiles"], {}

    def quota(self, lon, lat):
        import numpy as np
        rec = next((r for r in self.idx if r["bounds"]["lonMin"] <= lon < r["bounds"]["lonMax"] and r["bounds"]["latMin"] <= lat < r["bounds"]["latMax"]), None)
        if rec is None:
            return 0
        g = self.cache.get(rec["file"])
        if g is None:
            f = json.loads((self.c / rec["file"]).read_text())
            g = self.cache[rec["file"]] = np.cumsum(np.frombuffer(gzip.decompress(base64.b64decode(f["data"])), dtype="<i2").reshape(rec["h"], rec["w"]).astype(np.int64), axis=1)
        x = min(rec["w"] - 1, max(0, round((lon - rec["cx0"]) / rec["dx"])))
        y = min(rec["h"] - 1, max(0, round((lat - rec["cy0"]) / rec["dy"])))
        return int(g[y, x])


def dist_m(a, b):
    k = math.cos(math.radians((a["lat"] + b["lat"]) / 2))
    return math.hypot((a["lon"] - b["lon"]) * 111320 * k, (a["lat"] - b["lat"]) * 111320)


def unisci(prima, nuovi, quota):
    """Unione prudente. Restituisce (ostacoli, conteggi)."""
    cella = lambda o: (int(o["lon"] * 1000), int(o["lat"] * 1000))   # celle di ~0,001° (~80 × 110 m)
    griglia = {}
    out = [dict(o) for o in prima]
    for i, o in enumerate(out):
        griglia.setdefault(cella(o), []).append(i)
    n = {"prima": len(prima), "nuovi": 0, "altezza": 0, "visti": 0}
    trovati = set()
    for o in nuovi:
        cx, cy = cella(o)
        vicino = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for i in griglia.get((cx + dx, cy + dy), []):
                    if dist_m(out[i], o) <= STESSO_M:
                        vicino = i
        if vicino is not None:
            trovati.add(vicino)
            v = out[vicino]
            if o["heightM"] is not None and (v.get("heightM") is None or o["heightM"] > v["heightM"]):
                v["heightM"] = o["heightM"]; n["altezza"] += 1
            if not v.get("name") and o["name"]:
                v["name"] = o["name"]
            continue
        o = dict(o, elevM=o["elevM"] if o.get("elevM") is not None else quota(o["lon"], o["lat"]))
        griglia.setdefault(cella(o), []).append(len(out)); out.append(o); n["nuovi"] += 1
    n["visti"] = len(trovati)
    n["non_in_osm"] = len(prima) - len(trovati)
    n["dopo"] = len(out)
    return out, n


def main():
    cart = Path(sys.argv[1])
    base = Path(sys.argv[sys.argv.index("--base") + 1]) if "--base" in sys.argv else cart
    els = json.loads(Path(sys.argv[sys.argv.index("--osm") + 1]).read_text())["elements"] if "--osm" in sys.argv else overpass_all()
    nuovi = [o for o in (ostacolo(e) for e in els) if o]
    pale = sum(1 for o in nuovi if o["kind"] == "pala eolica")
    minimo = int(sys.argv[sys.argv.index("--min-pale") + 1]) if "--min-pale" in sys.argv else MIN_PALE
    if pale < minimo:
        sys.exit(f"OpenStreetMap: solo {pale} pale eoliche (attese almeno {minimo}): risposta incompleta, ostacoli non aggiornati")
    prima = json.loads((base / "features.json").read_text())["obstacles"]
    t = Terreno(cart)
    scarti = []
    buoni = []
    for o in nuovi:
        c, why = credibile(o, t.quota)
        if why:
            scarti.append((o, why))
        if c:
            buoni.append(c)
    nuovi = buoni
    feats = json.loads((cart / "features.json").read_text())
    # prima si uniscono gli ostacoli appena rigenerati da openAIP (make_centro.py), così quelli nuovi di quella fonte
    # non si perdono; poi quelli di OpenStreetMap. Il conteggio del rapporto resta riferito al pacchetto di prima.
    if base.resolve() != cart.resolve():
        prima, _ = unisci(prima, feats.get("obstacles") or [], t.quota)
    n0 = len(json.loads((base / "features.json").read_text())["obstacles"])
    ost, n = unisci(prima, nuovi, t.quota)
    n["prima"], n["openaip_nuovi"] = n0, len(prima) - n0
    feats["obstacles"] = ost
    (cart / "features.json").write_text(json.dumps(feats, ensure_ascii=False, separators=(",", ":")))
    pack = json.loads((cart / "pack.json").read_text())
    fm = pack.setdefault("features", {})
    fm.setdefault("counts", {})["obstacles"] = len(ost)
    oggi = datetime.date.today().isoformat()
    # date per categoria come in accetta_dati.py: le altre restano quella del pacchetto
    fm.setdefault("downloadedBy", {k: fm.get("downloaded") for k in ("airports", "obstacles", "reportingPoints", "navaids")})["obstacles"] = oggi
    fm["obstaclesSource"] = {"source": "OpenStreetMap (Overpass API)", "downloaded": oggi, "license": "ODbL 1.0",
                             "attribution": "Ostacoli: © OpenStreetMap contributors (ODbL)", "tool": "tools/make_ostacoli.py"}
    if fm.get("attribution"):
        fm["attribution"] = fm["attribution"].replace("Ostacoli: openAIP, dati © OpenStreetMap contributors (ODbL)", "Ostacoli: © OpenStreetMap contributors (ODbL)")
    (cart / "pack.json").write_text(json.dumps(pack, ensure_ascii=False, indent=2))
    tipi = {}
    for o in nuovi:
        tipi[o["kind"]] = tipi.get(o["kind"], 0) + 1
    righe = ["## Ostacoli da OpenStreetMap", "",
             f"- in OpenStreetMap nel riquadro: {len(nuovi)} ({', '.join(f'{v} {k}' for k, v in sorted(tipi.items(), key=lambda x: -x[1]))})",
             f"- prima {n['prima']}, dopo {n['dopo']}: {n['openaip_nuovi']} nuovi da openAIP, {n['nuovi']} nuovi da OpenStreetMap, {n['altezza']} con l'altezza presa da OpenStreetMap",
             f"- di prima non più in OpenStreetMap: {n['non_in_osm']} (tenuti: un ostacolo non si toglie senza verifica)"]
    if scarti:
        righe += [f"- altezza non credibile in OpenStreetMap: {len(scarti)} (edifici e torri non entrano, le pale restano con l'altezza ignota):"]
        righe += [f"  - {o['kind']} {o['name'] or 'senza nome'} ({o['lat']:.4f} N, {o['lon']:.4f} E): {why}" for o, why in scarti[:25]]
        if len(scarti) > 25:
            righe.append(f"  - … e altri {len(scarti) - 25}")
    righe.append("")
    if "--rapporto" in sys.argv:
        Path(sys.argv[sys.argv.index("--rapporto") + 1]).write_text("\n".join(righe))
    print("\n".join(righe))


if __name__ == "__main__":
    main()
