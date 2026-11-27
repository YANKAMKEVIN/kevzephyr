/** Défis de couronnes : franchir les anneaux dans l'ordre, chronométré. */
import { dist3 } from '../core/math';
import type { Course } from '../world/types';

export class CourseRun {
  /** Indice de la prochaine couronne à franchir (la première est franchie au départ). */
  next = 1;
  constructor(readonly def: Course, readonly start: number) {}

  elapsed(now: number): number { return Math.round((now - this.start) * 10) / 10; }

  /** Abandon si l'on dépasse le double du temps bronze. */
  update(x: number, y: number, z: number, now: number): 'none' | 'ring' | 'done' | 'fail' {
    if (now - this.start > this.def.bronze * 2) return 'fail';
    const r = this.def.rings[this.next];
    if (!r || dist3(r.x, r.y, r.z, x, y, z) >= r.r) return 'none';
    this.next++;
    return this.next >= this.def.rings.length ? 'done' : 'ring';
  }
}
