import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/700.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/nunito/500.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './ui/style.css';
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
  get guide() { return app.guide; },
  toggleMenu: () => app.toggleMenu(),
  resume: () => app.resume(),
  save: () => app.save(),
};

initNatif(app);
