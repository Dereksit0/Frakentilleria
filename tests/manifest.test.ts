import fs from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

interface Manifest {
  start_url: string;
  scope: string;
  display: string;
  orientation: string;
  icons: { src: string; sizes: string; purpose?: string }[];
}
const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8')) as Manifest;

describe('app instalada (manifest)', () => {
  it('cada ícono existe y mide exactamente lo que declara', async () => {
    for (const icon of manifest.icons) {
      const meta = await sharp(`public/${icon.src}`).metadata();
      expect(`${meta.width}x${meta.height}`, icon.src).toBe(icon.sizes);
    }
  });

  it('tiene íconos de 192 y 512 y uno enmascarable', () => {
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });

  it('abre a pantalla completa, en horizontal y dentro de su propio alcance', () => {
    expect(manifest.display).toBe('fullscreen');
    expect(manifest.orientation).toBe('landscape');
    expect(manifest.start_url.startsWith(manifest.scope)).toBe(true);
  });

  it('el ícono de la pantalla de inicio de iOS es cuadrado de 180', async () => {
    const meta = await sharp('public/assets/apple-touch-icon.png').metadata();
    expect([meta.width, meta.height]).toEqual([180, 180]);
  });
});
