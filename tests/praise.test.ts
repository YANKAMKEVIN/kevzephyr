import { describe, expect, it } from 'vitest';
import { COURSE_TITLES, END_TITLES, courseFailLine, courseLine, courseTitle, duree, endLine, endNext, endTitle, type EndRecap } from '../src/game/praise';
import { readFileSync } from 'node:fs';

const recap = (o: Partial<EndRecap> = {}): EndRecap => ({
  seed: 7, playSeconds: 3900, plumes: 38, plumesTotal: 60, cairns: 4, cairnsTotal: 6, sanctuaires: 5,
  medals: ['or', 'argent', null, null, null, null], souffleMax: 1.75, souffleCap: 2.5, ...o,
});
const lims = { gold: 30, silver: 36, bronze: 45 };

describe('victoire : titres qui changent', () => {
  it('6 à 8 titres de fin, tous différents, et le choix varie d\'une partie à l\'autre', () => {
    expect(END_TITLES.length).toBeGreaterThanOrEqual(6);
    expect(END_TITLES.length).toBeLessThanOrEqual(8);
    expect(new Set(END_TITLES).size).toBe(END_TITLES.length);
    const seen = new Set(Array.from({ length: 40 }, (_, i) => endTitle(recap({ seed: i, playSeconds: 1000 + i * 37 }))));
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });

  it('les parcours de couronnes ont aussi 6 titres qui varient', () => {
    expect(COURSE_TITLES.length).toBeGreaterThanOrEqual(6);
    const seen = new Set(Array.from({ length: 30 }, (_, i) => courseTitle({ region: i % 6, time: 30 + i * 0.7, medal: 'or', best: false })));
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(courseTitle({ region: 0, time: 60, medal: null, best: false })).toBe('Parcours bouclé');
  });
});

describe('victoire : la phrase nomme la performance', () => {
  it('fin : sanctuaires, durée de vol, plumes, cairns et médailles d\'or', () => {
    expect(endLine(recap())).toBe("5 sanctuaires réveillés en 1 h 05 de vol, avec 38 plumes sur 60, 4 cairns sur 6, 1 médaille d'or.");
    expect(endLine(recap({ medals: [], playSeconds: 1500 }))).toBe('5 sanctuaires réveillés en 25 min de vol, avec 38 plumes sur 60, 4 cairns sur 6.');
    expect(endLine(recap({ medals: [], plumes: 1, cairns: 0 }))).toBe('5 sanctuaires réveillés en 1 h 05 de vol, avec 1 plume sur 60.');
    expect(endLine(recap({ medals: [null], plumes: 0, cairns: 0, playSeconds: 1300 }))).toBe('5 sanctuaires réveillés en 22 min de vol.');
  });

  it('couronnes : temps, médaille et marche suivante', () => {
    expect(courseLine({ region: 0, time: 28.6, medal: 'or', best: true }, lims)).toBe("Or en 28,6 s, 1,4 s sous le temps d'or. Nouveau record !");
    expect(courseLine({ region: 0, time: 33, medal: 'argent', best: false }, lims)).toBe("Argent en 33,0 s. L'or est à 30,0 s.");
    expect(courseLine({ region: 0, time: 40, medal: 'bronze', best: false }, lims)).toBe("Bronze en 40,0 s. L'argent est à 36,0 s.");
    expect(courseLine({ region: 0, time: 52.3, medal: null, best: true }, lims)).toBe('52,3 s. Le bronze est à 45,0 s. Nouveau record !');
  });

  it('durées lisibles', () => {
    expect(duree(20)).toBe('1 min');
    expect(duree(59 * 60)).toBe('59 min');
    expect(duree(2 * 3600 + 7 * 60)).toBe('2 h 07');
  });
});

describe('prochaine récompense, montrée en dernier', () => {
  const names = ['Le Nid', 'Les Vergers', 'Les Harpes', 'Les Lanternes', 'Les Récifs', 'Le Sommet'];
  it('d\'abord les plumes qui font grandir le souffle', () => {
    expect(endNext(recap(), names)).toBe('Encore 2 plumes et ton souffle grandit.');
    expect(endNext(recap({ plumes: 59, souffleMax: 2.5 }), names)).toBe("Encore 1 plume à trouver dans l'archipel.");
  });
  it('puis les cairns, puis l\'or aux couronnes, puis rien qu\'à voler', () => {
    expect(endNext(recap({ plumes: 60, souffleMax: 2.5 }), names)).toBe('Encore 2 cairns de belvédère à trouver.');
    expect(endNext(recap({ plumes: 60, souffleMax: 2.5, cairns: 6 }), names)).toBe("Prochain défi : l'or au parcours de couronnes (Les Vergers).");
    expect(endNext(recap({ plumes: 60, souffleMax: 2.5, cairns: 6, medals: Array(6).fill('or') }), names)).toMatch(/^Tout l'archipel est à toi/);
  });
  it("l'écran de fin place la prochaine récompense en dernier et les éléments en file (--i)", () => {
    const src = readFileSync(new URL('../src/ui/screens.ts', import.meta.url), 'utf8');
    const end = src.slice(src.indexOf('export function endScreen'));
    expect(end.indexOf("'end-next'")).toBeGreaterThan(end.indexOf("'end-perf'"));
    expect(end).toContain("setProperty('--i'");
    const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
    expect(css).toMatch(/calc\(var\(--i, 0\) \* \.3s\)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation-delay: 0s !important/);
  });
});

describe('échec court qui dit pourquoi', () => {
  it('couronnes manquées : la raison et comment relancer', () => {
    expect(courseFailLine('pose', lims)).toBe("Couronnes manquées : tu t'es posé en route. Repasse par la première couronne pour relancer le chrono.");
    expect(courseFailLine('temps', lims)).toBe('Couronnes manquées : plus de 90 s depuis le départ. Repasse par la première couronne pour relancer le chrono.');
  });
});
