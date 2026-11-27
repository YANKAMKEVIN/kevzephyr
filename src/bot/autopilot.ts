/**
 * Pilote automatique : joue l'histoire complète uniquement via les commandes
 * (inclinaison, assiette, élan, décollage), comme un joueur.
 * Stratégie : planer vers l'objectif si l'altitude suffit, sinon spiraler
 * dans le meilleur thermique accessible ; emprunter les rivières de vent.
 */
import { angleDiff, clamp } from '../core/math';
import type { Game, GameInput } from '../game/game';
import { riverProbe } from '../world/air';
import type { Thermal } from '../world/types';

/** Finesse prudente utilisée pour planifier (vent, rabattants, virages). */
const PLAN_GLIDE = 7;
const MARGIN = 10;

export type BotPhase = 'sol' | 'plane' | 'spirale' | 'descente' | 'riviere' | 'libre';

export class Autopilot {
  phase: BotPhase = 'sol';
  thermal: Thermal | null = null;
  done = false;
  success = false;
  private stuck = 0;
  private lastProgress = 0;
  private lastKey = '';
  /** Thermiques quittés récemment (on n'y retourne pas tout de suite). */
  private left = new Map<number, number>();

  /** Altitude nécessaire pour rejoindre (x,y,z) en plané depuis la position actuelle. */
  /** Altitude requise pour franchir le relief entre (ax,az) et (x,z), en arrivant à y. */
  private needFrom(g: Game, ax: number, az: number, x: number, y: number, z: number): number {
    const d = Math.hypot(x - ax, z - az);
    let need = y + d / 10 + MARGIN * Math.min(1, d / 200);
    for (let f = 0.1; f < 1; f += 0.1) {
      const gr = g.terrain.ground(ax + (x - ax) * f, az + (z - az) * f).h;
      if (isFinite(gr)) need = Math.max(need, gr + 15 + (d * f) / 10);
    }
    return need;
  }

  private need(g: Game, x: number, y: number, z: number): number {
    return this.needFrom(g, g.glider.x, g.glider.z, x, y, z);
  }

