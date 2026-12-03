import Phaser from 'phaser';
import { isMobile } from '../ui/device';
import { enterFullscreen } from '../ui/fullscreen';
import { H, S, W } from '../ui/theme';
import { settings } from '../ui/settings';
import { txt } from '../ui/widgets';
import { LOGO_MAX_W, LOGO_Y, SPLASH_FILL, splashLayout } from '../ui/model/splash';
import { sceneView } from '../ui/stage';

export function coverImage(scene: Phaser.Scene, key: string): Phaser.GameObjects.Image {
  const img = scene.add.image(W / 2, H / 2, key);
  const s = Math.max(W / img.width, H / img.height);
  return img.setScale(s);
}

export class Splash extends Phaser.Scene {
  constructor() {
    super('Splash');
  }

  create(): void {
    const v = sceneView(this);
    // relleno del color del borde del arte (se ve arriba y abajo en pantallas muy altas)
    this.add.rectangle(0, 0, W, H, SPLASH_FILL).setOrigin(0);
    const bg = this.textures.exists('bg-splash') ? this.add.image(W / 2, H / 2, 'bg-splash') : null;
    // En pantallas altas el fondo se agranda y el cañón sube: el logo se acomoda encima de él y el texto debajo.
    let logoH = 0;
    let logo: Phaser.GameObjects.Image | null = null;
    if (this.textures.exists('logo')) {
      logo = this.add.image(W / 2, LOGO_Y, 'logo');
      logo.setScale(Math.min(LOGO_MAX_W / logo.width, 1));
      logoH = logo.displayHeight;
    }
    const place = splashLayout(v, logoH);
    logo?.setY(place.logoY);
    // el fondo se escala aquí (no como los fondos de las demás pantallas, que solo cubren): ver splashLayout
    bg?.setScale(place.bgScale);
    const hint = txt(this, W / 2, place.hintY, 'Toca para empezar', {
      origin: [0.5, 0.5],
      color: S.bone,
      stroke: true,
    });
    if (!settings.reduceEffects) {
      this.tweens.add({ targets: hint, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
      this.cameras.main.fadeIn(400, 15, 14, 21);
    }
    let done = false;
    const next = () => {
      if (done) return;
      done = true;
      this.scene.start('Menu');
    };
    // La pantalla completa pide un gesto: se ofrece en el primer toque, solo en teléfonos y tabletas, y no se insiste después.
    this.input.once('pointerup', () => {
      if (isMobile()) void enterFullscreen();
      next();
    });
    this.input.keyboard?.once('keydown', next);
    this.time.delayedCall(2600, next);
    // la portada solo se ve una vez: su fondo (5.5 MB decodificado) se libera al salir
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.textures.exists('bg-splash')) this.textures.remove('bg-splash');
    });
  }
}
