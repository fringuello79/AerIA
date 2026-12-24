// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import android.content.Context;
import android.net.wifi.WifiManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;

/**
 * GPS via Wi-Fi per l'app (dalla 0.29.0): collega ReteGps alla pagina. Eventi: «nmea» { riga, da }, «gdl90» { esa, da },
 * «stato» { testo, errore }. Codice originale di fringuello79 di Avezzano.
 */
@CapacitorPlugin(name = "ReteGps")
public class ReteGpsPlugin extends Plugin {
    private WifiManager.MulticastLock blocco;

    private final ReteGps rete = new ReteGps(new ReteGps.Ascoltatore() {
        @Override public void nmea(String riga, String da) { JSObject o = new JSObject(); o.put("riga", riga); o.put("da", da); notifyListeners("nmea", o); }
        @Override public void gdl90(byte[] p, String da) {
            StringBuilder s = new StringBuilder(p.length * 2);
            for (byte b : p) s.append(Character.forDigit((b >> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
            JSObject o = new JSObject(); o.put("esa", s.toString()); o.put("da", da); notifyListeners("gdl90", o);
        }
        @Override public void stato(String testo, boolean errore) { JSObject o = new JSObject(); o.put("testo", testo); o.put("errore", errore); notifyListeners("stato", o); }
    });

    /** Indirizzi del tablet nella rete locale: vanno scritti nell'app del telefono che manda la posizione. */
    private JSArray indirizzi() {
        JSArray out = new JSArray();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress i : Collections.list(n.getInetAddresses())) if (i instanceof Inet4Address && i.isSiteLocalAddress()) out.put(i.getHostAddress());
            }
        } catch (Exception e) { /* nessuna rete */ }
        return out;
    }

    @PluginMethod
    public void avvia(PluginCall call) {
        JSArray p = call.getArray("porte", new JSArray());
        int[] porte = new int[p.length()];
        for (int k = 0; k < porte.length; k++) porte[k] = p.optInt(k);
        try {   // senza, molti tablet scartano i messaggi mandati a tutta la rete
            WifiManager w = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (blocco == null && w != null) { blocco = w.createMulticastLock("aeria-gps"); blocco.setReferenceCounted(false); }
            if (blocco != null) blocco.acquire();
        } catch (Exception e) { /* si riceve comunque ciò che è mandato al solo tablet */ }
        JSArray aperte = new JSArray();
        for (int k : rete.avvia(porte, call.getString("host", ""), call.getInt("porta", 0))) aperte.put(k);
        JSObject o = new JSObject(); o.put("porte", aperte); o.put("indirizzi", indirizzi());
        call.resolve(o);
    }

    @PluginMethod
    public void ferma(PluginCall call) { chiudi(); call.resolve(); }

    private void chiudi() {
        rete.ferma();
        try { if (blocco != null && blocco.isHeld()) blocco.release(); } catch (Exception e) { /* già rilasciato */ }
    }

    @Override
    protected void handleOnDestroy() { chiudi(); }
}
