// Pantalla de carga: el arte trae el cañón en el centro, a la altura del logo. Aquí se baja SOLO la columna central (el
// cañón, su chispa y su sombra) SPLASH_DROP px, fundiendo sus bordes con el fondo, para que quede una separación visible
// con el logo sin tocar las esquinas, los tornillos ni las costuras del arte. Se corre dentro de `npm run assets` o sola:
// `node scripts/splash.mjs`.
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';

/** Cuánto baja el cañón (px de diseño, sobre 1600×900). */
export const SPLASH_DROP = 150;
/**
 * Columna que se mueve (x de diseño), con bordes fundidos. A la derecha es ancha solo a la altura de la chispa (para
 * borrarla entera) y más abajo se angosta para no tocar el engrane del fondo.
 */
const X0 = 480;
const X1 = 1150;
const FEATHER_L = 100;
const FEATHER_R = 60;
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const rightEdge = (y) => lerp(1150, 1085, (y - 430) / 50);
/**
 * Fila más alta que se copia en los bordes de la columna: arriba de ella hay costuras de los parches de las esquinas que no
 * deben duplicarse. Bajo esas filas el fondo es liso, así que repetirlas no se nota.
 */
const minRow = (x) => Math.max(lerp(200, 0, (x - 560) / 60), lerp(0, 130, (x - 1030) / 50));
/** Filas del arte que bajan (de 0 a CUT); abajo se funden en BOTTOM_FADE px con lo que había. */
const CUT = 620;
const BOTTOM_FADE = 80;

const smooth = (t) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

export async function buildSplash(
  raw = 'assets/raw/screens/splashscreen.png',
  outFile = 'public/assets/screens/splashscreen.webp',
) {
  const { data, info } = await sharp(raw)
    .resize({ width: 1600 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;
  const out = Buffer.from(data);
  for (let y = SPLASH_DROP; y < Math.min(h, CUT + SPLASH_DROP); y++) {
    const wy = smooth((CUT + SPLASH_DROP - y) / BOTTOM_FADE);
    const x1 = rightEdge(y);
    for (let x = X0; x < X1; x++) {
      const sy = Math.round(Math.max(y - SPLASH_DROP, minRow(x)));
      const wx = smooth(Math.min((x - X0) / FEATHER_L, (x1 - 1 - x) / FEATHER_R));
      const k = wx * wy;
      if (k <= 0) continue;
      const d = (y * w + x) * ch;
      const s = (sy * w + x) * ch;
      for (let c = 0; c < ch; c++) out[d + c] = Math.round(data[d + c] * (1 - k) + data[s + c] * k);
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: ch } })
    .webp({ quality: 80 })
    .toFile(outFile);
  return { width: w, height: h };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = await buildSplash();
  console.log(`splash: ${r.width}x${r.height}, cañón ${SPLASH_DROP} px más abajo`);
}
