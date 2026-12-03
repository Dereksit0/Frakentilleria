import { describe, expect, it } from 'vitest';
import { expandHazards } from '../src/core/maps';
import { Terrain } from '../src/core/terrain';
import type { HazardDef } from '../src/core/world';

describe('terreno duro (obstáculos indestructibles)', () => {
  it('una explosión no borra los píxeles duros, sí los normales', () => {
    const t = Terrain.fromHeights(400, 400, new Array(400).fill(300));
    t.fillRect(100, 200, 140, 300, true); // bloque duro
    t.fillRect(200, 200, 240, 300); // bloque normal
    const hardBefore = (() => {
      let n = 0;
      for (let y = 200; y < 300; y++) for (let x = 100; x < 140; x++) if (t.isSolid(x, y)) n++;
      return n;
    })();
    t.carveCircle(120, 250, 60);
    t.carveCircle(220, 250, 60);
    let hard = 0;
    for (let y = 200; y < 300; y++) for (let x = 100; x < 140; x++) if (t.isSolid(x, y)) hard++;
    expect(hard).toBe(hardBefore);
    expect(t.isSolid(220, 250)).toBe(false);
    expect(t.isHard(120, 250)).toBe(true);
    expect(t.isHard(220, 280)).toBe(false);
  });

  it('el clon conserva lo duro', () => {
    const t = Terrain.fromHeights(100, 100, new Array(100).fill(80));
    t.fillRect(10, 40, 20, 80, true);
    const c = t.clone();
    c.carveCircle(15, 60, 30);
    expect(c.isSolid(15, 60)).toBe(true);
  });

  it('cavar un hoyo quita terreno normal pero respeta lo duro', () => {
    const t = Terrain.fromHeights(200, 200, new Array(200).fill(100));
    t.fillRect(90, 100, 110, 200, true);
    t.carveEllipse(100, 100, 60, 40);
    expect(t.isSolid(60, 120)).toBe(false);
    expect(t.isSolid(100, 120)).toBe(true);
  });
});

describe('obstáculos en espejo', () => {
  const mid = 800;
  it('"mirror" agrega la copia reflejada en la otra mitad', () => {
    const list: HazardDef[] = [
      { type: 'wall', x: 600, w: 50, h: 60, hard: true, mirror: true },
      { type: 'ramp', x: 400, w: 120, h: 50, dir: 1, mirror: true },
      { type: 'pit', x: 300, w: 100, depth: 40, mirror: true },
      { type: 'conveyor', x: 500, w: 100, speed: 60, mirror: true },
      { type: 'fan', x: 560, w: 100, y0: 300, y1: 600, wind: 3, mirror: true },
      { type: 'barrel', x: 640, mirror: true },
      { type: 'spring', x: 755, w: 90, power: 600 },
    ];
    const out = expandHazards(list, mid);
    expect(out).toHaveLength(list.length * 2 - 1);
    const of = (type: string) => out.filter((h) => h.type === type);
    expect(of('wall').map((h) => (h as { x: number }).x)).toEqual([600, 950]);
    expect(of('ramp').map((h) => (h as { dir: number }).dir)).toEqual([1, -1]);
    expect(of('ramp').map((h) => (h as { x: number }).x)).toEqual([400, 1080]);
    expect(of('pit').map((h) => (h as { x: number }).x)).toEqual([300, 1200]);
    expect(of('conveyor').map((h) => (h as { speed: number }).speed)).toEqual([60, -60]);
    expect(of('fan').map((h) => (h as { wind: number }).wind)).toEqual([3, -3]);
    expect(of('barrel').map((h) => (h as { x: number }).x)).toEqual([640, 960]);
    for (const h of out) expect((h as { mirror?: boolean }).mirror).toBeUndefined();
  });
});
