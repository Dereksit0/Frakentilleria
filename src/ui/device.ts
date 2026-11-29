import { touchCapable } from './model/joystick';

/** Detección automática del dispositivo (sin botones): ventana angosta, o puntero táctil con el lado corto de 600 o menos. */
export function detectMobile(w: number, h: number, coarsePointer: boolean): boolean {
  return w <= 900 || (coarsePointer && Math.min(w, h) <= 600);
}

/** Pantalla táctil por capacidades del dispositivo (puntos táctiles o puntero grueso), no por tamaño. */
export function hasTouch(): boolean {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const points = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  return touchCapable(points, coarse);
}

export function isMobile(): boolean {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return detectMobile(window.innerWidth, window.innerHeight, coarse);
}
