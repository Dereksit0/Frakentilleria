import tauntData from '../../data/taunts.json';
import type { TauntDef } from './anim';

/** Una burla del menú: texto del botón, frase del globo y animación (taunts.json → menu). */
export interface TauntItem {
  id: string;
  label: string;
  text: string;
  variant: TauntDef['variant'];
}
export const TAUNT_MENU = tauntData.menu as TauntItem[];

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const COLS = 3;
const CELL_W = 220;
const CELL_H = 104;
const GAP = 12;
const PAD = 16;
const TITLE = 56;
const TOP = 290;

/**
 * Acomodo del panel de burlas: una grilla de 3 columnas con las burlas y, en la última celda, el botón de cerrar.
 * Va en la mitad contraria a la criatura que burla (no la tapa), debajo de los paneles de vida y encima de la fila de
 * botones. Todo en coordenadas de diseño (1600×900); cada celda mide al menos 104 px (44 px en el teléfono más chico).
 */
export function tauntMenuLayout(count: number, creatureX: number, w: number, h: number) {
  const rows = Math.ceil((count + 1) / COLS);
  const panelW = COLS * CELL_W + (COLS - 1) * GAP + PAD * 2;
  const panelH = TITLE + rows * CELL_H + (rows - 1) * GAP + PAD * 2;
  const half = w / 2;
  const x = creatureX < half ? half + (half - panelW) / 2 : (half - panelW) / 2;
  const y = Math.min(TOP, h - 32 - 104 - 8 - panelH);
  const cell = (i: number): Box => ({
    x: x + PAD + (i % COLS) * (CELL_W + GAP),
    y: y + PAD + TITLE + Math.floor(i / COLS) * (CELL_H + GAP),
    w: CELL_W,
    h: CELL_H,
  });
  return {
    x,
    y,
    w: panelW,
    h: panelH,
    cells: Array.from({ length: count }, (_, i) => cell(i)),
    close: cell(count),
  };
}
