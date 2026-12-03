import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Battle, type BattleEvent } from '../src/core/battle';
import { Terrain } from '../src/core/terrain';
import type { Selection } from '../src/core/stats';

const SEL: Selection = { head: 'maniqui', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' };

describe('el juego ya no tiene cajas', () => {
  it('en 30 turnos no cae ninguna caja ni sale ningún evento de caja', () => {
    const b = new Battle({
      seed: 4,
      terrain: Terrain.fromHeights(1600, 900, new Array(1600).fill(700)),
      spawns: [400, 1200],
      selections: [SEL, SEL],
    });
    const events: BattleEvent[] = [];
    for (let t = 0; t < 30; t++) {
      b.forceEndTurn();
      for (let i = 0; i < 120; i++) b.update(1 / 60);
      events.push(...b.drainEvents());
    }
    expect('crates' in b).toBe(false);
    expect(events.some((e) => (e.type as string).startsWith('crate'))).toBe(false);
  });

  it('no quedan los datos de las cajas', () => {
    expect(fs.existsSync('src/data/crates.json')).toBe(false);
  });
});
