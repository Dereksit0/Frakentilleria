import Phaser from 'phaser';
import tutorialJson from '../data/tutorial.json';
import { pushBackHandler } from '../ui/backNav';
import { CreatureView } from '../ui/creatureView';
import { C, S, W } from '../ui/theme';
import { Button, panel, txt, veil } from '../ui/widgets';

/** Pasos del tutorial (src/data/tutorial.json). */
interface Step {
  title: string;
  body: string;
  art: string;
}
const STEPS = (tutorialJson as { steps: Step[] }).steps;

/** Tutorial (pasos de tutorial.json) como escena superpuesta (desde el menú, la pausa o el botón de ayuda del combate). */
export class Tutorial extends Phaser.Scene {
  private returnTo = 'Menu';
  private step = 0;

  constructor() {
    super('Tutorial');
  }

  init(data: { returnTo?: string }): void {
    this.returnTo = data.returnTo ?? 'Menu';
    this.step = 0;
  }

  create(): void {
    this.render();
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    const pop = pushBackHandler(() => this.close());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, pop);
    this.input.keyboard?.on('keydown-ENTER', () => this.next());
  }

  private render(): void {
    this.children.removeAll(true);
    veil(this, 0.85);
    const cardX = 250;
    const cardW = W - 500;
    panel(this, cardX, 40, cardW, 690, C.bone, 24);
    const s = STEPS[this.step];
    const cx = W / 2;

    // Ilustración (con frames del atlas o dibujada por código)
    const g = this.add.graphics();
    g.fillStyle(C.night, 1).fillRoundedRect(cardX + 60, 70, cardW - 120, 270, 16);
    this.illustration(s.art, cx, 205);

    txt(this, cx, 380, `${this.step + 1}. ${s.title}`, {
      title: true,
      size: 40,
      color: S.ink,
      origin: [0.5, 0.5],
    });
    txt(this, cx, 420, s.body, {
      size: 34,
      color: S.ink,
      origin: [0.5, 0],
      align: 'center',
      width: cardW - 120,
    });

    // Indicador de pasos: el actual es más ancho (forma y color).
    let px = cx - (STEPS.length * 44) / 2;
    for (let i = 0; i < STEPS.length; i++) {
      const cur = i === this.step;
      const w = cur ? 56 : 28;
      this.add
        .rectangle(px, 680, w, 14, cur ? C.storm : C.disabled)
        .setOrigin(0, 0.5)
        .setStrokeStyle(2, C.ink);
      px += w + 16;
    }

    const last = this.step === STEPS.length - 1;
    new Button(this, cardX, 760, 260, 104, 'Saltar', { onClick: () => this.close() });
    new Button(this, cardX + cardW - 420, 760, 420, 104, last ? '¡A jugar!' : 'Siguiente', {
      kind: 'primary',
      title: true,
      onClick: () => this.next(),
    });
    if (this.step > 0)
      new Button(this, cardX + 300, 760, 260, 104, 'Atrás', {
        onClick: () => {
          this.step--;
          this.render();
        },
      });
  }

  private illustration(art: string, x: number, y: number): void {
    const t = (str: string, dx: number, dy: number, color: string = S.bone) =>
      txt(this, x + dx, y + dy, str, { origin: [0.5, 0.5], color, title: true, size: 40 });
    switch (art) {
      case 'creature': {
        const c = new CreatureView(
          this,
          x,
          y + 120,
          { head: 'armadura', torso: 'refri', arms: 'juguete', legs: 'maniqui' },
          0.45,
        );
        c.setAim(1, 20);
        break;
      }
      case 'budget':
        t('18 / 22 puntos', 0, -30);
        this.add.rectangle(x, y + 40, 600, 36, C.ink).setStrokeStyle(4, C.bone);
        this.add.rectangle(x - 300 + 2, y + 40, 480, 28, C.acid).setOrigin(0, 0.5);
        break;
      case 'aim': {
        const g = this.add.graphics();
        g.fillStyle(C.bone, 1);
        for (let i = 0; i < 14; i++) {
          const u = i / 13;
          g.fillCircle(x - 280 + u * 560, y + 70 - Math.sin(u * Math.PI) * 140, 8);
        }
        this.add.image(x + 300, y + 60, 'atlas', 'fx_rocket').setScale(0.7);
        t('¡Fuego!', -250, 80, S.alarmSoft);
        break;
      }
      case 'wind':
        this.add.image(x, y - 10, 'atlas', 'fx_cloud').setScale(0.8);
        t('Viento  → 3', 0, 90, S.volt);
        break;
      case 'shield': {
        const g = this.add.graphics();
        g.fillStyle(0x9fe8ff, 0.25).fillCircle(x, y, 110);
        g.lineStyle(8, 0x9fe8ff, 1).strokeCircle(x, y, 110);
        t('Escudo ×1', 0, 0, S.bone);
        t('turno 3', 0, 90, S.volt);
        break;
      }
      default:
        this.add.image(x, y, 'atlas', 'fx_splash').setScale(0.9);
        t('Ronda 6', 0, 100, S.acid);
    }
  }

  private next(): void {
    if (this.step >= STEPS.length - 1) {
      this.close();
      return;
    }
    this.step++;
    this.render();
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume(this.returnTo);
    if (this.returnTo === 'Battle') this.scene.resume('Hud');
  }
}
