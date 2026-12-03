import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

/**
 * Pantalla de carga en seis resoluciones: el cañón del arte queda debajo del logo con una separación visible, y el logo y
 * el cañón están centrados en lo que se ve. En vertical se oculta el aviso de girar solo para la captura.
 */
const SIZES: [number, number][] = [
  [360, 640],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
];
/** Fila más alta del cañón en el arte de 1600×900 (la mide tests/splash.test.ts). */
const CANNON_TOP_ART = 310;
const CANNON_CENTER_X_ART = 800;

for (const [w, h] of SIZES) {
  test(`portada en ${w}x${h}`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'pc', 'las seis resoluciones se prueban con un solo navegador');
    const touch = w < 900 || h < 600;
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      hasTouch: touch,
      isMobile: touch,
    });
    const page = await ctx.newPage();
    await page.goto('/');
    await page.waitForFunction(
      () =>
        (
          window as unknown as { __game?: { scene: { isActive(k: string): boolean } } }
        ).__game?.scene.isActive('Splash'),
      undefined,
      { timeout: 60_000 },
    );
    await page.waitForTimeout(1100); // la entrada con fundido
    const m = await page.evaluate(() => {
      const s = (
        window as unknown as {
          __game: {
            scene: {
              getScene(k: string): {
                children: {
                  list: {
                    texture?: { key: string };
                    x: number;
                    y: number;
                    scaleY: number;
                    displayHeight: number;
                    getBounds(): { top: number; bottom: number; centerX: number };
                  }[];
                };
                cameras: { main: { worldView: { centerX: number; y: number; height: number } } };
              };
            };
          };
        }
      ).__game.scene.getScene('Splash');
      const find = (k: string) => s.children.list.find((o) => o.texture?.key === k)!;
      const bg = find('bg-splash');
      const logo = find('logo');
      const view = s.cameras.main.worldView;
      return {
        bgTop: bg.y - bg.displayHeight / 2,
        bgScale: bg.scaleY,
        bgX: bg.x,
        logoBottom: logo.getBounds().bottom,
        logoTop: logo.getBounds().top,
        logoX: logo.getBounds().centerX,
        viewX: view.centerX,
        viewTop: view.y,
      };
    });
    const cannonTop = m.bgTop + CANNON_TOP_ART * m.bgScale;
    const cannonX = m.bgX + (CANNON_CENTER_X_ART - 800) * m.bgScale;
    // 24 px de diseño agrandados como el fondo (en un teléfono vertical se ven igual de claros)
    expect(cannonTop - m.logoBottom, 'separación entre logo y cañón').toBeGreaterThanOrEqual(
      24 * m.bgScale - 0.5,
    );
    expect(Math.abs(m.logoX - m.viewX), 'logo centrado').toBeLessThan(2);
    expect(Math.abs(cannonX - m.viewX), 'cañón centrado').toBeLessThan(2);
    expect(m.logoTop, 'el logo se ve completo').toBeGreaterThanOrEqual(m.viewTop);

    const portrait = h > w;
    if (portrait) await page.addStyleTag({ content: '#rotate{display:none!important}' });
    mkdirSync('docs/capturas/splash', { recursive: true });
    await page.screenshot({ path: `docs/capturas/splash/${w}x${h}.png` });
    await ctx.close();
  });
}
