/** Palette d'ambiance : mélange des palettes de régions selon la position du planeur. */
import { Color } from 'three';
import { clamp } from '../core/math';
import { REGIONS, type Palette } from '../world/regions';

export interface Ambience {
  zenith: Color; horizon: Color; sun: Color; cloud: Color; cloudShade: Color; fog: Color; accent: Color;
  sunHeight: number;
}

const toC = (p: Palette): Ambience => ({
  zenith: new Color(p.zenith), horizon: new Color(p.horizon), sun: new Color(p.sun),
  cloud: new Color(p.cloud), cloudShade: new Color(p.cloudShade), fog: new Color(p.fog), accent: new Color(p.accent),
  sunHeight: p.sunHeight,
});
const PALS = REGIONS.map((r) => toC(r.palette));

/** Poids de chaque région en (x,z) : forte à l'intérieur, fondu dans les couloirs. */
export function regionWeights(x: number, z: number): number[] {
  const ws = REGIONS.map((r) => {
    const d = Math.hypot(x - r.cx, z - r.cz) / r.radius;
    return Math.pow(1 / (0.15 + d * d), 3);
  });
  const s = ws.reduce((a, b) => a + b, 0) || 1;
  return ws.map((w) => w / s);
}

export function ambienceAt(x: number, z: number, out: Ambience): Ambience {
  const ws = regionWeights(x, z);
  const keys = ['zenith', 'horizon', 'sun', 'cloud', 'cloudShade', 'fog', 'accent'] as const;
  for (const k of keys) out[k].setRGB(0, 0, 0);
  out.sunHeight = 0;
  ws.forEach((w, i) => {
    const p = PALS[i];
    for (const k of keys) { out[k].r += p[k].r * w; out[k].g += p[k].g * w; out[k].b += p[k].b * w; }
    out.sunHeight += p.sunHeight * w;
  });
  out.sunHeight = clamp(out.sunHeight, -0.3, 1);
  return out;
}

export function newAmbience(): Ambience { return toC(REGIONS[0].palette); }
export const paletteOf = (i: number): Ambience => PALS[i];
