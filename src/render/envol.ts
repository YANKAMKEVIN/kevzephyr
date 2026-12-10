/**
 * L'envol (version 1.7) : quitter le perchoir devient un moment. La caméra part de plus bas, recule
 * et s'élève derrière le planeur, le champ de vision s'ouvre, une rafale de filets de vent passe,
 * un souffle monte avec l'arpège de la région et le téléphone vibre. Fonctions pures, testées dans
 * tests/envol-camera.test.ts ; renderer.ts, camera.ts et wind.ts les appliquent.
 */

/** Durée de l'envol (s). */
export const ENVOL_DUREE = 1.8;
/** Montée de la courbe (s) : l'effet est plein presque tout de suite. */
export const ENVOL_ATTAQUE = 0.18;

/** Intensité de l'envol (0 … 1) à t secondes du décollage : montée brève puis retombée douce. */
export function envolCourbe(t: number): number {
  if (!(t >= 0) || t >= ENVOL_DUREE) return 0;
  if (t < ENVOL_ATTAQUE) return t / ENVOL_ATTAQUE;
  const k = (t - ENVOL_ATTAQUE) / (ENVOL_DUREE - ENVOL_ATTAQUE);
  return Math.round((1 - k) * (1 - k) * 1000) / 1000;
}

export interface CamEnvol {
  /** Degrés ajoutés au champ de vision. */
  fov: number;
  /** Mètres ajoutés à la hauteur de la caméra (négatif : elle part d'en dessous). */
  hauteur: number;
  /** Mètres ajoutés à la distance derrière le planeur. */
  recul: number;
}

/**
 * Décalage de la caméra pendant l'envol. Au début elle est basse et proche (on voit l'aile
 * s'arracher du sol), puis elle recule et remonte à sa place à mesure que k retombe.
 * Mouvement réduit : seul le champ de vision s'ouvre, à moitié.
 */
export function camEnvol(k: number, reduit = false): CamEnvol {
  const v = Math.max(0, Math.min(1, Number.isFinite(k) ? k : 0));
  if (v === 0) return { fov: 0, hauteur: 0, recul: 0 };
  if (reduit) return { fov: 6 * v, hauteur: 0, recul: 0 };
  return { fov: 20 * v, hauteur: -3.2 * v, recul: 4 * v * (1 - v) * 2 };
}

/** Intensité des filets de vent pendant l'envol : la rafale prend le dessus sur le vent de croisière. */
export function rafale(base: number, k: number): number {
  return Math.max(base, Math.min(1, 0.95 * Math.max(0, k)));
}

/** Notes (demi-tons au-dessus de la tonique de la région) de l'arpège qui accompagne l'envol. */
export const ARPEGE_ENVOL = [0, 7, 12, 16, 19] as const;
