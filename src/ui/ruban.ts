/**
 * Identité « cerf-volant et aquarelle » : les objets du monde qui portent l'interface.
 * - le ruban : bouton de tissu à bouts fendus, d'où pendent deux queues qui ondulent à la brise ;
 * - le cerf-volant : voile en losange (une illustration peinte y sert de toile), armature et queue à nœuds.
 * Le bouton lui-même ne bouge jamais (cible stable sous le doigt) : seules les queues, la voile et
 * la ficelle bougent, en transform uniquement (voir rubans.css).
 */
import { h } from './dom';

/** Le verbe du jeu, à la place de « Jouer ». */
export const VERBE = 'Prendre le vent';

export type Teinte = 'corail' | 'ciel';

/** Enveloppe un bouton dans un ruban : le bouton au centre, deux queues de tissu flottantes. */
export function ruban(btn: HTMLElement, teinte: Teinte = 'corail'): HTMLElement {
  return h('div', { class: `ruban ${teinte}` },
    h('i', { class: 'queue g', 'aria-hidden': 'true' }),
    btn,
    h('i', { class: 'queue d', 'aria-hidden': 'true' }));
}

/** Nœuds de la queue du cerf-volant (petits papillons de tissu), en alternant corail et ciel. */
function noeuds(n: number): HTMLElement {
  return h('div', { class: 'cv-queue', 'aria-hidden': 'true' },
    ...Array.from({ length: n }, (_, i) => h('i', { class: `noeud ${i % 2 ? 'ciel' : 'corail'}` })));
}

/**
 * Cerf-volant en losange : `toile` (une illustration de fond) peinte dans la voile, armature en
 * croix, queue à nœuds, et par-dessus le contenu (titre) posé sur un lavis de papier.
 */
export function cerfVolant(toile: HTMLElement, contenu: HTMLElement | null, classe = ''): HTMLElement {
  return h('div', { class: `cerf-volant ${classe}` },
    h('div', { class: 'cv-corps' },
      h('div', { class: 'cv-voile', 'aria-hidden': 'true' }, toile),
      h('div', { class: 'cv-armature', 'aria-hidden': 'true' }),
      noeuds(5)),
    contenu);
}
