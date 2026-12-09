/**
 * Application : machine à états (titre → récit → vol ⇄ pause → fin), boucle de rendu,
 * sauvegarde automatique, options, mode démonstration (pilote automatique).
 */
import { Vector3 } from 'three';
import { Game } from '../game/game';
import { Autopilot } from '../bot/autopilot';
import { Input } from '../input/input';
import { Audio } from '../audio/audio';
import { Renderer, type Quality } from '../render/renderer';
import { Hud } from '../ui/hud';
import { TouchControls, isTouch } from '../ui/touch';
import { Coach } from '../ui/coach';
import { guideStep, turnLearned, turnProgress, type GuideStep } from '../game/guide';
import type { GameInput } from '../game/game';
import { ui } from '../ui/dom';
import { StoryBanner } from '../ui/recit';
import { titleScreen, menuScreen, endScreen, clearScreens, regionCard, PROLOGUE, type MenuTab, type Options } from '../ui/screens';
import { snapshot, store, load, clear, restore, type KV } from '../save/save';
import { safeKV, loadOptions, saveOptions } from './storage';
import { handleEvent } from './events';
import { buzz, HAPTICS, setHaptics } from '../core/haptics';
import { REGIONS } from '../world/regions';
import type { ActionRetour, EtatRetour } from '../native/retour';

export type AppState = 'titre' | 'recit' | 'jeu' | 'pause' | 'fin';

const AUTOSAVE_EVERY = 20;
const BOT_DT = 1 / 15;

export class App {
  state: AppState = 'titre';
  game: Game;
  bot: Autopilot | null = null;
  /** Vol libre : tout est ouvert, rien n'est sauvegardé. */
  free = false;
  playSeconds = 0;
  readonly kv: KV = safeKV();
  readonly options: Options;
  readonly renderer: Renderer;
  readonly input = new Input();
  readonly audio = new Audio();
  readonly hud: Hud;
  readonly story: StoryBanner;
  readonly touch: TouchControls | null;
  readonly coach: Coach;
  /** Étape du premier vol guidé en cours (null : rien à montrer). */
  guide: GuideStep = null;
  private guideTurn = 0;
  private seen = new Set<number>();
  private sinceSave = 0;
  private wasBoosting = false;
  private t = 0;
  private last = 0;
  private menu: HTMLElement | null = null;
  private botSpeed = 1;
  private v = new Vector3();
  private drawn = false;

