/**
 * État de partie et règles : progression, carillons, sanctuaires, plumes,
 * panoramas, chutes dans la brume. Indépendant du rendu (testable, rejouable).
 */
import { dist3 } from '../core/math';
import { newGlider, resolveGround, stepFlight, takeOff, type Controls, type GliderState } from '../flight/glider';
import { airAt, regionAt, type Air, type AirFlags } from '../world/air';
import { generateWorld, DEFAULT_SEED } from '../world/gen';
import { EYE, REGIONS } from '../world/regions';
import { TerrainIndex } from '../world/terrain';
import type { World } from '../world/types';
import { CourseRun } from './courses';

export type GameEvent =
  | { type: 'bell'; id: number; region: number }
  | { type: 'plume'; id: number; total: number }
  | { type: 'shrine'; region: number }
  | { type: 'column' }
  | { type: 'eye' }
  | { type: 'region'; region: number }
  | { type: 'land' } | { type: 'takeoff' } | { type: 'bump' }
  | { type: 'mist' }
  | { type: 'vista'; region: number }
  | { type: 'ring'; index: number; total: number }
  | { type: 'course'; region: number; time: number; medal: Medal | null; best: boolean }
  | { type: 'courseFail'; region: number; reason: 'pose' | 'temps' }
  | { type: 'souffle'; max: number };

export type Medal = 'or' | 'argent' | 'bronze';

export interface Objective { kind: 'bell' | 'shrine' | 'eye'; x: number; y: number; z: number; label: string }

export interface GameInput extends Controls { takeoff: boolean }

export const BELL_RADIUS = 12;
export const PLUME_RADIUS = 6;
export const SHRINE_RADIUS = 13;
export const MIST_Y = -6;
export const SOUFFLE_CAP = 2.5;

export class Game {
  readonly world: World;
  readonly terrain: TerrainIndex;
  glider: GliderState;
  time = 0;
  unlocked: boolean[] = REGIONS.map((_, i) => i === 0);
  awake: boolean[] = REGIONS.slice(0, -1).map(() => false);
  column = false;
  ended = false;
  rung = new Set<number>();
  plumes = new Set<number>();
  vistas = new Set<number>();
  courseBest: Record<number, number> = {};
  /** Premier vol guidé fait (main fantôme rangée pour de bon). */
  guided = false;
  course: CourseRun | null = null;
  region = 0;
  /** Carillon actuellement visé par la boussole. */
  focus = -1;
  lastPerch: { x: number; y: number; z: number; heading: number };
  stats = { distance: 0, maxAlt: 0, bumps: 0, mists: 0, landings: 0, thermalTime: 0, riverTime: 0 };
  events: GameEvent[] = [];
  air: Air = { vx: 0, vz: 0, w: 0, river: -1, thermal: -1, wall: 0 };
  ground = 0;
  /** Saut de décollage restant (s) et fondu de brume (s). */
  hop = 0;
  respawn = 0;

  constructor(readonly seed = DEFAULT_SEED, world?: World) {
    this.world = world ?? generateWorld(seed);
    this.terrain = new TerrainIndex(this.world.islands);
    const s = this.world.start;
    this.glider = newGlider(s.x, s.y + 0.6, s.z, s.heading);
    this.lastPerch = { x: s.x, y: s.y + 0.6, z: s.z, heading: s.heading };
  }

  get flags(): AirFlags { return { unlocked: this.unlocked, awake: this.awake, column: this.column }; }

  emit(e: GameEvent): void { this.events.push(e); }
  drain(): GameEvent[] { const e = this.events; this.events = []; return e; }

  regionBells(ri: number): number[] { return this.world.bells.filter((b) => b.region === ri).map((b) => b.id); }
  bellsLeft(ri: number): number { return this.regionBells(ri).filter((id) => !this.rung.has(id)).length; }
  get frontier(): number { return this.unlocked.lastIndexOf(true); }

