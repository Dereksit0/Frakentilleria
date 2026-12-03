import Phaser from 'phaser';
import { ABILITIES, ITEMS, WEAPONS } from '../core/data';
import { windVisual } from '../core/windVisual';
import { AchievementToast } from '../ui/achievementToast';
import { hasTouch } from '../ui/device';
import { HealthBar } from '../ui/healthBar';
import { settings } from '../ui/settings';
import { BTN, C, S, W } from '../ui/theme';
import { designPoint, sceneView } from '../ui/stage';
import { Button, txt } from '../ui/widgets';
import { PowerControl } from '../ui/powerControl';
import { Joystick } from '../ui/joystick';
import { joystickRadius } from '../ui/model/joystick';
import { TAUNT_MENU, tauntMenuLayout } from '../ui/model/tauntMenu';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
function writeFlag(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    /* sin almacenamiento: la pista puede volver a salir */
  }
}
import { setIconFrame } from '../ui/atlasRefs';
import type { PlayerId } from '../ui/model/healthBar';
import type { Battle } from './Battle';

const PAD = 32;
/** Control de potencia: entre el botón de habilidad y ¡Fuego! ([−] barra [+]). */
const POWER_X = 818;
const POWER_W = 518;
/** La pista de la potencia se muestra una sola vez (por dispositivo). */
const POWER_HINT_KEY = 'frankentilleria.hint.potencia';
const PANEL_W = 420;
const PANEL_H = 140;
const PANEL_Y = 16;

interface TeamPanel {
  gfx: Phaser.GameObjects.Graphics;
  portrait: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  bar: HealthBar;
  resIcon: Phaser.GameObjects.Image;
  resText: Phaser.GameObjects.Text;
  dmgIcon: Phaser.GameObjects.Image;
  dmgText: Phaser.GameObjects.Text;
  abilityG: Phaser.GameObjects.Graphics;
  lastKey: string;
}

/**
 * El HUD vive en su propia escena sobre el combate: botones de 104 px y texto de al menos 32 px.
 * Arriba, un panel por equipo (retrato, nombre, barra de vida grande, íconos de resistencia, bono y habilidad).
 * Solo lee el estado del núcleo a través de Battle y le pasa las acciones del jugador.
 */
export class Hud extends Phaser.Scene {
  private battle!: Battle;
  private zones: Phaser.Geom.Rectangle[] = [];

  private panels: TeamPanel[] = [];
  private timerBg!: Phaser.GameObjects.Graphics;
  private timerText!: Phaser.GameObjects.Text;
  private windG!: Phaser.GameObjects.Graphics;
  private windText!: Phaser.GameObjects.Text;
  private achToast!: AchievementToast;
  private noticeG!: Phaser.GameObjects.Graphics;
  private noticeText!: Phaser.GameObjects.Text;
  private noticeTimer?: Phaser.Time.TimerEvent;
  private ammoText!: Phaser.GameObjects.Text;
  private weaponBtns: { btn: Button; id: string; icon: Phaser.GameObjects.Image }[] = [];
  private abilityBtn!: Button;
  private tauntBtn!: Button;
  /** Escudo: ítem de un solo uso por partida (items.json); desaparece cuando ya se usó. */
  private shieldBtn!: Button;
  private jumpAt: { x: number; y: number } | null = null;
  private joystick: Joystick | null = null;
  /**
   * Piezas del menú de burlas (null cerrado). Van sueltas en la escena y no en un Container: los botones dentro de un
   * contenedor que se crea y se destruye a cada rato a veces no recibían el toque siguiente.
   */
  private tauntPanel: Phaser.GameObjects.GameObject[] | null = null;
  private fireBtn!: Button;
  private power!: PowerControl;
  private powerHintShown = false;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private lastKey = '';
  private moveDirValue: -1 | 0 | 1 = 0;

  constructor() {
    super('Hud');
  }

  init(data: { battle: Battle }): void {
    this.battle = data.battle;
    this.zones = [];
    this.weaponBtns = [];
    this.panels = [];
    this.lastKey = '';
    this.moveDirValue = 0;
  }

