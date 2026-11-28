/**
 * Decide cómo arrancar después de un cierre inesperado, sin Phaser ni navegador (se prueba con Vitest).
 *
 * En cada arranque la página deja una marca con un latido que se renueva cada pocos segundos y la borra al salir
 * normalmente (`pagehide`). Si al arrancar la marca sigue ahí y su último latido es reciente, la página anterior murió de
 * golpe: es lo que hace iOS cuando se queda sin memoria ("Ocurrió un problema varias veces"). Dos cierres así seguidos,
 * o dos pérdidas del contexto WebGL, pasan el juego a Canvas, que no guarda una segunda copia de cada textura en la GPU.
 */
export const HEARTBEAT_MS = 5000;
/** Un latido más viejo que esto no cuenta como cierre: la app se cerró a mano y se volvió a abrir mucho después. */
export const CRASH_WINDOW_MS = 30_000;
export const CRASHES_FOR_CANVAS = 2;
export const GL_LOSSES_FOR_CANVAS = 2;

export interface GuardState {
  /** Último latido de la sesión anterior que no se cerró bien (ms), o null. */
  lastBeat: number | null;
  /** Cierres inesperados seguidos. */
  crashes: number;
  /** Pérdidas del contexto WebGL sin recuperar. */
  glLost: number;
  /** El jugador o una prueba forzó Canvas. */
  forcedCanvas: boolean;
}

export interface BootPlan {
  crashes: number;
  renderer: 'auto' | 'canvas';
  /** Por qué se eligió Canvas (para el registro de errores), o null. */
  reason: string | null;
}

export function planBoot(s: GuardState, now: number): BootPlan {
  const died = s.lastBeat !== null && now - s.lastBeat >= 0 && now - s.lastBeat <= CRASH_WINDOW_MS;
  const crashes = died ? s.crashes + 1 : 0;
  if (s.forcedCanvas) return { crashes, renderer: 'canvas', reason: 'Canvas pedido con ?render=canvas' };
  if (crashes >= CRASHES_FOR_CANVAS)
    return { crashes, renderer: 'canvas', reason: `${crashes} cierres inesperados seguidos: se usa Canvas` };
  if (s.glLost >= GL_LOSSES_FOR_CANVAS)
    return { crashes, renderer: 'canvas', reason: `${s.glLost} pérdidas de WebGL: se usa Canvas` };
  return { crashes, renderer: 'auto', reason: null };
}
