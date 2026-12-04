// Identité « cerf-volant et aquarelle » : les cinq choix propres à Kevzéphyr (matière, lettrage,
// bouton, verbe, mouvement), les cibles tactiles et l'absence des composants génériques d'avant.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERBE } from '../src/ui/ruban';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const style = read('src/ui/style.css');
const aquarelle = read('src/ui/aquarelle.css');
const rubans = read('src/ui/rubans.css');
const allCss = style + aquarelle + rubans;
const ui = ['screens', 'hud', 'touch', 'coach', 'recit', 'map', 'ruban'].map((f) => read(`src/ui/${f}.ts`)).join('\n');

/** Corps d'une règle CSS (premier sélecteur exact trouvé en début de ligne). */
const rule = (sheet: string, sel: string): string => sheet.match(new RegExp(`(^|\\n)${sel.replace(/[.[\]()>]/g, (c) => `\\${c}`)} \\{([^}]*)\\}`))?.[2] ?? '';
const px = (body: string, prop: string): number => Number(body.match(new RegExp(`(^|[;\\s])${prop}:\\s*(\\d+)px`))?.[2] ?? NaN);
/** Corps d'un @keyframes (accolades imbriquées comprises). */
function keyframes(sheet: string, name: string): string {
  const start = sheet.indexOf(`@keyframes ${name} {`);
  if (start < 0) return '';
  let depth = 0;
  for (let i = sheet.indexOf('{', start); i < sheet.length; i++) {
    if (sheet[i] === '{') depth++;
    else if (sheet[i] === '}' && --depth === 0) return sheet.slice(start, i + 1);
  }
  return '';
}