  get moveDir(): -1 | 0 | 1 {
    return this.moveDirValue;
  }

  /** True si un punto de la pantalla es de un control del HUD (así arrastrar ahí no apunta). */
  hits(x: number, y: number): boolean {
    const d = designPoint(this, { x, y });
    return this.zones.some((z) => z.contains(d.x, d.y));
  }

  private zone(x: number, y: number, w: number, h: number): void {
    this.zones.push(new Phaser.Geom.Rectangle(x, y, w, h));
  }

  create(): void {
    const units = this.battle.core.units;
    this.panels = units.map((u, i) =>
      this.makePanel(i as PlayerId, i === 0 ? PAD : W - PAD - PANEL_W, u.selection.head),
    );

    const cx = W / 2;
    const startX = cx - 294;
    this.timerBg = this.add.graphics();
    this.timerText = txt(this, startX + 75, PANEL_Y + 32, '', {
      title: true,
      size: 34,
      origin: [0.5, 0.5],
      raw: true,
    });
    this.windG = this.add.graphics();
    this.windText = txt(this, startX + 162 + 14, PANEL_Y + 32, '', { origin: [0, 0.5], color: S.volt });
    this.achToast = new AchievementToast(this, 300);
    this.noticeG = this.add.graphics().setDepth(3).setVisible(false);
    this.noticeText = txt(this, W / 2 + 50, 300, '', {
      title: true,
      size: 40,
      origin: [0.5, 0.5],
      color: S.volt,
      raw: true,
    })
      .setDepth(4)
      .setVisible(false);
    new Button(this, startX + 162 + 310 + 12, PANEL_Y - 8, BTN, BTN, '', {
      icon: 'hud-pause',
      onClick: () => this.battle.requestPause(),
    });
    this.zone(startX + 162 + 310 + 12, PANEL_Y - 8, BTN, BTN + 8);
    new Button(this, PAD, PANEL_Y + PANEL_H + 16, BTN, BTN, '', {
      icon: 'ui-help',
      onClick: () => this.battle.openHelp(),
    });
    this.zone(PAD, PANEL_Y + PANEL_H + 16, BTN, BTN);
    // "Burlar": 1 s de actitud, no gasta el turno
    this.tauntBtn = new Button(this, PAD + BTN + 12, PANEL_Y + PANEL_H + 16, 200, BTN, 'Burlar', {
      size: 32,
      onClick: () => this.toggleTauntMenu(),
    });
    this.zone(PAD + BTN + 12, PANEL_Y + PANEL_H + 16, 200, BTN);
    const sx = PAD + BTN + 12 + 200 + 12;
    // botón propio (no turquesa como la habilidad) con la insignia del escudo a la izquierda
    this.shieldBtn = new Button(this, sx, PANEL_Y + PANEL_H + 16, 340, BTN, ITEMS.escudo.name, {
      size: 32,
      leftIcon: 'badge-escudo',
      onClick: () => this.battle.doItem('escudo'),
    });
    this.zone(sx, PANEL_Y + PANEL_H + 16, 340, BTN);
    this.zone(PAD, PANEL_Y, PANEL_W, PANEL_H);
    this.zone(W - PAD - PANEL_W, PANEL_Y, PANEL_W, PANEL_H);

    const by = 900 - PAD - BTN;
    this.zone(0, by - 8, W, BTN + PAD + 8);
    this.weaponBtns = [];
    // Carrusel: [<] arma actual (ícono, nombre, munición) [>]; sirve con cualquier cantidad de armas.
    const cx0 = PAD + BTN + 12;
    new Button(this, PAD, by, BTN, BTN, '<', { title: true, size: 44, onClick: () => this.cycleWeapon(-1) });
    new Button(this, cx0 + 300 + 12, by, BTN, BTN, '>', {
      title: true,
      size: 44,
      onClick: () => this.cycleWeapon(1),
    });
    for (let i = 0; i < 1; i++) {
      const x = cx0;
      const btn = new Button(this, x, by, 300, BTN, '', {
        onClick: () => this.battle.chooseWeapon(this.weaponBtns[i].id),
      });
      const icon = this.add.image(x + 56, by + BTN / 2, 'atlas', 'wicon_cannon').setScale(0.5);
      const label = txt(this, x + 108, by + BTN / 2, '', { origin: [0, 0.5], width: 180, size: 32 });
      btn.setData('label', label);
      this.ammoText = txt(this, x + 292, by + 18, '', {
        origin: [1, 0.5],
        size: 32,
        color: S.volt,
        stroke: true,
      });
      this.weaponBtns.push({ btn, id: '', icon });
    }
    this.abilityBtn = new Button(this, cx0 + 300 + 12 + BTN + 12, by, 230, BTN, 'Habilidad', {
      kind: 'ability',
      onClick: () => this.battle.doAbility(),
    });

    this.power = new PowerControl(
      this,
      POWER_X,
      by,
      POWER_W,
      {
        get: () => this.battle.core?.current.aimPower ?? 50,
        set: (p) => this.battle.setPower(p),
        enabled: () => this.canAct(),
      },
      (p) => designPoint(this, p),
    );
    this.powerHintShown = readFlag(POWER_HINT_KEY);
    this.fireBtn = new Button(this, W - PAD - 220, by, 220, BTN, '¡Fuego!', {
      kind: 'danger',
      title: true,
      size: 40,
      onClick: () => this.battle.doFire(),
    });

    // Pantallas táctiles: joystick (izquierda y derecha caminan, arriba salta) en el lado elegido en Ajustes.
    // Con teclado no cambia nada: A/D o flechas para caminar y J para saltar.
    if (hasTouch()) {
      const cssPerUnit = 1 / Math.max(this.scale.displayScale.x, 0.001);
      const r = joystickRadius(cssPerUnit);
      const cx = settings.joystickRight ? W - PAD - r - 16 : PAD + r + 16;
      const cy = by - 24 - r;
      this.joystick = new Joystick(this, cx, cy, r, {
        onDir: (d) => (this.moveDirValue = d),
        onJump: (d) => this.battle.doJump(d),
      });
      const b = this.joystick.bounds;
      this.zone(b.x, b.y, b.w, b.h);
      this.jumpAt = this.joystick.jumpPoint;
    }

    this.toastBg = this.add.graphics();
    this.toastText = txt(this, W / 2, 222, '', { origin: [0.5, 0.5], color: S.volt, align: 'center' });
    this.toastText.setVisible(false);
    this.toastBg.setVisible(false);
  }

