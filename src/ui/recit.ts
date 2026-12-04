/**
 * Récit en bandeau : le prologue s'affiche phrase par phrase pendant le vol, au lieu d'un écran
 * qui bloque le départ. Le bandeau ne prend aucun toucher, attend tant que le vol est en pause et
 * n'écrit dans le DOM qu'au changement de phrase (rien n'est alloué à chaque image).
 */
import { h } from './dom';

/** Temps d'affichage d'une phrase : de quoi la lire tranquillement en vol. */
export function sentenceSeconds(text: string): number {
  return Math.min(8, 3 + text.length * 0.05);
}

export class StoryBanner {
  readonly el: HTMLElement;
  private readonly txt: HTMLElement;
  private lines: readonly string[] = [];
  private index = -1;
  private t = 0;
  private shown = false;

  constructor(parent: HTMLElement) {
    this.txt = h('p', { class: 'recit-txt' });
    this.el = h('div', { class: 'recit-bandeau cache', id: 'recit-bandeau', role: 'status', 'aria-live': 'polite' }, this.txt);
    parent.append(this.el);
  }

  /** Vrai tant qu'une phrase reste à dire. */
  get active(): boolean {
    return this.lines.length > 0;
  }

  /** Phrase affichée (tests). */
  get current(): string | null {
    return this.index >= 0 ? (this.lines[this.index] ?? null) : null;
  }

  /** Commence après `delay` secondes de vol (le temps que le bandeau de région s'efface). */
  start(lines: readonly string[], delay = 0): void {
    this.lines = lines;
    this.index = -1;
    this.t = -delay;
  }

  tick(dt: number, running: boolean): void {
    if (this.lines.length === 0) return;
    this.visible(running && this.index >= 0);
    if (!running) return;
    this.t += dt;
    if (this.index < 0) {
      if (this.t >= 0) this.show(0);
      return;
    }
    if (this.t < sentenceSeconds(this.lines[this.index]!)) return;
    if (this.index + 1 < this.lines.length) this.show(this.index + 1);
    else this.stop();
  }

  stop(): void {
    this.lines = [];
    this.index = -1;
    this.visible(false);
  }

  private show(i: number): void {
    this.index = i;
    this.t = 0;
    this.txt.textContent = this.lines[i]!;
    // Relancer le fondu d'entrée à chaque phrase.
    this.txt.classList.remove('entre');
    void this.txt.offsetWidth;
    this.txt.classList.add('entre');
    this.visible(true);
  }

  private visible(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.el.classList.toggle('cache', !on);
  }
}
