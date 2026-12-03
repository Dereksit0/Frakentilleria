import Phaser from 'phaser';
import { JoystickModel, type StickOut } from './model/joystick';
import { settings } from './settings';
import { designPoint } from './stage';
import { C } from './theme';

export interface JoystickHandlers {
  /** Caminar: -1, 0 o 1 (se llama cuando cambia). */
  onDir(dir: -1 | 0 | 1): void;
  /** Salto (una vez por empujón hacia arriba), con la dirección en que se inclinó la palanca. */
  onJump(dir: -1 | 0 | 1): void;
}

/**
 * Joystick virtual del HUD en pantallas táctiles. Sigue solo al dedo que lo tocó (otro dedo puede apuntar o disparar al
 * mismo tiempo), vuelve al centro al soltar y responde en el mismo toque: tocar la parte de arriba ya salta. Se ve
 * tenue cuando la criatura del turno queda debajo, para no taparla.
 */
export class Joystick {
  private readonly model: JoystickModel;
  private readonly base: Phaser.GameObjects.Graphics;
  private readonly knob: Phaser.GameObjects.Graphics;
  private pointerId = -1;
  private dir: -1 | 0 | 1 = 0;
  private covering = false;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly cx: number,
    readonly cy: number,
    readonly radius: number,
    private readonly handlers: JoystickHandlers,
  ) {
    this.model = new JoystickModel(radius);
    this.base = scene.add.graphics().setDepth(20);
    this.knob = scene.add.graphics().setDepth(21);
    this.drawBase();
    this.place({ x: 0, y: 0, dir: 0, jump: false });
    const inside = (p: Phaser.Input.Pointer) => {
      const d = designPoint(scene, p);
      return Math.hypot(d.x - cx, d.y - cy) <= radius * 1.25;
    };
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.pointerId !== -1 || !inside(p)) return;
      this.pointerId = p.id;
      this.follow(p); // el mismo toque ya cuenta: tocar arriba salta
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) this.follow(p);
    });
    const up = (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) this.release();
    };
    scene.input.on('pointerup', up);
    scene.input.on('pointerupoutside', up);
    // si la página pierde el foco con el dedo apoyado, nada queda pegado
    scene.game.events.on(Phaser.Core.Events.BLUR, () => this.release());
  }

  /** Rectángulo que ocupa (para que el combate no use esos toques para apuntar). */
  get bounds(): { x: number; y: number; w: number; h: number } {
    const r = this.radius * 1.25;
    return { x: this.cx - r, y: this.cy - r, w: r * 2, h: r * 2 };
  }

  /** Punto de la palanca que hace saltar (lo usan las pruebas). */
  get jumpPoint(): { x: number; y: number } {
    return { x: this.cx, y: this.cy - this.radius * 0.9 };
  }

  get moveDir(): -1 | 0 | 1 {
    return this.dir;
  }

  /** Llamar en cada cuadro con la caja de la criatura del turno (coordenadas de diseño) para no taparla. */
  update(creature: { x: number; y: number; w: number; h: number } | null): void {
    const b = this.bounds;
    const over =
      !!creature &&
      creature.x < b.x + b.w &&
      creature.x + creature.w > b.x &&
      creature.y < b.y + b.h &&
      creature.y + creature.h > b.y;
    if (over !== this.covering) {
      this.covering = over;
      this.drawBase();
    }
    const a = this.pointerId !== -1 ? 0.95 : over ? 0.3 : 0.7;
    this.base.setAlpha(a);
    this.knob.setAlpha(Math.min(1, a + 0.1));
  }

  release(): void {
    this.pointerId = -1;
    this.place(this.model.release());
  }

  private follow(p: Phaser.Input.Pointer): void {
    const d = designPoint(this.scene, p);
    this.place(this.model.move(d.x - this.cx, d.y - this.cy));
  }

  private place(o: StickOut): void {
    if (o.dir !== this.dir) {
      this.dir = o.dir;
      this.handlers.onDir(o.dir);
    }
    if (o.jump) this.handlers.onJump(o.dir);
    this.drawKnob(o.x, o.y);
  }

  private drawBase(): void {
    const g = this.base.clear();
    const hc = settings.highContrast;
    const r = this.radius;
    g.fillStyle(C.ink, this.covering ? 0.15 : 0.35).fillCircle(this.cx, this.cy, r);
    g.lineStyle(hc ? 6 : 4, hc ? C.bone : C.storm, 1).strokeCircle(this.cx, this.cy, r);
    // marcas de las tres direcciones: caminar a los lados y saltar arriba
    g.fillStyle(hc ? C.bone : C.volt, 1);
    const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
      g.fillTriangle(this.cx + ax, this.cy + ay, this.cx + bx, this.cy + by, this.cx + cx, this.cy + cy);
    tri(-r + 14, 0, -r + 34, -14, -r + 34, 14);
    tri(r - 14, 0, r - 34, -14, r - 34, 14);
    tri(0, -r + 14, -14, -r + 34, 14, -r + 34);
  }

  private drawKnob(x: number, y: number): void {
    const g = this.knob.clear();
    const hc = settings.highContrast;
    const k = this.radius * 0.42;
    g.fillStyle(C.ink, 1).fillCircle(this.cx + x, this.cy + y, k + 4);
    g.fillStyle(hc ? C.bone : C.storm, 1).fillCircle(this.cx + x, this.cy + y, k);
    g.lineStyle(3, C.bone, 0.8).strokeCircle(this.cx + x, this.cy + y, k * 0.6);
  }

  destroy(): void {
    this.base.destroy();
    this.knob.destroy();
  }
}
