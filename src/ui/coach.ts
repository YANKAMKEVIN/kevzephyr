/**
 * Main fantôme du premier vol : elle touche « Décoller » (cible éclairée, reste assombri), puis
 * montre le glisser du doigt qui fait virer. Elle ne prend aucun toucher (pointer-events: none) :
 * on touche « à travers » elle. Le DOM n'est réécrit que quand l'étape ou la taille d'écran change.
 */
import { HAND_PATH, type GuideStep } from '../game/guide';
import { h } from './dom';

export class Coach {
  readonly root: HTMLElement;
  private veil = h('div', { class: 'coach-veil' });
  private hand = h('div', { class: 'coach-hand', html: `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${HAND_PATH}"/></svg>` });
  private caption = h('div', { class: 'coach-caption' });
  private key = '';

  constructor(parent: HTMLElement) {
    this.root = h('div', { class: 'coach', id: 'coach', hidden: true, 'aria-live': 'polite' }, this.veil, this.hand, this.caption);
    parent.append(this.root);
  }

  /** À chaque image : `target` est le bouton « Décoller » au doigt, la consigne au clavier. */
  update(step: GuideStep, touch: boolean, target: HTMLElement | null): void {
    const key = step ? `${step}|${touch}|${innerWidth}x${innerHeight}` : '';
    if (key === this.key) return;
    if (!step) { this.key = ''; this.root.hidden = true; return; }
    if (step === 'decoller') {
      const r = target?.getBoundingClientRect();
      if (!r || r.width === 0) return; // pas encore à l'écran : on réessaie à l'image suivante
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      this.veil.style.setProperty('--x', `${cx}px`);
      this.veil.style.setProperty('--y', `${cy}px`);
      this.veil.style.setProperty('--r', `${Math.max(r.width, r.height) / 2 + 14}px`);
      this.veil.hidden = false;
      // Le bout de l'index (29, 8 dans la boîte de 64) se pose sur le bas du bouton.
      this.place(cx - 29 - 6, cy - 8 + 14, 'tap', touch);
      this.caption.hidden = true;
    } else {
      this.veil.hidden = true;
      this.place(innerWidth * 0.22 - 29, innerHeight * 0.7 - 8, 'swipe', touch);
      this.caption.textContent = touch ? 'Glisse le doigt à gauche pour virer' : '← et → (ou Q et D) : le planeur vire';
      this.caption.hidden = false;
    }
    this.key = key;
    this.root.dataset.step = step;
    this.root.hidden = false;
  }

  private place(x: number, y: number, motion: 'tap' | 'swipe', touch: boolean): void {
    this.hand.hidden = !touch;
    this.hand.className = `coach-hand ${motion}`;
    this.hand.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
}
