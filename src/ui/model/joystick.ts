/**
 * Joystick virtual (sin Phaser, con pruebas): convierte el desplazamiento del dedo desde el centro en caminar y saltar.
 * - Zona muerta pequeña: los temblores del dedo no mueven a la criatura.
 * - Izquierda y derecha caminan; hacia arriba salta una sola vez y vuelve a poder saltar cuando la palanca baja.
 * - Soltar vuelve todo al centro (nunca queda un movimiento pegado).
 */
export const DEAD_ZONE = 0.2;
/** Cuánto hay que subir la palanca (fracción del radio, hacia arriba) para saltar, y cuánto bajarla para rearmar. */
export const JUMP_AT = 0.55;
export const REARM_AT = 0.3;

export interface StickOut {
  /** Posición de la palanca relativa al centro, ya limitada al radio. */
  x: number;
  y: number;
  /** Caminar: -1 izquierda, 0 quieto, 1 derecha. */
  dir: -1 | 0 | 1;
  /** True solo en el momento en que la palanca cruza el umbral de salto. */
  jump: boolean;
}

export class JoystickModel {
  private armed = true;

  constructor(readonly radius: number) {}

  /** Nuevo desplazamiento del dedo (px) desde el centro del joystick. */
  move(dx: number, dy: number): StickOut {
    const r = this.radius;
    const len = Math.hypot(dx, dy);
    const k = len > r ? r / len : 1;
    const x = Number.isFinite(dx) ? dx * k : 0;
    const y = Number.isFinite(dy) ? dy * k : 0;
    const nx = x / r;
    const ny = y / r;
    const dir: -1 | 0 | 1 = Math.abs(nx) > DEAD_ZONE ? (nx > 0 ? 1 : -1) : 0;
    // hacia arriba (y negativa) y no casi de costado: el salto no se dispara al caminar en diagonal leve
    const up = -ny >= JUMP_AT && -ny >= Math.abs(nx) * 0.6;
    let jump = false;
    if (up && this.armed) {
      jump = true;
      this.armed = false;
    } else if (-ny < REARM_AT) this.armed = true;
    return { x, y, dir, jump };
  }

  /** El dedo se levantó: palanca al centro, quieto y listo para el próximo salto. */
  release(): StickOut {
    this.armed = true;
    return { x: 0, y: 0, dir: 0, jump: false };
  }
}

/**
 * Radio del joystick en px de diseño para una vista de alto `viewH` y la escala de pantalla `cssPerUnit` (px CSS por px
 * de diseño): grande en un teléfono (al menos 52 px CSS de radio para el pulgar) sin pasar de 120 px de diseño.
 */
export function joystickRadius(cssPerUnit: number): number {
  const minDesign = 52 / Math.max(cssPerUnit, 0.01);
  return Math.round(Math.min(120, Math.max(80, minDesign)));
}

/** Detección táctil por capacidades del dispositivo (no por tamaño de pantalla). */
export function touchCapable(maxTouchPoints: number, coarsePointer: boolean): boolean {
  return maxTouchPoints > 0 || coarsePointer;
}
