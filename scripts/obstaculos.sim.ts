import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { Battle } from '../src/core/battle';
import type { BotLevel } from '../src/core/bot';
import { MAPS } from '../src/core/data';
import { aggregate, runMatch, type MatchResult } from '../src/core/sim';
import { loadMapArts } from '../tests/helpers/mapArt';

/**
 * Obstáculos: SIM_N partidas por mapa (1000 por defecto) entre bots que caminan y saltan. Por mapa reporta:
 * - criaturas atrapadas: pasos en que una criatura viva quedó con el cuerpo dentro del terreno, y caminatas que no
 *   avanzaron ni saltando;
 * - tiros imposibles: turnos en que el experto no encontró ningún tiro que dañe al rival;
 * - el balance: primer golpe, remontadas, empates y duración.
 * SIM_OUT: archivo base (escribe .json y .md).
 */
const PAIRS: [BotLevel, BotLevel][] = [
  ['experto', 'experto'],
  ['novato', 'novato'],
  ['experto', 'novato'],
];

it('obstaculos', async () => {
  const n = Number(process.env.SIM_N ?? 1000);
  const arts = await loadMapArts();
  const rows = [];
  for (const m of MAPS) {
    let embedded = 0;
    let steps = 0;
    const rs: MatchResult[] = [];
    for (let i = 0; i < n; i++) {
      rs.push(
        runMatch(7000 + i, {
          levels: PAIRS[i % PAIRS.length],
          mapId: m.id,
          arts,
          observe: (b: Battle) => {
            steps++;
            for (const u of b.units)
              if (
                u.alive &&
                u.grounded &&
                b.terrain.isSolid(u.x, u.y - 40) &&
                b.terrain.isSolid(u.x, u.y - 90)
              )
                embedded++;
            b.drainEvents();
          },
        }),
      );
    }
    const s = aggregate(rs);
    const turns = rs.reduce((a, r) => a + r.turns, 0);
    rows.push({
      map: m.id,
      matches: n,
      firstBlowWinPct: s.firstBlowWinPct,
      comebackPct: s.comebackPct,
      drawPct: s.drawPct,
      avgSeconds: rs.reduce((a, r) => a + r.seconds, 0) / n,
      avgTurns: s.avgTurns,
      timedOut: rs.filter((r) => r.timedOut).length,
      embeddedSteps: embedded,
      steps,
      jumps: rs.reduce((a, r) => a + r.jumps, 0),
      blockedWalks: rs.reduce((a, r) => a + r.blockedWalks, 0),
      noShotTurns: rs.reduce((a, r) => a + r.noShotTurns, 0),
      turns,
    });
  }
  const f = (v: number, d = 1) => v.toFixed(d);
  const md = [
    '## Obstáculos: simulación por mapa',
    '',
    `${n} partidas por mapa entre bots que caminan y saltan (experto-experto, novato-novato y experto-novato).`,
    '',
    '| Mapa | Partidas | Sin terminar | Pasos con una criatura dentro del terreno | Caminatas bloqueadas (ni saltando) | Turnos sin tiro posible | Saltos | Gana quien da el primer golpe | Remontadas | Empates | Duración media |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.map} | ${r.matches} | ${r.timedOut} | ${r.embeddedSteps} de ${r.steps} | ${r.blockedWalks} | ${r.noShotTurns} de ${r.turns} turnos | ${r.jumps} | ${f(r.firstBlowWinPct)} % | ${f(r.comebackPct)} % | ${f(r.drawPct)} % | ${f(r.avgSeconds, 0)} s |`,
    ),
    '',
  ].join('\n');
  console.log(md);
  if (process.env.SIM_OUT) {
    writeFileSync(`${process.env.SIM_OUT}.json`, JSON.stringify(rows, null, 2) + '\n');
    writeFileSync(`${process.env.SIM_OUT}.md`, md);
  }
}, 3_600_000);
