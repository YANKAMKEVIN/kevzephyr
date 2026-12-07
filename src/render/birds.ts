/**
 * Une volée d'oiseaux de mer qui accompagne le planeur (version 1.5) : en vol, ils glissent en V à côté
 * de toi et battent des ailes quand tu prends de l'élan ; posé, ils tournent au-dessus de l'île.
 * Silhouettes peintes à l'ardoise (deux ailes par oiseau, une seule géométrie, mise à jour sur le CPU).
 * Les fonctions de placement et de battement sont pures, testées dans tests/birds.test.ts.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { GliderState } from '../flight/glider';

export const BIRDS = 11;
export const BIRDS_LITE = 5;
/** Envergure d'un oiseau (m). */
export const SPAN = 2.6;

/** Place dans le V, dans le repère de la volée : en avant (m), sur le côté (m), en hauteur (m). */
export function formation(i: number): { fwd: number; side: number; up: number } {
  if (i === 0) return { fwd: 0, side: 0, up: 0 };
  const rank = Math.ceil(i / 2), sign = i % 2 ? 1 : -1;
  return { fwd: -rank * 3.4, side: sign * rank * 3.1, up: -rank * 0.35 };
}

/**
 * Angle des ailes (rad) : battements rapides en élan, planés longs sinon, avec un coup d'aile de temps
 * en temps ; chaque oiseau a sa phase.
 */
export function flap(t: number, i: number, effort: number): number {
  const phase = i * 1.37;
  const beat = Math.sin(t * (7 + effort * 5) + phase);
  // En plané, un coup d'aile toutes les quelques secondes (fenêtre où gate > 0).
  const gate = effort > 0.5 ? 1 : Math.max(0, Math.sin(t * 0.9 + phase * 0.7) * 3 - 2.2);
  return 0.12 + beat * 0.55 * Math.min(1, gate + effort);
}

/** Centre visé par la volée, dans le repère du planeur : de côté et un peu devant en vol, en cercle posé. */
export function flockTarget(s: Pick<GliderState, 'x' | 'y' | 'z' | 'heading' | 'perched'>, t: number): { x: number; y: number; z: number; heading: number } {
  if (s.perched) {
    const a = t * 0.22;
    return { x: s.x + Math.cos(a) * 46, y: s.y + 22, z: s.z + Math.sin(a) * 46, heading: a + Math.PI / 2 };
  }
  const c = Math.cos(s.heading), sn = Math.sin(s.heading);
  // 42 m devant, 9 m à droite, 10 m au-dessus : au-dessus du planeur dans le champ de la caméra de poursuite.
  return { x: s.x + c * 42 - sn * 9, y: s.y + 10, z: s.z + sn * 42 + c * 9, heading: s.heading };
}

const SLATE = 0x3b4a63;

export class Flock {
  readonly mesh: Mesh;
  private pos: Float32Array;
  private center = new Vector3();
  private heading = 0;
  private started = false;
  private t = 0;
  private saluteUntil = -1;

  constructor() {
    // Par oiseau : corps avant, corps arrière, bout d'aile gauche, bout d'aile droite (2 triangles).
    this.pos = new Float32Array(BIRDS * 4 * 3);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    const idx: number[] = [];
    for (let i = 0; i < BIRDS; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 1, o + 3); }
    g.setIndex(idx);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ color: SLATE, side: DoubleSide }));
    this.mesh.frustumCulled = false;
  }

  update(s: GliderState, dt: number, t: number, lite: boolean): void {
    // Opaque et sans tri : une seule passe, quasi gratuite même sur un émulateur sans carte graphique.
    this.t = t;
    const goal = flockTarget(s, t);
    // Salut au carillon : la volée bat des ailes et monte d'un coup.
    const salut = t < this.saluteUntil ? Math.sin(((this.saluteUntil - t) / 2.2) * Math.PI) : 0;
    goal.y += salut * 8;
    if (!this.started) { this.center.set(goal.x, goal.y, goal.z); this.heading = goal.heading; this.started = true; }
    // La volée suit avec du retard (elle ne colle pas à la caméra).
    const k = Math.min(1, dt * (s.perched ? 0.6 : 2.5));
    this.center.x += (goal.x - this.center.x) * k;
    this.center.y += (goal.y - this.center.y) * k;
    this.center.z += (goal.z - this.center.z) * k;
    let dh = goal.heading - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading += dh * Math.min(1, dt * 2.5);
    const bank = Math.max(-0.6, Math.min(0.6, dh * 1.2));
    const effort = s.boosting || salut > 0 ? 1 : s.perched ? 0.3 : 0;
    const n = lite ? BIRDS_LITE : BIRDS;
    const c = Math.cos(this.heading), sn = Math.sin(this.heading);
    const P = this.pos;
    for (let i = 0; i < BIRDS; i++) {
      const o = i * 12;
      if (i >= n) { P.fill(0, o, o + 12); continue; }
      const f = formation(i);
      // Chacun dérive un peu autour de sa place.
      const wob = Math.sin(t * 0.7 + i * 2.1);
      const fx = f.fwd + wob * 0.6, fs = f.side + Math.cos(t * 0.5 + i) * 0.5, fu = f.up + Math.sin(t * 1.1 + i * 0.9) * 0.5;
      const bx = this.center.x + c * fx - sn * fs, by = this.center.y + fu, bz = this.center.z + sn * fx + c * fs;
      const a = flap(t, i, effort);
      const half = SPAN / 2;
      // Aile gauche et droite : relevées de a, inclinées avec le virage.
      const wy = Math.sin(a) * half, wr = Math.cos(a) * half;
      const lx = -sn, lz = c; // vecteur « droite » de l'oiseau
      P[o] = bx + c * 0.7; P[o + 1] = by; P[o + 2] = bz + sn * 0.7;
      P[o + 3] = bx - c * 0.5; P[o + 4] = by; P[o + 5] = bz - sn * 0.5;
      P[o + 6] = bx - lx * wr - c * 0.35; P[o + 7] = by + wy - bank * half; P[o + 8] = bz - lz * wr - sn * 0.35;
      P[o + 9] = bx + lx * wr - c * 0.35; P[o + 10] = by + wy + bank * half; P[o + 11] = bz + lz * wr - sn * 0.35;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }

  /** Un carillon vient de sonner : la volée salue pendant 2,2 s. */
  salute(): void { this.saluteUntil = this.t + 2.2; }

  /** Position du chef de file (parcours automatisés). */
  get lead(): { x: number; y: number; z: number } { return { x: this.pos[0], y: this.pos[1], z: this.pos[2] }; }
}
