# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Pacchetto aeronautico con alcune categorie riprese dalla versione precedente (dalla 0.27.0).

Uso: python3 tools/accetta_dati.py CARTELLA_VECCHIA CARTELLA_NUOVA --tieni obstacles[,airspaces,...]

Nella CARTELLA_NUOVA le categorie indicate tornano come nella CARTELLA_VECCHIA: «airspaces» (airspaces.json e la sua
voce in pack.json) oppure una delle categorie di features.json (airports, obstacles, reportingPoints, navaids), con
il conteggio e la data di scaricamento di prima in pack.json («downloadedBy»). Serve al workflow «Dati aeronautici»
per proporre gli spazi aerei e i campi anche quando l'export degli ostacoli è troncato. Firma: fringuello79 di Avezzano.
"""
import json
import sys
from pathlib import Path

FEAT = ("airports", "obstacles", "reportingPoints", "navaids")


def main():
    old, new = Path(sys.argv[1]), Path(sys.argv[2])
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
