import { afterEach, describe, expect, it, vi } from 'vitest';
import { spawnOffset, streakLength, windIntensity } from '../src/render/wind';
import { buzz, HAPTICS, setHaptics } from '../src/core/haptics';
import { PANELS, trailingEdge } from '../src/render/glider';
import { mulberry32 } from '../src/core/rng';

describe('filets de vent', () => {
  it('un souffle léger en croisière, fort en piqué et pendant l\'élan', () => {
    const cruise = windIntensity(13, -1, false);
    expect(cruise).toBeGreaterThan(0.1);
    expect(cruise).toBeLessThan(0.3);
    expect(windIntensity(28, -2, false)).toBeGreaterThan(0.9);
    expect(windIntensity(13, -9, false)).toBeGreaterThan(cruise + 0.4);
    expect(windIntensity(13, 3, true)).toBeGreaterThan(0.8);
    expect(windIntensity(40, -40, true)).toBeLessThanOrEqual(1);
  });
  it('les filets s\'allongent avec la vitesse et l\'élan', () => {
    expect(streakLength(25, false)).toBeGreaterThan(streakLength(12, false));
    expect(streakLength(12, true)).toBeGreaterThan(streakLength(12, false));
  });
  it('ils naissent devant, jamais dans l\'axe du planeur', () => {
    const r = mulberry32(3);
    for (let i = 0; i < 500; i++) {
      const o = spawnOffset(r);
      expect(o.ahead).toBeGreaterThanOrEqual(25);
      expect(o.ahead).toBeLessThanOrEqual(80);
      expect(Math.abs(o.side)).toBeGreaterThanOrEqual(2.5);
    }
  });
});

describe('planeur peint', () => {
  it('aile symétrique, pointes relevées (dièdre), un panneau par intervalle', () => {
    const te = trailingEdge();
    expect(te).toHaveLength(PANELS.length + 1);
    for (let i = 0; i < te.length; i++) {
      const m = te[te.length - 1 - i];
      expect(te[i][0]).toBeCloseTo(m[0]);
      expect(te[i][2]).toBeCloseTo(-m[2]);
    }
    expect(te[0][1]).toBeGreaterThan(te[4][1]);
    expect([...PANELS]).toEqual([...PANELS].reverse());
  });
});

describe('vibrations', () => {
  afterEach(() => { vi.unstubAllGlobals(); setHaptics(true); });
  it('vibre quand c\'est possible, se tait sinon', () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate });
    expect(buzz(HAPTICS.bell)).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([14, 40, 22]);
    setHaptics(false);
    expect(buzz(HAPTICS.land)).toBe(false);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
  it('sans API de vibration (ordinateur, iPhone) : aucun plantage', () => {
    vi.stubGlobal('navigator', {});
    expect(buzz(HAPTICS.boost)).toBe(false);
    vi.stubGlobal('navigator', { vibrate: () => { throw new Error('refus'); } });
    expect(buzz(HAPTICS.boost)).toBe(false);
  });
});
