import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { core, mutateCore, openBattle, sceneValue } from './helpers';

/**
 * La línea de puntería turno tras turno: alterna jugadores y armas, pausa y reanuda, usa la habilidad y burla, y en cada
 * turno comprueba que la línea existe (comandos dibujados), es visible, opaca y está encima de las placas de nombre.
 */
interface LineState {
  commands: number;
  visible: boolean;
  alpha: number;
  depth: number;
  index: number;
}
const line = (page: Page) =>
  sceneValue<LineState>(
    page,
    'Battle',
    `(s) => ({ commands: s.aimG.commandBuffer.length, visible: s.aimG.visible, alpha: s.aimG.alpha,
      depth: s.aimG.depth, index: s.core.current.index })`,
  );

async function expectLine(page: Page, what: string): Promise<void> {
  await expect
    .poll(async () => (await line(page)).commands, { timeout: 15_000, message: `${what}: se dibuja` })
    .toBeGreaterThan(10);
  const l = await line(page);
  expect(l.visible, `${what}: visible`).toBe(true);
  expect(l.alpha, `${what}: opaca`).toBe(1);
  expect(l.depth, `${what}: encima de las placas`).toBeGreaterThan(62);
}

for (const [index, map] of ['vertedero', 'cementerio', 'fabrica'].entries()) {
  test(`la línea se ve en cada turno (${map})`, async ({ page }, info) => {
    test.setTimeout(300_000);
    const touch = info.project.name !== 'pc';
    await openBattle(page, touch, index);
    const weapons = ['canon', 'mortero', 'bazuca', 'granada', 'mazo', 'tesla', 'hielo', 'pocion'];
    for (let turn = 0; turn < 8; turn++) {
      await expect.poll(() => core<string>(page, '(c) => c.clock.phase'), { timeout: 30_000 }).toBe('aim');
      const who = await core<number>(page, '(c) => c.current.index');
      expect(who, 'se alternan los jugadores').toBe(turn % 2);
      await expectLine(page, `turno ${turn} al empezar`);

      // cambio de arma, ángulo y potencia
      const w = weapons[turn % weapons.length];
      await mutateCore(
        page,
        `(c) => { const u = c.current; u.weapons = ${JSON.stringify(weapons)}; u.ammo = {}; c.selectWeapon('${w}');
          c.setAim(u.side < 0 ? 35 + ${turn} * 4 : 145 - ${turn} * 4, 30 + ${turn} * 8); }`,
      );
      await expectLine(page, `turno ${turn} con ${w}`);

      if (turn % 3 === 0) {
        await sceneValue(page, 'Battle', '(s) => s.requestPause()');
        await page.waitForFunction(() =>
          (
            window as unknown as { __game: { scene: { isActive(k: string): boolean } } }
          ).__game.scene.isActive('Pause'),
        );
        await sceneValue(page, 'Pause', '(s) => s.resume()');
        await expectLine(page, `turno ${turn} tras pausar`);
      }
      if (turn % 3 === 1) {
        await sceneValue(page, 'Battle', '(s) => s.tauntCurrent()');
        await page.waitForTimeout(1300);
        await expectLine(page, `turno ${turn} tras burlar`);
      }
      if (turn % 3 === 2) {
        await sceneValue(page, 'Battle', '(s) => s.doAbility()');
        await page.waitForTimeout(600);
        await expect.poll(() => core<string>(page, '(c) => c.clock.phase'), { timeout: 10_000 }).toBe('aim');
        await expectLine(page, `turno ${turn} tras la habilidad`);
      }
      if (turn === 1) {
        mkdirSync('docs/capturas/linea', { recursive: true });
        await page.screenshot({ path: `docs/capturas/linea/${info.project.name}-${map}.png` });
      }

      // dispara (los dos siguen con vida) y la línea se borra mientras vuela
      await mutateCore(page, '(c) => { for (const u of c.units) u.hp = u.maxHp; c.fire(); }');
      await expect.poll(async () => (await line(page)).commands, { timeout: 10_000 }).toBe(0);
      await expect
        .poll(() => core<number>(page, '(c) => c.current.index'), { timeout: 60_000 })
        .toBe((turn + 1) % 2);
      await mutateCore(page, '(c) => { for (const u of c.units) u.hp = u.maxHp; }');
    }
  });
}
