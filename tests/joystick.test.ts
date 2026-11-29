import { describe, expect, it } from 'vitest';
import { DEAD_ZONE, JoystickModel, joystickRadius, touchCapable } from '../src/ui/model/joystick';

describe('joystick virtual', () => {
  const R = 100;

  it('zona muerta: un temblor del dedo no camina', () => {
    const j = new JoystickModel(R);
    expect(j.move(R * DEAD_ZONE * 0.8, 3).dir).toBe(0);
    expect(j.move(R * 0.5, 0).dir).toBe(1);
    expect(j.move(-R * 0.5, 0).dir).toBe(-1);
  });

  it('la palanca nunca pasa del borde', () => {
    const j = new JoystickModel(R);
    const o = j.move(400, 300);
    expect(Math.hypot(o.x, o.y)).toBeCloseTo(R);
  });

  it('hacia arriba salta una sola vez; para saltar de nuevo hay que bajar la palanca', () => {
    const j = new JoystickModel(R);
    expect(j.move(0, -R).jump).toBe(true);
    expect(j.move(0, -R).jump).toBe(false);
    expect(j.move(5, -R * 0.9).jump).toBe(false);
    j.move(0, 0);
    expect(j.move(0, -R).jump).toBe(true);
  });

  it('arriba y a un lado salta y camina hacia ese lado', () => {
    const j = new JoystickModel(R);
    const o = j.move(R * 0.45, -R * 0.85);
    expect(o.jump).toBe(true);
    expect(o.dir).toBe(1);
  });

  it('caminar casi de costado no salta', () => {
    const j = new JoystickModel(R);
    expect(j.move(R, -R * 0.4).jump).toBe(false);
  });

  it('soltar deja todo quieto y rearmado (nada queda pegado)', () => {
    const j = new JoystickModel(R);
    j.move(0, -R);
    expect(j.release()).toEqual({ x: 0, y: 0, dir: 0, jump: false });
    expect(j.move(0, -R).jump).toBe(true);
  });

  it('valores no finitos no mueven nada', () => {
    const j = new JoystickModel(R);
    expect(j.move(Number.NaN, Number.NaN).dir).toBe(0);
  });

  it('el radio se adapta: al menos 52 px CSS en un teléfono chico, como mucho 120 de diseño', () => {
    expect(joystickRadius(0.433) * 0.433).toBeGreaterThanOrEqual(52 - 0.5);
    expect(joystickRadius(1.2)).toBe(80);
    expect(joystickRadius(0.2)).toBe(120);
  });

  it('táctil por capacidades, no por tamaño', () => {
    expect(touchCapable(5, false)).toBe(true);
    expect(touchCapable(0, true)).toBe(true);
    expect(touchCapable(0, false)).toBe(false);
  });
});
