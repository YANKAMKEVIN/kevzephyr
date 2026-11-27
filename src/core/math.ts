/** Petits outils mathématiques partagés par la simulation et le rendu. */

export const TAU = Math.PI * 2;
export const G = 9.81;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };

/** Différence d'angle ramenée dans ]-π, π]. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

export const wrapAngle = (a: number): number => angleDiff(0, a);
export const dist2 = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
export const dist3 = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): number =>
  Math.hypot(ax - bx, ay - by, az - bz);

/** Approche exponentielle indépendante du pas de temps. */
export const approach = (cur: number, target: number, rate: number, dt: number): number =>
  target + (cur - target) * Math.exp(-rate * dt);

export interface P2 { x: number; z: number }
export interface P3 { x: number; y: number; z: number }

/** Distance d'un point au segment [a,b] (plan horizontal) et paramètre t ∈ [0,1]. */
export function segDist(px: number, pz: number, a: P2, b: P2): { d: number; t: number } {
  const vx = b.x - a.x, vz = b.z - a.z;
  const l2 = vx * vx + vz * vz || 1;
  const t = clamp(((px - a.x) * vx + (pz - a.z) * vz) / l2, 0, 1);
  return { d: Math.hypot(px - (a.x + vx * t), pz - (a.z + vz * t)), t };
}
