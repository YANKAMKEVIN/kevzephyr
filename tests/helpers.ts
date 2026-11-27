import { Autopilot } from '../src/bot/autopilot';
import { Game } from '../src/game/game';

/** Fait jouer le pilote automatique jusqu'à la fin (ou au temps limite). */
export function runBot(seed: number, maxSeconds = 7200, dt = 1 / 15): { game: Game; bot: Autopilot } {
  const game = new Game(seed);
  const bot = new Autopilot();
  while (game.time < maxSeconds && !game.ended && !bot.done) {
    game.step(bot.decide(game), dt);
    game.drain();
  }
  return { game, bot };
}
