/**
 * Parcours complet de l'appli Android de KEVZÉPHYR sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, récit,
 * vrai vol au doigt (décollage, bâton tactile qui incline le planeur), bouton retour (récit,
 * vol, pause, titre), arrière-plan (vol en pause, partie sauvegardée), paysage, cadence 3D, puis
 * sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { back, check, diag, finish, front, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const etat = (page) => page.evaluate(() => window.__kevzephyr.state);
const planeur = (page) => page.evaluate(() => { const g = window.__kevzephyr.game.glider; return { perched: g.perched, heading: g.heading, bank: g.bank, x: g.x, z: g.z }; });

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, attendu, libelle) {
  await back();
  if (await until(page, libelle, (a) => window.__kevzephyr.state === a, 8000, attendu)) check(true, libelle);
  else await diag(libelle);
}

/** Remet l'appli au premier plan et le vol en marche (l'écran d'accueil d'Android repasse
 * parfois devant l'appli sur l'émulateur, ce qui ouvre la pause). */
async function enVol(page) {
  await front();
  if ((await etat(page)) !== 'pause') return;
  await tapOn(page, '#reprendre');
  await page.waitForFunction(() => window.__kevzephyr.state === 'jeu', null, { timeout: 5000 }).catch(() => {});
}

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => window.__kevzephyr?.state === 'titre' && !!document.querySelector('#titre #nouvelle'), 90000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['500 20px "Cormorant Garamond"', '700 20px Nunito'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['Cormorant Garamond', 'Nunito'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVZEPHYR natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => !navigator.serviceWorker?.controller), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => !!document.querySelector('canvas')?.getContext && !!window.__kevzephyr.game), 'scène 3D (WebGL) créée');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Récit au doigt : le retour ramène au titre ; puis on prend le vent.
  await tapOn(page, '#nouvelle');
  await until(page, 'récit au toucher', () => window.__kevzephyr.state === 'recit');
  await retourVers(page, 'titre', 'retour sur le récit : titre');
  await tapOn(page, '#nouvelle');
  await until(page, 'récit', () => !!document.querySelector('#recit .btn.primary'));
  await sleep(6500); // les lignes du récit apparaissent une à une, puis le bouton
  await shot('2-recit');
  await tapOn(page, '#recit .btn.primary');
  if (!(await until(page, 'le vol commence', () => window.__kevzephyr.state === 'jeu', 15000))) throw new Error("le vol n'a pas commencé");

  // Décollage au doigt (bouton « Décoller »), puis le bâton tactile incline le planeur.
  let envol = false;
  for (let k = 0; k < 4 && !envol; k++) {
    await enVol(page);
    await tapOn(page, '.tbtn.takeoff');
    await sleep(800);
    envol = !(await planeur(page)).perched;
  }
  check(envol, 'décollage au toucher du bouton « Décoller »');
  let vire = false;
  for (let k = 0; k < 4 && !vire; k++) {
    await enVol(page);
    const h0 = (await planeur(page)).heading;
    const v = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const a = await screenPoint(page, v.w * 0.25, v.h * 0.7);
    const b = await screenPoint(page, v.w * 0.25 + 60, v.h * 0.7);
    await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 2500`);
    await sleep(300);
    const h1 = (await planeur(page)).heading;
    vire = Math.abs(h1 - h0) > 0.05;
  }
  check(vire, 'bâton tactile : le planeur vire au doigt');
  await shot('3-vol');

  await enVol(page);
  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en vol (3D) : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Bouton retour en plein vol : pause (le temps est figé) ; retour en pause : le vol reprend.
  await enVol(page);
  await retourVers(page, 'pause', "retour en plein vol : pause (l'appli ne se ferme pas)");
  const t = await page.evaluate(() => window.__kevzephyr.game.time);
  await sleep(1200);
  check((await page.evaluate(() => window.__kevzephyr.game.time)) === t, 'le temps est figé en pause');
  await shot('4-pause');
  await retourVers(page, 'jeu', 'retour en pause : le vol reprend');

  // Arrière-plan (bouton accueil) : vol en pause, partie sauvegardée.
  await enVol(page);
  await page.evaluate(() => localStorage.removeItem('kevzephyr.save'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => !!localStorage.getItem('kevzephyr.save'));
  const pause = (await etat(page)) === 'pause';
  if (!check(sauve && pause, `après un passage en arrière-plan : vol en pause et partie sauvegardée (sauvegarde : ${sauve})`)) await diag('après accueil');

  // Paysage (téléphone tenu à l'horizontale), en pause.
  if (!pause) await back();
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const inside = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const c = document.querySelector('canvas').getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, canvas: c.width >= innerWidth - 1 && c.height >= innerHeight - 1, reprendre: inside('#reprendre') };
  });
  check(land.landscape && !land.overflow && land.canvas && land.reprendre, `paysage : ciel plein écran et menu de pause visible (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // « Retour à l'écran titre » au doigt : la partie est gardée ; puis sortie par le bouton retour.
  await tapOn(page, "text=Retour à l'écran titre");
  await until(page, 'titre après la pause', () => window.__kevzephyr.state === 'titre', 8000);
  check(await page.evaluate(() => !!document.querySelector('#titre #continuer')), 'partie sauvegardée : « Reprendre le vol » proposé au titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
} catch (e) {
  error = e;
  // Page de la WebView disparue : on garde la trace d'Android (plantage du moteur de rendu ?).
  if (/closed/.test(String(e))) {
    await diag('page de la WebView fermée').catch(() => {});
    console.log((await sh('logcat -d -v time').catch(() => '')).split('\n').filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM/i.test(l)).slice(-40).map((l) => '      | ' + l.trim()).join('\n'));
  }
}
await finish(error);
