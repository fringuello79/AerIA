# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Maschera dei centri abitati del pacchetto «Italia centrale» (dalla 0.27.0), per l'avviso di SERA.5005 f)1).

Uso: python3 tools/make_centri.py CARTELLA_DEL_PACCHETTO   (dopo tools/make_region.py, nel workflow «Pacchetto dati»)

Fonte: OpenStreetMap (ODbL), aree con landuse = residential, commercial o retail di almeno 1 ettaro (una casa isolata
non è un centro abitato), più un cerchio attorno al punto di ogni località (place): 1500 m per le città, 700 m per i
paesi, 350 m per i villaggi, 400 m per i quartieri. Il cerchio serve perché nei centri storici l'uso del suolo spesso
non è mappato: il primo tentativo (11/12/2026) ha lasciato scoperto il centro di Roma e il controllo lo ha scartato. Si scaricano a riquadri di 1° × 1° da Overpass e si portano su una griglia di 0,0025°
(circa 280 × 200 m): una cella è «abitata» se un'area la tocca (scelta prudente: il centro risulta un poco più largo).
Esce centri.json (bit compressi) e la voce «centri» in region.json. Prima di scrivere controlla che i centri noti
siano coperti e che le cime e gli altipiani noti non lo siano; se un controllo fallisce non scrive nulla.
OpenStreetMap non è una fonte ufficiale e i confini dei paesi sono approssimati. Firma: fringuello79 di Avezzano.
"""
import base64, datetime, gzip, json, math, pathlib, sys, time

import numpy as np
import requests
from rasterio import features as rfeat
from rasterio.transform import from_origin
from shapely.geometry import Polygon, LineString, Point
from shapely import affinity
from shapely.ops import polygonize, unary_union

LON0, LON1, LAT0, LAT1 = 9.5, 16.0, 40.0, 45.0
STEP = 0.0025
MIN_HA = 1.0
PLACE_M = {"city": 1500, "town": 700, "village": 350, "suburb": 400, "quarter": 400}
UA = {"User-Agent": "AerIA-VFR/0.27 (navigatore VFR, github.com/fringuello79/AerIA)"}
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter"]
# controlli: centri che devono risultare abitati e punti che non devono esserlo (coordinate dei centri storici e di
# cime o altipiani senza case)
MUST = {"Avezzano": (13.4266, 42.0306), "Celano": (13.5464, 42.0849), "L'Aquila": (13.3995, 42.3498), "Roma": (12.4964, 41.9028),
        "Pescara": (14.2139, 42.4618), "Sulmona": (13.9262, 42.0480), "Rieti": (12.8622, 42.4045), "Perugia": (12.3888, 43.1122)}
MUST_NOT = {"Corno Grande": (13.5660, 42.4690), "Monte Velino": (13.3819, 42.1472), "Monte Sirente": (13.6103, 42.1456),
            "Piana di Campo Imperatore": (13.6300, 42.4300)}


def overpass(q):
    last = None
    for url in OVERPASS:
        for k in range(3):
            try:
                r = requests.post(url, data={"data": q}, headers=UA, timeout=900)
                if r.status_code == 200:
                    return r.json()["elements"]
                last = f"{url}: {r.status_code} {r.text[:200]}"
            except requests.RequestException as e:
                last = f"{url}: {e}"
            print("  Overpass, nuovo tentativo:", last, flush=True)
            time.sleep(30 * (k + 1))
    raise RuntimeError(last)


def ha(p):
    """Area approssimata in ettari di un poligono in gradi."""
    return p.area * 111320 * 111320 * math.cos(math.radians(p.centroid.y)) / 1e4


def polys(e):
    if e["type"] == "way":
        g = e.get("geometry", [])
        if len(g) < 4:
            return []
        p = Polygon([(q["lon"], q["lat"]) for q in g])
        return [p if p.is_valid else p.buffer(0)]
    outer = [LineString([(q["lon"], q["lat"]) for q in m["geometry"]]) for m in e.get("members", []) if m.get("role") == "outer" and len(m.get("geometry", [])) > 1]
    return [p if p.is_valid else p.buffer(0) for p in polygonize(unary_union(outer))] if outer else []


def main():
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "pacchetto-centro")
    w, h = round((LON1 - LON0) / STEP), round((LAT1 - LAT0) / STEP)
    grid = np.zeros((h, w), dtype=np.uint8)          # riga 0 = nord (rasterio); si capovolge alla fine
    tr = from_origin(LON0, LAT1, STEP, STEP)
    n_poly = 0
    for lat in range(int(LAT0), int(LAT1)):
        for lon in range(int(math.floor(LON0)), int(math.ceil(LON1))):
            s, wst, n, e = lat, max(lon, LON0), lat + 1, min(lon + 1, LON1)
            if wst >= e:
                continue
            q = (f'[out:json][timeout:600];(way["landuse"~"^(residential|commercial|retail)$"]({s},{wst},{n},{e});'
                 f'relation["landuse"~"^(residential|commercial|retail)$"]["type"="multipolygon"]({s},{wst},{n},{e});'
                 f'node["place"~"^(city|town|village|suburb|quarter)$"]({s},{wst},{n},{e}););out geom;')
            els = overpass(q)
            shapes = [p for el in els if el["type"] != "node" for p in polys(el) if not p.is_empty and ha(p) >= MIN_HA]
            for el in els:
                r = PLACE_M.get(el.get("tags", {}).get("place")) if el["type"] == "node" else None
                if r:
                    # cerchio di r metri: ellisse in gradi (un grado di longitudine è più corto)
                    c = Point(el["lon"], el["lat"]).buffer(r / 111200, 32)
                    shapes.append(affinity.scale(c, xfact=1 / math.cos(math.radians(el["lat"])), yfact=1))
            n_poly += len(shapes)
            if shapes:
                grid |= rfeat.rasterize(((p, 1) for p in shapes), out_shape=(h, w), transform=tr, all_touched=True, dtype=np.uint8)
            print(f"  riquadro {lat}N {lon}E: {len(els)} elementi, {len(shapes)} aree (da almeno {MIN_HA:g} ha, più i cerchi delle località)", flush=True)
    grid = grid[::-1]                                  # riga 0 = sud, come in centri.js
    at = lambda lon, lat: bool(grid[int((lat - LAT0) / STEP), int((lon - LON0) / STEP)])
    near = lambda lon, lat, r=1: bool(grid[max(0, int((lat - LAT0) / STEP) - r):int((lat - LAT0) / STEP) + r + 1, max(0, int((lon - LON0) / STEP) - r):int((lon - LON0) / STEP) + r + 1].any())
    share = grid.mean()
    bad = [f"{k} non coperto" for k, (x, y) in MUST.items() if not near(x, y)]
    bad += [f"{k} coperto" for k, (x, y) in MUST_NOT.items() if at(x, y)]
    if not 0.005 <= share <= 0.25:
        bad.append(f"quota di celle abitate fuori misura: {share:.3%}")
    if bad:
        raise SystemExit("maschera dei centri abitati scartata: " + "; ".join(bad))
    bits = np.packbits(grid.reshape(-1).astype(np.uint8))   # il bit più significativo per primo
    created = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    data = {"name": "Centri abitati", "created": created, "source": "OpenStreetMap, landuse residential/commercial/retail ≥ 1 ha e cerchi attorno alle località",
            "lon0": LON0, "lat0": LAT0, "step": STEP, "w": w, "h": h, "encoding": "bits-gzip-base64",
            "data": base64.b64encode(gzip.compress(bits.tobytes(), 9)).decode()}
    (out / "centri.json").write_text(json.dumps(data, separators=(",", ":")))
    reg = json.loads((out / "region.json").read_text())
    reg["centri"] = {"file": "centri.json", "created": created, "cells": int(grid.sum()), "share": round(float(share), 4), "areas": n_poly,
                     "attribution": "Centri abitati: © OpenStreetMap contributors, ODbL"}
    (out / "region.json").write_text(json.dumps(reg, ensure_ascii=False, indent=1))
    print(f"centri abitati: {n_poly} aree, {int(grid.sum())} celle ({share:.2%}), {len(data['data']) / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
