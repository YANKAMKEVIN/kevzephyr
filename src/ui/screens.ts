/** Écrans : titre, carte de région, menu (carnet avec le prologue, carte, réglages), fin. */
import type { Game } from '../game/game';
import { VISTAS, EPILOGUE, PROLOGUE } from '../game/lore';
import { medalFor, SOUFFLE_CAP } from '../game/game';
import { endLine, endNext, endTitle, type EndRecap } from '../game/praise';
import { REGIONS } from '../world/regions';
import { h, fmtDist, fmtTime, ui, ICON } from './dom';
import { drawMap } from './map';
import { cerfVolant, ruban, VERBE } from './ruban';

const art = (name: string): string => `${import.meta.env.BASE_URL}art/${name}.jpg`;
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Fond illustré : l'image peinte si elle existe, sinon un dégradé aux couleurs de la région. */
export function artBg(name: string, ri: number): HTMLElement {
  const p = REGIONS[Math.max(0, ri)].palette;
  const el = h('div', { class: 'art-bg' });
  el.style.background = `linear-gradient(180deg, ${hex(p.zenith)} 0%, ${hex(p.horizon)} 62%, ${hex(p.cloud)} 100%)`;
  const img = new Image();
  img.onload = () => { el.style.backgroundImage = `url(${img.src})`; el.classList.add('loaded'); };
  img.src = art(name);
  return el;
}

export function clearScreens(): void { ui().querySelectorAll('.screen').forEach((e) => e.remove()); }

/**
 * Écran titre : un cerf-volant en losange (l'illustration du titre peinte dans sa voile) sur une
 * feuille d'aquarelle, le nom écrit sur un lavis en travers de l'armature, puis un seul ruban
 * d'action sous le pouce (« Prendre le vent », ou « Reprendre le vol » quand une partie existe).
 * Le reste passe en rubans de papier discrets. « Nouvelle partie » efface la partie en cours :
 * elle demande un second toucher pour confirmer.
 */
export function titleScreen(hasSave: boolean, onNew: () => void, onContinue: () => void, onFree: () => void): HTMLElement {
  const fresh = h('button', { class: `btn ${hasSave ? 'discreet' : 'primary cta'}`, id: 'nouvelle', onclick: () => {
    if (!hasSave || fresh.classList.contains('confirm')) { onNew(); return; }
    fresh.classList.add('confirm');
    fresh.textContent = 'Effacer et recommencer ?';
    setTimeout(() => { fresh.classList.remove('confirm'); fresh.textContent = 'Nouvelle partie'; }, 4000);
  } }, hasSave ? 'Nouvelle partie' : VERBE);
  const action = hasSave ? h('button', { class: 'btn primary cta', id: 'continuer', onclick: onContinue }, 'Reprendre le vol') : fresh;
  const el = h('div', { class: 'screen title papier', id: 'titre' },
    h('div', { class: 'lavis-fond', 'aria-hidden': 'true' }),
    cerfVolant(artBg('titre', 0),
      h('div', { class: 'title-box' },
        h('h1', {}, 'Kevzéphyr'),
        h('p', { class: 'tagline' }, 'Un planeur, le vent, et un archipel à réveiller.')), 'title-kite'),
    h('div', { class: 'title-actions' },
      ruban(action),
      hasSave ? h('div', { class: 'title-more' }, fresh, h('button', { class: 'btn discreet', id: 'libre', onclick: onFree }, 'Vol libre')) : null,
      h('p', { class: 'controls-hint' }, 'Flèches ou ZQSD : incliner et piquer · Espace : élan · Échap : pause')));
  ui().append(el);
  return el;
}

/** Bandeau de région au premier passage : un lavis, l'illustration en petit cerf-volant, le nom. */
export function regionCard(ri: number): void {
  const r = REGIONS[ri];
  const el = h('div', { class: 'region-card lavis' },
    h('div', { class: 'rc-voile', 'aria-hidden': 'true' }, artBg(r.id, ri)),
    h('div', { class: 'region-card-txt' }, h('small', {}, `Région ${ri + 1} sur ${REGIONS.length}`), h('h2', {}, r.name), h('p', {}, r.subtitle)));
  ui().append(el);
  setTimeout(() => el.classList.add('out'), 4200);
  setTimeout(() => el.remove(), 5200);
}

export interface Options { volume: number; music: number; quality: string; invertPitch: boolean; sensitivity: number; vibrations: boolean }

export type MenuTab = 'carnet' | 'carte' | 'reglages';

