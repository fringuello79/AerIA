<!-- AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati. -->
# Registro delle versioni

Numerazione MAJOR.MINOR.PATCH (vedi [docs/rilasci.md](docs/rilasci.md)): MINOR per funzioni nuove, PATCH per
correzioni e aggiustamenti. Finché la versione inizia con 0 il programma è un prototipo: non usarlo per navigare.

Ogni versione indica il commit da cui è stata creata. Il repository pubblico `fringuello79/AerIA` riparte con la
0.20.0 (8/11/2026) da un solo commit: le versioni precedenti restano descritte qui, senza commit né pagina di rilascio. Il workflow «App Android» crea in automatico l'etichetta
(tag) `vX.Y.Z` su quel commit e, per la versione più recente, la pagina di rilascio su GitHub con l'APK.

## [0.31.2] - 2027-01-01

Solo dati aeronautici, accettati con il workflow «Accetta i dati aeronautici» (scheda di revisione nella segnalazione
della proposta). Il programma è quello della 0.31.1.

- **Dati aeronautici aggiornati**: export openAIP del 01/01/2027.
- Spazi aerei: prima 702, dopo 702: 0 nuovi, 0 tolti, 0 modificati.
- Campi: prima 277, dopo 277 · 0 nuovi, 0 tolti, 0 modificati
- Radioassistenze: prima 53, dopo 53 · 0 nuovi, 0 tolti, 0 modificati
- Punti di riporto: prima 209, dopo 209 · 0 nuovi, 0 tolti, 0 modificati
- Ostacoli: prima 6049, dopo 6050 · 1 nuovi, 0 tolti, 0 modificati

## [0.31.1] - 2026-12-31 · commit 21a6cd4a58fd35870a72490209661ee0e81f9c36

Solo dati aeronautici, accettati con il workflow «Accetta i dati aeronautici» (scheda di revisione nella segnalazione
della proposta). Il programma è quello della 0.31.0.

- **Dati aeronautici aggiornati**: export openAIP del 25/12/2026.
- Spazi aerei: prima 702, dopo 702: 0 nuovi, 0 tolti, 0 modificati.
- Campi: prima 277, dopo 277 · 0 nuovi, 0 tolti, 0 modificati
- Radioassistenze: prima 53, dopo 53 · 0 nuovi, 0 tolti, 0 modificati
- Punti di riporto: prima 209, dopo 209 · 0 nuovi, 0 tolti, 0 modificati
- Ostacoli: prima 3885, dopo 6049 · 2164 nuovi, 0 tolti, 58 modificati

## [0.31.0] - 2026-12-31 · commit 79845ec883a7af15642de96a1bf52a6b6e9dac46

La versione nel browser diventa completa: meteo, schermo, parole giuste per iPhone e computer, aggiornamento da sola.
In più la rotta da mandare con un link, le chiamate radio da stampare e il controllo delle posizioni del GPS esterno.

### Corretto
- **Versione nel browser senza METAR, TAF e SIGMET**: il servizio meteo non accetta richieste dalle pagine web. Ora la
  pagina legge una copia non modificata dei bollettini, rifatta ogni 20 minuti circa (`tools/meteo_copia.mjs`, ramo
  «meteo»), e ne mostra l'ora; una copia ferma da più di due ore non si usa. L'app Android chiede ancora al servizio e
  usa la copia solo se non risponde.
- **Schermo dell'iPhone**: se l'apparecchio non garantisce lo schermo acceso la richiesta falliva in silenzio. Ora nel
  semaforo compare in rosso «Schermo: può spegnersi», con che cosa fare.
- **SIGMET non arrivati** mostrati come «nessun SIGMET»: ora risultano non disponibili.
- Versione nel browser: «Tablet» e «app Android» nei messaggi anche su iPhone e computer; comandi in basso senza
  riguardo per la barra della Home dell'iPhone (area sicura); pagina di presentazione intitolata solo «per Android».
- **GPS esterno** (Bluetooth, USB, Wi-Fi): le posizioni non passavano dal controllo introdotto con la 0.30.1. Ora un
  salto impossibile si scarta e finisce nel registro del GPS.

- **Rapporto di diagnosi**: nella versione nel browser il dispositivo è chiamato col suo nome (iPhone, iPad,
  computer) e non più «tablet» o «Android». «GPS del dispositivo» anche nei messaggi.
- **Registro del GPS**: una posizione consegnata due volte non compare più come «posizione vecchia»; «app in secondo
  piano» non si ripete due volte di fila.

### Aggiunto
- **Pianificazione guidata**: un tasto apre quattro schermate con una domanda per volta (da dove parti, dove atterri, dove
  passi, controllo finale). «Decollo da qui» e «Atterro qui» sono già spuntati; per ogni tappa si sceglie tra «Ci passo
  sopra», «Atterro e mi fermo» e «Tocco e riparto». Propone la quota, elenca i problemi con parole semplici e non cambia
  la rotta di prima finché non si conferma. Chiusa a metà, riprende da lì.
- **Continua o nuova traccia**: riavviando il GPS più di 10 minuti dopo l'ultimo punto, il programma chiede se
  continuare la traccia o cominciarne una nuova, con «Salva GPX» a portata di mano. Intanto continua a registrare;
  senza risposta prosegue. Entro 10 minuti (app chiusa e riaperta in volo) continua senza chiedere.
- **Rotta con un link**: «Passa rotta» dà anche il link da copiare o inviare; si apre nel browser o si incolla in
  «Ricevi rotta». La rotta sta nella parte del link che il browser non invia a nessun server.
- **Chiamate radio da stampare**: foglietti da cosciale (quattro per foglio A4, da ritagliare) ed elenco su A4;
  apertura delle chiamate senza ente a scelta («A tutte le stazioni» o «Chiamata all'aria»).
- **Versione nel browser che si aggiorna da sola** all'apertura, se non si è ancora toccato nulla; mai in volo.
- **Dati aeronautici**: una proposta settimanale che aggiunge o alza soltanto ostacoli si accetta da sola; ogni altra
  modifica aspetta il controllo con l'AIP (`tools/confronta_dati.py --automatica`).

### Prove
- Nuove prove in Chrome `tools/shot_031.py` (16 verifiche) e 7 verifiche in più in `tools/shot_web.py`; prova della
  versione nel browser col motore di Safari su GitHub (`tools/shot_webkit.py`); test di copia del meteo, foglietti,
  link della rotta e accettazione automatica. Non provato: Safari vero su iPhone.
- **Quota con il terreno come riferimento** (`tests/quotaterra.test.js`): misure vere di un iPhone a piedi, in auto e
  sulla pista. Scarto tipico dal terreno: +0,3 m a piedi, +4 m in auto, −0,1 m sulla pista. Con l'errore della 0.30.0
  sarebbero stati 45–50 m sotto terra: la prova se ne accorge.
- Domanda sulla traccia e rapporto di diagnosi provati in Chrome con le misure di un iPhone (`tools/shot_traccia.py`).

## [0.30.1] - 2026-12-31 · commit 25b7609b0c4c2decfb038829c6255e4f236eafa9

Quota corretta su iPhone e iPad, posizioni controllate prima di usarle, traccia che non si perde.

### Corretto
- **Quota su iPhone e iPad** (versione web): era circa 50 m (160 ft) più bassa del vero, perché questi apparecchi danno
  già la quota sul mare e il programma toglieva di nuovo l'ondulazione del geoide. Su Android era giusta e non cambia.
- **Posizioni sbagliate all'avvio e dopo una pausa del GPS**: una posizione vecchia, imprecisa o con un salto impossibile
  non si usa più per la carta, gli avvisi e la traccia. Se le successive confermano il salto, si accetta. Nessun dato
  viene smussato o corretto.
- **Traccia persa riaprendo l'app**: la traccia nuova cancellava quella salvata. Ora ogni punto si salva subito e
  riaprendo entro 3 ore la traccia continua.
- **Punti senza quota**: nel GPX comparivano a quota zero o con la quota del suolo. Ora restano senza quota.
- Tornando ad AerIA da un'altra app, sul web il GPS riparte subito e il programma dice per quanto è mancato.
- Velocità o rotta sbagliate date dal ricevitore non fermano più la posizione: dopo tre posizioni non si usano nel controllo.
- Una simulazione non si mescola più con la traccia di un volo vero.
- «Controlla ora» nella versione nel browser cercava il pacchetto per Android: ora controlla la versione della pagina.

### Aggiunto
- **Versione nel browser** per iPhone, iPad e computer (dalla pagina di presentazione): lo stesso navigatore, che dalla
  schermata Home si apre a tutto schermo e funziona senza rete. La posizione arriva solo con AerIA davanti e lo schermo
  acceso.
- **GPX a tratti**: dopo un'interruzione oltre 15 secondi si apre un nuovo tratto, senza linee inventate. Ogni punto porta
  anche velocità, rotta e precisione.
- **Registro del GPS** (Impostazioni → Diagnosi): file con GPS perso e ripreso, app in secondo piano, posizioni scartate
  e motivo.

### Prove
- Traccia vera ripetuta nei test (`filtrogps.js`, `tracciagpx.js`) e in Chrome (`tools/shot_traccia.py`).

## [0.30.0] - 2026-12-26 · commit b0dd2ccaaa3a0506e9dd83213f249182d1eacedc

Volo a portata di dito: comandi che rispondono con un tocco su ogni schermo, radio e QNH nella barra, automatismi, rotte
salvate e ripresa del volo se l'app si chiude. Corretti il pulsante Emergenza sui telefoni e le frequenze dei campi.

### Corretto
- **Emergenza, Campi, Tempi e Rivedi** su telefoni e tablet in verticale: il tocco non mostrava nulla, perché il pannello
  restava chiuso. Ora il riquadro si apre da solo e la carta con l'aereo resta visibile sopra.
- **Frequenze dei campi**: con più frequenze si mostrava la prima dell'elenco, a volte quella di un centro di controllo o
  della terra (per esempio a Pescara, Firenze, Roma Urbe). Ora prima la torre, poi radio o informazioni del campo; mai
  ATIS o centri di controllo. Vale per Emergenza, Campi, Radio, avvisi e carta.
- **Rotta persa alla chiusura**: rotta, «Diretto» e volo in corso non si salvavano. Ora tornano riaprendo l'app.
- **GPS spento per sbaglio**: bastava un tocco accanto a Emergenza. Ora sta in «Altro» e in volo chiede conferma.
- Contatore degli avvisi: in volo contava i problemi del piano, sempre accesi; ora conta gli avvisi di adesso.
- Tocchi persi sui pulsanti degli avvisi e sulle caselle quando arrivava una posizione nello stesso istante.
- Emergenza senza posizione: mancavano 121.5, 7700 e messaggio. Senza quota il messaggio non riporta più quella del suolo.
- Elenco degli avvisi non raggiungibile sui telefoni stretti: ora c'è la linguetta «Avvisi».
- Casella «QNH più vicino» senza il nome dell'aeroporto; numeri sovrapposti in cima alla striscia del margine verticale.

### Aggiunto
- **Radio e QNH** nella barra di volo: la frequenza da usare adesso; con un tocco l'elenco e il QNH, da correggere con − e
  + o da prendere dall'aeroporto più vicino.
- **Barra in alto in volo**: miglia che restano, ora d'arrivo, tempo di volo.
- **Rientro**: il campo di partenza sempre in cima a «Campi».
- **Le mie rotte**, con le ultime volate aggiunte da sole, e **Inverti rotta**.
- **Automatismi** (Impostazioni): GPS acceso entrando in «Volo», passaggio a «Volo» al decollo, meteo ogni 30 minuti,
  ripresa dopo una chiusura; voce ricordata.

### Prove
- Nuova prova in Chrome `tools/shot_030.py` (45 verifiche, cinque misure di schermo) e test di `radioora.js` e `rotte.js`.

## [0.29.0] - 2026-12-24 · commit 2e1ba6fcb22c73947a0d67636d8f3bf44f515b29

Aspetto «Vintage», orari veri dei passaggi in volo, scadenze del pilota, controllo delle creste con il vento e uso dei
tablet senza GPS. Corretta la quota mostrata quando la posizione arriva senza quota.

### Aggiunto
- **Aspetto «Vintage»** (Impostazioni → Aspetto): fondo nero, caselle da riempire come display beige retroilluminati
  degli anni '90, numeri a segmenti. I colori degli avvisi non cambiano; contrasto dei testi misurato (almeno 7:1).
- **Passaggi in volo**: per ogni punto della rotta ora prevista e ora vera, ritardo o anticipo, arrivo stimato. Avviso se
  il ritardo arriva a 10 minuti o se l'arrivo stimato va oltre la fine del giorno aeronautico.
- **Scadenze** (Impostazioni → Scadenze): visita medica, attestato, assicurazione, manutenzione o altro, con le date
  scritte dal pilota. «Pronto al volo» avvisa da 30 giorni prima. Le date restano sul dispositivo.
- **Sottovento**, in pianificazione: ogni cresta attraversata dalla rotta è confrontata con il vento previsto alla sua
  quota: lato di arrivo, discesa stimata sul pendio, margine consigliato. Senza previsione la cresta risulta «non
  controllata». È una stima: non vede onde, rotori, termiche e brezze.
- **Tablet senza GPS**: riconosciuti e dichiarati. La posizione dalla rete si usa per orientarsi a terra, con un cerchio
  che ne mostra l'imprecisione. Per volare si può usare il **GPS di un telefono via Wi-Fi** (NMEA o GDL90, porte 4000 e
  10110), oltre a Bluetooth e USB, o un GPS esterno passato ad Android da un'altra app; quando arriva prende il posto
  della rete da solo.
- Avvisi di ostacolo: tasto per vederli sulla carta, come per gli spazi aerei.

### Corretto
- **Quota assente**: se la posizione arrivava senza quota, la casella diceva «Quota barometrica 0 ft» con il semaforo
  verde e l'elenco «Nessun conflitto». Ora la quota risulta assente e l'elenco dice in rosso che gli avvisi sono sospesi.
- **Quota vecchia**: perso il GPS e rimasta la sola rete, l'ultima quota restava come se fosse attuale. Ora dopo 5
  secondi viene tolta.
- La posizione dalla rete non può più dichiarare un decollo, un atterraggio o un passaggio, né far comparire velocità
  inventate quando salta da un punto all'altro.
- Aspetto «Cabina» sul telefono: quote oltre 10.000 ft e scritte dei tasti tagliate.

### Prove
- Nuova prova in Chrome `tools/shot_vintage.py` (19 verifiche); nuovi test per passaggi, scadenze, posizione dalla rete e
  ricezione via Wi-Fi. La ricezione via Wi-Fi è provata con messaggi costruiti: manca la prova con un telefono vero.

