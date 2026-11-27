/** Entrées : clavier, manette, et bâton tactile (alimenté par l'interface). */
import { clamp } from '../core/math';
import type { GameInput } from '../game/game';

export interface InputOptions { invertPitch: boolean; sensitivity: number }

export class Input {
  private keys = new Set<string>();
  /** Bâton tactile : -1…1 sur chaque axe. */
  stick = { x: 0, y: 0, active: false };
  boostTouch = false;
  private takeoffQueued = false;
  options: InputOptions = { invertPitch: false, sensitivity: 1 };
  /** Touches de raccourci (menu, carte…) transmises à l'application. */
  onKey: (code: string) => void = () => {};

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyE' || e.code === 'Enter') this.takeoffQueued = true;
      this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  queueTakeoff(): void { this.takeoffQueued = true; }

  read(): GameInput {
    const k = this.keys;
    let turn = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') || k.has('KeyQ') ? 1 : 0);
    let pitch = (k.has('ArrowUp') || k.has('KeyW') || k.has('KeyZ') ? 1 : 0) - (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0);
    let boost = k.has('Space') || k.has('ShiftLeft') || this.boostTouch;
    if (this.stick.active) { turn = this.stick.x; pitch = -this.stick.y; }
    const pad = navigator.getGamepads?.()[0];
    if (pad) {
      const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
      if (Math.abs(ax) > 0.15) turn = ax;
      if (Math.abs(ay) > 0.15) pitch = -ay;
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) boost = true;
      if (pad.buttons[1]?.pressed) this.takeoffQueued = true;
    }
    if (this.options.invertPitch) pitch = -pitch;
    const s = this.options.sensitivity;
    const takeoff = this.takeoffQueued;
    this.takeoffQueued = false;
    return { turn: clamp(turn * s, -1, 1), pitch: clamp(pitch * s, -1, 1), boost, takeoff };
  }
}
