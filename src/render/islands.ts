/**
 * Maillage des îles : dessus (relief réel de la simulation) et dessous rocheux suspendu,
 * couleurs peintes par sommet, fusionnés par région ; végétation instanciée.
 */
import {
  BufferAttribute, BufferGeometry, Color, ConeGeometry, DodecahedronGeometry, Group, IcosahedronGeometry,
  InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, OctahedronGeometry, Object3D, CylinderGeometry, Quaternion, Vector3, Euler,
} from 'three';
import { fbm, mulberry32 } from '../core/rng';
import { REGIONS } from '../world/regions';
import { islandHeight, islandRadius } from '../world/terrain';
import type { Island, World } from '../world/types';

const tmpC = new Color();

function islandGeometry(is: Island, pos: number[], col: number[], idx: number[]): void {
  const pal = REGIONS[is.region].palette;
  const grass = new Color(pal.grass), light = new Color(pal.grassLight), rock = new Color(pal.rock), under = new Color(pal.under);
  const R = is.r > 60 ? 12 : 9, S = Math.round(Math.min(56, 22 + is.r * 0.45));
  const base = pos.length / 3;
  const ring: number[][] = [];
  const edgeY: number[] = [];
  const edgeR: number[] = [];
  // Centre.
  const cy = islandHeight(is, is.x, is.z);
  pos.push(is.x, cy, is.z);
  pushColor(col, grass, light, rock, is, is.x, is.z, 0, cy);
  for (let i = 1; i <= R; i++) {
    const f = (i / R) * 0.995;
    const row: number[] = [];
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2;
      const rr = islandRadius(is, a) * f;
      const x = is.x + Math.cos(a) * rr, z = is.z + Math.sin(a) * rr;
      let y = islandHeight(is, x, z);
      if (!isFinite(y)) y = is.top - is.r * 0.3;
      row.push(pos.length / 3);
      pos.push(x, y, z);
      pushColor(col, grass, light, rock, is, x, z, f, y);
      if (i === R) { edgeY.push(y); edgeR.push(rr); }
    }
    ring.push(row);
  }
  for (let s = 0; s < S; s++) idx.push(base, ring[0][(s + 1) % S], ring[0][s]);
  for (let i = 0; i < R - 1; i++)
    for (let s = 0; s < S; s++) {
      const a = ring[i][s], b = ring[i][(s + 1) % S], c = ring[i + 1][s], d = ring[i + 1][(s + 1) % S];
      idx.push(a, b, c, b, d, c);
    }
  // Dessous suspendu.
  const K = 7, depth = is.r * (1.0 + fbm(is.x * 0.01, is.z * 0.01, is.seed, 2) * 0.9) + 12;
  let prev = ring[R - 1];
  for (let k = 1; k <= K; k++) {
    const t = k / K;
    const row: number[] = [];
    for (let s = 0; s < S; s++) {
      const a = (s / S) * Math.PI * 2;
      const jag = 0.75 + fbm(Math.cos(a) * 2 + k * 0.7, Math.sin(a) * 2, is.seed + 5, 3) * 0.5;
      const rr = edgeR[s] * Math.pow(1 - t, 0.75) * (k === K ? 0 : jag);
      const x = is.x + Math.cos(a) * rr, z = is.z + Math.sin(a) * rr;
      const y = edgeY[s] - 1.5 - depth * Math.pow(t, 1.15) * (0.85 + 0.3 * jag);
      row.push(pos.length / 3);
      pos.push(x, y, z);
      const band = 0.5 + 0.5 * Math.sin(y * 0.35 + fbm(x * 0.05, z * 0.05, is.seed, 2) * 4);
      tmpC.copy(rock).lerp(under, Math.min(1, t * 1.3)).multiplyScalar(0.85 + band * 0.2);
      col.push(tmpC.r, tmpC.g, tmpC.b);
    }
    for (let s = 0; s < S; s++) {
      const a = prev[s], b = prev[(s + 1) % S], c = row[s], d = row[(s + 1) % S];
      idx.push(a, c, b, b, c, d);
    }
    prev = row;
  }
}

