// Insignia del logro "Cabeza fría" (ach-headshot). No hay arte dibujado para ella, así que se arma con piezas reales del
// juego en el estilo de las otras insignias de logros: disco brillante con borde grueso de tinta, la cabeza de la Armadura
// del atlas principal en el centro y una mira encima. Sale en 96 y 192 px como los demás ach-*.
import sharp from 'sharp';
import fs from 'node:fs';

const INK = '#0F0E15';

/** Disco con borde de tinta, aro helado y brillo arriba (SVG de `s` px). */
function discSvg(s) {
  const r = s / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
    <defs>
      <radialGradient id="g" cx="40%" cy="35%" r="70%">
        <stop offset="0" stop-color="#3B6FB0"/><stop offset="0.7" stop-color="#1F3D70"/><stop offset="1" stop-color="#16294D"/>
      </radialGradient>
    </defs>
    <circle cx="${r}" cy="${r}" r="${r - s * 0.02}" fill="${INK}"/>
    <circle cx="${r}" cy="${r}" r="${r - s * 0.06}" fill="#9FE8FF"/>
    <circle cx="${r}" cy="${r}" r="${r - s * 0.11}" fill="url(#g)"/>
    <ellipse cx="${r * 0.82}" cy="${r * 0.52}" rx="${r * 0.42}" ry="${r * 0.2}" fill="#FFFFFF" opacity="0.18"/>
  </svg>`;
}

/** Mira: aro y cuatro marcas en rojo alarma con borde de tinta. */
function crosshairSvg(s) {
  const r = s / 2;
  const ring = r * 0.5;
  const t = s * 0.045;
  const ticks = [0, 90, 180, 270]
    .map((a) => {
      const rad = (a * Math.PI) / 180;
      const x1 = r + Math.cos(rad) * ring * 0.55;
      const y1 = r + Math.sin(rad) * ring * 0.55;
      const x2 = r + Math.cos(rad) * ring * 1.4;
      const y2 = r + Math.sin(rad) * ring * 1.4;
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
    <g fill="none" stroke-linecap="round">
      <g stroke="${INK}" stroke-width="${t * 2.2}"><circle cx="${r}" cy="${r}" r="${ring}"/>${ticks}</g>
      <g stroke="#FF5468" stroke-width="${t}"><circle cx="${r}" cy="${r}" r="${ring}"/>${ticks}</g>
    </g>
  </svg>`;
}

/** Recorta un frame del atlas principal (atlas.webp + atlas.json ya generados por build-assets). */
async function atlasFrame(name, out) {
  const atlas = JSON.parse(fs.readFileSync(`${out}/atlas.json`, 'utf8'));
  const f = atlas.frames[name].frame;
  return sharp(`${out}/${atlas.meta.image}`)
    .extract({ left: f.x, top: f.y, width: f.w, height: f.h })
    .png()
    .toBuffer();
}

/** Frames de la insignia para el atlas de interfaz: ach-headshot (96) y ach-headshot@2x (192). */
export async function headshotBadgeFrames(out = 'public/assets') {
  const head = await atlasFrame('part_armadura_head', out);
  const frames = [];
  for (const [i, s] of [96, 192].entries()) {
    const h = Math.round(s * 0.56);
    const headBuf = await sharp(head)
      .resize(h, h, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const buf = await sharp(Buffer.from(discSvg(s)))
      .composite([
        { input: headBuf, left: Math.round((s - h) / 2), top: Math.round((s - h) / 2 + s * 0.02) },
        { input: Buffer.from(crosshairSvg(s)), left: 0, top: 0 },
      ])
      .png()
      .toBuffer();
    frames.push({ name: `ach-headshot${i ? '@2x' : ''}`, buf, w: s, h: s, anchor: [s / 2, s / 2] });
  }
  return frames;
}
