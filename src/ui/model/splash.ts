/** Medidas de la pantalla de carga (px de diseño), compartidas por la escena y sus pruebas. */
export const LOGO_Y = 160;
export const LOGO_MAX_W = 760;
/** Separación mínima entre el borde de abajo del logo y lo más alto del cañón del arte. */
export const SPLASH_GAP = 24;
/** Fila más alta del cañón (la chispa) y fila más baja (su base) en el arte de 1600×900 (las mide tests/splash.test.ts). */
export const CANNON_TOP_ART = 310;
export const CANNON_BOTTOM_ART = 730;
/** Ancho del cañón con su chispa en el arte: el fondo no se agranda más de lo que deja verlo entero. */
const CANNON_W_ART = 520;
/** Color del borde del arte, para rellenar arriba y abajo cuando el fondo no alcanza a cubrir una pantalla muy alta. */
export const SPLASH_FILL = 0x2f2150;
const ART_W = 1600;
const ART_H = 900;
const MARGIN = 16;
const HINT_FROM_BOTTOM = 70;

export interface SplashView {
  top: number;
  w: number;
  h: number;
}

/**
 * Dónde van el logo y el texto "Toca para empezar" en una vista dada. El fondo se agranda para cubrir la vista, centrado
 * en el área de diseño (como hace ui/stage.ts), así que en una pantalla alta el cañón crece y sube: el logo se coloca
 * encima del cañón con SPLASH_GAP de separación, agrandada como el fondo para que en un teléfono vertical se vea igual
 * de clara (sin salirse de la vista), y el texto debajo de la base del cañón. El fondo no crece más de lo que deja ver el
 * cañón entero a lo ancho; lo que sobra arriba y abajo se rellena con SPLASH_FILL.
 */
export function splashLayout(
  v: SplashView,
  logoH: number,
): { logoY: number; hintY: number; cannonTop: number; gap: number; bgScale: number } {
  // cubre la vista, pero sin agrandar tanto que el cañón se salga por los lados (teléfono vertical)
  const fit = Math.max(1, (0.9 * v.w) / CANNON_W_ART);
  const f = Math.min(Math.max(v.w / ART_W, v.h / ART_H, 1), fit);
  const cy = ART_H / 2;
  const cannonTop = cy + (CANNON_TOP_ART - cy) * f;
  const cannonBottom = cy + (CANNON_BOTTOM_ART - cy) * f;
  const gap = SPLASH_GAP * f;
  const highest = v.top + MARGIN + logoH / 2;
  const logoY = Math.max(highest, Math.min(LOGO_Y, cannonTop - gap - logoH / 2));
  const hintY = Math.max(
    cannonBottom + 50,
    Math.min(ART_H - HINT_FROM_BOTTOM, v.top + v.h - HINT_FROM_BOTTOM),
  );
  return { logoY, hintY: Math.min(hintY, v.top + v.h - 40), cannonTop, gap, bgScale: f };
}