describe('identité : matière (papier d\'aquarelle, lavis)', () => {
  it('grain de papier et bords de lavis irréguliers, calculés une fois (images en ligne, hors ligne)', () => {
    expect(aquarelle).toMatch(/--grain: url\("data:image\/svg\+xml,[^"]*feTurbulence/);
    expect(aquarelle).toMatch(/--bord-lavis: url\("data:image\/svg\+xml/);
    expect(aquarelle).toMatch(/mask: var\(--bord-lavis\)/);
    expect(aquarelle).toMatch(/-webkit-mask: var\(--bord-lavis\)/); // WebView Android et iOS
    expect(allCss).not.toMatch(/url\(\s*['"]?https?:/);
  });

  it('grandes surfaces du menu découpées en géométrie, sans masque d\'image (rendu logiciel des émulateurs)', () => {
    for (const sel of ['.feuille', 'canvas.map']) {
      const body = rule(allCss, sel);
      expect(body, sel).toMatch(/clip-path: var\(--clip-feuille\)/);
      expect(body, sel).not.toMatch(/mask:/);
    }
    expect(aquarelle).toMatch(/--clip-feuille: polygon\(/);
    expect(aquarelle).toMatch(/--clip-lavis: polygon\(/);
  });

  it('écran titre et fin sur la feuille de papier (plus d\'affiche plein écran sous un voile)', () => {
    const screens = read('src/ui/screens.ts');
    expect(screens).toMatch(/class: 'screen title papier'/);
    expect(screens).toMatch(/class: 'screen story papier'/);
    expect(screens).toMatch(/class: 'panel feuille'/);
    // Les illustrations restent : peintes dans la voile des cerfs-volants.
    expect(screens).toMatch(/cerfVolant\(artBg\('titre', 0\)/);
    expect(screens).toMatch(/cerfVolant\(artBg\('fin', 0\)/);
  });

  it('perf mobile : aucun backdrop-filter, aucun flou appliqué au HUD', () => {
    expect(allCss).not.toMatch(/backdrop-filter/);
    expect(allCss).not.toMatch(/filter:\s*blur/);
  });
});

describe('identité : lettrage', () => {
  it('Italiana pour les titres, Jost pour le texte, embarquées en latin seulement', () => {
    const main = read('src/main.ts');
    expect(main).toContain("import '@fontsource/italiana/latin-400.css';");
    for (const w of [400, 500, 700]) expect(main).toContain(`import '@fontsource/jost/latin-${w}.css';`);
    expect(style).toMatch(/--titre: 'Italiana'/);
    expect(style).toMatch(/--texte: 'Jost'/);
    // Italiana n'a pas « œ » minuscule : un repli à empattements suit dans la pile.
    expect(style).toMatch(/--titre: 'Italiana', [^;]*serif;/);
    const pkg = JSON.parse(read('package.json'));
    expect(Object.keys(pkg.dependencies).filter((d) => d.startsWith('@fontsource/')).sort()).toEqual(['@fontsource/italiana', '@fontsource/jost']);
  });

  it('le parcours Android vérifie les polices de cette identité', () => {
    const android = read('e2e/android.mjs');
    expect(android).toContain("['Italiana', 'Jost']");
    expect(android).not.toMatch(/Cormorant|Nunito/);
  });
});

describe('identité : bouton (ruban de tissu) et cerfs-volants', () => {
  it('ruban à bouts fendus, jamais une pilule arrondie', () => {
    expect(rule(rubans, '.btn')).toMatch(/clip-path: polygon\(0 0, 100% 0, calc\(100% - 12px\) 50%, 100% 100%, 0 100%, 12px 50%\)/);
    expect(rule(rubans, '.btn')).toContain('border-radius: 0');
    expect(allCss).not.toMatch(/border-radius: 999px/);
  });

  it("ruban d'action d'au moins 240 × 52 px, texte gras de 20 px au moins", () => {
    const cta = rule(rubans, '.btn.cta');
    expect(px(cta, 'min-height')).toBeGreaterThanOrEqual(52);
    expect(Number(cta.match(/width: min\((\d+)px, (\d+)vw\)/)?.[2]) * 3.6).toBeGreaterThanOrEqual(240); // 360 px de large
    expect(px(cta, 'font-size')).toBeGreaterThanOrEqual(20);
    expect(rule(rubans, '.btn')).toContain('font-weight: 700');
  });

  it('cibles tactiles : boutons du HUD, cerfs-volants, onglets et rubans assez grands', () => {
    const losange = rule(rubans, '.btn-losange');
    expect(px(losange, 'width')).toBeGreaterThanOrEqual(48);
    expect(px(losange, 'height')).toBeGreaterThanOrEqual(48);
    const tbtn = rule(rubans, '.tbtn');
    expect(px(tbtn, 'width')).toBeGreaterThanOrEqual(48);
    expect(px(tbtn, 'height')).toBeGreaterThanOrEqual(48);
    expect(px(rule(rubans, '.tab'), 'min-height')).toBeGreaterThanOrEqual(44);
    expect(px(rule(rubans, '.btn'), 'min-height')).toBeGreaterThanOrEqual(48);
    expect(px(rule(rubans, '.btn.discreet'), 'min-height')).toBeGreaterThanOrEqual(44);
  });

  it('boutons du HUD et commandes tactiles en cerfs-volants (losanges), queues décoratives sans toucher', () => {
    expect(read('src/ui/hud.ts').match(/class: 'btn-losange'/g)?.length).toBe(2);
    expect(rule(rubans, '.btn-losange')).toContain('clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%)');
    expect(read('src/ui/touch.ts')).toMatch(/class: 'tkite-queue', 'aria-hidden': 'true'/);
    for (const sel of ['.queue', '.tkite-queue']) expect(rule(rubans, sel), sel).toContain('pointer-events: none');
  });
});

describe('identité : verbe', () => {
  it('« Prendre le vent » à la place de « Jouer »', () => {
    expect(VERBE).toBe('Prendre le vent');
    expect(read('src/ui/screens.ts')).toMatch(/hasSave \? 'Nouvelle partie' : VERBE/);
    expect(ui).not.toMatch(/['>]Jouer['<]/);
  });
});

describe('identité : mouvement (la brise)', () => {
  const BRISE = ['brise-g', 'brise-d', 'cv-brise', 'queue-brise', 'noeud', 'cv-mini', 'lavis-derive'];

  it('rubans, cerfs-volants et lavis ondulent au repos, en transform seulement', () => {
    for (const k of BRISE) {
      const body = keyframes(allCss, k);
      expect(body, k).not.toBe('');
      const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(props.length, k).toBeGreaterThan(0);
      expect(props.every((p) => p === 'transform'), `${k} : ${props.join(', ')}`).toBe(true);
    }
    for (const sel of ['.queue.g', '.queue.d', '.cv-corps', '.cv-queue', '.tkite-queue', '.marker-ic']) expect(rule(rubans, sel), sel).toMatch(/animation: [a-z-]+ [\d.]+s ease-in-out[^;]*infinite alternate/);
  });

  it('les cibles elles-mêmes ne bougent jamais (le doigt les trouve à la même place)', () => {
    for (const sel of ['.btn', '.btn.cta', '.btn.primary', '.tbtn', '.btn-losange', '.tab']) expect(rule(rubans, sel), sel).not.toMatch(/animation:/);
  });

  it('mouvement réduit : la brise s\'arrête', () => {
    const reduce = rubans.slice(rubans.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const sel of ['.queue', '.cv-corps', '.cv-queue', '.noeud', '.marker-ic', '.tkite-queue', '.lavis-fond']) expect(reduce, sel).toContain(sel);
    expect(reduce).toContain('animation: none !important');
  });
});

describe('identité : composants génériques retirés', () => {
  it('ni pastilles sombres, ni voile sur affiche, ni bouton doré arrondi', () => {
    for (const old of ['round-btn', 'title-veil', 'story-veil', 'glass-dark', 'btn ghost']) expect(ui + allCss, old).not.toContain(old);
    expect(allCss).not.toMatch(/border-radius: 50%;[^}]*background: rgba\(251/);
  });
});
