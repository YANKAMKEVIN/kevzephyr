// Couleurs de l'interface « cerf-volant et aquarelle » : palette de la planche, textes lisibles
// (4,5:1 au moins, alpha composé) et couleurs qui portent une règle distinctes pour les trois
// daltonismes (ΔE ≥ 10), toujours doublées d'une forme ou d'un signe.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENCRE } from '../src/ui/encre';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const css = src('ui/style.css');
const allCss = css + src('ui/aquarelle.css') + src('ui/rubans.css');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
const rgba = (name: string): [Rgb, number] => {
  const m = css.match(new RegExp(`--${name}:\\s*rgba\\((\\d+),\\s*(\\d+),\\s*(\\d+),\\s*([\\d.]+)\\)`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return [[Number(m[1]), Number(m[2]), Number(m[3])], Number(m[4])];
};
/** Couleur translucide posée sur un fond opaque. */
const over = ([c, a]: [Rgb, number], bg: Rgb): Rgb => c.map((v, i) => Math.round(v * a + bg[i]! * (1 - a))) as Rgb;
const ALL: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];
/** Ciels possibles derrière le HUD : blanc, nuit, pêche, bleu. */
const SKIES: Rgb[] = [[255, 255, 255], [20, 14, 28], [246, 201, 154], [159, 212, 255]];

describe('palette : la planche', () => {
  it('papier rosé, corail, bleu ciel, ardoise : mêmes valeurs en CSS et dans la carte (canvas)', () => {
    expect(token('papier')).toEqual(hex('#F6E9E4'));
    expect(token('corail')).toEqual(hex('#E88E7A'));
    expect(token('ciel')).toEqual(hex('#7DB7D9'));
    expect(token('ardoise')).toEqual(hex('#3B4A63'));
    expect(hex(ENCRE.papier)).toEqual(token('papier'));
    expect(hex(ENCRE.corail)).toEqual(token('corail'));
    expect(hex(ENCRE.ciel)).toEqual(token('ciel'));
    expect(hex(ENCRE.ardoise)).toEqual(token('ardoise'));
    // Le papier est celui de la planche, l'encre est l'ardoise (jamais noir sur blanc).
    expect(token('paper')).toEqual(token('papier'));
    expect(token('ink')).toEqual(token('ardoise'));
  });

  it("plus aucune couleur de l'ancienne interface (or, orange brûlé, crème, verre sombre)", () => {
    for (const old of ['#e8b04a', '#b84a22', '#9c3a17', '#fbf3e6', '#fffaf1', '#d9603b', '--glass-dark']) expect(allCss.toLowerCase(), old).not.toContain(old);
  });
});

describe('palette : lisibilité', () => {
  it('encre ardoise sur papier et sur les lavis clairs : 4,5:1 au moins', () => {
    for (const bg of ['paper', 'paper-2']) for (const fg of ['ink', 'ink-soft']) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    // Onglet actif, ruban discret, performance (ciel délavé) ; prochaine récompense, toast d'or (corail délavé).
    for (const bg of ['ciel-lavis', 'corail-lavis']) expect(contrast(token('ink'), token(bg)), `ink sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it("une seule couleur d'action, le corail, encre lisible sur tout son dégradé", () => {
    expect(token('action')).toEqual(token('corail'));
    for (const bg of ['action', 'action-2']) expect(contrast(token('on-action'), token(bg)), bg).toBeGreaterThanOrEqual(4.5);
    expect(allCss.match(/var\(--action\), var\(--action-2\)/g)?.length).toBe(2); // ruban d'action et cerf-volant « Décoller »
  });

  it('textes posés sur le ciel : lavis de papier lisible sur tous les ciels, pigment du bord compris', () => {
    const lavis = rgba('lavis');
    // Pigment le plus soutenu du bord d'un lavis (teinte claire posée par-dessus).
    const m = src('ui/aquarelle.css').match(/--bord-pigment:[^;]*rgba\((\d+), (\d+), (\d+), ([\d.]+)\) 100%\)/);
    expect(m, 'pigment du bord').not.toBeNull();
    const pigment: [Rgb, number] = [[Number(m![1]), Number(m![2]), Number(m![3])], Number(m![4])];
    for (const sky of SKIES) {
      const paper = over(lavis, sky);
      expect(contrast(token('ink'), paper), `ciel ${sky}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token('ink'), over(pigment, paper)), `ciel ${sky}, bord du lavis`).toBeGreaterThanOrEqual(4.5);
    }
    for (const sel of ['.hud-tl', '.gauge', '.souffle-wrap', '.hud-hint', '.marker-txt', '.hud-timer', '.coach-caption', '.controls-hint', '.recit-txt', '.toast', '.title-box', '.region-card']) {
      const rule = css.match(new RegExp(`(^|\\n)${sel.replace(/\./g, '\\.')} \\{[^}]*\\}`))?.[0] ?? '';
      expect(rule, sel).toContain('background-color: var(--lavis)');
    }
  });

  it("sur un lavis du HUD, jamais d'encre pâle (seule l'ardoise pleine y est lisible sur un ciel de nuit)", () => {
    for (const sel of ['.gauge-sub', '.gauge-alt small', '.toast small', '.region-card-txt small', '.marker-txt', '.hud-hint']) {
      const rule = css.match(new RegExp(`${sel.replace(/\./g, '\\.')} \\{[^}]*\\}`))?.[0] ?? '';
      expect(rule, sel).not.toContain('--ink-soft');
    }
  });
});

describe('palette : daltonisme', () => {
  it('variomètre : montée (ciel) et descente (corail) distinctes (ΔE ≥ 10), et toujours un signe + ou −', () => {
    for (const d of ALL) expect(deltaE(simulate(token('ok'), d), simulate(token('down'), d)), d).toBeGreaterThanOrEqual(10);
    expect(src('ui/hud.ts')).toContain("vz >= 0 ? '+' : '−'");
  });

  it('carte : carillon sonné (corail + coche) et à sonner (blanc) ; sanctuaire éveillé plein, endormi creux', () => {
    for (const d of ALL) expect(deltaE(simulate(hex(ENCRE.sonne), d), simulate(hex(ENCRE.aSonner), d)), d).toBeGreaterThanOrEqual(10);
    const map = src('ui/map.ts');
    expect(map).toMatch(/Carillon sonné : coche/);
    expect(map).toMatch(/if \(g\.awake\[s\.region\]\) \{[^}]*fill\(\)/);
    expect(src('ui/screens.ts')).toContain('✓ sonné');
  });

  it('médailles : toujours écrites (Or, Argent, Bronze), jamais la couleur seule', () => {
    expect(src('game/praise.ts')).toMatch(/or: 'Or', argent: 'Argent', bronze: 'Bronze'/);
  });
});
