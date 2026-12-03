import { describe, expect, it } from 'vitest';
import { TAUNT_MENU, tauntMenuLayout } from '../src/ui/model/tauntMenu';

const VARIANTS = ['salute', 'laugh', 'pose', 'dance', 'door'];

describe('menú de burlas (taunts.json)', () => {
  it('tiene 8 burlas con texto corto, frase y una animación conocida', () => {
    expect(TAUNT_MENU).toHaveLength(8);
    expect(new Set(TAUNT_MENU.map((t) => t.id)).size).toBe(8);
    for (const t of TAUNT_MENU) {
      expect(t.label.length, t.id).toBeLessThanOrEqual(14);
      expect(t.text.length).toBeGreaterThan(0);
      expect(VARIANTS).toContain(t.variant);
    }
  });

  it('el panel va del lado contrario a la criatura que burla y no tapa el HUD', () => {
    const left = tauntMenuLayout(TAUNT_MENU.length, 300, 1600, 900);
    const right = tauntMenuLayout(TAUNT_MENU.length, 1300, 1600, 900);
    expect(left.x).toBeGreaterThan(800);
    expect(right.x + right.w).toBeLessThan(800);
    for (const l of [left, right]) {
      expect(l.y).toBeGreaterThanOrEqual(280); // debajo de los paneles de vida y del botón Burlar
      expect(l.y + l.h).toBeLessThanOrEqual(900 - 32 - 104 - 8); // encima de la fila de botones
    }
  });

  it('cada opción y el botón de cerrar miden al menos 104 px de diseño (44 px en el teléfono más chico)', () => {
    const l = tauntMenuLayout(TAUNT_MENU.length, 300, 1600, 900);
    expect(l.cells).toHaveLength(8);
    for (const c of [...l.cells, l.close]) {
      expect(c.h).toBeGreaterThanOrEqual(104);
      expect(c.w).toBeGreaterThanOrEqual(104);
    }
    // las celdas no se enciman
    for (let i = 0; i < l.cells.length; i++)
      for (let j = i + 1; j < l.cells.length; j++) {
        const a = l.cells[i];
        const b = l.cells[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
  });
});
