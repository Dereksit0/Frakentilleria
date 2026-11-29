import { describe, expect, it } from 'vitest';
import tutorial from '../src/data/tutorial.json';
import { ITEMS } from '../src/core/data';

/** Ilustraciones que sabe dibujar la escena Tutorial. */
const ARTS = ['creature', 'budget', 'aim', 'wind', 'shield', 'acid'];

describe('tutorial y "Cómo jugar" (tutorial.json)', () => {
  it('cada paso tiene título, texto y una ilustración conocida', () => {
    for (const s of tutorial.steps) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body.length).toBeGreaterThan(0);
      expect(ARTS).toContain(s.art);
    }
  });

  it('explica el escudo con la regla de items.json y ya no habla de cajas', () => {
    const shield = tutorial.steps.find((s) => s.art === 'shield');
    expect(shield?.body).toContain(`turno ${ITEMS.escudo.fromTurn}`);
    expect(shield?.body).toMatch(/un solo uso/);
    for (const s of tutorial.steps) expect(`${s.title} ${s.body}`).not.toMatch(/caja/i);
  });
});
