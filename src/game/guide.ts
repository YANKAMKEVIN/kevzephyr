/**
 * Premier vol guidé, sans DOM (testable) : que montrer au joueur selon l'état du jeu.
 * 1. Posé au Nid : la main désigne « Décoller » (le reste s'assombrit).
 * 2. En l'air : la main montre comment virer au doigt (le bâton est invisible tant qu'on ne touche pas).
 * Le guidage s'arrête dès que le joueur a viré un instant, et ne revient plus (drapeau sauvegardé).
 */
export type GuideStep = 'decoller' | 'virer' | null;

export interface GuideContext {
  /** Le joueur a déjà fait son premier vol guidé (drapeau de la sauvegarde). */
  done: boolean;
  /** Pilote automatique ou vol libre : pas de guidage. */
  bot: boolean;
  free: boolean;
  /** En vol (ni titre, ni récit, ni pause, ni fin). */
  playing: boolean;
  perched: boolean;
}

export function guideStep(c: GuideContext): GuideStep {
  if (c.done || c.bot || c.free || !c.playing) return null;
  return c.perched ? 'decoller' : 'virer';
}

/** Temps de virage franc (s) qui prouve que le joueur sait diriger le planeur. */
export const TURN_TO_LEARN = 0.6;
/** Inclinaison demandée (bâton, flèches) pour compter comme un virage. */
export const TURN_MIN = 0.3;

/** Cumule le temps passé à virer franchement pendant l'étape « virer ». */
export function turnProgress(acc: number, step: GuideStep, turn: number, dt: number): number {
  if (step !== 'virer') return 0;
  return Math.abs(turn) >= TURN_MIN ? acc + dt : acc;
}

export const turnLearned = (acc: number): boolean => acc >= TURN_TO_LEARN;

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
