import { expect, test, type Page } from '@playwright/test';
import { core, mutateCore, openBattle, toPage } from './helpers';

/**
 * Salto: responde al primer toque (o tecla), salta una sola vez aunque se mantenga apretado, gasta el tiempo de un salto
 * y la criatura vuelve al suelo.
 */
interface State {
  y: number;
  grounded: boolean;
  moveLeft: number;
}
const state = (page: Page) =>
  core<State>(page, '(c) => ({ y: c.current.y, grounded: c.current.grounded, moveLeft: c.clock.moveLeft })');

/** Centro del control de salto del HUD (botón "^" o, con joystick, su zona), en coordenadas de diseño. */
const jumpControl = (page: Page) =>
  page.evaluate(() => {
    const hud = (
      window as unknown as {
        __game: { scene: { getScene(k: string): { jumpTarget(): { x: number; y: number } } } };
      }
    ).__game.scene.getScene('Hud');
    return hud.jumpTarget();
  });

test('el salto responde al primer toque y no se repite solo', async ({ page }, info) => {
  test.setTimeout(180_000);
  const touch = info.project.name !== 'pc';
  await openBattle(page, touch);
  // tiempo de sobra y la criatura en suelo plano
  await mutateCore(page, '(c) => { c.clock.moveLeft = 6; c.clock.timeLeft = 120; }');
  const before = await state(page);
  expect(before.grounded).toBe(true);

  if (touch) {
    const t = await jumpControl(page);
    const p = await toPage(page, t.x, t.y);
    // mantiene el dedo apoyado 1.5 s: salta una vez al tocar y no vuelve a saltar al aterrizar
    if (page.context().browser()?.browserType().name() === 'webkit') {
      // Playwright no puede mantener un toque en WebKit: el puntero apretado hace lo mismo para Phaser
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
      await page.waitForTimeout(1500);
      await page.mouse.up();
    } else {
      const cdp = await page.context().newCDPSession(page);
      const pt = [{ x: p.x, y: p.y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
      await page.waitForTimeout(1500);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  } else {
    await page.keyboard.down('j');
    await page.waitForTimeout(1500);
    await page.keyboard.up('j');
  }
  await expect.poll(async () => (await state(page)).grounded, { timeout: 10_000 }).toBe(true);
  const after = await state(page);
  expect(before.moveLeft - after.moveLeft, 'un solo salto (1 s de caminar)').toBeCloseTo(1, 1);
});

test('el salto empieza en el mismo cuadro del toque', async ({ page }, info) => {
  test.skip(info.project.name === 'pc', 'táctil');
  test.setTimeout(180_000);
  await openBattle(page, true);
  await mutateCore(page, '(c) => { c.clock.moveLeft = 6; c.clock.timeLeft = 120; }');
  const t = await jumpControl(page);
  const p = await toPage(page, t.x, t.y);
  await page.touchscreen.tap(p.x, p.y);
  // a los pocos cuadros ya está en el aire (no espera a soltar)
  await expect
    .poll(async () => (await state(page)).grounded, { timeout: 3_000, intervals: [16] })
    .toBe(false);
});
