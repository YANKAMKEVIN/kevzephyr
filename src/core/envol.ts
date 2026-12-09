/**
 * Envol d'une plume ramassée jusqu'à son compteur : trajectoire en arc, rotation et échelle.
 * Fonctions pures (testées dans tests/envol.test.ts) ; le dessin est dans src/ui/hud.ts.
 */

export interface Pt { x: number; y: number }

/** Durée de l'envol d'une plume jusqu'au compteur (ms). */
export const ENVOL_PLUME_MS = 760;

/** Plumes qu'il faut ramasser pour que le souffle grandisse. */
export const PLUMES_PAR_SOUFFLE = 10;

const easeInOut = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/**
 * Position de la plume à l'instant k (0 à 1) : un arc qui monte puis plonge vers le compteur,
 * en tournant sur elle-même et en rétrécissant jusqu'à la taille de l'icône.
 */
export function pointEnvol(de: Pt, vers: Pt, k: number): { x: number; y: number; angle: number; echelle: number } {
  const t = easeInOut(Math.min(1, Math.max(0, k)));
  const d = Math.hypot(vers.x - de.x, vers.y - de.y);
  // Point de contrôle : au-dessus du milieu, décalé vers l'extérieur pour un bel arc.
  const cx = (de.x + vers.x) / 2 + (de.x - vers.x) * 0.15;
  const cy = Math.min(de.y, vers.y) - Math.max(60, d * 0.3);
  const u = 1 - t;
  return {
    x: u * u * de.x + 2 * u * t * cx + t * t * vers.x,
    y: u * u * de.y + 2 * u * t * cy + t * t * vers.y,
    angle: -400 * t,
    echelle: 1.6 - 1.05 * t,
  };
}

/** Avancée vers le prochain souffle : plumes faites sur 10, ou « plein » quand le souffle est au maximum. */
export function progresSouffle(total: number, souffleMax: number, cap: number): { fait: number; sur: number; plein: boolean } {
  const plein = souffleMax >= cap;
  return { fait: plein ? PLUMES_PAR_SOUFFLE : total % PLUMES_PAR_SOUFFLE, sur: PLUMES_PAR_SOUFFLE, plein };
}
