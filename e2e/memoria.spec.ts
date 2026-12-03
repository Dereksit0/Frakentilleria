import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { core, mutateCore, openBattle, skipSplash, tap, waitScene } from './helpers';

/**
 * Memoria al cargar y durante una partida completa (menú → combate con disparos de todas las armas → resumen → revancha).
 * Lo que se mide desde la página:
 *  - texturas: suma de ancho × alto × 4 de cada textura de Phaser (lo que ocupa decodificada; en WebGL además hay una
 *    copia en la GPU de ese mismo tamaño);
 *  - audio: muestras decodificadas de WebAudio (32 bits por muestra y canal);
 *  - lienzo: el canvas del juego (búfer de dibujo);
 *  - montón de JavaScript: solo en Chromium (`performance.memory`).
 * El resultado queda en docs/auditoria/memoria-<MEM_LABEL>-<proyecto>.json.
 */
interface Sample {
  at: string;
  texturesMB: number;
  textures: number;
  audioMB: number;
  canvasMB: number;
  heapMB: number | null;
  totalMB: number;
}

async function sample(page: Page, at: string): Promise<Sample> {
  const s = await page.evaluate(() => {
    interface Src {
      width: number;
      height: number;
    }
    const g = (
      window as unknown as {
        __game: {
          textures: { getTextureKeys(): string[]; get(k: string): { source: Src[] } };
          cache: { audio: { getKeys(): string[]; get(k: string): unknown } };
          canvas: HTMLCanvasElement;
        };
      }
    ).__game;
    let tex = 0;
    const keys = g.textures.getTextureKeys();
    for (const k of keys) for (const src of g.textures.get(k).source) tex += src.width * src.height * 4;
    let audio = 0;
    for (const k of g.cache.audio.getKeys()) {
      const b = g.cache.audio.get(k) as { length?: number; numberOfChannels?: number } | null;
      if (b && typeof b.length === 'number' && typeof b.numberOfChannels === 'number')
        audio += b.length * b.numberOfChannels * 4;
    }
    const canvas = g.canvas.width * g.canvas.height * 4;
    const heap =
      (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
    return { tex, textures: keys.length, audio, canvas, heap };
  });
  const mb = (n: number) => Math.round((n / 1048576) * 10) / 10;
  return {
    at,
    texturesMB: mb(s.tex),
    textures: s.textures,
    audioMB: mb(s.audio),
    canvasMB: mb(s.canvas),
    heapMB: s.heap === null ? null : mb(s.heap),
    totalMB: mb(s.tex + s.audio + s.canvas + (s.heap ?? 0)),
  };
}

const ALL = ['canon', 'mortero', 'bazuca', 'granada', 'mazo', 'tesla', 'hielo', 'pocion'];

/** Dispara un turno con el arma dada y espera a que pase el turno. */
async function shoot(page: Page, weapon: string): Promise<void> {
  const turn = await core<number>(page, '(c) => c.turn.turnNumber');
  await mutateCore(
    page,
    `(c) => {
      const u = c.current;
      u.weapons = ['${weapon}']; u.weapon = '${weapon}'; u.ammo = {};
      u.hp = u.maxHp; c.units[1 - u.index].hp = c.units[1 - u.index].maxHp;
      c.setAim(u.side < 0 ? 50 : 130, 60);
      c.fire();
    }`,
  );
  await expect
    .poll(() => core<number>(page, '(c) => c.turn.turnNumber'), { timeout: 60_000, intervals: [250] })
    .toBeGreaterThan(turn);
}

test('memoria al cargar y durante una partida completa', async ({ page }, info) => {
  test.setTimeout(420_000);
  const name = info.project.name;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (name === 'android-baja') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  const samples: Sample[] = [];
  const touch = name !== 'pc';

  await page.goto('/');
  await skipSplash(page);
  await page.waitForTimeout(1500);
  samples.push(await sample(page, 'al cargar (menú)'));
  await openBattle(page, touch);
  samples.push(await sample(page, 'primer combate'));
  for (const w of ALL) await shoot(page, w);
  samples.push(await sample(page, 'tras 8 disparos (todas las armas)'));

  // fin de la partida: J2 cae y se abre el resumen
  await mutateCore(page, '(c) => { c.units[1].hp = 0; c.units[1].alive = false; }');
  await waitScene(page, 'Result', 60_000);
  await page.waitForTimeout(1000);
  samples.push(await sample(page, 'resumen'));

  await tap(page, 360, 792, touch); // Revancha
  await waitScene(page, 'Battle');
  await page.waitForTimeout(1500);
  for (const w of ALL.slice(0, 4)) await shoot(page, w);
  samples.push(await sample(page, 'revancha tras 4 disparos'));

  mkdirSync('docs/auditoria', { recursive: true });
  const label = process.env.MEM_LABEL ?? 'actual';
  writeFileSync(`docs/auditoria/memoria-${label}-${name}.json`, JSON.stringify(samples, null, 2) + '\n');
  console.log(name, JSON.stringify(samples));
  expect(errors).toEqual([]);
});