## [0.28.1] - 2026-12-23 · commit f2da3468f90859349d2b8afc421f89607d684bdd

Verifica con misure della carta 3D e 2D sul pacchetto Italia centrale: corretti otto difetti. Gli avvisi in volo usano
sempre tutti i dati e non dipendevano dai difetti di disegno.

### Corretto
- **In volo la carta non seguiva l'aereo con i suoi dati**: spazi aerei, campi e ostacoli si disegnano entro 90 km dalla
  vista, ma quell'area restava quella della partenza finché la carta si muoveva da sola dietro all'aereo. In un volo
  lungo la carta si svuotava. Ora l'area segue l'aereo.
- **Carta 2D**: spostandola, l'area disegnata non cambiava (mancavano spazi, campi, strade e paesi lontano dal punto di
  partenza) e la carta si ridisegnava di continuo anche da ferma, consumando batteria. Ora segue la vista e si ferma.
- **Ostacoli invisibili in 2D**: erano solo un segmento verticale, che dall'alto è un punto. Ora hanno un simbolo sulla
  sommità, in 2D e in 3D, vuoto se l'altezza non è nota. In volo prendono i colori del rilievo: rosso se la sommità è a
  meno di 100 ft sotto di te o più alta, giallo fino a 1000 ft, grigio gli altri.
- **Avvisi gravi con la barra arancio**: nell'elenco avevano lo stesso colore di quelli di attenzione. Ora è rossa.
- **Fondo degli spazi sospesi inclinato** dove il bordo passa sopra un monte: disegnato fino a 617 ft più alto del vero
  (LI-D30). Ora è alla quota del dato: scarto 0 ft nei punti misurati.
- **Zone che partono dal suolo** (SFC) su un rilievo più alto di te: volando livellati verso il monte non erano
  annunciate, o comparivano e sparivano. Ora sono annunciate; vale anche per la striscia del margine verticale.
- **Ostacoli vicini tra loro**: l'avviso guardava il primo dell'elenco; ora il più alto.
- **Camera dentro i monti**: ruotando la carta 3D si finiva sotto il terreno. Ora la camera resta sopra il rilievo e, in
  volo, sale se un crinale alle spalle copre la vista. La linea della rotta da vicino non diventa più bianca a puntini.

### Dati
- Ostacoli da OpenStreetMap: scartate le altezze non credibili (quota sul mare scritta al posto dell'altezza), con
  l'elenco nella scheda della proposta. L'aggiornamento settimanale non si ferma più quando non c'è nessun calo anomalo.

### Prove
- Nuova prova in Chrome con misure, `tools/shot_3d.py` (8 verifiche); nuovi test per camera, zone dal suolo, ostacoli.

## [0.28.0] - 2026-12-19 · commit d6cd9ebc1104f760dde39f5ae5e08c1ab5f4b203

Tre idee scelte da Ale il 18/12 (ostacoli da OpenStreetMap, margine verticale, ripasso del volo), la consulenza
multidisciplinare che ne è seguita e il lavoro preparato come 0.27.3 e mai pubblicato (dati che non diventano meno
prudenti da soli, prova del GPS, tablet in verticale, contrasto). Prove: 290 test (20 nuovi), controllo
dell'impaginazione su 8 misure (telefoni e tablet) × 19 stati senza difetti, tutte le prove in Chrome, banco degli
avvisi 8/8, controllo di accessibilità, lint senza avvisi.

- **Ostacoli direttamente da OpenStreetMap** (`tools/make_ostacoli.py`, nel workflow «Dati aeronautici»). openAIP li
  importa da lì e dall'11/12 ne perdeva il 79 %. Entrano le pale eoliche e torri, antenne, ciminiere (almeno 30 m) ed
  edifici (almeno 60 m) con l'altezza scritta; piede dal terreno del pacchetto; unione prudente (nessun ostacolo di
  prima sparisce). Prova a secco del 18/12: 5846 nel riquadro, pacchetto da 3885 a 5974. Licenza ODbL dichiarata.
  Nuova opzione «Solo prova» del workflow: scarica e confronta senza aprire ramo né segnalazione.
- **Margine verticale in volo** (`margine.js`): striscia a sinistra della carta con lo spazio libero sotto (terreno,
  ostacolo più alto entro 600 m, tetto di un'area protetta) e sopra (limite VDS, base dello spazio da non toccare), le
  fasce degli spazi sulla verticale e l'aereo verde, giallo o rosso. Un tocco la legge per esteso; si spegne in
  Impostazioni → Avvisi in volo.
- **Ripasso del volo** (`diario.js`): «Riproduci» fa ripercorrere il volo in 3D da 10 a 120 volte più veloce, con la
  carta che segue l'aereo; il diario elenca con l'ora UTC ogni avviso mostrato o detto in volo e la posizione persa e
  ritrovata; i buchi della posizione sono tratti grigi (azzurri se recuperati) su traccia e grafico. Un tocco su una
  voce porta l'aereo a quel momento.
- **Scala tipografica**: sei corpi in px e sette rapporti in em al posto di 45 valori sparsi; corpi diversi per vista da
  14–18 a 10–13, nessun testo sotto gli 11 px. Sommari alti almeno 32 px (prima «Dati dell'aereo» era di 20 px).
- **Prestazioni**: la previsione degli avvisi guarda solo gli ostacoli entro 16 km (oltre 120 s a 200 kt), non tutti
  i 6000 del pacchetto a ogni posizione.
- **Nota dei rilasci di soli dati** onesta: dice con quale workflow sono stati accettati, non che sono stati
  confrontati con l'AIP (la 0.27.2 lo diceva senza che fosse vero per tutte le voci).

### Controllo generale prima della pubblicazione (19/12)

Revisione indipendente del codice nuovo, con prove a valori attesi; corretti tutti i rilievi:
- **Prova del GPS**: se durante la prova si avviava il volo, alla fine la prova spegneva il GPS del volo. Ora il GPS
  si spegne solo se il volo non lo usa. La prova «insieme al volo» vale solo col GPS del tablet (non con uno strumento
  esterno) e si interrompe se il volo viene fermato, invece di contare come perfetti i secondi senza posizione. La
  precisione non dichiarata non fa più «scarso»; posizione continua ma larga ha un consiglio suo.
- **Margine verticale**: il tetto di una zona sotto l'aereo nascondeva il terreno o l'ostacolo vicini (verde invece di
  rosso). Ora terreno, ostacolo e zone hanno ciascuno il suo livello e la striscia mostra il peggiore. Dall'ostacolo
  l'attenzione scatta sotto 500 ft, come l'avviso in rotta; a pochi piedi sopra il tetto di una zona vietata è
  attenzione, come sotto una base. Ogni numero ha il colore del suo lato; il terreno si disegna sempre; con la
  posizione persa la striscia sparisce; testi a 11 px.
- **Ostacoli da OpenStreetMap**: punta delle pale = il più alto fra `height` e mozzo + metà rotore; mozzo senza rotore o
  meno di 30 m → altezza ignota (200 m prudenti). Gli ostacoli nuovi dell'export openAIP non si perdono più. Overpass:
  risposte parziali (`remark`) scartate, tempi ridotti e passo limitato a 12 minuti, perché un Overpass lento non faccia
  saltare l'aggiornamento della settimana.
- **Ripasso**: con la simulazione accelerata non compaiono più buchi falsi; i tratti recuperati mostrano la durata vera.
- **Spazi tenuti come prima**: la scheda dice anche quando la zona ristretta aveva i limiti verticali cambiati.
- 7 test nuovi (297 in tutto).

### Dalla 0.27.3 (non pubblicata), richiesta di Ale del 17/12: «Procedi con gli aggiornamenti subito! Sul tablet GPS pessimo, non so se dipenda dal tablet»


- **Zone mai più piccole senza l'AIP.** Il workflow «Dati aeronautici» lascia come prima ogni zona che la fonte toglie
  o restringe (confine più piccolo, tetto più basso, base più alta) e la elenca nella scheda da verificare
  (`tools/accetta_dati.py --non-restringere`). Caso vero del 6/12: openAIP aveva ristretto nove zone vietate; tre
  (LI-P28 Fermo, LI-P15 Ravenna, LI-P216 San Severo) erano diventate quadrilateri più piccoli del cerchio di 0,5 NM
  dell'AIP. Le zone nuove o allargate passano come prima.
- **Calo anomalo spiegato.** La scheda dice di che cosa è fatto il calo (tipi, altezze, i tolti più alti). Ostacoli
  dell'11 e del 17/12: tolti 3085 su 3885 di ogni tipo, anche il ripetitore di Borgo Tossignano (269 m) e pale eoliche
  di 180 m: un taglio della fonte, non un aggiornamento. Restano quelli del 6/11.
- **Prova del GPS (Impostazioni → Diagnosi).** Tre minuti all'aperto e tre nell'aereo: giudizio buono, sufficiente o
  scarso con regole verificate (`gpsprova.js`, 7 test) e risposta alla domanda «è il tablet o la posizione?». Il modulo
  nativo misura ora anche la forza media dei 4 satelliti più forti e quanti sistemi satellitari usa.
- **Tablet in verticale.** Il pannello degli avvisi non si apre più da solo sopra la carta (copriva Campi, Voce e
  Altro); aperto a mano, in volo si ferma sopra la striscia dei comandi. Strumenti 4 per riga fino a 900 px: le
  etichette non sono più troncate («Velocità al s…»); in orizzontale con il pannello aperto vanno su due righe.
- **Fine volo.** Fermando il GPS dopo almeno 3 minuti, se ci sono state interruzioni un messaggio le riassume con la
  causa probabile e rimanda alla Prova del GPS, senza dover aprire la Diagnosi.
- **Semaforo in volo** più opaco: le scritte della carta sotto non disturbano più la lettura.
- **Contrasto misurato** in tutte le viste e nei tre temi (rapporto WCAG fra testo e fondo): di notte e in cabina
  contatori degli avvisi, avviso grande, numero dell'ultimo punto e tasto «3D» acceso erano tra 1,9:1 e 3,2:1 perché il
  rosso chiaro del testo faceva anche da fondo. Nuovi colori di fondo per testo bianco (`--crit-fill`, `--route-fill`,
  6,6–7,1:1); tasto «Profilo» con il testo principale (era 3,3:1). Ora nessun testo sotto la soglia nei temi Notte e
  Cabina.
- **Controllo dell'impaginazione** esteso ai tablet (800×1280, 1280×800) e al volo con gli avvisi aperti.

## [0.27.2] - 2026-12-17 · commit 77483c9f0e7ec410cf85d84dc583febee959a697

Solo dati aeronautici: export openAIP del 17/12/2026, accettato dal consulente su richiesta di Ale («Procedi con gli
aggiornamenti subito»), con le nove zone ristrette dalla fonte tenute come prima e gli ostacoli del 6/11. L'AIP
completo non era consultabile da qui: le zone vietate di Fermo sono state confrontate con un estratto dell'AIP ENR 5.1
(cerchio di 0,5 NM), le altre modifiche restano da controllare come da scheda. Il programma è quello della 0.27.1.

- Spazi aerei: prima 692, dopo 702: 10 nuovi, 0 tolti, 4 modificati.
- Campi: prima 276, dopo 277 · 1 nuovi, 0 tolti, 9 modificati
- Radioassistenze: prima 53, dopo 53 · 0 nuovi, 0 tolti, 0 modificati
- Punti di riporto: prima 209, dopo 209 · 0 nuovi, 0 tolti, 0 modificati
- Ostacoli: prima 3885, dopo 3885 · 0 nuovi, 0 tolti, 0 modificati

## [0.27.1] - 2026-12-17 · commit b5df2e025ac51045e637e3826e8195b4e56dca29

Adattamento ai telefoni Android, segnalato da Ale: ingranaggio delle Impostazioni troppo sullo spigolo e finestra degli
aggiornamenti più alta dello schermo, con «Scarica e installa» sotto i tasti di Android. Verifica con il nuovo
`tools/shot_telefono.py`: 6 misure di telefono (340×600, 360×640, 360×780, 412×860, 780×360, 860×412) × 18 stati
(viste, finestre, menu, liste), controllando comandi fuori schermo, coperti, attaccati agli spigoli e pagine più larghe.
Prima: 223 comandi irraggiungibili e 292 coperti; ora nessuno. Prove: 270 test (2 nuovi), tutte le prove in Chrome
delle versioni precedenti.

- **Barre di sistema.** La pagina chiedeva di estendersi sotto barra di stato, fotocamera e barra dei tasti
  (`viewport-fit=cover`) senza poi tenerne conto: con le WebView recenti la barra in alto e i pulsanti in fondo
  finivano sotto. Ora Capacitor lascia la pagina nell'area libera; le due fasce hanno il colore della barra dell'app
  con icone chiare.
- **Finestra «Nuova versione».** Non è più alta dello schermo: le note scorrono, i pulsanti restano sempre in vista
  in fondo e «Scarica e installa» occupa tutta la larghezza. Le note mostrano il titolo di ogni novità (prima frasi
  tagliate a metà parola).
- **Barra in alto.** Sotto i 480 px il cuore «Sostieni AerIA» passa nelle Impostazioni (accanto a «Chiudi»); sotto i
  370 px l'icona dell'app lascia posto alle viste. L'ingranaggio resta ad almeno 14 px dal bordo anche a 340 px; prima
  a 360 px usciva dallo schermo.
- **Comandi della carta.** Se in colonna non ci stanno nell'altezza libera vanno su due colonne (telefono in verticale)
  o in una riga in basso a destra (in orizzontale): prima Nord e «Segui l'aereo» finivano sotto la striscia del volo,
  Annulla e Rilievo sotto lo schermo. Legenda e semaforo si spostano di conseguenza; la legenda non copre più il
  tasto «Rotta».
- **Telefono in orizzontale.** Profilo più basso (116 px) e chiuso all'avvio, strumenti e striscia del volo più
  compatti, suggerimento nascosto; il pannello degli avvisi non si apre più da solo (copriva Voce e Altro); il menu
  «Altro» non esce più sopra lo schermo; le liste di controllo scorrono fino a «Ricomincia la pagina».
- **Profilo chiuso.** La fascia passa da 30 a 40 px: il tasto «Profilo» (34 px) prima usciva sotto lo schermo.
- **Minimi personali e TAF salvato.** Il giorno del TAF («070500Z») si legge rispetto a quando il bollettino è stato
  scaricato, non ad «adesso»: una copia di qualche settimana prima non slitta più al mese dopo (trovato dalla prova
  `shot_novita.py`, che falliva già sulla 0.27.0).

## [0.27.0] - 2026-12-15 · commit 4c4a110edaf77aa1d92412f807d9360e5c826c31

Valutazione complessiva dell'app chiesta da Ale (rapporto nel progetto) e miglioramenti approvati: dati che non si
bloccano (M1), centri abitati (M2), banco di prova degli avvisi (M3), seconda barriera, risparmio in volo e comandi più
grandi (M4–M6). Durante il lavoro Ale ha segnalato che in volo **la posizione va e viene**; il banco di prova ha trovato
un difetto della voce. Prove: 257 test (23 nuovi), `tools/shot_027.py` (24 controlli), `tools/banco_avvisi.py`
(8 scenari), le prove in Chrome delle versioni precedenti.


### Salite, discese e scali (dal piano di volo vero del 15/12/2026)
Nati dal primo piano compilato davvero con AerIA (Celano – Carsoli – Rieti – Perugia – Foligno – Celano, P96 Golf),
ricalcolato a mano con strumenti indipendenti: il log dava 92 minuti contro 108, e i tre scali non si potevano scrivere.
- **Tempi e carburante con la salita.** Il tempo di ogni tratto ora comprende la salita (alla velocità di salita, col
  rateo dell'aereo) e la salita o discesa sul campo che il rilievo richiede; prima contava solo la crociera. Accanto al
  tempo il log dice quanta parte è salita. Foligno → Celano a 9500 ft: 43 minuti invece di 31 (a mano, col vento
  anche in salita: 41). Circuito, atterraggio e rullaggio restano fuori.
- **Scali.** Nella vista Pianifica ogni punto intermedio ha la casella «atterro qui» con i minuti di sosta. La rotta
  diventa più voli: a ogni scalo il profilo scende al circuito e a terra e riparte in salita; la quota minima del punto
  guarda solo il tratto che riparte (prima Perugia veniva alzata a 3400 ft come se fosse sorvolata); gli avvisi di
  salita e discesa sul campo valgono per ogni campo e ne dicono il nome; la sosta sposta gli orari, non il tempo di
  volo. Log e stampa mostrano decollo, atterraggio e sosta di ogni volo. Gli scali si salvano nel file del piano.
- **Tabella «Salite e discese»** nel piano di volo: per ogni volo fine salita, inizio discesa, salita o discesa sul
  campo, con la distanza dal decollo, quella all'arrivo e l'ora prevista.
- **Rampa di salita con la velocità vera.** La distanza percorsa salendo usa la velocità vera alla quota e non la
  indicata: la fine salita arriva un po' più avanti (a 6500 ft da Celano 7,9 NM invece di 7,4).
- **Stessi minuti ovunque.** L'elenco dei punti e le etichette dei tratti sulla carta mostrano i minuti del log (vento
  e salita compresi); prima davano una stima senza vento, diversa dal log.
- **Scali nel codice QR.** La rotta passata da tablet a tablet porta «atterro qui» e i minuti di sosta; una versione
  precedente che legge il codice apre la rotta con quel punto sorvolato.
- Limiti dichiarati: il vento non entra nella distanza di salita e di discesa; in volo la discesa guidata resta
  sull'ultimo campo; il rateo di salita non è corretto per il peso.
- Prove: 268 test (11 nuovi: `tests/scali.test.js`, scali nel codice QR, tessere del terreno); prova nel browser nuova
  `tools/shot_scali.py` (19 controlli) che riapre il giro del 15/12 (`tests/fixtures/giro-scali-2026-12-15.json`):
  15,4 – 14,3 – 27,9 – 8,5 – 42,9 minuti contro 15,5 – 14,4 – 28,4 – 8,5 – 41,2 del calcolo indipendente.

### Volumi 3D col pacchetto «Italia centrale» (due difetti trovati rifacendo le misure della 0.26.0)
La prova dei volumi (`tools/shot_026.py`) era stata fatta col solo pacchetto Marsica. Rifatta col pacchetto che sta
davvero sul tablet dava 23 controlli su 27. Due dei quattro erano difetti del programma, presenti anche nella 0.26.0:
- **Tetti AGL fermi al rilievo d'insieme.** Le tessere fini del terreno sono più grandi dell'area che le fa caricare,
  ma si rifacevano solo gli spazi dentro quell'area: gli altri della stessa tessera restavano disegnati sul rilievo
  d'insieme, più alto. Sui Sibillini e sulla Laga i tetti dei parchi e delle zone erano fino a 1900 ft troppo alti
  (95° percentile +246 ft). Ora si rifanno tutti gli spazi della tessera: 95° percentile +99 ft, massimo +714 ft
  (pendii ripidi tra un nodo e l'altro della maglia). Per gli stessi spazi si rileggono anche i limiti col rilievo
  fine. L'errore era dal lato prudente (volume disegnato più alto del vero); effetti sugli avvisi non misurati.
- **«Senza tetto» a FL 600.** Uno spazio con tetto a FL 600 doveva restare aperto in alto a 20.000 ft, ma col QNH
  1013 FL 600 vale 59.993 ft e sfuggiva alla soglia di 60.000: con «Spazi fino a: tutti» LI-R62/A Garigliano e
  LI-R62/B Fondi erano colonne alte 18 km. Ora conta il valore scritto.
- Gli altri due erano della prova: misurava anche gli spazi lontani, che il programma costruisce solo attorno al punto
  guardato, e si aspettava un solo spazio senza tetto. Ora misura i volumi costruiti e passa 27/27 con entrambi i
  pacchetti.

### GPS in volo
- **Servizio «GPS attivo».** Con Avvia GPS parte un servizio Android in primo piano, con la notifica «AerIA VFR: GPS
  attivo». Prima, con lo schermo spento o un'altra app davanti anche per un momento, Android dava all'app la posizione
  poche volte all'ora: in volo la posizione «andava e veniva» e la traccia aveva buchi. Android 13 e successivi
  chiedono il permesso per la notifica; senza, il servizio va lo stesso.
- **Traccia senza buchi.** Il modulo nativo tiene le posizioni delle ultime 6 ore: tornando all'app, quelle perse si
  aggiungono alla traccia (diradate come le altre, segnate «recuperate»).
- **Perché si interrompe.** Ogni pausa del GPS oltre 3 s è registrata con i satelliti prima e durante, se l'app era in
  primo piano e il calore del tablet. Impostazioni → Diagnosi la spiega (satelliti persi, app in secondo piano, tablet
  caldo) con il consiglio, e misura il ritardo con cui le posizioni arrivano al programma. La causa sul tablet di Ale
  non è ancora confermata: va letta nel rapporto dopo il prossimo volo.

### Avvisi
- **Difetto della voce (grave).** La memoria degli avvisi già detti valeva per tutto il volo e non si azzerava mai:
  per il terreno la chiave era una sola, quindi dopo i primi due avvisi gravi (a 60 e a 30 secondi) **ogni altro avviso
  grave di terreno dello stesso volo restava muto**, anche su un'altra montagna un'ora dopo. Trovato con il banco di
  prova: verso il Velino e poi il Sirente, nel secondo incontro l'avviso grave compariva 63 s prima ma a voce si
  sentiva solo un'attenzione 35 s prima. Ora un avviso si riarma quando sparisce (terreno e ostacoli dopo 30 s, spazi
  aerei dopo 5 minuti; `voiceStep` in alerts.js, con i test): nel secondo incontro la voce grave arriva 63 s prima.
- **Parole diverse per grave e attenzione.** Prima cambiava solo il tono: «Terreno tra 40 secondi. Sali subito.» contro
  «Attenzione terreno tra 2 minuti. Sali.» (anche per gli ostacoli).
- **Centri abitati** (SERA.5005 f)1)): sopra paesi e città 1000 ft sopra l'ostacolo più alto entro 600 m, salvo
  decollo e atterraggio. Avviso in pianificazione (tratto e quota da tenere) e in volo entro 60 s («Centro abitato tra
  30 secondi. Sali a 3400 piedi.»); per il VDS non avanzato «Aggiralo», perché la quota non è compatibile con il suo
  limite sul rilievo. Confini da OpenStreetMap (`tools/make_centri.py`, nel pacchetto Italia centrale): aree
  residenziali e commerciali più un cerchio attorno a ogni località, perché nei centri storici l'uso del suolo spesso
  non è mappato (il primo tentativo lasciava scoperto il centro di Roma e il controllo dello strumento lo ha scartato).
  Per gli edifici il programma aggiunge 100 ft al rilievo. Maschera dell'11/12/2026: 40.835 aree, 4,6 % delle celle del
  pacchetto, 119 kB; nella Marsica coperti Avezzano, Celano, Pescina, Trasacco, Luco, Magliano, Tagliacozzo,
  Ortucchio, Gioia, Collarmele, Aielli, Capistrello, e liberi la piana del Fucino, Velino, Sirente e l'altopiano delle
  Rocche. Quote minime calcolate: Avezzano 3430 ft, Pescina 3760 ft, Celano 4610 ft (paese sul pendio). Costo nullo
  sulla fluidità (ricalcolo della rotta e passo GPS invariati). Senza confini nel pacchetto un avviso lo dice. Le disposizioni nazionali per
  il VDS sul sorvolo dei centri abitati non sono nel programma: il riferimento scritto nel codice («DPR 133/2010 art.
  9») non era verificato ed è stato tolto.
