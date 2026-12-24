// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Prova di ReteGps fuori da Android: ascolta e scrive ciò che riceve. Codice di fringuello79 di Avezzano.
package it.airplanning.nav;

public class ReteGpsProva {
    public static void main(String[] x) throws Exception {
        ReteGps r = new ReteGps(new ReteGps.Ascoltatore() {
            public void nmea(String riga, String da) { System.out.println("NMEA " + riga); }
            public void gdl90(byte[] p, String da) { StringBuilder s = new StringBuilder(); for (byte b : p) s.append(String.format("%02x", b)); System.out.println("GDL " + s); }
            public void stato(String t, boolean e) { System.out.println((e ? "ERRORE " : "STATO ") + t); }
        });
        int tcp = Integer.parseInt(x[0]);
        System.out.println("PORTE " + r.avvia(new int[] { 0 }, tcp > 0 ? "127.0.0.1" : x[1], Math.abs(tcp)));
        System.in.read();
        r.ferma(); Thread.sleep(200);
        System.out.println("FERMO");
    }
}
