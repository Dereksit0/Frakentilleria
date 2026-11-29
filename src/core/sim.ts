import { Battle } from './battle';
import { planShot, type BotLevel } from './bot';
import { MAPS, WORLD } from './data';
import { buildTerrain } from './maps';
import { Rng } from './rng';
import type { Rules } from './tuning';
import { randomSelection } from './stats';
import { JUMP_COST } from './unit';

export interface WeaponTally {
  damage: number;
  picks: number;
  hits: number;
}
export interface MatchResult {
  seed: number;
  map: string;
  winner: number | null;
  rounds: number;
  turns: number;
  /** true si la partida seguía en juego al agotarse el tiempo máximo (turno atascado). */
  timedOut: boolean;
  /** Segundos de juego simulados (los bots no dudan: una persona tarda más por turno). */
  seconds: number;
  /** Turnos en los que de verdad se disparó un arma. */
  shots: number;
  /** Disparos que dañaron al rival. */
  hitShots: number;
  /** Quien dañó primero al rival, o null si nadie lo hizo. */
  firstBlow: 0 | 1 | null;
  /** True si el ganador llegó a tener 40 % o menos de la vida del rival. */
  comeback: boolean;
  /** True si alguien llegó a tener 40 % o menos de la vida del rival. */
  hadUnderdog: boolean;
  damage: [number, number];
  byWeapon: Record<string, WeaponTally>;
  /** Saltos de los bots (saltan cuando una caminata no avanza). */
  jumps: number;
  /** Caminatas que no avanzaron ni saltando (la criatura no pudo moverse hacia donde quería). */
  blockedWalks: number;
  /** Turnos en que el experto no encontró ningún tiro que dañe al rival con ninguna de sus armas. */
  noShotTurns: number;
}
export interface SimOptions {
  levels: readonly [BotLevel, BotLevel];
  /** Mapa fijo; por defecto rota entre MAPS según la semilla. */
  mapId?: string;
  maxSeconds?: number;
  /** Reglas que se cambian para barridos de balance. */
  rules?: Partial<Rules>;
  /** false = jugar sin los obstáculos y peligros del mapa (comparaciones de balance). */
  hazards?: boolean;
  /** Alfa decodificado por mapa con terreno de imagen (quien llama decodifica los PNG). */
  arts?: Record<string, { alpha: Uint8Array; w: number; h: number }>;
  /** Se llama después de cada paso de la simulación (para revisar invariantes en las pruebas). */
  observe?: (b: Battle) => void;
}

const DT = 1 / 30;
const COMEBACK_RATIO = 0.4;
const WALK_BURST = 1.2;

