import { C } from '../theme';

/** Distancia (px) al límite de su mitad desde la que la línea central se resalta para la criatura del turno. */
export const MIDLINE_NEAR = 60;

export interface MidlineLook {
  color: number;
  /** Opacidad del trazo (0 a 1). */
  alpha: number;
  /** Grosor del trazo (px del mundo). */
  width: number;
}

/**
 * Aspecto de la línea que separa las mitades del mapa. Tenue casi siempre, para no distraer; más visible cuando la
 * criatura del turno está cerca de su límite (así se entiende por qué ya no avanza). Con alto contraste usa hueso, más
 * grosor y más opacidad. `distance` es lo que le falta a la criatura del turno para llegar a su límite (0 = en el límite).
 */
export function midlineLook(distance: number, highContrast: boolean): MidlineLook {
  const near = Math.max(0, Math.min(1, 1 - distance / MIDLINE_NEAR));
  const base = highContrast ? 0.45 : 0.22;
  const top = highContrast ? 0.95 : 0.7;
  return {
    color: highContrast ? C.bone : C.volt,
    alpha: base + (top - base) * near,
    width: highContrast ? 5 : 3,
  };
}
