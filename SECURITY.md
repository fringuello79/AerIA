<!-- AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati. -->
# Sicurezza

AerIA VFR è un ausilio di navigazione: un difetto di sicurezza può avere conseguenze in volo. Grazie a chi lo segnala.

## Come segnalare una vulnerabilità

- **Non aprire una segnalazione pubblica (Issue)** per una vulnerabilità.
- Usa la segnalazione riservata di GitHub: scheda «Security» di questo repository → «Report a vulnerability».
- Indica la versione (Impostazioni → Informazioni), il dispositivo e i passi per riprodurre il problema.

Risposta attesa entro 7 giorni. La correzione esce in una versione nuova; chi segnala viene ringraziato nel registro
delle versioni, se lo desidera.

## Che cosa rientra

- Aggiornamento automatico (scaricamento, impronta SHA-256, firma dell'APK).
- Lettura di file importati (piano di volo, GPX, spazi aerei) e di dati ricevuti dalla rete (meteo, rilasci).
- Dati salvati nel dispositivo (piani, profili, diario, traccia).

Errori nei **dati aeronautici** (spazi aerei, campi, ostacoli) non sono vulnerabilità: segnalali con una Issue normale,
indicando la fonte ufficiale (AIP, NOTAM) che li smentisce.

## Versioni ufficiali

Solo gli APK pubblicati nella pagina dei rilasci di questo repository e firmati con la chiave di AerIA (impronta
SHA-256 del certificato in `android/firma-sha256.txt`).
