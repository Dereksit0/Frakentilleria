import { describe, expect, it } from 'vitest';
import { MIDLINE_NEAR, midlineLook } from '../src/ui/model/midline';
import { C } from '../src/ui/theme';

describe('aspecto de la línea central', () => {
  it('es tenue lejos del límite y se resalta al llegar a él', () => {
    const far = midlineLook(500, false);
    const at = midlineLook(0, false);
    expect(far.alpha).toBeLessThan(0.3);
    expect(at.alpha).toBeGreaterThan(far.alpha);
    expect(midlineLook(MIDLINE_NEAR, false).alpha).toBe(far.alpha);
    expect(midlineLook(MIDLINE_NEAR / 2, false).alpha).toBeGreaterThan(far.alpha);
  });

  it('con alto contraste usa hueso, más grosor y más opacidad', () => {
    const n = midlineLook(500, false);
    const hc = midlineLook(500, true);
    expect(hc.color).toBe(C.bone);
    expect(n.color).toBe(C.volt);
    expect(hc.width).toBeGreaterThan(n.width);
    expect(hc.alpha).toBeGreaterThan(n.alpha);
  });

  it('nunca da valores fuera de rango', () => {
    for (const d of [-50, 0, 10, 1e9, NaN])
      for (const hc of [false, true]) {
        const a = midlineLook(Number.isNaN(d) ? 0 : d, hc).alpha;
        expect(a).toBeGreaterThan(0);
        expect(a).toBeLessThanOrEqual(1);
      }
  });
});
