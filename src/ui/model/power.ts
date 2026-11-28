/** Modelo del control de potencia del HUD (sin Phaser, con pruebas). */
export const POWER_MIN = 10;
export const POWER_MAX = 100;
/** Cuánto cambia cada toque de − o +. */
export const POWER_STEP = 5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Fracción de la barra (0 a 1) que corresponde a una potencia. */
export function powerFraction(power: number): number {
  return clamp((power - POWER_MIN) / (POWER_MAX - POWER_MIN), 0, 1);
}

/** Margen (px de diseño) en cada punta de la barra que ya cuenta como mínimo o máximo. */
export const POWER_EDGE = 14;

/**
 * Potencia (entera) al tocar o arrastrar en la x `x` de una barra que empieza en `x0` y mide `w`. Las puntas tienen un
 * margen de POWER_EDGE px para que el mínimo y el máximo se alcancen fácil con el dedo.
 */
export function powerAtX(x: number, x0: number, w: number): number {
  const span = w - 2 * POWER_EDGE;
  const t = span > 0 ? clamp((x - x0 - POWER_EDGE) / span, 0, 1) : 0;
  return Math.round(POWER_MIN + t * (POWER_MAX - POWER_MIN));
}

/** Un toque de − (dir −1) o + (dir 1): avanza al siguiente múltiplo de POWER_STEP, sin salirse de los límites. */
export function stepPower(power: number, dir: -1 | 1): number {
  const next =
    dir > 0
      ? Math.floor(power / POWER_STEP) * POWER_STEP + POWER_STEP
      : Math.ceil(power / POWER_STEP) * POWER_STEP - POWER_STEP;
  return clamp(next, POWER_MIN, POWER_MAX);
}

/** Paradas del degradado de la barra (de poco a mucho): verde ácido, amarillo voltio, naranja y rojo alarma. */
const STOPS: [number, number][] = [
  [0, 0x7cff4f],
  [0.45, 0xffe14d],
  [0.75, 0xff9a4d],
  [1, 0xff5468],
];

/** Color del degradado en `t` (0 a 1), interpolado entre las paradas. */
export function powerColor(t: number): number {
  const u = clamp(t, 0, 1);
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    const [t0, c0] = STOPS[i - 1];
    if (u <= t1) {
      const k = (u - t0) / (t1 - t0);
      const ch = (s: number) => Math.round(((c0 >> s) & 255) + (((c1 >> s) & 255) - ((c0 >> s) & 255)) * k);
      return (ch(16) << 16) | (ch(8) << 8) | ch(0);
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** Acerca el valor dibujado al real (la barra se llena con una animación breve). `dt` en segundos. */
export function easePower(shown: number, target: number, dt: number, instant: boolean): number {
  if (instant) return target;
  const k = 1 - Math.exp(-dt / 0.06); // se asienta en unos 0.2 s
  const next = shown + (target - shown) * k;
  return Math.abs(target - next) < 0.2 ? target : next;
}
