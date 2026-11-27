/**
 * Génération déterministe de l'archipel à partir d'une graine.
 * Les contraintes garantissent que tout est atteignable en vol plané :
 * chaque carillon a un thermique assez haut à moins de 200 m.
 */
import { mulberry32, range, type Rng } from '../core/rng';
import { clamp, type P2, type P3 } from '../core/math';
import { REGIONS, EYE, type RegionDef } from './regions';
import { islandHeight } from './terrain';
import type { Bell, Course, Island, Plume, River, Ring, Shrine, Thermal, World } from './types';

export const DEFAULT_SEED = 7;

const SHAPES: Record<RegionDef['shape'], { r: [number, number]; cone: number; bump: number; count: number; spacing: number; dh: number }> = {
  prairie: { r: [34, 62], cone: 0.12, bump: 7, count: 8, spacing: 120, dh: 40 },
  verger: { r: [30, 56], cone: 0.1, bump: 6, count: 9, spacing: 110, dh: 60 },
  aiguilles: { r: [16, 30], cone: 1.4, bump: 4, count: 12, spacing: 85, dh: 110 },
  lanternes: { r: [28, 50], cone: 0.25, bump: 8, count: 9, spacing: 110, dh: 70 },
  recifs: { r: [22, 48], cone: 0.45, bump: 10, count: 10, spacing: 100, dh: 90 },
  sommet: { r: [26, 46], cone: 0.5, bump: 8, count: 8, spacing: 120, dh: 80 },
};

const polar = (reg: RegionDef, ang: number, k: number): P2 => ({ x: reg.cx + Math.cos(ang) * reg.radius * k, z: reg.cz + Math.sin(ang) * reg.radius * k });
const dirTo = (a: RegionDef, b: RegionDef): number => Math.atan2(b.cz - a.cz, b.cx - a.cx);

/** Tirage de points dans un disque avec distance minimale (Poisson simplifié). */
function scatter(r: Rng, reg: RegionDef, n: number, minD: number, avoid: P2[], kMax = 0.85, tries = 400): P2[] {
  const out: P2[] = [];
  for (let t = 0; t < tries && out.length < n; t++) {
    const a = r() * Math.PI * 2, k = Math.sqrt(r()) * kMax;
    const p = polar(reg, a, k);
    if ([...out, ...avoid].every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= minD)) out.push(p);
  }
  return out;
}

function makeTrees(r: Rng, is: Island, shape: RegionDef['shape']): P2[] {
  const dens = shape === 'verger' ? 0.010 : shape === 'aiguilles' ? 0.004 : shape === 'sommet' ? 0.003 : 0.006;
  const n = Math.min(40, Math.floor(Math.PI * is.r * is.r * dens));
  const trees: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * is.r * 0.62;
    if (is.kind === 'start' && d < is.r * 0.35) continue;
    trees.push({ x: Math.cos(a) * d, z: Math.sin(a) * d });
  }
  return trees;
}

