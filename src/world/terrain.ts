/** Relief des îles : hauteur du sol, île la plus proche. */
import { fbm } from '../core/rng';
import { smooth } from '../core/math';
import type { Island, World } from './types';

/** Rayon déformé de l'île selon l'angle (contours organiques). */
export function islandRadius(is: Island, ang: number): number {
  const n = fbm(Math.cos(ang) * 1.6 + 7, Math.sin(ang) * 1.6 + 3, is.seed, 3);
  return is.r * (0.78 + 0.44 * n);
}

/** Hauteur de la surface de l'île en (x,z), ou -Infinity hors de l'île. */
export function islandHeight(is: Island, x: number, z: number): number {
  const dx = x - is.x, dz = z - is.z;
  const dd = Math.hypot(dx, dz);
  if (dd > is.r * 1.25) return -Infinity;
  const rr = islandRadius(is, Math.atan2(dz, dx));
  const d = dd / rr;
  if (d >= 1) return -Infinity;
  const bumps = (fbm(x / 38, z / 38, is.seed + 17, 3) - 0.5) * is.bump * (1 - d * 0.6);
  const edge = smooth((d - 0.72) / 0.28) * Math.min(10, is.r * 0.2);
  return is.top - is.cone * d * d * is.r + bumps - edge;
}

/** Grille spatiale grossière pour accélérer les requêtes de sol. */
export class TerrainIndex {
  private cells = new Map<string, Island[]>();
  constructor(readonly islands: readonly Island[], private cell = 160) {
    for (const is of islands) {
      const r = is.r * 1.25;
      for (let cx = Math.floor((is.x - r) / cell); cx <= Math.floor((is.x + r) / cell); cx++)
        for (let cz = Math.floor((is.z - r) / cell); cz <= Math.floor((is.z + r) / cell); cz++) {
          const k = `${cx},${cz}`;
          const arr = this.cells.get(k);
          if (arr) arr.push(is); else this.cells.set(k, [is]);
        }
    }
  }
  near(x: number, z: number): readonly Island[] {
    return this.cells.get(`${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`) ?? [];
  }
  /** Hauteur du sol (max des îles) et île touchée. */
  ground(x: number, z: number): { h: number; island: Island | null } {
    let h = -Infinity, island: Island | null = null;
    for (const is of this.near(x, z)) {
      const v = islandHeight(is, x, z);
      if (v > h) { h = v; island = is; }
    }
    return { h, island };
  }
}

export function islandById(w: World, id: number): Island | undefined {
  return w.islands[id];
}
