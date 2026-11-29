import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { Terrain } from '../src/core/terrain';
import type { Selection } from '../src/core/stats';
import { JUMP_COST, JUMP_FORWARD, JUMP_SPEED } from '../src/core/unit';
import { GRAVITY } from '../src/core/ballistics';

const SEL: Selection = { head: 'maniqui', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' };
const flat = (): Terrain => Terrain.fromHeights(1600, 900, new Array(1600).fill(700));

function duel(terrain = flat(), spawns: [number, number] = [400, 1200]): Battle {
  const b = new Battle({ seed: 5, terrain, spawns, selections: [SEL, SEL], midline: 800 });
  b.rules.spread = false;
  b.rules.gusts = false;
  b.wind = 0;
  return b;
}
const fly = (b: Battle, secs = 3): { peak: number } => {
  const u = b.current;
  let peak = u.y;
  for (let i = 0; i < secs * 60; i++) {
    b.update(1 / 60);
    peak = Math.min(peak, u.y);
    if (u.grounded && i > 2) break;
  }
  b.drainEvents();
  return { peak };
};

describe('salto', () => {
  it('altura y distancia predecibles: salen de JUMP_SPEED y JUMP_FORWARD', () => {
    const b = duel();
    const u = b.current;
    u.facing = 1;
    const x0 = u.x;
    const y0 = u.y;
    expect(b.jump()).toBe(true);
    const { peak } = fly(b);
    const apex = (JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY);
    expect(y0 - peak).toBeGreaterThan(apex - 6);
    expect(y0 - peak).toBeLessThan(apex + 6);
    const dist = (JUMP_FORWARD * 2 * JUMP_SPEED) / GRAVITY;
    expect(u.x - x0).toBeGreaterThan(dist - 12);
    expect(u.x - x0).toBeLessThan(dist + 12);
    expect(u.grounded).toBe(true);
  });

  it('solo desde el suelo: en el aire no hay doble salto', () => {
    const b = duel();
    expect(b.jump()).toBe(true);
    b.update(1 / 60);
    expect(b.jump()).toBe(false);
  });

  it('gasta tiempo de caminar fijo (JUMP_COST) y sin tiempo no se salta', () => {
    const b = duel();
    const before = b.clock.moveLeft;
    expect(b.jump()).toBe(true);
    expect(before - b.clock.moveLeft).toBeCloseTo(JUMP_COST, 5);
    fly(b);
    b.clock.moveLeft = JUMP_COST * 0.5;
    expect(b.jump()).toBe(false);
  });

  it('una criatura congelada no salta', () => {
    const b = duel();
    b.units[1].frozenTurns = 1;
    b.forceEndTurn();
    expect(b.current.index).toBe(1);
    expect(b.jump()).toBe(false);
  });

  it('salta por encima de un obstáculo de 60 px y sigue caminando del otro lado', () => {
    const t = flat();
    t.fillRect(440, 640, 480, 700); // bloque de 60 px de alto y 40 de ancho
    const b = duel(t);
    const u = b.current;
    u.x = 420;
    u.facing = 1;
    expect(b.jump()).toBe(true);
    fly(b);
    expect(u.x).toBeGreaterThan(480);
    const x = u.x;
    for (let i = 0; i < 30; i++) b.move(1, 1 / 60);
    expect(u.x).toBeGreaterThan(x + 20); // no quedó atorado
  });

  it('en el borde del mapa no se sale ni se atora', () => {
    const b = duel(flat(), [60, 1200]);
    const u = b.current;
    u.facing = -1;
    expect(b.jump()).toBe(true);
    fly(b);
    expect(u.alive).toBe(true);
    expect(u.x).toBeGreaterThanOrEqual(20);
    for (let i = 0; i < 30; i++) b.move(1, 1 / 60);
    expect(u.x).toBeGreaterThan(40);
  });

  it('respeta la línea central', () => {
    const b = duel(flat(), [700, 1200]);
    const u = b.current;
    u.facing = 1;
    for (let k = 0; k < 3; k++) {
      b.jump();
      fly(b);
    }
    expect(u.x).toBeLessThanOrEqual(u.maxX);
  });
});