  private makePanel(player: PlayerId, x: number, headDonor: string): TeamPanel {
    const y = PANEL_Y;
    const gfx = this.add.graphics();
    const portrait = this.add.image(x + 58, y + 58, 'atlas', `part_${headDonor}_head`);
    portrait.setScale(76 / Math.max(portrait.width, portrait.height));
    const name = txt(this, x + 150, y + 22, `Jugador ${player + 1}`, { origin: [0, 0.5], color: S.bone });
    const bar = new HealthBar(this, 0, y + 72, { barW: 170, barH: 32, player });
    bar.setPosition(x + 112 + bar.totalWidth / 2, y + 72);
    const iconY = y + 118;
    const resIcon = this.add.image(x + 122, iconY, 'atlas', 'item_shield').setScale(0.3);
    const resText = txt(this, x + 142, iconY, '', { origin: [0, 0.5], color: S.bone });
    const dmgIcon = this.add.image(x + 252, iconY, 'atlas', 'item_fist').setScale(0.3);
    const dmgText = txt(this, x + 272, iconY, '', { origin: [0, 0.5], color: S.bone });
    const abilityG = this.add.graphics();
    return { gfx, portrait, name, bar, resIcon, resText, dmgIcon, dmgText, abilityG, lastKey: '' };
  }

