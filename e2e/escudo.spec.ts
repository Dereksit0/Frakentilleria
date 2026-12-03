import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { core, mutateCore, openBattle, sceneValue, tap } from './helpers';

/**
 * Escudo: un ítem de un solo uso por jugador, desde el turno 3. Antes dice desde cuándo y está desactivado; en su turno
 * se toca, protege y el botón desaparece.
 */
interface ShieldBtn {
  visible: boolean;
  enabled: boolean;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const btn = (page: Page) =>
  sceneValue<ShieldBtn>(
    page,
    'Hud',
    `(s) => { const b = s.shieldBtn; return { visible: b.visible, enabled: b.enabled, label: b.label.text,
      x: b.x, y: b.y, w: b.w, h: b.h }; }`,
  );
const nextTurn = async (page: Page) => {
  const t = await core<number>(page, '(c) => c.turn.turnNumber');
  await mutateCore(page, '(c) => c.forceEndTurn()');
  await expect.poll(() => core<number>(page, '(c) => c.turn.turnNumber')).toBe(t + 1);
  await expect.poll(() => core<string>(page, '(c) => c.clock.phase')).toBe('aim');
};

test('el escudo se usa una vez por partida desde el turno 3', async ({ page }, info) => {
  test.setTimeout(180_000);
  const touch = info.project.name !== 'pc';
  await openBattle(page, touch);
  let b = await btn(page);
  expect(b.visible).toBe(true);
  expect(b.enabled).toBe(false);
  expect(b.label).toBe('Escudo · turno 3');

  await nextTurn(page);
  await nextTurn(page);
  await expect.poll(async () => (await btn(page)).enabled).toBe(true);
  b = await btn(page);
  expect(b.label).toBe('Escudo ×1');
  mkdirSync('docs/capturas/escudo', { recursive: true });
  await page.screenshot({ path: `docs/capturas/escudo/${info.project.name}-disponible.png` });

  await tap(page, b.x + b.w / 2, b.y + b.h / 2, touch);
  await expect.poll(() => core<number>(page, '(c) => c.current.shield')).toBe(0.5);
  await expect.poll(async () => (await btn(page)).visible).toBe(false);

  // el turno siguiente es de J2: su escudo sigue disponible
  await nextTurn(page);
  await expect.poll(async () => (await btn(page)).visible).toBe(true);
  expect((await btn(page)).label).toBe('Escudo ×1');
});
