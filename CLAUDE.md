<!-- AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati. -->
# Istruzioni per Claude su questo repository

- Lingua: italiano per documenti, interfaccia e messaggi di commit.
- Il software è un ausilio di navigazione: l'attendibilità dei dati viene prima di ogni funzione.
- Non inventare mai dati aeronautici. I dati dimostrativi devono essere segnalati come inventati, in rosso, ovunque compaiano.
- Usa solo fonti ufficiali o con licenza compatibile (vedi docs/fonti-dati.md). Non estrarre dati da siti che non lo consentono.
- I file di dati reali non vanno nel repository (vedi .gitignore).
- Ogni calcolo di quote, limiti VDS o avvisi va verificato contro valori attesi (tools/make_test_data.py, tools/shot.py) prima del commit.
- Le decisioni di sicurezza (avvisi, limiti, conflitti) le prende codice a regole verificabile; un modello linguistico può solo spiegare e riassumere.
- Versioni: ogni rilascio aggiorna CHANGELOG.md, package.json e web-prototype/src/version.js con lo stesso numero (procedura in docs/rilasci.md).

## Come si lavora sul codice
- Il punto giusto si trova in docs/architettura.md: si aprono solo i file di quell'area. app.js si legge per sezioni
  (cerca `// ------… <titolo>` o il nome della funzione), mai tutto. Del registro si legge solo la voce in cima.
- Prima di cambiare un file: `node tools/impatto.mjs <file>` (chi lo usa, quali prove lo controllano); per una
  funzione o una costante `node tools/impatto.mjs --nome <nome>`.
- Una modifica per volta, sul suo ramo; su `main` solo ciò che ha passato le prove.
- Prima di consegnare: `npm test` tutto verde; se cambia ciò che si vede o il volo, anche le prove in Chrome
  indicate da tools/impatto.mjs; ogni difetto corretto e ogni funzione nuova ha la sua prova in tests/.
- Un file nuovo, spostato o tolto si segna in docs/architettura.md (lo controlla `npm test`).
- Le scelte per le versioni successive stanno in docs/roadmap.md, che si aggiorna quando si decide, non dopo.