  private drawPanel(i: number, p: TeamPanel, active: boolean): void {
    const core = this.battle.core;
    const u = core.units[i];
    const x = i === 0 ? PAD : W - PAD - PANEL_W;
    const y = PANEL_Y;
    const key = [
      active,
      u.alive,
      u.abilityUsed,
      u.stats.resistance,
      u.stats.damage,
      settings.highContrast,
    ].join('|');
    if (key === p.lastKey) return;
    p.lastKey = key;
    const color = i === 0 ? C.p1 : C.p2;
    const g = p.gfx;
    g.clear();
    g.fillStyle(C.ink, 1).fillRoundedRect(x - 3, y - 3, PANEL_W + 6, PANEL_H + 6, 16);
    g.fillStyle(active ? 0x3a2f6b : C.night, 1).fillRoundedRect(x, y, PANEL_W, PANEL_H, 14);
    if (active) g.lineStyle(6, C.volt, 1).strokeRoundedRect(x + 3, y + 3, PANEL_W - 6, PANEL_H - 6, 12);
    // marco del retrato y ficha de forma (círculo = J1, rombo = J2)
    g.fillStyle(C.coal, 1).fillRoundedRect(x + 16, y + 16, 84, 84, 12);
    g.lineStyle(5, color, 1).strokeRoundedRect(x + 16, y + 16, 84, 84, 12);
    g.fillStyle(color, 1).lineStyle(4, C.ink, 1);
    const cx = x + 124;
    const cy = y + 22;
    if (i === 0) g.fillCircle(cx, cy, 13).strokeCircle(cx, cy, 13);
    else {
      const pts = [
        new Phaser.Geom.Point(cx, cy - 16),
        new Phaser.Geom.Point(cx + 16, cy),
        new Phaser.Geom.Point(cx, cy + 16),
        new Phaser.Geom.Point(cx - 16, cy),
      ];
      g.fillPoints(pts, true).strokePoints(pts, true);
    }
    p.name.setText(active ? `Turno de J${i + 1}` : `Jugador ${i + 1}`).setColor(active ? S.volt : S.bone);
    p.portrait.setAlpha(u.alive ? 1 : 0.4);
    const res = u.stats.resistance;
    const dmg = u.stats.damage - 100;
    p.resIcon.setVisible(res > 0);
    p.resText.setText(res > 0 ? `${res}%` : '').setVisible(res > 0);
    p.dmgIcon.setVisible(dmg > 0);
    p.dmgText.setText(dmg > 0 ? `+${dmg}%` : '').setVisible(dmg > 0);
    const ag = p.abilityG;
    ag.clear();
    if (u.ability) {
      // Rayo: brillante si se puede usar, apagado y tachado una vez usado.
      const ax = x + 388;
      const ay = y + 118;
      ag.fillStyle(u.abilityUsed ? C.disabled : 0x3fc8c0, 1).lineStyle(3, C.ink, 1);
      const pts = [
        new Phaser.Geom.Point(ax + 4, ay - 18),
        new Phaser.Geom.Point(ax - 10, ay + 2),
        new Phaser.Geom.Point(ax - 1, ay + 2),
        new Phaser.Geom.Point(ax - 5, ay + 18),
        new Phaser.Geom.Point(ax + 10, ay - 4),
        new Phaser.Geom.Point(ax + 1, ay - 4),
      ];
      ag.fillPoints(pts, true).strokePoints(pts, true);
      if (u.abilityUsed) ag.lineStyle(4, C.alarm, 1).lineBetween(ax - 14, ay - 16, ax + 14, ay + 16);
    }
  }

  /** Mueve el carrusel al siguiente arma que aún tenga munición. */
  private cycleWeapon(dir: 1 | -1): void {
    const core = this.battle.core;
    const u = core.current;
    const n = u.weapons.length;
    const at = u.weapons.indexOf(u.weapon);
    for (let k = 1; k <= n; k++) {
      const id = u.weapons[(at + dir * k + n * k) % n];
      if (id !== u.weapon && core.hasAmmo(u, id)) {
        this.battle.chooseWeapon(id);
        return;
      }
    }
  }

