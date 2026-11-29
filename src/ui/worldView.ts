import { PortalFx } from './portalFx';
import Phaser from 'phaser';
import type { Battle as Core } from '../core/battle';
import { EVENTS } from '../core/data';
import type { HazardDef } from '../core/world';
import { obstacleColor, obstacleTop, styleAt } from './model/obstacleLook';

/** Textos de los avisos (una línea corta cada uno: el aviso del HUD los muestra en letras de 32 px). */
export const HAZARD_WARN: Record<string, string> = {
  crane: 'La grúa soltará un barril TNT',
  zombie: 'Una mano de zombi saldrá del suelo',
  tombstone: 'Caerá una lápida',
  ball: 'Rodará una pelota por la fábrica',
};

/** Aviso de un evento del mundo, o null si no es de los que el jugador necesita leer. */
export function worldBanner(e: { type: string } & Record<string, unknown>): string | null {
  const name = (id: unknown): string => EVENTS.types[String(id)]?.name ?? String(id);
  switch (e.type) {
    case 'event-warn':
      return `Próxima ronda: ${name(e.id)}`;
    case 'event-start':
      return `¡${name(e.id)}!`;
    case 'hazard-warn':
      return `Aviso: ${HAZARD_WARN[String(e.kind)] ?? 'peligro'} (ronda ${String(e.round)})`;
    default:
      return null;
  }
}

/**
 * Dibuja el mapa vivo sobre el terreno: barriles, portales, resortes, bandas, ventiladores, bolas rodantes,
 * charcos de ácido y las marcas de aviso. Solo formas e imágenes reutilizables; no se crea nada en cada cuadro.
 */
export class WorldView {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly barrels = new Map<number, Phaser.GameObjects.Image>();
  private readonly portals: PortalFx[] = [];
  private lastDraw = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly core: Core,
    private readonly hazards: HazardDef[],
    private readonly textureFor: (frame: string) => [string, string],
  ) {
    this.g = scene.add.graphics().setDepth(34);
    for (const h of hazards) if (h.type === 'portal') this.portals.push(new PortalFx(scene, h, 35));
  }

  /** Portals shrink back into their centre (end of the match). */
  close(): void {
    for (const p of this.portals) p.closing();
  }

  draw(time: number): void {
    const g = this.g;
    const w = this.core.world;
    g.clear();
    const dt = this.lastDraw ? Math.min(50, time - this.lastDraw) : 16;
    this.lastDraw = time;
    const cur =
      w && this.core.phase === 'playing' && this.core.clock.phase === 'aim' ? this.core.current : null;
    for (const p of this.portals) p.update(dt, cur && cur.alive ? { x: cur.x, y: cur.y - 60 } : null);
    for (const h of this.hazards) {
      switch (h.type) {
        case 'portal':
          break; // drawn by PortalFx (vortex, sparks, arrows)
        case 'spring': {
          const y = this.core.terrain.surfaceY(h.x, 0) ?? 700;
          g.fillStyle(0x0f0e15, 1).fillRect(h.x - h.w / 2 - 4, y - 18, h.w + 8, 22);
          g.fillStyle(0xffe14d, 1).fillRect(h.x - h.w / 2, y - 14, h.w, 12);
          g.fillStyle(0xff5468, 1).fillTriangle(h.x - 14, y - 14, h.x + 14, y - 14, h.x, y - 34);
          break;
        }
        case 'conveyor': {
          const y = this.core.terrain.surfaceY(h.x + h.w / 2, 0) ?? 700;
          g.fillStyle(0x0f0e15, 1).fillRect(h.x - 3, y - 14, h.w + 6, 18);
          g.fillStyle(0x635478, 1).fillRect(h.x, y - 10, h.w, 10);
          const dir = Math.sign(h.speed);
          for (let x = h.x + 10; x < h.x + h.w - 10; x += 36) {
            const ax = x + (((time / 20) * dir) % 36);
            if (ax > h.x && ax < h.x + h.w - 12)
              g.fillStyle(0xffe14d, 1).fillTriangle(ax, y - 9, ax, y - 1, ax + 10 * dir, y - 5);
          }
          break;
        }
        case 'fan': {
          g.fillStyle(0xffe14d, 0.12).fillRect(h.x, h.y0, h.w, h.y1 - h.y0);
          const dir = Math.sign(h.wind);
          for (let y = h.y0 + 30; y < h.y1; y += 70) {
            const x = h.x + h.w / 2 + dir * (((time / 6) % h.w) - h.w / 2);
            g.fillStyle(0xffe14d, 0.7).fillTriangle(x, y - 10, x, y + 10, x + 22 * dir, y);
          }
          break;
        }
        default:
          break;
      }
    }
    for (const p of this.core.puddles) {
      g.fillStyle(0x0f0e15, 1).fillEllipse(p.x, p.y, p.radius * 2 + 8, 22);
      g.fillStyle(0x7cff4f, 0.85).fillEllipse(p.x, p.y, p.radius * 2, 16);
    }
    for (const b of w.balls) {
      g.fillStyle(0x0f0e15, 1).fillCircle(b.x, b.y - 46, 52);
      g.fillStyle(0xff5468, 1).fillCircle(b.x, b.y - 46, 46);
      g.fillStyle(0xfff4d6, 1).fillCircle(b.x + 12 * b.dir, b.y - 58, 10);
    }
    // Barriles: imágenes reutilizables por id.
    const live = new Set<number>();
    for (const b of w.barrels) {
      if (!b.alive) continue;
      live.add(b.id);
      let img = this.barrels.get(b.id);
      if (!img) {
        img = this.scene.add
          .image(b.x, b.y, ...this.textureFor('item_barrel'))
          .setOrigin(0.5, 1)
          .setDepth(34);
        this.barrels.set(b.id, img);
      }
      img.setPosition(b.x, b.y);
    }
    for (const [id, img] of this.barrels)
      if (!live.has(id)) {
        img.destroy();
        this.barrels.delete(id);
      }
  }
}

