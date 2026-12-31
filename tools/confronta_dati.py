# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Confronta due versioni del pacchetto aeronautico (airspaces.json, features.json) e scrive l'elenco delle
differenze in Markdown, da leggere prima di accettare un aggiornamento.

Uso: python3 tools/confronta_dati.py CARTELLA_VECCHIA CARTELLA_NUOVA [--esito FILE] [--esito-json FILE] [--automatica FILE]
Con --automatica scrive «si» se la proposta aggiunge o alza soltanto ostacoli (si può accettare da sola), altrimenti «no».
Con --esito scrive «cambiati», «uguali» oppure «anomalo» nel file indicato (per il workflow).
Con --esito-json scrive lo stesso giudizio per ogni categoria (dalla 0.27.0): {"airspaces": "cambiati", "obstacles":
"anomalo", ...}. Il workflow propone le categorie cambiate e tiene le vecchie dove il calo è anomalo, così un export
troncato degli ostacoli non blocca più gli spazi aerei (dal 13/11 al 10/12/2026 è rimasto tutto fermo per questo).

L'elenco è una scheda di revisione (0.27.0): ogni modifica ha la sua casella da spuntare e, per gli spazi aerei, la
sezione dell'AIP dove controllarla (struttura ICAO dell'AIP: ENR 2.1 FIR/TMA/CTA, AD 2.17 spazi degli aeroporti,
ENR 5.1 zone P/R/D, ENR 5.6 aree di protezione della fauna).