  /** Panel de viento: manga, "Viento N" y una flecha por nivel. */
  private drawWind(wnd: number): void {
    const v = windVisual(wnd);
    const g = this.windG;
    const bx = W / 2 - 294 + 162;
    g.clear();
    g.fillStyle(C.ink, 1).fillRoundedRect(bx, PANEL_Y, 310, 64, 12);
    this.windText
      .setPosition(bx + 66, PANEL_Y + 32)
      .setText(v.direction === 0 ? 'Viento 0' : `Viento ${v.sockLevel}`);
    const px = bx + 24;
    const py = PANEL_Y + 54;
    const top = PANEL_Y + 20;
    g.lineStyle(4, C.steel, 1).lineBetween(px, py, px, top);
    const t = settings.reduceEffects ? 0 : this.time.now / 1000;
    const droop = (Math.PI / 2) * (1 - v.sockLevel / 5) * 0.9;
    const dir = v.direction || 1;
    let x = px;
    let y = top;
    let ang = v.direction === 0 ? Math.PI / 2 : dir > 0 ? droop : Math.PI - droop;
    const inflate = 0.55 + v.sockLevel * 0.09;
    for (let i = 0; i < 4; i++) {
      const r0 = 9 * inflate * (1 - i * 0.14);
      const r1 = 9 * inflate * (1 - (i + 1) * 0.14);
      ang += Math.sin(t * 9 + i * 1.3) * 0.07 * v.sockLevel;
      const nx = x + Math.cos(ang) * 9;
      const ny = y + Math.sin(ang) * 9;
      const sx = -Math.sin(ang);
      const sy = Math.cos(ang);
      g.fillStyle(i % 2 ? C.bone : 0xff9a4d, 1);
      g.fillPoints(
        [
          new Phaser.Geom.Point(x + sx * r0, y + sy * r0),
          new Phaser.Geom.Point(nx + sx * r1, ny + sy * r1),
          new Phaser.Geom.Point(nx - sx * r1, ny - sy * r1),
          new Phaser.Geom.Point(x - sx * r0, y - sy * r0),
        ],
        true,
      );
      x = nx;
      y = ny;
    }
    for (let i = 0; i < 5; i++) {
      const ax = bx + 216 + i * 18;
      const on = i < v.arrows;
      g.fillStyle(on ? C.volt : C.disabled, on ? 1 : 0.35);
      const d = v.direction || 1;
      g.fillTriangle(ax + d * 8, PANEL_Y + 32, ax - d * 6, PANEL_Y + 20, ax - d * 6, PANEL_Y + 44);
    }
  }

  /** Queues the "¡Logro desbloqueado!" toast (never blocks the combat). */
  achievement(id: string): void {
    this.achToast.show(id);
  }

  /** Aviso de 1,2 s al empezar el turno: flechas y fuerza del viento nuevo. */
  windNotice(wnd: number): void {
    const v = windVisual(wnd);
    if (!v.notice) return;
    const g = this.noticeG.clear().setVisible(true);
    const cx = W / 2;
    const cy = 300;
    g.fillStyle(C.ink, 0.92).fillRoundedRect(cx - 270, cy - 44, 540, 88, 14);
    g.lineStyle(4, C.volt, 1).strokeRoundedRect(cx - 270, cy - 44, 540, 88, 14);
    for (let i = 0; i < v.arrows; i++) {
      const ax = cx - 250 + i * 34;
      g.fillStyle(C.volt, 1).fillTriangle(
        ax + v.direction * 14,
        cy,
        ax - v.direction * 10,
        cy - 20,
        ax - v.direction * 10,
        cy + 20,
      );
    }
    this.noticeText.setText(`Viento ${v.sockLevel}`).setVisible(true);
    this.noticeTimer?.remove();
    this.noticeTimer = this.time.delayedCall(1200, () => {
      this.noticeG.setVisible(false);
      this.noticeText.setVisible(false);
    });
  }

  toast(msg: string, ms = 1900): void {
    this.toastText.setText(msg).setVisible(true);
    const b = this.toastText.getBounds();
    this.toastBg.clear().setVisible(true);
    this.toastBg.fillStyle(C.ink, 0.95).fillRoundedRect(b.x - 28, b.y - 12, b.width + 56, b.height + 24, 12);
    this.toastText.setDepth(2);
    this.toastTimer?.remove();
    this.toastTimer = this.time.delayedCall(ms, () => {
      this.toastText.setVisible(false);
      this.toastBg.setVisible(false);
    });
  }

