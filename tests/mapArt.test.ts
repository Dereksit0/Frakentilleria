import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/core/data';
import { mapArtFiles, staleMapTextures } from '../src/ui/mapArt';

describe('arte de un solo mapa en memoria', () => {
  it('cada mapa con arte de imagen tiene sus archivos con claves propias', () => {
    for (const m of MAPS) {
      const files = mapArtFiles(m);
      for (const [key] of files) expect(key.split(':')[1]).toBe(m.id);
      const images = m.layers.filter((l) => l.kind === 'image').length + (m.terrain.kind === 'image' ? 1 : 0);
      expect(files).toHaveLength(images);
    }
  });

  it('libera las capas, el terreno y los degradados de los otros mapas y nada más', () => {
    const keys = [
      'atlas',
      'logo',
      'terrain-canvas',
      'layer:vertedero:sky',
      'layer:vertedero:far',
      'terrain:vertedero',
      'layer:cementerio:far',
      'terrain:cementerio',
      'grad:cementerio:sky',
      'layer:fabrica:bg',
    ];
    expect(staleMapTextures(keys, 'cementerio').sort()).toEqual(
      ['layer:fabrica:bg', 'layer:vertedero:far', 'layer:vertedero:sky', 'terrain:vertedero'].sort(),
    );
    expect(staleMapTextures(keys, 'vertedero')).not.toContain('terrain-canvas');
  });
});
