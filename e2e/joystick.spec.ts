import { mkdirSync } from 'node:fs';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { core, mutateCore, openBattle, sceneValue, toPage } from './helpers';

/**
 * Joystick táctil: caminar a los dos lados, saltar empujando arriba (una sola vez aunque se mantenga), disparar, y que
 * al soltar no quede ningún toque pegado. En Android además se prueba con dos dedos: caminar y tocar ¡Fuego! a la vez.
 */
interface Joy {
  cx: number;
  cy: number;
  r: number;
}
const joy = (page: Page) =>
  sceneValue<Joy | null>(
    page,
    'Hud',
    '(s) => s.joystick ? { cx: s.joystick.cx, cy: s.joystick.cy, r: s.joystick.radius } : null',
  );
const unit = (page: Page) =>
  core<{ x: number; grounded: boolean; moveLeft: number; dir: number }>(
    page,
    '(c) => ({ x: c.current.x, grounded: c.current.grounded, moveLeft: c.clock.moveLeft, dir: 0 })',
  );
const hudDir = (page: Page) => sceneValue<number>(page, 'Hud', '(s) => s.moveDir');

/** Un dedo que se apoya, se mueve y se suelta (CDP en Chromium; el puntero en WebKit, que no permite mantener toques). */
class Finger {
  private cdp: CDPSession | null = null;
  constructor(
    private readonly page: Page,
    private readonly id: number,
  ) {}
  private webkit() {
    return this.page.context().browser()?.browserType().name() === 'webkit';
  }
  async down(x: number, y: number) {
    const p = await toPage(this.page, x, y);
    if (this.webkit()) {
      await this.page.mouse.move(p.x, p.y);
      await this.page.mouse.down();
      return;
    }
    this.cdp ??= await this.page.context().newCDPSession(this.page);
    await this.cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: p.x, y: p.y, id: this.id }],
    });
  }
  async move(x: number, y: number) {
    const p = await toPage(this.page, x, y);
    if (this.webkit()) return this.page.mouse.move(p.x, p.y, { steps: 4 });
    await this.cdp!.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: p.x, y: p.y, id: this.id }],
    });
  }
  async up() {
    if (this.webkit()) return this.page.mouse.up();
    await this.cdp!.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

test('el joystick camina, salta y no deja toques pegados', async ({ page }, info) => {
  test.setTimeout(240_000);
  const touch = info.project.name !== 'pc';
  await openBattle(page, touch);
  const j = await joy(page);
  if (!touch) {
    expect(j, 'en PC (sin pantalla táctil) no hay joystick').toBeNull();
    return;
  }
  expect(j).not.toBeNull();
  await page.waitForTimeout(1500);
  await mutateCore(page, '(c) => { c.clock.moveLeft = 30; c.clock.timeLeft = 120; }');
  mkdirSync('docs/capturas/joystick', { recursive: true });

  // caminar a la derecha
  const f = new Finger(page, 1);
  const x0 = (await unit(page)).x;
  await f.down(j!.cx, j!.cy);
  await f.move(j!.cx + j!.r * 0.9, j!.cy);
  await expect.poll(() => hudDir(page)).toBe(1);
  await page.screenshot({ path: `docs/capturas/joystick/${info.project.name}-caminando.png` });
  await page.waitForTimeout(1200);
  await f.up();
  await expect.poll(() => hudDir(page), { message: 'al soltar queda quieto' }).toBe(0);
  const x1 = (await unit(page)).x;
  expect(x1).toBeGreaterThan(x0 + 10);
  await page.waitForTimeout(800);
  expect(Math.abs((await unit(page)).x - x1), 'nada quedó pegado').toBeLessThan(2);

  // caminar a la izquierda
  await f.down(j!.cx, j!.cy);
  await f.move(j!.cx - j!.r * 0.9, j!.cy);
  await page.waitForTimeout(1200);
  await f.up();
  expect((await unit(page)).x).toBeLessThan(x1 - 10);

  // saltar: empujar arriba y mantener; un solo salto (1 s de caminar)
  await expect.poll(async () => (await unit(page)).grounded).toBe(true);
  const before = (await unit(page)).moveLeft;
  await f.down(j!.cx, j!.cy);
  await f.move(j!.cx, j!.cy - j!.r);
  await expect.poll(async () => (await unit(page)).grounded, { timeout: 3000, intervals: [30] }).toBe(false);
  await page.waitForTimeout(2000);
  await f.up();
  await expect.poll(async () => (await unit(page)).grounded, { timeout: 10_000 }).toBe(true);
  expect(before - (await unit(page)).moveLeft).toBeCloseTo(1, 1);

  // dos dedos (solo Chromium): uno camina y el otro toca ¡Fuego!
  if (page.context().browser()?.browserType().name() !== 'webkit') {
    const cdp = await page.context().newCDPSession(page);
    const a = await toPage(page, j!.cx + j!.r * 0.9, j!.cy);
    const fire = await sceneValue<{ x: number; y: number; w: number; h: number }>(
      page,
      'Hud',
      '(s) => ({ x: s.fireBtn.x, y: s.fireBtn.y, w: s.fireBtn.w, h: s.fireBtn.h })',
    );
    const b = await toPage(page, fire.x + fire.w / 2, fire.y + fire.h / 2);
    const turn = await core<number>(page, '(c) => c.turn.turnNumber');
    const c0 = await toPage(page, j!.cx, j!.cy);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...c0, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...a, id: 1 }] });
    await expect.poll(() => hudDir(page)).toBe(1);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { ...a, id: 1 },
        { ...b, id: 2 },
      ],
    });
    // en CDP, touchEnd lleva los dedos que se levantan: se levanta el de ¡Fuego! y el del joystick sigue apoyado
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...b, id: 2 }] });
    await expect
      .poll(() => core<string>(page, '(c) => c.clock.phase'), { message: 'disparó con el otro dedo' })
      .toBe('retreat');
    expect(await hudDir(page), 'el dedo del joystick sigue caminando').toBe(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...a, id: 1 }] });
    await expect.poll(() => hudDir(page)).toBe(0);
    await expect
      .poll(() => core<number>(page, '(c) => c.turn.turnNumber'), { timeout: 60_000 })
      .toBeGreaterThan(turn);
  } else {
    // disparar con un toque
    await mutateCore(page, '(c) => c.fire()');
    await expect.poll(() => core<string>(page, '(c) => c.clock.phase')).toBe('retreat');
  }
});
