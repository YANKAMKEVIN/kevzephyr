/**
 * Retours haptiques (vibrations courtes) sur les téléphones qui les prennent en charge.
 * Sans effet sur ordinateur ou là où l'API n'existe pas ; désactivables dans les réglages.
 */
export const HAPTICS = {
  bell: [14, 40, 22],
  shrine: [30, 70, 30, 70, 90],
  boost: 12,
  land: 22,
  bump: 40,
  souffle: [18, 50, 18],
  medal: [20, 60, 40],
  plume: 8,
  envol: [10, 40, 26],
} as const satisfies Record<string, number | readonly number[]>;

let enabled = true;
export const setHaptics = (on: boolean): void => { enabled = on; };

/** Lance une vibration ; renvoie false si elle n'a pas pu l'être (désactivée ou non prise en charge). */
export function buzz(pattern: number | readonly number[]): boolean {
  if (!enabled) return false;
  const nav = (globalThis as { navigator?: { vibrate?: (p: number | number[]) => boolean; userActivation?: { hasBeenActive: boolean } } }).navigator;
  if (!nav || typeof nav.vibrate !== 'function') return false;
  // Avant tout geste de l'utilisateur, le navigateur refuse (et le signale) : on ne tente pas.
  if (nav.userActivation && !nav.userActivation.hasBeenActive) return false;
  try { return nav.vibrate(typeof pattern === 'number' ? pattern : [...pattern]); } catch { return false; }
}
