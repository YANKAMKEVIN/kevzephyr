import { describe, expect, it } from 'vitest';
import { Autopilot } from '../src/bot/autopilot';
import { decode, encode, restore, snapshot } from '../src/save/save';
import { runBot } from './helpers';

describe('parcours complet par le pilote automatique', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('graine %i : atteint l\'Œil du Zéphyr', (seed) => {
    const { game, bot } = runBot(seed, 4000);
    expect(game.ended).toBe(true);
    expect(bot.success || game.ended).toBe(true);
    expect(game.rung.size).toBe(game.world.bells.length);
    expect(game.awake.every(Boolean)).toBe(true);
    // Ni chute dans la brume, ni partie interminable.
    expect(game.stats.mists).toBe(0);
    expect(game.time).toBeLessThan(2400);
  });

  it('reprend une partie sauvegardée en cours de route et la termine', () => {
    const { game } = runBot(3, 500);
    expect(game.ended).toBe(false);
    const g2 = restore(decode(encode(snapshot(game, 500))));
    const bot = new Autopilot();
    while (g2.time < 4000 && !g2.ended && !bot.done) { g2.step(bot.decide(g2), 1 / 15); g2.drain(); }
    expect(g2.ended).toBe(true);
    expect(g2.rung.size).toBe(g2.world.bells.length);
  });
});
