import { describe, expect, it } from 'vitest';
import { generateWorld, DEFAULT_SEED } from '../src/world/gen';
import { REGIONS, EYE } from '../src/world/regions';
import { TerrainIndex, islandHeight } from '../src/world/terrain';
import { airAt, wallDistance } from '../src/world/air';

const w = generateWorld(DEFAULT_SEED);
const terrain = new TerrainIndex(w.islands);
const allOpen = { unlocked: REGIONS.map(() => true), awake: REGIONS.slice(1).map(() => true), column: true };
const closed = { unlocked: REGIONS.map((_, i) => i === 0), awake: REGIONS.slice(1).map(() => false), column: false };

describe("génération de l'archipel", () => {
  it('est déterministe', () => {
    expect(JSON.stringify(generateWorld(DEFAULT_SEED))).toBe(JSON.stringify(w));
    expect(JSON.stringify(generateWorld(3))).not.toBe(JSON.stringify(w));
  });

  it('contient le bon nombre de carillons, plumes, sanctuaires et rivières', () => {
    expect(w.bells.length).toBe(REGIONS.reduce((s, r) => s + r.bells, 0));
    expect(w.plumes.length).toBe(REGIONS.length * 10);
    expect(w.shrines.length).toBe(REGIONS.length - 1);
    expect(w.rivers.length).toBe(REGIONS.length - 1);
    expect(w.courses.length).toBe(REGIONS.length);
    for (const c of w.courses) expect(c.rings.length).toBe(6);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('graine %i : chaque carillon a un thermique assez haut à portée', (seed) => {
    const ww = generateWorld(seed);
    for (const b of ww.bells) {
      const ok = ww.thermals.some((t) => t.region === b.region && !t.final && Math.hypot(t.x - b.x, t.z - b.z) < 160 && t.top - 45 > b.y);
      expect(ok).toBe(true);
    }
  });

  it('les carillons et plumes flottent au-dessus du relief', () => {
    for (const b of w.bells) expect(b.y).toBeGreaterThan(terrain.ground(b.x, b.z).h + 15);
    for (const p of w.plumes) expect(p.y).toBeGreaterThan(terrain.ground(p.x, p.z).h + 5);
  });

  it('chaque région reste dans son cercle', () => {
    for (const is of w.islands) {
      const reg = REGIONS[is.region];
      expect(Math.hypot(is.x - reg.cx, is.z - reg.cz)).toBeLessThan(reg.radius);
    }
  });

  it("le départ est posé sur l'île du Nid", () => {
    const st = w.islands.find((i) => i.kind === 'start')!;
    expect(islandHeight(st, w.start.x, w.start.z)).toBeCloseTo(w.start.y, 0);
  });

  it("les rivières relient chaque sanctuaire à l'entrée de la région suivante", () => {
    for (const rv of w.rivers) {
      const a = rv.points[0], b = rv.points[rv.points.length - 1];
      expect(Math.hypot(a.x - w.shrines[rv.from].x, a.z - w.shrines[rv.from].z)).toBeLessThan(1);
      expect(Math.hypot(b.x - w.entries[rv.to].x, b.z - w.entries[rv.to].z)).toBeLessThan(1);
    }
  });

  it("la colonne finale monte jusqu'à l'Œil", () => {
    const col = w.thermals.find((t) => t.final)!;
    expect(col.top).toBeGreaterThan(EYE.y);
  });
});

describe("masse d'air", () => {
  it('un thermique porte en son centre', () => {
    const th = w.thermals.find((t) => t.region === 0)!;
    const a = airAt(w, terrain, allOpen, th.x, th.top - 80, th.z, 0);
    expect(a.w).toBeGreaterThan(2);
    expect(a.thermal).toBe(th.id);
  });

  it('les murailles repoussent vers la zone ouverte', () => {
    const reg = REGIONS[0];
    const x = reg.cx + reg.radius + 100, z = reg.cz;
    expect(wallDistance(x, z, closed.unlocked).out).toBeGreaterThan(0);
    const a = airAt(w, terrain, closed, x, 100, z, 0);
    expect(a.vx).toBeLessThan(-10);
    expect(a.w).toBeLessThan(0);
    expect(wallDistance(reg.cx, reg.cz, closed.unlocked).out).toBeLessThan(0);
  });

  it('une rivière active emporte le planeur, une rivière éteinte non', () => {
    const rv = w.rivers[0], p = rv.points[6], q = rv.points[7];
    const on = airAt(w, terrain, allOpen, p.x, p.y, p.z, 0);
    expect(on.river).toBe(0);
    const along = (on.vx * (q.x - p.x) + on.vz * (q.z - p.z)) / Math.hypot(q.x - p.x, q.z - p.z);
    expect(along).toBeGreaterThan(15);
    expect(airAt(w, terrain, closed, p.x, p.y, p.z, 0).river).toBe(-1);
  });

  it('la colonne finale ne porte que lorsqu\'elle est active', () => {
    const on = airAt(w, terrain, allOpen, EYE.x, EYE.y - 60, EYE.z, 0);
    const off = airAt(w, terrain, { ...allOpen, column: false }, EYE.x, EYE.y - 60, EYE.z, 0);
    expect(on.w).toBeGreaterThan(4);
    expect(off.w).toBeLessThan(1);
  });
});