- **Banco di prova degli avvisi** (`tools/banco_avvisi.py`): ripassa nell'app scenari inventati sul terreno e sugli
  spazi veri del pacchetto e, quando ci saranno, tracce GPX vere (in `tools/banco/`, fuori dal repository). Misura
  anticipo, avvisi mancati e fastidio con una verità calcolata senza il codice dell'app. Risultati: cresta del Velino
  attenzione 128 s e grave 63 s prima; salita che non basta 253/184 s; ATZ di L'Aquila e zona P249 dall'inizio della
  traccia (299 e 186 s); volo tranquillo Avezzano–Sulmona a 7500 ft nessun avviso di terreno con 60, 90 e 120 s di
  anticipo. Un primo «volo tranquillo» a 4000 ft nel Fucino dava avvisi di terreno: erano giusti (verso i bordi della
  piana c'è sempre un rilievo più alto entro 2 minuti).

### Dati aeronautici
- **Per categoria.** Un export troncato degli ostacoli bloccava anche spazi aerei e campi: dal 13/11 nessun dato è
  stato accettato e sui tablet il semaforo «Dati» è giallo dal 26/11 (ciclo AIRAC 2612). Ora una categoria con un calo
  anomalo resta quella di prima e le altre si propongono.
- **Scheda di revisione.** Una casella per modifica, la sezione dell'AIP dove controllarla, i valori prima e dopo
  (spostamento in metri, piste, frequenze). Le proposte vecchie non accettate si chiudono da sole.
- **Accettazione con un comando** (workflow «Accetta i dati aeronautici», con la data della proposta): copia i dati,
  pubblica una versione di soli dati e i tablet la ricevono con l'aggiornamento automatico. Rifiuta proposte vecchie,
  con un calo anomalo o confrontate con dati diversi da quelli di main.

### Fluidità, ergonomia, sicurezza informatica
- **Volo calmo:** dopo 10 s senza tocchi al massimo 15 disegni al secondo (misura: da 44 a 15); al primo tocco di nuovo
  pieni. Il GPS cambia una volta al secondo: si vede uguale, il tablet consuma e scalda meno. Il beneficio sulla
  batteria va misurato sul tablet.
- **Comandi della carta in volo da 52 × 52 px** sul tablet (erano 44 × 42). Sul telefono restano da 44: più grandi
  finivano sotto il menu «Altro» (trovato con il controllo di accessibilità).
- **Content-Security-Policy:** niente oggetti incorporati, riquadri e immagini da altri siti, moduli verso altri siti.
  Gli script non sono ristretti: sulle WebView vecchie Capacitor inserisce il suo codice nella pagina e una restrizione
  bloccherebbe l'app. Prova d'iniezione (nomi di spazi aerei e punti con HTML) fissa tra le prove: nessun effetto.
- Il pacchetto dati costruito da un ramo di prova va nel ramo «pacchetti-prova» e non tocca quello dei tablet.

## [0.26.0] - 2026-12-08 · commit 70055601e7fd2173e79ab3cec0ee71294f12bc41

Verifica dei volumi 3D degli spazi aerei chiesta da Ale (il tetto del parco del Velino «sembrava troppo basso rispetto
alle montagne») e le correzioni del riesame della 0.25.0 (R-01…R-08). La verifica è fatta con misure: un raggio
verticale su 5.259 punti interni di tutti gli spazi del pacchetto legge la quota disegnata e la confronta con quella
del dato. Prova automatica nuova: `tools/shot_026.py` (27 controlli); 11 test nuovi (tetto contro il terreno, voce dei
NOTAM, calo anomalo dei dati).

### Spazi aerei in 3D
- **Esito della misura:** la geometria era giusta (Monte Velino: tetto disegnato a terreno + 3.305 ft di mediana,
  contro i 3.300 ft AGL del dato). Era sbagliata la **lettura**: il cielo che segue il rilievo era quasi invisibile
  (trasparenza 0,09), mentre pareti, bordo ed etichetta si fermavano alla quota del terreno sul perimetro + 3.300 ft
  (da 6.220 a 10.390 ft). La vetta (8.077 ft) spuntava quindi sopra quello che sembrava il tetto, che in realtà lì
  sopra arriva a 11.030 ft.
- **Tetto sopra il terreno leggibile:** il cielo dei limiti AGL è più pieno (0,23) e porta una maglia di linee che
  segue il rilievo; l'etichetta sta sopra il punto più alto del tetto. Lo scarto dal valore esatto è quello della
  risoluzione del rilievo: mediana 0 ft, 90 % dei punti entro ±150 ft. Avvisi e controlli usano sempre il valore esatto.
- **Niente tetti finti:** uno spazio che continua sopra la quota «Spazi fino a» era chiuso da un cielo pieno con il
  bordo marcato proprio a quella quota (8 spazi con l'impostazione di partenza: TMA Roma Z2 e Z11, Pescara CTR Z2, Z3
  e Z5, LI-R314 Sabina, LI-R47 Rieti, L'Aquila-Coppito). Ora è aperto in alto e le pareti sfumano; il tetto vero resta
  scritto nell'etichetta. Gli spazi senza limite superiore (nelle fonti: UNL, FL 999, 99.999 ft…) si disegnano fino a
  20.000 ft, aperti: con «Spazi fino a: tutti» il laser di L'Aquila-Coppito era una colonna alta 30 km. In 2D non
  cambia nulla.
- **Bordo del pacchetto:** sul bordo esatto dei dati del terreno la quota non si leggeva e il tetto AGL crollava (Le
  Marane: fino a 2.765 ft più basso). Ora si legge il terreno appena dentro il bordo.
- **Aree protette con il tetto scritto in AMSL ma più basso del terreno:** la regola prudente che lo legge come AGL
  valeva solo se il terreno era più alto in tutti i punti. Per parchi e zone di sorvolo ora basta il 5 % dell'area
  (Bosco Faito, Gole del Fiume Melfa, Lago di Posta Fibreno): prima il volume spariva sotto i rilievi, nella carta e
  nei controlli. Restano segnalati come «limite incerto», da controllare sulla carta ufficiale. CTR, TMA e zone
  regolamentate non si toccano mai: un monte che supera il loro tetto è un fatto, non un errore del dato.
- Con «Spazi fino a: tutti» i 31 tetti in quota assoluta e tutti i fondi sono disegnati alla quota del dato (scarto 0 ft).
  Costo: ricostruzione degli spazi 306 ms contro 331 ms della 0.25.0, stessi triangoli.

### Correzioni del riesame
- **Dati openAIP (R-01):** un aggiornamento settimanale che perde oltre il 10 % di una categoria (almeno 5 elementi)
  non si propone più: si scarta e apre una segnalazione «SCARTATI, calo anomalo». Il 4/12/2026 gli ostacoli erano scesi
  da 3.885 a 800 (−79 %) per un export troncato alla fonte: accettandolo sarebbero spariti 92 ostacoli da 100 m in su.
- **Voce dei NOTAM (R-02):** in volo la voce dice «NOTAM, zona temporanea, tra 1 minuto» e non più il codice
  («X9901/26») letto carattere per carattere. Sullo schermo il codice resta.
- **Memoria del dispositivo (R-03):** un bollettino oltre 1 milione di caratteri si legge ma non si salva, e il
  riepilogo lo dice; se la memoria è piena, traccia e diario lo dicono una volta, invece di tacere.
- **Menu «Altro» e barra di volo (R-07):** ogni pulsante ha la sua icona (Avvia GPS, Simula, Scia, Rivedi, GPX).
- **Documenti (R-04):** README aggiornato (NOTAM, QR, taratura, aggiornamento dei dati, sicurezza); guida: come
  leggere i volumi in 3D.
- **Repository (R-08):** tolto dal repository il PDF di prova `tools/piano.pdf`, che le prove riscrivono a ogni giro.

### Ancora aperto
- R-05: la segnalazione riservata delle vulnerabilità e gli avvisi di sicurezza sulle dipendenze si accendono solo
  dalle impostazioni del repository su GitHub (Settings → Advanced Security), con l'account di Ale. Finché non sono
  accesi, il pulsante «Report a vulnerability» indicato in SECURITY.md non c'è. Resta anche da togliere il ramo
  `cm-audit-0.25.0`.
- Prova in volo sul tablet e prova del lettore NOTAM con un bollettino ENAV vero.
- R-06: inquadramento legale del programma (direttiva UE 2024/2853 sulla responsabilità per danno da prodotti
  difettosi, che vale per i prodotti immessi sul mercato o messi in servizio dopo l'8/12/2026, software compreso): è una decisione di Ale con un legale, non del codice.
- Dati openAIP delle segnalazioni aperte: da confrontare con l'AIP prima di accettarli.

## [0.25.0] - 2026-12-06 · commit 0e96ed664cc7c3ac60612ddd868204f148cbe2d2

Audit complessivo del Consulente Multidisciplinare (rapporto nel progetto: «Audit CM 0.24.0») e le quattro proposte
approvate da Ale: bollettino NOTAM, taratura della quota a terra, rotta con codice QR, barra di volo a 4 azioni.
Prove automatiche nuove: `tools/shot_025.py` (45 controlli, anche con fotocamera finta e telefono) e 28 test (NOTAM,
codice QR, taratura, bollettino). Validata il 6/12/2026 con prove di rottura: i difetti trovati sono corretti qui
sotto («Validazione»).

### Novità
- **NOTAM dal bollettino ENAV:** il bollettino (PIB) scaricato da ENAV Self Briefing si **condivide con AerIA** da
  un'altra app (PDF o testo) o si apre nella nuova sezione «NOTAM» di «Pianifica». Il codice a regole legge ogni NOTAM
  nel formato ICAO (riga Q, B), C), F), G)). Zone e avvisi diventano aree sulla carta, nel profilo, nei controlli della
  rotta e negli avvisi in volo, nel giorno del volo. Prudenza: l'area è il cerchio della riga Q, di solito più grande
  della zona vera; l'orario D) non si interpreta (vale tutto il periodo B)–C)); i NOTAM su tutta la FIR e quelli che il
  programma non legge restano in cima all'elenco, da leggere a mano. NOTAM di pista e campo di partenza e arrivo, e
  quelli senza area nella zona della rotta (per esempio una ATZ temporanea), in «Pronto al volo». Oltre 2 ore dal
  caricamento, o per un altro giorno, il bollettino va rifatto. Nessuna fonte non ufficiale. **Da provare con un
  bollettino vero:** il lettore segue il formato ICAO; l'impaginazione del PDF di ENAV non è stata ancora verificata.
