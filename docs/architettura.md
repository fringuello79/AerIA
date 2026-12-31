<!-- AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati. -->
# Mappa del codice

Dove sta ogni cosa, per aprire solo i file che servono. Chi usa un file e quali prove lo controllano:
`node tools/impatto.mjs <file>` (legge il codice, è sempre aggiornato); `node tools/impatto.mjs --mappa` controlla che
questa mappa citi ogni file.

## Come è fatto
- L'app è una pagina web (`web-prototype/index.html`) chiusa in un'app Android con Capacitor (`android/`).
- `web-prototype/src/app.js` è l'interfaccia: tiene lo stato, disegna e collega tutto. Si legge **per sezioni**: le
  sezioni cominciano con `// ------… <titolo>` (per esempio «scena 3D», «volo: GPS o simulazione», «emergenza»).
- Ogni altro file di `web-prototype/src/` è un modulo **a regole, senza disegno**: si prova da solo con `npm test`.
  Una regola nuova va in un modulo, non in `app.js`.
- Le decisioni di sicurezza (avvisi, limiti, conflitti) stanno in `rules.js`, `alerts.js`, `margine.js`, `centri.js`,
  `features.js`, `freshness.js`, `sottovento.js`: codice verificabile, mai un modello linguistico.

## File molto usati: una modifica qui tocca molto
`geo.js` (24 file lo usano), `airspace.js`, `rules.js`, `navlog.js`, `vprofile.js`. Elenco aggiornato:
`node tools/impatto.mjs --tutti`.

## Moduli dell'app (`web-prototype/src/`)

| Area | File |
| --- | --- |
| Geometria, distanze, proiezione | `web-prototype/src/geo.js` |
| Terreno, livelli di dettaglio, geoide | `web-prototype/src/terrain.js`, `web-prototype/src/lod.js`, `web-prototype/src/geoid.js` |
| Punto di vista 3D contro il rilievo | `web-prototype/src/vista.js` |
| Spazi aerei | `web-prototype/src/airspace.js` |
| Campi, ostacoli, punti di riporto, radioassistenze | `web-prototype/src/features.js` |
| Regole, limiti VDS, analisi della rotta, conflitti | `web-prototype/src/rules.js` |
| Avvisi in volo, margine verticale, centri abitati | `web-prototype/src/alerts.js`, `web-prototype/src/margine.js`, `web-prototype/src/centri.js` |
| Profilo verticale con rampe, discesa guidata, consigliere di quota | `web-prototype/src/vprofile.js`, `web-prototype/src/descent.js`, `web-prototype/src/advisor.js` |
| Quota vera dell'altimetro, taratura a terra | `web-prototype/src/altimetry.js`, `web-prototype/src/groundcal.js` |
| Piano di volo (calcoli e vista) | `web-prototype/src/navlog.js`, `web-prototype/src/navlogui.js` |
| Tratto attivo in volo, fasi, tempi, carburante | `web-prototype/src/navseq.js`, `web-prototype/src/flight.js` |
| Passaggi sui punti (ore vere, ritardo, arrivo stimato), scadenze del pilota | `web-prototype/src/passaggi.js`, `web-prototype/src/scadenze.js` |
| Planata, effemeridi | `web-prototype/src/glide.js`, `web-prototype/src/sun.js` |
| Meteo: METAR/TAF/SIGMET, previsione 3D, radar, minimi personali | `web-prototype/src/weather.js`, `web-prototype/src/forecast.js`, `web-prototype/src/radar.js`, `web-prototype/src/minima.js` |
| Sottovento: creste della rotta contro il vento previsto, aria discendente stimata dal terreno | `web-prototype/src/sottovento.js` |
| NOTAM dal bollettino ENAV, età dei dati | `web-prototype/src/notam.js`, `web-prototype/src/freshness.js` |
| Radio, frequenza giusta di un campo e chi chiamare adesso, proposta del QNH | `web-prototype/src/radio.js`, `web-prototype/src/radioora.js` |
| Chiamate radio da stampare: foglietti da cosciale ed elenco A4 | `web-prototype/src/cosciale.js` |
| Pianificazione guidata: regole della bozza, finestra con le domande | `web-prototype/src/guidata.js`, `web-prototype/src/guidataui.js` |
| Rotte salvate, rotta al contrario, ripresa dopo una chiusura | `web-prototype/src/rotte.js` |
| GPS: diagnosi, traccia, prova del tablet | `web-prototype/src/gpsdiag.js`, `web-prototype/src/gpstraccia.js`, `web-prototype/src/gpsprova.js` |
| Controllo delle posizioni e della quota; traccia salvata, GPX a tratti, registro del GPS | `web-prototype/src/filtrogps.js`, `web-prototype/src/tracciagpx.js` |
| Strumenti esterni, traffico FLARM/ADS-B | `web-prototype/src/devices.js`, `web-prototype/src/traffic.js` |
| Liste di controllo (`checklists-acm.js` è generato: non modificarlo a mano) | `web-prototype/src/checklist.js`, `web-prototype/src/checklists-acm.js`, `web-prototype/src/checklists-note.js` |
| Dopo il volo: revisione, diario | `web-prototype/src/debrief.js`, `web-prototype/src/diario.js` |
| Rotta via QR, aggiornamento automatico, versione | `web-prototype/src/routeqr.js`, `web-prototype/src/update.js`, `web-prototype/src/version.js` |
| Interfaccia (tutto ciò che si vede e si tocca) | `web-prototype/src/app.js`, `web-prototype/index.html`, `web-prototype/guida.html` |

