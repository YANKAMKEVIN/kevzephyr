// Polices embarquées (hors ligne) : Italiana pour les titres, Jost pour le texte ; latin seulement.
import '@fontsource/italiana/latin-400.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-400-italic.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-700.css';
import './ui/style.css';
import './ui/aquarelle.css';
import './ui/rubans.css';
import { App } from './app/app';
import { initNatif } from './native/natif';

const app = new App(document.getElementById('scene') as HTMLCanvasElement);

/** Point d'accès pour les parcours automatisés (e2e). */
(window as unknown as { __kevzephyr: unknown }).__kevzephyr = {
  get game() { return app.game; },
  get state() { return app.state; },
  get bot() { return app.bot; },
  get playSeconds() { return app.playSeconds; },
  get feel() { return app.renderer.feel; },
  get rafales() { return app.hud.rafales; },
  get guide() { return app.guide; },
  toggleMenu: () => app.toggleMenu(),
  resume: () => app.resume(),
  save: () => app.save(),
};

initNatif(app);