- **Taratura della quota a terra:** fermo sul campo, la quota GPS si confronta con l'elevazione del campo per almeno
  15 secondi. Lo scarto misurato compare nel semaforo («Quota: tarata +40 ft») e allarga il margine degli avvisi; la
  quota mostrata non si corregge (l'errore del GPS cambia nel tempo). Oltre 250 ft: quota GPS non affidabile.
- **Rotta con codice QR:** «Passa rotta» la mostra in un codice (fino a 40 punti, quote e crociera, somma di controllo
  CRC-32); sull'altro tablet «Ricevi rotta» la legge con la fotocamera o da una foto, senza rete. Si usa solo dopo la
  conferma, mai in volo, e si annulla con «Annulla». Permesso della fotocamera chiesto da Android al primo uso.
- **Barra di volo a 4 azioni + «Altro»:** Emergenza, Avvia GPS, Campi, Voce, pulsanti alti 52 px; Simula, Tempi,
  Liste, Scia, Rivedi e GPX nel menu «Altro» (pallino se dentro c'è qualcosa di acceso; si chiude con Esc o «indietro»).
  Emergenza col bordo rosso a riposo, piena solo quando è attiva. In simulazione il pulsante principale dice «Ferma sim.».
- **Rilievo colorato dove serve:** in volo rosso e giallo compaiono in un settore davanti all'aereo (5 minuti di
  volo, da 5 a 20 km, circa 31° per parte) e in un disco di 3 km tutto attorno, cioè lo spazio di una virata; il giallo
  è a righe. La montagna non è più «tutta rossa». Gli avvisi di terreno a testo e voce non cambiano.

### Validazione (6/12/2026): difetti trovati con le prove di rottura e corretti
- **NOTAM, limiti verticali:** con F) e G) scritti attaccati al valore («F)GND G)300M AGL») il limite inferiore prendeva
  quello superiore, e una coda di pagina dopo G) poteva cambiare il limite superiore: un avviso poteva mancare. Ora F)
  e G) valgono solo nelle forme previste; altrimenti si usano i livelli della riga Q, più larghi.
- **NOTAM, testo:** un elenco «A) … B) …» dentro il testo E) lo troncava; i riferimenti ad altri NOTAM lo spezzavano;
  un NOTAM senza riga Q in mezzo agli altri spariva. Ora il testo resta intero e il NOTAM senza riga Q va tra quelli da
  leggere a mano. L'elenco mostra sempre il testo completo.
- **NOTAM con date non leggibili** (WIE, UFN, date rovesciate): restava fuori dalla carta. Ora vale sempre e l'area c'è.
- **NOTAM in volo:** col piano per un altro giorno e il volo oggi restavano sulla carta i NOTAM della data del piano.
  Ora in volo col GPS valgono quelli di oggi (come le regole del giorno dalla 0.24.0), anche dopo mezzanotte.
- **NOTAM, nome:** carta, avvisi e voce dicono di che cosa si tratta («NOTAM X1234/26 paracadutisti»).
- **«Pronto al volo»:** con NOTAM non letti dal programma la riga NOTAM non è più verde.
- **Liste di controllo (difetto presente fino alla 0.24.0):** toccando una voce mentre le pagine scorrevano (salto,
  sfoglio, passaggio automatico) la spunta poteva finire su una voce di un'altra pagina. Ora vale la riga toccata.
- **Rilievo colorato:** il primo cono (17° per parte, 1 km ai lati) non mostrava il rilievo ai lati prima di una
  virata. Aggiunto il disco di 3 km e allargato il settore.
- **Taratura della quota:** restava quella della sessione precedente dopo «Ferma»; dopo uno scalo non si rifaceva.
  Ora si azzera a fine volo e si misura di nuovo dopo ogni atterraggio.
- **Telefono:** «Emergenza» e «Avvia GPS» erano tagliati nella barra di volo. Ora icona sopra e scritta intera.
- **Accessibilità:** il controllo fatto il 3/12 era senza rotta; con una rotta restavano due errori già presenti nella
  0.24.0 («N punti da controllare» con contrasto 4,2:1; pannello degli avvisi non raggiungibile da tastiera) e due
  nuovi nel menu «Altro». Corretti: 0 violazioni WCAG 2.2 AA (axe-core) in Pianifica, Volo, menu, finestra QR, telefono.
- **Condivisione del bollettino:** il file si legge fuori dal filo principale (un file in rete non blocca l'app); in
  «Volo» non apre più il pannello di pianificazione. Storia delle rotte azzerata a fine volo.

### Librerie nuove (caricate solo quando servono)
- qrcode-generator 1.5.2 (MIT), jsQR 1.4.0 (Apache 2.0), PDF.js 4.10.38 (Apache 2.0): `docs/terze-parti.md`.

### Sicurezza
- **APK di rilascio al posto di quello di prova:** fino alla 0.24.0 si distribuiva la compilazione «debug», che lascia
  ispezionare la WebView e leggere i dati dell'app collegando il tablet a un computer via USB. Ora si distribuisce la
  compilazione di rilascio, con la stessa chiave e lo stesso identificativo: si installa sopra le versioni precedenti
  senza perdere piani, profili e liste. Il workflow controlla che l'APK non sia ispezionabile.
- **Aggiornamento automatico più stretto:** si accettano solo APK allegati ai rilasci di fringuello79 su GitHub (prima
  bastava un indirizzo qualsiasi di github.com) e solo con impronta SHA-256 pubblicata, sia nella pagina sia nel modulo
  Android. Prova automatica nuova.
- **Segnalazione delle vulnerabilità:** nuovo `SECURITY.md` con il modo riservato di segnalarle.

### Accessibilità
- Schede del pannello destro (Avvisi, Meteo, Spazio): il pulsante di chiusura stava dentro l'elenco delle schede, errore
  segnalato come critico dal controllo automatico WCAG (axe-core). Ora le schede hanno un elenco proprio.

### Dati e manutenzione
- **Pacchetto dati mensile:** il 3/12/2026 è fallito perché entrambi i server Overpass rispondevano 504. Aggiunta una
  terza istanza pubblica (Private.coffee), ammessa per qualsiasi progetto.
- **README** fermo alla 0.22.0 e a «169 test»: corretto, e il controllo della versione (`tools/rilascio.mjs
  --controlla`) ora verifica anche il README.
- Commento superato nel modulo degli aggiornamenti («il codice resta privato»): il repository è pubblico.

## [0.24.0] - 2026-12-02 · commit ef872527986365398eacbc02c087facd3fbd6a03

Revisione critica del programma: prima con l'occhio di un pilota esperto (visualizzazione, risposta, intuitività,
stile), poi con quello di un programmatore (prove di rottura, file guasti, dati salvati rovinati, casi limite). Le
correzioni sotto sono verificate con prove automatiche nuove (`tools/shot_024.py`, 18 controlli) oltre a tutte quelle
precedenti.

### Correzioni gravi
- **Avvio bloccato da dati salvati guasti:** se le preferenze nel dispositivo valevano `null` (file scritto a metà,
  versione diversa) l'app non partiva. Ora preferenze, liste di controllo, diario e traccia si leggono controllando il
  tipo: un dato guasto si ignora e l'app parte.
- **Tasto «indietro» di Android:** chiudeva l'app, anche in volo. Ora chiude la finestra aperta (guida, dettaglio del
  semaforo, colonna d'aria, impostazioni, liste, selezione, pannello sul telefono); in volo chiede una seconda pressione
  entro 3 secondi; altrimenti mette l'app in secondo piano senza chiuderla, così rotta e volo restano dove sono.
- **Carta non centrata nello spazio libero in «Volo» e sul telefono:** i margini dei pannelli scritti in CSS come
  `calc()` o `min()` venivano letti come 0. Ora si misurano in pixel: in volo l'aereo (2D) e il punto 4 km avanti (3D)
  stanno al centro della parte di carta visibile sopra barra e profilo, come previsto.
- **Fascia vuota in cima alla carta in «Volo»:** con barra e profilo opachi in basso Chrome scartava, per un errore
  di conteggio capovolto, una fascia della carta alta quanto loro, ma in alto (in 3D sembrava cielo, in 2D era vuota).
  Barra e profilo ora sono opachi al 99,5 %: a occhio identici, e la carta è disegnata tutta.
- **Regole del giorno in volo:** con il GPS o uno strumento esterno valgono la data di oggi (limite VDS dei festivi,
  luce), anche se la data del piano è un'altra o l'app è rimasta aperta dalla sera prima. In simulazione resta la data
  del piano.

### Correzioni
- **Quota di crociera** fuori misura (negativa, oltre 30.000 ft) riportata nei limiti, anche nel campo.
- **File guasti:** piano di volo, GPX e spazi aerei danneggiati danno un messaggio in italiano con il nome del file
  invece di errori tecnici in inglese; piani con coordinate impossibili o meno di due punti rifiutati; parti accessorie
  guaste (aereo, impostazioni, quota) scartate senza perdere la rotta.
- **Nome della rotta nel GPX:** era « - » senza partenza e arrivo; ora «Partenza – Arrivo» o primo e ultimo punto.
- **Semaforo in simulazione:** al primo istante diceva «Posizione spenta».
- **Rotta aperta da file inquadrata tutta;** l'inquadratura in 3D verifica sullo schermo che ogni punto stia
  nell'area libera (in prospettiva i punti vicini apparivano più larghi e uno poteva restare fuori).

