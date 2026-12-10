/**
 * Filets de vent : de fines traînées d'air qui filent autour du planeur.
 * Elles sont fixes dans l'air (le planeur les dépasse), s'allongent avec la vitesse
 * et s'épaississent en piqué ou pendant l'élan : c'est la sensation de vitesse.
 */
import {
  BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3, type Camera,
} from 'three';
import { clamp } from '../core/math';
import type { GliderState } from '../flight/glider';
import { rafale } from './envol';

export const STREAKS = 48;

/** Intensité des filets (0 … 1) : un souffle léger en croisière, fort en piqué, en survitesse ou pendant l'élan. */
export function windIntensity(airspeed: number, vy: number, boosting: boolean): number {
  const fast = clamp((airspeed - 15) / 11, 0, 1);
  const dive = clamp(-vy / 9, 0, 1) * 0.7;
  const push = boosting ? 0.85 : 0;
  return clamp(0.16 + 0.84 * Math.max(fast, dive, push), 0, 1);
}

/** Longueur d'un filet (m) : proportionnelle à la vitesse, étirée pendant l'élan. */
export const streakLength = (airspeed: number, boosting: boolean): number => (1 + airspeed * 0.24) * (boosting ? 1.5 : 1);

/** Point d'apparition d'un filet devant la caméra, en dehors de l'axe du planeur. */
export function spawnOffset(rng: () => number): { ahead: number; side: number; up: number } {
  const side = (rng() < 0.5 ? -1 : 1) * (2.5 + rng() * 13);
  return { ahead: 25 + rng() * 55, side, up: (rng() - 0.45) * 16 };
}

interface Streak { p: Vector3; phase: number; w: number }

export class WindStreaks {
  readonly mesh: Mesh;
  private streaks: Streak[] = [];
  private pos = new Float32Array(STREAKS * 4 * 3);
  private col = new Float32Array(STREAKS * 4 * 4);
  private level = 0;
  /** Intensité affichée (0 … 1), lissée. */
  get intensity(): number { return this.level; }
  private fwd = new Vector3();
  private right = new Vector3();
  private dir = new Vector3();
  private side = new Vector3();
  private tmp = new Vector3();

  constructor(private rng: () => number = Math.random) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('color', new BufferAttribute(this.col, 4));
    const idx: number[] = [];
    for (let i = 0; i < STREAKS; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    g.setIndex(idx);
    this.mesh = new Mesh(g, new MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, fog: false, side: DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    for (let i = 0; i < STREAKS; i++) this.streaks.push({ p: new Vector3(Infinity, 0, 0), phase: rng() * 10, w: 0.035 + rng() * 0.045 });
  }

  private respawn(st: Streak, cam: Vector3, spread = false): void {
    const o = spawnOffset(this.rng);
    const ahead = spread ? 4 + this.rng() * 76 : o.ahead;
    st.p.copy(cam).addScaledVector(this.fwd, ahead).addScaledVector(this.right, o.side);
    st.p.y += o.up;
  }

  /**
   * active : en vol, caméra de poursuite. lite : appareil à la peine (qualité économie ou résolution
   * déjà abaissée) ; l'intensité continue d'être calculée mais les filets ne sont pas dessinés.
   */
  update(s: GliderState, camera: Camera, dt: number, t: number, active: boolean, lite = false, gust = 0): void {
    const cam = camera.position;
    const target = active ? rafale(windIntensity(s.airspeed, s.vy, s.boosting), gust) : 0;
    this.level += (target - this.level) * Math.min(1, dt * (target > this.level ? 6 : 2.5));
    this.mesh.visible = this.level > 0.01 && !lite;
    if (!this.mesh.visible) return;
    // Les filets naissent devant la caméra et s'étirent le long de la trajectoire.
    camera.getWorldDirection(this.fwd);
    this.right.set(-this.fwd.z, 0, this.fwd.x).normalize();
    const speed = Math.hypot(s.vx, s.vy, s.vz);
    if (speed > 0.5) this.dir.set(-s.vx, -s.vy, -s.vz).divideScalar(speed);
    else this.dir.set(-Math.cos(s.heading), 0, -Math.sin(s.heading));
    const len = streakLength(s.airspeed, s.boosting);
    for (let i = 0; i < STREAKS; i++) {
      const st = this.streaks[i];
      this.tmp.copy(st.p).sub(cam);
      const ahead = this.tmp.dot(this.fwd);
      if (!isFinite(ahead) || ahead < -2 || ahead > 95 || this.tmp.lengthSq() > 110 * 110) {
        this.respawn(st, cam, !isFinite(ahead));
        this.col.fill(0, i * 16, i * 16 + 16);
        this.pos.fill(0, i * 12, i * 12 + 12);
        continue;
      }
      // Côté du ruban tourné vers la caméra.
      this.side.copy(this.dir).cross(this.tmp).normalize().multiplyScalar(st.w * (1 + this.level) * (0.5 + Math.max(0, ahead) / 45));
      const fadeIn = clamp((95 - ahead) / 25, 0, 1), fadeOut = clamp((ahead - 3) / 14, 0, 1);
      const twinkle = 0.65 + 0.35 * Math.sin(t * 3 + st.phase);
      const a = this.level * 0.5 * fadeIn * fadeOut * twinkle;
      // Filet invisible (trop près ou trop loin) : surface nulle, rien à rasteriser.
      if (a < 0.01) { this.pos.fill(st.p.x, i * 12, i * 12 + 12); this.col.fill(0, i * 16, i * 16 + 16); continue; }
      const tail = this.tmp.copy(st.p).addScaledVector(this.dir, len * (0.7 + 0.3 * Math.sin(st.phase)));
      const P = this.pos, C = this.col, o = i * 12, c = i * 16;
      P[o] = st.p.x - this.side.x; P[o + 1] = st.p.y - this.side.y; P[o + 2] = st.p.z - this.side.z;
      P[o + 3] = st.p.x + this.side.x; P[o + 4] = st.p.y + this.side.y; P[o + 5] = st.p.z + this.side.z;
      P[o + 6] = tail.x - this.side.x * 0.1; P[o + 7] = tail.y - this.side.y * 0.1; P[o + 8] = tail.z - this.side.z * 0.1;
      P[o + 9] = tail.x + this.side.x * 0.1; P[o + 10] = tail.y + this.side.y * 0.1; P[o + 11] = tail.z + this.side.z * 0.1;
      for (let k = 0; k < 4; k++) {
        C[c + k * 4] = 1; C[c + k * 4 + 1] = 0.97; C[c + k * 4 + 2] = 0.9;
        C[c + k * 4 + 3] = k < 2 ? a : 0;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