«Anomalo» (dalla 0.26.0): una categoria perde più del 10 % degli elementi (e almeno 5). Un calo così non è un
aggiornamento ma, di solito, un'esportazione incompleta della fonte: il 4/12/2026 gli ostacoli sono passati da 3.885 a
800, tutti già presenti prima e nessuno nuovo, comprese torri e pale oltre i 100 m. Accettarlo avrebbe tolto gli avvisi
su 3.085 ostacoli. In questo caso l'elenco si apre con l'ordine di NON accettare e il workflow non propone i dati.
Firma: fringuello79 di Avezzano.
"""
import hashlib
import json
from collections import Counter
import sys
from pathlib import Path

UNIT = {0: "m", 1: "ft", 6: "FL"}
DATUM = {0: "GND", 1: "MSL", 2: "STD"}
TYPE = {0: "altro", 1: "R", 2: "Q", 3: "P", 4: "CTR", 7: "TMA", 10: "FIR", 13: "ATZ", 14: "MATZ", 26: "CTA", 28: "attività", 29: "parco", 36: "CTR mil."}
CLS = {0: "A", 1: "B", 2: "C", 3: "D", 4: "E", 5: "F", 6: "G", 8: "-"}


def lim(l):
    if not l:
        return "?"
    u = UNIT.get(l.get("unit"), "?")
    v = l.get("value")
    if u == "FL":
        return f"FL{v}"
    return f"{v} {u} {DATUM.get(l.get('referenceDatum'), '?')}"


def geo_hash(g):
    # coordinate arrotondate a 1e-5° (circa 1 m): differenze più piccole non contano
    def r(x):
        return [r(y) for y in x] if isinstance(x, list) else round(x, 5)
    return hashlib.sha1(json.dumps(r(g["coordinates"])).encode()).hexdigest()[:12]


def desc(p):
    return f"{p.get('name')} ({TYPE.get(p.get('type'), p.get('type'))}, classe {CLS.get(p.get('icaoClass'), p.get('icaoClass'))}, {lim(p.get('lowerLimit'))} – {lim(p.get('upperLimit'))})"


# Dove controllare nell'AIP, per tipo di spazio (sezioni della struttura ICAO dell'AIP; il numero esatto della
# pagina va cercato nell'indice dell'AIP in vigore)
AIP_SEC = {1: "ENR 5.1", 2: "ENR 5.1", 3: "ENR 5.1", 4: "AD 2.17", 7: "ENR 2.1", 10: "ENR 2.1", 13: "AD 2.17",
           14: "ENR 2.2 / AD 2.17", 26: "ENR 2.1", 28: "ENR 5.2–5.5", 29: "ENR 5.6", 36: "AD 2.17"}


def aip(p):
    return AIP_SEC.get(p.get("type"), "ENR 2–5")


def freqs(p):
    return sorted(f"{f.get('value')} {f.get('name', '')}".strip() for f in p.get("frequencies") or [])


def _m(a, b):
    """Distanza in metri tra due punti {lat, lon} (abbastanza precisa per segnalare uno spostamento)."""
    import math
    if not all(isinstance(x.get(k), (int, float)) for x in (a, b) for k in ("lat", "lon")):
        return None
    dy = (b["lat"] - a["lat"]) * 111320
    dx = (b["lon"] - a["lon"]) * 111320 * math.cos(math.radians(a["lat"]))
    return math.hypot(dx, dy)


def _short(v):
    t = json.dumps(v, ensure_ascii=False, sort_keys=True)
    return t if len(t) <= 80 else t[:77] + "…"


def feature_diff(a, b):
    """Che cosa è cambiato in un campo, punto o radioassistenza, con i valori: prima → dopo."""
    out = []
    if (a.get("lat"), a.get("lon")) != (b.get("lat"), b.get("lon")):
        d = _m(a, b)
        out.append(f"spostato di {round(d)} m" if d is not None else "posizione")
    for f in sorted((set(a) | set(b)) - {"lat", "lon"}):
        if a.get(f) != b.get(f):
            out.append(f"{f} {_short(a.get(f))} → {_short(b.get(f))}")
    return "; ".join(out)


DROP_SHARE, DROP_MIN = 0.10, 5
NAMES = {"airspaces": "spazi aerei", "airports": "campi", "navaids": "radioassistenze", "reportingPoints": "punti di riporto", "obstacles": "ostacoli"}


def anomalous(before, after, removed):
    """Calo anomalo: persi più del 10 % degli elementi di prima, e almeno 5."""
    return before > 0 and removed >= DROP_MIN and (before - after) / before > DROP_SHARE


def _kinds(items):
    c = Counter(x.get("kind") or "?" for x in items)
    return ", ".join(f"{n} {k}" for k, n in c.most_common())


def composition(k, removed, kept):
    """Di che cosa è fatto un calo anomalo (0.27.2): serve a capire se è un export troncato (tolti a caso, di ogni tipo)
    o una scelta della fonte (tolta una famiglia intera, per esempio le pale eoliche senza altezza importate in blocco)."""
    if not removed:
        return []
    out = [f"### Composizione del calo ({NAMES.get(k, k)})", ""]
    if k == "obstacles":
        h = lambda x: x.get("heightM") or 0
        out += [f"- tolti {len(removed)}: {_kinds(removed)}",
                f"- tolti senza altezza: {sum(1 for x in removed if not h(x))}; con altezza: {sum(1 for x in removed if h(x))}"
                + (f" (la più alta {max(h(x) for x in removed)} m)" if any(h(x) for x in removed) else ""),
                f"- rimasti {len(kept)}: {_kinds(kept)}",
                f"- rimasti senza altezza: {sum(1 for x in kept if not h(x))}; con altezza: {sum(1 for x in kept if h(x))}"]
        tall = sorted((x for x in removed if h(x) >= 60), key=h, reverse=True)[:15]
        if tall:
            out += ["- tolti alti almeno 60 m (da controllare uno per uno):"]
            out += [f"  - {x.get('kind')} {x.get('name') or ''} {h(x)} m, {x['lat']:.4f} N {x['lon']:.4f} E".replace("  ", " ") for x in tall]
    else:
        out += [f"- tolti {len(removed)}, tra cui: " + ", ".join(sorted(str(x.get('name') or x.get('ident') or '?') for x in removed)[:20])]
    return out + [""]


ALTEZZA_IGNOTA_M = 200   # come nel programma: ostacolo senza altezza considerato alto 200 m


def cima(o):
    h = o.get("heightM")
    return (o.get("elevM") or 0) + (h if isinstance(h, (int, float)) else ALTEZZA_IGNOTA_M)


def solo_aggiunte(spazi, cat):
    """Accettazione automatica (0.31.0): la proposta aggiunge o alza soltanto ostacoli. Spazi aerei, campi, punti di
    riporto e radioassistenze devono essere identici; nessun ostacolo tolto o spostato, nessuno che diventa più basso.
    spazi = (nuovi, tolti, modificati); cat = {categoria: (nuovi, tolti, modificati, abbassati)}"""
    if any(spazi):
        return False
    for k, (nuovi, tolti, mod, abbassati) in cat.items():
        if k != "obstacles" and (nuovi or tolti or mod):
            return False
    nuovi, tolti, mod, abbassati = cat.get("obstacles", (0, 0, 0, 0))
    return tolti == 0 and abbassati == 0 and (nuovi + mod) > 0


def airspaces(path):
    out = {}
    for f in json.loads((path / "airspaces.json").read_text())["features"]:
        p = f["properties"]
        out[p.get("_id") or p.get("name")] = (p, geo_hash(f["geometry"]))
    return out


def main():
    old, new = Path(sys.argv[1]), Path(sys.argv[2])
    esito = sys.argv[sys.argv.index("--esito") + 1] if "--esito" in sys.argv else None
    A, B = airspaces(old), airspaces(new)
    lines = ["## Spazi aerei", ""]
    added = [B[k][0] for k in B.keys() - A.keys()]
    removed = [A[k][0] for k in A.keys() - B.keys()]
    changed = []
    for k in A.keys() & B.keys():
        (pa, ga), (pb, gb) = A[k], B[k]
        what = []
        if pa.get("name") != pb.get("name"):
            what.append(f"nome «{pa.get('name')}» → «{pb.get('name')}»")
        if pa.get("type") != pb.get("type") or pa.get("icaoClass") != pb.get("icaoClass"):
            what.append(f"tipo/classe {TYPE.get(pa.get('type'))}/{CLS.get(pa.get('icaoClass'))} → {TYPE.get(pb.get('type'))}/{CLS.get(pb.get('icaoClass'))}")
        if lim(pa.get("lowerLimit")) != lim(pb.get("lowerLimit")) or lim(pa.get("upperLimit")) != lim(pb.get("upperLimit")):
            what.append(f"limiti {lim(pa.get('lowerLimit'))} – {lim(pa.get('upperLimit'))} → {lim(pb.get('lowerLimit'))} – {lim(pb.get('upperLimit'))}")
        if ga != gb:
            what.append("confine modificato")
        if freqs(pa) != freqs(pb):
            what.append(f"frequenze {', '.join(freqs(pa)) or 'nessuna'} → {', '.join(freqs(pb)) or 'nessuna'}")
        if what:
            changed.append((pb, what))
    counts = {"airspaces": (len(A), len(B), len(removed))}
    lines.append(f"Prima {len(A)}, dopo {len(B)}: {len(added)} nuovi, {len(removed)} tolti, {len(changed)} modificati.")
    lines.append("")
    for t, items in (("Nuovi", added), ("Tolti", removed)):
        if items:
            lines += [f"### {t}", ""] + [f"- [ ] {desc(p)} — AIP {aip(p)}" for p in sorted(items, key=lambda p: p.get("name") or "")] + [""]
    if changed:
        lines += ["### Modificati", ""] + [f"- [ ] {desc(p)}: {'; '.join(w)} — AIP {aip(p)}" for p, w in sorted(changed, key=lambda c: c[0].get("name") or "")] + [""]

    fa, fb = json.loads((old / "features.json").read_text()), json.loads((new / "features.json").read_text())
    lines += ["## Campi, ostacoli, punti di riporto, radioassistenze", ""]
    feat_changed = set()
    cat = {}
    removed_items, kept_items = {}, {}
    key = {"airports": lambda a: a.get("id") or a.get("icao") or a.get("name"),
           "navaids": lambda n: f"{n.get('ident')} {n.get('type')}",
           "reportingPoints": lambda r: f"{r.get('airport')} {r.get('name')}",
           "obstacles": lambda o: f"{round(o['lon'], 5)} {round(o['lat'], 5)}"}
    for k, kf in key.items():
        da = {kf(x): x for x in fa.get(k, [])}
        db = {kf(x): x for x in fb.get(k, [])}
        add, rem = db.keys() - da.keys(), da.keys() - db.keys()
        mod = [x for x in da.keys() & db.keys() if json.dumps(da[x], sort_keys=True) != json.dumps(db[x], sort_keys=True)]
        if add or rem or mod:
            feat_changed.add(k)
        counts[k] = (len(da), len(db), len(rem))
        cat[k] = (len(add), len(rem), len(mod), sum(1 for x in mod if cima(db[x]) < cima(da[x]) - 0.5) if k == "obstacles" else 0)
        removed_items[k] = [da[x] for x in rem]
        kept_items[k] = [db[x] for x in db.keys() & da.keys()]
        lines.append(f"- **{k}**: prima {len(da)}, dopo {len(db)} · {len(add)} nuovi, {len(rem)} tolti, {len(mod)} modificati")
        if k != "obstacles":
            name = (lambda x: f"{x.get('icao') or ''} {x.get('name')}".strip()) if k == "airports" else (lambda x: f"{x.get('ident') or x.get('name')}")
            for x in sorted(add)[:30]:
                lines.append(f"  - [ ] nuovo: {name(db[x])}")
            for x in sorted(rem)[:30]:
                lines.append(f"  - [ ] tolto: {name(da[x])}")
            for x in sorted(mod)[:40]:
                lines.append(f"  - [ ] modificato: {name(db[x])} ({feature_diff(da[x], db[x])})")
    lines += ["", "Ogni modifica va confrontata con l'AIP in vigore prima di accettarla: openAIP è una fonte comunitaria."]
    bad = [(k, b, a) for k, (b, a, r) in counts.items() if anomalous(b, a, r)]
    if bad:
        head = ["## ⛔ Scartati: calo anomalo dei dati", ""]
        head += [f"- **{NAMES[k]}**: da {b} a {a} (−{round((b - a) / b * 100)} %)" for k, b, a in bad]
        head += ["", "Una categoria ha perso più del 10 % degli elementi: di solito è un'esportazione incompleta della fonte, non un",
                 "aggiornamento vero. Questi dati **non vanno uniti**: toglierebbero avvisi che oggi ci sono. Il workflow tiene",
                 "quelli di prima per queste categorie e propone solo le altre (0.27.0). Se il calo resta per settimane, va",
                 "capito alla fonte (openAIP).", ""]
        for k, _, _ in bad:
            head += composition(k, removed_items.get(k, []), kept_items.get(k, []))
        lines = head + lines
    print("\n".join(lines))
    per = {"airspaces": "cambiati" if (added or removed or changed) else "uguali"}
    for k in key:
        per[k] = "cambiati" if k in feat_changed else "uguali"
    for k, _, _ in bad:
        per[k] = "anomalo"
    if esito:
        Path(esito).write_text("anomalo" if bad else "cambiati" if (added or removed or changed or feat_changed) else "uguali")
    if "--automatica" in sys.argv:
        ok = not bad and solo_aggiunte((len(added), len(removed), len(changed)), cat)
        Path(sys.argv[sys.argv.index("--automatica") + 1]).write_text("si" if ok else "no")
    if "--esito-json" in sys.argv:
        Path(sys.argv[sys.argv.index("--esito-json") + 1]).write_text(json.dumps(per))


if __name__ == "__main__":
    main()
