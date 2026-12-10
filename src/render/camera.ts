/** Caméra de poursuite douce : suit le cap, s'élargit avec la vitesse, évite le relief. */
import { PerspectiveCamera, Vector3 } from 'three';
import { approach, clamp } from '../core/math';
import type { GliderState } from '../flight/glider';
import { camEnvol } from './envol';

export class ChaseCam {
  readonly cam: PerspectiveCamera;
  private yaw = 0;
  private pos = new Vector3();
  private look = new Vector3();
  /** Orbite libre (écran titre, fin). */
  orbit = false;
  zoom = 1;
  /** Coup d'élan : élargit brièvement le champ de vision (0 … 1, retombe seul). */
  kick = 0;
  /** Envol en cours (0 … 1, piloté par le rendu) et mouvement réduit. */
  envol = 0;
  reduit = false;

  constructor(aspect: number) {
    this.cam = new PerspectiveCamera(62, aspect, 0.5, 12000);
  }

  snap(s: GliderState): void {
    this.yaw = s.heading;
    this.update(s, 1, () => -Infinity, true);
  }

  update(s: GliderState, dt: number, ground: (x: number, z: number) => number, snap = false): void {
    const k = snap ? 1e3 : 1;
    if (this.orbit) {
      this.yaw += dt * 0.08;
    } else {
      // Rapprochement angulaire sans saut à ±π.
      let d = s.heading - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 2.2 * k);
    }
    const ev = camEnvol(this.orbit ? 0 : this.envol, this.reduit);
    const dist = (this.orbit ? 38 : 13 + clamp(s.airspeed - 13, 0, 15) * 0.25 + ev.recul) * this.zoom;
    const height = this.orbit ? 10 : 4.6 + ev.hauteur; // assez haut pour voir la toile peinte de l'aile
    const tx = s.x - Math.cos(this.yaw) * dist, tz = s.z - Math.sin(this.yaw) * dist;
    let ty = s.y + height - clamp(s.vy, -6, 6) * 0.25;
    const gh = ground(tx, tz);
    if (isFinite(gh)) ty = Math.max(ty, gh + 3);
    const target = new Vector3(tx, ty, tz);
    if (snap) this.pos.copy(target); else this.pos.lerp(target, Math.min(1, dt * 4));
    const lookT = new Vector3(s.x + Math.cos(s.heading) * 6, s.y + 0.9, s.z + Math.sin(s.heading) * 6);
    if (snap) this.look.copy(lookT); else this.look.lerp(lookT, Math.min(1, dt * 6));
    this.cam.position.copy(this.pos);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.look);
    if (!this.orbit) this.cam.rotateZ(-s.bank * 0.22);
    this.kick = approach(this.kick, 0, 2.2, dt);
    const fov = 60 + clamp(s.airspeed - 13, 0, 15) * 0.9 + this.kick * 9 + ev.fov;
    this.cam.fov = approach(this.cam.fov, fov, this.kick > 0.05 || this.envol > 0.05 ? 10 : 2, dt);
    this.cam.updateProjectionMatrix();
  }
}
