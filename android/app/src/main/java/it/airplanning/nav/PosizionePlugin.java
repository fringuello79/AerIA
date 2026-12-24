// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.GnssStatus;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Posizione dal ricevitore GPS del tablet, senza passare dalla WebView (dalla 0.23.1).
 * La posizione della WebView non dice perché manca: tablet senza GPS, permesso solo «approssimativo» (Android dà
 * allora una posizione ogni pochi minuti), GPS spento, cielo coperto. Qui si leggono direttamente il ricevitore
 * (LocationManager, una posizione al secondo), i satelliti visti e usati (GnssStatus) e lo stato dei permessi, e
 * l'app può dire al pilota che cosa non va. La posizione dalla rete arriva solo come ripiego, segnata «rete».
 * Codice originale di fringuello79 di Avezzano.
 */
@CapacitorPlugin(name = "Posizione", permissions = {
    @Permission(alias = "precisa", strings = { Manifest.permission.ACCESS_FINE_LOCATION }),
    @Permission(alias = "approssimativa", strings = { Manifest.permission.ACCESS_COARSE_LOCATION }),
    // notifica «GPS attivo» del servizio in primo piano (Android 13 e successivi la chiedono; senza, il servizio va lo
    // stesso ma la notifica non si vede)
    @Permission(alias = "notifiche", strings = { "android.permission.POST_NOTIFICATIONS" })
})
public class PosizionePlugin extends Plugin {
    private LocationManager lm;
    private boolean attivo = false;
    private int visti = 0, usati = 0, forti = 0, effemeridi = 0;
    private float cn0max = 0f;
    // 0.27.3: media del segnale dei 4 satelliti più forti usati nella posizione (misura usata per confrontare i
    // ricevitori) e numero di sistemi satellitari usati (GPS, Galileo, GLONASS, BeiDou…)
    private float cn0top4 = 0f;
    private int sistemi = 0;
    private float inviatoTop4 = 0f;
    private long ultimoGpsMs = 0, ultimoReteMs = 0, avvioMs = 0, primoFixMs = 0;
    private int fixGps = 0, fixRete = 0;
    private String errore = "";
    private boolean gpsSimulato = false;   // la fonte «gps» arriva da un'altra app (GPS esterno passato ad Android)

    // --- dalla 0.27.0: memoria delle posizioni e registro delle interruzioni del GPS -----------------------------
    // Le posizioni del GPS restano qui (ultime 6 ore, una al secondo): se l'app non ha potuto riceverle (schermo
    // spento, altra app aperta, programma occupato) le recupera al ritorno e la traccia non ha buchi.
    private static final int MAX = 6 * 3600;
    private final long[] bT = new long[MAX];
    private final double[] bLat = new double[MAX], bLon = new double[MAX], bAlt = new double[MAX];
    private final float[] bPrec = new float[MAX], bVel = new float[MAX], bRotta = new float[MAX];
    private int bInizio = 0, bN = 0;
    // Interruzioni: ogni pausa di oltre 3 s tra due posizioni del GPS, con i satelliti prima e durante, se l'app era
    // in primo piano e il calore del tablet. Servono a capire perché in volo la posizione «va e viene».
    private static final long PAUSA_MS = 3000;
    private final JSArray interruzioni = new JSArray();
    private int nInterruzioni = 0;
    private double interruzioneMaxS = 0;
    private long ultimoGpsTempo = 0;
    private int usatiAlFix = 0, vistiAlFix = 0, usatiMin = 99;
    private float cn0AlFix = 0f;
    private boolean primoPiano = true, pausaDalFix = false;
    private long pausaDaMs = 0, secondoPianoMs = 0;
    private int termicoMax = -1;
    private boolean chiestoNotifiche = false;

    private final LocationListener ascoltoGps = new Ascolto();
    private final LocationListener ascoltoRete = new Ascolto();
    private GnssStatus.Callback satelliti;

