import { describe, expect, it } from 'vitest';
import { MUZZLE_DISTANCE, liftAngle } from '../src/core/aim';
import { launchVelocity, simulateTrajectory } from '../src/core/ballistics';
import { Battle } from '../src/core/battle';
import { MAPS, WEAPONS, WORLD, type MapDef } from '../src/core/data';
import { buildTerrain } from '../src/core/maps';
import type { Selection } from '../src/core/stats';
import type { Terrain } from '../src/core/terrain';
import {
  UNIT_CENTER_OFFSET,
  UNIT_RADIUS,
  createUnit,
  halfBounds,
  jumpUnit,
  stepUnit,
  type Unit,
} from '../src/core/unit';
import type { HazardDef } from '../src/core/world';
import { loadMapArts } from './helpers/mapArt';

/**
 * Obstáculos de los tres mapas: las dos mitades iguales, variedad (duros, destructibles, hoyos), duros que se pueden
 * saltar, salidas que no quedan encerradas y ningún lugar alcanzable donde el rival no pueda acertar (desde su salida o desde su lugar más cercano a la línea).
 */
const SEL: Selection = { head: 'maniqui', torso: 'maniqui', arms: 'maniqui', legs: 'maniqui' };
const SOLIDS = new Set(['wall', 'scrap', 'bridge', 'ramp']);
const DT = 1 / 60;
/** Lo más alto que puede medir un obstáculo indestructible para poder saltarlo (el salto sube unos 98 px). */
const MAX_HARD_HEIGHT = 75;

async function battleOn(m: MapDef): Promise<Battle> {
  const arts = await loadMapArts();
  return new Battle({
    seed: 1,
    terrain: buildTerrain(m, WORLD, arts[m.id]),
    spawns: m.spawns,
    midline: m.midline,
    selections: [SEL, SEL],
  });
}

interface Spot {
  x: number;
  y: number;
}

/** Una criatura de prueba parada en (x, y), limitada a su mitad. */
function probe(b: Battle, side: -1 | 1, at: Spot): Unit {
  const u = createUnit(side < 0 ? 0 : 1, SEL, at.x, at.y);
  u.side = side;
  const hb = halfBounds(side, b.midline, b.terrain.width);
  u.minX = hb.min;
  u.maxX = hb.max;
  return u;
}

/** Deja caer a la criatura hasta que apoye (o null si se pierde). */
function settle(u: Unit, t: Terrain, dir: -1 | 0 | 1): Spot | null {
  for (let i = 0; i < 240; i++) {
    const r = stepUnit(u, t, DT, u.grounded ? 0 : dir === 0 ? 0 : 0);
    if (r.fellOut || !u.alive) return null;
    if (u.grounded) return { x: u.x, y: u.y };
  }
  return null;
}

/** Lugares a los que se llega caminando y saltando desde `start` (búsqueda en anchura con la física real). */
function reachable(b: Battle, side: -1 | 1, start: Spot): Spot[] {
  const t = b.terrain;
  const key = (s: Spot) => `${Math.round(s.x / 8)}:${Math.round(s.y / 8)}`;
  const seen = new Map<string, Spot>([[key(start), start]]);
  const queue = [start];
  while (queue.length > 0 && seen.size < 400) {
    const s = queue.shift()!;
    for (const dir of [-1, 1] as const) {
      // caminar un tramo corto
      const w = probe(b, side, s);
      for (let i = 0; i < 21 && w.grounded; i++) stepUnit(w, t, DT, dir);
      const walked = w.grounded ? { x: w.x, y: w.y } : settle(w, t, 0);
      // saltar hacia ese lado
      const j = probe(b, side, s);
      j.facing = dir;
      jumpUnit(j);
      const jumped = settle(j, t, dir);
      for (const n of [walked, jumped]) {
        if (!n) continue;
        const k = key(n);
        if (!seen.has(k)) {
          seen.set(k, n);
          queue.push(n);
        }
      }
    }
  }
  return [...seen.values()];
}

/** Puntos de impacto en el terreno del cañón y del mortero disparados desde `from` hacia el otro lado. */
function impacts(t: Terrain, from: Spot, toward: 1 | -1): { x: number; y: number; reach: number }[] {
  const out: { x: number; y: number; reach: number }[] = [];
  for (const id of ['canon', 'mortero']) {
    const w = WEAPONS[id];
    for (let e = -20; e <= 88; e += 3) {
      const raw = toward > 0 ? e : 180 - e;
      const angle = w.minAngle !== undefined ? liftAngle(raw, w.minAngle) : raw;
      const rad = (angle * Math.PI) / 180;
      const m = {
        x: from.x + Math.cos(rad) * MUZZLE_DISTANCE,
        y: from.y - UNIT_CENTER_OFFSET - 10 - Math.sin(rad) * MUZZLE_DISTANCE,
      };
      for (let p = 15; p <= 100; p += 5) {
        const sim = simulateTrajectory(m, launchVelocity(angle, p), 0, t, {
          windFactor: w.windFactor,
          arcOverCover: w.arcOverCover,
        });
        if (sim.hit.type === 'terrain')
          out.push({ x: sim.hit.x, y: sim.hit.y, reach: w.radius + UNIT_RADIUS * 0.5 });
      }
    }
  }
  return out;
}

