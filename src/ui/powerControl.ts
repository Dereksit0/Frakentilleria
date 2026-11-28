import Phaser from 'phaser';
import { POWER_EDGE, easePower, powerAtX, powerColor, powerFraction, stepPower } from './model/power';
import { settings } from './settings';
import { BTN, C, S } from './theme';
import { Button, txt } from './widgets';

/** Franjas con las que se dibuja el degradado (funciona igual con WebGL y con Canvas). */
const SLICES = 32;
/** Mantener − o + apretado repite el paso cada tanto. */
const REPEAT_MS = 130;
const REPEAT_DELAY_MS = 380;

export interface PowerControlOpts {
  get(): number;
  set(power: number): void;
  enabled(): boolean;
}

/**
 * Control de potencia del HUD: [−] barra [+]. Arriba de la barra dice "POTENCIA" con un rayo; dentro, el porcentaje en
 * grande. La barra es un degradado de verde (poca) a rojo (mucha) que se llena hasta la potencia elegida, con marcas de
 * mínimo y máximo en los extremos. Se ajusta arrastrando o tocando la barra, o con − y + (que repiten si se mantienen).
 * Los botones miden lo mismo que los demás del HUD (104 px de diseño, 44 px en el teléfono más chico).
 */
export class PowerControl {
  readonly barX: number;
  readonly barW: number;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly pct: Phaser.GameObjects.Text;
  private readonly minus: Button;
  private readonly plus: Button;
  private shown: number;
  private last = -1;
  private dragging = false;
  private repeat?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    w: number,
    private readonly opts: PowerControlOpts,
    toDesign: (p: Phaser.Input.Pointer) => { x: number; y: number },
  ) {
    this.barX = x + BTN + 12;
    this.barW = w - 2 * (BTN + 12);
    this.shown = opts.get();
    this.minus = this.stepButton(x, '−', -1);
    this.plus = this.stepButton(x + w - BTN, '+', 1);
    this.g = scene.add.graphics();
    this.label = txt(scene, this.barX + 34, y + 2, 'POTENCIA', {
      title: true,
      size: 32,
      raw: true,
      stroke: true,
    });
    this.pct = txt(scene, this.barX + this.barW / 2, y + 74, '', {
      title: true,
      size: 44,
      origin: [0.5, 0.5],
      stroke: true,
    });
    const hit = scene.add
      .zone(this.barX - 8, y, this.barW + 16, BTN)
      .setOrigin(0, 0)
      .setInteractive();
    hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!opts.enabled()) return;
      this.dragging = true;
      opts.set(powerAtX(toDesign(p).x, this.barX, this.barW));
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown) opts.set(powerAtX(toDesign(p).x, this.barX, this.barW));
    });
    scene.input.on('pointerup', () => (this.dragging = false));
  }

  /** Zona que ocupa todo el control (para que el HUD no la use como zona de apuntar). */
  get bounds(): { x: number; y: number; w: number; h: number } {
    return { x: this.x, y: this.y, w: this.plus.x + BTN - this.x, h: BTN };
  }

  private stepButton(x: number, label: string, dir: -1 | 1): Button {
    const b = new Button(this.scene, x, this.y, BTN, BTN, label, { title: true, size: 56, silent: true });
    const step = () => {
      if (this.opts.enabled()) this.opts.set(stepPower(this.opts.get(), dir));
    };
    const stop = () => {
      this.repeat?.remove();
      this.repeat = undefined;
    };
    b.on('pointerdown', () => {
      stop();
      step();
      this.repeat = this.scene.time.delayedCall(REPEAT_DELAY_MS, () => {
        this.repeat = this.scene.time.addEvent({ delay: REPEAT_MS, loop: true, callback: step });
      });
    });
    b.on('pointerup', stop);
    b.on('pointerout', stop);
    return b;
  }

  update(dt: number): void {
    const target = this.opts.get();
    const enabled = this.opts.enabled();
    this.minus.setEnabled(enabled && target > 10);
    this.plus.setEnabled(enabled && target < 100);
    if (target !== this.last) {
      if (this.last >= 0 && !settings.reduceEffects) {
        this.scene.tweens.killTweensOf(this.pct);
        this.pct.setScale(1.18);
        this.scene.tweens.add({ targets: this.pct, scale: 1, duration: 140, ease: 'Back.easeOut' });
      }
      this.last = target;
      this.pct.setText(`${target}%`);
    }
    this.shown = easePower(this.shown, target, dt, settings.reduceEffects);
    this.draw(enabled);
  }

  private draw(enabled: boolean): void {
    const g = this.g.clear();
    const hc = settings.highContrast;
    const x = this.barX;
    const top = this.y + 44;
    const h = 60;
    const w = this.barW;
    // rayo junto a la etiqueta
    const bx = x + 12;
    const by = this.y + 20;
    g.fillStyle(C.volt, 1).lineStyle(3, C.ink, 1);
    const bolt = [
      new Phaser.Geom.Point(bx + 4, by - 18),
      new Phaser.Geom.Point(bx - 10, by + 2),
      new Phaser.Geom.Point(bx - 1, by + 2),
      new Phaser.Geom.Point(bx - 5, by + 18),
      new Phaser.Geom.Point(bx + 10, by - 4),
      new Phaser.Geom.Point(bx + 1, by - 4),
    ];
    g.fillPoints(bolt, true).strokePoints(bolt, true);
    // pista: el degradado completo, tenue, para que se vea hasta dónde puede llegar
    g.fillStyle(C.ink, 1).fillRoundedRect(x - 4, top - 4, w + 8, h + 8, 18);
    // el relleno llega a donde se tocaría para esa potencia (las puntas tienen el margen POWER_EDGE)
    const f = powerFraction(this.shown);
    const fill = f >= 1 ? 1 : (POWER_EDGE + (w - 2 * POWER_EDGE) * f) / w;
    const slice = w / SLICES;
    for (let i = 0; i < SLICES; i++) {
      const t0 = i / SLICES;
      const on = t0 < fill;
      const sw = on ? Math.min(slice, (fill - t0) * w) : slice;
      g.fillStyle(powerColor(t0 + 0.5 / SLICES), on ? (enabled ? 1 : 0.55) : hc ? 0.3 : 0.18);
      g.fillRect(x + i * slice, top, Math.ceil(sw) + (on ? 0 : 0), h);
    }
    // marcas: cuartos finos, mínimo y máximo gruesos en los extremos
    g.lineStyle(2, C.ink, 0.7);
    for (const q of [0.25, 0.5, 0.75]) g.lineBetween(x + w * q, top + h - 14, x + w * q, top + h);
    g.lineStyle(hc ? 7 : 5, C.bone, 1);
    g.lineBetween(x + 2, top - 10, x + 2, top + h + 10);
    g.lineBetween(x + w - 2, top - 10, x + w - 2, top + h + 10);
    // indicador en la punta del relleno
    const mx = x + Math.min(w - POWER_EDGE, Math.max(POWER_EDGE, w * fill));
    g.fillStyle(C.bone, 1).lineStyle(3, C.ink, 1);
    g.fillRoundedRect(mx - 5, top - 8, 10, h + 16, 4).strokeRoundedRect(mx - 5, top - 8, 10, h + 16, 4);
    // borde
    g.lineStyle(hc ? 5 : 3, hc ? C.bone : C.ink, 1).strokeRoundedRect(x - 4, top - 4, w + 8, h + 8, 18);
    this.pct.setY(top + h / 2);
    this.pct.setColor(enabled ? S.bone : S.steel);
    this.label.setColor(enabled ? S.volt : S.steel);
  }
}