### Visualizzazione e uso
- **Telefono:** entrando in «Volo» il pannello degli avvisi non copre più tutta la carta (si apre col fumetto); i
  messaggi brevi compaiono in basso sulla carta invece di aprire il pannello; il semaforo mostra pallino e nome (lo
  stato scritto solo per le voci rosse); semaforo, avviso grande e comandi della carta stanno sotto la barra strumenti, che
  sul telefono è su due righe (prima la coprivano).
- **Esc** chiude la finestra più in alto, una per volta; dentro un campo esce dal campo.
- **In volo il riepilogo del piano** scende sotto gli avvisi del momento e si riduce a una riga («Piano: …»).
- **Interruttori della barra di volo** (Scia, Campi, Ferma sim.) accesi con tinta leggera e barra sotto: non si
  confondono più con l'azione principale piena («Avvia GPS»).
- **Etichetta dei limiti** di uno spazio vicino non più doppia quando il nome dello spazio è già lì accanto (spazi
  piccoli come LI-P247).
- **Rilievo colorato in volo** un po' meno coprente (rosso 66 %, giallo 56 %): si leggono meglio rilievo, strade e nomi.
- **Colonna d'aria** non più sopra i comandi della carta; **emergenza**: «Annulla diretto» invece di «Annulla».
- **Profilo vuoto** con un suolo stilizzato e due righe al centro invece di un'area bianca con una riga in alto.

## [0.23.2] - 2026-11-22 · commit 386172e82820e16f87f9582459304047b4d7ae65

Dal primo rapporto di diagnosi del tablet di prova (Lenovo TB125FU, Mali-G52, Android 13): ricevitore GPS presente,
28 satelliti visti e nessuno usato dopo oltre due minuti; carta a 30 fotogrammi al secondo con picchi di 83 ms;
passo di volo di 83 ms di mediana.

### GPS
- Il modulo nativo riporta anche la **forza del segnale** dei satelliti (C/N0: quanti sopra 25 dB-Hz, il più forte) e
  quanti hanno già i dati dell'orbita (da Android 8).
- Diagnosi più precisa quando la posizione non arriva: con molti satelliti visti ma deboli dice «segnale troppo debole»
  (al chiuso, vicino a una finestra); con segnali forti spiega che il GPS sta scaricando i dati delle orbite e che la
  prima volta può servire fino a 10–15 minuti. Prima diceva «pochi satelliti» anche con 28 satelliti visti.

### Fluidità
- **Passo di volo spezzato:** subito solo avvisi, voce, aereo e caselle; evidenziazione degli spazi, scia, planata,
  campi vicini, emergenza, limiti sul bordo, elenco degli avvisi, profilo davanti, tempi nei fotogrammi successivi, uno
  per fotogramma. Con CPU rallentata 6 volte: mediana da 81 a 47 ms, 95 % da 152 a 83 ms, massimo da 266 a 88 ms.
- **Qualità grafica automatica con obiettivo più alto:** scende di un gradino se la mediana dei fotogrammi supera 28 ms
  (prima 40) e risale solo sotto 14 ms (prima 19). I dispositivi con 4 GB di memoria partono da un gradino medio. Sul
  tablet di prova la qualità era salita al massimo (risoluzione 1,5) e la carta andava a 30 fotogrammi al secondo.

## [0.23.1] - 2026-11-22 · commit cd51634915078b5942ef6ff87915a6c04c67f94b

Dalla prova sul tablet di Ale: la posizione compariva un attimo e poi restava «persa», e il programma andava a
scatti. Correzioni misurate con la CPU rallentata 6 volte (come un tablet di fascia media).

### GPS
- **Posizione dal ricevitore GPS del tablet** con un modulo nativo (`PosizionePlugin.java`) invece che dalla WebView:
  una posizione al secondo, satelliti visti e usati, permessi, presenza del ricevitore. La posizione dalla rete arriva
  solo come ripiego, segnata «dalla rete». Nella pagina web resta la posizione del browser.
- **Il programma dice perché la posizione manca** (`gpsdiag.js`, con test): permesso solo «approssimativo» (Android dà
  allora una posizione ogni pochi minuti), permesso negato, tablet senza ricevitore GPS, posizione di Android spenta,
  in attesa dei satelliti (dopo un minuto con pochi satelliti: «serve il cielo libero»). Nel semaforo e nell'avviso
  grande, con il pulsante per aprire le impostazioni giuste.
- Prima della prima posizione si legge «In attesa della prima posizione», non «persa»; la voce non dice «persa» se una
  posizione non c'è mai stata.
- La richiesta di posizione della WebView non si riavvia più ogni 30 s senza posizione (ogni riavvio poteva far
  ripartire da capo la ricerca dei satelliti): si riavvia solo se resta muta, senza posizioni né errori, per 90 s.

### Fluidità
- **Terreno che arriva durante il volo o spostando la carta:** si rifanno solo gli spazi aerei sopra l'area nuova, e il
  resto si ridisegna a pezzi, un lavoro per fotogramma. Prima si ricalcolava tutto in un colpo: il blocco più lungo in
  volo simulato passa da 4,6 s a 1,3 s (CPU rallentata 6 volte). Le aree arrivate insieme si sommano (prima valeva solo
  l'ultima).
- **Spazi aerei:** le maglie condivise si costruiscono solo quando cambia ciò che è in vista; quando cambia soltanto
  l'evidenziazione (spazi davanti, vicini, dentro) si riscrive la trasparenza e si disegnano a parte solo quelli
  evidenziati.
- **Profilo davanti all'aereo:** dentro o fuori dagli spazi calcolato una volta lungo la linea (`insideAlong`, provato
  contro il calcolo punto per punto su 24 200 punti) e solo per gli spazi entro 10,5 NM: da 809 a 260 ms nella prova.
- **Previsione a 5 minuti:** solo gli spazi raggiungibili nel tempo della previsione (stesso risultato, meno lavoro).

### Diagnosi
- **Impostazioni → «Diagnosi (GPS e fluidità)»:** un rapporto da copiare con modello del tablet, versione di Android e
  della WebView, scheda grafica, qualità grafica, tempi dei fotogrammi e del passo di volo, attività lunghe, stato
  completo del GPS e diagnosi. Nessuna posizione nel testo.
- Prova automatica del GPS nativo e della diagnosi con un modulo finto: `tools/shot_gps.py`.

## [0.23.0] - 2026-11-20 · commit 84f0eb40a2fb233c804c0be0a78863b4c0dcdb94

Avvisi in volo più precisi e meno invadenti, discesa guidata, quote sicure. Regole nuove in `alerts.js` e
`descent.js`, con test a valori calcolati a parte; prove in Chrome in `tools/shot_023.py`.

### Spazi aerei in volo
- **Evidenza per quota:** si evidenziano gli spazi entro 5 NM e a meno di 1000 ft dalla quota dell'aereo (escono oltre
  6 NM o 1300 ft, così ai margini non lampeggiano); gli altri si attenuano. I limiti verticali sono scritti sul bordo
  più vicino all'aereo, anche nella carta 2D.
- **«Vicino»:** entro 2 NM dal bordo, con la quota dentro i limiti (o entro l'incertezza della quota), compare l'avviso
  con distanza, lato rispetto alla traccia, limiti, che cosa serve e frequenza; la voce lo dice una volta per volo.
  Per «Davanti» resta la previsione a 5 minuti.
- **Dentro uno spazio:** fra quanto se ne esce proseguendo diritto alla quota attuale.

### Terreno e avvisi
- **Avvisi di terreno regolabili** (Impostazioni → «Avvisi in volo»): margine (automatico 300 ft, 150 ft per il VDS non
  avanzato; oppure 150, 300, 500, 1000 ft), anticipo dell'avviso di attenzione (60, 90, 120 s) e «solo gravi».
  Il grave resta entro 60 s.
- **«Cinquecento»:** scendendo a 500 ft sopra il campo d'arrivo, entro 5 NM, la voce lo annuncia una volta (si riarma
  risalendo oltre 600 ft).
- **Tocco sull'avviso grande = conferma:** sparisce per 30 s e la voce non lo ripete; torna se cambia o peggiora.
  L'avviso «Posizione non aggiornata» si nasconde per un minuto.
- **GPS perso:** punto interrogativo rosso lampeggiante sull'aereo, niente vettore della traccia, rilievo non colorato
  (il colore senza posizione direbbe il falso). Il rilievo non si colora nemmeno senza quota.
- Voce del limite VDS: i piedi da scendere si arrotondano per eccesso (con 44 ft di troppo diceva «Scendi di 0 piedi»).
- L'avviso grande sta al centro della carta visibile e non finisce più sotto il pannello di destra.

### Discesa e quote
- **Discesa guidata verso il campo d'arrivo** (ultimo punto della rotta o «Diretto» su un campo): punto d'inizio
  discesa per arrivare alla quota di circuito sopra il campo con il rateo del profilo dell'aereo, lungo la rotta che
  resta. Casella «Discesa per l'arrivo» (prima: fra quanto si inizia; dopo: sul profilo, sopra o sotto) e voce
  «Inizio discesa tra un minuto» e «Inizia la discesa». Tace se un tratto più avanti chiede di salire.
- **«Rateo per l'arrivo»** con lo stesso obiettivo e la distanza lungo la rotta (prima in linea retta e sempre +1000 ft);
  rosso se serve più di una volta e mezza il rateo pianificato. Anche «All'arrivo» e l'autonomia contano la rotta che
  resta.
- **Caselle «Quota sicura qui»** (1000 ft sopra il rilievo e gli ostacoli più alti entro 5 km) e **«Quota sicura sulla
  rotta»** (il minimo più alto dei tratti che restano, come in pianificazione).
- **«Sopra il terreno» onesto:** con l'incertezza della quota scritta accanto; «incerto» quando l'incertezza è almeno
  metà dell'altezza.

### Altro
- **Campi vicini filtrati per pista minima** (qualsiasi, 300 … 1000 m) e lunghezza della pista in ogni riga; i campi
  senza lunghezza nei dati restano, segnati «pista non nota».
- **Colonna d'aria in volo:** rotta magnetica, distanza e tempo dall'aereo al punto toccato.
- Caselle degli strumenti: il testo intero compare anche come suggerimento (per i valori lunghi).

## [0.22.0] - 2026-11-20 · commit 42be5d8b7ca1c3e5acdd5cfc177c604a840f4d7e

Collaudo critico della 0.21.0 e studio dei navigatori di riferimento: correzioni di sicurezza e fluidità, più funzioni
nuove. Ogni correzione è stata riprodotta prima e verificata dopo (test automatici e prove in Chrome).

### Sicurezza in volo
- **Il GPS non si spegne più da solo.** Prima un solo «timeout» (20 s senza posizione, frequente col tablet sotto il
  parabrezza) fermava tutta la navigazione. Ora solo il permesso negato ferma il GPS; altrimenti il programma resta in
  ascolto e, se dopo 30 s non arriva nulla, riavvia la richiesta.
- **Posizione vecchia sempre dichiarata.** Dopo 3 s senza posizione gli strumenti diventano grigi; dopo 10 s compare
  «Posizione non aggiornata da N s», gli avvisi previsti si sospendono (prima restavano fermi e sembravano attuali) e la
  voce lo dice. Un GPS esterno che manda frasi «non valide» non ripresenta più la vecchia posizione come nuova.
- **Semaforo di integrità** in vista Volo: posizione (età e precisione), quota (fonte e precisione), dati (ciclo AIRAC,
  terreno dettagliato presente), tablet (batteria, orologio confrontato col GPS). Verde, giallo, rosso; tocco = dettaglio.
- **GPS esterno muto:** si passa da soli al GPS del tablet e si torna all'esterno appena riprende.
- **Prossimo punto corretto su ogni rotta.** Il tratto attivo ora ha memoria: sulle rotte a U e di andata e ritorno il
  programma indicava un punto già passato e non calcolava il fuori rotta. Passaggio al tratto successivo entro 0,5 NM,
  oltre la bisettrice della virata o già allineati sul tratto nuovo (anche con la virata anticipata). Tocco su una casella
  degli strumenti: «Tratto precedente» e «Tratto successivo».
- **Spazi aerei con limiti dubbi sempre nei controlli.** 46 spazi (tra cui la zona regolamentata LI-R319 Rieti e una zona
  proibita) avevano nella fonte il tetto sotto il terreno ed erano esclusi da disegno e avvisi. Ora il tetto si legge, per
  prudenza, sopra il terreno: si vedono, danno avvisi e sono segnati «limite incerto».
- **Quote dei punti che seguono la crociera.** Scrivendo la crociera cifra per cifra il programma alzava i punti alle
  quote intermedie e li lasciava lì (crociera 5500, primi tratti a 2700 ft). Ora un punto alzato al minimo torna a
  seguire la crociera: la quota è sempre la più alta tra crociera e minimo del tratto.
- **Livelli di volo con la formula ISA esatta** al posto dei 27 ft/hPa fissi (errore fino a 55 ft a FL 105 con QNH alti),
  anche per l'altitudine di pressione degli strumenti esterni, il traffico e la velocità vera.
