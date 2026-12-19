# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Pacchetto aeronautico con alcune categorie riprese dalla versione precedente (dalla 0.27.0).

Uso: python3 tools/accetta_dati.py CARTELLA_VECCHIA CARTELLA_NUOVA --tieni obstacles[,airspaces,...]
     python3 tools/accetta_dati.py CARTELLA_VECCHIA CARTELLA_NUOVA --non-restringere [--rapporto FILE.md]

Nella CARTELLA_NUOVA le categorie indicate tornano come nella CARTELLA_VECCHIA: «airspaces» (airspaces.json e la sua
voce in pack.json) oppure una delle categorie di features.json (airports, obstacles, reportingPoints, navaids), con
il conteggio e la data di scaricamento di prima in pack.json («downloadedBy»). Serve al workflow «Dati aeronautici»
per proporre gli spazi aerei e i campi anche quando l'export degli ostacoli è troncato. Firma: fringuello79 di Avezzano.
"""
import json
import math
import sys
from pathlib import Path

FEAT = ("airports", "obstacles", "reportingPoints", "navaids")

# ------------------------------------------------------------------ spazi aerei: mai più piccoli senza l'AIP (0.27.2)
# Un aggiornamento della fonte comunitaria può aggiungere o allargare zone da solo; non può toglierne né restringerne
# (confine, tetto più basso, base più alta). In quei casi resta la zona di prima, che è la scelta prudente, e la
# scheda di revisione la elenca da confrontare con l'AIP. Caso vero del 6/12/2026: LI-P28 Fermo, LI-P15 Ravenna e
# LI-P216 San Severo passati dal cerchio di 0,5 NM dell'AIP a un quadrilatero inscritto (0,41 NM).

def _rings(g):
    if g["type"] == "Polygon":
        return [g["coordinates"]]
    if g["type"] == "MultiPolygon":
        return g["coordinates"]
    return []


def _in_ring(x, y, ring):
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _inside(x, y, g):
    return any(_in_ring(x, y, poly[0]) and not any(_in_ring(x, y, h) for h in poly[1:]) for poly in _rings(g))


def lost_fraction(old_g, new_g, n=48):
    """Parte della zona di prima che resta fuori dalla nuova, contata su una griglia di n×n punti (0…1)."""
    pts = [c for poly in _rings(old_g) for c in poly[0]]
    if not pts:
        return 0.0
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    tot = out = 0
    for i in range(n):
        for j in range(n):
            x, y = x0 + (i + .5) * (x1 - x0) / n, y0 + (j + .5) * (y1 - y0) / n
            if _inside(x, y, old_g):
                tot += 1
                out += not _inside(x, y, new_g)
    return out / tot if tot else 0.0


def _ft(l):
    """(piedi, riferimento) con riferimento «GND» oppure «MSL» (FL letti come altitudine: 100 ft per livello)."""
    if not l:
        return None
    v, u, d = l.get("value") or 0, l.get("unit"), l.get("referenceDatum")
    ft = v * 100 if u == 6 else v * 3.28084 if u == 0 else v
    return ft, "GND" if d == 0 and u != 6 else "MSL"


def vertical_shrink(op, np_):
    """Tetto più basso o base più alta, dove il confronto si può fare; con un cambio di riferimento dubbio, sì."""
    why = []
    ou, nu = _ft(op.get("upperLimit")), _ft(np_.get("upperLimit"))
    if ou and nu:
        if ou[1] == nu[1]:
            if nu[0] < ou[0] - 1:
                why.append("tetto più basso")
        elif not (ou[1] == "MSL" and nu[1] == "GND" and nu[0] >= ou[0]):
            why.append("tetto con riferimento diverso")
    ol, nl = _ft(op.get("lowerLimit")), _ft(np_.get("lowerLimit"))
    if ol and nl:
        if ol[1] == nl[1]:
            if nl[0] > ol[0] + 1:
                why.append("base più alta")
        elif not (ol[1] == "GND" and nl[1] == "MSL" and nl[0] <= ol[0]):
            why.append("base con riferimento diverso")
    return why


def non_restringere(old_fc, new_fc, soglia=0.01):
    """Riporta come prima le zone tolte o ristrette nella nuova raccolta; restituisce l'elenco per la scheda."""
    old = {f["properties"].get("_id"): f for f in old_fc["features"]}
    new = {f["properties"].get("_id"): f for f in new_fc["features"]}
    held, out = [], []
    for k, f in new.items():
        o = old.get(k)
        if o is None:
            out.append(f)
            continue
        why = vertical_shrink(o["properties"], f["properties"])
        lost = lost_fraction(o["geometry"], f["geometry"])
        if lost > soglia:
            why.insert(0, f"confine più piccolo (fuori {round(lost * 100)} % della zona di prima)")
            # la nuova forse ha anche limiti più larghi: si tiene la vecchia per intero, e la scheda lo dice
            if any(_ft(f["properties"].get(k)) != _ft(o["properties"].get(k)) for k in ("upperLimit", "lowerLimit")):
                why.append("anche i limiti verticali sono cambiati: tenuti quelli di prima, da confrontare con l'AIP")
        if why:
            held.append((o["properties"].get("name"), "; ".join(why)))
            out.append(o)
        else:
            out.append(f)
    for k, o in old.items():
        if k not in new:
            held.append((o["properties"].get("name"), "tolta dalla fonte"))
            out.append(o)
    new_fc["features"] = out
    return held


