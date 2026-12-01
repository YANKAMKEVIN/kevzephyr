/**
 * Mots de la victoire et de l'échec, sans DOM (testables) : titres qui changent d'une fois à
 * l'autre, phrase qui nomme la performance, prochaine récompense, et échec court qui dit pourquoi.
 */
import type { Medal } from './game';

/** Titres de fin d'histoire : ils varient d'une partie à l'autre. */
export const END_TITLES = [
  'Le ciel respire',
  'Porte-Vent accomplie',
  "L'archipel s'éveille",
  'Le Zéphyr te salue',
  'Vol de légende',
  'La brume se retire',
  'Les planeurs se lèvent',
] as const;

/** Titres d'un parcours de couronnes bouclé avec une médaille. */
export const COURSE_TITLES = [
  'Fil du vent',
  'Trajectoire parfaite',
  'Plein ciel',
  'Belle ligne',
  'Vent dans le dos',
  'Couronnes enfilées',
] as const;
export const COURSE_NO_MEDAL = 'Parcours bouclé';

const MEDAL: Record<Medal, string> = { or: 'Or', argent: 'Argent', bronze: 'Bronze' };
/** Choix stable mais bien brassé (deux parties voisines ne tombent pas sur le même titre). */
const pick = <T>(list: readonly T[], n: number): T => {
  let k = Math.imul(Math.floor(n) ^ 0x9e3779b9, 0x85ebca6b);
  k = Math.imul(k ^ (k >>> 13), 0xc2b2ae35);
  return list[((k ^ (k >>> 16)) >>> 0) % list.length];
};

/** Nombre décimal à la française : 31.2 -> « 31,2 ». */
export const sec = (t: number): string => t.toFixed(1).replace('.', ',');

/** Durée de vol lisible : « 12 min », « 1 h 05 ». */
export function duree(s: number): string {
  const m = Math.max(1, Math.round(s / 60));
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

export interface EndRecap {
  seed: number;
  playSeconds: number;
  plumes: number;
  plumesTotal: number;
  cairns: number;
  cairnsTotal: number;
  sanctuaires: number;
  /** Médaille de chaque parcours de couronnes (null : pas de médaille ou jamais couru). */
  medals: (Medal | null)[];
  /** Souffle maximal atteint et plafond. */
  souffleMax: number;
  souffleCap: number;
}

export function endTitle(r: EndRecap): string {
  return pick(END_TITLES, r.seed + r.playSeconds);
}

/** Une phrase qui nomme ce que le joueur a accompli. */
export function endLine(r: EndRecap): string {
  const gold = r.medals.filter((m) => m === 'or').length;
  // Seulement ce qui a été fait : « 0 plume » ne nomme aucune performance.
  const extra: string[] = [];
  if (r.plumes) extra.push(`${pl(r.plumes, 'plume', 'plumes')} sur ${r.plumesTotal}`);
  if (r.cairns) extra.push(`${pl(r.cairns, 'cairn', 'cairns')} sur ${r.cairnsTotal}`);
  if (gold) extra.push(pl(gold, "médaille d'or", "médailles d'or"));
  const head = `${pl(r.sanctuaires, 'sanctuaire réveillé', 'sanctuaires réveillés')} en ${duree(r.playSeconds)} de vol`;
  return extra.length ? `${head}, avec ${extra.join(', ')}.` : `${head}.`;
}

/** Ce qui attend encore le joueur : montré en dernier. */
export function endNext(r: EndRecap, courseNames: readonly string[]): string {
  const left = r.plumesTotal - r.plumes;
  if (left > 0 && r.souffleMax < r.souffleCap) {
    const toNext = 10 - (r.plumes % 10);
    return `Encore ${pl(toNext, 'plume', 'plumes')} et ton souffle grandit.`;
  }
  if (left > 0) return `Encore ${pl(left, 'plume', 'plumes')} à trouver dans l'archipel.`;
  if (r.cairns < r.cairnsTotal) return `Encore ${pl(r.cairnsTotal - r.cairns, 'cairn', 'cairns')} de belvédère à trouver.`;
  const i = r.medals.findIndex((m) => m !== 'or');
  if (i >= 0) return `Prochain défi : l'or au parcours de couronnes (${courseNames[i] ?? 'région inconnue'}).`;
  return "Tout l'archipel est à toi : plumes, cairns et médailles d'or. Vole pour le plaisir.";
}

export interface CourseResult { region: number; time: number; medal: Medal | null; best: boolean }
export interface CourseLimits { gold: number; silver: number; bronze: number }

export function courseTitle(r: CourseResult): string {
  return r.medal ? pick(COURSE_TITLES, r.region * 100003 + Math.round(r.time * 10)) : COURSE_NO_MEDAL;
}

/** Temps, médaille, et la marche suivante à viser. */
export function courseLine(r: CourseResult, c: CourseLimits): string {
  const rec = r.best ? ' Nouveau record !' : '';
  if (r.medal === 'or') return `Or en ${sec(r.time)} s, ${sec(Math.max(0, c.gold - r.time))} s sous le temps d'or.${rec}`;
  const head = r.medal ? `${MEDAL[r.medal]} en ${sec(r.time)} s.` : `${sec(r.time)} s.`;
  const next = r.medal === 'argent' ? `L'or est à ${sec(c.gold)} s.` : r.medal === 'bronze' ? `L'argent est à ${sec(c.silver)} s.` : `Le bronze est à ${sec(c.bronze)} s.`;
  return `${head} ${next}${rec}`;
}

export type CourseFailReason = 'pose' | 'temps';

/** Échec court : ce qui s'est passé, et comment relancer. */
export function courseFailLine(reason: CourseFailReason, c: CourseLimits): string {
  const why = reason === 'pose' ? "tu t'es posé en route" : `plus de ${Math.round(c.bronze * 2)} s depuis le départ`;
  return `Couronnes manquées : ${why}. Repasse par la première couronne pour relancer le chrono.`;
}
