// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
package it.airplanning.nav;

import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * GPS via Wi-Fi: riceve dalla rete locale le frasi NMEA 0183 (testo) e i messaggi GDL90 (binari) mandati da un telefono,
 * da un FLARM o da un ricevitore ADS-B. Serve ai tablet senza ricevitore GPS.
 * Due modi, anche insieme: ascolto UDP su più porte (chi manda conosce l'indirizzo del tablet o trasmette a tutti) e
 * collegamento TCP a un indirizzo (il telefono fa da server). Solo indirizzi della rete locale: niente da Internet.
 * Classe senza parti di Android, così si prova da sola (tests/retegps.test.js).
 * Codice originale di fringuello79 di Avezzano.
 */
public class ReteGps {
    public interface Ascoltatore {
        void nmea(String riga, String da);
        void gdl90(byte[] pacchetto, String da);
        void stato(String testo, boolean errore);
    }

    static final int MAX_RIGA = 200;
    private final Ascoltatore a;
    private final List<DatagramSocket> porte = new ArrayList<>();
    private volatile boolean acceso = false;
    private volatile Socket tcp;
    private int giro = 0;

    public ReteGps(Ascoltatore a) { this.a = a; }

    static boolean locale(InetAddress i) {
        if (i == null) return false;
        if (i.isSiteLocalAddress() || i.isLinkLocalAddress() || i.isLoopbackAddress()) return true;
        byte[] b = i.getAddress();
        return b.length == 16 && (b[0] & 0xfe) == 0xfc;   // IPv6 della rete locale (fc00::/7)
    }

    /** Avvia l'ascolto; restituisce le porte UDP aperte davvero (una può essere già usata da un'altra app). */
    public synchronized List<Integer> avvia(int[] udp, String host, int portaTcp) {
        ferma();
        acceso = true;
        final int g = ++giro;
        List<Integer> aperte = new ArrayList<>();
        for (int p : udp) {
            try {
                final DatagramSocket s = new DatagramSocket(null);
                s.setReuseAddress(true);
                s.setBroadcast(true);
                s.bind(new InetSocketAddress(p));
                porte.add(s); aperte.add(s.getLocalPort());
                filo(() -> leggiUdp(s, g), "gps-udp-" + p);
            } catch (Exception e) {
                a.stato("Porta " + p + " non disponibile: " + e.getMessage(), true);
            }
        }
        if (host != null && !host.trim().isEmpty() && portaTcp > 0) { final String h = host.trim(); filo(() -> leggiTcp(h, portaTcp, g), "gps-tcp"); }
        return aperte;
    }

    private static void filo(Runnable r, String nome) { Thread t = new Thread(r, nome); t.setDaemon(true); t.start(); }
    private boolean vivo(int g) { return acceso && g == giro; }

    private void leggiUdp(DatagramSocket s, int g) {
        byte[] b = new byte[4096];
        while (vivo(g)) {
            try {
                DatagramPacket p = new DatagramPacket(b, b.length);
                s.receive(p);
                if (!locale(p.getAddress())) continue;
                String da = p.getAddress().getHostAddress();
                byte[] d = java.util.Arrays.copyOfRange(b, p.getOffset(), p.getOffset() + p.getLength());
                if (d.length > 0 && d[0] == 0x7e) a.gdl90(d, da);
                else for (String r : new String(d, StandardCharsets.US_ASCII).split("[\\r\\n]+")) riga(r, da);
            } catch (Exception e) {
                if (!vivo(g) || s.isClosed()) return;
                attendi(200);
            }
        }
    }

    private void riga(String r, String da) {
        r = r.trim();
        if (r.startsWith("$") && r.length() <= MAX_RIGA) a.nmea(r, da);
    }

    private void leggiTcp(String host, int porta, int g) {
        boolean detto = false;
        while (vivo(g)) {
            Socket s = new Socket();
            try {
                InetAddress i = InetAddress.getByName(host);
                if (!locale(i)) { a.stato("Indirizzo " + host + " fuori dalla rete locale: non usato.", true); return; }
                tcp = s;
                s.connect(new InetSocketAddress(i, porta), 5000);
                s.setSoTimeout(15000);          // 15 s di silenzio: si ricollega
                a.stato("Collegato a " + host + ":" + porta, false); detto = false;
                InputStream in = s.getInputStream();
                StringBuilder riga = new StringBuilder();
                byte[] b = new byte[2048]; int n;
                while (vivo(g) && (n = in.read(b)) >= 0) for (int k = 0; k < n; k++) {
                    char c = (char) (b[k] & 0xff);
                    if (c == '\n' || c == '\r') { if (riga.length() > 0) riga(riga.toString(), host); riga.setLength(0); }
                    else if (riga.length() <= MAX_RIGA) riga.append(c);
                }
            } catch (Exception e) {
                if (vivo(g) && !detto) { a.stato("Nessun collegamento con " + host + ":" + porta + " (riprovo ogni 3 s)", true); detto = true; }
            } finally {
                try { s.close(); } catch (Exception e) { /* già chiuso */ }
            }
            attendi(3000);
        }
    }

    private static void attendi(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); } }

    public synchronized void ferma() {
        acceso = false; giro++;
        for (DatagramSocket s : porte) s.close();
        porte.clear();
        Socket t = tcp; tcp = null;
        if (t != null) try { t.close(); } catch (Exception e) { /* già chiuso */ }
    }
}
