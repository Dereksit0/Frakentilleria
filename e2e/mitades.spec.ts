import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { core, mutateCore, openBattle } from './helpers';

/**
 * Mitades del mapa: cada jugador intenta cruzar a la mitad del otro caminando y saltando con el teclado del juego.
 * Durante el intento se mide la x de la criatura en cada cuadro; nunca debe pasar su límite (línea central ± medio cuerpo).
 */
interface Probe {
  worst: number;
  bound: number;
  side: number;
  x: number;
}

/** Camina hacia la línea con la flecha apretada y luego salta contra ella cada 0.6 s sin soltarla; devuelve lo más lejos que llegó respecto a su límite. */
async function tryToCross(page: Page, key: 'ArrowRight' | 'ArrowLeft'): Promise<Probe> {
  await page.evaluate(() => {
    const w = window as unknown as {
      __game: { scene: { getScene(k: string): { core: { current: { x: number; side: number } } } } };
      __worst?: number;
      __probe?: number;
    };
    const s = w.__game.scene.getScene('Battle');
    w.__worst = -Infinity;
    const tick = () => {
      const u = s.core.current;
      w.__worst = Math.max(w.__worst ?? -Infinity, u.x * -u.side);
      w.__probe = requestAnimationFrame(tick);
    };
    w.__probe = requestAnimationFrame(tick);
  });
  await page.keyboard.down(key);
  await page.waitForTimeout(1500); // camina hasta la línea
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('j');
    await page.waitForTimeout(600);
  }
  await page.keyboard.up(key);
  await page.waitForTimeout(800); // aterriza
  return page.evaluate(() => {
    const w = window as unknown as {
      __game: {
        scene: {
          getScene(k: string): {
            core: { current: { x: number; side: number; minX: number; maxX: number } };
          };
        };
      };
      __worst: number;
      __probe: number;
    };
    cancelAnimationFrame(w.__probe);
    const u = w.__game.scene.getScene('Battle').core.current;
    // en la mitad izquierda lo peor es la x más grande; en la derecha, la más chica (se guarda como -x)
    return {
      worst: u.side < 0 ? w.__worst : -w.__worst,
      bound: u.side < 0 ? u.maxX : u.minX,
      side: u.side,
      x: u.x,
    };
  });
}

test('nadie cruza a la mitad del rival caminando ni saltando', async ({ page }, info) => {
  test.setTimeout(150_000);
  await openBattle(page, info.project.name !== 'pc');
  // tiempo de sobra para caminar hasta la línea: el reloj del turno y el de caminar no se acaban durante la prueba
  // y la criatura del turno a 20 px de su límite, parada en el suelo: así llega a empujar contra la línea aunque el mapa
  // tenga un obstáculo cerca del centro
  const give = `(c) => {
    c.clock.moveLeft = 60;
    c.clock.timeLeft = 120;
    const u = c.current;
    u.x = u.side < 0 ? u.maxX - 20 : u.minX + 20;
    u.y = c.terrain.surfaceY(u.x, 0);
  }`;
  await mutateCore(page, give);

  const j1 = await tryToCross(page, 'ArrowRight');
  expect(j1.side).toBe(-1);
  expect(j1.worst, 'J1 nunca pasa su límite').toBeLessThanOrEqual(j1.bound + 1e-6);
  expect(j1.worst, 'J1 llegó a empujar contra la línea').toBeGreaterThan(j1.bound - 2);
  mkdirSync('docs/capturas/mitades', { recursive: true });
  await page.screenshot({ path: `docs/capturas/mitades/${info.project.name}-j1-en-el-limite.png` });

  await mutateCore(page, `(c) => c.forceEndTurn()`);
  await page.waitForFunction(
    () =>
      (
        window as unknown as {
          __game: { scene: { getScene(k: string): { core: { current: { index: number } } } } };
        }
      ).__game.scene.getScene('Battle').core.current.index === 1,
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(1500); // el cartel del turno
  await mutateCore(page, give);
  const j2 = await tryToCross(page, 'ArrowLeft');
  expect(j2.side).toBe(1);
  expect(j2.worst, 'J2 nunca pasa su límite').toBeGreaterThanOrEqual(j2.bound - 1e-6);
  expect(j2.worst, 'J2 llegó a empujar contra la línea').toBeLessThan(j2.bound + 2);
  await page.screenshot({ path: `docs/capturas/mitades/${info.project.name}-j2-en-el-limite.png` });

  const gap = await core<number>(page, '(c) => Math.abs(c.units[1].x - c.units[0].x)');
  expect(gap).toBeGreaterThanOrEqual(52);
});
