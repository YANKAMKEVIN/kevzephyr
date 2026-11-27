/** Types du monde généré (purement des données, sérialisables). */
import type { P2, P3 } from '../core/math';

export type IslandKind = 'normal' | 'start' | 'shrine' | 'peak';

export interface Island {
  id: number; region: number; kind: IslandKind;
  x: number; z: number; r: number; top: number;
  seed: number; cone: number; bump: number;
  /** Arbres (positions locales relatives au centre). */
  trees: P2[];
  /** Cairn de panorama (une île par région). */
  cairn: boolean;
}

export interface Thermal { id: number; region: number; x: number; z: number; r: number; w: number; top: number; final?: boolean }
export interface Bell extends P3 { id: number; region: number }
export interface Plume extends P3 { id: number; region: number }
export interface Shrine extends P3 { region: number; island: number; facing: number }
export interface River { id: number; from: number; to: number; points: P3[]; radius: number; speed: number }
export interface Ring extends P3 { r: number; heading: number }
export interface Course { region: number; rings: Ring[]; gold: number; silver: number; bronze: number }

export interface World {
  seed: number;
  islands: Island[];
  thermals: Thermal[];
  bells: Bell[];
  plumes: Plume[];
  shrines: Shrine[];
  rivers: River[];
  courses: Course[];
  /** Point d'entrée de chaque région (au bout de la rivière qui y mène). */
  entries: P3[];
  start: P3 & { heading: number };
}
