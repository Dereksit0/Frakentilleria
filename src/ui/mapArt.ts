import type Phaser from 'phaser';
import type { MapDef } from '../core/maps';

/** Texturas propias de un mapa: sus capas de fondo, su arte de terreno y los degradados de cielo que se generan en combate. */
const MAP_TEXTURE = /^(layer|terrain|grad):([^:]+)(:|$)/;

/** Pares [clave de textura, archivo] del arte de un mapa (capas de imagen y terreno de imagen). */
export function mapArtFiles(m: MapDef): [string, string][] {
  const files: [string, string][] = [];
  for (const l of m.layers) if (l.kind === 'image' && l.src) files.push([`layer:${m.id}:${l.id}`, l.src]);
  if (m.terrain.kind === 'image' && m.terrain.src) files.push([`terrain:${m.id}`, m.terrain.src]);
  return files;
}

/** De todas las texturas cargadas, las que son de otro mapa y se pueden liberar. */
export function staleMapTextures(keys: readonly string[], mapId: string): string[] {
  return keys.filter((k) => {
    const m = MAP_TEXTURE.exec(k);
    return m !== null && m[2] !== mapId;
  });
}

/**
 * Deja en memoria solo el arte del mapa que se va a jugar: libera el de los otros mapas (cada capa de 1600×900 ocupa
 * 5.5 MB decodificada, y otro tanto en la GPU) y pone en cola lo que falte del elegido. Se llama desde `preload()`.
 */
export function loadMapArt(scene: Phaser.Scene, m: MapDef): void {
  for (const k of staleMapTextures(scene.textures.getTextureKeys(), m.id)) scene.textures.remove(k);
  scene.load.setPath('assets/');
  for (const [key, src] of mapArtFiles(m)) if (!scene.textures.exists(key)) scene.load.image(key, src);
}
