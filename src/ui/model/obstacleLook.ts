import type { HazardDef, ObstacleStyle } from '../../core/world';

/** Color [r, g, b] de cada parte de un obstáculo: el borde de tinta, el cuerpo y una veta o junta que da textura. */
type RGB = [number, number, number];
const INK: RGB = [15, 14, 21];

interface Palette {
  body: RGB;
  vein: RGB;
  /** Cada cuántos px se repite la veta o junta. */
  every: number;
  /** Color de la cara de arriba (el canto que se ve), si no es el cuerpo. */
  top?: RGB;
}

const PALETTES: Record<ObstacleStyle, Palette> = {
  scrap: { body: [138, 90, 60], vein: [94, 59, 40], every: 14 },
  earth: { body: [107, 74, 43], vein: [80, 54, 32], every: 18, top: [124, 255, 79] },
  bones: { body: [232, 225, 204], vein: [185, 175, 152], every: 12 },
  toys: { body: [255, 84, 104], vein: [255, 225, 77], every: 24 },
  concrete: { body: [154, 151, 166], vein: [123, 120, 136], every: 20, top: [196, 193, 208] },
  stone: { body: [126, 120, 150], vein: [92, 86, 116], every: 22, top: [164, 158, 190] },
  steel: { body: [106, 105, 136], vein: [169, 166, 196], every: 16, top: [140, 139, 170] },
};
const TOY_COLORS: RGB[] = [
  [255, 84, 104],
  [255, 225, 77],
  [127, 160, 255],
  [124, 255, 79],
];

/** Material del obstáculo sólido cuya huella cubre la columna x (o 'scrap' si ninguno lo dice). */
export function styleAt(hazards: readonly HazardDef[], x: number): ObstacleStyle {
  for (const h of hazards) {
    if (h.type !== 'wall' && h.type !== 'scrap' && h.type !== 'bridge' && h.type !== 'ramp') continue;
    if (x >= h.x - 1 && x <= h.x + h.w + 1) return h.style ?? (h.hard ? 'steel' : 'scrap');
  }
  return 'scrap';
}

/**
 * Color de un píxel de obstáculo. `edge` dice si está en el borde de arriba (canto) o en un costado: los bordes van con
 * tinta para que el obstáculo se lea como un objeto y no como terreno. Los bloques de juguete alternan colores.
 */
export function obstacleColor(
  style: ObstacleStyle,
  x: number,
  y: number,
  edge: 'top' | 'side' | 'none',
): RGB {
  if (edge !== 'none') return INK;
  const p = PALETTES[style];
  if (style === 'toys') {
    const block = Math.floor(x / 24) + Math.floor(y / 24);
    const c = TOY_COLORS[((block % TOY_COLORS.length) + TOY_COLORS.length) % TOY_COLORS.length];
    return x % 24 === 0 || y % 24 === 0 ? INK : c;
  }
  if (style === 'steel' && x % p.every === 3 && y % p.every === 3) return p.vein; // remaches
  if (y % p.every < 2 && style !== 'steel') return p.vein;
  return p.body;
}

/** Color del canto de arriba (la primera fila debajo del borde de tinta), si el material lo tiene. */
export function obstacleTop(style: ObstacleStyle): RGB | null {
  return PALETTES[style].top ?? null;
}
