// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import android.content.Intent;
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
        // file condivisi da un'altra app: il bollettino NOTAM di ENAV Self Briefing (0.25.0)
        registerPlugin(CondivisionePlugin.class);
        // GPS via Wi-Fi: posizione da un telefono, un FLARM o un ricevitore ADS-B (0.29.0)
        registerPlugin(ReteGpsPlugin.class);
        super.onCreate(savedInstanceState);
        // schermo sempre acceso finché l'app è in primo piano (pianificazione e volo); Android lo toglie da solo
        // quando l'app va in secondo piano
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        condivisione(getIntent());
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

    // App già aperta (launchMode singleTask): il nuovo file condiviso arriva qui
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        condivisione(intent);
    }

    private void condivisione(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction()) || bridge == null) return;
        com.getcapacitor.PluginHandle h = bridge.getPlugin("Condivisione");
        if (h != null && h.getInstance() instanceof CondivisionePlugin) ((CondivisionePlugin) h.getInstance()).ricevi(intent);
        intent.setAction(null);   // già usato: non si rilegge se l'attività si ricrea
    }
}
