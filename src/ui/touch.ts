/** Commandes tactiles : bâton flottant à gauche, cerfs-volants Élan et Décoller à droite. */
import type { Input } from '../input/input';
import { h, ICON } from './dom';

export class TouchControls {
  readonly root: HTMLElement;
  private base = h('div', { class: 'stick-base' }, h('div', { class: 'stick-knob' }));
  private stickId: number | null = null;
  private ox = 0;
  private oy = 0;
  readonly takeoffBtn: HTMLElement;

  constructor(parent: HTMLElement, private input: Input) {
    const zone = h('div', { class: 'stick-zone' });
    const boost = h('button', { class: 'tbtn boost', 'aria-label': 'Élan', html: `${ICON.wind}<span>Élan</span>` });
    this.takeoffBtn = h('button', { class: 'tbtn takeoff', 'aria-label': 'Décoller', html: `${ICON.up}<span>Décoller</span>` });
    // Chaque bouton est un cerf-volant dont la queue flotte au vent (la queue ne prend aucun toucher).
    const kite = (b: HTMLElement) => h('div', { class: 'tkite' }, b, h('i', { class: 'tkite-queue', 'aria-hidden': 'true' }));
    this.root = h('div', { class: 'touch' }, zone, this.base, h('div', { class: 'tbtns' }, kite(this.takeoffBtn), kite(boost)));
    parent.append(this.root);

    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      this.stickId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      this.ox = e.clientX; this.oy = e.clientY;
      this.base.style.transform = `translate(${this.ox}px, ${this.oy}px)`;
      this.base.classList.add('on');
      this.move(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) this.move(e.clientX, e.clientY); });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.input.stick = { x: 0, y: 0, active: false };
      this.base.classList.remove('on');
      (this.base.firstElementChild as HTMLElement).style.transform = '';
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    const hold = (on: boolean) => (e: Event) => { e.preventDefault(); this.input.boostTouch = on; boost.classList.toggle('on', on); };
    boost.addEventListener('pointerdown', hold(true));
    boost.addEventListener('pointerup', hold(false));
    boost.addEventListener('pointercancel', hold(false));
    boost.addEventListener('pointerleave', hold(false));
    this.takeoffBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.input.queueTakeoff(); });
  }

  private move(x: number, y: number): void {
    const R = 56;
    let dx = x - this.ox, dy = y - this.oy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    (this.base.firstElementChild as HTMLElement).style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = (v: number) => (Math.abs(v) < 0.08 ? 0 : v);
    this.input.stick = { x: dead(dx / R), y: dead(dy / R), active: true };
  }

  setPerched(p: boolean): void { (this.takeoffBtn.parentElement ?? this.takeoffBtn).style.display = p ? '' : 'none'; }
}

export const isTouch = (): boolean => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
