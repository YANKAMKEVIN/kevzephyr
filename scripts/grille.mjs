/**
 * Parcours « grille top 10 » sur un téléphone debout (412 × 915, toucher réel) :
 * accueil à un seul bouton d'action sous le pouce, au plus 2 touchers avant de jouer, premier
 * geste guidé par la main fantôme en moins de 10 s (main qui laisse passer le toucher, puis
 * disparaît pour de bon), cibles d'au moins 44 px, textes lisibles (alpha composé), fin
 * d'histoire en file avec la prochaine récompense en dernier.
 * Usage : npm run build && npm run e2e:grille   (PORT=… pour un autre port, CHROME_PATH=… pour un autre Chromium)
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT = process.env.OUT ?? 'captures-e2e';
const PORT = Number(process.env.PORT ?? 4184);
mkdirSync(OUT, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
server.stderr.on('data', (d) => process.stderr.write(d));
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes(String(PORT)) && r()));
const BASE = `http://localhost:${PORT}/`;

const fails = [];
const check = (ok, msg) => { console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${msg}`); if (!ok) fails.push(msg); return ok; };
const launch = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
const browser = await chromium.launch(launch);
const closeSoon = (p) => Promise.race([p.catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);
const done = async (code) => { await closeSoon(browser.close()); server.kill(); process.exit(code); };

// La page servie est bien celle de ce jeu (machine partagée : un autre jeu peut tenir le port).
if (!check(/Kevz/i.test(await (await fetch(BASE)).text()), `la page servie sur le port ${PORT} est celle de Kevzéphyr`)) await done(1);

const errors = [];
const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' };

/** Attend que l'élément soit prêt : ses animations d'entrée (et celles de ses ancêtres) finies,
 * visible et immobile sur deux relevés. Avec `all`, toutes les animations d'entrée de l'écran. */
async function stable(page, sel, ms = 20000, all = false) {
  await page.waitForSelector(sel, { state: 'visible', timeout: ms });
  await page.waitForFunction(([s, every]) => {
    const el = document.querySelector(s);
    const busy = document.getAnimations().some((a) => {
      if (a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity) return false;
      const t = a.effect?.target;
      return every || (t instanceof Element && (t.contains(el) || el.contains(t)));
    });
    const r = el?.getBoundingClientRect();
    if (!r || busy || r.width === 0) return false;
    const key = `${r.x},${r.y},${r.width},${r.height}`;
    const w = window;
    const same = w.__stable === key;
    w.__stable = key;
    return same;
  }, [sel, all], { timeout: ms, polling: 150 });
}

