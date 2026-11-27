import { describe, expect, it } from 'vitest';
import { angleDiff, approach, clamp, segDist, smooth } from '../src/core/math';
import { fbm, hash2, mulberry32, noise2 } from '../src/core/rng';

describe('outils mathématiques', () => {
  it('angleDiff reste dans ]-π, π]', () => {
    expect(angleDiff(0, Math.PI * 3)).toBeCloseTo(Math.PI);
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(-0.2);
    expect(angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
  });
  it('clamp, smooth et approach', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(smooth(-1)).toBe(0);
    expect(smooth(0.5)).toBeCloseTo(0.5);
    expect(approach(0, 10, 100, 1)).toBeCloseTo(10);
  });
  it('distance à un segment', () => {
    const r = segDist(5, 3, { x: 0, z: 0 }, { x: 10, z: 0 });
    expect(r.d).toBeCloseTo(3);
    expect(r.t).toBeCloseTo(0.5);
  });
});

describe('hasard déterministe', () => {
  it('mulberry32 rejoue la même suite', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 50; i++) expect(a()).toBe(b());
  });
  it('bruit borné et continu', () => {
    for (let i = 0; i < 200; i++) {
      const v = fbm(i * 0.37, i * 0.11, 3);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(Math.abs(noise2(1.5, 2.5, 1) - noise2(1.5001, 2.5, 1))).toBeLessThan(0.01);
    expect(hash2(1, 2, 3)).toBe(hash2(1, 2, 3));
  });
});
