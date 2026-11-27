/** Capture rapide d'une scène : node scripts/shot.mjs URL sortie.png [attente_ms] [js] */
import { chromium } from 'playwright';
const [url, out, wait = '2500', js = ''] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(url);
await p.waitForTimeout(800);
if (js) await p.evaluate(js);
await p.waitForTimeout(Number(wait));
await p.screenshot({ path: out });
if (errs.length) console.log('ERREURS', errs.slice(0, 5));
await b.close();
