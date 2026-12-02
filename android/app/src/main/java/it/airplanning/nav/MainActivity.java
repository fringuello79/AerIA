// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // modulo proprio dell'app: aggiornamento automatico (AggiornamentiPlugin)
        registerPlugin(AggiornamentiPlugin.class);
        // avvisi a voce nativi (la WebView non ha la sintesi vocale del web)
        registerPlugin(VocePlugin.class);
        // posizione dal ricevitore GPS con satelliti e permessi (la WebView non dice perché la posizione manca)
        registerPlugin(PosizionePlugin.class);
        super.onCreate(savedInstanceState);
        // schermo sempre acceso finché l'app è in primo piano (pianificazione e volo); Android lo toglie da solo
        // quando l'app va in secondo piano
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Tasto «indietro»: prima chiudeva l'app (anche in volo). Ora decide la pagina (window.aeriaIndietro):
        // chiude la finestra aperta, in volo chiede una seconda pressione, altrimenti l'app va in secondo piano
        // senza essere chiusa, così rotta e volo restano dove sono.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView w = bridge != null ? bridge.getWebView() : null;
                if (w == null) { moveTaskToBack(true); return; }
                w.evaluateJavascript("window.aeriaIndietro ? window.aeriaIndietro() : 'esci'", esito -> {
                    if (esito == null || esito.contains("esci")) moveTaskToBack(true);
                });
            }
        });
    }
}
