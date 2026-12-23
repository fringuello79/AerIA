// AerIA VFR · © 2026 fringuello79 (Avezzano). Tutti i diritti riservati.
// Punto di vista della carta 3D contro il rilievo (dalla 0.28.1): la camera non entra mai nei monti e, in volo, sale
// quanto basta perché un crinale alle spalle dell'aereo non copra la vista davanti.
// Regole pure, in coordinate della scena (y in alto): il disegno è in app.js. Codice originale di fringuello79 di Avezzano.

export const CAM_CLEAR = 0.15;      // distanza minima della camera dal rilievo disegnato (unità della scena)
const SIGHT = [0.2, 0.35, 0.5, 0.65, 0.8, 1];   // frazioni della linea aereo → camera dove si controlla il rilievo

// Quota della camera libera: mai sotto il rilievo + CAM_CLEAR. topY = rilievo disegnato sotto la camera (o -Infinity)
export const aboveGround = (y, topY, clear = CAM_CLEAR) => (Number.isFinite(topY) ? Math.max(y, topY + clear) : y);

// Quota della camera che segue l'aereo. plane e cam = { x, y, z }; topAt(x, z) → rilievo disegnato o -Infinity.
// Se un crinale tra aereo e camera taglia la linea di vista, la camera si alza fino a scavalcarlo, al massimo di maxRise
// sopra l'aereo (oltre, meglio una vista in parte coperta che una dall'alto a picco); mai comunque dentro il rilievo.
export function followHeight(plane, cam, topAt, { clear = CAM_CLEAR, maxRise = Infinity } = {}) {
  let y = cam.y;
  for (const s of SIGHT) {
    const top = topAt(plane.x + (cam.x - plane.x) * s, plane.z + (cam.z - plane.z) * s);
    if (Number.isFinite(top)) y = Math.max(y, plane.y + (top + clear - plane.y) / s);
  }
  return aboveGround(Math.min(y, Math.max(cam.y, plane.y + maxRise)), topAt(cam.x, cam.z), clear);
}
