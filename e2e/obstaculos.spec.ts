import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { core, mutateCore, openBattle, sceneValue } from './helpers';

/**
 * Obstáculos de cada mapa: se dibujan (los duros en su propia capa), una explosión sobre un obstáculo duro no lo borra y
 * se guarda la captura del mapa entero.
 */
const MAPS = ['vertedero', 'cementerio', 'fabrica'];

for (const [index, map] of MAPS.entries()) {
  test(`obstáculos de ${map}`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openBattle(page, info.project.name !== 'pc', index);
    expect(await sceneValue<string>(page, 'Battle', '(s) => s.map.id')).toBe(map);
    expect(await sceneValue<boolean>(page, 'Battle', `(s) => s.textures.exists('hard-canvas')`)).toBe(true);

    // un bloque duro: buscar su primer píxel y hacer estallar una bazuca encima
    const spot = await core<{ x: number; y: number } | null>(
      page,
      `(c) => { const t = c.terrain; for (let x = 0; x < t.width; x++) for (let y = 300; y < 760; y++) if (t.isHard(x, y)) return { x: x + 6, y: y + 10 }; return null; }`,
    );
    expect(spot).not.toBeNull();
    const boom = `{ name: 'prueba', kind: 'projectile', icon: 'wicon_cannon', damage: 0, radius: 60, crater: 50, windFactor: 0, knockback: 0 }`;
    await mutateCore(page, `(c) => c.explode(${spot!.x}, ${spot!.y}, 'bazuca', ${boom}, -1, 0, 0, 0, 1)`);
    expect(
      await core<boolean>(page, `(c) => c.terrain.isSolid(${spot!.x}, ${spot!.y})`),
      'lo duro sigue',
    ).toBe(true);

    await page.waitForTimeout(600);
    mkdirSync('docs/capturas/obstaculos', { recursive: true });
    await page.screenshot({ path: `docs/capturas/obstaculos/${info.project.name}-${map}.png` });
    expect(errors).toEqual([]);
  });
}
