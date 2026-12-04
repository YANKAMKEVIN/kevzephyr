/**
 * Sauvegarde versionnée : enveloppe { v, sum, data }, double emplacement
 * (principal + secours), migrations successives et validation stricte.
 */
import { checksum } from './codec';
import { Game } from '../game/game';
import { SOUFFLE_CAP } from '../game/game';
import { REGIONS } from '../world/regions';

export const SAVE_VERSION = 3;
export const KEY = 'kevzephyr.save';
export const BACKUP_KEY = 'kevzephyr.save.secours';

export interface SaveData {
  seed: number;
  time: number;
  glider: { x: number; y: number; z: number; heading: number; souffle: number; souffleMax: number; perched: boolean };
  lastPerch: { x: number; y: number; z: number; heading: number };
  unlocked: boolean[];
  awake: boolean[];
  column: boolean;
  ended: boolean;
  rung: number[];
  plumes: number[];
  vistas: number[];
  courseBest: Record<string, number>;
  stats: Record<string, number>;
  playSeconds: number;
  savedAt: number;
  /** Premier vol guidé déjà fait : la main fantôme ne revient plus. */
  guided: boolean;
}

interface Envelope { v: number; sum: string; data: string }

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** MIGRATIONS[n] transforme une sauvegarde v(n) en v(n+1). */
export const MIGRATIONS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {
  /** v1 → v2 : ajout des records de couronnes et des panoramas. */
  1: (d) => ({ ...d, courseBest: {}, vistas: [] }),
  /** v2 → v3 : drapeau du premier vol guidé ; une partie existante sait déjà voler. */
  2: (d) => ({ ...d, guided: true }),
};

export function snapshot(g: Game, playSeconds: number): SaveData {
  const s = g.glider;
  return {
    seed: g.seed, time: g.time,
    glider: { x: s.x, y: s.y, z: s.z, heading: s.heading, souffle: s.souffle, souffleMax: s.souffleMax, perched: s.perched },
    lastPerch: { ...g.lastPerch },
    unlocked: [...g.unlocked], awake: [...g.awake], column: g.column, ended: g.ended,
    rung: [...g.rung], plumes: [...g.plumes], vistas: [...g.vistas],
    courseBest: Object.fromEntries(Object.entries(g.courseBest).map(([k, v]) => [String(k), v])),
    stats: { ...g.stats }, playSeconds, savedAt: Date.now(), guided: g.guided,
  };
}

const num = (v: unknown, name: string): number => {
  if (typeof v !== 'number' || !isFinite(v)) throw new Error(`Champ invalide : ${name}`);
  return v;
};
const bools = (v: unknown, n: number): boolean[] => {
  const a = Array.isArray(v) ? v.slice(0, n).map(Boolean) : [];
  while (a.length < n) a.push(false);
  return a;
};
const ids = (v: unknown, max: number): number[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x >= 0 && x < max))] : [];

/** Vérifie la forme et nettoie (identifiants inconnus retirés, bornes appliquées). */
export function validate(raw: unknown, counts = { bells: 24, plumes: 60 }): SaveData {
  if (!raw || typeof raw !== 'object') throw new Error('Sauvegarde vide');
  const d = raw as Record<string, unknown>;
  const gl = d.glider as Record<string, unknown>;
  const lp = d.lastPerch as Record<string, unknown>;
  if (!gl || typeof gl !== 'object' || !lp || typeof lp !== 'object') throw new Error('Planeur manquant');
  const unlocked = bools(d.unlocked, REGIONS.length);
  unlocked[0] = true;
  const awake = bools(d.awake, REGIONS.length - 1);
  // Cohérence : un sanctuaire réveillé ouvre la région suivante.
  awake.forEach((a, i) => { if (a) unlocked[i + 1] = true; });
  const courseBest: Record<string, number> = {};
  for (const [k, v] of Object.entries((d.courseBest as object) ?? {})) {
    const i = Number(k);
    if (Number.isInteger(i) && i >= 0 && i < REGIONS.length && typeof v === 'number' && v > 0 && isFinite(v)) courseBest[k] = v;
  }
  const stats: Record<string, number> = {};
  for (const [k, v] of Object.entries((d.stats as object) ?? {})) if (typeof v === 'number' && isFinite(v)) stats[k] = v;
  const souffleMax = Math.min(SOUFFLE_CAP, Math.max(1, num(gl.souffleMax ?? 1, 'souffleMax')));
  return {
    seed: Math.floor(num(d.seed, 'seed')),
    time: Math.max(0, num(d.time, 'time')),
    glider: {
      x: num(gl.x, 'x'), y: num(gl.y, 'y'), z: num(gl.z, 'z'), heading: num(gl.heading, 'heading'),
      souffle: Math.min(souffleMax, Math.max(0, num(gl.souffle ?? 1, 'souffle'))), souffleMax, perched: Boolean(gl.perched),
    },
    lastPerch: { x: num(lp.x, 'perch.x'), y: num(lp.y, 'perch.y'), z: num(lp.z, 'perch.z'), heading: num(lp.heading, 'perch.heading') },
    unlocked, awake, column: Boolean(d.column), ended: Boolean(d.ended),
    rung: ids(d.rung, counts.bells), plumes: ids(d.plumes, counts.plumes), vistas: ids(d.vistas, REGIONS.length),
    courseBest, stats,
    playSeconds: Math.max(0, num(d.playSeconds ?? 0, 'playSeconds')),
    savedAt: num(d.savedAt ?? 0, 'savedAt'),
    guided: Boolean(d.guided),
  };
}