def main():
    old, new = Path(sys.argv[1]), Path(sys.argv[2])
    if "--non-restringere" in sys.argv:
        oa, na = json.loads((old / "airspaces.json").read_text()), json.loads((new / "airspaces.json").read_text())
        held = non_restringere(oa, na)
        (new / "airspaces.json").write_text(json.dumps(na, ensure_ascii=False, separators=(",", ":")))
        pn = json.loads((new / "pack.json").read_text())
        pn["airspaces"]["count"] = len(na["features"])
        (new / "pack.json").write_text(json.dumps(pn, ensure_ascii=False, indent=2))
        lines = []
        if held:
            lines = ["## 🛡️ Zone tenute come prima (mai più piccole senza l'AIP)", "",
                     "La fonte le ha tolte o ristrette: restano quelle di prima, la scelta prudente. Se l'AIP in vigore dà",
                     "ragione alla fonte, la correzione si fa a mano.", ""]
            lines += [f"- [ ] {n}: {w}" for n, w in sorted(held, key=lambda h: h[0] or "")] + [""]
        if "--rapporto" in sys.argv:
            Path(sys.argv[sys.argv.index("--rapporto") + 1]).write_text("\n".join(lines))
        print(f"zone tenute come prima: {len(held)}")
        return
    keep = [k for k in (sys.argv[sys.argv.index("--tieni") + 1].split(",") if "--tieni" in sys.argv else []) if k]
    bad = [k for k in keep if k != "airspaces" and k not in FEAT]
    if bad:
        sys.exit(f"categorie sconosciute: {', '.join(bad)}")
    po, pn = json.loads((old / "pack.json").read_text()), json.loads((new / "pack.json").read_text())
    if "airspaces" in keep:
        (new / "airspaces.json").write_text((old / "airspaces.json").read_text())
        pn["airspaces"] = po["airspaces"]
    fk = [k for k in keep if k in FEAT]
    if fk:
        fo, fn = json.loads((old / "features.json").read_text()), json.loads((new / "features.json").read_text())
        fmo, fmn = po.get("features", {}), pn.setdefault("features", {})
        by = fmn.setdefault("downloadedBy", {k: fmn.get("downloaded") for k in FEAT})
        for k in fk:
            fn[k] = fo.get(k, [])
            fmn.setdefault("counts", {})[k] = len(fn[k])
            by[k] = (fmo.get("downloadedBy") or {}).get(k) or fmo.get("downloaded")
        (new / "features.json").write_text(json.dumps(fn, ensure_ascii=False, separators=(",", ":")))
    (new / "pack.json").write_text(json.dumps(pn, ensure_ascii=False, indent=2))
    print(f"tenute come prima: {', '.join(keep) or 'nessuna'}")


if __name__ == "__main__":
    main()
