# AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
"""Prova in Chrome del tema «Vintage», dei passaggi, delle scadenze e dei tablet senza GPS (0.29.0).

1. Server locale:      cd web-prototype && python3 -m http.server 8765
2. Prova:              python3 tools/shot_vintage.py

Il modulo della posizione e quello del GPS via Wi-Fi sono finti: posizioni e orari INVENTATI. Esce con codice 1 se una
verifica non passa. Codice originale di fringuello79 di Avezzano.
"""
import asyncio, sys
from playwright.async_api import async_playwright

A = "window.__airplanning"
ok = []
FINTO = '''(() => { const L = {}; const lis = n => async (k, f) => { (L[n + k] ??= []).push(f); return { remove: async () => { L[n + k] = L[n + k].filter(x => x !== f); } }; };
  window.__finto = { manda: (n, k, o) => (L[n + k] || []).forEach(f => f(o)), fermato: 0 };
  const st = () => ({ gpsPresente: false, gpsAcceso: false, reteAccesa: true, precisa: true, approssimativa: true, attivo: true, visti: 0, usati: 0, fixGps: 0, fixRete: 3, etaGpsS: -1, attesaS: 5, errore: '', servizio: true });
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
    Posizione: { addListener: lis('p'), avvia: async () => st(), stato: async () => st(), ferma: async () => { window.__finto.fermato++; } },
    ReteGps: { addListener: lis('r'), avvia: async o => ({ porte: o.porte, indirizzi: ['192.168.43.57'] }), ferma: async () => {} } } }; })()'''
CONTRASTO = '''() => { const lum = c => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const s = getComputedStyle(document.body), g = n => { const e = document.createElement('i'); e.style.color = s.getPropertyValue(n); document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
  return { campo: cr(g('--lcd-ink'), g('--lcd-2')), testo: cr(g('--ink'), g('--panel')), tenue: cr(g('--muted'), g('--panel-2')), grave: cr(g('--crit'), g('--panel')), accento: cr(g('--accent'), g('--panel')) }; }'''


def check(name, cond, extra=""):
    ok.append(bool(cond))
    print(("OK   " if cond else "NO   ") + name + (f" — {extra}" if extra != "" else ""))