- **Data locale** al posto di quella UTC (tra mezzanotte e l'una il programma proponeva il giorno prima); «Luce
  restante» in volo calcolata sul giorno vero, non sul campo «Data».
- GPS esterno: una frase GGA senza quota non vale più «0 ft» (falso allarme di terreno).

### Avvisi
- **Avvisi sonori e a voce nell'app Android.** La WebView di Android non ha la sintesi vocale del web: fino alla 0.21.0
  l'app restava muta. Ora usa la voce di Android (serve la voce italiana installata). Un avviso grave suona due toni,
  interrompe le frasi in corso e parla subito; con «Voce» acceso si sente una prova.
- **Orizzonti del terreno e degli ostacoli:** grave entro 60 s, attenzione entro 120 s, oltre nulla (prima 5 minuti in
  linea retta: troppi falsi allarmi in valle). La previsione segue la virata in corso. Gli spazi aerei restano a 5 minuti.
- **Un solo avviso principale**, per priorità: terreno e ostacoli, limite VDS, spazi aerei.
- **«Ho l'autorizzazione» / «In contatto»** su uno spazio aereo in volo: niente più voce né banda rossa per quello
  spazio in questo volo; l'avviso resta in elenco.

### Fluidità
- **Spazi aerei senza ricostruzioni:** la geometria di ogni spazio si calcola una volta. In volo i blocchi più lunghi
  passano da 470 a 135 ms (su computer), il 95 % dei passi da 388 a 88 ms; un tocco sulla carta non ricostruisce più
  tutto (da circa 0,4 s a pochi millisecondi).
- **Campi numerici** (crociera, QNH): si ricalcola alla conferma o dopo 0,8 s di pausa, non a ogni cifra (scrivere
  «4500» bloccava l'app 3,1 s, ora circa 1 s una volta sola).

### Novità
- **Liste di controllo a pagine:** una sezione per pagina (anche i sottotitoli, per esempio «Controlli motore» e
  «Controlli esterni»), mai l'inizio della sezione dopo. Si sfogliano di lato col dito o con le frecce; la barra delle
  pagine mostra le sezioni complete; a pagina completata si passa da soli alla successiva.
- **Consigliere di quota** («Scegli la quota di crociera…»): per ogni quota terreno, limite VDS, spazi aerei da
  chiamare o evitare, tempo, carburante, vento e livello semicircolare VFR; ★ = quota suggerita; un tocco la applica.
- **Pronto al volo?** (tocco sul semaforo, a terra): terreno della rotta presente senza rete, problemi della rotta,
  carburante, peso, meteo, NOTAM, voce.
- **Fondovalle nel profilo:** il terreno più basso entro 1 NM dalla rotta (linea verde), per vedere le vie di fuga in
  montagna.
- **Colonna d'aria in scala:** quota che cresce verso l'alto, fasce numerate con nome e limiti alla loro quota, elenco
  nello stesso ordine (dall'alto in basso). In volo la finestra si chiude da sola dopo 30 s, salvo «Tieni aperta».
- **Carta di volo:** torna da sola sull'aereo dopo 30 s senza tocchi.

### Interfaccia
- Tempi senza ambiguità: «24 min», «1 h 05», «4′30″» (prima «0:24» e «11:10» si confondevano).
- Virgola decimale negli avvisi e nelle distanze.
- Bersagli tattili più grandi (caselle 22 px, pulsanti da 40–48 px, «già in volo» non più di 13 px).
- Barra in alto intera anche col tablet in verticale e sul telefono; «Prototipo» sempre visibile.
- Etichette della carta e del profilo che non si sovrappongono (resta la più importante).
- «Sali sul campo» solo quando la partenza è un campo; altrimenti «sopra il punto di partenza».

## [0.21.0] - 2026-11-08 · commit ae567db531fd7361fa2ecd71a4382f8577af3eed

### Sostegno
- **Cuore «Sostieni AerIA»** nella barra in alto, a destra dell'ingranaggio: apre una finestra con il grazie volontario
  via PayPal e la pagina del progetto su GitHub (anche per una stella). «Diventa sponsor» (GitHub Sponsors) compare solo
  quando il profilo sponsor sarà attivo. Si apre solo a richiesta; il programma funziona allo stesso modo per tutti.
  Resta anche la voce «Un caffè per AerIA» in fondo alle Impostazioni.

## [0.20.1] - 2026-11-08 · commit 5812d0b40809a90ce31123ba381b169115cb7cf5

- Tutela della paternità del programma (© fringuello79, tutti i diritti riservati, vedi COPYRIGHT.md); icone ricompresse.

## [0.20.0] - 2026-11-08 · commit 044b9c6be8278fb53dc724bdcac52fb60efed0a0

Pronto per il repository pubblico.

### Sicurezza
- **Nuova chiave di firma privata**, fuori dal repository (segreti di GitHub); ritirata la chiave di prova pubblica
  con cui chiunque, a repository pubblico, avrebbe potuto firmare un falso aggiornamento di AerIA. Il workflow controlla
  l'impronta di ogni APK prima di pubblicarlo. **Una sola volta**: sui tablet con la 0.19.x disinstallare e installare
  la 0.20.0 (prima esportare i piani che servono).

### Sostegno
- Voce discreta **«Un caffè per AerIA»** in fondo alle Impostazioni, chiusa: un grazie volontario via PayPal, senza
  obblighi; il programma funziona allo stesso modo per tutti.

### Documenti
- Tolto il documento di visione con il confronto con altri programmi; tolti riferimenti a servizi non usati.

## [0.19.1] - 2026-11-08
Correzioni dopo la prova di Ale della 0.19.0.

### Volo
- **Carta libera in volo**: se ruoti, sposti o ingrandisci la carta col dito, resta dove l'hai portata anche quando
  arrivano nuove posizioni GPS (prima tornava subito sulla prua). Un tocco senza movimento non la sgancia.
- **Pulsante col mirino** sotto la bussola (solo in «Volo»): arancio quando la carta è libera; toccandolo la carta
  torna sull'aereo con la prua in alto, alla distanza scelta col dito. Entrando in «Volo» la carta segue l'aereo.

### Spazi aerei in 3D
- **Limiti sopra il terreno (AGL) che seguono il rilievo**: la superficie di un limite AGL (per esempio i parchi
  «SFC–3300 ft AGL») ora è calcolata punto per punto anche all'interno dello spazio, non solo sul bordo. Prima era
  piatta alla quota del bordo + 3300 ft e le cime interne la bucavano: la Riserva del Monte Velino stava sotto la
  vetta. Non era l'esagerazione verticale, che vale uguale per terreno e spazi (il profilo lo mostrava giusto perché
  usa il terreno sotto la rotta).
- Il tetto si taglia a «Spazi fino a» solo se è in quota assoluta (MSL o FL), mai se è AGL.
- Spazi un poco più visibili (pareti e cielo più marcati); verde dei parchi più acceso, distinto dal terreno.

### Meteo
- Colonne di pioggia prevista dal terreno vero del punto (il modello meteo ha un rilievo più liscio). Nubi, METAR e
  SIGMET erano già in quota sul livello del mare, con la stessa scala verticale del terreno.

### Altro
- Prova automatica tools/shot_0191.py.

## [0.19.0] - 2026-11-08
Terreno 3D a tessere, partenza e arrivo a terra, ordine dei punti, spazi aerei alti nascosti (indicazioni di Ale).

### Carta 3D
- **Terreno a livelli di dettaglio** (src/lod.js), come nei motori cartografici: tessere da 1° che si dividono in 4
  vicino a dove si guarda, fino a 1/16° (celle di 80–110 m). Si aggiornano anche mentre la carta si muove, poche per
  fotogramma, e restano in memoria. Prima il dettaglio fine copriva solo un riquadro attorno al centro, aggiornato a
  carta ferma: fuori restava la griglia da 1,2 km, con un **bordo netto** (segnalato da Ale fuori dalla Marsica).
- Bordi «a gonna» tra tessere di livello diverso (niente fessure), luce continua tra le tessere, colori da tabella.
- Ricerca della quota più veloce (indice per cella di 1°): serve a ogni tessera e ai controlli.
- **Spazi aerei in tre maglie condivise** (tranne quelli evidenziati o selezionati): disegni per fotogramma da circa 630
  a 100–230. Il tocco li distingue lo stesso.
- **Spazi fino a**: nella legenda sulla carta (e nelle impostazioni, ora anche in modalità base) si nascondono gli spazi
  che iniziano più in alto: «crociera + 2500 ft» (predefinito), 5000, 7500, 10000, 12000 ft, tutti. Con la crociera a
  3500 ft la CTA Roma Z4 Marsica (FL 125–FL 195) non copre più gli spazi sotto. Restano sempre nei controlli.
- **Spazi sovrapposti**: il tocco sceglie il più basso; un altro tocco nello stesso punto passa a quello sopra; il
  pannello dice «1 di N» e li elenca.

### Rotta
- **Partenza e arrivo sempre a terra**: alla quota del campo (openAIP) o del terreno del punto, anche se il punto non
  è un campo dell'elenco. Casella «a terra» per scrivere la quota vera (per esempio Celano 2260 ft: openAIP dice 2241).
  All'arrivo il profilo scende alla quota di circuito e poi atterra (prima finiva 1000 ft sopra il campo).
  Eccezione: casella «già in volo» sulla partenza (piano fatto in volo).
- **Ordine dei punti**: frecce su e giù in ogni riga della lista; «Partenza» nei risultati della ricerca e «Come
  partenza» nella colonna d'aria.
- **Un punto si sposta solo trascinandolo**: si muove di quanto si muove il dito (non salta sotto il dito) e solo dopo
  6 pixel; un secondo dito durante il trascinamento lo annulla e rimette il punto dov'era (prima il punto saltava sotto
  il secondo dito). Nel profilo il nodo selezionato va toccato proprio (30 pixel) per trascinarlo.

### Altro
- Prove: tests/lod.test.js, partenza/arrivo a terra in tests/vprofile.test.js, tools/shot_019.py.
- Misure in docs/motore-3d.md (confronto con i motori cartografici tipo MapLibre).

## [0.18.4] - 2026-11-08
Attendibilità dei dati: il programma dice sempre quanto sono vecchi e cosa non ha (domanda di Ale sui NOTAM).

### Avvisi
- **Ciclo AIRAC**: le modifiche all'AIP entrano in vigore ogni 28 giorni. Per il giorno del volo il programma
  calcola il ciclo in vigore e lo confronta con la data in cui sono stati scaricati gli spazi aerei: stesso ciclo →
  informazione (ciclo, prossimo cambio); un ciclo indietro → «Da controllare»; due o più → «Da risolvere».
  Esempio con i dati di oggi (scaricati il 6/11, ciclo 2611): un volo dal 26/11 avvisa che vale il ciclo 2612.
- **NOTAM e attivazioni delle zone (AUP/UUP) non caricati**: ora è un avviso «Da controllare» in ogni rotta, con
  il rimando al briefing ufficiale ENAV, non più una nota in fondo.
- **Spazi aerei attraversati senza modifiche alla fonte da oltre 2 anni**: informazione con la data dell'ultima
  modifica (in zona molti risultano fermi al 24/04/2023).
- Dati dimostrativi: avviso rosso «Dati dimostrativi, non reali».
- Scheda «Senza rete»: ciclo AIRAC dei dati installati e ciclo in vigore oggi.

### Aggiornamento dei dati
- Workflow «Dati aeronautici» (ogni venerdì e a richiesta): scarica gli export openAIP Italia, rigenera il
  pacchetto Italia centrale, elenca le differenze (spazi nuovi, tolti, limiti, confini, frequenze; campi, ostacoli,
  punti) con tools/confronta_dati.py e le propone in un ramo da approvare. Non cambia mai i dati da solo.

### Altro
- Nuovo modulo freshness.js con test sulle date AIRAC note (2001, 2413, 2501, 2601, 2611, 2613, 2701); prova
  automatica tools/shot_0184.py.
- docs/fonti-dati.md: fonti NOTAM valutate l'8/11/2026.

## [0.18.3] - 2026-11-08
### Piano di volo
- **Carburante a bordo** su una riga sua, ben etichettata, con autonomia e margine sul minimo (volo, alternato,
  riserva) o «mancano N l». Prima stava sulla stessa riga dell'autonomia del T.O.F. e non si capiva.
- **Riepilogo in alto a destra aggiornato subito**: il piano di volo ora si calcola sempre, non solo quando la sua
  scheda è aperta; il riepilogo mostra «Carburante» (volo e minimo con alternato e riserva) e «A bordo» (litri,
  autonomia, margine). L'avviso «Carburante insufficiente» compare anche in Pianifica.

### Carta
- **Niente più tratteggio sovrapposto alla rotta** (muovendo la carta i trattini sembravano scorrere): dietro le
  montagne resta una traccia tenue e continua.
- **Una sola freccia piccola per tratto** (prima una ogni 20 km circa).

### Altro
- Prova automatica tools/shot_0183.py; tools/shot_novita.py con data e ora di decollo fisse (non dipende più dal giorno).

## [0.18.2] - 2026-11-07
Rotta di nuovo dritta e sopra le montagne, nodi del profilo che si muovono con la loro casella (indicazioni di Ale).

### Pianificazione
- **Rotta dritta**: tra due punti la rotta è di nuovo una linea dritta alla quota pianificata (la 0.18.1 la faceva
  seguire il rilievo disegnato: tolto).
- **Mai dentro le montagne**: ogni tratto passa almeno 500 ft sopra il rilievo più alto entro 600 m dalla sua linea
  (SERA.5005 f) chiede 500 ft entro 150 m: il programma guarda 600 m per prudenza). Se non è così, il programma alza la
  quota del punto quanto basta e lo segnala (prima controllava solo il terreno sui punti, 300 ft).
- **Salita sul campo / discesa sul campo**: se dopo il decollo (o prima dell'arrivo) la salita (o la discesa) in linea
  passerebbe a meno di 500 ft dal rilievo, il programma propone di prendere quota sopra il campo prima di partire (o di
  scendere sopra il campo d'arrivo), la disegna come tratto verticale sul campo e la segnala.
- **La quota di un punto si raggiunge sul punto**, anche in salita (prima la salita cominciava sul punto): il nodo del
  profilo sta alla quota della sua casella. Se il rateo dell'aereo non basta, tratteggio rosso e avviso.
- **Profilo**: tolte le maniglie blu della 0.18.1. Si tocca il nodo di un punto (si evidenzia, con nome e quota), poi
  lo si trascina su o giù: si muovono il nodo e le linee verso i vicini, e la casella della lista cambia insieme,
  anche durante il trascinamento. Non scende sotto il minimo del rilievo. Il campo di partenza resta a terra
  (trascinandolo si cambia la quota dopo il decollo); il campo d'arrivo non si trascina.
- Corretto un blocco della pagina nel calcolo del profilo (arrotondamento nella fine della salita); il calcolo ora ha
  anche un limite di sicurezza che impedisce qualsiasi blocco.

## [0.18.1] - 2026-11-07
Correzioni dopo la prova di Ale: profilo, aereo e scia, rotta mai dentro il terreno, liste da ogni schermata, comandi
del volo in una riga, schermo sempre acceso.

### Pianificazione
- **Profilo altimetrico**: ogni tratto ha una maniglia blu a metà che segue il dito. Il primo tocco (maniglia, tratto o
  punto) seleziona il tratto; poi lo si trascina da qualunque punto sopra il tratto, senza dover centrare il pallino.
  Prima i pallini di partenza e d'arrivo (sul campo) e quelli all'inizio di una salita non si muovevano, perché la loro
  quota non è quella del tratto: sembrava che il trascinamento non funzionasse. Al minimo la scritta lo dice.
- **Rotta 3D mai dentro il terreno**: la linea segue i triangoli del terreno disegnato, con un punto ogni mezza maglia,
  e resta sempre almeno 60 ft sopra (solo disegno: i controlli usano il terreno vero e i tratti troppo bassi restano
  rossi). Prima i segmenti dritti tra punti lontani tagliavano le creste.

### Volo
- **Aereo**: prua girata dolcemente verso la direzione del volo e posizione che scorre tra una posizione GPS e l'altra.
- **Scia** dell'aereo sulla carta (tasto «Scia», acceso o spento, ricordato), sempre appena sopra il terreno.
- **Comandi in una riga** sotto la carta, sopra il profilo: la carta non è più coperta dai tasti.
- **Schermo sempre acceso** con l'app aperta (Android: FLAG_KEEP_SCREEN_ON), non solo in volo.

### Liste di controllo
- Tasto **«Liste»** in alto, in ogni schermata; le liste si aprono in una finestra propria con la **scelta dell'aereo**
  (è la stessa del piano di volo).

### Altro
- Prova automatica tools/shot_0181.py.

## [0.18.0] - 2026-11-07
Liste di controllo dell'Aeroclub dei Marsi, aggiornamento automatico, uso completo senza rete, 3D adattivo per i
dispositivi vecchi, verifica dei dati con correzione delle regole sbagliate.

### Correzioni di regole (verifica dei dati del 7/11/2026, dettagli in docs/verifica-dati.md)
- **Limite VDS 1000 ft ogni giorno**: RAIT Ed. 4 Rev. 4 (12/06/2025), RAIT.5005 d)2)i, fino a 1000 ft sul rilievo più
  alto entro 5 km, salvo autorizzazione ENAC. Il programma usava ancora il testo del 2010 del DPR 133/2010 (500 ft nei
  feriali) e dava avvisi «scendi» sbagliati. Nuova scelta «500 ft: zona VDS con limite di 500 ft» (RAIT.5005 d)2)ii).