    /** Tutti i metodi sono scritti: su Android 10 e precedenti l'interfaccia non ha i metodi predefiniti. */
    private class Ascolto implements LocationListener {
        @Override public void onLocationChanged(Location l) { inviaFix(l); }
        @Override public void onProviderEnabled(String p) { notifyListeners("stato", stato()); }
        @Override public void onProviderDisabled(String p) { notifyListeners("stato", stato()); }
        @Override @SuppressWarnings("deprecation") public void onStatusChanged(String p, int s, Bundle b) { }
    }

    @Override
    public void load() {
        lm = (LocationManager) getContext().getSystemService(android.content.Context.LOCATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            satelliti = new GnssStatus.Callback() {
                @Override public void onSatelliteStatusChanged(GnssStatus s) {
                    // forza del segnale (C/N0): sotto 25 dB-Hz un satellite di solito non basta per la posizione
                    // (al chiuso i segnali arrivano tutti deboli); effemeridi = dati dell'orbita già scaricati
                    int n = s.getSatelliteCount(), u = 0, f = 0, e = 0; float m = 0f;
                    float[] usd = new float[n]; java.util.HashSet<Integer> sis = new java.util.HashSet<>();
                    for (int i = 0; i < n; i++) {
                        float c = s.getCn0DbHz(i);
                        if (s.usedInFix(i)) { usd[u++] = c; sis.add(s.getConstellationType(i)); }
                        if (c >= 25f) f++; if (c > m) m = c;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && s.hasEphemerisData(i)) e++;   // da Android 8
                    }
                    java.util.Arrays.sort(usd, 0, u);
                    float t4 = 0f; int k4 = Math.min(4, u);
                    for (int i = 0; i < k4; i++) t4 += usd[u - 1 - i];
                    cn0top4 = k4 > 0 ? t4 / k4 : 0f; sistemi = sis.size();
                    if (ultimoGpsMs > 0 && SystemClock.elapsedRealtime() - ultimoGpsMs > PAUSA_MS && u < usatiMin) usatiMin = u;
                    if (n != visti || u != usati || f != forti || e != effemeridi || Math.abs(m - cn0max) >= 1f || Math.abs(cn0top4 - inviatoTop4) >= 1f) {
                        inviatoTop4 = cn0top4;
                        visti = n; usati = u; forti = f; effemeridi = e; cn0max = m;
                        JSObject o = new JSObject(); o.put("visti", visti); o.put("usati", usati); o.put("forti", forti); o.put("effemeridi", effemeridi); o.put("cn0max", Math.round(cn0max));
                        o.put("cn0top4", Math.round(cn0top4 * 10) / 10.0); o.put("sistemi", sistemi);
                        notifyListeners("satelliti", o);
                    }
                }
                @Override public void onStopped() { visti = 0; usati = 0; forti = 0; }
            };
        }
    }

    private boolean haGps() { return getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS); }
    /** Il sistema offre questa fonte? Un tablet senza ricevitore può avere lo stesso la fonte «gps»: la crea un'app che
     *  passa ad Android la posizione di un GPS esterno. Prima (fino alla 0.28.1) in quel caso non la si ascoltava. */
    private boolean esiste(String p) { try { return lm != null && lm.getAllProviders().contains(p); } catch (Exception e) { return false; } }
    /** Posizione «fusa» di Android 12 e successivi: unisce le fonti che il dispositivo ha (rete Wi-Fi, celle, sensori). */
    private static final String FUSA = "fused";
    private boolean usaFusa() { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !haGps() && esiste(FUSA); }
    private boolean acceso(String p) { try { return lm != null && lm.isProviderEnabled(p); } catch (Exception e) { return false; } }

    private JSObject stato() {
        JSObject o = new JSObject();
        o.put("gpsPresente", haGps());
        o.put("gpsFonte", esiste(LocationManager.GPS_PROVIDER));
        o.put("gpsSimulato", gpsSimulato);
        o.put("fusa", usaFusa());
        o.put("gpsAcceso", acceso(LocationManager.GPS_PROVIDER));
        o.put("reteAccesa", acceso(LocationManager.NETWORK_PROVIDER));
        o.put("precisa", getPermissionState("precisa") == PermissionState.GRANTED);
        o.put("approssimativa", getPermissionState("approssimativa") == PermissionState.GRANTED);
        o.put("attivo", attivo);
        o.put("visti", visti);
        o.put("usati", usati);
        o.put("forti", forti);
        o.put("effemeridi", effemeridi);
        o.put("cn0max", Math.round(cn0max));
        o.put("cn0top4", Math.round(cn0top4 * 10) / 10.0);
        o.put("sistemi", sistemi);
        o.put("fixGps", fixGps);
        o.put("fixRete", fixRete);
        long ora = SystemClock.elapsedRealtime();
        o.put("etaGpsS", ultimoGpsMs > 0 ? (ora - ultimoGpsMs) / 1000.0 : -1);
        o.put("etaReteS", ultimoReteMs > 0 ? (ora - ultimoReteMs) / 1000.0 : -1);
        o.put("attesaS", attivo ? (ora - avvioMs) / 1000.0 : 0);
        o.put("primoFixS", primoFixMs > 0 ? (primoFixMs - avvioMs) / 1000.0 : -1);
        o.put("errore", errore);
        o.put("android", Build.VERSION.SDK_INT);
        o.put("servizio", PosizioneServizio.attivo);
        o.put("erroreServizio", PosizioneServizio.errore);
        o.put("notifiche", Build.VERSION.SDK_INT < 33 || getPermissionState("notifiche") == PermissionState.GRANTED);
        o.put("primoPiano", primoPiano);
        o.put("secondoPianoS", (secondoPianoMs + (primoPiano ? 0 : ora - pausaDaMs)) / 1000.0);
        o.put("termico", termico());
        o.put("termicoMax", termicoMax);
        o.put("memoria", bN);
        o.put("nInterruzioni", nInterruzioni);
        o.put("interruzioneMaxS", Math.round(interruzioneMaxS * 10) / 10.0);
        o.put("interruzioni", interruzioni);
        o.put("modello", Build.MANUFACTURER + " " + Build.MODEL);
        return o;
    }

    private void inviaFix(Location l) {
        boolean gps = LocationManager.GPS_PROVIDER.equals(l.getProvider());
        long ora = SystemClock.elapsedRealtime();
        if (gps) {
            if (ultimoGpsMs > 0 && ora - ultimoGpsMs > PAUSA_MS) registraInterruzione(ora);
            gpsSimulato = daAltraApp(l);
            ultimoGpsMs = ora; fixGps++; if (primoFixMs == 0) primoFixMs = ora;
            ultimoGpsTempo = l.getTime(); usatiAlFix = usati; vistiAlFix = visti; cn0AlFix = cn0max; usatiMin = 99; pausaDalFix = !primoPiano;
            int t = termico(); if (t > termicoMax) termicoMax = t;
            memorizza(l);
        }
        else {
            ultimoReteMs = ora; fixRete++;
            if (ora - ultimoGpsMs < 5000 && ultimoGpsMs > 0) return;   // c'è il GPS: la rete non serve
        }
        JSObject o = new JSObject();
        o.put("lat", l.getLatitude());
        o.put("lon", l.getLongitude());
        o.put("fonte", gps ? "gps" : FUSA.equals(l.getProvider()) ? "fusa" : "rete");
        if (gps && gpsSimulato) o.put("esterno", true);
        o.put("tempo", l.getTime());
        if (l.hasAccuracy()) o.put("prec", l.getAccuracy());
        if (l.hasAltitude()) o.put("alt", l.getAltitude());             // sull'ellissoide WGS84, come nella WebView
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && l.hasVerticalAccuracy()) o.put("precAlt", l.getVerticalAccuracyMeters());
        if (l.hasSpeed()) o.put("vel", l.getSpeed());
        if (l.hasBearing()) o.put("rotta", l.getBearing());
        o.put("etaS", (ora - l.getElapsedRealtimeNanos() / 1000000L) / 1000.0);
        o.put("inviato", System.currentTimeMillis());
        o.put("visti", visti);
        o.put("usati", usati);
        notifyListeners("fix", o);
    }

    @SuppressWarnings("deprecation")
    private static boolean daAltraApp(Location l) { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? l.isMock() : l.isFromMockProvider(); }

    private int termico() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return -1;
        try { PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE); return pm == null ? -1 : pm.getCurrentThermalStatus(); }
        catch (Exception e) { return -1; }
    }

    private void memorizza(Location l) {
        int i = (bInizio + bN) % MAX;
        if (bN == MAX) bInizio = (bInizio + 1) % MAX; else bN++;
        bT[i] = l.getTime(); bLat[i] = l.getLatitude(); bLon[i] = l.getLongitude();
        bAlt[i] = l.hasAltitude() ? l.getAltitude() : Double.NaN;
        bPrec[i] = l.hasAccuracy() ? l.getAccuracy() : Float.NaN;
        bVel[i] = l.hasSpeed() ? l.getSpeed() : Float.NaN;
        bRotta[i] = l.hasBearing() ? l.getBearing() : Float.NaN;
    }

    private void registraInterruzione(long ora) {
        double s = (ora - ultimoGpsMs) / 1000.0;
        nInterruzioni++; if (s > interruzioneMaxS) interruzioneMaxS = s;
        JSObject g = new JSObject();
        g.put("inizio", ultimoGpsTempo);
        g.put("durataS", Math.round(s * 10) / 10.0);
        g.put("usatiPrima", usatiAlFix);
        g.put("vistiPrima", vistiAlFix);
        g.put("cn0Prima", Math.round(cn0AlFix));
        g.put("usatiMin", usatiMin == 99 ? -1 : usatiMin);
        g.put("secondoPiano", pausaDalFix || !primoPiano);
        g.put("termico", termico());
        if (interruzioni.length() >= 40) interruzioni.remove(0);
        interruzioni.put(g);
    }

    @PluginMethod
    public void stato(PluginCall call) { call.resolve(stato()); }

    /** Posizioni del GPS dopo un istante (ms, ora del GPS): [tempo, lat, lon, alt, prec, vel, rotta], dalla più vecchia. */
    @PluginMethod
    public void arretrati(PluginCall call) {
        double dopo = call.getDouble("dopo", 0.0);
        JSArray out = new JSArray();
        for (int k = 0; k < bN; k++) {
            int i = (bInizio + k) % MAX;
            if (bT[i] <= dopo) continue;
            JSArray r = new JSArray();
            r.put(bT[i]);
            // valori assenti come null (JSON non ammette NaN); put(Object) non lancia eccezioni
            r.put((Object) Double.valueOf(bLat[i])); r.put((Object) Double.valueOf(bLon[i]));
            r.put(Double.isNaN(bAlt[i]) ? JSObject.NULL : (Object) Double.valueOf(bAlt[i]));
            r.put(Float.isNaN(bPrec[i]) ? JSObject.NULL : (Object) Double.valueOf(bPrec[i]));
            r.put(Float.isNaN(bVel[i]) ? JSObject.NULL : (Object) Double.valueOf(bVel[i]));
            r.put(Float.isNaN(bRotta[i]) ? JSObject.NULL : (Object) Double.valueOf(bRotta[i]));
            out.put(r);
        }
        JSObject o = new JSObject(); o.put("fix", out);
        call.resolve(o);
    }

    @PluginMethod
    public void avvia(PluginCall call) {
        if (getPermissionState("precisa") != PermissionState.GRANTED && getPermissionState("approssimativa") != PermissionState.GRANTED) {
            requestAllPermissions(call, "dopoPermesso");
            return;
        }
        // Android 13 e successivi: la notifica del servizio va chiesta a parte (una volta per sessione)
        if (Build.VERSION.SDK_INT >= 33 && !chiestoNotifiche && getPermissionState("notifiche") != PermissionState.GRANTED) {
            chiestoNotifiche = true;
            requestPermissionForAlias("notifiche", call, "dopoNotifiche");
            return;
        }
        parti(call);
    }

    @PermissionCallback
    private void dopoNotifiche(PluginCall call) { parti(call); }

    @PermissionCallback
    private void dopoPermesso(PluginCall call) {
        if (getPermissionState("precisa") != PermissionState.GRANTED && getPermissionState("approssimativa") != PermissionState.GRANTED) {
            call.reject("permesso negato", "NEGATO");
            return;
        }
        parti(call);
    }

    @SuppressWarnings("MissingPermission")   // i permessi si controllano qui sopra e in stato(); SecurityException gestita
    private void parti(PluginCall call) {
        ferma();
        errore = "";
        visti = 0; usati = 0; forti = 0; effemeridi = 0; cn0max = 0f; cn0top4 = 0f; sistemi = 0; inviatoTop4 = 0f; fixGps = 0; fixRete = 0; ultimoGpsMs = 0; ultimoReteMs = 0; primoFixMs = 0;
        bInizio = 0; bN = 0; nInterruzioni = 0; interruzioneMaxS = 0; usatiMin = 99; termicoMax = -1; secondoPianoMs = 0;
        while (interruzioni.length() > 0) interruzioni.remove(0);
        avvioMs = SystemClock.elapsedRealtime();
        Looper main = Looper.getMainLooper();
        try {
            boolean precisa = getPermissionState("precisa") == PermissionState.GRANTED;
            if (precisa && esiste(LocationManager.GPS_PROVIDER) && acceso(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, ascoltoGps, main);
                if (satelliti != null) lm.registerGnssStatusCallback(satelliti, new Handler(main));
            }
            if (acceso(LocationManager.NETWORK_PROVIDER)) lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, haGps() ? 5000L : 2000L, 0f, ascoltoRete, main);
            // senza ricevitore GPS: la posizione fusa di Android, di solito più pronta della sola rete
            if (usaFusa() && acceso(FUSA)) lm.requestLocationUpdates(FUSA, 1000L, 0f, ascoltoRete, main);
            attivo = true;
            avviaServizio();
        } catch (SecurityException e) {
            errore = "permesso: " + e.getMessage();
        } catch (Exception e) {
            errore = e.getClass().getSimpleName() + ": " + e.getMessage();
        }
        call.resolve(stato());
    }

    private void avviaServizio() {
        try {
            Intent i = new Intent(getContext(), PosizioneServizio.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getContext().startForegroundService(i); else getContext().startService(i);
        } catch (Exception e) {
            PosizioneServizio.errore = e.getClass().getSimpleName() + ": " + e.getMessage();
        }
    }

    private void fermaServizio() {
        try { getContext().stopService(new Intent(getContext(), PosizioneServizio.class)); } catch (Exception e) { /* già fermo */ }
    }

    @Override
    protected void handleOnPause() {
        primoPiano = false; pausaDaMs = SystemClock.elapsedRealtime(); pausaDalFix = true;
    }

    @Override
    protected void handleOnResume() {
        if (!primoPiano) secondoPianoMs += SystemClock.elapsedRealtime() - pausaDaMs;
        primoPiano = true;
    }

    private void ferma() {
        fermaServizio();
        if (lm == null) return;
        try { lm.removeUpdates(ascoltoGps); } catch (Exception e) { /* non registrato */ }
        try { lm.removeUpdates(ascoltoRete); } catch (Exception e) { /* non registrato */ }
        if (satelliti != null) try { lm.unregisterGnssStatusCallback(satelliti); } catch (Exception e) { /* non registrato */ }
        attivo = false;
    }

    @PluginMethod
    public void ferma(PluginCall call) { ferma(); call.resolve(stato()); }

    /** Apre le impostazioni dell'app (per passare a «posizione precisa») o quelle della posizione (GPS spento). */
    @PluginMethod
    public void impostazioni(PluginCall call) {
        String cosa = call.getString("cosa", "app");
        Intent i = "posizione".equals(cosa)
            ? new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(i); call.resolve(); } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @Override
    protected void handleOnDestroy() { ferma(); }
}