function pushColor(col: number[], grass: Color, light: Color, rock: Color, is: Island, x: number, z: number, f: number, y: number): void {
  const n = fbm(x / 22, z / 22, is.seed + 3, 3);
  tmpC.copy(grass).lerp(light, Math.max(0, n - 0.35) * 1.6);
  const steep = is.cone > 0.4 ? Math.min(1, (is.top - y) / (is.r * 0.9)) : 0;
  const edge = Math.max(0, (f - 0.82) / 0.18);
  tmpC.lerp(rock, Math.min(1, Math.max(steep * 0.9, edge * 0.85)));
  if (is.kind === 'shrine' || is.kind === 'start') tmpC.lerp(light, 0.15);
  col.push(tmpC.r, tmpC.g, tmpC.b);
}

/** Végétation par forme de région. */
const FLORA: Record<string, { geo: () => BufferGeometry; scale: [number, number]; lift: number; emissive?: boolean }> = {
  prairie: { geo: () => new IcosahedronGeometry(1, 0), scale: [1.8, 3], lift: 3.2 },
  verger: { geo: () => new IcosahedronGeometry(1, 1), scale: [1.9, 2.8], lift: 3.6 },
  aiguilles: { geo: () => new ConeGeometry(0.8, 3.2, 6), scale: [2, 3.2], lift: 4.4 },
  lanternes: { geo: () => new DodecahedronGeometry(1, 0), scale: [1.8, 2.8], lift: 3.4 },
  recifs: { geo: () => new CylinderGeometry(0.25, 0.6, 3.5, 5), scale: [1.4, 2.6], lift: 2.2, emissive: true },
  sommet: { geo: () => new OctahedronGeometry(1, 0), scale: [1.6, 3], lift: 2.4, emissive: true },
};

export function buildIslands(w: World): Group {
  const group = new Group();
  const mat = new MeshLambertMaterial({ vertexColors: true });
  REGIONS.forEach((reg, ri) => {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const isl = w.islands.filter((i) => i.region === ri);
    for (const is of isl) islandGeometry(is, pos, col, idx);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new Mesh(g, mat);
    m.name = `iles-${reg.id}`;
    group.add(m);

    // Végétation (tronc + feuillage).
    const flora = FLORA[reg.shape];
    const trees = isl.flatMap((is) => is.trees.map((t) => ({ is, x: is.x + t.x, z: is.z + t.z })))
      .filter((t) => isFinite(islandHeight(t.is, t.x, t.z)));
    if (!trees.length) return;
    const leafMat = new MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: flora.emissive ? new Color(reg.palette.accent) : new Color(0), emissiveIntensity: flora.emissive ? 0.45 : 0 });
    const trunkMat = new MeshLambertMaterial({ color: new Color(reg.palette.under).lerp(new Color(0x6b4a32), 0.6) });
    const leaves = new InstancedMesh(flora.geo(), leafMat, trees.length);
    const trunks = new InstancedMesh(new CylinderGeometry(0.18, 0.3, 1, 5), trunkMat, trees.length);
    const r = mulberry32(ri * 977 + 1);
    const o = new Object3D(), mtx = new Matrix4();
    const leafA = new Color(reg.palette.leaf).lerp(new Color(0xffffff), 0.12), leafB = new Color(reg.palette.grassLight);
    trees.forEach((t, i) => {
      const y = islandHeight(t.is, t.x, t.z);
      const s = flora.scale[0] + (flora.scale[1] - flora.scale[0]) * r();
      o.position.set(t.x, y + flora.lift * s * 0.42, t.z);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.set(s, s * (0.9 + r() * 0.4), s);
      o.updateMatrix();
      leaves.setMatrixAt(i, o.matrix);
      leaves.setColorAt(i, tmpC.copy(leafA).lerp(leafB, r() * 0.5));
      mtx.compose(new Vector3(t.x, y + s * 0.6, t.z), new Quaternion().setFromEuler(new Euler()), new Vector3(s * 0.6, s * 1.4, s * 0.6));
      trunks.setMatrixAt(i, reg.shape === 'recifs' || reg.shape === 'sommet' ? new Matrix4().makeScale(0, 0, 0) : mtx);
    });
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    group.add(leaves, trunks);
  });
  return group;
}
