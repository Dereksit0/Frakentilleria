import { describe, expect, it } from 'vitest';
import type { HazardDef } from '../src/core/world';
import { obstacleColor, obstacleTop, styleAt } from '../src/ui/model/obstacleLook';

describe('aspecto de los obstáculos', () => {
  const hz: HazardDef[] = [
    { type: 'wall', x: 100, w: 40, h: 50, hard: true, style: 'stone' },
    { type: 'scrap', x: 300, w: 80, h: 50, style: 'bones' },
    { type: 'wall', x: 500, w: 40, h: 50, hard: true },
  ];

  it('cada columna toma el material del obstáculo que la cubre', () => {
    expect(styleAt(hz, 120)).toBe('stone');
    expect(styleAt(hz, 340)).toBe('bones');
    expect(styleAt(hz, 520)).toBe('steel'); // duro sin material: acero
    expect(styleAt(hz, 900)).toBe('scrap');
  });

  it('los bordes van con tinta y el cuerpo con el color del material', () => {
    expect(obstacleColor('stone', 10, 10, 'top')).toEqual([15, 14, 21]);
    expect(obstacleColor('stone', 10, 10, 'side')).toEqual([15, 14, 21]);
    expect(obstacleColor('stone', 10, 10, 'none')).not.toEqual([15, 14, 21]);
  });

  it('los materiales duros y destructibles se distinguen', () => {
    const body = (s: Parameters<typeof obstacleColor>[0]) => obstacleColor(s, 7, 7, 'none').join(',');
    expect(
      new Set(['scrap', 'earth', 'bones', 'toys', 'concrete', 'stone', 'steel'].map((s) => body(s as never)))
        .size,
    ).toBe(7);
    expect(obstacleTop('concrete')).not.toBeNull();
  });
});
