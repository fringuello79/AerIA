// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * File condivisi con AerIA da un'altra app (0.25.0): il bollettino NOTAM (PIB) di ENAV Self Briefing, in PDF o testo.
 * MainActivity passa qui l'intent ricevuto; il contenuto va alla pagina con l'evento «file» { nome, tipo, dati base64 },
 * conservato finché la pagina non si mette in ascolto (avvio a freddo). Al massimo 5 MB: un bollettino è molto meno.
 * Codice di fringuello79 di Avezzano.
 */
@CapacitorPlugin(name = "Condivisione")
public class CondivisionePlugin extends Plugin {
    static final int MAX_BYTES = 5 * 1024 * 1024;

    public void ricevi(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        // i dati dell'intent si leggono subito; il file fuori dal filo principale: può stare in rete (Drive, posta) e
        // non deve fermare l'interfaccia. Il permesso di lettura vale finché l'attività è viva.
        final String tipo0 = intent.getType() != null ? intent.getType() : "";
        final Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        final CharSequence testo = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        new Thread(() -> {
            try {
                String tipo = tipo0;
                String nome = "bollettino";
                byte[] dati = null;
                if (uri != null) {
                    nome = nomeDi(uri);
                    try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                        if (in == null) throw new Exception("file non leggibile");
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            if (out.size() > MAX_BYTES) throw new Exception("file troppo grande per un bollettino");
                        }
                        dati = out.toByteArray();
                    }
                } else if (testo != null) {
                    dati = testo.toString().getBytes(StandardCharsets.UTF_8);
                    tipo = "text/plain";
                    nome = "testo condiviso";
                }
                if (dati == null) return;
                JSObject f = new JSObject();
                f.put("nome", nome);
                f.put("tipo", tipo);
                f.put("dati", Base64.encodeToString(dati, Base64.NO_WRAP));
                notifyListeners("file", f, true);
            } catch (Exception e) {
                JSObject f = new JSObject();
                f.put("errore", "file condiviso non letto: " + e.getMessage());
                notifyListeners("file", f, true);
            }
        }, "aeria-condivisione").start();
    }

    private String nomeDi(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String s = c.getString(0);
                if (s != null && !s.isEmpty()) return s.replaceAll("[\\r\\n]", " ");
            }
        } catch (Exception ignored) {
            // nome non disponibile: va bene quello generico
        }
        return "bollettino";
    }
}
