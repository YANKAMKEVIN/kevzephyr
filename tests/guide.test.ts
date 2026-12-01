import { describe, expect, it } from 'vitest';
import { guideStep, turnLearned, turnProgress, TURN_TO_LEARN, HAND_PATH } from '../src/game/guide';

const base = { done: false, bot: false, free: false, playing: true, perched: true };

describe('premier vol guidé', () => {
  it('posé au Nid : la main montre « Décoller » ; en l\'air : le virage', () => {
    expect(guideStep(base)).toBe('decoller');
    expect(guideStep({ ...base, perched: false })).toBe('virer');
  });

  it('rien à montrer une fois appris, au pilote automatique, en vol libre, ni hors du vol', () => {
    expect(guideStep({ ...base, done: true })).toBeNull();
    expect(guideStep({ ...base, bot: true })).toBeNull();
    expect(guideStep({ ...base, free: true })).toBeNull();
    expect(guideStep({ ...base, playing: false })).toBeNull();
  });

  it('un virage franc et tenu suffit, une pichenette ou le bâton au neutre non', () => {
    let acc = 0;
    for (let i = 0; i < 10; i++) acc = turnProgress(acc, 'virer', 0.1, 0.1);
    expect(acc).toBe(0);
    acc = turnProgress(acc, 'virer', -0.8, 0.2);
    expect(turnLearned(acc)).toBe(false);
    for (let t = 0; t < TURN_TO_LEARN; t += 0.1) acc = turnProgress(acc, 'virer', 0.9, 0.1);
    expect(turnLearned(acc)).toBe(true);
  });

  it('tourner posé (pour viser) ne compte pas comme le virage appris', () => {
    expect(turnProgress(0.5, 'decoller', 1, 1)).toBe(0);
    expect(turnProgress(0.5, null, 1, 1)).toBe(0);
  });

  it('la main fantôme est un tracé SVG fermé', () => {
    expect(HAND_PATH).toMatch(/^M[\d .a-zA-Z-]+z$/);
  });
});