/** Juega una partida completa entre dos bots. Determinista para (semilla, opciones). */
export function runMatch(seed: number, opts: SimOptions): MatchResult {
  const rng = new Rng(seed);
  const botRng = new Rng(seed ^ 0x9e3779b9);
  const map = (opts.mapId ? MAPS.find((m) => m.id === opts.mapId) : undefined) ?? MAPS[seed % MAPS.length];
  const terrain = buildTerrain(map, WORLD, opts.arts?.[map.id]);
  if (opts.hazards === false) terrain.hazards = [];
  const b = new Battle({
    seed,
    terrain,
    spawns: map.spawns,
    midline: map.midline,
    selections: [randomSelection(rng), randomSelection(rng)],
  });
  Object.assign(b.rules, opts.rules);
  const res: MatchResult = {
    seed,
    map: map.id,
    winner: null,
    timedOut: false,
    seconds: 0,
    rounds: 0,
    turns: 0,
    shots: 0,
    hitShots: 0,
    firstBlow: null,
    comeback: false,
    hadUnderdog: false,
    damage: [0, 0],
    byWeapon: {},
    jumps: 0,
    blockedWalks: 0,
    noShotTurns: 0,
  };
  const underdog = [false, false];
  const last: [string | undefined, string | undefined] = [undefined, undefined];
  const limit = opts.maxSeconds ?? 3000;
  const check = (): void => {
    for (const i of [0, 1] as const) {
      const me = b.units[i];
      const foe = b.units[1 - i];
      if (me.alive && foe.alive && me.hp <= foe.hp * COMEBACK_RATIO) underdog[i] = true;
    }
  };
  const tick = (): void => {
    b.update(DT);
    opts.observe?.(b);
    t += DT;
  };

  let t = 0;
  let lastTurn = -1;
  let fired = false;
  let snap: [number, number] = [0, 0];
  let weapon = '';
  let walked = 0;
  while (b.phase === 'playing' && t < limit) {
    if (b.turn.turnNumber !== lastTurn) {
      lastTurn = b.turn.turnNumber;
      res.turns++;
      fired = false;
      walked = 0;
      check();
    }
    const u = b.current;
    if (!fired && b.clock.phase === 'aim') {
      let plan = planShot(b, botRng, opts.levels[u.index], last[u.index]);
      // Se reposiciona con un par de caminatas cortas cuando nada alcanza desde aquí; si un obstáculo no la deja avanzar,
      // salta hacia el mismo lado.
      while (plan.walk !== 0 && walked < 2 && b.phase === 'playing') {
        walked++;
        const x0 = u.x;
        for (let s = 0; s < WALK_BURST / DT && b.clock.canMove(); s++) {
          b.move(plan.walk, DT);
          tick();
        }
        const atLine = plan.walk === -u.side && (u.side < 0 ? u.x >= u.maxX - 1 : u.x <= u.minX + 1);
        if (Math.abs(u.x - x0) < 4 && !atLine && b.clock.moveLeft >= JUMP_COST) {
          u.facing = plan.walk;
          if (b.jump()) {
            res.jumps++;
            for (let s = 0; s < 3 / DT && !u.grounded && b.phase === 'playing'; s++) tick();
          }
          if (Math.abs(u.x - x0) < 4) res.blockedWalks++;
        }
        plan = planShot(b, botRng, opts.levels[u.index], last[u.index]);
      }
      if (opts.levels[u.index] === 'experto' && plan.score <= 0) res.noShotTurns++;
      b.selectWeapon(plan.weapon);
      b.setAim(plan.angle, plan.power);
      weapon = plan.weapon;
      last[u.index] = weapon;
      fired = b.fire();
      if (fired) {
        res.shots++;
        (res.byWeapon[weapon] ??= { damage: 0, picks: 0, hits: 0 }).picks++;
      }
    }
    const turnBefore = b.turn.turnNumber;
    tick();
    // Turno que acaba de cerrar: el daño al rival se le atribuye al arma disparada.
    if (b.turn.turnNumber !== turnBefore || b.phase !== 'playing') {
      const owner = (turnBefore - 1) % 2;
      const dealt = b.stats.damage[owner] - snap[owner];
      if (fired && dealt > 0) {
        res.hitShots++;
        const tally = (res.byWeapon[weapon] ??= { damage: 0, picks: 0, hits: 0 });
        tally.damage += dealt;
        tally.hits++;
      }
      if (dealt > 0 && res.firstBlow === null) res.firstBlow = owner as 0 | 1;
      // El daño que hace el otro jugador fuera de su turno solo puede venir de un charco.
      const other = 1 - owner;
      const lingering = b.stats.damage[other] - snap[other];
      if (lingering > 0) {
        (res.byWeapon.pocion ??= { damage: 0, picks: 0, hits: 0 }).damage += lingering;
        if (res.firstBlow === null) res.firstBlow = other as 0 | 1;
      }
      snap = [b.stats.damage[0], b.stats.damage[1]];
      check();
    }
  }
  res.timedOut = b.phase === 'playing';
  res.seconds = t;
  res.winner = b.result?.winner ?? null;
  res.rounds = b.round;
  res.damage = [b.stats.damage[0], b.stats.damage[1]];
  res.hadUnderdog = underdog[0] || underdog[1];
  res.comeback = res.winner !== null && underdog[res.winner];
  return res;
}

export interface Summary {
  matches: number;
  /** Porcentaje (0 a 100) de victorias de quien dio el primer golpe, entre partidas con primer golpe y ganador. */
  firstBlowWinPct: number;
  drawPct: number;
  avgRounds: number;
  avgTurns: number;
  avgDamagePerTurn: number;
  /** Porcentaje de disparos que dañaron al rival. */
  hitTurnPct: number;
  /** Partidas ganadas por alguien que llegó a tener 40 % o menos de la vida del rival (sobre todas las partidas). */
  comebackPct: number;
  weapons: Record<string, { damageShare: number; pickShare: number; hitPct: number }>;
}

export function aggregate(results: MatchResult[]): Summary {
  const n = results.length;
  const decided = results.filter((r) => r.winner !== null && r.firstBlow !== null);
  const firstWins = decided.filter((r) => r.winner === r.firstBlow).length;
  const totalDamage = results.reduce((a, r) => a + r.damage[0] + r.damage[1], 0);
  const shots = results.reduce((a, r) => a + r.shots, 0);
  const turns = results.reduce((a, r) => a + r.turns, 0);
  const tally: Record<string, WeaponTally> = {};
  for (const r of results)
    for (const [id, w] of Object.entries(r.byWeapon)) {
      const t = (tally[id] ??= { damage: 0, picks: 0, hits: 0 });
      t.damage += w.damage;
      t.picks += w.picks;
      t.hits += w.hits;
    }
  const weapons: Summary['weapons'] = {};
  const dmgSum = Object.values(tally).reduce((a, w) => a + w.damage, 0);
  for (const [id, w] of Object.entries(tally))
    weapons[id] = {
      damageShare: dmgSum > 0 ? w.damage / dmgSum : 0,
      pickShare: shots > 0 ? w.picks / shots : 0,
      hitPct: w.picks > 0 ? (100 * w.hits) / w.picks : 0,
    };
  return {
    matches: n,
    firstBlowWinPct: decided.length > 0 ? (100 * firstWins) / decided.length : 0,
    drawPct: (100 * results.filter((r) => r.winner === null).length) / n,
    avgRounds: results.reduce((a, r) => a + r.rounds, 0) / n,
    avgTurns: turns / n,
    avgDamagePerTurn: turns > 0 ? totalDamage / turns : 0,
    hitTurnPct: shots > 0 ? (100 * results.reduce((a, r) => a + r.hitShots, 0)) / shots : 0,
    comebackPct: (100 * results.filter((r) => r.comeback).length) / n,
    weapons,
  };
}
