import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { core, openBattle, sceneValue, tap } from './helpers';

/**
 * Menú de burlas: Burlar abre un panel con 8 burlas y Cerrar (todas tocables, de al menos 44 px), el reloj del turno se
 * detiene mientras está abierto, tocar fuera lo cierra sin burlar, elegir una la ejecuta y cierra el panel, y no se
 * puede repetir enseguida (enfriamiento).
 */
interface Btn {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const panel = (page: Page) =>
  sceneValue<{ open: boolean; buttons: Btn[] }>(
    page,
    'Hud',
    `(s) => ({ open: s.tauntMenuOpen, buttons: s.tauntPanel ? s.tauntPanel.filter((o) => o.w && o.label).map((b) => ({ label: b.label.text, x: b.x, y: b.y, w: b.w, h: b.h })) : [] })`,
  );
/** Phaser registra los botones nuevos para recibir toques en el cuadro siguiente: se espera a que estén. */
const panelReady = (page: Page) =>
  expect
    .poll(() =>
      sceneValue<boolean>(
        page,
        'Hud',
        '(s) => !!s.tauntPanel && s.tauntPanel.every((o) => !o.input || s.input._list.includes(o))',
      ),
    )
    .toBe(true);
const burlar = (page: Page) =>
  sceneValue<Btn>(
    page,
    'Hud',
    `(s) => { const b = s.tauntBtn; return { label: b.label.text, x: b.x, y: b.y, w: b.w, h: b.h, enabled: b.enabled }; }`,
  );
const cssMin = (page: Page, b: Btn) =>
  page.evaluate(
    ([w, h]) => {
      const g = (window as unknown as { __game: { scale: { displayScale: { x: number; y: number } } } })
        .__game;
      return Math.min(w / g.scale.displayScale.x, h / g.scale.displayScale.y);
    },
    [b.w, b.h],
  );

test('el botón Burlar abre un menú de burlas', async ({ page }, info) => {
  test.setTimeout(180_000);
  const touch = info.project.name !== 'pc';
  await openBattle(page, touch);
  await page.waitForTimeout(1500); // el cartel del turno
  const b = await burlar(page);
  await tap(page, b.x + b.w / 2, b.y + b.h / 2, touch);
  await expect.poll(async () => (await panel(page)).open).toBe(true);
  await panelReady(page);
  const p = await panel(page);
  expect(p.buttons.map((x) => x.label)).toContain('Cerrar');
  expect(p.buttons).toHaveLength(9);
  for (const x of p.buttons) expect(await cssMin(page, x), x.label).toBeGreaterThanOrEqual(44);

  // el reloj del turno no corre con el panel abierto
  const t0 = await core<number>(page, '(c) => c.clock.timeLeft');
  await page.waitForTimeout(1500);
  expect(await core<number>(page, '(c) => c.clock.timeLeft')).toBe(t0);
  mkdirSync('docs/capturas/burlas', { recursive: true });
  await page.screenshot({ path: `docs/capturas/burlas/${info.project.name}-menu.png` });

  // tocar fuera cierra sin burlar
  const outside = p.buttons[0].x > 800 ? { x: 400, y: 450 } : { x: 1200, y: 450 };
  await tap(page, outside.x, outside.y, touch);
  await expect.poll(async () => (await panel(page)).open).toBe(false);
  expect(await sceneValue<string>(page, 'Battle', '(s) => s.views[s.core.current.index].animState')).not.toBe(
    'taunt',
  );

  // elegir una burla la ejecuta y cierra el panel
  await tap(page, b.x + b.w / 2, b.y + b.h / 2, touch);
  await expect.poll(async () => (await panel(page)).open).toBe(true);
  await panelReady(page);
  const pick = (await panel(page)).buttons.find((x) => x.label === '¡Fallaste!')!;
  await tap(page, pick.x + pick.w / 2, pick.y + pick.h / 2, touch);
  await expect.poll(async () => (await panel(page)).open).toBe(false);
  expect(await sceneValue<string>(page, 'Battle', '(s) => s.views[s.core.current.index].animState')).toBe(
    'taunt',
  );
  // no se puede repetir enseguida: durante el enfriamiento el menú no abre (se mira en el mismo instante)
  const retry = await sceneValue<{ ready: boolean; opened: boolean }>(
    page,
    'Hud',
    '(s) => { const ready = s.battle.tauntReady(); s.openTauntMenu(); const opened = s.tauntMenuOpen; if (opened) s.closeTauntMenu(); return { ready, opened }; }',
  );
  expect(retry.ready).toBe(false);
  expect(retry.opened).toBe(false);
  // al pasar el enfriamiento, Burlar vuelve a estar disponible
  await expect
    .poll(async () => ((await burlar(page)) as Btn & { enabled: boolean }).enabled, { timeout: 10_000 })
    .toBe(true);
  // y el turno sigue siendo del mismo jugador (burlar no lo gasta)
  expect(await core<string>(page, '(c) => c.clock.phase')).toBe('aim');
});
