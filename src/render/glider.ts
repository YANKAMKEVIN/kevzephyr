/**
 * Le planeur : voile en patchwork de toiles peintes (crème, terre cuite, indigo, ocre),
 * armature de bois, la Porte-Vent suspendue avec son écharpe, et de longs rubans de tissu
 * qui flottent aux pointes des ailes et derrière la pilote, comme sur les illustrations du jeu.
 */
import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Matrix3,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, Vector3,
} from 'three';
import type { GliderState } from '../flight/glider';

export const RIBBON_PTS = 16;
const SEG = 0.38;

const CREAM = 0xf7ecd8, TERRA = 0xd9603b, INDIGO = 0x34507f, OCHRE = 0xe8b04a;

/** Bord de fuite de l'aile, d'une pointe à l'autre : festonné, avec un dièdre qui relève les pointes. */
export function trailingEdge(): number[][] {
  const pts: number[][] = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const u = i / n * 2 - 1; // -1 … 1 (gauche → droite)
    const a = Math.abs(u);
    const x = -1.0 - 0.3 * a - (i % 2 === 1 ? 0.18 : 0); // festons entre les lattes
    pts.push([x, 0.06 + 0.32 * a * a, u * 3.6]);
  }
  return pts;
}

/** Couleur de chaque panneau de toile, de la pointe gauche à la droite (symétrique). */
export const PANELS = [TERRA, CREAM, INDIGO, OCHRE, OCHRE, INDIGO, CREAM, TERRA] as const;

function wingGeometry(): BufferGeometry {
  const v: number[] = [], c: number[] = [];
  const col = new Color();
  const tri = (a: number[], b: number[], d: number[], hex: number, shade = 1) => {
    v.push(...a, ...b, ...d);
    col.setHex(hex).multiplyScalar(shade);
    for (let i = 0; i < 3; i++) c.push(col.r, col.g, col.b);
  };
  const nose = [1.7, 0.16, 0];
  const te = trailingEdge();
  // Chaque panneau : un éventail depuis le nez, avec un liseré plus sombre près du bord de fuite.
  for (let i = 0; i < te.length - 1; i++) {
    const a = te[i], b = te[i + 1];
    const k = 0.82;
    const a2 = a.map((x, j) => nose[j] + (x - nose[j]) * k), b2 = b.map((x, j) => nose[j] + (x - nose[j]) * k);
    tri(nose, a2, b2, PANELS[i], i % 2 ? 0.96 : 1.04);
    tri(a2, a, b, PANELS[i], 0.86);
    tri(a2, b, b2, PANELS[i], 0.86);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

/** Toile « peinte » : l'éclairage modèle la voile sans jamais la rendre grise. */
function paintedCloth(): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.42;',
    );
  };
  return m;
}

interface Ribbon { mesh: Mesh; pts: Vector3[]; offset: Vector3; width: number; phase: number }

const SCARF_PTS = 9;

function ribbonMesh(hex: number, tipHex: number, n = RIBBON_PTS): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 2 * 3), 3));
  const cols = new Float32Array(n * 2 * 4);
  const a = new Color(hex), b = new Color(tipHex);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const c = a.clone().lerp(b, u);
    const alpha = 1 - Math.pow(u, 2.2) * 0.9;
    for (let k = 0; k < 2; k++) cols.set([c.r, c.g, c.b, alpha], (i * 2 + k) * 4);
  }
  g.setAttribute('color', new BufferAttribute(cols, 4));
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  g.setIndex(idx);
  const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false }));
  m.frustumCulled = false;
  return m;
}

export class GliderView {
  readonly group = new Group();
  private body = new Group();
  private ribbons: Ribbon[] = [];
  private right = new Vector3();
  private head = new Vector3();
  private nm = new Matrix3();

