import { describe, expect, it } from 'vitest';
import { ARPEGE_ENVOL, ENVOL_ATTAQUE, ENVOL_DUREE, camEnvol, envolCourbe, rafale } from '../src/render/envol';
import { HAPTICS } from '../src/core/haptics';

describe('l’envol : quitter le perchoir devient un moment', () => {
  it('monte vite, culmine, puis retombe à zéro en moins de deux secondes', () => {
    expect(envolCourbe(-0.1)).toBe(0);
    expect(envolCourbe(Number.NaN)).toBe(0);
    expect(envolCourbe(0)).toBe(0);
    expect(envolCourbe(ENVOL_ATTAQUE)).toBe(1);
    expect(envolCourbe(ENVOL_DUREE)).toBe(0);
    expect(ENVOL_DUREE).toBeLessThanOrEqual(2);
    let prev = 1;
    for (let t = ENVOL_ATTAQUE; t < ENVOL_DUREE; t += 0.05) {
      const v = envolCourbe(t);
      expect(v).toBeLessThanOrEqual(prev + 1e-9);
      prev = v;
    }
  });

  it('la caméra part d’en dessous, recule puis revient à sa place', () => {
    const plein = camEnvol(1);
    expect(plein.hauteur).toBeLessThan(0);
    expect(plein.fov).toBeGreaterThan(10);
    expect(camEnvol(0.5).recul).toBeGreaterThan(camEnvol(0.9).recul);
    expect(camEnvol(0)).toEqual({ fov: 0, hauteur: 0, recul: 0 });
    expect(camEnvol(5)).toEqual(camEnvol(1));
    expect(camEnvol(Number.NaN)).toEqual(camEnvol(0));
  });

  it('en mouvement réduit, la caméra ne bouge pas : seul le champ s’ouvre un peu', () => {
    const r = camEnvol(1, true);
    expect(r.hauteur).toBe(0);
    expect(r.recul).toBe(0);
    expect(r.fov).toBeGreaterThan(0);
    expect(r.fov).toBeLessThan(camEnvol(1).fov);
  });

  it('la rafale de vent prend le dessus sur le vent de croisière, sans le baisser', () => {
    expect(rafale(0.16, 1)).toBeCloseTo(0.95);
    expect(rafale(0.16, 0)).toBe(0.16);
    expect(rafale(1, 0.2)).toBe(1);
    expect(rafale(0.3, 2)).toBe(1);
  });

  it('sonne un arpège montant et vibre brièvement', () => {
    expect([...ARPEGE_ENVOL]).toEqual([...ARPEGE_ENVOL].sort((a, b) => a - b));
    const total = (HAPTICS.envol as readonly number[]).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThan(120);
  });
});