function mirrored(a: HazardDef, b: HazardDef, mid: number): boolean {
  if (a.type !== b.type) return false;
  const ax = (a as { x?: number }).x;
  const bx = (b as { x?: number }).x;
  const w = (a as { w?: number }).w ?? 0;
  if (typeof ax !== 'number' || typeof bx !== 'number') return true;
  return Math.abs(2 * mid - ax - w - bx) < 1;
}

describe.each(MAPS.map((m) => [m.id, m] as const))('obstáculos de %s', (_, m) => {
  const list = () => {
    // la lista ya expandida (con las copias en espejo) es la que usa la partida
    const t = buildTerrain(
      {
        ...m,
        terrain: { ...m.terrain, kind: 'procedural', seed: 1, base: 600, amp: 10 } as MapDef['terrain'],
      },
      WORLD,
    );
    return t.hazards;
  };

  it('las dos mitades tienen los mismos obstáculos, reflejados', () => {
    const hz = list().filter((h) => 'x' in h && typeof (h as { x?: number }).x === 'number');
    for (const h of hz) {
      const w = (h as { w?: number }).w ?? 0;
      const x = (h as { x: number }).x;
      const centered = Math.abs(x + w / 2 - m.midline) < 1;
      expect(centered || hz.some((o) => o !== h && mirrored(h, o, m.midline)), `${h.type} en ${x}`).toBe(
        true,
      );
    }
  });

  it('tiene obstáculos duros y destructibles, de al menos tres tipos', () => {
    const hz = list();
    const solids = hz.filter((h) => SOLIDS.has(h.type)) as (HazardDef & { hard?: boolean })[];
    expect(solids.some((h) => h.hard)).toBe(true);
    expect(solids.some((h) => !h.hard)).toBe(true);
    const kinds = new Set(
      hz
        .filter((h) => SOLIDS.has(h.type) || h.type === 'pit' || h.type === 'barrel')
        .map((h) => (h.type === 'wall' && (h as { hard?: boolean }).hard ? 'hard-wall' : h.type)),
    );
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });

  it('los obstáculos duros se pueden saltar', () => {
    for (const h of list())
      if ((h.type === 'wall' || h.type === 'ramp') && h.hard)
        expect(h.h, `${h.type} en ${h.x}`).toBeLessThanOrEqual(MAX_HARD_HEIGHT);
  });

  it.each([0, 1])(
    'desde la salida %i se recorre buena parte de la mitad y siempre se puede volver',
    async (i) => {
      const b = await battleOn(m);
      const side = i === 0 ? -1 : 1;
      const u = b.units.find((x) => x.side === side)!;
      const start = { x: u.x, y: u.y };
      const spots = reachable(b, side, start);
      const xs = spots.map((s) => s.x);
      const hb = halfBounds(side, b.midline, b.terrain.width);
      expect(Math.max(...xs) - Math.min(...xs), 'recorrido').toBeGreaterThan((hb.max - hb.min) * 0.55);
      // ningún lugar es una trampa: desde cada uno se vuelve cerca de la salida
      for (const s of spots.filter((_, k) => k % 3 === 0)) {
        const back = reachable(b, side, s);
        expect(
          back.some((q) => Math.abs(q.x - start.x) < 40),
          `desde x=${Math.round(s.x)} se vuelve a la salida`,
        ).toBe(true);
      }
    },
    120_000,
  );

  it.each([0, 1])(
    'ningún lugar de la mitad %i queda fuera del alcance del rival',
    async (i) => {
      const b = await battleOn(m);
      const side = i === 0 ? -1 : 1;
      const me = b.units.find((x) => x.side === side)!;
      const foe = b.units.find((x) => x.side !== side)!;
      const spots = reachable(b, side, { x: me.x, y: me.y });
      // el rival dispara desde su salida y desde su lugar más cercano a la línea central
      const foeSpots = reachable(b, foe.side, { x: foe.x, y: foe.y });
      const inner = foeSpots.reduce((p, c) =>
        Math.abs(c.x - b.midline) < Math.abs(p.x - b.midline) ? c : p,
      );
      const toward = side < 0 ? -1 : 1;
      const hits = [
        ...impacts(b.terrain, { x: foe.x, y: foe.y }, toward),
        ...impacts(b.terrain, inner, toward),
      ];
      for (const s of spots) {
        const cy = s.y - UNIT_CENTER_OFFSET;
        expect(
          hits.some((h) => Math.hypot(h.x - s.x, h.y - cy) <= h.reach),
          `x=${Math.round(s.x)} y=${Math.round(s.y)} alcanzable`,
        ).toBe(true);
      }
    },
    120_000,
  );
});

describe('cada mapa tiene su carácter', () => {
  it('entre los tres mapas hay hoyos y rampas', () => {
    const all = MAPS.flatMap((m) => m.hazards ?? []).map((h) => h.type);
    expect(all).toContain('pit');
    expect(all).toContain('ramp');
  });

  it('los tres usan materiales distintos', () => {
    const styles = MAPS.map((m) =>
      [...new Set((m.hazards ?? []).map((h) => (h as { style?: string }).style).filter(Boolean))]
        .sort()
        .join(','),
    );
    expect(new Set(styles).size).toBe(3);
  });
});