  /** Botón del escudo: con su contador; antes de su turno dice desde cuándo; usado, desaparece. */
  private updateShield(core: NonNullable<Battle['core']>): void {
    const left = core.current.items.escudo ?? 0;
    const def = ITEMS.escudo;
    this.shieldBtn.setVisible(left > 0);
    if (left <= 0) return;
    const early = core.turn.turnNumber < def.fromTurn;
    this.shieldBtn
      .setLabel(early ? `${def.name} · turno ${def.fromTurn}` : `${def.name} ×${left}`)
      .setEnabled(core.canUseItem('escudo'));
  }

  private toggleTauntMenu(): void {
    if (this.tauntPanel) this.closeTauntMenu();
    else this.openTauntMenu();
  }

  /**
   * Menú de burlas: grilla con las burlas de taunts.json y un botón de cerrar, en la mitad contraria a la criatura que
   * burla. Mientras está abierto la partida no avanza (el reloj del turno se detiene). Se cierra eligiendo una, con
   * "Cerrar", tocando fuera o con Esc.
   */
  openTauntMenu(): void {
    const core = this.battle.core;
    if (this.tauntPanel || !core || !this.canAct() || !this.battle.tauntReady()) return;
    const l = tauntMenuLayout(TAUNT_MENU.length, core.current.x, W, 900);
    this.battle.menuOpen = true;
    const hc = settings.highContrast;
    const v = sceneView(this);
    const outside = this.add.zone(v.left, v.top, v.w, v.h).setOrigin(0).setInteractive();
    outside.on('pointerup', () => this.closeTauntMenu());
    const g = this.add.graphics();
    g.fillStyle(C.night, hc ? 1 : 0.96).fillRoundedRect(l.x, l.y, l.w, l.h, 20);
    g.lineStyle(hc ? 6 : 4, hc ? C.bone : C.ink, 1).strokeRoundedRect(l.x, l.y, l.w, l.h, 20);
    const title = txt(this, l.x + 24, l.y + 18, 'Burlas', { title: true, size: 36, color: S.volt });
    const buttons = TAUNT_MENU.map(
      (t, i) =>
        new Button(this, l.cells[i].x, l.cells[i].y, l.cells[i].w, l.cells[i].h, t.label, {
          size: 32,
          onClick: () => {
            this.battle.tauntCurrent(t.id);
            this.closeTauntMenu();
          },
        }),
    );
    const close = new Button(this, l.close.x, l.close.y, l.close.w, l.close.h, 'Cerrar', {
      kind: 'danger',
      size: 32,
      onClick: () => this.closeTauntMenu(),
    });
    this.tauntPanel = [outside, g, title, ...buttons, close];
    this.tauntPanel.forEach((o, i) =>
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(50 + i * 0.01),
    );
  }

  closeTauntMenu(): void {
    // se destruyen en el cuadro siguiente: este mismo toque todavía las está recorriendo
    const parts = this.tauntPanel;
    if (parts) this.time.delayedCall(0, () => parts.forEach((o) => o.destroy()));
    parts?.forEach((o) => (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false));
    parts?.forEach((o) => o.disableInteractive?.());
    this.tauntPanel = null;
    this.battle.menuOpen = false;
  }

  /** True con el menú de burlas abierto (lo usan Battle y las pruebas). */
  get tauntMenuOpen(): boolean {
    return this.tauntPanel !== null;
  }

  /** Caja de la criatura del turno en coordenadas del HUD (el combate tiene su propia cámara con zoom). */
  private currentCreatureBox(): { x: number; y: number; w: number; h: number } | null {
    const core = this.battle.core;
    if (!core) return null;
    const u = core.current;
    const cam = this.battle.cameras.main;
    const toHud = (wx: number, wy: number) => {
      const sx = (wx - cam.worldView.x) * cam.zoom + cam.x;
      const sy = (wy - cam.worldView.y) * cam.zoom + cam.y;
      return this.cameras.main.getWorldPoint(sx, sy);
    };
    const a = toHud(u.x - 30, u.y - 160);
    const b = toHud(u.x + 30, u.y);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  }

