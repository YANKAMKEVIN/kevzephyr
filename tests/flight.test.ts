import { describe, expect, it } from 'vitest';
import { glideRatio, newGlider, POLAR, resolveGround, sinkRate, stepFlight, takeOff, targetSpeed, LAND_MAX_SPEED } from '../src/flight/glider';

const calm = { vx: 0, vz: 0, w: 0 };

describe('modèle de vol', () => {
  it('la chute est minimale à la vitesse de finesse max', () => {
    expect(sinkRate(POLAR.vBest, 0)).toBeCloseTo(POLAR.sinkMin);
    expect(sinkRate(POLAR.vMax, 0)).toBeGreaterThan(sinkRate(POLAR.vBest, 0) * 2);
    expect(sinkRate(POLAR.vBest, 0.7)).toBeGreaterThan(sinkRate(POLAR.vBest, 0));
    expect(glideRatio(POLAR.vBest)).toBeGreaterThan(12);
  });

  it("l'assiette règle la vitesse visée", () => {
    expect(targetSpeed(0)).toBe(POLAR.vBest);
    expect(targetSpeed(1)).toBe(POLAR.vMax);
    expect(targetSpeed(-1)).toBe(POLAR.vMin);
  });

  it('plane en ligne droite en perdant peu de hauteur', () => {
    const s = newGlider(0, 200, 0, 0); s.perched = false;
    for (let i = 0; i < 600; i++) stepFlight(s, { turn: 0, pitch: 0, boost: false }, calm, 1 / 30);
    expect(s.x).toBeGreaterThan(240);
    expect(200 - s.y).toBeGreaterThan(10);
    expect(200 - s.y).toBeLessThan(25);
    expect(Math.abs(s.z)).toBeLessThan(1);
  });

  it('piquer échange de la hauteur contre de la vitesse', () => {
    const s = newGlider(0, 300, 0, 0); s.perched = false;
    for (let i = 0; i < 90; i++) stepFlight(s, { turn: 0, pitch: 1, boost: false }, calm, 1 / 30);
    expect(s.airspeed).toBeGreaterThan(18);
    expect(300 - s.y).toBeGreaterThan(15);
  });

  it('incliner fait tourner en cercle', () => {
    const s = newGlider(0, 300, 0, 0); s.perched = false;
    for (let i = 0; i < 300; i++) stepFlight(s, { turn: 1, pitch: -0.5, boost: false }, calm, 1 / 30);
    expect(s.heading).toBeGreaterThan(Math.PI * 2);
    expect(Math.hypot(s.x, s.z)).toBeLessThan(60);
  });

  it("monte dans l'ascendance, et l'élan consomme le souffle", () => {
    const s = newGlider(0, 100, 0, 0); s.perched = false;
    for (let i = 0; i < 300; i++) stepFlight(s, { turn: 1, pitch: -0.5, boost: false }, { vx: 0, vz: 0, w: 4 }, 1 / 30);
    expect(s.y).toBeGreaterThan(120);
    const y0 = s.y;
    for (let i = 0; i < 30; i++) stepFlight(s, { turn: 0, pitch: 0, boost: true }, calm, 1 / 30);
    expect(s.y).toBeGreaterThan(y0 + 2);
    expect(s.souffle).toBeLessThan(1);
  });

  it('se pose en douceur, rebondit si trop vite', () => {
    const s = newGlider(0, 10.3, 0, 0); s.perched = false;
    expect(resolveGround(s, 10)).toBe('land');
    expect(s.perched).toBe(true);
    const f = newGlider(0, 10.3, 0, 0); f.perched = false; f.airspeed = LAND_MAX_SPEED + 4;
    expect(resolveGround(f, 10)).toBe('bump');
    expect(f.perched).toBe(false);
    expect(f.y).toBeGreaterThan(10);
    expect(resolveGround(f, -Infinity)).toBe('none');
  });

  it('décolle depuis un perchoir', () => {
    const s = newGlider(0, 10, 0, 0);
    takeOff(s);
    expect(s.perched).toBe(false);
    expect(s.y).toBeGreaterThan(10);
  });
});