- **Margine dal terreno**: conta il rilievo più alto entro 150 m dalla rotta (raggio di SERA.5005 f)), così una vetta
  accanto alla linea non sfugge (scarto trovato fino a 41 m sul Corno Grande nel punto esatto della cima). Il programma
  che prepara il pacchetto ora alza anche il blocco del terreno che contiene la vetta.
- **Spazi aerei** (SERA.6001, RAIT.6005 b)): classe A vietata al VFR; classe E senza autorizzazione; ATZ non
  controllate = zona radio obbligatoria, senza autorizzazione. Prima si chiedeva l'autorizzazione per tutti.
- **Meteo**: le categorie IFR/MVFR sono una convenzione della fonte, non i minimi di legge; ora gli avvisi citano i
  valori di SERA.5001 (1500 m in classe G) e SERA.5005 b) (CTR: 1500 ft e 5 km per decollo e atterraggio).
- **Notte per il PPL**: fine del crepuscolo civile (definizione di SERA), non più «tramonto + 30 min»; per il VDS
  resta il ± 30 minuti del DPR 133/2010, senza uscire dal crepuscolo civile.
- **Fraseologia**: alfabeto, numeri, chiamata e MAYDAY sono in SERA.14020, 14035/14040, 14055 e 14095 (prima citati
  come articoli RAIT inesistenti); ostacoli: citazione di SERA.5005 f) corretta; MSA del log indicata come criterio.
- **Ostacoli senza altezza**: torri, antenne e ciminiere 300 m (prima 200 m: esistono tralicci più alti); pale eoliche
  200 m.
- **Campi con dati dubbi** (LIRZ, LIRH, LIRE, LIRF, LIRM, LIRG, LIAF, LIBP, LIRU): openAIP differisce da un'altra fonte
  pubblica; avviso informativo «da verificare sull'AIP» quando la rotta passa vicino. Nessun dato cambiato.

### Volo
- **Liste di controllo dell'Aeroclub dei Marsi**: P96 Golf (Rev3 del 23/08/2026) e P2002 Sierra I-A952 (V 1.0 EN del
  22/10/2026), trascritte in automatico dai documenti originali (tools/make_checklists.py): stesse voci, stesso ordine,
  stessi colori, tabella del motore e delle velocità, «Chiudere il piano di volo». Non si modificano nell'app; restano
  le liste personali. Accanto a qualche valore una nota del programma «da verificare» (unità della pressione del
  carburante del Golf, Vne del Sierra, numeri ARO).

### App
- **Aggiornamento automatico**: con la rete e a terra l'app controlla all'avvio e ogni 6 ore le versioni pubblicate,
  scarica l'APK, ne verifica l'impronta SHA-256 e lo passa all'installatore di Android (conferma del pilota). In volo
  non controlla. Canale pubblico con le sole versioni: fringuello79/AerIA-aggiornamenti (vedi docs/rilasci.md).
- **Senza rete**: tutto il necessario è nel pacchetto installato; il meteo usa l'ultima copia salvata con l'età
  ricalcolata (i METAR scaduti non entrano nei controlli). Impostazioni → «Aggiornamenti e uso senza rete».
- **Guida all'uso** dentro l'app, leggibile senza rete.
- **Qualità grafica** (Impostazioni → Carta): «Automatica» misura la fluidità mentre si muove la carta e abbassa
  risoluzione e dettaglio del terreno quando il dispositivo non regge, poi li rialza; oppure Alta, Media, Bassa.

### Altro
- Prove automatiche: tools/shot_018.py (anche con tutta la rete bloccata), 145 test.

## [0.17.0] - 2026-11-07
Minimi personali, promemoria sui punti, traffico FLARM, liste di controllo, revisione del volo, punti da selezionare
prima di spostarli, «Annulla», tema «Cabina».

### Pianificazione
- **Un punto si sposta solo dopo averlo selezionato**: il primo tocco su un punto della carta (o sulla maniglia di
  quota) lo seleziona e lo evidenzia con un anello arancio, senza muoverlo; solo un punto selezionato si trascina. Un
  tocco altrove sulla carta lo deseleziona (anche il tasto Esc). Così un tocco successivo non sposta più un punto per
  sbaglio.
- **Profilo altimetrico con la stessa regola**: il tocco su un pallino del profilo lo seleziona ed evidenzia il tratto
  («trascina in su o in giù»); poi lo si trascina per cambiare la quota; un tocco altrove sul profilo lo deseleziona.
- **«Annulla l'ultima modifica»** (sulla carta, nella lista dei punti e con Ctrl+Z): torna indietro di una modifica alla
  rotta alla volta (spostamento, quota, punto aggiunto o tolto, rotta cancellata), fino a 50 passi.
- **LIAH** si trova anche nella ricerca come aviosuperficie di Celano, come indicato dall'Aeroclub dei Marsi. Il codice
  non compare nelle fonti pubbliche consultate: vale solo per la ricerca e non cambia regole, avvisi o fraseologia.
- **Minimi meteo personali** (pannello «Pilota e aereo»): base delle nubi, visibilità, vento, raffiche e vento al
  traverso, confrontati con il METAR attuale e con il TAF all'ora di decollo e di arrivo. Nuovo lettore dei TAF (gruppi
  FM, BECMG, TEMPO, PROB): le condizioni prevalenti fuori dai minimi sono «da risolvere», quelle temporanee o probabili
  «da controllare». I valori iniziali sono proposte da sostituire con i propri; il traverso parte da quello dell'aereo.

### Volo
- **Promemoria sui punti** (pannello Tempi): «minuti prima di», «sopra» o «al traverso di» un punto della rotta, con
  voce e vibrazione, una volta per volo.
- **Traffico FLARM** dalle frasi `$PFLAA` e `$PFLAU`: frecce sulla carta con la quota relativa in centinaia di piedi,
  filtro di quota (impostazioni, «Strumenti esterni»), finestra d'allarme con «Mostra», «Sospendi 5 min», «Chiudi» e
  voce; gli allarmi di `$PFLAU` (anche ostacoli e zone di allerta) hanno la precedenza. Decodificato anche il traffico GDL90 (messaggio 20), non ancora collegato: manca la ricezione del flusso binario.
- **Liste di controllo** per aereo (pulsante «Liste»): voci spuntabili, lista seguente, ricomincia; una lista con
  «emergenza» nel titolo si apre dal pannello Emergenza. Il programma non contiene liste: le voci si copiano dal
  manuale dell'aereo.
- **Rivedi il volo** dopo l'atterraggio: traccia sulla carta (verde, arancio o rossa dove ci sono superamenti), grafico
  quota-tempo con terreno, quota pianificata e limite VDS, cursore per ripercorrere il volo, elenco dei superamenti
  (margine dal terreno lontano dai campi, limite VDS, zone vietate o regolamentate, spazi controllati non pianificati,
  fuori rotta, scostamento dalla quota pianificata).

### Aspetto
- **Tema «Cabina»** (accanto a Giorno e Notte): fondo nero, finestre con cornice in rilievo, didascalie azzurre in
  maiuscolo, valori a cifre fisse, tasti scuri in rilievo come quelli dei navigatori di bordo, campi neri con bordo
  azzurro.

### Altro
- Rilascio: due invii con lo stesso numero di versione non danno più errore.
- Prove automatiche: tools/shot_novita.py.

## [0.16.1] - 2026-11-07
Icona rifinita.

### Aspetto
- La rotta magenta è un arco a curvatura costante che arriva orizzontale alla coda dell'aereo; aereo un po' più
  arretrato, alla stessa altezza.
- «AerIA» inciso piccolo nella parte bassa del massiccio, in corsivo inclinato e in salita, con una scia; «IA» magenta.

## [0.16.0] - 2026-11-07
Volo più sicuro: emergenza, rilievo colorato, giorno aeronautico, tempi e carburante. Idee nate dallo studio dei
manuali di altri navigatori e di un orologio per piloti, riscritte da zero per AerIA VFR (vedi docs/funzioni.md).

### Sicurezza in volo
- **Rilievo colorato rispetto alla quota dell'aereo**: rosso dove il terreno arriva a meno di 100 ft sotto la quota
  (o la supera), giallo tra 100 e 1000 ft sotto. Calcolato dalla scheda grafica, senza rallentare la carta.
- **Niente falsi allarmi al decollo e all'atterraggio**: a terra nessun avviso di terreno o ostacolo; entro 2 NM da un
  campo e sotto 1000 ft sul campo restano solo gli avvisi gravi e il rilievo non si colora.
- **Pulsante «Emergenza»**: campi raggiungibili in planata (arrivo sul campo con almeno 500 ft) in ordine di quota
  d'arrivo, «diretto» al migliore con un tocco, messaggio di soccorso già compilato nell'ordine del RAIT.14095
  (ente, nominativo, posizione in parole rispetto alla località più vicina, quota, prua dal sensore esterno o dalla rotta
  corretta col vento; ente e frequenza in uso o 121.5; squawk 7700).
- **Planata con vento e margine**: l'area raggiungibile e la quota d'arrivo sui campi tengono conto del vento previsto
  in quota (ICON-2I, o il vento medio del METAR più vicino, mai la raffica), della velocità vera alla quota e di un
  margine di prudenza scelto dal pilota (predefinito 20 %). Dove il terreno non è noto la planata si ferma.
- **La previsione davanti all'aereo segue la salita o la discesa** misurata dal variometro (salita al 75 %, al massimo
  1500 ft/min, per 2 minuti; discesa per intero, per 1 minuto, mai sotto la quota del campo vicino): niente allarmi di
  terreno durante una salita regolare né in finale, avvisi prima se si scende verso il rilievo.
- VDS non avanzato: l'attenzione per il terreno scatta sotto 150 ft (più l'incertezza della quota) invece di 300 ft,
  perché per norma vola a 500 ft sul rilievo e riceveva avvisi continui.
- **Vettore della traccia**: linea tratteggiata davanti all'aereo fino a dove sarà tra 2 minuti, con tacca a ogni minuto.
- **Carburante stimato in volo** dal tempo di volo e dal consumo: avvisi se si entra nella riserva o se non basta per
  l'arrivo (stima, non misura: lo dice anche l'app).
- **Promemoria periodico** (es. carburante e serbatoi ogni 30 min), a voce e con vibrazione dove possibile; può partire
  da solo al decollo.

### Giorno aeronautico
- Sorgere e tramonto del sole (calcolo astronomico, verificato entro 1 minuto con una libreria indipendente) e giorno
  aeronautico da 30 min prima del sorgere a 30 min dopo il tramonto (AIP Italia ENR 1.1), in ora italiana.
- Controllo del piano: decollo prima dell'alba aeronautica o arrivo dopo la fine del giorno (grave per il VDS, da
  verificare per il PPL senza abilitazione notturna); avviso se la riserva porterebbe oltre. Senza ora di decollo
  l'app dice entro che ora partire.

### Strumenti di volo
- **Caselle a scelta**: si tocca una casella della barra e si sceglie il dato tra 23 (tempo e ora al prossimo punto e
  all'arrivo, variometro, rateo per arrivare a 1000 ft sul campo, luce restante, tempo di volo, promemoria, carburante,
  precisione del GPS, QNH del METAR più vicino, vento previsto, ora UTC…). Le scelte restano nel dispositivo.
- **Tempi**: tempo di volo automatico, cronometro, promemoria, carburante al decollo (dal piano di volo o scritto qui).
- **Diario dei voli automatico**: decollo e atterraggio riconosciuti dal GPS (oltre 40 kt per 10 s; sotto 25 kt per
  20 s e a meno di 300 ft dal terreno, così un forte vento contrario in volo non sembra un atterraggio), con campi,
  orari UTC, durata, quota massima e distanza; esportazione CSV.
- Schermo acceso durante il volo, dove il sistema lo consente.

### Pianificazione
- **Rilievo vicino alla quota di crociera** (nuovo pulsante sulla carta): stessi colori del volo, per vedere dove non si
  passa prima di partire.
- Tempo della rotta nel nastro e nel riepilogo **col vento previsto** (stesso calcolo del piano di volo), non più solo
  ad aria calma.

### Correzioni
- In volo un avviso di terreno «attenzione» nascondeva quello grave che veniva dopo sulla stessa traiettoria (e lo
  stesso per gli ostacoli): ora compaiono entrambi.
- La rotta seguita in volo era mostrata in gradi veri: ora è magnetica (come la bussola e il piano di volo).
- La voce non ripeteva l'avviso di terreno grave se prima c'era stato quello di attenzione.
- Spazi aerei in volo: l'avviso «vicino al limite» nascondeva quello di ingresso che veniva dopo.

Tutti i calcoli nuovi sono stati controllati da una revisione indipendente (sole confrontato con un'altra libreria,
planata ricalcolata a mano); i problemi trovati sono corretti in questa versione.

## [0.15.2] - 2026-11-07
Icona ricomposta.

### Aspetto
- L'aereo è il disegno dell'ultraleggero I-6195 fornito dall'autore, senza sfondo e più piccolo.
- Rotta e aereo passano sopra il massiccio: salita dolce da sinistra, fine salita, crociera livellata.
- Montagne più basse (rilievo esagerato 2 volte invece di 2,8), con le stesse ombre, neve e luce del tramonto.

## [0.15.1] - 2026-11-07
Icona ridisegnata.