/** Mesures prises dans la page : cibles, contrastes (alpha composé sur le fond le plus défavorable). */
const MEASURE = () => {
  const parse = (s) => (s.match(/rgba?\([^)]*\)/g) || []).map((c) => { const n = c.match(/[\d.]+/g).map(Number); return [n[0], n[1], n[2], n[3] ?? 1]; });
  const blend = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3]));
  const lum = (c) => { const f = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  /** Fonds possibles derrière un texte : ses calques et ceux de ses ancêtres jusqu'à #ui, posés
   * sur la scène 3D (ciel blanc, ciel sombre, ciel pêche), chaque arrêt de dégradé compté. */
  window.__contrast = (el) => {
    const chain = [];
    for (let e = el; e && e.id !== 'ui'; e = e.parentElement) chain.unshift(e);
    let bgs = [[255, 255, 255], [20, 14, 28], [246, 201, 154]];
    let op = 1; // opacité cumulée (une ligne estompée compte comme estompée)
    for (const e of chain) {
      const cs = getComputedStyle(e);
      op *= Number(cs.opacity);
      const c = parse(cs.backgroundColor)[0];
      if (c && c[3] > 0) bgs = bgs.map((b) => blend([c[0], c[1], c[2], c[3] * op], b));
      const g = parse(cs.backgroundImage);
      if (g.length) bgs = g.flatMap((stop) => bgs.map((b) => blend([stop[0], stop[1], stop[2], stop[3] * op], b)));
    }
    const f0 = parse(getComputedStyle(el).color)[0];
    const fg = [f0[0], f0[1], f0[2], f0[3] * op];
    return Math.min(...bgs.map((b) => ratio(blend(fg, b), b)));
  };
  window.__small = (sel) => [...document.querySelectorAll(sel)].filter((e) => {
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return r.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && (r.width < 44 || r.height < 44);
  }).map((e) => `${e.tagName.toLowerCase()}.${e.className} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
};
async function contrasts(page, sels, what) {
  const res = await page.evaluate((list) => list.flatMap((s) => [...document.querySelectorAll(s)]
    .filter((e) => e.getBoundingClientRect().width > 0 && e.textContent.trim() && getComputedStyle(e).display !== 'none')
    .map((e) => ({ s, txt: e.textContent.trim().slice(0, 24), c: window.__contrast(e) }))), sels);
  const bad = res.filter((r) => r.c < 4.5);
  check(res.length > 0 && bad.length === 0, `${what} : ${res.length} textes à 4,5:1 au moins (le plus faible : ${Math.min(...res.map((r) => r.c)).toFixed(1)}:1)${bad.length ? ' ; trop pâles : ' + bad.map((b) => `${b.s} « ${b.txt} » ${b.c.toFixed(1)}`).join(', ') : ''}`);
}
async function targets(page, sel, what) {
  const small = await page.evaluate((s) => window.__small(s), sel);
  check(small.length === 0, `${what} : toutes les cibles font au moins 44 × 44 px${small.length ? ' ; trop petites : ' + small.join(', ') : ''}`);
}

/** Glisser au doigt (événements tactiles réels, transmis par le protocole de Chromium). */
async function swipe(cdp, x, y, dx, holdMs) {
  const pt = (px, py) => [{ x: Math.round(px), y: Math.round(py), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x, y) });
  for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x + (dx * k) / 10, y) }); await new Promise((r) => setTimeout(r, 30)); }
  await new Promise((r) => setTimeout(r, holdMs));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const state = (page) => page.evaluate(() => window.__kevzephyr?.state);
const guide = (page) => page.evaluate(() => window.__kevzephyr?.guide);

try {
  // ——— Premier lancement ———
  const ctx = await browser.newContext(phone);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  await page.addInitScript(MEASURE);
  const cdp = await ctx.newCDPSession(page);
  const t0 = Date.now();
  // Le temps passé par ce parcours à mesurer et à photographier n'est pas du temps de joueur :
  // il est mis de côté. Les attentes d'écran stable, elles, comptent.
  let aside = 0;
  const measuring = async (fn) => { const t = Date.now(); const r = await fn(); aside += Date.now() - t; return r; };
  await page.goto(BASE);
  await stable(page, '#titre .cta');
  const lap = (what) => console.log(`      ⏱ ${what} à ${((Date.now() - t0 - aside) / 1000).toFixed(1)} s de joueur`);
  lap('accueil stable');
  const H = 915;
  await measuring(async () => {
  await stable(page, '#titre .cta', 20000, true); // tout l'écran posé avant de mesurer et photographier
  const cta = await page.$eval('#titre .cta', (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { w: r.width, h: r.height, cy: r.y + r.height / 2, id: e.id, text: e.textContent.trim(), fs: parseFloat(cs.fontSize), fw: Number(cs.fontWeight) }; });
  check(cta.w >= 240 && cta.h >= 52, `accueil : bouton « ${cta.text} » de ${Math.round(cta.w)} × ${Math.round(cta.h)} px (au moins 240 × 52)`);
  check(cta.cy / H >= 0.72 && cta.cy / H <= 0.79, `accueil : bouton centré à ${((cta.cy / H) * 100).toFixed(1)} % de la hauteur (entre 72 et 79 %)`);
  check(cta.id === 'nouvelle', 'nouveau joueur : le bouton d\'action est « #nouvelle » (parcours Android inchangés)');
  check(await page.$$eval('#titre button', (b) => b.length) === 1, 'nouveau joueur : un seul bouton à l\'accueil');
  check(cta.fs >= 20 && cta.fw >= 700, `texte du bouton d'action gras et d'au moins 20 px (${cta.fs} px, graisse ${cta.fw})`);
  await contrasts(page, ['#titre .cta'], 'accueil');
  await page.screenshot({ path: `${OUT}/grille_1_accueil.png` });
  });

  // ——— Au plus 2 touchers avant de jouer ———
  let touches = 0;
  await page.tap('#titre .cta'); touches++;
  await stable(page, '#recit .cta');
  lap('récit stable');
  check(await page.$eval('#recit .cta', (e) => e.textContent.trim()) === 'Prendre le vent', 'récit : un seul bouton « Prendre le vent », visible sans attendre la fin du texte');
  await page.tap('#recit .cta'); touches++;
  await page.waitForFunction(() => window.__kevzephyr?.state === 'jeu');
  check(touches <= 2 && (await state(page)) === 'jeu', `${touches} touchers entre l'accueil et le vol (2 au plus)`);

  // ——— Premier geste guidé : la main désigne « Décoller », le reste s'assombrit ———
  lap('vol commencé');
  await stable(page, '#coach .coach-hand');
  lap('main stable');
  const coach = await measuring(async () => {
  await stable(page, '.tbtn.takeoff', 20000, true);
  check(await guide(page) === 'decoller', 'la main fantôme désigne « Décoller »');
  const c = await page.evaluate(() => {
    const hand = document.querySelector('#coach .coach-hand').getBoundingClientRect();
    const btn = document.querySelector('.tbtn.takeoff').getBoundingClientRect();
    const veil = getComputedStyle(document.querySelector('#coach .coach-veil'));
    // Bout de l'index de la main : on touche là, « à travers » elle.
    const tip = { x: hand.x + 29 + 6, y: hand.y + 8 + 6 };
    const hit = document.elementFromPoint(tip.x, tip.y);
    return {
      pe: getComputedStyle(document.querySelector('#coach')).pointerEvents,
      onBtn: tip.x >= btn.left && tip.x <= btn.right && tip.y >= btn.top && tip.y <= btn.bottom,
      through: !!hit?.closest('.tbtn.takeoff'), tip,
      veil: veil.display !== 'none' && veil.backgroundImage.includes('radial-gradient'),
    };
  });
  check(c.pe === 'none', 'la main ne prend aucun toucher (pointer-events: none)');
  check(c.onBtn && c.through, 'sous le bout du doigt de la main : le bouton « Décoller »');
  check(c.veil, 'cible éclairée, reste assombri (voile percé autour du bouton)');
  await targets(page, '.hud button, .touch button', 'vol');
  await page.screenshot({ path: `${OUT}/grille_2_main_decoller.png` });
  return c;
  });
  await page.touchscreen.tap(coach.tip.x, coach.tip.y);
  const tFirst = Date.now() - t0 - aside;
  await page.waitForFunction(() => !window.__kevzephyr.game.glider.perched, null, { timeout: 5000 }).catch(() => {});
  check(!(await page.evaluate(() => window.__kevzephyr.game.glider.perched)), 'toucher à travers la main : le planeur décolle');
  check(tFirst < 10000, `premier geste de jeu ${(tFirst / 1000).toFixed(1)} s de joueur après l'ouverture (moins de 10 s ; ${(aside / 1000).toFixed(1)} s de mesures mises de côté)`);

  // ——— Deuxième consigne : virer au doigt, puis plus de main ———
  await page.waitForFunction(() => window.__kevzephyr.guide === 'virer', null, { timeout: 5000 }).catch(() => {});
  await stable(page, '#coach .coach-caption', 20000, true);
  check(await guide(page) === 'virer', 'en l\'air, la main montre le glisser qui fait virer');
  await contrasts(page, ['.hud-region', '.hud-chip span', '.gauge-alt b', '.marker-txt', '.tbtn span', '.coach-caption'], 'textes du vol sur le ciel');
  await page.screenshot({ path: `${OUT}/grille_3_main_virer.png` });
  const h0 = await page.evaluate(() => window.__kevzephyr.game.glider.heading);
  await swipe(cdp, 412 * 0.22, 915 * 0.7, 60, 1200);
  await page.waitForTimeout(300);
  const h1 = await page.evaluate(() => window.__kevzephyr.game.glider.heading);
  check(Math.abs(h1 - h0) > 0.05, 'le glisser au doigt fait virer le planeur');
  check(await guide(page) === null && await page.$eval('#coach', (e) => e.hidden), 'après le premier virage, la main disparaît');
  const saved = await page.evaluate(() => { try { return JSON.parse(JSON.parse(localStorage.getItem('kevzephyr.save')).data).guided; } catch { return null; } });
  check(saved === true, 'premier vol guidé retenu dans la sauvegarde');

  // ——— Pause : onglets et réglages au doigt ———
  await page.evaluate(() => window.__kevzephyr.toggleMenu());
  await stable(page, '#menu #reprendre', 20000, true);
  for (const tab of ['carnet', 'carte', 'reglages']) {
    await page.tap(`#menu .tab[data-tab="${tab}"]`);
    await page.waitForTimeout(200);
    await targets(page, '#menu button, #menu select, #menu label.row', `pause, onglet ${tab}`);
    await contrasts(page, ['#menu .tab', '#menu .muted', '#menu .legend', '#menu .summary small', '#menu .settings .row > span', '#menu .btn'], `pause, onglet ${tab}`);
  }
  await page.screenshot({ path: `${OUT}/grille_4_reglages.png` });
  await page.tap("text=Retour à l'écran titre");

  // ——— Retour : un seul bouton d'action « Reprendre le vol », la main ne revient pas ———
  await stable(page, '#titre .cta', 20000, true);
  const back = await page.evaluate(() => ({ primary: [...document.querySelectorAll('#titre .btn.primary')].map((b) => b.id), cy: document.querySelector('#titre .cta').getBoundingClientRect() }));
  check(back.primary.length === 1 && back.primary[0] === 'continuer', `partie en cours : une seule couleur d'action, sur « Reprendre le vol » (${back.primary.join(', ')})`);
  check((back.cy.y + back.cy.height / 2) / H >= 0.72 && (back.cy.y + back.cy.height / 2) / H <= 0.79, 'partie en cours : « Reprendre le vol » entre 72 et 79 % de la hauteur');
  await targets(page, '#titre button', 'accueil avec partie');
  await contrasts(page, ['#titre .btn'], 'accueil avec partie');
  await page.screenshot({ path: `${OUT}/grille_5_accueil_partie.png` });
  await page.tap('#nouvelle');
  check(await state(page) === 'titre' && /Effacer/.test(await page.$eval('#nouvelle', (e) => e.textContent)), '« Nouvelle partie » demande un second toucher avant d\'effacer la partie');
  await page.tap('#nouvelle');
  await stable(page, '#recit .cta');
  await page.tap('#recit .cta');
  await page.waitForFunction(() => window.__kevzephyr?.state === 'jeu');
  await page.waitForTimeout(600);
  check(await guide(page) === null && await page.$eval('#coach', (e) => e.hidden), 'nouvelle histoire : la main ne revient pas');

  // ——— Fin de l'histoire : titre, performance, chiffres, prochaine récompense en dernier ———
  await page.evaluate(() => { const g = window.__kevzephyr.game; g.column = true; g.ended = true; g.emit({ type: 'eye' }); });
  await stable(page, '#fin #continuer-vol', 30000, true);
  const fin = await page.evaluate(() => {
    const items = [...document.querySelectorAll('#fin .story-box > *')];
    return { order: items.map((e) => [e.className || e.tagName, Number(getComputedStyle(e).getPropertyValue('--i')), parseFloat(getComputedStyle(e).animationDelay)]), title: document.querySelector('.end-title')?.textContent, buttons: [...document.querySelectorAll('#fin button')].map((b) => b.textContent.trim()) };
  });
  const delays = fin.order.map((o) => o[2]);
  check(delays.every((d, i) => i === 0 || Math.abs(d - delays[i - 1] - 0.3) < 0.01), `fin : les éléments arrivent en file, toutes les 0,3 s (${delays.join(' · ')})`);
  const infos = fin.order.filter((o) => o[0] !== 'end-actions');
  check(infos[infos.length - 1][0] === 'end-next', 'fin : la prochaine récompense arrive en dernier');
  check(!!fin.title, `fin : titre « ${fin.title} »`);
  check(!fin.buttons.some((b) => /revanche|rejouer|réessayer/i.test(b)) && fin.buttons.includes('Continuer à voler'), `fin : libellés de victoire (${fin.buttons.join(', ')})`);
  await contrasts(page, ['#fin .end-perf', '#fin .end-next', '#fin .summary b', '#fin .summary small', '#fin .btn'], 'fin');
  await targets(page, '#fin button', 'fin');
  await page.screenshot({ path: `${OUT}/grille_6_fin.png` });
  await closeSoon(ctx.close());

  // ——— Petit téléphone (360 × 640) : le bouton reste sous le pouce, rien ne se chevauche ———
  const sctx = await browser.newContext({ ...phone, viewport: { width: 360, height: 640 } });
  const s = await sctx.newPage();
  s.on('pageerror', (e) => errors.push(e.message));
  await s.addInitScript(MEASURE);
  await s.goto(BASE);
  await stable(s, '#titre .cta');
  const sc = await s.$eval('#titre .cta', (e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, cy: (r.y + r.height / 2) / 640 }; });
  check(sc.w >= 240 && sc.h >= 52 && sc.cy >= 0.72 && sc.cy <= 0.79, `360 × 640 : bouton ${Math.round(sc.w)} × ${Math.round(sc.h)} px à ${(sc.cy * 100).toFixed(1)} %`);
  await s.tap('#titre .cta');
  await stable(s, '#recit .cta');
  const over = await s.evaluate(() => { const b = document.querySelector('#recit .cta').getBoundingClientRect(); const t = document.querySelector('#recit .story-box').getBoundingClientRect(); return t.bottom <= b.top + 1; });
  check(over, '360 × 640 : le récit ne passe pas sous le bouton');
  await s.tap('#recit .cta');
  await s.waitForFunction(() => window.__kevzephyr?.state === 'jeu');
  await stable(s, '#coach .coach-hand', 20000, true);
  const lay = await s.evaluate(() => {
    const a = document.querySelector('.hud-bottom').getBoundingClientRect();
    return [...document.querySelectorAll('.tbtn')].every((b) => { const r = b.getBoundingClientRect(); return r.width === 0 || a.right <= r.left || a.bottom <= r.top || a.top >= r.bottom; });
  });
  check(lay, '360 × 640 : jauge et consigne ne passent pas sous les boutons Élan et Décoller');
  await contrasts(s, ['.hud-hint'], '360 × 640 : consigne posée');
  await s.screenshot({ path: `${OUT}/grille_7_petit.png` });
  await closeSoon(sctx.close());
} catch (e) {
  check(false, `exception : ${e.message}`);
}

const real = errors.filter((e) => !/GPU stall|willReadFrequently|AudioContext/.test(e));
check(real.length === 0, `aucune erreur dans la page${real.length ? ' : ' + real.slice(0, 3).join(' | ') : ''}`);
console.log(fails.length ? `\n${fails.length} échec(s) sur la grille.` : '\n✅ Grille top 10 tenue.');
await done(fails.length ? 1 : 0);