Librerie di altri in `web-prototype/` (non si modificano; licenze in `web-prototype/LICENZE-TERZE-PARTI.txt` e
`docs/terze-parti.md`): three.js, OrbitControls, `web-prototype/lines/`, geotiff, jsQR, qrcode, `web-prototype/pdfjs/`,
carattere a sette segmenti `web-prototype/caratteri/`.
Dati inclusi nell'app: `web-prototype/data/marsica/` (ripiego), `web-prototype/data/centro/` (Italia centrale).

## Moduli nativi Android (`android/app/src/main/java/it/airplanning/nav/`)

| Nome in `app.js` | File |
| --- | --- |
| Posizione (GPS anche a schermo spento) | `android/app/src/main/java/it/airplanning/nav/PosizionePlugin.java`, `android/app/src/main/java/it/airplanning/nav/PosizioneServizio.java` |
| Voce (avvisi a voce) | `android/app/src/main/java/it/airplanning/nav/VocePlugin.java` |
| ReteGps (GPS via Wi-Fi: NMEA e GDL90 da un telefono, FLARM o ADS-B) | `android/app/src/main/java/it/airplanning/nav/ReteGpsPlugin.java`, `android/app/src/main/java/it/airplanning/nav/ReteGps.java` |
| Aggiornamenti | `android/app/src/main/java/it/airplanning/nav/AggiornamentiPlugin.java` |
| Condivisione (bollettino NOTAM da un'altra app) | `android/app/src/main/java/it/airplanning/nav/CondivisionePlugin.java` |
| Registrazione dei moduli | `android/app/src/main/java/it/airplanning/nav/MainActivity.java` |

## Strumenti (`tools/`)

| Che cosa | File |
| --- | --- |
| Pacchetto «Italia centrale»: terreno, carta, parte aeronautica, centri, ostacoli | `tools/make_region.py`, `tools/make_centro.py`, `tools/make_centri.py`, `tools/make_ostacoli.py`, `tools/features_lib.py` |
| Pacchetto «Marsica» e dati di supporto | `tools/make_pack.py`, `tools/make_features.py`, `tools/make_geoid.py`, `tools/make_declination.py` |
| Controllo e accettazione dei dati nuovi, versione di soli dati | `tools/confronta_dati.py`, `tools/accetta_dati.py`, `tools/versione_dati.mjs` |
| Liste di controllo dai file Word dell'aeroclub | `tools/make_checklists.py` |
| Rilascio (etichette e pagina, da GitHub Actions) | `tools/rilascio.mjs` |
| Prove dell'interfaccia in Chrome (Playwright) | `tools/shot.py`, `tools/shot_centro.py`, `tools/shot_tocchi.py`, `tools/shot_telefono.py`, `tools/shot_traccia.py`, `tools/shot*.py` (una per versione); col motore di Safari `tools/shot_webkit.py` (lavoro «safari» di `prove.yml`) |
| Banco di prova degli avvisi, prestazioni | `tools/banco_avvisi.py`, `tools/prestazioni.py` |
| Dati di prova, radar per le prove, fonti NOTAM | `tools/make_test_data.py`, `tools/make_radar_fixture.py`, `tools/prova_notam.py` |
| Versione web (iPhone, iPad, computer) per GitHub Pages, sua prova in Chrome | `tools/sito_app.mjs`, `tools/shot_web.py` |
| Copia di METAR, TAF e SIGMET per la versione web (ramo «meteo», procedura `meteo.yml`) | `tools/meteo_copia.mjs` |
| Icona e immagini di avvio | `tools/make_icon.py` |
| Impatto di una modifica e controllo di questa mappa | `tools/impatto.mjs` |

## Fuori dal codice
- `tests/`: prove automatiche (`npm test`), una per modulo (`tests/<modulo>.test.js`); `tests/fixtures/` dati veri
  ritagliati e dati inventati dichiarati come tali.
- `.github/workflows/`: `android.yml` (prove, APK e rilascio a ogni push su `main`), `dati.yml` e `aeronautici.yml`
  (pacchetti di dati), `accetta-dati.yml`, `prova-notam.yml`, `prove.yml` (prove su ogni ramo), `sito.yml` (pagina di presentazione su GitHub Pages).
- `sito/`: pagina di presentazione con il download dell'APK: `sito/index.html`, `sito/sito.js` (legge l'ultimo
  rilascio), immagini in sito/img (schermate dell'app e rilievo della Marsica); prova: `tests/sito.test.js`.
- `sito-app/`: ciò che si aggiunge all'app per la versione web, pubblicata sotto app (`sito.yml` la prepara con `tools/sito_app.mjs`):
  `sito-app/web.js` (schermata Home, avvisi, versioni nuove), `sito-app/sw.js` (uso senza rete, file controllati con
  l'impronta), `sito-app/manifest.webmanifest`, `sito-app/icona-home.png`; prove: `tests/sitoapp.test.js` e, in Chrome,
  `tools/shot_web.py`. Limiti rispetto ad Android: GPS e avvisi fermi a schermo spento, METAR/TAF non raggiungibili,
  niente GPS via Wi-Fi né Bluetooth su iPhone.
- `docs/`: documenti di progetto; il piano di lavoro è `docs/roadmap.md`, la procedura di rilascio `docs/rilasci.md`.