export function menuScreen(g: Game, playSeconds: number, opts: Options, tab: MenuTab, cb: {
  resume: () => void; quit: () => void; options: (o: Options) => void;
}): HTMLElement {
  const tabs: [MenuTab, string][] = [['carnet', 'Carnet'], ['carte', 'Carte'], ['reglages', 'Réglages']];
  const body = h('div', { class: 'menu-body' });
  const nav = h('div', { class: 'tabs' }, ...tabs.map(([k, label]) =>
    h('button', { class: `tab ${k === tab ? 'on' : ''}`, 'data-tab': k, onclick: () => show(k) }, label)));
  const show = (k: MenuTab) => {
    nav.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.tab === k));
    body.replaceChildren(k === 'carnet' ? carnet(g, playSeconds) : k === 'carte' ? mapView(g) : settings(opts, cb.options));
    if (k === 'carte') requestAnimationFrame(() => drawMap(body.querySelector('canvas')!, g));
  };
  const el = h('div', { class: 'screen menu', id: 'menu' },
    h('div', { class: 'panel feuille' },
      h('div', { class: 'panel-head' }, h('h2', {}, 'Pause'), nav),
      body,
      h('div', { class: 'panel-foot' },
        h('button', { class: 'btn primary', id: 'reprendre', onclick: cb.resume }, 'Reprendre'),
        h('button', { class: 'btn discreet', onclick: cb.quit }, "Retour à l'écran titre"))));
  ui().append(el);
  show(tab);
  return el;
}

function carnet(g: Game, playSeconds: number): HTMLElement {
  const awake = g.awake.filter(Boolean).length;
  const list = h('div', { class: 'regions' }, ...REGIONS.map((r, i) => {
    const open = g.unlocked[i];
    const rb = g.regionBells(i), rung = rb.filter((id) => g.rung.has(id)).length;
    const pl = g.world.plumes.filter((p) => p.region === i), plDone = pl.filter((p) => g.plumes.has(p.id)).length;
    const best = g.courseBest[i];
    const c = g.world.courses[i];
    const medal = best === undefined ? '—' : best <= c.gold ? `Or · ${best.toFixed(1)} s` : best <= c.silver ? `Argent · ${best.toFixed(1)} s` : best <= c.bronze ? `Bronze · ${best.toFixed(1)} s` : `${best.toFixed(1)} s`;
    const v = VISTAS[i];
    return h('div', { class: `reg ${open ? '' : 'locked'}` },
      h('div', { class: 'reg-thumb' }, open ? artBg(r.id, i) : null),
      h('div', { class: 'reg-info' },
        h('h3', {}, open ? r.name : 'Région voilée'),
        open ? h('div', { class: 'reg-stats' },
          h('span', { html: `${ICON.bell} ${rung}/${rb.length}` }),
          h('span', { html: `${ICON.feather} ${plDone}/${pl.length}` }),
          h('span', { html: `${ICON.ring} ${medal}` })) : h('p', { class: 'muted' }, 'Une muraille de vent garde encore ce ciel.'),
        open && g.vistas.has(i) ? h('p', { class: 'vista' }, h('b', {}, v.title), ' — ', v.text) : open ? h('p', { class: 'muted' }, 'Un cairn attend quelque part : pose-toi sur son île.') : null,
        open && g.awake[i] ? h('p', { class: 'lore' }, r.lore) : null));
  }));
  return h('div', { class: 'carnet' },
    h('div', { class: 'summary' },
      h('div', {}, h('b', {}, `${awake}/${REGIONS.length - 1}`), h('small', {}, 'sanctuaires')),
      h('div', {}, h('b', {}, `${g.rung.size}/${g.world.bells.length}`), h('small', {}, 'carillons')),
      h('div', {}, h('b', {}, `${g.plumes.size}/${g.world.plumes.length}`), h('small', {}, 'plumes')),
      h('div', {}, h('b', {}, fmtDist(g.stats.distance)), h('small', {}, 'parcourus')),
      h('div', {}, h('b', {}, fmtTime(playSeconds)), h('small', {}, 'de vol'))),
    // Le prologue défile en bandeau au premier vol ; le carnet le garde pour le relire.
    h('div', { class: 'prologue', id: 'carnet-prologue' }, h('h3', {}, 'Prologue'), ...PROLOGUE.map((l) => h('p', {}, l))),
    list);
}

function mapView(_g: Game): HTMLElement {
  return h('div', { class: 'map-wrap' }, h('canvas', { class: 'map' }),
    h('p', { class: 'legend' }, '○ carillon à sonner  ✓ sonné  ▲ sanctuaire éveillé  △ endormi  ◌ thermique  · plume  ➤ toi'));
}