### Aspetto
- Icona, icona adattiva e immagini di avvio: il massiccio del Velino visto dal lato ovest di Magliano de' Marsi,
  con Monte Sevice, Monte Velino e Monte Cafornia. Il profilo delle creste è calcolato dal modello del terreno
  Copernicus e poi stilizzato (rilievo esagerato, neve con canaloni, luce del tramonto da ovest, luci del paese).
- Rotta VFR al posto della rampa: decollo dalla piana, salita dolce, punto di fine salita, crociera livellata.
- Aereo: ultraleggero biposto ad ala bassa visto di fianco (tettuccio a bolla, deriva a freccia, carrello
  triciclo carenato, elica in rotazione), con la fascia magenta della rotta.

## [0.15.0] - 2026-11-07
Fraseologia radio secondo le norme ENAC, nuova icona.

### Radio
- Schede riscritte sul Regolamento ENAC «Regole dell'aria Italia» Ed. 4 Rev. 4 e sul suo Allegato A, con la fonte
  sotto ogni scheda e l'indicazione «modello» dove la norma fissa solo l'ordine dei dati.
- **Chiamate all'aria** (RAIT.6005 d)) sui campi senza ente e in rotta, a tutte le stazioni, sul canale **130.005**
  (dal 1° gennaio 2026); il 130.000 dei dati openAIP è mostrato come canale 130.005.
- **Avaria radio**: «trasmissione all'aria», messaggio ripetuto due volte, variante «per avaria al ricevitore»,
  squawk 7600 e procedura VFR di SERA.14083 (in vigore dal 1° maggio 2025). Tolto «trasmetto alla cieca».
- VDS avanzato: «ULTRALEGGERO» prima del nominativo completo nelle chiamate in italiano (RAIT.14050 g)).
- Chiamate agli enti: risposta dell'ente con i due nominativi al posto di «avanti», «richiediamo», read-back con
  nominativo alla fine, «entrate nella zona di controllo…»; MAYDAY e PAN PAN nell'ordine del RAIT.14095.
- Nuova scheda **«Come si pronunciano i tuoi dati»**: nominativo con l'alfabeto ICAO, quota, QNH, frequenze.

### Aspetto
- Nuova icona (montagne al tramonto, rotta magenta, aereo) per Android, immagine di avvio e scheda del browser.
- «by fringuello79» sotto il nome nella barra e in «Informazioni e licenze».

## [0.14.0] - 2026-11-07
Aspetto professionale, comandi propri, licenze e firma.

### Interfaccia
- Barra dell'applicazione scura con schede sottolineate; caratteri di sistema (Roboto su Android, Segoe UI su Windows,
  San Francisco su iPad) al posto dei caratteri scaricati; angoli quasi squadrati, bordi sottili, icone disegnate
  apposta per AerIA VFR al posto dei simboli tipografici.
- **Campi modificabili bianchi** con bordo marcato e leggera ombra interna, anche nel tema notte (più chiari del
  pannello); i valori di sola lettura sono testo semplice. Pannelli grigio chiaro per far risaltare i campi.
- **Nastro della rotta** nella barra: distanza, tempo, carburante di volo (consumo dell'aereo, senza riserva) e avvisi.
- Riepilogo degli avvisi a tabella, avvisi a righe con barra di colore, elenco dei punti con intestazione di colonna.

### Comandi
- **Colonna d'aria** (pressione lunga sulla carta): sezione verticale del punto, dal terreno a FL 195, con gli spazi
  aerei sovrapposti come fasce, il limite VDS e la quota pianificata del tratto più vicino; accanto i dati del punto.
- **Cestino**: compare in basso mentre si trascina un punto; lasciandolo lì il punto si toglie.
- I punti nuovi prendono il primo nome «Pn» libero (prima potevano esserci due «P3»).

### Altro
- Icona dell'app e immagine di avvio originali (prima quelle predefinite del modello Android).
- Licenze delle librerie incluse nell'app (`LICENZE-TERZE-PARTI.txt`) e pagina «Informazioni e licenze» con le
  attribuzioni richieste dai dati.

## [0.13.0] - 2026-11-07
Modifica della rotta col dito.

### Nuovo
- **Quote dal profilo verticale**: si tiene premuto un punto (o un tratto) del profilo e lo si sposta in su o in giù;
  la quota del tratto cambia a passi di 100 ft, la si legge accanto al dito, e non scende sotto il minimo di 300 ft
  sul terreno. Carta 3D ed elenco dei punti si aggiornano.
- **Piega della rotta**: trascinando la linea della rotta si inserisce un punto in quel tratto; lasciando un punto
  sopra quello vicino lo si toglie (dalla 0.14.0: sul cestino).
- **Pannello del punto** (dalla 0.14.0 «Colonna d'aria»): pressione lunga sulla carta (tasto destro col mouse). Mostra coordinate, quota del terreno,
  limite VDS del giorno, distanza dalla rotta, spazi aerei sovrapposti dal basso con quote, regola e frequenza, campi
  vicini. Le azioni sono «in fondo», «inserisci nella rotta» (nel punto che allunga meno il percorso), «centra» e,
  in volo, «diretto qui».

### Correzioni
- **Tablet: la tastiera si chiudeva subito** toccando la quota di un punto. Quando la tastiera si apriva, lo schermo
  cambiava dimensione e l'app ridisegnava l'elenco dei punti, così il campo perdeva il fuoco. Ora l'elenco (e il piano
  di volo) non si ridisegna mentre si scrive. Toccando il campo il valore si seleziona e «Invio» conferma.
- Quota scritta limitata a 500–19 500 ft: prima si poteva inserire per errore un numero qualunque.

## [0.12.0] - 2026-11-07
Interfaccia più rapida, compatta e leggibile.

### Prestazioni
- La carta si ridisegna solo quando cambia qualcosa: a carta ferma 3 ridisegni in 5 secondi invece di circa 300.
- Corretta una perdita di memoria grafica: ogni spostamento della carta lasciava geometrie e immagini in memoria
  (da 300 a 2278 dopo sei spostamenti; ora restano 308). Era la causa principale dei blocchi dopo un po' d'uso.
- Terreno d'insieme più leggero (39 % di triangoli in meno; vicino alla vista resta il dettaglio a 90 m), densità
  dei pixel al massimo 1,5, ritaglio del terreno senza ricompilare gli shader, etichette in cache.
- Lavori pesanti (dettaglio del terreno, ridisegno dell'area) uno per fotogramma e solo a carta ferma.
- Digitare quota, QNH o data produce un solo ricalcolo (prima uno per tasto: da 28 blocchi a 2).

### Interfaccia
- Carta a tutto schermo; pannelli «Volo e rotta» e «Avvisi» sopra la carta, a larghezza fissa, richiudibili; il centro
  della carta resta nel mezzo dello spazio libero. Su schermi stretti i pannelli partono chiusi.
- Intestazione compatta: viste, «bolla» con distanza, tempo e numero di problemi (tocco = apre gli avvisi), impostazioni.
  Livello, tema, opzioni della carta, strumenti esterni, collegamenti e dati sono nel foglio «Impostazioni».
- Comandi della carta a destra: zoom, 3D/2D, inquadra la rotta (anche sul tablet in verticale), nord in alto.
- Campi del volo in griglia compatta; punti di rotta a righe fisse con rotta magnetica, distanza e tempo di ogni tratto.
- Avvisi raggruppati in «Da risolvere», «Da controllare», «Informazioni»: titolo e due righe, tocco per il testo intero,
  pulsante ◎ che mostra il punto sulla carta e nel profilo.
- Profilo verticale richiudibile.

### Carta
- Rotta magenta spessa con bordo (linee in pixel, leggibili a ogni distanza), tratteggio dove il rilievo la nasconde,
  tratti rossi nel terreno e arancio sotto 500 ft, frecce di direzione, etichette dei tratti (rotta magnetica, NM, minuti).
- Parete trasparente dalla rotta al terreno (3D): si vede subito quanto si è alti sul rilievo.
- Punti come cerchi a dimensione fissa (pieni per partenza e arrivo), maniglia blu della quota, nomi con la quota.
- Aereo come sagoma gialla a dimensione fissa, orientata come la traccia.
- Spazi aerei con pareti sfumate e cielo quasi trasparente; bordo superiore spesso per quelli che contano per la rotta.
- Luce da nord-ovest (convenzione delle carte in rilievo), cielo sfumato, tinte del terreno più tenui.

## [0.11.1] - 2026-11-06
Nuovo nome: **AerIA VFR** (prima AirPlanning).

- Nome nell'app (icona, barra in alto, stampa del piano di volo, file di piano e GPX), nella pagina web e nei documenti.
- APK di prova `AerIA-VFR-prova.apk` (ramo `apk`) e pagine di rilascio `AerIA-VFR-X.Y.Z.apk`.
- Repository rinominato in `fringuello79/AerIA`; i vecchi indirizzi GitHub vengono reindirizzati.
- Invariati gli identificativi interni (`it.airplanning.nav`, chiavi di memoria, formato `airplanning-piano`):
  l'app si aggiorna sopra la precedente senza perdere piani, profili degli aerei e traccia, e i file di piano
  salvati prima restano leggibili.

## [0.11.0] - 2026-11-06
### Sicurezza
- **Nessun punto di virata dentro il terreno**: ogni punto deve stare almeno 300 ft sopra il terreno. Se un punto
  aggiunto, spostato o una quota scritta o trascinata lo porterebbe più in basso, la quota del tratto viene alzata
  (mai abbassata) al minimo, arrotondato ai 100 ft, e la modifica compare negli avvisi. Fanno eccezione i campi di
  partenza e arrivo. Il cono blu non scende sotto il minimo; sotto ogni punto si vede «min».
- La quota minima si calcola sul terreno dettagliato (90 m): finché non è caricato si aspetta, per non alzare troppo
  con la griglia d'insieme.

## [0.10.2] - 2026-11-06
Gestione delle versioni.

- Versione visibile nell'app (barra in alto), nella stampa del piano di volo, nei file di piano e nei GPX.
- Registro delle versioni (questo file) dalla 0.1.0; etichette `vX.Y.Z` e pagine di rilascio create da GitHub Actions.
- APK con nome di versione preso da `package.json`; le compilazioni intermedie hanno il suffisso `+N`.
- Test di coerenza tra `package.json`, app e registro delle versioni.

## [0.10.1] - 2026-11-06
### Correzioni
- Vette accettate fino a 300 m sopra il modello del terreno (prima 80 m), alzando il blocco più alto entro
  circa 180 m: il modello Copernicus sottostima le torri di roccia di oltre 100 m (Corno Grande Vetta Orientale
  2798 contro 2903 m, Monte Procinto 957 contro 1173 m). Scelta prudente.

## [0.10.0] - 2026-11-06
### Nuovo
- Pacchetto **Italia centrale** (lat 40–45 N, lon 9,5–16 E): terreno Copernicus a 90 m a tessere caricate solo
  dove servono, cime corrette con le vette OpenStreetMap, località, strade, ferrovie, fiumi e laghi; 690 spazi aerei,
  276 campi. Ricostruito ogni mese da GitHub Actions dalle fonti ufficiali (workflow «Pacchetto dati»).
- **Rampe di salita e discesa** (TOC/TOD) al posto dei gradini, nel profilo, nella rotta 3D, nei controlli e nella
  simulazione; allarme quando la rampa incontra il rilievo.
- **Punti trascinabili** sulla carta (2D e 3D) e quota del tratto trascinabile (cono blu, 3D).
- **Ricerca** di campi, punti di riporto, radioassistenze, località e vette.
- **In volo**: campi vicini con planata, «diretto a», area raggiungibile in planata, distanza dalla rotta, traccia GPX.
- Vento sulle piste dal METAR e limite al traverso dell'aereo; capacità dei serbatoi nei controlli.
- Dati dei manuali di P2002 Sierra e P96 Golf nei profili di riferimento.
- APK firmato con una chiave di prova fissa: si aggiorna senza disinstallare.

### Correzioni
- Quota dei pacchetti «massimo per blocco» letta senza interpolazione (prima poteva scendere sotto la cima).

## [0.9.0] - 2026-11-06
- Quota per tratto (vista Pianifica e piano di volo).
- Profili di riferimento dell'Aeroclub dei Marsi dal piano compilato AQ01 → BO09; LEG = minuti del tratto;
  riserva in litri; orari UTC o locali. Trovate le differenze del piano compilato (T.O.W. 587,4 kg, due tempi).

## [0.8.0] - 2026-11-06
- Piano di volo sul modello cartaceo dell'Aeroclub dei Marsi: log con vento e prue magnetiche, ETO, alternato,
  carburante, peso e centraggio, quota minima di sicurezza, stampa A4, salvataggio JSON, GPX.

### Correzioni
- Distanze e rotte calcolate con il grado di latitudine all'equatore (errore dello 0,5 %): ora ellissoide WGS84.

## [0.7.0] - 2026-11-06
- Radar della Protezione Civile: pioggia osservata sul terreno, riflettività in quota (Esperto), avvisi sulla rotta.
- Legenda richiudibile.

## [0.6.0] - 2026-11-06
- Aeroporti, aviosuperfici, ostacoli, punti di riporto e radioassistenze (openAIP).
- Limite dei 5 km dagli aeroporti per il VDS non avanzato, traffico sulle aviosuperfici, ostacoli negli avvisi.
- Chiamate radio di partenza e arrivo sulle aviosuperfici.

## [0.5.0] - 2026-11-06
- Fascia di incertezza negli avvisi («vicino al limite», «potresti entrarci»).
- Quota vera dell'altimetro dalla temperatura del modello; controllo del QNH impostato.

## [0.4.0] - 2026-11-06
- Previsione 3D dal modello ICON-2I: nubi, pioggia, vento, zero termico; vento per tratto; avvisi.

## [0.3.0] - 2026-11-06
- Carta 2D; grafica meno confusa; METAR, TAF e SIGMET; quota GPS corretta per il geoide (circa 155 ft in Marsica);
  strumenti esterni NMEA e GDL90 via Bluetooth LE e USB; collegamenti alle fonti ufficiali.

## [0.2.0] - 2026-11-06
- Viste Pianifica, Vola e Radio; modalità Principiante ed Esperto; tema giorno e notte.
- Pacchetto dati «Marsica e Fucino» incluso; prima app Android (APK di prova da GitHub Actions).

## [0.1.0] - 2026-11-06
- Prototipo: vista 3D di terreno e spazi aerei, rotta con profilo verticale, controlli di spazi aerei, terreno e
  limiti VDS, festività; prova con dati reali Copernicus e openAIP.
