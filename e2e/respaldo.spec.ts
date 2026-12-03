import { expect, test } from '@playwright/test';
import { core, mutateCore, openBattle } from './helpers';

/**
 * Respaldo de dibujo: si se pierde el contexto WebGL y no vuelve, aparece un mensaje claro con "Reintentar" (nunca una
 * pantalla negra), queda registrado, y tras dos pérdidas el siguiente arranque dibuja con Canvas.
 */
test('perder WebGL muestra Reintentar y, tras dos pérdidas, el juego arranca con Canvas', async ({
  page,
}, info) => {
  test.setTimeout(180_000);
  await openBattle(page, info.project.name !== 'pc');
  const isWebgl = await page.evaluate(
    () =>
      (window as unknown as { __game: { config: { renderType: number } } }).__game.config.renderType === 2,
  );
  test.skip(!isWebgl, 'este navegador ya dibuja con Canvas');

  const lose = () =>
    page.evaluate(() => {
      const c = document.querySelector('#game canvas') as HTMLCanvasElement;
      const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    });
  await lose();
  const retry = page.getByRole('button', { name: 'Reintentar' });
  await expect(retry).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('alert')).toContainText('memoria');

  // segunda pérdida en otro arranque: el siguiente arranque usa Canvas
  await retry.click();
  await page.waitForFunction(() => !!(window as unknown as { __game?: unknown }).__game, undefined, {
    timeout: 60_000,
  });
  await page.waitForTimeout(2000);
  await lose();
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await page.waitForFunction(() => !!(window as unknown as { __game?: unknown }).__game, undefined, {
    timeout: 60_000,
  });
  const renderType = await page.evaluate(
    () => (window as unknown as { __game: { config: { renderType: number } } }).__game.config.renderType,
  );
  expect(renderType, 'Phaser.CANVAS').toBe(1);
});

test('con Canvas (tras pérdidas de WebGL) el combate se juega igual', async ({ page }, info) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('frankentilleria.glLost', '2'));
  await openBattle(page, info.project.name !== 'pc');
  const renderType = await page.evaluate(
    () => (window as unknown as { __game: { config: { renderType: number } } }).__game.config.renderType,
  );
  expect(renderType, 'Phaser.CANVAS').toBe(1);
  const turn = await core<number>(page, '(c) => c.turn.turnNumber');
  await mutateCore(page, '(c) => { c.setAim(c.current.side < 0 ? 50 : 130, 60); c.fire(); }');
  await expect
    .poll(() => core<number>(page, '(c) => c.turn.turnNumber'), { timeout: 60_000 })
    .toBeGreaterThan(turn);
  expect(errors).toEqual([]);
});
