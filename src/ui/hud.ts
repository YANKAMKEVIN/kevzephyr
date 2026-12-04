/**
 * Affichage tête haute : région, carillons, altitude, variomètre, souffle, boussole d'objectif, messages.
 * Tout est posé sur des lavis de papier (textes lisibles sur n'importe quel ciel) ; les boutons sont
 * de petits cerfs-volants en losange.
 */
import type { Game } from '../game/game';
import { REGIONS } from '../world/regions';
import { h, ICON, fmtDist } from './dom';

export type Project = (x: number, y: number, z: number) => { x: number; y: number; behind: boolean };

export class Hud {
  readonly root: HTMLElement;
  private region = h('div', { class: 'hud-region' });
  private bells = h('div', { class: 'hud-chip' });
  private plumes = h('div', { class: 'hud-chip' });
  private alt = h('b');
  private vario = h('div', { class: 'vario-bar' }, h('i'));
  private varioTxt = h('span');
  private speed = h('span');
  private souffle = h('div', { class: 'souffle' }, h('i'));
  private marker = h('div', { class: 'marker' }, h('div', { class: 'marker-ic' }), h('div', { class: 'marker-txt' }));
  private toasts = h('div', { class: 'toasts' });
  readonly hint = h('div', { class: 'hud-hint' });
  private timer = h('div', { class: 'hud-timer' });
  readonly fade = h('div', { class: 'fade' });
  private lastKind = '';

  constructor(parent: HTMLElement, private onPause: () => void, private onMap: () => void) {
    const pauseBtn = h('button', { class: 'btn-losange', 'aria-label': 'Pause', html: ICON.pause, onclick: () => this.onPause() });
    const mapBtn = h('button', { class: 'btn-losange', 'aria-label': 'Carte', html: ICON.map, onclick: () => this.onMap() });
    this.root = h('div', { class: 'hud' },
      h('div', { class: 'hud-tl' }, this.region, h('div', { class: 'hud-chips' }, this.bells, this.plumes)),
      h('div', { class: 'hud-tr' },
        h('div', { class: 'gauge' }, h('div', { class: 'gauge-alt' }, this.alt, h('small', {}, 'm')), this.vario, h('div', { class: 'gauge-sub' }, this.varioTxt, this.speed)),
        h('div', { class: 'hud-btns' }, mapBtn, pauseBtn)),
      h('div', { class: 'hud-bottom' }, h('div', { class: 'souffle-wrap' }, h('span', { class: 'souffle-ic', html: ICON.wind }), this.souffle), this.hint),
      this.timer, this.marker, this.toasts, this.fade);
    parent.append(this.root);
  }

  /** Message éphémère ; avec `title`, le titre en gros puis le texte en dessous. */
  toast(text: string, kind: 'info' | 'gold' | 'big' = 'info', ms = 3200, title?: string): void {
    const t = title ? h('div', { class: `toast ${kind}` }, h('b', {}, title), h('small', {}, text)) : h('div', { class: `toast ${kind}` }, text);
    this.toasts.append(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 700);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
  }

  /** Compteur : réécrit seulement quand il change, avec un petit rebond. */
  private chip(el: HTMLElement, icon: string, value: string): void {
    const span = el.querySelector('span');
    if (span?.textContent === value) return;
    const first = !span;
    el.innerHTML = `${icon}<span>${value}</span>`;
    if (first) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  update(g: Game, project: Project, touch: boolean): void {
    const s = g.glider, f = g.frontier;
    const reg = REGIONS[g.region];
    if (this.region.textContent !== reg.name) this.region.textContent = reg.name;
    const rb = g.regionBells(f), done = rb.filter((id) => g.rung.has(id)).length;
    this.chip(this.bells, ICON.bell, `${done}/${rb.length}`);
    this.chip(this.plumes, ICON.feather, `${g.plumes.size}/${g.world.plumes.length}`);
    this.alt.textContent = String(Math.max(0, Math.round(s.y)));
    const vz = s.perched ? 0 : Math.max(-6, Math.min(6, g.air.w - 0.9));
    const bar = this.vario.firstElementChild as HTMLElement;
    bar.style.transform = `scaleY(${Math.abs(vz) / 6})`;
    bar.className = vz >= 0 ? 'up' : 'down';
    this.varioTxt.textContent = `${vz >= 0 ? '+' : '−'}${Math.abs(vz).toFixed(1).replace('.', ',')} m/s`;
    this.speed.textContent = `${Math.round(s.airspeed * 3.6)} km/h`;
    const fill = this.souffle.firstElementChild as HTMLElement;
    fill.style.width = `${(s.souffle / s.souffleMax) * 100}%`;
    this.souffle.style.width = `${80 + s.souffleMax * 60}px`;
    this.souffle.classList.toggle('active', s.boosting);
    this.hint.textContent = s.perched
      ? (touch ? 'Touche « Décoller » pour prendre le vent' : 'E ou Entrée pour décoller · flèches pour viser')
      : '';
    this.timer.textContent = g.course ? `Couronne ${g.course.next}/${g.course.def.rings.length} · ${g.course.elapsed(g.time).toFixed(1).replace('.', ',')} s` : '';
    this.timer.style.opacity = g.course ? '1' : '0';

    // Boussole d'objectif.
    const o = g.objective();
    if (!o) { this.marker.style.display = 'none'; return; }
    this.marker.style.display = '';
    if (o.kind !== this.lastKind) {
      this.lastKind = o.kind;
      (this.marker.firstElementChild as HTMLElement).innerHTML = o.kind === 'bell' ? ICON.bell : o.kind === 'shrine' ? ICON.shrine : ICON.eye;
    }
    const p = project(o.x, o.y, o.z);
    const W = innerWidth, H = innerHeight, m = 46;
    let x = p.x, y = p.y;
    const off = p.behind || x < m || x > W - m || y < m || y > H - m;
    if (p.behind) { x = W - x; y = H - m; }
    x = Math.max(m, Math.min(W - m, x));
    y = Math.max(130, Math.min(H - m - 70, y));
    this.marker.style.transform = `translate(${x}px, ${y}px)`;
    this.marker.classList.toggle('edge', off);
    this.marker.classList.toggle('flip', x > W * 0.6);
    const d = Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z);
    const dy = o.y - s.y;
    (this.marker.lastElementChild as HTMLElement).textContent = `${o.label} · ${fmtDist(d)}${Math.abs(dy) > 25 ? (dy > 0 ? ' ↑' : ' ↓') : ''}`;
  }
}
