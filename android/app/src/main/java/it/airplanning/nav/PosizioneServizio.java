// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/**
 * Servizio «in primo piano» con la notifica «GPS attivo» (dalla 0.27.0).
 *
 * Senza questo servizio Android considera l'app «in secondo piano» appena si spegne lo schermo o si apre un'altra app
 * (anche solo per un momento) e da Android 10 le dà la posizione poche volte all'ora: in volo la posizione «va e
 * viene» e la traccia ha dei buchi. Con un servizio di tipo «location» avviato mentre l'app è aperta, l'app continua a
 * ricevere una posizione al secondo finché il pilota non ferma il GPS. Il servizio non legge la posizione: la legge
 * PosizionePlugin; qui c'è solo la notifica che tiene l'app in primo piano per Android.
 * Codice originale di fringuello79 di Avezzano.
 */
public class PosizioneServizio extends Service {
    static final String CANALE = "aeria-volo";
    static final int ID = 7301;
    /** Esito dell'ultimo avvio, letto dal modulo della posizione per la diagnosi: "" se è andato bene. */
    static volatile String errore = "";
    static volatile boolean attivo = false;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null && nm.getNotificationChannel(CANALE) == null) {
                NotificationChannel c = new NotificationChannel(CANALE, "Volo con il GPS", NotificationManager.IMPORTANCE_LOW);
                c.setDescription("Posizione GPS attiva anche a schermo spento, finché il GPS di AerIA non si ferma");
                c.setShowBadge(false);
                nm.createNotificationChannel(c);
            }
            Intent apri = getPackageManager().getLaunchIntentForPackage(getPackageName());
            PendingIntent pi = apri == null ? null : PendingIntent.getActivity(this, 0, apri,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CANALE) : new Notification.Builder(this);
            b.setContentTitle("AerIA VFR: GPS attivo")
                .setContentText("La posizione resta attiva anche a schermo spento. Tocca per tornare alla carta.")
                .setSmallIcon(R.drawable.ic_stat_volo)
                .setOngoing(true)
                .setOnlyAlertOnce(true);
            if (pi != null) b.setContentIntent(pi);
            Notification n = b.build();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(ID, n);
            attivo = true;
            errore = "";
        } catch (Exception e) {
            // Android può rifiutare l'avvio (per esempio se l'app non è in primo piano): il GPS funziona lo stesso,
            // ma solo con l'app aperta. La diagnosi lo dice.
            attivo = false;
            errore = e.getClass().getSimpleName() + ": " + e.getMessage();
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        attivo = false;
        super.onDestroy();
    }
}
