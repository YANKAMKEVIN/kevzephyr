/**
 * Moteur de rendu : scène three.js, lumière d'ambiance changeante,
 * qualité adaptative (résolution, densité) pour tenir 60 i/s sur mobile.
 */
import { Color, DirectionalLight, Fog, HemisphereLight, Scene, WebGLRenderer } from 'three';
import type { Game } from '../game/game';
import { BIRDS, BIRDS_LITE, Flock } from './birds';
import { ChaseCam } from './camera';
import { envolCourbe } from './envol';
import { CloudSea } from './clouds';
import { GliderView } from './glider';
import { buildIslands } from './islands';
import { ambienceAt, newAmbience } from './palette';
import { Props } from './props';
import { Sky } from './sky';
import { WindStreaks } from './wind';

export type Quality = 'auto' | 'haute' | 'moyenne' | 'basse';

export class Renderer {
  readonly gl: WebGLRenderer;
  readonly scene = new Scene();
  readonly chase: ChaseCam;
  readonly glider = new GliderView();
  props!: Props;
  private sky = new Sky();
  private clouds = new CloudSea();
  private wind = new WindStreaks();
  readonly flock = new Flock();
  private wasBoosting = false;
  private wasPerched = true;
  /** Temps écoulé depuis le dernier décollage (s), et nombre d'envols joués. */
  private envolT = Infinity;
  envols = 0;
  /** État des effets de vitesse, lu par les parcours automatisés. */
  get feel(): { wind: number; kick: number; fov: number; lite: boolean; birds: number; flockGap: number; chimes: number; envol: number; envols: number } {
    const l = this.flock.lead, s = this.game?.glider;
    const flockGap = s ? Math.hypot(l.x - s.x, l.y - s.y, l.z - s.z) : Infinity;
    return { wind: this.wind.intensity, kick: this.chase.kick, fov: this.chase.cam.fov, lite: this.lite, birds: this.lite ? BIRDS_LITE : BIRDS, flockGap, chimes: this.props?.chimeWaves ?? 0, envol: this.chase.envol, envols: this.envols };
  }
  private hemi = new HemisphereLight(0xffffff, 0x886677, 1.1);
  private sun = new DirectionalLight(0xffffff, 1.6);
  private amb = newAmbience();
  private fog = new Fog(0xffffff, 300, 2600);
  private game: Game | null = null;
  quality: Quality = 'auto';
  private scale = 1;
  private frameTimes: number[] = [];
  fps = 60;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.setClearColor(0x88aacc);
    this.chase = new ChaseCam(innerWidth / innerHeight);
    this.scene.fog = this.fog;
    this.scene.add(this.sky.mesh, this.clouds.mesh, this.hemi, this.sun, this.glider.group, ...this.glider.lines, this.wind.mesh, this.flock.mesh);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /** Construit le monde d'une partie (îles, objets). */
  setGame(g: Game): void {
    if (this.game) {
      for (const o of this.scene.children.filter((c) => c.userData.world)) this.scene.remove(o);
    }
    this.game = g;
    const islands = buildIslands(g.world);
    islands.userData.world = true;
    this.props = new Props(g);
    this.props.group.userData.world = true;
    this.scene.add(islands, this.props.group);
    this.chase.snap(g.glider);
    this.glider.update(g.glider, 0, true);
  }

  private pixelRatio(): number {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const q = this.quality;
    const base = q === 'haute' ? dpr : q === 'moyenne' ? Math.min(dpr, 1.25) : q === 'basse' ? Math.min(dpr, 0.8) : dpr;
    return base * (q === 'auto' ? this.scale : 1);
  }

  resize(): void {
    this.gl.setPixelRatio(this.pixelRatio());
    this.gl.setSize(innerWidth, innerHeight, false);
    this.chase.cam.aspect = innerWidth / innerHeight;
    this.chase.cam.updateProjectionMatrix();
  }

  /** Appareil à la peine : on renonce aux effets décoratifs les plus coûteux. */
  get lite(): boolean { return this.quality === 'basse' || (this.quality === 'auto' && this.scale <= 0.65); }

  setQuality(q: Quality): void { this.quality = q; this.scale = 1; this.resize(); }

  /** Qualité adaptative : baisse la résolution si l'image ralentit, la remonte sinon. */
  private adapt(dt: number): void {
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    this.fps = 1 / avg;
    if (this.quality !== 'auto') return;
    const prev = this.scale;
    if (this.fps < 45) this.scale = Math.max(0.5, this.scale - 0.15);
    else if (this.fps > 58 && this.scale < 1) this.scale = Math.min(1, this.scale + 0.05);
    if (prev !== this.scale) this.resize();
  }

  render(dt: number, t: number): void {
    const g = this.game;
    if (!g) return;
    this.adapt(dt);
    const s = g.glider;
    this.glider.update(s, t);
    if (s.boosting && !this.wasBoosting && !s.perched) this.chase.kick = 1;
    this.wasBoosting = s.boosting;
    // L'envol : on quitte le perchoir.
    if (this.wasPerched && !s.perched && g.respawn <= 0) {
      this.envolT = 0;
      this.envols++;
    }
    this.wasPerched = s.perched;
    this.envolT += dt;
    const ev = envolCourbe(this.envolT);
    this.chase.envol = ev;
    this.chase.reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.chase.update(s, dt, (x, z) => g.terrain.ground(x, z).h);
    const cam = this.chase.cam.position;
    this.wind.update(s, this.chase.cam, dt, t, !s.perched && !this.chase.orbit, this.lite, this.chase.reduit ? 0 : ev);
    const a = ambienceAt(cam.x, cam.z, this.amb);
    // Fin de partie : l'aube revient sur tout l'archipel.
    if (g.ended) { a.sunHeight = Math.max(a.sunHeight, 0.15); a.horizon.lerp(new Color(0xf6c99a), 0.5); a.zenith.lerp(new Color(0x5d7fb8), 0.4); }
    this.sky.update(a.zenith, a.horizon, a.sun, a.sunHeight, t, cam.x, cam.y, cam.z);
    this.clouds.update(a.cloud, a.cloudShade, a.fog, this.sky.sunDir, t, cam);
    this.fog.color.copy(a.fog);
    this.gl.setClearColor(a.fog);
    const day = Math.max(0.25, Math.min(1, a.sunHeight * 2 + 0.6));
    this.hemi.color.copy(a.zenith).lerp(new Color(0xffffff), 0.55);
    this.hemi.groundColor.copy(a.cloudShade);
    this.hemi.intensity = 0.7 + day * 0.6;
    this.sun.color.copy(a.sun);
    this.sun.intensity = 0.4 + day * 1.4;
    this.sun.position.copy(this.sky.sunDir).multiplyScalar(500).add(cam);
    this.sun.target.position.copy(cam);
    this.sun.target.updateMatrixWorld();
    this.flock.update(s, dt, t, this.lite);
    this.props.update(t, dt);
    this.gl.render(this.scene, this.chase.cam);
  }
}