/**
 * Pinta los obstáculos del mapa una vez, al empezar el combate, comparando el terreno antes y después de construirlos:
 * - lo agregado y destructible va al lienzo del terreno (se rompe con él), con el material de su obstáculo;
 * - lo agregado e indestructible va a `hardCtx`, una capa aparte que los cráteres no borran;
 * - lo quitado (hoyos) se borra del arte y su nuevo borde lleva tinta.
 */
export function paintStamps(
  ctx: CanvasRenderingContext2D,
  before: Uint8Array,
  after: Uint8Array,
  width: number,
  height: number,
  hard: Uint8Array | null = null,
  hazards: readonly HazardDef[] = [],
  hardCtx: CanvasRenderingContext2D | null = null,
): void {
  const img = ctx.getImageData(0, 0, width, height);
  const hardImg = hardCtx ? hardCtx.createImageData(width, height) : null;
  const d = img.data;
  const styles = Array.from({ length: width }, (_, x) => styleAt(hazards, x));
  const solidAt = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && after[y * width + x] === 1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const o = i * 4;
      if (before[i] === 1 && after[i] === 0) {
        d[o + 3] = 0; // hoyo: se borra del arte
        continue;
      }
      if (after[i] === 1 && before[i] === 0) {
        const isHard = hard?.[i] === 1;
        const target = isHard && hardImg ? hardImg.data : d;
        const edge = !solidAt(x, y - 1) ? 'top' : !solidAt(x - 1, y) || !solidAt(x + 1, y) ? 'side' : 'none';
        const style = styles[x];
        const top = obstacleTop(style);
        const c = edge === 'none' && top && !solidAt(x, y - 4) ? top : obstacleColor(style, x, y, edge);
        target[o] = c[0];
        target[o + 1] = c[1];
        target[o + 2] = c[2];
        target[o + 3] = 255;
        continue;
      }
      // borde nuevo de un hoyo: el primer sólido debajo de lo quitado lleva tinta
      if (after[i] === 1 && y > 0 && before[i - width] === 1 && after[i - width] === 0)
        for (let k = 0; k < 3 && y + k < height; k++) {
          const q = (i + k * width) * 4;
          d[q] = 15;
          d[q + 1] = 14;
          d[q + 2] = 21;
          d[q + 3] = 255;
        }
    }
  ctx.putImageData(img, 0, 0);
  if (hardCtx && hardImg) hardCtx.putImageData(hardImg, 0, 0);
}