function settings(o: Options, apply: (o: Options) => void): HTMLElement {
  const row = (label: string, input: HTMLElement) => h('label', { class: 'row' }, h('span', {}, label), input);
  const range = (v: number, min: number, max: number, step: number, set: (n: number) => void) => {
    const i = h('input', { type: 'range', min, max, step, value: v });
    i.addEventListener('input', () => { set(Number(i.value)); apply(o); });
    return i;
  };
  const sel = h('select', {}, ...[['auto', 'Automatique'], ['haute', 'Haute'], ['moyenne', 'Moyenne'], ['basse', 'Économie']].map(([v, l]) => h('option', { value: v, selected: o.quality === v }, l)));
  sel.addEventListener('change', () => { o.quality = sel.value; apply(o); });
  const inv = h('input', { type: 'checkbox', checked: o.invertPitch });
  inv.addEventListener('change', () => { o.invertPitch = inv.checked; apply(o); });
  const vib = h('input', { type: 'checkbox', checked: o.vibrations });
  vib.addEventListener('change', () => { o.vibrations = vib.checked; apply(o); });
  return h('div', { class: 'settings' },
    row('Volume des effets', range(o.volume, 0, 1, 0.05, (n) => { o.volume = n; })),
    row('Volume de la musique', range(o.music, 0, 1, 0.05, (n) => { o.music = n; })),
    row('Sensibilité des commandes', range(o.sensitivity, 0.5, 1.5, 0.05, (n) => { o.sensitivity = n; })),
    row('Inverser piqué / cabré', inv),
    row('Vibrations', vib),
    row('Qualité graphique', sel),
    h('p', { class: 'muted' }, 'Clavier : flèches ou ZQSD pour incliner et piquer, Espace pour l\'élan, E pour décoller, M pour la carte, Échap pour la pause. Manette compatible.'));
}

/** Fin de l'histoire, sur la feuille d'aquarelle : le cerf-volant de l'épilogue, titre qui change, récit,
 * performance, chiffres, puis la prochaine récompense en dernier. */
export function endScreen(g: Game, playSeconds: number, onFree: () => void, onTitle: () => void): HTMLElement {
  const recap: EndRecap = {
    seed: g.seed, playSeconds,
    plumes: g.plumes.size, plumesTotal: g.world.plumes.length,
    cairns: g.vistas.size, cairnsTotal: REGIONS.length,
    sanctuaires: g.awake.filter(Boolean).length,
    medals: g.world.courses.map((c) => (g.courseBest[c.region] === undefined ? null : medalFor(c, g.courseBest[c.region]))),
    souffleMax: g.glider.souffleMax, souffleCap: SOUFFLE_CAP,
  };
  const queue: HTMLElement[] = [
    h('h2', { class: 'end-title' }, endTitle(recap)),
    ...EPILOGUE.map((l) => h('p', {}, l)),
    h('p', { class: 'end-perf' }, endLine(recap)),
    h('div', { class: 'summary end-stats' },
      h('div', {}, h('b', {}, fmtTime(playSeconds)), h('small', {}, 'de vol')),
      h('div', {}, h('b', {}, fmtDist(g.stats.distance)), h('small', {}, 'parcourus')),
      h('div', {}, h('b', {}, `${Math.round(g.stats.maxAlt)} m`), h('small', {}, 'plus haut')),
      h('div', {}, h('b', {}, `${g.plumes.size}/${g.world.plumes.length}`), h('small', {}, 'plumes'))),
    h('p', { class: 'end-next' }, endNext(recap, g.world.courses.map((c) => REGIONS[c.region].name))),
  ];
  queue.forEach((e, i) => e.style.setProperty('--i', String(i)));
  const btns = h('div', { class: 'end-actions' },
    ruban(h('button', { class: 'btn primary cta', id: 'continuer-vol', onclick: () => { el.remove(); onFree(); } }, 'Continuer à voler')),
    h('button', { class: 'btn discreet', onclick: () => { el.remove(); onTitle(); } }, 'Écran titre'));
  btns.style.setProperty('--i', String(queue.length));
  const el = h('div', { class: 'screen story papier', id: 'fin' }, h('div', { class: 'lavis-fond', 'aria-hidden': 'true' }),
    cerfVolant(artBg('fin', 0), null, 'fin-kite'),
    h('div', { class: 'story-box end' }, ...queue, btns));
  ui().append(el);
  return el;
}

export function setLoading(p: number): void {
  const bar = document.querySelector('#chargement .barre i') as HTMLElement | null;
  if (bar) bar.style.width = `${Math.round(p * 100)}%`;
}

export { PROLOGUE };