  /** Prochain objectif de l'histoire (null une fois l'Œil atteint). */
  objective(): Objective | null {
    if (this.ended) return null;
    const f = this.frontier, g = this.glider;
    const left = this.world.bells.filter((b) => b.region === f && !this.rung.has(b.id));
    if (left.length) {
      // Cible stable : le carillon visé reste le même jusqu'à ce qu'il sonne.
      if (this.focus < 0 || this.rung.has(this.focus) || this.world.bells[this.focus].region !== f) {
        left.sort((a, b) => dist3(a.x, a.y, a.z, g.x, g.y, g.z) - dist3(b.x, b.y, b.z, g.x, g.y, g.z));
        this.focus = left[0].id;
      }
      const b = this.world.bells[this.focus];
      return { kind: 'bell', x: b.x, y: b.y, z: b.z, label: `Carillon (${this.regionBells(f).length - left.length + 1}/${this.regionBells(f).length})` };
    }
    if (f < REGIONS.length - 1) {
      const s = this.world.shrines[f];
      return { kind: 'shrine', x: s.x, y: s.y, z: s.z, label: 'Sanctuaire' };
    }
    return { kind: 'eye', x: EYE.x, y: EYE.y, z: EYE.z, label: "L'Œil du Zéphyr" };
  }

  step(input: GameInput, dt: number): void {
    const n = Math.max(1, Math.ceil(dt / (1 / 30)));
    for (let i = 0; i < n; i++) this.tick(input, dt / n);
  }

  private tick(input: GameInput, dt: number): void {
    this.time += dt;
    const g = this.glider;
    if (this.respawn > 0) {
      this.respawn -= dt;
      return;
    }
    if (g.perched) {
      g.souffle = Math.min(g.souffleMax, g.souffle + dt * 0.25);
      g.heading += input.turn * dt * 1.4;
      if (input.takeoff || input.boost) {
        takeOff(g);
        this.hop = 1.1;
        this.emit({ type: 'takeoff' });
      }
      return;
    }
    this.air = airAt(this.world, this.terrain, this.flags, g.x, g.y, g.z, this.time);
    const hopW = this.hop > 0 ? 7 * (this.hop / 1.1) : 0;
    this.hop = Math.max(0, this.hop - dt);
    const px = g.x, pz = g.z;
    stepFlight(g, this.hop > 0 ? { ...input, boost: false } : input, { vx: this.air.vx, vz: this.air.vz, w: this.air.w + hopW }, dt);
    this.stats.distance += Math.hypot(g.x - px, g.z - pz);
    this.stats.maxAlt = Math.max(this.stats.maxAlt, g.y);
    if (this.air.thermal >= 0) this.stats.thermalTime += dt;
    if (this.air.river >= 0) this.stats.riverTime += dt;

    const gr = this.terrain.ground(g.x, g.z);
    this.ground = gr.h;
    if (this.hop <= 0.6) {
      const c = resolveGround(g, gr.h);
      if (c === 'land' && gr.island) this.onLand(gr.island.id);
      else if (c === 'bump') { this.stats.bumps++; this.emit({ type: 'bump' }); }
    } else if (isFinite(gr.h) && g.y < gr.h + 0.6) g.y = gr.h + 0.6;

    if (g.y < MIST_Y) this.fallInMist();
    this.checkPickups();
    const ri = regionAt(g.x, g.z);
    if (ri !== this.region && this.unlocked[ri]) { this.region = ri; this.emit({ type: 'region', region: ri }); }
  }

  private onLand(islandId: number): void {
    const g = this.glider;
    this.stats.landings++;
    this.lastPerch = { x: g.x, y: g.y, z: g.z, heading: g.heading };
    this.emit({ type: 'land' });
    const is = this.world.islands[islandId];
    if (is.cairn && !this.vistas.has(is.region)) { this.vistas.add(is.region); this.emit({ type: 'vista', region: is.region }); }
    if (this.course) { const region = this.course.def.region; this.course = null; this.emit({ type: 'courseFail', region, reason: 'pose' }); }
  }

