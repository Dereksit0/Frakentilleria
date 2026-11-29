import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { BotLevel } from '../src/core/bot';
import { MAPS } from '../src/core/data';
import { aggregate, runMatch, type MatchResult } from '../src/core/sim';
import { loadMapArts } from '../tests/helpers/mapArt';

/**
 * Métricas de balance generales y por mapa, para comparar antes y después de un cambio de reglas:
 * primer golpe, remontadas, empates y duración (segundos de juego de bots, turnos y rondas).
 *   SIM_N     partidas por mapa (por defecto 300), repartidas entre experto-experto, novato-novato y experto-novato
 *   SIM_SEED  primera semilla (por defecto 5000)
 *   SIM_OUT   archivo base sin extensión: escribe <SIM_OUT>.json y <SIM_OUT>.md
 *   SIM_TITLE título de la tabla
 */
const PAIRS: [BotLevel, BotLevel][] = [
  ['experto', 'experto'],
  ['novato', 'novato'],
  ['experto', 'novato'],
];

export interface BalanceRow {
  scope: string;
  matches: number;
  firstBlowWinPct: number;
  comebackPct: number;
  drawPct: number;
  avgSeconds: number;
  avgTurns: number;
  avgRounds: number;
  timedOut: number;
  hitTurnPct: number;
}

function row(scope: string, rs: MatchResult[]): BalanceRow {
  const s = aggregate(rs);
  return {
    scope,
    matches: s.matches,
    firstBlowWinPct: s.firstBlowWinPct,
    comebackPct: s.comebackPct,
    drawPct: s.drawPct,
    avgSeconds: rs.reduce((a, r) => a + r.seconds, 0) / rs.length,
    avgTurns: s.avgTurns,
    avgRounds: s.avgRounds,
    timedOut: rs.filter((r) => r.timedOut).length,
    hitTurnPct: s.hitTurnPct,
  };
}

it('balance', async () => {
  const n = Number(process.env.SIM_N ?? 300);
  const seed0 = Number(process.env.SIM_SEED ?? 5000);
  const arts = await loadMapArts();
  const all: MatchResult[] = [];
  const rows: BalanceRow[] = [];
  for (const m of MAPS) {
    const rs = Array.from({ length: n }, (_, i) =>
      runMatch(seed0 + i, { levels: PAIRS[i % PAIRS.length], mapId: m.id, arts }),
    );
    all.push(...rs);
    rows.push(row(m.id, rs));
  }
  rows.unshift(row('general', all));
  const f = (v: number, d = 1) => v.toFixed(d);
  const md = [
    `## ${process.env.SIM_TITLE ?? 'Balance'}`,
    '',
    `${n} partidas por mapa (experto-experto, novato-novato y experto-novato en partes iguales), semillas ${seed0}..${seed0 + n - 1}.`,
    '',
    '| | Partidas | Gana quien da el primer golpe | Remontadas | Empates | Duración media | Turnos | Rondas | Sin terminar | Turnos con acierto |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.scope} | ${r.matches} | ${f(r.firstBlowWinPct)} % | ${f(r.comebackPct)} % | ${f(r.drawPct)} % | ${f(r.avgSeconds, 0)} s | ${f(r.avgTurns)} | ${f(r.avgRounds)} | ${r.timedOut} | ${f(r.hitTurnPct)} % |`,
    ),
    '',
  ].join('\n');
  console.log(md);
  if (process.env.SIM_OUT) {
    writeFileSync(`${process.env.SIM_OUT}.json`, JSON.stringify(rows, null, 2) + '\n');
    writeFileSync(`${process.env.SIM_OUT}.md`, md);
  }
}, 3_600_000);