  constructor() {
    const wing = new Mesh(wingGeometry(), paintedCloth());
    const wood = new MeshLambertMaterial({ color: 0x8a5a34, emissive: 0x2a1508 });
    const spar = new Mesh(new CylinderGeometry(0.06, 0.06, 7.4, 6), wood);
    spar.rotation.x = Math.PI / 2;
    spar.position.set(-0.55, 0.3, 0);
    const keel = new Mesh(new CylinderGeometry(0.06, 0.05, 2.9, 6), wood);
    keel.rotation.z = Math.PI / 2;
    keel.position.set(0.3, 0.14, 0);
    // Lattes du nez vers chaque feston.
    const nose = new Vector3(1.7, 0.18, 0);
    for (const p of trailingEdge().filter((_, i) => i % 2 === 0)) {
      const end = new Vector3(p[0], p[1] + 0.03, p[2]);
      const len = end.distanceTo(nose);
      const batten = new Mesh(new CylinderGeometry(0.025, 0.025, len, 4), wood);
      batten.position.copy(nose).add(end).multiplyScalar(0.5);
      batten.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), end.clone().sub(nose).normalize());
      this.body.add(batten);
    }
    // La Porte-Vent : manteau indigo, capuche ocre, suspendue sous la quille.
    const coat = new MeshLambertMaterial({ color: INDIGO, emissive: 0x0d1830 });
    const pilot = new Mesh(new CylinderGeometry(0.2, 0.27, 1.3, 8), coat);
    pilot.rotation.z = Math.PI / 2;
    pilot.position.set(-0.1, -0.45, 0);
    const hood = new Mesh(new SphereGeometry(0.24, 10, 8), new MeshLambertMaterial({ color: OCHRE, emissive: 0x3a2208 }));
    hood.position.set(0.62, -0.4, 0);
    const scarf = new Mesh(new CylinderGeometry(0.22, 0.22, 0.2, 8), new MeshLambertMaterial({ color: TERRA, emissive: 0x3a1206 }));
    scarf.rotation.z = Math.PI / 2;
    scarf.position.set(0.4, -0.42, 0);
    const strut = new Mesh(new CylinderGeometry(0.02, 0.02, 0.55, 4), wood);
    strut.position.set(0.1, -0.12, 0);
    this.body.add(wing, spar, keel, pilot, hood, scarf, strut);
    this.group.add(this.body);
    const tipL = trailingEdge()[0], tipR = trailingEdge()[8];
    this.ribbons.push(
      { mesh: ribbonMesh(TERRA, OCHRE), pts: [], offset: new Vector3(tipL[0], tipL[1], tipL[2]), width: 0.16, phase: 0 },
      { mesh: ribbonMesh(TERRA, OCHRE), pts: [], offset: new Vector3(tipR[0], tipR[1], tipR[2]), width: 0.16, phase: 1.7 },
      { mesh: ribbonMesh(TERRA, INDIGO, SCARF_PTS), pts: [], offset: new Vector3(0.35, -0.5, 0.2), width: 0.1, phase: 3.1 },
    );
    for (const r of this.ribbons) r.pts = Array.from({ length: (r.mesh.geometry.attributes.position as BufferAttribute).count / 2 }, () => new Vector3());
  }

  /** Objets à ajouter à la scène en plus du planeur (les rubans vivent dans le repère du monde). */
  get lines(): Mesh[] { return this.ribbons.map((r) => r.mesh); }

  update(s: GliderState, t: number, reset = false): void {
    this.group.position.set(s.x, s.y + 0.4, s.z);
    // Cap : la géométrie regarde vers +x ; on tourne autour de y (-heading car z = sin).
    this.group.rotation.set(0, -s.heading, 0);
    const pitch = Math.atan2(s.vy, Math.max(4, s.airspeed)) * 0.6;
    this.body.rotation.set(s.bank, 0, pitch, 'YXZ');
    this.group.updateMatrixWorld();
    this.nm.getNormalMatrix(this.body.matrixWorld);
    this.right.set(0, 0, 1).applyMatrix3(this.nm).normalize();
    // Les rubans claquent plus vite quand on va vite.
    const flap = 6 + s.airspeed * 0.35;
    for (const r of this.ribbons) {
      this.head.copy(r.offset).applyMatrix4(this.body.matrixWorld);
      if (reset || r.pts[0].distanceTo(this.head) > 20) r.pts.forEach((p) => p.copy(this.head));
      r.pts[0].copy(this.head);
      const n = r.pts.length;
      for (let i = 1; i < n; i++) {
        const p = r.pts[i], q = r.pts[i - 1];
        const d = p.distanceTo(q);
        if (d > SEG) p.lerp(q, (d - SEG) / d);
      }
      const a = r.mesh.geometry.attributes.position as BufferAttribute;
      for (let i = 0; i < n; i++) {
        const p = r.pts[i], u = i / (n - 1);
        const wave = Math.sin(t * flap - i * 0.55 + r.phase) * 0.035 * i;
        const twist = Math.cos(t * flap * 0.7 - i * 0.4 + r.phase);
        const w = r.width * (1 - u * 0.55);
        const hx = this.right.x * w * twist, hz = this.right.z * w * twist, hy = this.right.y * w * twist + w * 0.25 * (1 - Math.abs(twist));
        a.setXYZ(i * 2, p.x - hx, p.y + wave - hy, p.z - hz);
        a.setXYZ(i * 2 + 1, p.x + hx, p.y + wave + hy, p.z + hz);
      }
      a.needsUpdate = true;
    }
  }
}
