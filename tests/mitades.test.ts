import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { MAPS, WORLD } from '../src/core/data';
import { validateMap } from '../src/core/maps';
import { Terrain } from '../src/core/terrain';
import type { Selection } from '../src/core/stats';
import { BODY_GAP, BODY_HALF_WIDTH, confineToHalf, halfBounds, type Unit } from '../src/core/unit';

const SEL: Selection = { head: 'maniqui', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' };
const SALTO: Selection = { head: 'espantapajaros', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' };
const MID = 800;
const flat = (): Terrain => Terrain.fromHeights(1600, 900, new Array(1600).fill(700));

function duel(spawns: [number, number] = [600, 1000], sel: Selection = SEL): Battle {
  const b = new Battle({ seed: 7, terrain: flat(), spawns, selections: [sel, sel], midline: MID });
  b.rules.spread = false;
  b.rules.gusts = false;
  b.wind = 0;
  return b;
}
const frames = (b: Battle, secs: number, each?: () => void): void => {
  for (let i = 0; i < Math.round(secs * 60); i++) {
    each?.();
    b.update(1 / 60);
    b.drainEvents();
  }
};
const leftMax = MID - BODY_HALF_WIDTH;
const rightMin = MID + BODY_HALF_WIDTH;

describe('cada jugador se queda en su mitad del mapa', () => {
  it('los límites de cada mitad dejan entre las dos criaturas al menos la distancia mínima de cuerpos', () => {
    const l = halfBounds(-1, MID, 1600);
    const r = halfBounds(1, MID, 1600);
    expect(l.max).toBe(leftMax);
    expect(r.min).toBe(rightMin);
    expect(r.min - l.max).toBeGreaterThanOrEqual(BODY_GAP);
    expect(l.min).toBeGreaterThan(0);
    expect(r.max).toBeLessThan(1600);
  });

  it('confineToHalf detiene en el límite y anula la velocidad que empuja hacia él, sin tocar la que se aleja', () => {
    const u = { x: 900, vx: 300, side: -1, minX: 20, maxX: leftMax } as Unit;
    expect(confineToHalf(u)).toBe(true);
    expect(u.x).toBe(leftMax);
    expect(u.vx).toBe(0);
    const back = { x: leftMax, vx: -120, side: -1, minX: 20, maxX: leftMax } as Unit;
    expect(confineToHalf(back)).toBe(false);
    expect(back.vx).toBe(-120);
  });

  it('caminando hacia el centro, J1 se detiene en el límite aunque el rival esté lejos', () => {
    const b = duel([600, 1400]);
    const u = b.units[0];
    frames(b, 6, () => b.move(1, 1 / 60));
    expect(u.x).toBeLessThanOrEqual(leftMax);
    expect(u.x).toBeGreaterThan(leftMax - 2);
  });

  it('caminando hacia el centro, J2 se detiene en su límite', () => {
    const b = duel([200, 1000]);
    b.forceEndTurn();
    const u = b.units[1];
    expect(b.current).toBe(u);
    frames(b, 6, () => b.move(-1, 1 / 60));
    expect(u.x).toBeGreaterThanOrEqual(rightMin);
    expect(u.x).toBeLessThan(rightMin + 2);
  });

  it('en el límite no queda atorado: puede volver hacia su lado', () => {
    const b = duel([leftMax - 1, 1400]);
    const u = b.units[0];
    frames(b, 1, () => b.move(1, 1 / 60));
    const at = u.x;
    frames(b, 1, () => b.move(-1, 1 / 60));
    expect(u.x).toBeLessThan(at - 50);
  });

  it('un salto hacia el centro termina en el suelo de su propia mitad', () => {
    const b = duel([leftMax - 10, 1400]);
    const u = b.units[0];
    u.facing = 1;
    for (let k = 0; k < 5; k++) {
      b.jump();
      frames(b, 1.2, () => b.move(1, 1 / 60));
      expect(u.x).toBeLessThanOrEqual(leftMax);
    }
    expect(u.grounded).toBe(true);
  });

  it('la habilidad de salto largo no cruza el centro', () => {
    const b = duel([leftMax - 20, 1400], SALTO);
    const u = b.units[0];
    u.facing = 1;
    expect(b.useAbility()).toBe(true);
    let peak = -Infinity;
    frames(b, 3, () => (peak = Math.max(peak, u.x)));
    expect(peak).toBeLessThanOrEqual(leftMax);
  });

  it('una explosión que lo lanza hacia el centro lo detiene en el límite', () => {
    const b = duel([leftMax - 30, 1400]);
    const u = b.units[0];
    u.grounded = false;
    u.launched = true;
    u.vx = 2000;
    u.vy = -600;
    let peak = -Infinity;
    frames(b, 3, () => (peak = Math.max(peak, u.x)));
    expect(peak).toBeLessThanOrEqual(leftMax);
    expect(u.alive).toBe(true);
  });

  it('J2 lanzado con fuerza hacia la izquierda no entra en la mitad de J1', () => {
    const b = duel([200, rightMin + 30]);
    const u = b.units[1];
    u.grounded = false;
    u.launched = true;
    u.vx = -2500;
    u.vy = -300;
    let low = Infinity;
    frames(b, 3, () => (low = Math.min(low, u.x)));
    expect(low).toBeGreaterThanOrEqual(rightMin);
  });

  it('si algo la deja del otro lado (un efecto externo), vuelve a su mitad en el siguiente paso', () => {
    const b = duel();
    b.units[0].x = 1300;
    frames(b, 0.05);
    expect(b.units[0].x).toBeLessThanOrEqual(leftMax);
  });

  it('el borde exterior sigue siendo el vacío: lanzada hacia afuera, muere', () => {
    const b = duel([60, 1400]);
    const u = b.units[0];
    u.grounded = false;
    u.launched = true;
    u.vx = -2500;
    u.vy = -200;
    frames(b, 2);
    expect(u.alive).toBe(false);
  });

  it('sin línea en la configuración, el límite es el punto medio entre las salidas', () => {
    const b = new Battle({ seed: 1, terrain: flat(), spawns: [600, 1000], selections: [SEL, SEL] });
    expect(b.units[0].maxX).toBe(800 - BODY_HALF_WIDTH);
    expect(b.units[1].minX).toBe(800 + BODY_HALF_WIDTH);
  });
});

describe('la línea de cada mapa sale de maps.json', () => {
  it.each(MAPS.map((m) => [m.id, m] as const))(
    '%s: tiene línea y cada salida queda dentro de su mitad',
    (_, m) => {
      expect(typeof m.midline).toBe('number');
      expect(validateMap(m, WORLD)).toEqual([]);
      const [a, b] = m.spawns;
      expect(a).toBeLessThan(m.midline - BODY_HALF_WIDTH);
      expect(b).toBeGreaterThan(m.midline + BODY_HALF_WIDTH);
    },
  );

  it('una línea fuera de las salidas se rechaza', () => {
    const m = { ...MAPS[0], midline: MAPS[0].spawns[0] };
    expect(validateMap(m, WORLD).join(' ')).toMatch(/midline/);
  });
});

describe('empujar contra la línea central', () => {
  it('no gasta el tiempo de caminar', () => {
    const b = duel([leftMax, 1400]);
    const before = b.clock.moveLeft;
    for (let i = 0; i < 60; i++) b.move(1, 1 / 60);
    expect(b.clock.moveLeft).toBe(before);
    expect(b.units[0].x).toBe(leftMax);
  });
});
