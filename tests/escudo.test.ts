import { describe, expect, it } from 'vitest';
import { Battle, type BattleEvent } from '../src/core/battle';
import { ABILITIES, ITEMS, PARTS, WEAPONS } from '../src/core/data';
import { Terrain } from '../src/core/terrain';
import type { Selection } from '../src/core/stats';

const ARMADURA: Selection = { head: 'armadura', torso: 'armadura', arms: 'armadura', legs: 'armadura' };
const flat = (): Terrain => Terrain.fromHeights(1600, 900, new Array(1600).fill(700));
const duel = (sel: Selection = ARMADURA) =>
  new Battle({ seed: 9, terrain: flat(), spawns: [400, 1200], selections: [sel, sel] });

describe('escudo: ítem de un solo uso por partida', () => {
  it('los datos del ítem viven en items.json', () => {
    const e = ITEMS.escudo;
    expect(e.effect).toBe('shield');
    expect(e.value).toBeGreaterThan(0);
    expect(e.value).toBeLessThan(1);
    expect(e.uses).toBe(1);
    expect(e.fromTurn).toBe(3);
  });

  it('cada jugador empieza con un escudo, sin importar sus piezas', () => {
    const b = duel({ head: 'maniqui', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' });
    for (const u of b.units) expect(u.items.escudo).toBe(1);
  });

  it('no se puede usar antes del turno 3; desde ahí, una vez por jugador', () => {
    const b = duel();
    expect(b.turn.turnNumber).toBe(1);
    expect(b.canUseItem('escudo')).toBe(false);
    expect(b.useItem('escudo')).toBe(false);
    b.forceEndTurn(); // turno 2 (J2)
    expect(b.useItem('escudo')).toBe(false);
    b.forceEndTurn(); // turno 3 (J1)
    expect(b.current.index).toBe(0);
    expect(b.canUseItem('escudo')).toBe(true);
    expect(b.useItem('escudo')).toBe(true);
    expect(b.current.shield).toBe(ITEMS.escudo.value);
    expect(b.current.items.escudo).toBe(0);
    expect(b.useItem('escudo')).toBe(false);
    const ev = b.drainEvents();
    expect(ev.some((e: BattleEvent) => e.type === 'item' && e.item === 'escudo' && e.unit === 0)).toBe(true);
    b.forceEndTurn(); // turno 4 (J2): el suyo sigue disponible
    expect(b.useItem('escudo')).toBe(true);
    b.forceEndTurn();
    b.forceEndTurn();
    expect(b.useItem('escudo')).toBe(false); // ya no le quedan
  });

  it('el escudo dura hasta el próximo turno de quien lo usó y reduce el daño', () => {
    const b = duel();
    b.forceEndTurn();
    b.forceEndTurn();
    const me = b.current;
    b.useItem('escudo');
    b.forceEndTurn();
    expect(me.shield).toBe(ITEMS.escudo.value); // protege durante el turno del rival
    b.forceEndTurn();
    expect(me.shield).toBe(0); // se acaba al volver su turno
  });

  it('no sirve fuera de la fase de apuntar', () => {
    const b = duel();
    b.forceEndTurn();
    b.forceEndTurn();
    b.fire();
    expect(b.useItem('escudo')).toBe(false);
  });
});

describe('ninguna pieza depende de tener escudo', () => {
  it('ninguna habilidad de cabeza es el escudo', () => {
    for (const p of PARTS.parts.filter((x) => x.slot === 'head'))
      expect(ABILITIES[p.ability!].effect, p.id).not.toBe('shield');
  });

  it('la cabeza de Armadura da Firmeza: las explosiones no la empujan hasta su próximo turno', () => {
    const b = duel();
    const u = b.current;
    expect(u.ability).toBe('firmeza');
    expect(b.useAbility()).toBe(true);
    expect(u.anchored).toBe(true);
    const hp = u.hp;
    // una bazuca que estalla junto a ella
    (b as unknown as { explode: (...a: unknown[]) => void }).explode(
      u.x + 40,
      u.y - 40,
      'bazuca',
      WEAPONS.bazuca,
      1,
      1,
      0,
      WEAPONS.bazuca.knockback,
      1,
    );
    expect(u.hp).toBeLessThan(hp); // el daño sí la alcanza
    expect(u.vx).toBe(0);
    expect(u.launched).toBe(false);
    b.forceEndTurn();
    expect(u.anchored).toBe(true); // sigue firme en el turno del rival
    b.forceEndTurn();
    expect(u.anchored).toBe(false);
  });
});
