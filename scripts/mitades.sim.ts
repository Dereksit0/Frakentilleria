import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { Battle } from '../src/core/battle';
import type { BotLevel } from '../src/core/bot';
import { MAPS, WEAPONS } from '../src/core/data';
import { runMatch } from '../src/core/sim';
import { BODY_GAP } from '../src/core/unit';
import { loadMapArts } from '../tests/helpers/mapArt';

/**
 * Mitades del mapa: miles de partidas entre bots en los tres mapas. Primero partidas normales (cada criatura con las armas
 * de sus piezas) y después una tanda por arma en la que las dos solo pueden usar esa (munición infinita), para que también
 * se usen las que el bot casi no elige. En cada paso revisa que ninguna criatura viva cruce la línea central de su mapa y
 * que entre las dos haya siempre al menos BODY_GAP px. Cualquier cruce se reporta con su semilla.
 */
it('mitades', async () => {
  const arts = await loadMapArts();
  const N_MIX = Number(process.env.SIM_N_MIX ?? 1000);
  const N_WEAPON = Number(process.env.SIM_N ?? 150);
  const EPS = 1e-6;
  const pairs: [BotLevel, BotLevel][] = [
    ['experto', 'experto'],
    ['novato', 'experto'],
    ['novato', 'novato'],
  ];
  let matches = 0;
  let steps = 0;
  let crossings = 0;
  let tooClose = 0;
  let minGap = Infinity;
  let closestToLine = Infinity;
  const examples: string[] = [];
  const rows: string[] = [];

  const play = (seed: number, onlyWeapon: string | null): void => {
    const map = MAPS[seed % MAPS.length];
    let armed = false;
    runMatch(seed, {
      levels: pairs[seed % pairs.length],
      mapId: map.id,
      arts,
      observe: (b: Battle) => {
        if (onlyWeapon && !armed) {
          armed = true;
          for (const u of b.units) {
            u.weapons = [onlyWeapon];
            u.weapon = onlyWeapon;
            u.ammo = {};
          }
        }
        steps++;
        const [l, r] = b.units[0].side < 0 ? [b.units[0], b.units[1]] : [b.units[1], b.units[0]];
        for (const u of [l, r]) {
          if (!u.alive) continue;
          const over = u.side < 0 ? u.x - (b.midline - BODY_GAP / 2) : b.midline + BODY_GAP / 2 - u.x;
          closestToLine = Math.min(closestToLine, -over);
          if (over > EPS) {
            crossings++;
            if (examples.length < 10)
              examples.push(
                `cruce: semilla ${seed} ${map.id} arma=${onlyWeapon ?? 'mezcla'} J${u.index + 1} x=${u.x.toFixed(1)}`,
              );
          }
        }
        if (l.alive && r.alive) {
          const gap = r.x - l.x;
          minGap = Math.min(minGap, gap);
          if (gap < BODY_GAP - EPS) {
            tooClose++;
            if (examples.length < 10)
              examples.push(`muy cerca: semilla ${seed} ${map.id} distancia=${gap.toFixed(1)}`);
          }
        }
        b.drainEvents();
      },
    });
    matches++;
  };

  for (let s = 0; s < N_MIX; s++) play(51000 + s, null);
  rows.push(`partidas normales (armas de sus piezas): ${N_MIX}`);
  for (const id of Object.keys(WEAPONS)) {
    const before = crossings + tooClose;
    for (let s = 0; s < N_WEAPON; s++) play(73000 + s * 7, id);
    rows.push(`solo ${id.padEnd(8)}: ${N_WEAPON} partidas, problemas=${crossings + tooClose - before}`);
  }
  const out = [
    'MITADES DEL MAPA (bots, los tres mapas)',
    ...rows,
    `total: ${matches} partidas, ${steps} pasos revisados`,
    `cruces de la línea central: ${crossings}`,
    `veces más cerca que ${BODY_GAP} px: ${tooClose}`,
    `distancia mínima vista entre las dos criaturas: ${minGap.toFixed(1)} px`,
    `lo más cerca de la línea que llegó una criatura: ${closestToLine.toFixed(2)} px antes de su límite`,
    ...examples,
    '',
  ].join('\n');
  if (process.env.SIM_OUT) writeFileSync(process.env.SIM_OUT, out);
  console.log(out);
  if (crossings + tooClose > 0) throw new Error(out);
});
