import { describe, expect, it } from 'vitest';
import {
  POWER_MAX,
  POWER_EDGE,
  POWER_MIN,
  easePower,
  powerAtX,
  powerColor,
  powerFraction,
  stepPower,
} from '../src/ui/model/power';

describe('control de potencia', () => {
  it('la barra se llena de 0 a 1 entre el mínimo y el máximo', () => {
    expect(powerFraction(POWER_MIN)).toBe(0);
    expect(powerFraction(POWER_MAX)).toBe(1);
    expect(powerFraction(55)).toBeCloseTo(0.5);
    expect(powerFraction(-30)).toBe(0);
    expect(powerFraction(400)).toBe(1);
  });

  it('tocar o arrastrar en la barra da la potencia de ese punto, siempre dentro de los límites', () => {
    expect(powerAtX(100, 100, 300)).toBe(POWER_MIN);
    expect(powerAtX(400, 100, 300)).toBe(POWER_MAX);
    expect(powerAtX(250, 100, 300)).toBe(55);
    expect(powerAtX(-999, 100, 300)).toBe(POWER_MIN);
    expect(powerAtX(9999, 100, 300)).toBe(POWER_MAX);
    expect(powerAtX(250, 100, 0)).toBe(POWER_MIN);
  });

  it('las puntas de la barra tienen un margen que ya cuenta como mínimo o máximo (fácil de tocar con el dedo)', () => {
    expect(powerAtX(100 + POWER_EDGE - 1, 100, 300)).toBe(POWER_MIN);
    expect(powerAtX(400 - POWER_EDGE + 1, 100, 300)).toBe(POWER_MAX);
    expect(powerAtX(398, 100, 300)).toBe(POWER_MAX);
  });

  it('− y + avanzan de 5 en 5 hasta los límites', () => {
    expect(stepPower(50, 1)).toBe(55);
    expect(stepPower(50, -1)).toBe(45);
    expect(stepPower(53, 1)).toBe(55);
    expect(stepPower(53, -1)).toBe(50);
    expect(stepPower(98, 1)).toBe(100);
    expect(stepPower(100, 1)).toBe(100);
    expect(stepPower(12, -1)).toBe(10);
    expect(stepPower(10, -1)).toBe(10);
  });

  it('el degradado va de verde (poca) a rojo (mucha)', () => {
    expect(powerColor(0)).toBe(0x7cff4f);
    expect(powerColor(1)).toBe(0xff5468);
    const mid = powerColor(0.45);
    expect(mid).toBe(0xffe14d);
    // el rojo crece y el verde baja de un extremo al otro
    const red = (c: number) => (c >> 16) & 255;
    expect(red(powerColor(0.2))).toBeGreaterThan(red(powerColor(0)));
  });

  it('la animación llega al valor real y con "reducir efectos" es inmediata', () => {
    let shown = 10;
    for (let i = 0; i < 30; i++) shown = easePower(shown, 90, 1 / 60, false);
    expect(shown).toBe(90);
    expect(easePower(10, 90, 1 / 60, true)).toBe(90);
    expect(easePower(10, 90, 1 / 60, false)).toBeGreaterThan(10);
  });
});