  constructor(canvas: HTMLCanvasElement, private params = new URLSearchParams(location.search)) {
    this.options = loadOptions(this.kv);
    this.renderer = new Renderer(canvas);
    this.game = new Game(this.seedParam());
    this.renderer.setGame(this.game);
    this.applyOptions();
    this.hud = new Hud(ui(), () => this.openMenu('carnet'), () => this.openMenu('carte'));
    this.story = new StoryBanner(ui());
    this.touch = isTouch() ? new TouchControls(ui(), this.input) : null;
    this.coach = new Coach(ui());
    document.body.classList.toggle('tactile', this.touch !== null);
    this.input.onKey = (code) => this.onKey(code);
    const wake = () => this.audio.start();
    addEventListener('pointerdown', wake, { once: true });
    addEventListener('keydown', wake, { once: true });
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.save(); if (this.state === 'jeu' && !this.bot) this.openMenu('carnet'); }
    });
    document.getElementById('chargement')?.remove();

    if (this.params.get('bot') === '1') this.startBot();
    else this.showTitle();
    this.last = performance.now();
    requestAnimationFrame((n) => this.frame(n));
  }

  private seedParam(): number | undefined {
    const s = Number(this.params.get('graine'));
    return Number.isInteger(s) && s > 0 ? s : undefined;
  }

  // ——— États ———

  private setState(s: AppState): void {
    this.state = s;
    document.body.classList.toggle('en-vol', s === 'jeu' || s === 'pause');
    document.body.classList.toggle('en-pause', s === 'pause');
  }

  showTitle(): void {
    clearScreens();
    this.story.stop();
    this.menu = null;
    this.setState('titre');
    const saved = load(this.kv, this.counts());
    titleScreen(saved !== null, () => this.newGame(), () => this.continueGame(), () => this.freeFlight());
  }

  private counts() { return { bells: this.game.world.bells.length, plumes: this.game.world.plumes.length }; }

  private use(g: Game, playSeconds: number): void {
    this.game = g;
    this.playSeconds = playSeconds;
    this.renderer.setGame(g);
    this.seen = new Set();
    this.sinceSave = 0;
    g.drain();
  }

  newGame(): void {
    // Le premier vol guidé déjà fait le reste, même quand on recommence l'histoire.
    const guided = load(this.kv, this.counts())?.data.guided ?? false;
    clear(this.kv);
    this.free = false;
    const g = new Game(this.seedParam());
    g.guided = guided;
    this.use(g, 0);
    clearScreens();
    this.fly();
    // Jeu direct : le prologue défile en bandeau pendant le vol, une fois le nom de la région effacé.
    this.story.start(PROLOGUE, 5.5);
  }

  continueGame(): void {
    const saved = load(this.kv, this.counts());
    if (!saved) { this.newGame(); return; }
    this.free = false;
    this.use(restore(saved.data), saved.data.playSeconds);
    clearScreens();
    this.story.stop();
    this.fly();
    if (saved.fromBackup) this.hud.toast('Sauvegarde de secours restaurée', 'info', 4000);
  }

  freeFlight(): void {
    this.free = true;
    const g = new Game(this.seedParam());
    g.unlocked = REGIONS.map(() => true);
    g.awake = g.awake.map(() => true);
    g.column = true;
    g.ended = true;
    this.use(g, 0);
    clearScreens();
    this.story.stop();
    this.fly();
    this.hud.toast('Vol libre : tous les cieux sont ouverts', 'info', 4000);
  }

  private fly(): void {
    this.setState('jeu');
    const r = this.game.region;
    if (!this.seen.has(r)) { this.seen.add(r); regionCard(r); }
  }

  openMenu(tab: MenuTab): void {
    if (this.state !== 'jeu') return;
    this.setState('pause');
    this.save();
    this.menu = menuScreen(this.game, this.playSeconds, this.options, tab, {
      resume: () => this.resume(),
      quit: () => { this.save(); this.showTitle(); },
      options: (o) => { Object.assign(this.options, o); this.applyOptions(); saveOptions(this.kv, this.options); },
    });
  }

  resume(): void {
    if (this.state !== 'pause') return;
    this.menu?.remove();
    this.menu = null;
    this.setState('jeu');
  }

  toggleMenu(): void { if (this.state === 'pause') this.resume(); else this.openMenu('carnet'); }

  private finish(): void {
    if (this.free || this.state === 'fin') return;
    this.save();
    this.menu?.remove();
    this.setState('fin');
    endScreen(this.game, this.playSeconds, () => this.continueAfterEnd(), () => this.showTitle());
  }

  private continueAfterEnd(): void { this.setState('jeu'); }

  private startBot(): void {
    this.botSpeed = Math.max(1, Math.min(200, Number(this.params.get('vitesse')) || 1));
    this.bot = new Autopilot();
    this.free = false;
    this.use(new Game(this.seedParam()), 0);
    this.fly();
  }

  private onKey(code: string): void {
    if (code === 'Escape' || code === 'KeyP') this.toggleMenu();
    else if (code === 'KeyM') { if (this.state === 'pause') this.resume(); else this.openMenu('carte'); }
    else if (code === 'KeyC') this.renderer.chase.orbit = !this.renderer.chase.orbit;
  }

  // ——— Appli Android ———

  /** Ce que voit le joueur (bouton retour du téléphone). */
  etatRetour(): EtatRetour { return { ecran: this.state }; }

  /** Applique l'action du bouton retour (sauf « quitter »). */
  retour(a: Exclude<ActionRetour, 'quitter'>): void {
    if (a === 'pause') this.openMenu('carnet');
    else if (a === 'reprendre') this.resume();
    else { this.save(); this.showTitle(); }
  }

  /** L'appli passe derrière (true) ou revient (false) : vol en pause, son coupé, partie sauvegardée. */
  veille(active: boolean): void {
    this.audio.suspend(active);
    if (!active) return;
    this.save();
    if (this.state === 'jeu' && !this.bot) this.openMenu('carnet');
  }

  // ——— Options et sauvegarde ———

  private applyOptions(): void {
    const o = this.options;
    this.input.options = { invertPitch: o.invertPitch, sensitivity: o.sensitivity };
    setHaptics(o.vibrations);
    this.audio.setVolumes(o.volume, o.music);
    if (this.renderer.quality !== o.quality) this.renderer.setQuality(o.quality as Quality);
  }

  save(): void {
    if (this.free || this.state === 'titre' || this.state === 'recit') return;
    this.sinceSave = 0;
    try { store(this.kv, snapshot(this.game, this.playSeconds)); } catch { /* jamais bloquant */ }
  }

  // ——— Boucle ———

  private frame(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    let input: GameInput | null = null;
    this.last = now;
    this.t += dt;
    const g = this.game;
    if (this.state === 'jeu') {
      if (this.bot && !this.bot.done) {
        let left = dt * this.botSpeed;
        while (left > 1e-6) {
          const step = Math.min(BOT_DT, left);
          g.step(this.bot.decide(g), step);
          left -= step;
        }
      } else {
        input = this.input.read();
        g.step(input, dt);
      }
      this.playSeconds += dt * (this.bot ? this.botSpeed : 1);
      this.sinceSave += dt;
      for (const e of g.drain()) {
        handleEvent(g, e, { hud: this.hud, audio: this.audio, renderer: this.renderer, seen: this.seen, onEnd: () => this.finish(), save: () => this.save(), project: (x, y, z) => this.project(x, y, z) });
      }
      if (this.sinceSave > AUTOSAVE_EVERY) this.save();
    }
    const s = g.glider;
    const flying = this.state === 'jeu' && !s.perched;
    if (flying && s.boosting && !this.wasBoosting && !this.bot) buzz(HAPTICS.boost);
    this.wasBoosting = s.boosting;
    this.audio.update(dt, flying ? s.airspeed : 0, g.air.w - 0.9, flying, g.region);
    // Titre et épilogue couvrent tout l'écran : la scène 3D n'est dessinée qu'une fois
    // (shaders prêts pour le vol), puis plus du tout tant qu'ils sont là (batterie, démarrage rapide).
    const covered = this.state === 'titre' || this.state === 'fin';
    if (!covered || !this.drawn) { this.renderer.render(dt, this.t); this.drawn = true; }
    this.story.tick(dt, this.state === 'jeu');
    if (this.state === 'jeu' || this.state === 'pause') {
      this.hud.update(g, (x, y, z) => this.project(x, y, z), this.touch !== null);
      this.touch?.setPerched(s.perched);
    }
    this.updateGuide(input, dt);
    requestAnimationFrame((n) => this.frame(n));
  }

  /** Premier vol guidé : étape à montrer, et fin du guidage après un vrai virage du joueur. */
  private updateGuide(input: GameInput | null, dt: number): void {
    const g = this.game;
    const ctx = { done: g.guided, bot: this.bot !== null, free: this.free, playing: this.state === 'jeu', perched: g.glider.perched };
    let step = guideStep(ctx);
    if (input) {
      this.guideTurn = turnProgress(this.guideTurn, step, input.turn, dt);
      if (turnLearned(this.guideTurn)) {
        g.guided = true;
        this.guideTurn = 0;
        step = null;
        this.save();
      }
    }
    this.guide = step;
    this.coach.update(step, this.touch !== null, this.touch ? this.touch.takeoffBtn : this.hud.hint);
  }

  private project(x: number, y: number, z: number) {
    const cam = this.renderer.chase.cam;
    this.v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    const behind = this.v.z > 0;
    this.v.applyMatrix4(cam.projectionMatrix);
    return { x: (this.v.x * 0.5 + 0.5) * innerWidth, y: (-this.v.y * 0.5 + 0.5) * innerHeight, behind };
  }
}