  private fallInMist(): void {
    const g = this.glider, p = this.lastPerch;
    this.stats.mists++;
    Object.assign(g, { x: p.x, y: p.y, z: p.z, heading: p.heading, bank: 0, airspeed: 13, perched: true, vx: 0, vy: 0, vz: 0 });
    g.souffle = Math.max(g.souffle, g.souffleMax * 0.5);
    this.respawn = 1.2;
    this.course = null;
    this.emit({ type: 'mist' });
  }

  private checkPickups(): void {
    const g = this.glider, w = this.world;
    for (const b of w.bells) {
      if (this.rung.has(b.id) || !this.unlocked[b.region]) continue;
      if (dist3(b.x, b.y, b.z, g.x, g.y, g.z) < BELL_RADIUS) {
        this.rung.add(b.id);
        this.emit({ type: 'bell', id: b.id, region: b.region });
        if (b.region === REGIONS.length - 1 && this.bellsLeft(b.region) === 0 && !this.column) {
          this.column = true;
          this.emit({ type: 'column' });
        }
      }
    }
    for (const p of w.plumes) {
      if (this.plumes.has(p.id) || !this.unlocked[p.region]) continue;
      if (dist3(p.x, p.y, p.z, g.x, g.y, g.z) < PLUME_RADIUS) {
        this.plumes.add(p.id);
        g.souffle = g.souffleMax;
        this.emit({ type: 'plume', id: p.id, total: this.plumes.size });
        if (this.plumes.size % 10 === 0 && g.souffleMax < SOUFFLE_CAP) {
          g.souffleMax = Math.min(SOUFFLE_CAP, g.souffleMax + 0.25);
          g.souffle = g.souffleMax;
          this.emit({ type: 'souffle', max: g.souffleMax });
        }
      }
    }
    for (const s of w.shrines) {
      if (this.awake[s.region] || this.bellsLeft(s.region) > 0) continue;
      if (dist3(s.x, s.y, s.z, g.x, g.y, g.z) < SHRINE_RADIUS) {
        this.awake[s.region] = true;
        this.unlocked[s.region + 1] = true;
        this.emit({ type: 'shrine', region: s.region });
      }
    }
    if (this.column && !this.ended && dist3(EYE.x, EYE.y, EYE.z, g.x, g.y, g.z) < EYE.radius) {
      this.ended = true;
      this.emit({ type: 'eye' });
    }
    this.updateCourse();
  }

  private updateCourse(): void {
    const g = this.glider;
    if (!this.course) {
      for (const c of this.world.courses) {
        if (!this.unlocked[c.region]) continue;
        const r0 = c.rings[0];
        if (dist3(r0.x, r0.y, r0.z, g.x, g.y, g.z) < r0.r) {
          this.course = new CourseRun(c, this.time);
          this.emit({ type: 'ring', index: 1, total: c.rings.length });
          break;
        }
      }
      return;
    }
    const res = this.course.update(g.x, g.y, g.z, this.time);
    if (res === 'ring') this.emit({ type: 'ring', index: this.course.next, total: this.course.def.rings.length });
    else if (res === 'fail') { this.emit({ type: 'courseFail', region: this.course.def.region, reason: 'temps' }); this.course = null; }
    else if (res === 'done') {
      const c = this.course.def, t = this.course.elapsed(this.time);
      const prev = this.courseBest[c.region];
      const best = prev === undefined || t < prev;
      if (best) this.courseBest[c.region] = t;
      this.emit({ type: 'course', region: c.region, time: t, medal: medalFor(c, t), best });
      this.course = null;
    }
  }
}

export function medalFor(c: { gold: number; silver: number; bronze: number }, t: number): Medal | null {
  return t <= c.gold ? 'or' : t <= c.silver ? 'argent' : t <= c.bronze ? 'bronze' : null;
}