  /** Dónde tocar para saltar (centro del control de salto, en coordenadas de diseño); lo usan las pruebas. */
  jumpTarget(): { x: number; y: number } | null {
    return this.jumpAt;
  }

  private canAct(): boolean {
    const core = this.battle.core;
    return (
      !!core &&
      core.phase === 'playing' &&
      core.clock.phase === 'aim' &&
      core.projectiles.length === 0 &&
      !this.battle.locked
    );
  }

  update(_t: number, delta: number): void {
    this.achToast.update(delta);
    const core = this.battle.core;
    if (!core) return;
    const u = core.current;
    const clock = core.clock;
    const secs = Math.ceil(clock.timeLeft);
    const urgent = clock.urgent;
    const canAct = this.canAct();
    this.power.update(delta / 1000);
    this.joystick?.update(this.currentCreatureBox());
    // Burlar se apaga durante el enfriamiento entre burlas (cambia con el tiempo, no con la clave de abajo)
    this.tauntBtn.setEnabled(canAct && this.battle.tauntReady());
    if (canAct && !this.powerHintShown) {
      this.powerHintShown = true;
      writeFlag(POWER_HINT_KEY);
      this.toast('POTENCIA: arrastra la barra o toca − y +', 3200);
    }

    // Paneles de equipo: las barras se animan en cada cuadro y el marco fijo solo se redibuja si cambia.
    this.panels.forEach((p, i) => {
      const unit = core.units[i];
      p.bar.setValue(unit.hp, unit.maxHp);
      p.bar.tick(delta);
      this.drawPanel(i, p, u.index === i && core.phase === 'playing');
    });

    const key = [
      u.index,
      secs,
      urgent,
      core.wind,
      u.weapon,
      JSON.stringify(u.ammo),
      u.abilityUsed,
      JSON.stringify(u.items),
      core.turn.turnNumber,
      u.aimPower,
      canAct,
      settings.highContrast,
    ].join('|');
    if (key === this.lastKey) return;
    this.lastKey = key;

    const startX = W / 2 - 294;
    // Reloj: normal = carbón; en los últimos 5 s = alarma con signos de exclamación
    this.timerBg.clear();
    this.timerBg.fillStyle(C.ink, 1).fillRoundedRect(startX, PANEL_Y, 150, 64, 12);
    this.timerBg
      .fillStyle(urgent ? C.alarm : C.coal, 1)
      .fillRoundedRect(startX + 3, PANEL_Y + 3, 144, 58, 10);
    this.timerText.setText(urgent ? `¡${secs}s!` : `${secs} s`).setColor(urgent ? S.ink : S.bone);

    // Viento: una manga que apunta, se infla y ondea con el viento, más una flecha por nivel (nunca solo color)
    this.drawWind(core.wind);

    for (let i = 0; i < this.weaponBtns.length; i++) {
      const wb = this.weaponBtns[i];
      const id = u.weapon;
      const label = wb.btn.data.get('label') as Phaser.GameObjects.Text;
      wb.btn.setVisible(!!id);
      wb.icon.setVisible(!!id);
      label.setVisible(!!id);
      if (!id) continue;
      wb.id = id;
      const def = WEAPONS[id];
      setIconFrame(wb.icon, def.icon, 56);
      label.setText(def.name);
      const left = u.ammo[id];
      this.ammoText.setText(left === undefined ? '∞' : `×${left}`).setColor(left === 0 ? S.alarm : S.volt);
      const sel = u.weapon === id;
      wb.btn.setSelected(sel).setEnabled(canAct);
      label.setColor(sel ? S.ink : S.bone);
      wb.btn.setLabel('');
    }

    this.updateShield(core);

    const ab = u.ability ? ABILITIES[u.ability] : undefined;
    if (!ab) {
      this.abilityBtn.setLabel('Sin habilidad').setEnabled(false);
    } else if (u.abilityUsed) {
      this.abilityBtn.setLabel('Habilidad usada').setEnabled(false);
    } else {
      this.abilityBtn.setLabel(`${ab.name}`).setEnabled(canAct);
    }

    this.fireBtn.setEnabled(canAct);
  }
}