async def pagina(b, errors, finto=False, w=1280, h=800):
    pg = await (await b.new_context(viewport={"width": w, "height": h}, locale="it-IT", timezone_id="Europe/Rome")).new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)[:200]))
    for host in ("aviationweather.gov", "api.open-meteo.com", "radar-api.protezionecivile.it", "api.github.com"):
        await pg.route(f"**/{host}/**", lambda r: r.abort())
    if finto:
        await pg.add_init_script(FINTO)
    await pg.goto("http://localhost:8765/index.html")
    await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10", timeout=120000)
    await pg.wait_for_timeout(2500)
    return pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        errors = []
        pg = await pagina(b, errors)
        await pg.evaluate("document.querySelector('#themeSeg [data-theme=vintage]').click()")
        c = await pg.evaluate(CONTRASTO)
        check("Vintage: contrasto dei testi almeno 4,5:1", min(c.values()) >= 4.5, {k: round(v, 1) for k, v in c.items()})
        f = await pg.evaluate("document.fonts.load('700 20px Segmenti', '0123').then(x => x.length)")
        check("Vintage: carattere a segmenti caricato", f == 1)
        await pg.evaluate(f"{A}.setRoute([[13.55778, 42.05167], [13.40, 42.15], [13.25, 42.30], [12.94, 42.42]])")
        await pg.wait_for_timeout(2500)
        # nessuna cifra tagliata: il testo sta nella sua casella
        cut = await pg.evaluate("[...document.querySelectorAll('.panel.left input[type=number], .strip .c span')].filter(e => e.offsetParent && e.scrollHeight > e.clientHeight + 3 && e.tagName === 'INPUT').length")
        check("Vintage: cifre non tagliate nei campi", cut == 0, cut)
        await pg.reload()
        await pg.wait_for_function(f"{A} && {A}.state.airspaces.length > 10", timeout=120000)
        check("Vintage: resta dopo il riavvio", await pg.evaluate("document.body.classList.contains('theme-vintage') && document.body.classList.contains('theme-night')"))

        # scadenze
        await pg.evaluate("document.querySelector('#settingsBtn').click(); document.querySelector('#scadSec').open = true")
        await pg.evaluate("(() => { const i = document.querySelector('#scadList [data-s=data]'), d = document.querySelector('#date'); d.value = '2026-12-24'; d.dispatchEvent(new Event('change', { bubbles: true })); const j = document.querySelector('#scadList [data-s=data]'); j.value = '2026-12-20'; j.dispatchEvent(new Event('change', { bubbles: true })); })()")
        t = await pg.inner_text("#scadList .scst")
        check("scadenze: data passata segnalata", t == "scaduta da 4 giorni", t)
        await pg.locator("#scadSec").scroll_into_view_if_needed()
        await pg.wait_for_timeout(500)
        await pg.screenshot(path="tools/vintage-scadenze.png")
        await pg.evaluate("document.querySelector('#settings .xbtn:not(.heartset)').click()")

        # passaggi: volo lungo la rotta a tempo accelerato, decollo riconosciuto dalla velocità
        await pg.evaluate(f"{A}.setRoute([[13.55778, 42.05167], [13.45, 42.11], [13.30, 42.20]]); {A}.setView('fly')")
        await pg.wait_for_timeout(1500)
        await pg.evaluate("""async () => { const A = window.__airplanning, a = [13.55778, 42.05167], b = [13.45, 42.11], t0 = Date.now() - 900000;
          for (let k = 0; k < 40; k++) { const s = Math.min(1.25, k / 26), q = s <= 1 ? [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s] : [b[0] - 0.15 * (s - 1), b[1] + 0.09 * (s - 1)];
            A.state.fly.fixT = t0 + k * 9000; A.fix({ lon: q[0], lat: q[1], altFt: 6500, gsKt: 95, trk: 307, t: t0 + k * 9000 }); await new Promise(r => setTimeout(r, 60)); } }""")
        rows = await pg.evaluate(f"({A}.state.fly.passTab?.rows || []).map(r => [r.name, r.state, r.delayMin, Number.isFinite(r.estAt)])")
        check("passaggi: secondo punto con ora vera, arrivo stimato", len(rows) == 3 and rows[1][1] == "passato" and rows[1][2] is not None and rows[2][3], rows)
        check("passaggi: tabella visibile sotto gli avvisi", await pg.locator(".passtab table").is_visible())
        await pg.evaluate("document.querySelector('.passtab').scrollIntoView({ block: 'end' })")
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path="tools/vintage-volo.png")
        cut = await pg.evaluate("[...document.querySelectorAll('.instruments strong')].filter(e => { const a = e.getBoundingClientRect(), c = e.parentElement.getBoundingClientRect(); return a.bottom > c.bottom + 1 || a.top < c.top; }).length")
        check("Vintage: cifre degli strumenti dentro le caselle", cut == 0, cut)

        # tablet senza GPS: rete → cerchio di precisione e avviso; poi GPS del telefono via Wi-Fi che subentra da solo
        pg = await pagina(b, errors, finto=True)
        await pg.evaluate(f"{A}.setView('fly'); document.querySelector('#gpsBtn').click()")
        await pg.wait_for_timeout(500)
        for k in range(4):
            await pg.evaluate(f"__finto.manda('p', 'fix', {{ lat: 42.05 + {k % 2} * 0.0008, lon: 13.45, prec: 900, fonte: 'rete', tempo: Date.now(), inviato: Date.now(), etaS: 0 }})")
            await pg.wait_for_timeout(700)
        s = await pg.evaluate(f"({{ gs: {A}.state.fly.gsKt, f: {A}.state.fly.fonte, i: document.querySelector('#integ').innerText, c: {A}.groups.plane.children.some(o => o.userData.precisione) }})")
        check("senza GPS: posizione dalla rete dichiarata, senza velocità inventata", s["f"] == "rete" and not (s["gs"] or 0) > 5 and "senza GPS" in s["i"], s)
        check("senza GPS: cerchio della precisione sulla carta", s["c"])
        await pg.wait_for_timeout(700)
        q = await pg.evaluate("({ w: document.querySelector('#warnings').innerText, i: document.querySelector('#integ').innerText, t: document.querySelector('#instruments').innerText, v: document.querySelector('#vtape').hidden })")
        check("senza quota: detto, nessun «Nessun conflitto», niente quota inventata", "Quota non disponibile" in q["w"] and "Nessun conflitto" not in q["w"] and "Quota assente" in q["i"] and "0 ft" not in q["t"].split("Limite")[0] and q["v"], repr((q["w"][:60], q["i"][:200], q["t"][:200], q["v"])))
        # in volo con il GPS, poi solo la rete: la quota vecchia sparisce e il volo non risulta «atterrato»
        await pg.evaluate(f"(() => {{ {A}.state.fly.ph.phase = 'volo'; __finto.manda('p', 'fix', {{ lat: 42.05, lon: 13.45, alt: 2000, vel: 45, rotta: 300, prec: 5, fonte: 'gps', tempo: Date.now(), inviato: Date.now(), etaS: 0 }}); }})()")
        await pg.wait_for_timeout(300)
        q0 = await pg.evaluate(f"({{ n: {A}.state.fly.noAlt, a: Math.round({A}.state.fly.altFt) }})")
        for k in range(8):
            await pg.wait_for_timeout(1000)
            await pg.evaluate("__finto.manda('p', 'fix', { lat: 42.05, lon: 13.45, prec: 900, fonte: 'rete', tempo: Date.now(), inviato: Date.now(), etaS: 0 })")
        q1 = await pg.evaluate(f"({{ n: {A}.state.fly.noAlt, f: {A}.state.fly.ph.phase }})")
        check("GPS perso, resta la rete: quota vecchia tolta, nessun atterraggio inventato", q0["n"] is False and q0["a"] > 6000 and q1 == {"n": True, "f": "volo"}, [q0, q1])
        await pg.screenshot(path="tools/senza-gps.png")
        await pg.evaluate("document.querySelector('#reteBtn').click()")
        await pg.wait_for_timeout(500)
        d = await pg.evaluate("document.querySelector('#devStatus').textContent")
        check("Wi-Fi: indirizzo del tablet e porte mostrati", "192.168.43.57" in d and "10110" in d, d[:120])
        for k in range(4):
            await pg.evaluate(f"import('/src/devices.js').then(m => m.demoNmeaLines(42.06, 13.47, 5000, {k}).slice(0, 2).forEach(r => __finto.manda('r', 'nmea', {{ riga: r }})))")
            await pg.wait_for_timeout(1000)
        s = await pg.evaluate(f"({{ s: {A}.state.fly.source, lon: {A}.state.fly.pos.lon, gs: {A}.state.fly.gsKt, st: __finto.fermato, alt: Math.round({A}.state.fly.altFt) }})")
        check("Wi-Fi: il GPS del telefono subentra senza fermare il volo", s["s"] == "ext" and abs(s["lon"] - 13.47) < 0.01 and s["gs"] == 90 and s["st"] >= 1 and abs(s["alt"] - 5000) < 5, s)
        # telefono: valori con l'unità e scritte dei tasti interi, nei due temi con caratteri più larghi
        for w, h in ((412, 860), (360, 640)):
            pg = await pagina(b, errors, w=w, h=h)
            for tema in ("vintage", "cockpit"):
                await pg.evaluate(f"(() => {{ const t = document.querySelector('button[data-theme={tema}]'); t.click(); {A}.setRoute([[13.55778, 42.05167], [13.45, 42.11], [13.30, 42.20]]); {A}.setView('fly'); }})()")
                await pg.evaluate(f"{A}.fix({{ lon: 13.50, lat: 42.08, altFt: 12450, gsKt: 112, trk: 307, t: Date.now() }})")
                await pg.wait_for_timeout(700)
                t = await pg.evaluate("[...document.querySelectorAll('.instruments strong, .flybar .btn')].filter(e => { if (!e.offsetWidth) return false; const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), c = e.getBoundingClientRect(); return e.scrollWidth > e.clientWidth + 1 || a.right > c.right + 1 || a.left < c.left - 1; }).map(e => e.innerText.trim())")
                check(f"telefono {w}: valori e tasti interi, {tema}", not t, t)
                if w == 412 and tema == "vintage":
                    await pg.screenshot(path="tools/vintage-telefono.png")
        check("nessun errore JavaScript", not errors, "; ".join(errors[:3]))
        await b.close()
    print(f"\n{sum(ok)} verifiche su {len(ok)}")
    sys.exit(0 if all(ok) else 1)


asyncio.run(main())