  /** Si le relief barre la route, propose un point de passage qui le contourne. */
  private detour(g: Game, x: number, y: number, z: number): { x: number; y: number; z: number } | null {
    const s = g.glider;
    const d = Math.hypot(x - s.x, z - s.z);
    const flat = y + d / 10 + MARGIN;
    if (this.need(g, x, y, z) <= flat + 15 || d < 60) return null;
    const bearing = Math.atan2(z - s.z, x - s.x);
    let best: { x: number; y: number; z: number } | null = null, bestCost = Infinity;
    for (const off of [0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) {
      for (const k of [0.5, 0.7]) {
        const wx = s.x + Math.cos(bearing + off) * d * k, wz = s.z + Math.sin(bearing + off) * d * k;
        const n1 = this.needFrom(g, wx, wz, x, y, z);
        const n0 = this.needFrom(g, s.x, s.z, wx, n1, wz);
        if (n0 < bestCost) { bestCost = n0; best = { x: wx, y: n1, z: wz }; }
      }
    }
    return best;
  }

  private steer(g: Game, heading: number): number {
    return clamp(angleDiff(g.glider.heading, heading) * 2.5, -1, 1);
  }

  /** Cap à suivre pour aller en (x,z) en compensant la dérive due au vent. */
  private headingTo(g: Game, x: number, z: number): number {
    const s = g.glider;
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1;
    const wx = g.air.vx, wz = g.air.vz;
    // Vitesse air nécessaire = vitesse sol voulue - vent ; on vise une vitesse sol alignée.
    const v = Math.max(10, s.airspeed);
    const cross = (-dz * wx + dx * wz) / d;
    const corr = Math.asin(clamp(-cross / v, -0.8, 0.8));
    return Math.atan2(dz, dx) + corr;
  }

  private chooseThermal(g: Game, tx: number, ty: number, tz: number): Thermal | null {
    const s = g.glider;
    let best: Thermal | null = null, bestScore = Infinity;
    for (const th of g.world.thermals) {
      if (!g.unlocked[th.region] || (th.final && !g.column)) continue;
      if (g.time - (this.left.get(th.id) ?? -99) < 25 && th.top - 25 < s.y + 15) continue;
      const usefulTop = th.top - 25;
      const d = Math.hypot(th.x - s.x, th.z - s.z);
      const arrive = s.y - d / PLAN_GLIDE;
      if (arrive < 10) continue;
      const dt = Math.hypot(th.x - tx, th.z - tz);
      // Utile s'il fait gagner de la hauteur, ou s'il rapproche nettement de la cible (saut de puce).
      const hop = dt < Math.hypot(s.x - tx, s.z - tz) - 150 && arrive > 30;
      if (usefulTop < s.y + 15 && !hop) continue;
      const needFrom = ty + dt / 10 + MARGIN;
      const score = d * 0.5 + dt + (usefulTop < needFrom ? 600 : 0);
      if (score < bestScore) { bestScore = score; best = th; }
    }
    return best;
  }

  decide(g: Game, depth = 0): GameInput {
    const s = g.glider;
    const out: GameInput = { turn: 0, pitch: 0, boost: false, takeoff: false };
    const o = g.objective();
    if (!o) { this.done = true; this.success = g.ended; this.phase = 'libre'; out.turn = 0.4; return out; }

    // Détection de blocage : aucun progrès d'objectif pendant longtemps.
    const key = `${g.rung.size}/${g.awake.filter(Boolean).length}/${g.column}`;
    if (key !== this.lastKey) { this.lastKey = key; this.lastProgress = g.time; }
    if (g.time - this.lastProgress > 1800) { this.done = true; this.success = false; return out; }

    if (s.perched) {
      this.phase = 'sol';
      this.thermal = null;
      const h = Math.atan2(o.z - s.z, o.x - s.x);
      const err = angleDiff(s.heading, h);
      out.turn = clamp(err * 2, -1, 1);
      out.takeoff = Math.abs(err) < 0.3 || this.stuck++ > 120;
      if (out.takeoff) this.stuck = 0;
      return out;
    }

    // Dans une rivière : suivre l'axe jusqu'au bout.
    if (g.air.river >= 0) {
      this.phase = 'riviere';
      this.thermal = null;
      const rv = g.world.rivers[g.air.river];
      const pr = riverProbe(rv, s.x, s.y, s.z);
      const ahead = rv.points[Math.min(rv.points.length - 1, pr.i + 2)];
      out.turn = this.steer(g, Math.atan2(ahead.z - s.z, ahead.x - s.x));
      out.pitch = 0;
      return out;
    }

    // Si un sanctuaire réveillé mène à une région où se trouve l'objectif, viser l'entrée de la rivière.
    let tx = o.x, ty = o.y, tz = o.z;
    const oRegion = g.world.bells.find((b) => b.x === o.x && b.z === o.z)?.region ?? g.frontier;
    if (oRegion > g.region && g.awake[oRegion - 1]) {
      const rv = g.world.rivers[oRegion - 1];
      const p0 = rv.points[1];
      tx = p0.x; ty = p0.y; tz = p0.z;
    }

    const dt0 = Math.hypot(tx - s.x, tz - s.z);
    if (dt0 > 80) {
      const wp = this.detour(g, tx, ty, tz);
      if (wp) { tx = wp.x; ty = wp.y; tz = wp.z; }
    }
    const d = Math.hypot(tx - s.x, tz - s.z);
    const needAlt = this.need(g, tx, ty, tz);

    // Spirale en cours : continuer jusqu'à l'altitude voulue.
    if (this.thermal) {
      const th = this.thermal;
      const target = Math.min(th.top - 25, needAlt + 5);
      if (s.y >= target || (g.air.thermal < 0 && Math.hypot(th.x - s.x, th.z - s.z) < th.r * 0.6 && g.air.w < 0.3 && s.y > th.top - 40)) {
        this.left.set(th.id, g.time);
        this.thermal = null;
      } else {
        const dc = Math.hypot(th.x - s.x, th.z - s.z);
        if (dc > th.r * 1.25) {
          this.phase = 'plane';
          out.turn = this.steer(g, this.headingTo(g, th.x, th.z));
          out.pitch = 0;
          out.boost = s.y - dc / PLAN_GLIDE < 6 && s.souffle > 0.3;
        } else {
          this.phase = 'spirale';
          const toC = Math.atan2(th.z - s.z, th.x - s.x);
          const want = toC + Math.PI / 2 - clamp((dc - 14) / 14, -0.6, 0.6);
          out.turn = clamp(-0.85 + angleDiff(s.heading, want) * 0.6, -1, 0);
          out.pitch = -0.5;
        }
        return out;
      }
    }

    // Engagé sur la cible : on ne repart en thermique que si l'on passe sous elle.
    const committed = d < 130 && s.y > ty + 2;
    if (s.y < needAlt && !committed) {
      const th = this.chooseThermal(g, tx, ty, tz);
      if (th && depth === 0) { this.thermal = th; return this.decide(g, 1); }
      // Aucun thermique accessible : foncer vers le plus proche en utilisant l'élan.
      out.boost = s.souffle > 0.05;
    }

    // Plané vers la cible.
    this.phase = 'plane';
    const dy = s.y - ty;
    if (d < 160 && dy > d * 0.25 + 10) {
      // Trop haut : on tourne pour perdre de l'altitude.
      this.phase = 'descente';
      out.turn = 1;
      out.pitch = 0.6;
      return out;
    }
    const want = this.headingTo(g, tx, tz);
    out.turn = this.steer(g, want);
    const slope = dy / Math.max(1, d);
    out.pitch = d < 160 ? clamp((slope - 0.07) / 0.05, -0.6, 1) : clamp((s.y - needAlt) / 60, -0.3, 0.7);
    // Mal aligné : ralentir pour tourner plus serré.
    if (Math.abs(angleDiff(s.heading, want)) > 0.35) out.pitch = Math.min(out.pitch, -0.3);
    return out;
  }
}