export function generateWorld(seed = DEFAULT_SEED): World {
  const r = mulberry32(seed * 7919 + 13);
  const islands: Island[] = [];
  const thermals: Thermal[] = [];
  const bells: Bell[] = [];
  const plumes: Plume[] = [];
  const shrines: Shrine[] = [];
  const rivers: River[] = [];
  const courses: Course[] = [];
  const entries: P3[] = [];

  const addIsland = (ri: number, p: P2, rad: number, top: number, kind: Island['kind'], cone: number, bump: number): Island => {
    const is: Island = { id: islands.length, region: ri, kind, x: p.x, z: p.z, r: rad, top, seed: Math.floor(r() * 1e9), cone, bump, trees: [], cairn: false };
    is.trees = kind === 'shrine' ? [] : makeTrees(r, is, REGIONS[ri].shape);
    islands.push(is);
    return is;
  };
  const groundAt = (x: number, z: number): number => {
    let h = -Infinity;
    for (const is of islands) h = Math.max(h, islandHeight(is, x, z));
    return h;
  };

  REGIONS.forEach((reg, ri) => {
    const sh = SHAPES[reg.shape];
    const prev = REGIONS[ri - 1], next = REGIONS[ri + 1];
    const keyPts: P2[] = [];
    // Entrée de la région (au bout de la rivière précédente).
    const entry = prev ? polar(reg, dirTo(reg, prev), 0.7) : { x: reg.cx, z: reg.cz };
    entries.push({ ...entry, y: reg.baseH + 120 });
    keyPts.push(entry);
    // Île de départ / sanctuaire / pic.
    let special: Island;
    if (ri === 0) {
      special = addIsland(ri, { x: reg.cx - 40, z: reg.cz + 30 }, 58, reg.baseH + 20, 'start', 0.06, 4);
    }
    if (next) {
      const sp = polar(reg, dirTo(reg, next), 0.58);
      special = addIsland(ri, sp, 40, reg.baseH + 50, 'shrine', 0.05, 2);
      const facing = dirTo(reg, next);
      shrines.push({ region: ri, island: special.id, x: sp.x, y: special.top + 16, z: sp.z, facing });
      keyPts.push(sp);
    } else {
      special = addIsland(ri, { x: EYE.x, z: EYE.z + 0 }, 96, reg.baseH + 170, 'peak', 0.9, 10);
      keyPts.push({ x: EYE.x, z: EYE.z });
    }
    void special;
    // Îles ordinaires.
    const pts = scatter(r, reg, sh.count, sh.spacing, keyPts.map((p) => ({ ...p })), 0.88);
    for (const p of pts) {
      const rad = range(r, sh.r[0], sh.r[1]);
      addIsland(ri, p, rad, reg.baseH + range(r, 0, sh.dh), 'normal', sh.cone * range(r, 0.7, 1.3), sh.bump);
    }
    const normals = islands.filter((i) => i.region === ri && i.kind === 'normal');
    normals[Math.floor(r() * normals.length)].cairn = true;

    // Thermiques : un près de l'entrée, un près du sanctuaire, le reste dispersé.
    const tpts: P2[] = [];
    const nearPt = (p: P2, dmin: number, dmax: number): P2 => {
      const a = r() * Math.PI * 2, d = range(r, dmin, dmax);
      return { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d };
    };
    tpts.push(nearPt(entry, 30, 70));
    if (next) tpts.push(nearPt(shrines[shrines.length - 1], 60, 100));
    tpts.push(...scatter(r, reg, 4, 140, tpts, 0.8));
    for (const p of tpts) {
      thermals.push({ id: thermals.length, region: ri, x: p.x, z: p.z, r: range(r, 26, 34), w: range(r, 3.6, 5), top: reg.baseH + range(r, 170, 220) });
    }
    const regTh = thermals.filter((t) => t.region === ri);

    // Carillons : chacun à portée d'un thermique, dégagé du relief.
    const regBells: Bell[] = [];
    for (let b = 0, guard = 0; b < reg.bells && guard < 500; guard++) {
      const th = regTh[(b + guard) % regTh.length];
      const a = r() * Math.PI * 2, d = range(r, 50, 150);
      const x = th.x + Math.cos(a) * d, z = th.z + Math.sin(a) * d;
      const y = range(r, reg.baseH + 40, th.top - 50);
      const inside = Math.hypot(x - reg.cx, z - reg.cz) < reg.radius * 0.88;
      const clear = y > groundAt(x, z) + 18;
      const spaced = regBells.every((q) => Math.hypot(q.x - x, q.z - z) > 110);
      if (!inside || !clear || !spaced) continue;
      const bell = { id: bells.length, region: ri, x, y, z };
      bells.push(bell); regBells.push(bell); b++;
    }

    // Plumes : dix par région.
    for (let p = 0, guard = 0; p < 10 && guard < 400; guard++) {
      const q = polar(reg, r() * Math.PI * 2, Math.sqrt(r()) * 0.85);
      const y = reg.baseH + range(r, 10, 170);
      if (y < groundAt(q.x, q.z) + 8) continue;
      plumes.push({ id: plumes.length, region: ri, x: q.x, y, z: q.z }); p++;
    }

    // Parcours de couronnes : part du sommet d'un thermique et descend doucement.
    const th0 = regTh[regTh.length - 1];
    const rings: Ring[] = [];
    let cx = th0.x, cz = th0.z, cy = th0.top - 15, head = r() * Math.PI * 2;
    for (let k = 0, guard = 0; k < 6 && guard < 300; guard++) {
      const h2 = head + range(r, -0.7, 0.7), d = range(r, 90, 130);
      const nx = cx + Math.cos(h2) * d, nz = cz + Math.sin(h2) * d, ny = cy - range(r, 6, 10);
      if (Math.hypot(nx - reg.cx, nz - reg.cz) > reg.radius * 0.85 || ny < groundAt(nx, nz) + 15) { head += 0.9; continue; }
      rings.push({ x: nx, y: ny, z: nz, r: 9, heading: h2 });
      cx = nx; cz = nz; cy = ny; head = h2; k++;
    }
    let len = Math.hypot(rings[0].x - th0.x, rings[0].z - th0.z);
    for (let k = 1; k < rings.length; k++) len += Math.hypot(rings[k].x - rings[k - 1].x, rings[k].z - rings[k - 1].z);
    courses.push({ region: ri, rings, gold: Math.round(len / 17), silver: Math.round(len / 14), bronze: Math.round(len / 11) });
  });

  // Rivières de vent : du sanctuaire k vers l'entrée de la région k+1.
  for (let k = 0; k < REGIONS.length - 1; k++) {
    const s = shrines[k], e = entries[k + 1];
    const mx = (s.x + e.x) / 2, mz = (s.z + e.z) / 2;
    const nx = -(e.z - s.z), nz = e.x - s.x, nl = Math.hypot(nx, nz) || 1;
    const bend = (r() - 0.5) * 260;
    const c = { x: mx + (nx / nl) * bend, y: Math.max(s.y, e.y) + 40, z: mz + (nz / nl) * bend };
    const points: P3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, u = 1 - t;
      points.push({ x: u * u * s.x + 2 * u * t * c.x + t * t * e.x, y: u * u * s.y + 2 * u * t * c.y + t * t * e.y, z: u * u * s.z + 2 * u * t * c.z + t * t * e.z });
    }
    rivers.push({ id: k, from: k, to: k + 1, points, radius: 18, speed: 22 });
  }

  // Colonne finale vers l'Œil.
  thermals.push({ id: thermals.length, region: REGIONS.length - 1, x: EYE.x, z: EYE.z, r: 34, w: 7, top: EYE.y + 40, final: true });

  const st = islands.find((i) => i.kind === 'start')!;
  const sy = groundAt(st.x, st.z);
  return {
    seed, islands, thermals, bells, plumes, shrines, rivers, courses, entries,
    start: { x: st.x, y: clamp(sy, 0, 999), z: st.z, heading: dirTo(REGIONS[0], REGIONS[1]) },
  };
}
