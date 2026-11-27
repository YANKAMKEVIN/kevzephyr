/**
 * Masse d'air : thermiques, ascendances de falaise, rabattants, murailles de vent,
 * rivières de vent et colonne finale. Fonction pure de l'état de progression.
 */
import { clamp, smooth } from '../core/math';
import { REGIONS } from './regions';
import type { TerrainIndex } from './terrain';
import type { River, World } from './types';
import { islandRadius } from './terrain';

export interface AirFlags {
  /** Régions accessibles (murailles ouvertes). */
  unlocked: readonly boolean[];
  /** Sanctuaires réveillés (rivières actives). */
  awake: readonly boolean[];
  /** Colonne finale active. */
  column: boolean;
}

export interface Air { vx: number; vz: number; w: number; river: number; thermal: number; wall: number }

const CORRIDOR = 150;

/** Distance hors de la zone autorisée (≤ 0 : à l'intérieur) et direction de rappel. */
export function wallDistance(x: number, z: number, unlocked: readonly boolean[]): { out: number; tx: number; tz: number } {
  let best = Infinity, tx = 0, tz = 0;
  REGIONS.forEach((reg, i) => {
    if (!unlocked[i]) return;
    const d = Math.hypot(x - reg.cx, z - reg.cz) - reg.radius;
    if (d < best) { best = d; tx = reg.cx; tz = reg.cz; }
    const nx = REGIONS[i + 1];
    if (nx && unlocked[i + 1]) {
      const vx = nx.cx - reg.cx, vz = nx.cz - reg.cz, l2 = vx * vx + vz * vz;
      const t = clamp(((x - reg.cx) * vx + (z - reg.cz) * vz) / l2, 0, 1);
      const px = reg.cx + vx * t, pz = reg.cz + vz * t;
      const dc = Math.hypot(x - px, z - pz) - CORRIDOR;
      if (dc < best) { best = dc; tx = px; tz = pz; }
    }
  });
  return { out: best, tx, tz };
}

/** Position la plus proche sur l'axe d'une rivière : indice de segment, t, distance. */
export function riverProbe(rv: River, x: number, y: number, z: number): { d: number; i: number; t: number; px: number; py: number; pz: number } {
  let best = { d: Infinity, i: 0, t: 0, px: 0, py: 0, pz: 0 };
  for (let i = 0; i < rv.points.length - 1; i++) {
    const a = rv.points[i], b = rv.points[i + 1];
    const vx = b.x - a.x, vy = b.y - a.y, vz = b.z - a.z;
    const l2 = vx * vx + vy * vy + vz * vz || 1;
    const t = clamp(((x - a.x) * vx + (y - a.y) * vy + (z - a.z) * vz) / l2, 0, 1);
    const px = a.x + vx * t, py = a.y + vy * t, pz = a.z + vz * t;
    const d = Math.hypot(x - px, y - py, z - pz);
    if (d < best.d) best = { d, i, t, px, py, pz };
  }
  return best;
}

/** Région dont le cercle contient le point (ou la plus proche). */
export function regionAt(x: number, z: number): number {
  let best = 0, bd = Infinity;
  REGIONS.forEach((reg, i) => {
    const d = Math.hypot(x - reg.cx, z - reg.cz) / reg.radius;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

export function airAt(w: World, terrain: TerrainIndex, f: AirFlags, x: number, y: number, z: number, t: number): Air {
  const ri = regionAt(x, z);
  const reg = REGIONS[ri];
  let vx = Math.cos(reg.windDir) * reg.windSpeed, vz = Math.sin(reg.windDir) * reg.windSpeed;
  let wv = 0, river = -1, thermal = -1, calm = 0;

  // Thermiques (le centre oscille doucement).
  for (const th of w.thermals) {
    if (th.final && !f.column) continue;
    if (!f.unlocked[th.region]) continue;
    const cx = th.x + Math.sin(t * 0.05 + th.id) * 5, cz = th.z + Math.cos(t * 0.043 + th.id) * 5;
    const d = Math.hypot(x - cx, z - cz);
    if (d > th.r * 1.6 || y > th.top + 5) continue;
    const radial = Math.exp(-(d * d) / (th.r * th.r * 1.1));
    const vertical = 1 - smooth((y - (th.top - 35)) / 40);
    const lift = th.w * radial * vertical - (d > th.r ? 0.6 * smooth((d - th.r) / (th.r * 0.5)) : 0);
    if (radial > 0.25 && lift > 0.5) thermal = th.id;
    calm = Math.max(calm, radial * vertical);
    wv += lift;
  }
  // Au cœur d'un thermique, la bulle d'air emporte le vent : on y tourne sans dériver.
  vx *= 1 - 0.9 * calm;
  vz *= 1 - 0.9 * calm;

  // Falaises : ascendance au vent, rabattant sous le vent.
  if (reg.windSpeed > 0) {
    const wx = Math.cos(reg.windDir), wz = Math.sin(reg.windDir);
    for (const is of terrain.near(x, z)) {
      const dx = x - is.x, dz = z - is.z, dd = Math.hypot(dx, dz);
      const edge = islandRadius(is, Math.atan2(dz, dx));
      const band = dd - edge;
      if (band < -4 || band > 30 || y > is.top + 45 || y < is.top - 60) continue;
      const facing = -(dx * wx + dz * wz) / (dd || 1);
      const k = (1 - clamp(band / 30, 0, 1)) * (1 - clamp((y - is.top) / 45, 0, 1));
      if (facing > 0.25) wv += k * Math.min(3.2, reg.windSpeed * 0.8) * facing;
      else if (facing < -0.35) wv -= k * 1.4 * -facing;
    }
  }

  // Murailles de vent.
  const wall = wallDistance(x, z, f.unlocked);
  let wallK = 0;
  if (wall.out > 0) {
    wallK = clamp(wall.out / 60, 0, 1);
    const dx = wall.tx - x, dz = wall.tz - z, l = Math.hypot(dx, dz) || 1;
    vx += (dx / l) * 18 * wallK;
    vz += (dz / l) * 18 * wallK;
    wv -= 2.5 * wallK;
  }

  // Rivières de vent : elles dominent tout le reste.
  for (const rv of w.rivers) {
    if (!f.awake[rv.from]) continue;
    const pr = riverProbe(rv, x, y, z);
    // Les trois derniers segments ne portent plus : la rivière dépose le planeur à l'entrée.
    const last = rv.points.length - 4;
    if (pr.d > rv.radius || pr.i > last) continue;
    const a = rv.points[pr.i], b = rv.points[pr.i + 1];
    const lx = b.x - a.x, ly = b.y - a.y, lz = b.z - a.z, l = Math.hypot(lx, ly, lz) || 1;
    const core = 1 - smooth((pr.d - rv.radius * 0.6) / (rv.radius * 0.4));
    const ramp = pr.i === last ? 1 - smooth(pr.t) : 1;
    const k = core * ramp;
    vx = vx * (1 - k) + (lx / l) * rv.speed * k + (pr.px - x) * 0.8 * k;
    vz = vz * (1 - k) + (lz / l) * rv.speed * k + (pr.pz - z) * 0.8 * k;
    wv = wv * (1 - k) + ((ly / l) * rv.speed + (pr.py - y) * 1.2 + 1.2) * k;
    if (k > 0.3) river = rv.id;
    wallK *= 1 - k;
  }

  return { vx, vz, w: wv, river, thermal, wall: wallK };
}
