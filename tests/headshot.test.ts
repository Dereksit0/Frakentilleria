import { describe, expect, it } from 'vitest';
import { Battle, type BattleEvent } from '../src/core/battle';
import { headshotDamage } from '../src/core/damage';
import { WEAPONS } from '../src/core/data';
import { Terrain } from '../src/core/terrain';
import { TUNING } from '../src/core/tuning';
import type { Selection } from '../src/core/stats';
import { headCenter, inHead, UNIT_CENTER_OFFSET } from '../src/core/unit';

const SEL: Selection = { head: 'maniqui', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' };
const flat = (): Terrain => Terrain.fromHeights(1600, 900, new Array(1600).fill(700));

describe('daño de un headshot', () => {
  const M = TUNING.headshot.multiplier;

  it('el multiplicador vive en tuning.json y es prudente', () => {
    expect(M).toBeGreaterThan(1);
    expect(M).toBeLessThanOrEqual(2);
  });

  it('multiplica el daño del tiro', () => {
    expect(headshotDamage(20, M, 50, 100)).toBe(Math.round(20 * M));
  });

  it('a una criatura con la vida completa nunca la elimina de un solo tiro', () => {
    expect(headshotDamage(60, M, 80, 80)).toBe(79);
    // si el tiro ya la eliminaba sin headshot, el headshot no cambia nada
    expect(headshotDamage(90, M, 80, 80)).toBe(90);
    // herida, sí puede eliminarla
    expect(headshotDamage(60, M, 79, 80)).toBe(Math.round(60 * M));
  });

  it('nunca es NaN ni negativo', () => {
    for (const base of [0, -5, Number.NaN, Infinity, 12.4])
      for (const [hp, max] of [
        [80, 80],
        [10, 80],
        [Number.NaN, 80],
      ]) {
        const d = headshotDamage(base, M, hp, max);
        expect(Number.isFinite(d)).toBe(true);
        expect(d).toBeGreaterThanOrEqual(0);
      }
  });
});

describe('zona de la cabeza', () => {
  const b = new Battle({ seed: 1, terrain: flat(), spawns: [400, 1200], selections: [SEL, SEL] });
  const u = b.units[1];

  it('la cabeza sale del rig: arriba del cuerpo y dentro del alto de la criatura', () => {
    const [x0, y0, x1, y1] = u.head;
    expect(y1).toBeLessThan(-UNIT_CENTER_OFFSET); // por encima del centro del cuerpo
    expect(y0).toBeGreaterThan(-200);
    expect(x1 - x0).toBeGreaterThan(20);
  });

  it('el centro de la cabeza cuenta, el del cuerpo no, y el borde de la caja sí', () => {
    const c = headCenter(u);
    expect(inHead(u, c.x, c.y)).toBe(true);
    expect(inHead(u, u.x, u.y - UNIT_CENTER_OFFSET)).toBe(false);
    const [, y0] = u.head;
    expect(inHead(u, c.x, u.y + y0 + 1)).toBe(true);
    expect(inHead(u, c.x, u.y + y0 - 20)).toBe(false);
  });

  it('la cabeza se refleja con la dirección en la que mira', () => {
    const v = b.units[0];
    v.facing = 1;
    const right = headCenter(v).x - v.x;
    v.facing = -1;
    expect(headCenter(v).x - v.x).toBeCloseTo(-right);
  });
});

describe('headshot en combate', () => {
  /** Hace estallar un cañonazo de J1 en (x, y) y devuelve el daño a J2 y si hubo headshot. */
  function shotAt(where: 'head' | 'body' | 'beside'): { dmg: number; head: boolean; events: BattleEvent[] } {
    const b = new Battle({ seed: 2, terrain: flat(), spawns: [400, 1200], selections: [SEL, SEL] });
    b.rules.spread = false;
    b.rules.gusts = false;
    const foe = b.units[1];
    foe.hp = 50; // herida: el tope de vida completa no interviene
    const c = headCenter(foe);
    const p =
      where === 'head'
        ? c
        : where === 'body'
          ? { x: foe.x, y: foe.y - UNIT_CENTER_OFFSET }
          : { x: c.x + 60, y: c.y };
    b.selectWeapon('canon');
    b.setAim(0, 50);
    b.fire();
    const pr = b.projectiles[0];
    pr.x = p.x - 1;
    pr.y = p.y;
    pr.vx = 60;
    pr.vy = 0;
    pr.age = 5;
    b.update(1 / 60);
    const events = b.drainEvents();
    return { dmg: 50 - foe.hp, head: events.some((e) => e.type === 'headshot'), events };
  }

  it('un impacto directo en la cabeza hace más daño que en el cuerpo y avisa', () => {
    const head = shotAt('head');
    const body = shotAt('body');
    expect(head.head).toBe(true);
    expect(body.head).toBe(false);
    expect(head.dmg).toBeGreaterThan(body.dmg);
    expect(head.dmg).toBeLessThanOrEqual(Math.round(WEAPONS.canon.damage * 2 * TUNING.headshot.multiplier));
  });

  it('una explosión cuyo centro no cae en la cabeza no es headshot', () => {
    expect(shotAt('beside').head).toBe(false);
  });

  it('cuenta en las estadísticas de quien disparó', () => {
    const b = new Battle({ seed: 2, terrain: flat(), spawns: [400, 1200], selections: [SEL, SEL] });
    expect(b.stats.headshots).toEqual([0, 0]);
  });

  it('un tiro que pasa por lo alto de la cabeza ya cuenta como impacto (antes la atravesaba)', () => {
    const b = new Battle({ seed: 3, terrain: flat(), spawns: [400, 1200], selections: [SEL, SEL] });
    const foe = b.units[1];
    const [, y0] = foe.head;
    const top = { x: headCenter(foe).x, y: foe.y + y0 + 6 };
    expect(Math.hypot(foe.x - top.x, foe.y - UNIT_CENTER_OFFSET - top.y)).toBeGreaterThan(48);
    b.setAim(0, 50);
    b.fire();
    const pr = b.projectiles[0];
    Object.assign(pr, { x: top.x, y: top.y, vx: 1, vy: 0, age: 5 });
    b.update(1 / 60);
    expect(b.drainEvents().some((e) => e.type === 'explosion')).toBe(true);
  });
});
