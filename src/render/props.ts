/**
 * Objets du monde : carillons, sanctuaires, plumes, thermiques, rivières,
 * couronnes, cairns, murailles de vent et l'Œil du Zéphyr.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color,
  CylinderGeometry, DodecahedronGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, Points,
  ShaderMaterial, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { Game } from '../game/game';
import { EYE, REGIONS } from '../world/regions';
import { islandHeight } from '../world/terrain';
import { riverMaterial, thermalMaterial, wallMaterial } from './shaders';

let glowTex: CanvasTexture | null = null;
function glowTexture(): CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTex = new CanvasTexture(c);
  return glowTex;
}
const glow = (color: number, size: number, opacity = 0.8): Sprite => {
  const s = new Sprite(new SpriteMaterial({ map: glowTexture(), color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false }));
  s.scale.setScalar(size);
  return s;
};

function bellGeometry(): LatheGeometry {
  const pts = [[0, 2.2], [0.5, 2.1], [0.9, 1.6], [1.0, 0.6], [1.35, -0.6], [1.6, -1.1], [1.5, -1.25], [0, -1.0]].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(pts, 14);
}

interface BellView { g: Group; bell: Mesh; halo: Sprite; swing: number; id: number; region: number }

/** Durée de l'onde d'un carillon qui sonne (s). */
export const CHIME_LIFE = 1.6;
export const SPARKS = 36;
/** Durée de la gerbe d'étincelles (s). */
export const SPARK_LIFE = 1.4;
/** Onde d'un carillon : échelle de l'anneau (1 au départ) et opacité, selon l'âge (s). Null une fois finie. */
export function chimeWave(age: number): { scale: number; opacity: number } | null {
  if (age < 0 || age >= CHIME_LIFE) return null;
  const k = age / CHIME_LIFE;
  return { scale: 1 + (1 - (1 - k) ** 3) * 9, opacity: (1 - k) ** 1.5 * 0.9 };
}

export class Props {
  readonly group = new Group();
  private bells: BellView[] = [];
  private shrines: { g: Group; rune: Mesh; halo: Sprite; region: number }[] = [];
  private plumes: { g: Group; id: number; region: number; base: number }[] = [];
  private thermalPts: Points;
  private thermalMat: ShaderMaterial;
  private thermalActive: Float32Array;
  private thermalOf: number[] = [];
  private rivers: { mesh: Mesh; mat: ShaderMaterial; from: number }[] = [];
  private rings: { mesh: Mesh; region: number; index: number }[][] = [];
  private walls: { mesh: Mesh; mat: ShaderMaterial; region: number }[] = [];
  private eye: Group;
  private eyeMat: MeshBasicMaterial;
  private stone = new MeshLambertMaterial({ color: 0xd8cbb8, flatShading: true });
  /** Ondes lumineuses des carillons qui viennent de sonner. */
  private waves: { mesh: Mesh; born: number; halo: Sprite; base: number }[] = [];
  private waveGeo = new TorusGeometry(5.2, 0.35, 6, 40);
  private now = 0;
  /** Gerbe d'étincelles devant le planeur quand un carillon sonne : on voit le son, même carillon passé. */
  private sparks = new Group();
  private sparkMat = new SpriteMaterial({ map: glowTexture(), color: 0xffc35a, transparent: true, opacity: 0, depthWrite: false, fog: false });
  private sparkPos = new Float32Array(SPARKS * 3);
  private sparkVel = new Float32Array(SPARKS * 3);
  private sparkBorn = -1;

