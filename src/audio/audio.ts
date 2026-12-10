/**
 * Son procédural (Web Audio) : souffle du vent selon la vitesse, bips du variomètre
 * quand on monte, carillons, plumes, sanctuaires, nappe musicale par région.
 */
import { ARPEGE_ENVOL } from '../render/envol';

const NOTES = [0, 2, 4, 7, 9, 12, 14, 16];
const ROOTS = [57, 62, 60, 55, 53, 50];
const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
  private ctx: AudioContext | null = null;
  private fx!: GainNode;
  private music!: GainNode;
  private wind!: GainNode;
  private windFilter!: BiquadFilterNode;
  private nextBeep = 0;
  private padTimer = 0;
  private region = 0;
  volume = 0.8;
  musicVolume = 0.5;

  /** À appeler sur un geste de l'utilisateur (politique des navigateurs). */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const c = new Ctx();
    this.ctx = c;
    this.fx = c.createGain(); this.fx.connect(c.destination);
    this.music = c.createGain(); this.music.connect(c.destination);
    this.setVolumes(this.volume, this.musicVolume);
    // Bruit rose filtré pour le vent.
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048;
      d[i] = (b0 + b1 + b2) * 0.35;
    }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    this.windFilter = c.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.Q.value = 0.7;
    this.wind = c.createGain(); this.wind.gain.value = 0;
    src.connect(this.windFilter).connect(this.wind).connect(this.fx);
    src.start();
  }

  /** Coupe le son quand l'appli passe derrière (true), le rend au retour (false). */
  suspend(on: boolean): void {
    if (!this.ctx) return;
    void (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  setVolumes(fx: number, music: number): void {
    this.volume = fx; this.musicVolume = music;
    if (!this.ctx) return;
    this.fx.gain.value = fx;
    this.music.gain.value = music * 0.5;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, dest?: AudioNode): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.fx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** Cloche : partiels inharmoniques. */
  bell(pitch = 0): void {
    const f = midi(ROOTS[this.region] + 12 + pitch);
    [[1, 0.25, 3.5], [2.76, 0.08, 2.2], [5.4, 0.05, 1.2], [0.5, 0.06, 4]].forEach(([k, g, d]) => this.tone(f * k, d, 'sine', g));
  }
  plume(): void { [0, 4, 7, 12].forEach((n, i) => this.tone(midi(ROOTS[this.region] + 24 + n), 0.5, 'triangle', 0.05, i * 0.06)); }
  shrine(): void { [0, 7, 12, 16, 19, 24].forEach((n, i) => this.tone(midi(ROOTS[this.region] + n), 5, 'sine', 0.09, i * 0.18)); }
  bump(): void { this.tone(90, 0.25, 'triangle', 0.15); }
  land(): void { this.tone(220, 0.2, 'sine', 0.06); this.tone(330, 0.3, 'sine', 0.04, 0.05); }
  /** Envol : un souffle qui monte, puis l'arpège de la région. */
  envol(): void {
    const c = this.ctx;
    if (c) {
      const len = Math.floor(c.sampleRate * 1.1), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, c.currentTime); f.frequency.exponentialRampToValueAtTime(2400, c.currentTime + 0.9);
      const gn = c.createGain(); gn.gain.setValueAtTime(0.0001, c.currentTime);
      gn.gain.exponentialRampToValueAtTime(0.16, c.currentTime + 0.25); gn.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.05);
      src.connect(f); f.connect(gn); gn.connect(this.fx); src.start(); src.stop(c.currentTime + 1.1);
    }
    ARPEGE_ENVOL.forEach((n, i) => this.tone(midi(ROOTS[this.region] + 12 + n), 0.9, 'triangle', 0.05, 0.12 + i * 0.07));
  }
  ring(): void { this.tone(midi(84), 0.3, 'sine', 0.07); }

  update(dt: number, airspeed: number, climb: number, flying: boolean, region: number): void {
    const c = this.ctx;
    if (!c) return;
    this.region = region;
    const target = flying ? Math.min(0.5, 0.06 + (airspeed - 9) * 0.02) : 0.03;
    this.wind.gain.value += (target - this.wind.gain.value) * Math.min(1, dt * 3);
    this.windFilter.frequency.value = 300 + airspeed * 40;
    // Variomètre : bips qui accélèrent et montent avec l'ascendance.
    this.nextBeep -= dt;
    if (flying && climb > 0.3 && this.nextBeep <= 0) {
      this.tone(520 + climb * 90, 0.09, 'sine', 0.035);
      this.nextBeep = Math.max(0.12, 0.6 - climb * 0.09);
    }
    // Nappe : un accord lent toutes les 6 s, gamme pentatonique de la région.
    this.padTimer -= dt;
    if (this.padTimer <= 0) {
      this.padTimer = 6;
      const root = ROOTS[region];
      const pick = [0, NOTES[2 + Math.floor(Math.random() * 3)], NOTES[4 + Math.floor(Math.random() * 3)]];
      pick.forEach((n, i) => this.tone(midi(root - 12 + n), 7.5, 'sine', 0.05, i * 0.4, this.music));
      if (Math.random() < 0.6) this.tone(midi(root + 12 + NOTES[Math.floor(Math.random() * NOTES.length)]), 2.5, 'triangle', 0.025, 1.5 + Math.random() * 2, this.music);
    }
  }
}
