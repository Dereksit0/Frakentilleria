import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  COSMETICS,
  Collection,
  rollChest,
  type MatchSummary,
  type StorageLike,
} from '../src/core/rewards';
import { Rng } from '../src/core/rng';

const memory = (): StorageLike & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
};
const broken: StorageLike = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};
const summary = (over: Partial<MatchSummary> = {}): MatchSummary => ({
  winner: 0,
  rounds: 9,
  damage: [40, 30],
  bestShot: [12, 10],
  hpLeft: [50, 0],
  maxHp: [88, 88],
  comeback: [false, false],
  deathCause: 'weapon',
  weaponsUsed: ['canon'],
  ...over,
});

describe('datos de cosméticos', () => {
  it('hay parches, sombreros y colores con ids y nombres únicos; ninguno cambia el combate', () => {
    const kinds = new Set(COSMETICS.items.map((i) => i.kind));
    for (const k of ['parche', 'sombrero', 'color']) expect(kinds.has(k as 'parche'), k).toBe(true);
    expect(new Set(COSMETICS.items.map((i) => i.id)).size).toBe(COSMETICS.items.length);
    expect(COSMETICS.items.length).toBeGreaterThanOrEqual(12);
    for (const i of COSMETICS.items) {
      expect(i.name).toBeTruthy();
      expect(Object.keys(i)).not.toContain('stats');
    }
  });
});

describe('cofre de remiendos', () => {
  it('gives an item you do not own yet, deterministically', () => {
    const a = rollChest(new Rng(5), [], false);
    const b = rollChest(new Rng(5), [], false);
    expect(a).toEqual(b);
    expect(a).toHaveLength(1);
    const owned = [a[0]];
    expect(rollChest(new Rng(5), owned, false)[0]).not.toBe(a[0]);
  });
  it('ganar abre un cofre más grande', () => {
    expect(rollChest(new Rng(1), [], true).length).toBeGreaterThan(rollChest(new Rng(1), [], false).length);
  });
  it('queda vacío cuando ya se juntó todo', () => {
    expect(
      rollChest(
        new Rng(1),
        COSMETICS.items.map((i) => i.id),
        true,
      ),
    ).toEqual([]);
  });
});

describe('almacenamiento de la colección', () => {
  it('se conserva entre instancias', () => {
    const st = memory();
    const c = new Collection(st);
    c.unlock(['parche-rayo']);
    expect(new Collection(st).owns('parche-rayo')).toBe(true);
  });

  it('aguanta el almacenamiento bloqueado (ventana privada): funciona en memoria', () => {
    const c = new Collection(broken);
    expect(() => c.unlock(['parche-rayo'])).not.toThrow();
    expect(c.owns('parche-rayo')).toBe(true);
  });

  it('aguanta datos corruptos', () => {
    const st = memory();
    st.setItem('frankentilleria.collection', '{not json');
    expect(new Collection(st).owned()).toEqual([]);
  });

  it('equips only owned items, one per kind', () => {
    const c = new Collection(memory());
    const hats = COSMETICS.items.filter((i) => i.kind === 'sombrero');
    expect(c.equip(hats[0].id)).toBe(false);
    c.unlock([hats[0].id, hats[1].id]);
    expect(c.equip(hats[0].id)).toBe(true);
    expect(c.equip(hats[1].id)).toBe(true);
    expect(c.equipped().sombrero).toBe(hats[1].id);
  });
});

describe('logros (las reglas están en tests/achievements.test.ts)', () => {
  it('hay exactamente 9, salen de los datos', () => {
    expect(ACHIEVEMENTS).toHaveLength(9);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(9);
  });

  it('recordMatch da los de fin de partida a través de la colección y nunca dos veces', () => {
    const c = new Collection(memory());
    const r1 = c.recordMatch(
      summary({ comeback: [true, false], hpLeft: [88, 0], maxHp: [88, 88], deathCause: 'acid' }),
      new Rng(1),
    );
    for (const id of ['remontada', 'sin-dano', 'muerte-acida']) expect(r1.achievements).toContain(id);
    expect(c.achievements()).toEqual(expect.arrayContaining(['remontada', 'sin-dano', 'muerte-acida']));
    const r2 = c.recordMatch(
      summary({ comeback: [true, false], hpLeft: [88, 0], maxHp: [88, 88], deathCause: 'acid' }),
      new Rng(2),
    );
    expect(r2.achievements).toEqual([]);
  });

  it('three accumulated wins unlock tres-victorias; draws do not count', () => {
    const c = new Collection(memory());
    let got: string[] = [];
    for (let i = 0; i < 2; i++)
      got = got.concat(c.recordMatch(summary({ winner: 0 }), new Rng(i)).achievements);
    c.recordMatch(summary({ winner: null }), new Rng(7));
    expect(got).not.toContain('tres-victorias');
    expect(c.recordMatch(summary({ winner: 1 }), new Rng(3)).achievements).toContain('tres-victorias');
  });

  it('los logros en vivo se dan una vez y aparecen como nuevos en esta partida', () => {
    const c = new Collection(memory());
    c.beginMatch();
    expect(c.checkLive({ damageDealt: 0, weaponsUsed: 1, acidRoundsSurvived: 0, headshots: 0 })).toEqual([]);
    expect(
      c.checkLive({ damageDealt: 5, weaponsUsed: 5, acidRoundsSurvived: 2, headshots: 0 }).sort(),
    ).toEqual(['arsenal', 'primer-golpe', 'superviviente']);
    expect(c.checkLive({ damageDealt: 9, weaponsUsed: 6, acidRoundsSurvived: 3, headshots: 0 })).toEqual([]);
    expect(c.matchNew().sort()).toEqual(['arsenal', 'primer-golpe', 'superviviente']);
    c.beginMatch();
    expect(c.matchNew()).toEqual([]);
  });

  it('coleccionista pide todos los cosméticos', () => {
    const c = new Collection(memory());
    c.unlock(COSMETICS.items.map((i) => i.id));
    expect(c.recordMatch(summary({ winner: null }), new Rng(1)).achievements).toContain('coleccionista');
  });

  it('cada partida abre un cofre y los objetos nuevos pasan a ser tuyos', () => {
    const c = new Collection(memory());
    const r = c.recordMatch(summary(), new Rng(3));
    expect(r.chest.length).toBeGreaterThan(0);
    for (const id of r.chest) expect(c.owns(id)).toBe(true);
  });
});
