import { describe, expect, it } from 'vitest';
import { CRASH_WINDOW_MS, planBoot, type GuardState } from '../src/ui/model/crashGuard';

const clean: GuardState = { lastBeat: null, crashes: 0, glLost: 0, forcedCanvas: false };
const NOW = 1_000_000;

describe('arranque después de un cierre inesperado', () => {
  it('sin cierre previo arranca normal (WebGL si hay)', () => {
    expect(planBoot(clean, NOW)).toEqual({ crashes: 0, renderer: 'auto', reason: null });
  });

  it('un cierre reciente se cuenta, pero uno solo no cambia el modo', () => {
    const p = planBoot({ ...clean, lastBeat: NOW - 4000 }, NOW);
    expect(p.crashes).toBe(1);
    expect(p.renderer).toBe('auto');
  });

  it('el segundo cierre seguido pasa a Canvas y lo explica', () => {
    const p = planBoot({ ...clean, lastBeat: NOW - 4000, crashes: 1 }, NOW);
    expect(p.renderer).toBe('canvas');
    expect(p.reason).toMatch(/cierres/);
  });

  it('una marca vieja (la app se cerró a mano hace rato) no cuenta y reinicia la cuenta', () => {
    const p = planBoot({ ...clean, lastBeat: NOW - CRASH_WINDOW_MS - 1, crashes: 1 }, NOW);
    expect(p).toEqual({ crashes: 0, renderer: 'auto', reason: null });
  });

  it('dos pérdidas del contexto WebGL pasan a Canvas', () => {
    expect(planBoot({ ...clean, glLost: 1 }, NOW).renderer).toBe('auto');
    expect(planBoot({ ...clean, glLost: 2 }, NOW).renderer).toBe('canvas');
  });

  it('?render=canvas siempre usa Canvas', () => {
    expect(planBoot({ ...clean, forcedCanvas: true }, NOW).renderer).toBe('canvas');
  });

  it('un reloj que retrocede no cuenta como cierre', () => {
    expect(planBoot({ ...clean, lastBeat: NOW + 5000 }, NOW).crashes).toBe(0);
  });
});
