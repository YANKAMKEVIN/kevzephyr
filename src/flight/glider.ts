/**
 * Modèle de vol du planeur : polaire des vitesses, virage incliné,
 * échange énergie cinétique / altitude, élan (souffle), posé et décollage.
 */
import { G, approach, clamp } from '../core/math';

export interface Controls {
  /** Inclinaison demandée : -1 (gauche) … 1 (droite). */
  turn: number;
  /** Assiette : -1 (cabrer, lent) … 1 (piquer, rapide). */
  pitch: number;
  /** Élan : dépense du souffle pour une poussée verticale. */
  boost: boolean;
}

export const NO_INPUT: Controls = { turn: 0, pitch: 0, boost: false };

export const POLAR = { vMin: 9, vBest: 13, vMax: 28, sinkMin: 0.85, k: 0.011 };
export const MAX_BANK = 0.8;
export const BOOST_W = 5.5;
export const BOOST_COST = 0.45;

export interface GliderState {
  x: number; y: number; z: number;
  heading: number; bank: number; airspeed: number;
  /** Vitesse sol et vitesse verticale (m/s), mémorisées pour l'affichage. */
  vx: number; vy: number; vz: number;
  /** Souffle : 0 … souffleMax. */
  souffle: number; souffleMax: number;
  boosting: boolean;
  perched: boolean;
}

export function newGlider(x: number, y: number, z: number, heading: number): GliderState {
  return { x, y, z, heading, bank: 0, airspeed: POLAR.vBest, vx: 0, vy: 0, vz: 0, souffle: 1, souffleMax: 1, boosting: false, perched: true };
}

/** Taux de chute en air calme pour une vitesse et une inclinaison données. */
export function sinkRate(v: number, bank: number): number {
  const base = POLAR.sinkMin + POLAR.k * (v - POLAR.vBest) * (v - POLAR.vBest);
  return base / Math.pow(Math.max(0.3, Math.cos(bank)), 1.5);
}

/** Finesse à vitesse donnée (distance parcourue par mètre perdu, air calme). */
export const glideRatio = (v: number): number => v / sinkRate(v, 0);

export const targetSpeed = (pitch: number): number =>
  pitch >= 0 ? POLAR.vBest + (POLAR.vMax - POLAR.vBest) * pitch : POLAR.vBest + (POLAR.vBest - POLAR.vMin) * pitch;

export interface AirSample { vx: number; vz: number; w: number }

/** Avance la simulation de dt secondes (en vol). */
export function stepFlight(s: GliderState, c: Controls, air: AirSample, dt: number): void {
  const turn = clamp(c.turn, -1, 1), pitch = clamp(c.pitch, -1, 1);
  s.bank = approach(s.bank, turn * MAX_BANK, 3.2, dt);
  const target = targetSpeed(pitch);
  const prevV = s.airspeed;
  s.airspeed = approach(s.airspeed, target, target > prevV ? 0.9 : 0.7, dt);
  s.airspeed = clamp(s.airspeed, POLAR.vMin * 0.8, POLAR.vMax * 1.1);
  const dV = s.airspeed - prevV;
  // Énergie : accélérer coûte de la hauteur, ralentir en rend (80 %).
  const energyDy = -(s.airspeed * dV) / G * (dV > 0 ? 1 : 0.8);
  s.heading += (G * Math.tan(s.bank)) / Math.max(6, s.airspeed) * dt;

  let w = air.w - sinkRate(s.airspeed, s.bank);
  s.boosting = c.boost && s.souffle > 0.01;
  if (s.boosting) {
    w += BOOST_W;
    s.souffle = Math.max(0, s.souffle - BOOST_COST * dt);
  }
  s.vx = Math.cos(s.heading) * s.airspeed + air.vx;
  s.vz = Math.sin(s.heading) * s.airspeed + air.vz;
  s.vy = w + energyDy / Math.max(dt, 1e-6);
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.y += w * dt + energyDy;
}

/** Résultat d'un contact avec le sol. */
export type Contact = 'none' | 'land' | 'bump';

export const LAND_MAX_SPEED = 17;

/** Gère le contact avec le relief ; renvoie ce qui s'est passé. */
export function resolveGround(s: GliderState, groundH: number): Contact {
  if (!isFinite(groundH) || s.y > groundH + 0.6) return 'none';
  const gentle = s.airspeed <= LAND_MAX_SPEED && Math.abs(s.bank) < 0.45 && s.vy > -6;
  if (gentle) {
    s.y = groundH + 0.6;
    s.perched = true;
    s.bank = 0;
    s.vx = s.vy = s.vz = 0;
    return 'land';
  }
  // Frôlement : on rebondit en perdant de la vitesse, sans jamais s'écraser.
  s.y = groundH + 2.5;
  s.airspeed = Math.max(POLAR.vMin, s.airspeed * 0.6);
  s.heading += Math.PI * 0.35 * Math.sign(s.bank || 1);
  s.bank *= -0.3;
  return 'bump';
}

/** Décollage depuis un perchoir : petit saut et vitesse de croisière. */
export function takeOff(s: GliderState): void {
  if (!s.perched) return;
  s.perched = false;
  s.airspeed = POLAR.vBest + 1;
  s.y += 6;
  s.bank = 0;
}
