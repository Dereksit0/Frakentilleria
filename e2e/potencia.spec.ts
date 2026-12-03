import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { core, openBattle, sceneValue, tap } from './helpers';

/**
 * Control de potencia: "POTENCIA" con su rayo, porcentaje grande, barra con degradado, botones − y + grandes y
 * arrastrar la barra. Comprueba que cada forma cambia la potencia, que los botones miden al menos 44 px en pantalla y
 * guarda la captura del combate.
 */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const power = (page: Page) => core<number>(page, '(c) => c.current.aimPower');
const layout = (page: Page) =>
  sceneValue<{ minus: Box; plus: Box; bar: Box; text: string; label: string }>(
    page,
    'Hud',
    `(s) => { const p = s.power, m = p.minus, q = p.plus;
      return { minus: { x: m.x, y: m.y, w: m.w, h: m.h }, plus: { x: q.x, y: q.y, w: q.w, h: q.h },
        bar: { x: p.barX, y: m.y, w: p.barW, h: m.h }, text: p.pct.text, label: p.label.text }; }`,
  );

/** Lado más corto en píxeles CSS de una caja del diseño (1600×900) en esta pantalla. */
const cssSize = (page: Page, b: Box) =>
  page.evaluate(
    ([w, h]) => {
      const g = (window as unknown as { __game: { scale: { displayScale: { x: number; y: number } } } })
        .__game;
      return Math.min(w / g.scale.displayScale.x, h / g.scale.displayScale.y);
    },
    [b.w, b.h],
  );

test('la potencia se entiende y se ajusta con el dedo', async ({ page }, info) => {
  test.setTimeout(180_000);
  const touch = info.project.name !== 'pc';
  await openBattle(page, touch);
  const l = await layout(page);
  expect(l.label).toBe('POTENCIA');
  expect(l.text).toMatch(/^\d+%$/);
  expect(await cssSize(page, l.minus), '− mide al menos 44 px').toBeGreaterThanOrEqual(44);
  expect(await cssSize(page, l.plus), '+ mide al menos 44 px').toBeGreaterThanOrEqual(44);
  expect(await cssSize(page, l.bar), 'la barra mide al menos 44 px de alto').toBeGreaterThanOrEqual(44);
  // no se encima con ¡Fuego! (x 1348) ni con la habilidad (termina en 806)
  expect(l.minus.x).toBeGreaterThan(806);
  expect(l.plus.x + l.plus.w).toBeLessThan(1348);

  const p0 = await power(page);
  await tap(page, l.plus.x + l.plus.w / 2, l.plus.y + l.plus.h / 2, touch);
  await expect.poll(() => power(page)).toBeGreaterThan(p0);
  const p1 = await power(page);
  await tap(page, l.minus.x + l.minus.w / 2, l.minus.y + l.minus.h / 2, touch);
  await expect.poll(() => power(page)).toBeLessThan(p1);
  // tocar el extremo derecho de la barra = máximo; el izquierdo = mínimo
  await tap(page, l.bar.x + l.bar.w - 2, l.bar.y + 74, touch);
  await expect.poll(() => power(page)).toBe(100);
  await expect.poll(async () => (await layout(page)).text).toBe('100%');
  mkdirSync('docs/capturas/potencia', { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `docs/capturas/potencia/${info.project.name}-combate.png` });
  await tap(page, l.bar.x + 2, l.bar.y + 74, touch);
  await expect.poll(() => power(page)).toBe(10);
  await tap(page, l.bar.x + l.bar.w / 2, l.bar.y + 74, touch);
  await expect.poll(() => power(page)).toBe(55);
});