  constructor(private game: Game) {
    const w = game.world;
    const bronze = new MeshLambertMaterial({ color: 0xc08a3e, emissive: 0x3a2008, flatShading: true });
    const bellGeo = bellGeometry(), ringGeo = new TorusGeometry(5.2, 0.55, 6, 24);
    for (const b of w.bells) {
      const g = new Group();
      g.position.set(b.x, b.y, b.z);
      g.rotation.y = (b.id * 1.7) % 6.28;
      const ring = new Mesh(ringGeo, this.stone);
      const bell = new Mesh(bellGeo, bronze.clone());
      bell.position.y = 1.2;
      const halo = glow(REGIONS[b.region].palette.accent, 18, 0.35);
      g.add(ring, bell, halo);
      this.group.add(g);
      this.bells.push({ g, bell, halo, swing: 0, id: b.id, region: b.region });
    }

    // Sanctuaires : deux piliers, une arche, une rune flottante.
    const pillarGeo = new BoxGeometry(2.6, 1, 2.6), archGeo = new TorusGeometry(13, 1.3, 6, 28, Math.PI), runeGeo = new CircleGeometry(4.5, 6);
    for (const s of w.shrines) {
      const is = w.islands[s.island];
      const top = islandHeight(is, s.x, s.z);
      const g = new Group();
      g.position.set(s.x, s.y, s.z);
      g.rotation.y = -s.facing + Math.PI / 2;
      const h = s.y - top;
      for (const sx of [-13, 13]) {
        const p = new Mesh(pillarGeo, this.stone);
        p.scale.y = h;
        p.position.set(sx, -h / 2, 0);
        g.add(p);
      }
      const arch = new Mesh(archGeo, this.stone);
      g.add(arch);
      const rune = new Mesh(runeGeo, new MeshBasicMaterial({ color: 0x8a8a8a, transparent: true, opacity: 0.7, side: 2, fog: false }));
      const halo = glow(REGIONS[s.region].palette.accent, 40, 0);
      g.add(rune, halo);
      this.group.add(g);
      this.shrines.push({ g, rune, halo, region: s.region });
    }

    // Plumes.
    const featherGeo = new CylinderGeometry(0.05, 0.6, 3.2, 4);
    featherGeo.translate(0, 1.6, 0);
    const featherMat = new MeshBasicMaterial({ color: 0xfff6e0, fog: false });
    for (const p of w.plumes) {
      const g = new Group();
      g.position.set(p.x, p.y, p.z);
      const f = new Mesh(featherGeo, featherMat);
      f.rotation.z = 0.5;
      g.add(f, glow(0xffe9b0, 9, 0.7));
      this.group.add(g);
      this.plumes.push({ g, id: p.id, region: p.region, base: p.y });
    }

    // Thermiques : particules dorées qui montent en spirale.
    const PER = 70, ths = w.thermals;
    const n = ths.reduce((s, t) => s + (t.final ? PER * 4 : PER), 0);
    const center = new Float32Array(n * 4), param = new Float32Array(n * 4);
    let k = 0;
    ths.forEach((t, ti) => {
      const cnt = t.final ? PER * 4 : PER;
      for (let i = 0; i < cnt; i++, k++) {
        center.set([t.x, 0, t.z, t.top], k * 4);
        param.set([t.w * (2 + Math.random() * 2), Math.random(), t.r * (0.15 + Math.random() * 0.65), 0], k * 4);
        this.thermalOf.push(ti);
      }
    });
    const tg = new BufferGeometry();
    tg.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    tg.setAttribute('aCenter', new BufferAttribute(center, 4));
    tg.setAttribute('aParam', new BufferAttribute(param, 4));
    this.thermalActive = param;
    this.thermalMat = thermalMaterial();
    this.thermalPts = new Points(tg, this.thermalMat);
    this.thermalPts.frustumCulled = false;
    this.group.add(this.thermalPts);

    // Rivières de vent.
    for (const rv of w.rivers) {
      const pts = rv.points.slice(0, rv.points.length - 2).map((p) => new Vector3(p.x, p.y, p.z));
      const curve = new CatmullRomCurve3(pts);
      const mat = riverMaterial(REGIONS[rv.to].palette.accent);
      const mesh = new Mesh(new TubeGeometry(curve, 120, rv.radius * 0.55, 10, false), mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rivers.push({ mesh, mat, from: rv.from });
    }

    // Couronnes.
    const ringG = new TorusGeometry(9, 0.45, 6, 28);
    for (const c of w.courses) {
      this.rings.push(c.rings.map((r, i) => {
        const m = new Mesh(ringG, new MeshBasicMaterial({ color: i === 0 ? 0xfff2a8 : 0xffc96b, transparent: true, opacity: 0.85, fog: false }));
        m.position.set(r.x, r.y, r.z);
        m.rotation.y = -r.heading + Math.PI / 2;
        this.group.add(m);
        return { mesh: m, region: c.region, index: i };
      }));
    }

    // Cairns.
    const cairnGeo = new DodecahedronGeometry(1, 0);
    for (const is of w.islands.filter((i) => i.cairn)) {
      const cx = is.x + is.r * 0.15, cz = is.z - is.r * 0.1;
      let y = islandHeight(is, cx, cz);
      if (!isFinite(y)) y = is.top;
      const g = new Group();
      [2.2, 1.7, 1.3, 0.9].forEach((s, i) => {
        const m = new Mesh(cairnGeo, this.stone);
        m.scale.set(s, s * 0.6, s);
        m.position.y = y + 0.8 + i * 1.5;
        m.rotation.y = i;
        g.add(m);
      });
      g.position.set(cx, 0, cz);
      const flag = glow(REGIONS[is.region].palette.accent, 10, 0.6);
      flag.position.set(0, y + 8, 0);
      g.add(flag);
      this.group.add(g);
    }

    // Murailles de vent autour des régions encore fermées.
    REGIONS.forEach((reg, i) => {
      if (i === 0) return;
      const mat = wallMaterial();
      mat.uniforms.uColor.value = new Color(reg.palette.cloud);
      mat.uniforms.uShade.value = new Color(reg.palette.cloudShade);
      const mesh = new Mesh(new CylinderGeometry(reg.radius + 40, reg.radius + 40, 520, 64, 1, true), mat);
      mesh.position.set(reg.cx, 240, reg.cz);
      this.group.add(mesh);
      this.walls.push({ mesh, mat, region: i });
    });

    // L'Œil du Zéphyr.
    this.eye = new Group();
    this.eye.position.set(EYE.x, EYE.y, EYE.z);
    this.eyeMat = new MeshBasicMaterial({ color: 0xc8f4ff, transparent: true, opacity: 0.25, fog: false });
    const t1 = new Mesh(new TorusGeometry(EYE.radius, 1.4, 8, 48), this.eyeMat);
    const t2 = new Mesh(new TorusGeometry(EYE.radius * 1.6, 0.6, 6, 48), this.eyeMat);
    t1.rotation.x = t2.rotation.x = Math.PI / 2;
    this.eye.add(t1, t2, glow(0xc8f4ff, 160, 0.5));
    this.group.add(this.eye);
    // Sprites plutôt que points : la taille des points est plafonnée sur certains téléphones.
    for (let i = 0; i < SPARKS; i++) {
      const sp = new Sprite(this.sparkMat);
      sp.scale.setScalar(1.4 + (i % 5) * 0.35);
      this.sparks.add(sp);
    }
    this.sparks.visible = false;
    this.group.add(this.sparks);
  }

  update(t: number, dt: number): void {
    const g = this.game;
    this.now = t;
    this.updateSparks(t, dt);
    for (const w of this.waves) {
      const s = chimeWave(t - w.born);
      w.mesh.visible = !!s;
      if (!s) { w.halo.scale.setScalar(w.base); continue; }
      w.mesh.scale.setScalar(s.scale);
      (w.mesh.material as MeshBasicMaterial).opacity = s.opacity;
      // Le halo du carillon s'embrase puis revient.
      w.halo.scale.setScalar(w.base * (1 + s.opacity * 1.6));
    }
    this.waves = this.waves.filter((w) => {
      if (t - w.born < CHIME_LIFE) return true;
      w.mesh.parent?.remove(w.mesh);
      (w.mesh.material as MeshBasicMaterial).dispose();
      return false;
    });
    for (const b of this.bells) {
      const rung = g.rung.has(b.id);
      b.g.visible = g.unlocked[b.region];
      const mat = b.bell.material as MeshLambertMaterial;
      if (rung) {
        b.swing = Math.max(0, b.swing - dt * 0.15);
        mat.emissive.setHex(0xffb547).multiplyScalar(0.5);
        b.halo.material.opacity = 0.55;
      } else {
        b.halo.material.opacity = 0.25 + Math.sin(t * 2 + b.id) * 0.1;
      }
      b.bell.rotation.z = Math.sin(t * 6) * b.swing * 0.5 + Math.sin(t * 0.8 + b.id) * 0.05;
    }
    for (const s of this.shrines) {
      const awake = g.awake[s.region];
      const ready = !awake && g.bellsLeft(s.region) === 0;
      const m = s.rune.material as MeshBasicMaterial;
      m.color.set(awake || ready ? REGIONS[s.region].palette.accent : 0x8a8a8a);
      s.halo.material.opacity = awake ? 0.6 : ready ? 0.35 + Math.sin(t * 3) * 0.2 : 0;
      s.rune.rotation.z = t * (awake ? 0.6 : ready ? 0.3 : 0.05);
    }
    for (const p of this.plumes) {
      p.g.visible = g.unlocked[p.region] && !g.plumes.has(p.id);
      if (p.g.visible) { p.g.position.y = p.base + Math.sin(t * 1.5 + p.id) * 0.8; p.g.rotation.y = t * 1.2 + p.id; }
    }
    // Activation des thermiques selon la progression.
    const ths = g.world.thermals;
    let dirty = false;
    for (let i = 0; i < this.thermalOf.length; i++) {
      const th = ths[this.thermalOf[i]];
      const on = g.unlocked[th.region] && (!th.final || g.column) ? 1 : 0;
      if (this.thermalActive[i * 4 + 3] !== on) { this.thermalActive[i * 4 + 3] = on; dirty = true; }
    }
    if (dirty) this.thermalPts.geometry.attributes.aParam.needsUpdate = true;
    this.thermalMat.uniforms.uTime.value = t;
    for (const r of this.rivers) {
      r.mesh.visible = g.awake[r.from];
      r.mat.uniforms.uTime.value = t;
      r.mat.uniforms.uOn.value = Math.min(1, (r.mat.uniforms.uOn.value as number) + (r.mesh.visible ? dt * 0.5 : -1));
    }
    const run = g.course;
    for (const rs of this.rings) for (const r of rs) {
      r.mesh.visible = g.unlocked[r.region];
      const m = r.mesh.material as MeshBasicMaterial;
      if (run && run.def.region === r.region) {
        m.opacity = r.index === run.next ? 1 : r.index < run.next ? 0.12 : 0.4;
        m.color.set(r.index === run.next ? 0xffffff : 0xffc96b);
      } else {
        m.opacity = r.index === 0 ? 0.9 : 0.35;
        m.color.set(r.index === 0 ? 0xfff2a8 : 0xffc96b);
      }
      if (r.index === 0) r.mesh.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
    }
    for (const wl of this.walls) {
      wl.mesh.visible = !g.unlocked[wl.region];
      wl.mat.uniforms.uTime.value = t;
    }
    this.eyeMat.opacity = g.column ? 0.7 + Math.sin(t * 2) * 0.2 : 0.15;
    this.eye.rotation.y = t * 0.2;
  }

  /** Fait vibrer un carillon qui vient de sonner. */
  ring(id: number): void {
    const b = this.bells.find((x) => x.id === id);
    if (!b) return;
    b.swing = 1;
    this.burst();
    // Une onde de lumière part du carillon, à plat puis vers toi : on voit le son s'étendre.
    const mat = new MeshBasicMaterial({ color: REGIONS[b.region].palette.accent, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false });
    for (const tilt of [Math.PI / 2, 0]) {
      const m = new Mesh(this.waveGeo, tilt ? mat : mat.clone());
      m.rotation.x = tilt;
      m.position.y = 0.6;
      b.g.add(m);
      this.waves.push({ mesh: m, born: this.now + (tilt ? 0 : 0.15), halo: b.halo, base: 18 });
    }
  }

  private updateSparks(t: number, dt: number): void {
    const age = t - this.sparkBorn;
    this.sparks.visible = this.sparkBorn >= 0 && age < SPARK_LIFE;
    if (!this.sparks.visible) return;
    const P = this.sparkPos, V = this.sparkVel;
    for (let i = 0; i < P.length; i++) {
      P[i] += V[i] * dt;
      V[i] *= 1 - dt * 1.6;
    }
    for (let i = 1; i < P.length; i += 3) V[i] -= 4 * dt;
    this.sparkMat.opacity = (1 - age / SPARK_LIFE) ** 1.3;
    this.sparks.children.forEach((sp, i) => sp.position.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
  }

  /** Gerbe d'étincelles dorées qui jaillit autour du planeur. */
  private burst(): void {
    const s = this.game.glider;
    const c = Math.cos(s.heading), sn = Math.sin(s.heading);
    const x = s.x + c * 5, y = s.y + 2, z = s.z + sn * 5;
    for (let i = 0; i < SPARKS; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 - 0.3, v = 9 + Math.random() * 11;
      this.sparkPos.set([x, y, z], i * 3);
      this.sparkVel.set([Math.cos(a) * Math.cos(e) * v + c * 6, Math.sin(e) * v + 3, Math.sin(a) * Math.cos(e) * v + sn * 6], i * 3);
    }
    this.sparkBorn = this.now;
  }

  /** Nombre d'ondes de carillon visibles (parcours automatisés). */
  get chimeWaves(): number { return this.waves.length; }
}

export { Color };
