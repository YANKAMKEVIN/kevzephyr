import { describe, expect, it } from 'vitest';
import { Game, medalFor, SOUFFLE_CAP, type GameEvent, type GameInput } from '../src/game/game';
import { EYE, REGIONS } from '../src/world/regions';

const idle: GameInput = { turn: 0, pitch: 0, boost: false, takeoff: false };
const flyAt = (g: Game, x: number, y: number, z: number) => Object.assign(g.glider, { x, y, z, perched: false });
const types = (ev: GameEvent[]) => ev.map((e) => e.type);

describe('progression', () => {
  it('commence posé sur le Nid, seule la première région est ouverte', () => {
    const g = new Game();
    expect(g.glider.perched).toBe(true);
    expect(g.unlocked).toEqual(REGIONS.map((_, i) => i === 0));
    expect(g.objective()?.kind).toBe('bell');
  });

  it('décolle avec la commande ou l\'élan', () => {
    const g = new Game();
    g.step({ ...idle, takeoff: true }, 0.1);
    expect(g.glider.perched).toBe(false);
    expect(types(g.drain())).toContain('takeoff');
  });

  it('fait sonner un carillon en passant à proximité', () => {
    const g = new Game();
    const b = g.world.bells.find((x) => x.region === 0)!;
    flyAt(g, b.x, b.y, b.z);
    g.step(idle, 1 / 30);
    expect(g.rung.has(b.id)).toBe(true);
    expect(types(g.drain())).toContain('bell');
  });

  it("le sanctuaire ne s'éveille qu'une fois tous les carillons sonnés", () => {
    const g = new Game();
    const s = g.world.shrines[0];
    flyAt(g, s.x, s.y, s.z);
    g.step(idle, 1 / 30);
    expect(g.awake[0]).toBe(false);
    for (const id of g.regionBells(0)) g.rung.add(id);
    expect(g.objective()?.kind).toBe('shrine');
    flyAt(g, s.x, s.y, s.z);
    g.step(idle, 1 / 30);
    expect(g.awake[0]).toBe(true);
    expect(g.unlocked[1]).toBe(true);
    expect(types(g.drain())).toContain('shrine');
    expect(g.frontier).toBe(1);
  });

  it('la colonne puis l\'Œil terminent l\'histoire', () => {
    const g = new Game();
    g.unlocked = REGIONS.map(() => true);
    g.awake = g.awake.map(() => true);
    const last = REGIONS.length - 1;
    const ids = g.regionBells(last);
    for (const id of ids.slice(0, -1)) g.rung.add(id);
    const b = g.world.bells[ids[ids.length - 1]];
    flyAt(g, b.x, b.y, b.z);
    g.step(idle, 1 / 30);
    expect(g.column).toBe(true);
    expect(g.objective()?.kind).toBe('eye');
    flyAt(g, EYE.x, EYE.y, EYE.z);
    g.step(idle, 1 / 30);
    expect(g.ended).toBe(true);
    expect(g.objective()).toBeNull();
    expect(types(g.drain())).toEqual(expect.arrayContaining(['column', 'eye']));
  });

  it('tomber dans la brume ramène au dernier perchoir', () => {
    const g = new Game();
    const p = { ...g.lastPerch };
    flyAt(g, p.x + 300, -20, p.z);
    g.step(idle, 1 / 30);
    expect(g.glider.perched).toBe(true);
    expect(g.glider.x).toBeCloseTo(p.x);
    expect(g.stats.mists).toBe(1);
    expect(types(g.drain())).toContain('mist');
  });

  it('dix plumes agrandissent la jauge de souffle', () => {
    const g = new Game();
    g.unlocked = REGIONS.map(() => true);
    for (const p of g.world.plumes.slice(0, 10)) { flyAt(g, p.x, p.y, p.z); g.step(idle, 1 / 30); }
    expect(g.plumes.size).toBe(10);
    expect(g.glider.souffleMax).toBeCloseTo(1.25);
    expect(types(g.drain())).toContain('souffle');
    for (const p of g.world.plumes) { flyAt(g, p.x, p.y, p.z); g.step(idle, 1 / 30); }
    expect(g.glider.souffleMax).toBeLessThanOrEqual(SOUFFLE_CAP);
  });

  it('se poser sur une île à cairn révèle un panorama', () => {
    const g = new Game();
    const is = g.world.islands.find((i) => i.cairn && i.region === 0)!;
    const h = g.terrain.ground(is.x, is.z).h;
    flyAt(g, is.x, h + 0.5, is.z);
    g.glider.airspeed = 12;
    g.hop = 0;
    g.step(idle, 1 / 30);
    expect(g.vistas.has(0)).toBe(true);
    expect(types(g.drain())).toEqual(expect.arrayContaining(['land', 'vista']));
  });

  it("les couronnes : départ, passages dans l'ordre, médaille", () => {
    const g = new Game();
    const c = g.world.courses[0];
    for (const r of c.rings) { flyAt(g, r.x, r.y, r.z); g.step(idle, 1); }
    const ev = g.drain();
    const done = ev.find((e) => e.type === 'course');
    expect(done).toBeDefined();
    expect(g.courseBest[0]).toBeGreaterThan(0);
    expect(medalFor(c, c.gold)).toBe('or');
    expect(medalFor(c, c.silver)).toBe('argent');
    expect(medalFor(c, c.bronze * 1.5)).toBeNull();
  });
});
