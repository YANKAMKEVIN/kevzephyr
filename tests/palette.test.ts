// Couleurs de l'interface : textes lisibles (4,5:1 au moins, alpha composé) et couleurs qui portent
// une règle distinctes pour les trois daltonismes (ΔE ≥ 10), toujours doublées d'une forme ou d'un signe.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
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

describe('palette : lisibilité', () => {
  it('brun sur crème (jamais noir sur blanc) : 4,5:1 au moins', () => {
    for (const bg of ['paper', 'paper-2']) for (const fg of ['ink', 'ink-soft']) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(css).not.toMatch(/--paper:\s*#fff(fff)?\b/i);
    expect(css).not.toMatch(/--ink:\s*#000(000)?\b/i);
  });

  it("une seule couleur d'action, texte clair lisible sur tout son dégradé", () => {
    for (const bg of ['action', 'action-2']) expect(contrast(token('on-action'), token(bg)), bg).toBeGreaterThanOrEqual(4.5);
    // Plus aucun ancien dégradé orange clair (2,8:1) sur un bouton.
    expect(css).not.toMatch(/#e8774f/i);
    expect(css.match(/var\(--action\), var\(--action-2\)/g)?.length).toBe(2); // bouton principal et « Décoller »
  });

  it('textes clairs posés sur le ciel : verre sombre lisible même sur un ciel blanc', () => {
    const glass = rgba('glass-dark');
    for (const sky of [[255, 255, 255], [246, 201, 154], [159, 212, 255]] as Rgb[]) {
      expect(contrast(hex('#fffaf1'), over(glass, sky)), `ciel ${sky}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const sel of ['.hud-hint', '.marker-txt', '.hud-region', '.hud-timer', '.coach-caption', '.controls-hint', '.btn.discreet']) {
      const rule = css.match(new RegExp(`${sel.replace(/\./g, '\\.')} \\{[^}]*\\}`))?.[0] ?? '';
      expect(rule, sel).toContain('var(--glass-dark)');
    }
  });
});

describe('palette : daltonisme', () => {
  it('variomètre : montée et descente distinctes (ΔE ≥ 10), et toujours un signe + ou −', () => {
    for (const d of ALL) expect(deltaE(simulate(token('ok'), d), simulate(token('down'), d)), d).toBeGreaterThanOrEqual(10);
    expect(src('ui/hud.ts')).toContain("vz >= 0 ? '+' : '−'");
  });

  it('carte : carillon sonné (or + coche) et à sonner (blanc) ; sanctuaire éveillé plein, endormi creux', () => {
    for (const d of ALL) expect(deltaE(simulate(hex('#e8b04a'), d), simulate(hex('#ffffff'), d)), d).toBeGreaterThanOrEqual(10);
    const map = src('ui/map.ts');
    expect(map).toMatch(/Carillon sonné : coche/);
    expect(map).toMatch(/if \(g\.awake\[s\.region\]\) \{[^}]*fill\(\)/);
    expect(src('ui/screens.ts')).toContain('✓ sonné');
  });

  it('médailles : toujours écrites (Or, Argent, Bronze), jamais la couleur seule', () => {
    expect(src('game/praise.ts')).toMatch(/or: 'Or', argent: 'Argent', bronze: 'Bronze'/);
  });
});
