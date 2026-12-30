/**
 * Parcours complet dans un vrai navigateur : le pilote automatique joue toute l'histoire en accéléré,
 * on vérifie l'état du jeu, les menus, la sauvegarde/reprise et l'interface tactile, avec captures.
 * Usage : npm run build && npm run e2e  (sortie : captures-e2e/)
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const OUT = process.env.OUT ?? 'captures-e2e';
const SEED = process.env.SEED ?? '7';
const SPEED = process.env.VITESSE ?? '30';
const PORT = Number(process.env.PORT ?? 4183);
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes(String(PORT)) && r()));
const BASE = `http://localhost:${PORT}/`;

const errors = [];
const launch = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(launch);
const closeSoon = (p) => Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);
const fail = async (msg) => { console.error('ÉCHEC :', msg); await closeSoon(browser.close()); server.kill(); process.exit(1); };

const watch = (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  // Les illustrations sont facultatives (repli en dégradé) ; tout autre fichier manquant est une erreur.
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/art/') && !r.url().includes('fonts.g')) errors.push(`${r.status()} ${r.url()}`); });
};
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const shot = async (page, name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('📸', name); };

// ——— Bureau : écran titre ———
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
watch(page);
await page.goto(BASE);
await page.waitForSelector('#titre');
await page.evaluate(() => localStorage.clear());
await page.waitForTimeout(1500);
await shot(page, '01_titre');

// ——— Parcours complet par le pilote automatique ———
await page.goto(`${BASE}?bot=1&graine=${SEED}&vitesse=${SPEED}`);
await page.waitForFunction(() => window.__kevzephyr?.state === 'jeu', null, { timeout: 60000 });
await page.waitForTimeout(1500);
await shot(page, '02_envol');

const state = () => ev(page, () => {
  const a = window.__kevzephyr, g = a.game;
  return { t: g.time, st: a.state, awake: g.awake.filter(Boolean).length, rung: g.rung.size, ended: g.ended, region: g.region, phase: a.bot?.phase, botDone: a.bot?.done, mists: g.stats.mists };
});
const t0 = Date.now();
const shots = new Set();
let lastLog = 0;
for (;;) {
  const s = await state();
  if (Date.now() - lastLog > 30000) { lastLog = Date.now(); console.log(`⏱ ${Math.round((Date.now() - t0) / 1000)} s réels · ${Math.round(s.t)} s de jeu · région ${s.region} · ${s.rung} carillons · ${s.phase}`); }
  if (s.st === 'fin') break;
  if (s.botDone && !s.ended) await fail('le pilote automatique a abandonné ' + JSON.stringify(s));
  if (Date.now() - t0 > 25 * 60 * 1000) await fail('délai dépassé ' + JSON.stringify(s));
  if (!shots.has(`r${s.region}`) && s.st === 'jeu') { shots.add(`r${s.region}`); await page.waitForTimeout(2500); await shot(page, `03_region_${s.region + 1}`); }
  if (s.awake >= 2 && !shots.has('menus')) {
    shots.add('menus');
    for (const [tab, name] of [['carnet', '04_carnet'], ['carte', '05_carte'], ['reglages', '06_reglages']]) {
      await ev(page, () => window.__kevzephyr.toggleMenu());
      await page.waitForSelector('#menu');
      await page.click(`#menu .tab[data-tab="${tab}"]`);
      if (tab === 'carnet' && !(await page.$eval('#carnet-prologue', (e) => e.textContent).catch(() => '')).includes('Autrefois')) await fail('prologue absent du carnet');
      await shot(page, name);
      await ev(page, () => window.__kevzephyr.resume());
    }
    if (await page.$('#menu')) await fail('le menu ne se referme pas');
  }
  await page.waitForTimeout(400);
}
const fin = await state();
console.log('Fin :', JSON.stringify(fin));
if (!fin.ended || fin.awake !== 5) await fail('histoire incomplète');
await page.waitForSelector('#fin #continuer-vol');
await page.waitForTimeout(9000);
await shot(page, '07_fin');

// ——— Reprise de sauvegarde ———
await page.goto(BASE);
await page.waitForSelector('#titre #continuer');
await page.click('#continuer');
await page.waitForFunction(() => window.__kevzephyr?.state === 'jeu');
const resumed = await ev(page, () => { const g = window.__kevzephyr.game; return { ended: g.ended, awake: g.awake.filter(Boolean).length, perched: g.glider.perched }; });
if (!resumed.ended || resumed.awake !== 5 || !resumed.perched) await fail('reprise incorrecte ' + JSON.stringify(resumed));
console.log('Reprise OK :', JSON.stringify(resumed));
await shot(page, '08_reprise');
await closeSoon(ctx.close());

// ——— Mobile : nouvelle partie au doigt ———
const mctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
const m = await mctx.newPage();
watch(m);
await m.goto(BASE);
await m.waitForSelector('#titre #nouvelle');
await m.waitForTimeout(1200);
await shot(m, '09_mobile_titre');
// Jeu direct : un seul toucher, le prologue défile ensuite en bandeau pendant le vol.
await m.tap('#nouvelle');
await m.waitForFunction(() => window.__kevzephyr?.state === 'jeu');
if (await m.evaluate(() => !!document.querySelector('#recit'))) await fail('écran de récit encore affiché avant le vol');
await m.waitForSelector('#recit-bandeau:not(.cache)', { timeout: 15000 });
const bandeau = await m.evaluate(() => {
  const b = document.getElementById('recit-bandeau');
  const r = b.getBoundingClientRect();
  return { txt: b.textContent, pe: getComputedStyle(b).pointerEvents, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
});
if (!bandeau.txt.startsWith('Autrefois') || bandeau.pe !== 'none' || !bandeau.inside) await fail('bandeau du prologue incorrect ' + JSON.stringify(bandeau));
await shot(m, '10_mobile_prologue');
const touchOk = await m.evaluate(() => { const t = document.querySelector('.touch'); return !!t && getComputedStyle(t).display !== 'none'; });
if (!touchOk) await fail('commandes tactiles absentes');
await m.waitForTimeout(1500);
await shot(m, '11_mobile_nid');
await m.tap('.tbtn.takeoff');
// L'envol : dans la seconde, la caméra s'ouvre et une rafale de vent passe, puis tout retombe.
// Seuils tolérants : sur un runner lent, l'intensité du vent (lissée) monte moins vite. Le vent de
// croisière au décollage reste sous 0,2 et le champ de vision à 60° hors envol.
// Observer l'état simulé : 350 ms de temps réel ne représentent pas autant de simulation
// sur le rendu logiciel de la CI. On conserve tous les seuils et on attend leur franchissement.
await m.waitForFunction(() => {
  const envol = window.__kevzephyr.feel;
  return envol.envols === 1 && envol.envol > 0.2 && envol.wind > 0.25 && envol.fov > 62;
}, null, { timeout: 10000, polling: 'raf' }).catch(async () => {
  await fail("pas d'envol au décollage " + JSON.stringify(await m.evaluate(() => window.__kevzephyr.feel)));
});
if ((await m.evaluate(() => window.__kevzephyr.rafales)) !== 1) await fail("pas de rafale à l'écran au décollage");
await shot(m, '11b_mobile_envol');
await m.waitForFunction(() => window.__kevzephyr.feel.envol === 0, null, { timeout: 15000, polling: 'raf' })
  .catch(() => fail("l'envol ne retombe pas"));
const flying = await m.evaluate(() => !window.__kevzephyr.game.glider.perched);
if (!flying) await fail('le bouton Décoller ne fait pas décoller');
const feel = await m.evaluate(() => window.__kevzephyr.feel);
if (!(feel.wind > 0.1)) await fail('pas de filets de vent en vol ' + JSON.stringify(feel));
// La volée d'oiseaux accompagne le planeur dès le décollage (à moins de 60 m).
if (!(feel.birds > 0 && feel.flockGap < 60)) await fail('la volée ne suit pas le planeur ' + JSON.stringify(feel));
await shot(m, '12_mobile_vol');
// Une plume ramassée vole jusqu'à son compteur, qui s'illumine (+1) ; la jauge du souffle avance d'un cran.
const plume0 = await m.evaluate(() => {
  const g = window.__kevzephyr.game, s = g.glider;
  const p = g.world.plumes.find((q) => g.unlocked[q.region] && !g.plumes.has(q.id));
  p.x = s.x + s.vx * 0.5; p.y = s.y + s.vy * 0.5; p.z = s.z + s.vz * 0.5;
  return g.plumes.size;
});
await m.waitForFunction((n) => window.__kevzephyr.game.plumes.size > n, plume0, { timeout: 15000, polling: 10 }).catch(() => fail('plume placée sur la trajectoire non ramassée'));
await m.waitForSelector('.plume-vol', { timeout: 3000 }).catch(() => fail('la plume ramassée ne vole pas jusqu\'au compteur'));
await m.waitForSelector('.hud-chip.gagne .plume-plus', { timeout: 5000 }).catch(() => fail('le compteur de plumes ne s\'illumine pas'));
const crans = await m.evaluate(() => document.querySelectorAll('.plume-jauge i.on').length);
if (crans !== (plume0 + 1) % 10) await fail(`jauge du souffle : ${crans} crans pour ${plume0 + 1} plume(s)`);
await m.waitForFunction(() => !document.querySelector('.plume-vol'), null, { timeout: 5000 }).catch(() => fail('la plume reste à l\'écran'));
await closeSoon(mctx.close());
await closeSoon(browser.close());
server.kill();

const real = errors.filter((e) => !/GPU stall|willReadFrequently|fonts\.g|AudioContext/.test(e));
if (real.length) { console.error('Erreurs :', real.slice(0, 10)); process.exit(1); }
console.log('✅ Parcours navigateur complet réussi');
process.exit(0);