export function encode(data: SaveData): string {
  const json = JSON.stringify(data);
  const env: Envelope = { v: SAVE_VERSION, sum: checksum(json), data: json };
  return JSON.stringify(env);
}

/** Décode une enveloppe : vérifie la somme, applique les migrations, valide. */
export function decode(text: string, counts?: { bells: number; plumes: number }): SaveData {
  const env = JSON.parse(text) as Envelope;
  if (!env || typeof env.v !== 'number' || typeof env.data !== 'string') throw new Error('Enveloppe invalide');
  if (env.v > SAVE_VERSION) throw new Error('Sauvegarde trop récente');
  if (checksum(env.data) !== env.sum) throw new Error('Somme de contrôle incorrecte');
  let d = JSON.parse(env.data) as Record<string, unknown>;
  for (let v = env.v; v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Migration manquante v${v}`);
    d = m(d);
  }
  return validate(d, counts);
}

/** Écrit dans l'emplacement principal après avoir copié l'ancien en secours. */
export function store(kv: KV, data: SaveData): void {
  const prev = kv.getItem(KEY);
  if (prev) {
    try { decode(prev); kv.setItem(BACKUP_KEY, prev); } catch { /* l'ancien était corrompu : on garde le secours */ }
  }
  kv.setItem(KEY, encode(data));
}

/** Lit la sauvegarde ; bascule sur le secours si le principal est illisible. */
export function load(kv: KV, counts?: { bells: number; plumes: number }): { data: SaveData; fromBackup: boolean } | null {
  for (const [k, fromBackup] of [[KEY, false], [BACKUP_KEY, true]] as const) {
    const t = kv.getItem(k);
    if (!t) continue;
    try { return { data: decode(t, counts), fromBackup }; } catch { /* essai suivant */ }
  }
  return null;
}

export function clear(kv: KV): void { kv.removeItem(KEY); kv.removeItem(BACKUP_KEY); }

/** Reconstruit une partie à partir d'une sauvegarde. */
export function restore(d: SaveData): Game {
  const g = new Game(d.seed);
  Object.assign(g.glider, { x: d.glider.x, y: d.glider.y, z: d.glider.z, heading: d.glider.heading, souffle: d.glider.souffle, souffleMax: d.glider.souffleMax, perched: d.glider.perched, bank: 0 });
  g.lastPerch = { ...d.lastPerch };
  g.time = d.time;
  g.unlocked = [...d.unlocked];
  g.awake = [...d.awake];
  g.column = d.column;
  g.ended = d.ended;
  g.rung = new Set(d.rung.filter((i) => i < g.world.bells.length));
  g.plumes = new Set(d.plumes.filter((i) => i < g.world.plumes.length));
  g.vistas = new Set(d.vistas);
  g.courseBest = Object.fromEntries(Object.entries(d.courseBest).map(([k, v]) => [Number(k), v]));
  Object.assign(g.stats, d.stats);
  g.guided = d.guided;
  // Une sauvegarde prise en plein vol reprend posée au dernier perchoir (plus sûr).
  if (!g.glider.perched) Object.assign(g.glider, { ...d.lastPerch, perched: true });
  return g;
}
