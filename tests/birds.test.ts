import { describe, expect, it } from 'vitest';
import { BIRDS, flap, flockTarget, formation } from '../src/render/birds';
import { chimeWave, CHIME_LIFE } from '../src/render/props';

describe('volée d\'oiseaux', () => {
  it('vole en V : un chef de file, puis des paires symétriques de plus en plus en retrait', () => {
    expect(formation(0)).toEqual({ fwd: 0, side: 0, up: 0 });
    for (let i = 1; i < BIRDS; i += 2) {
      const a = formation(i), b = formation(i + 1);
      expect(a.side).toBeCloseTo(-b.side);
      expect(a.fwd).toBe(b.fwd);
      expect(a.fwd).toBeLessThan(0);
    }
    expect(formation(3).fwd).toBeLessThan(formation(1).fwd);
  });

  it('bat des ailes fort pendant l\'élan, plane le plus souvent sinon', () => {
    const span = (effort: number) => {
      let lo = Infinity, hi = -Infinity, still = 0;
      for (let t = 0; t < 20; t += 0.01) {
        const a = flap(t, 2, effort);
        lo = Math.min(lo, a); hi = Math.max(hi, a);
        if (Math.abs(a - 0.12) < 0.02) still++;
      }
      return { amp: hi - lo, still };
    };
    const boost = span(1), glide = span(0);
    expect(boost.amp).toBeGreaterThan(1);
    expect(glide.still).toBeGreaterThan(boost.still * 5);
  });

  it('accompagne le planeur en vol, tourne au-dessus de lui quand il est posé', () => {
    const s = { x: 100, y: 50, z: -20, heading: 0, perched: false };
    const f = flockTarget(s, 3);
    const d = Math.hypot(f.x - s.x, f.z - s.z);
    expect(d).toBeGreaterThan(30);
    expect(d).toBeLessThan(60);
    expect(f.x).toBeGreaterThan(s.x); // devant
    expect(f.heading).toBe(0);
    const p1 = flockTarget({ ...s, perched: true }, 0), p2 = flockTarget({ ...s, perched: true }, 5);
    expect(Math.hypot(p1.x - s.x, p1.z - s.z)).toBeCloseTo(46);
    expect(Math.hypot(p2.x - s.x, p2.z - s.z)).toBeCloseTo(46);
    expect(p1.y).toBeGreaterThan(s.y);
    expect(p2.x).not.toBeCloseTo(p1.x);
  });
});

describe('onde des carillons', () => {
  it('s\'élargit et s\'efface, puis disparaît', () => {
    const a = chimeWave(0.1)!, b = chimeWave(1)!;
    expect(b.scale).toBeGreaterThan(a.scale);
    expect(b.opacity).toBeLessThan(a.opacity);
    expect(chimeWave(-0.1)).toBeNull();
    expect(chimeWave(CHIME_LIFE)).toBeNull();
  });
});
