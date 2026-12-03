import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CANNON_TOP_ART, LOGO_MAX_W, LOGO_Y, SPLASH_GAP, splashLayout } from '../src/ui/model/splash';

/** Primera fila (de arriba) del cañón en el arte: la chispa amarilla es lo más alto del cañón. */
async function cannonTop(): Promise<number> {
  const { data, info } = await sharp('public/assets/screens/splashscreen.webp')
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let y = 0; y < info.height; y++)
    for (let x = 500; x < 1100; x++) {
      const i = (y * info.width + x) * info.channels;
      if (data[i] > 200 && data[i + 1] > 170 && data[i + 2] < 110) return y;
    }
  return -1;
}

describe('pantalla de carga', () => {
  it('el cañón del arte empieza debajo del logo, con una separación visible', async () => {
    const logo = await sharp('public/assets/logo.png').metadata();
    const scale = Math.min(LOGO_MAX_W / (logo.width ?? 1), 1);
    const logoBottom = LOGO_Y + ((logo.height ?? 0) * scale) / 2;
    const top = await cannonTop();
    expect(top).toBeGreaterThan(0);
    expect(top - logoBottom).toBeGreaterThanOrEqual(SPLASH_GAP);
    expect(top, 'CANNON_TOP_ART coincide con el arte').toBe(CANNON_TOP_ART);
  });

  it('el arte de la portada sigue midiendo 1600×900', async () => {
    const m = await sharp('public/assets/screens/splashscreen.webp').metadata();
    expect([m.width, m.height]).toEqual([1600, 900]);
  });
});

describe('acomodo de la portada en cualquier pantalla', () => {
  const LOGO_H = 183; // el logo de 1000×241 a 760 de ancho
  // vistas en coordenadas de diseño: 16:9, teléfono horizontal, tableta 4:3 y teléfonos verticales
  const views = {
    '1920x1080': { top: 0, w: 1600, h: 900 },
    '844x390': { top: 0, w: 1948, h: 900 },
    '1024x768': { top: -150, w: 1600, h: 1200 },
    '768x1024': { top: -616, w: 1600, h: 2133 },
    '390x844': { top: -1281, w: 1600, h: 3462 },
    '360x640': { top: -972, w: 1600, h: 2844 },
  };
  for (const [name, v] of Object.entries(views))
    it(`${name}: el logo queda arriba del cañón, dentro de la vista, y el texto debajo`, () => {
      const l = splashLayout(v, LOGO_H);
      expect(l.cannonTop - (l.logoY + LOGO_H / 2)).toBeGreaterThanOrEqual(l.gap - 1e-6);
      expect(l.gap).toBeGreaterThanOrEqual(SPLASH_GAP);
      // el cañón (520 px de ancho en el arte) cabe entero a lo ancho
      expect(520 * l.bgScale).toBeLessThanOrEqual(v.w);
      expect(l.logoY - LOGO_H / 2).toBeGreaterThanOrEqual(v.top);
      expect(l.hintY).toBeLessThan(v.top + v.h);
      expect(l.hintY).toBeGreaterThan(l.cannonTop);
    });
  it('en 16:9 el logo queda donde estaba', () => {
    expect(splashLayout(views['1920x1080'], LOGO_H).logoY).toBe(LOGO_Y);
  });
});
