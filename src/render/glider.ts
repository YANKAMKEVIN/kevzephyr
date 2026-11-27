/** Le planeur : voile de tissu, armature de bois, deux rubans qui ondulent derrière. */
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Line, LineBasicMaterial, Mesh, MeshLambertMaterial,
  CylinderGeometry, Vector3, Float32BufferAttribute,
} from 'three';
import type { GliderState } from '../flight/glider';

const RIBBON = 12;

function wingGeometry(): BufferGeometry {
  // Aile en delta légèrement voûtée (nez vers +x), envergure 7 m.
  const v: number[] = [], c: number[] = [];
  const cream = new Color(0xf7ecd8), stripe = new Color(0xd9603b), dark = new Color(0xe3d2b5);
  const tri = (a: number[], b: number[], d: number[], col: Color) => { v.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(col.r, col.g, col.b); };
  const nose = [1.6, 0.15, 0], tipL = [-1.3, 0.35, -3.5], tipR = [-1.3, 0.35, 3.5], tail = [-1.0, 0.05, 0];
  const midL = [-0.2, 0.32, -1.6], midR = [-0.2, 0.32, 1.6];
  tri(nose, midL, tail, cream); tri(midL, tipL, tail, dark);
  tri(nose, tail, midR, cream); tri(midR, tail, tipR, dark);
  // Bandes colorées près des pointes.
  tri([-0.85, 0.34, -2.9], tipL, [-1.15, 0.2, -2.4], stripe);
  tri([-0.85, 0.34, 2.9], [-1.15, 0.2, 2.4], tipR, stripe);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

export class GliderView {
  readonly group = new Group();
  private body = new Group();
  private ribbons: { line: Line; pts: Vector3[]; offset: Vector3 }[] = [];

  constructor() {
    const wing = new Mesh(wingGeometry(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
    const wood = new MeshLambertMaterial({ color: 0x7a5232 });
    const spar = new Mesh(new CylinderGeometry(0.05, 0.05, 7, 5), wood);
    spar.rotation.x = Math.PI / 2;
    spar.position.set(-0.6, 0.3, 0);
    const keel = new Mesh(new CylinderGeometry(0.05, 0.05, 2.8, 5), wood);
    keel.rotation.z = Math.PI / 2;
    keel.position.set(0.3, 0.12, 0);
    // Silhouette de la Porte-Vent suspendue sous l'aile.
    const pilot = new Mesh(new CylinderGeometry(0.18, 0.25, 1.3, 6), new MeshLambertMaterial({ color: 0x3c4a6e }));
    pilot.rotation.z = Math.PI / 2;
    pilot.position.set(-0.1, -0.45, 0);
    const scarf = new Mesh(new CylinderGeometry(0.2, 0.2, 0.25, 6), new MeshLambertMaterial({ color: 0xd9603b }));
    scarf.rotation.z = Math.PI / 2;
    scarf.position.set(0.45, -0.42, 0);
    this.body.add(wing, spar, keel, pilot, scarf);
    this.group.add(this.body);
    for (const z of [-3.3, 3.3]) {
      const pts = Array.from({ length: RIBBON }, () => new Vector3());
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(RIBBON * 3), 3));
      const line = new Line(g, new LineBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.85 }));
      line.frustumCulled = false;
      this.ribbons.push({ line, pts, offset: new Vector3(-1.2, 0.3, z) });
    }
  }

  get lines(): Line[] { return this.ribbons.map((r) => r.line); }

  update(s: GliderState, t: number, reset = false): void {
    this.group.position.set(s.x, s.y + 0.4, s.z);
    // Cap : la géométrie regarde vers +x ; on tourne autour de y (-heading car z = sin).
    this.group.rotation.set(0, -s.heading, 0);
    const pitch = Math.atan2(s.vy, Math.max(4, s.airspeed)) * 0.6;
    this.body.rotation.set(s.bank, 0, pitch, 'YXZ');
    this.body.rotation.x = s.bank;
    this.body.rotation.z = pitch;
    this.group.updateMatrixWorld();
    for (const r of this.ribbons) {
      const head = r.offset.clone().applyMatrix4(this.body.matrixWorld);
      if (reset || r.pts[0].distanceTo(head) > 20) r.pts.forEach((p) => p.copy(head));
      r.pts[0].copy(head);
      for (let i = 1; i < RIBBON; i++) {
        const p = r.pts[i], q = r.pts[i - 1];
        const d = p.distanceTo(q), seg = 0.35;
        if (d > seg) p.lerp(q, (d - seg) / d);
      }
      const a = r.line.geometry.attributes.position as BufferAttribute;
      r.pts.forEach((p, i) => a.setXYZ(i, p.x, p.y + Math.sin(t * 7 - i * 0.7) * 0.025 * i, p.z));
      a.needsUpdate = true;
    }
  }
}
