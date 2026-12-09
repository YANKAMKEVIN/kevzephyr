import { describe, expect, it } from 'vitest';
import { ENVOL_PLUME_MS, PLUMES_PAR_SOUFFLE, pointEnvol, progresSouffle } from '../src/core/envol';

describe('envol des plumes', () => {
  const de = { x: 200, y: 600 }, vers = { x: 60, y: 40 };

  it('part de la plume et arrive exactement sur le compteur', () => {
    const a = pointEnvol(de, vers, 0), b = pointEnvol(de, vers, 1);
    expect(a.x).toBeCloseTo(de.x); expect(a.y).toBeCloseTo(de.y);
    expect(b.x).toBeCloseTo(vers.x); expect(b.y).toBeCloseTo(vers.y);
  });

  it('monte en arc au-dessus de la ligne droite', () => {
    const m = pointEnvol(de, vers, 0.5);
    const droite = (de.y + vers.y) / 2;
    expect(m.y).toBeLessThan(droite);
  });

  it('tourne et rétrécit jusqu’à la taille de l’icône', () => {
    const a = pointEnvol(de, vers, 0), b = pointEnvol(de, vers, 1);
    expect(a.echelle).toBeGreaterThan(1.5);
    expect(b.echelle).toBeCloseTo(0.55);
    expect(Math.abs(b.angle)).toBeGreaterThan(300);
  });

  it('reste borné hors de [0, 1] et dure moins d’une seconde', () => {
    expect(pointEnvol(de, vers, -1)).toEqual(pointEnvol(de, vers, 0));
    expect(pointEnvol(de, vers, 2)).toEqual(pointEnvol(de, vers, 1));
    expect(ENVOL_PLUME_MS).toBeLessThan(1000);
  });

  it('compte les plumes vers le prochain souffle', () => {
    expect(progresSouffle(0, 1, 2.5)).toEqual({ fait: 0, sur: PLUMES_PAR_SOUFFLE, plein: false });
    expect(progresSouffle(7, 1, 2.5).fait).toBe(7);
    expect(progresSouffle(10, 1.25, 2.5).fait).toBe(0);
    expect(progresSouffle(23, 2.5, 2.5)).toEqual({ fait: PLUMES_PAR_SOUFFLE, sur: PLUMES_PAR_SOUFFLE, plein: true });
  });
});
