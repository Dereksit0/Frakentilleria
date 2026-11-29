import { GRAVITY } from './ballistics';
import { ITEMS, WEAPONS } from './data';
import { solveRig, worldBox } from './rig';
import { abilityFor, computeStats, weaponsFor, type Selection, type Stats } from './stats';
import type { Terrain } from './terrain';

/** El arma base infinita que toda criatura tiene. */
export const BASE_WEAPON = 'canon';
export const WALK_SPEED = 150; // px/s con 100 % de movilidad
/**
 * Salto: sube unos 108 px y avanza unos 156 px (velocidad vertical JUMP_SPEED, horizontal JUMP_FORWARD, gravedad 900).
 * Alcanza para pasar los obstáculos de los mapas (hasta 60 px de alto) y las lápidas angostas.
 */
export const JUMP_SPEED = 440;
export const JUMP_FORWARD = 160;
/**
 * Tiempo de caminar que gasta un salto: lo mismo que se tarda en caminar la distancia que cubre (unos 156 px a 150 px/s).
 * Así saltar no es una forma gratis de moverse más lejos que caminando.
 */
export const JUMP_COST = 1;
/** El centro del círculo de golpe queda a esta altura sobre los pies. */
export const UNIT_CENTER_OFFSET = 60;
export const UNIT_RADIUS = 48;
/** Escala con la que se dibujan las criaturas en combate: el rig (en px del arte) pasa al mundo con ella. */
export const CREATURE_SCALE = 0.34;
/** Margen alrededor de la caja de la cabeza para contar un headshot (px del mundo). */
const HEAD_PAD = 3;

/** Caja de la cabeza relativa a los pies, mirando a la derecha [x0, y0, x1, y1] (px del mundo), sacada del rig. */
export function headBoxOf(sel: Selection): [number, number, number, number] {
  const [x0, y0, x1, y1] = worldBox(solveRig(sel).head);
  return [x0 * CREATURE_SCALE, y0 * CREATURE_SCALE, x1 * CREATURE_SCALE, y1 * CREATURE_SCALE];
}

/** True si el punto (x, y) del mundo cae en la cabeza de la criatura (reflejada según hacia dónde mira). */
export function inHead(u: Pick<Unit, 'x' | 'y' | 'facing' | 'head'>, x: number, y: number): boolean {
  const [a, y0, b, y1] = u.head;
  const [x0, x1] = u.facing > 0 ? [a, b] : [-b, -a];
  const dx = x - u.x;
  const dy = y - u.y;
  return dx >= x0 - HEAD_PAD && dx <= x1 + HEAD_PAD && dy >= y0 - HEAD_PAD && dy <= y1 + HEAD_PAD;
}

/** Centro de la cabeza en el mundo. */
export function headCenter(u: Pick<Unit, 'x' | 'y' | 'facing' | 'head'>): { x: number; y: number } {
  const [a, y0, b, y1] = u.head;
  const cx = (a + b) / 2;
  return { x: u.x + (u.facing > 0 ? cx : -cx), y: u.y + (y0 + y1) / 2 };
}
/**
 * Medio ancho del cuerpo sólido de una criatura (px). Sale del ensamble: el torso mide unos 150 px y las criaturas se dibujan
 * a escala 0.34, o sea unos 51 px de cuerpo, 26 por lado. El círculo de golpe (UNIT_RADIUS) es más grande a propósito: sirve para los tiros, esto para caminar.
 */
export const BODY_HALF_WIDTH = 26;
/** Lo más cerca que pueden estar dos criaturas (de centro a centro). */
export const BODY_GAP = BODY_HALF_WIDTH * 2;

/**
 * Movimiento horizontal contra el cuerpo de la otra criatura: devuelve dónde queda `x` cuando quiere ir a `desiredX`.
 * Una criatura a la izquierda (`moverIsLeft`) nunca queda más allá de `otherX − BODY_GAP` y una a la derecha nunca antes de `otherX + BODY_GAP`,
 * sin importar lo grande del paso (no hay túnel). Alejarse siempre es gratis; si ya están encimadas no puede avanzar más.
 */
export function resolveHorizontalMove(
  x: number,
  otherX: number,
  desiredX: number,
  moverIsLeft: boolean,
): number {
  if (moverIsLeft) {
    if (desiredX <= x) return desiredX;
    return Math.min(desiredX, Math.max(x, otherX - BODY_GAP));
  }
  if (desiredX >= x) return desiredX;
  return Math.max(desiredX, Math.min(x, otherX + BODY_GAP));
}

/** Devuelve a su lado a dos criaturas encimadas (o cruzadas), de forma simétrica alrededor del punto medio. */
export function separateBodies(leftX: number, rightX: number): [number, number] {
  if (leftX < rightX && rightX - leftX >= BODY_GAP) return [leftX, rightX];
  const mid = (leftX + rightX) / 2;
  return [mid - BODY_GAP / 2, mid + BODY_GAP / 2];
}
const WORLD_MARGIN = 20;

/**
 * Límites de la mitad del mapa de un lado (-1 izquierda, +1 derecha) dada la línea central `midline`.
 * Cada mitad termina a medio cuerpo de la línea, así entre las dos criaturas siempre quedan al menos BODY_GAP px.
 */
export function halfBounds(side: -1 | 1, midline: number, width: number): { min: number; max: number } {
  return side < 0
    ? { min: WORLD_MARGIN, max: midline - BODY_HALF_WIDTH }
    : { min: midline + BODY_HALF_WIDTH, max: width - WORLD_MARGIN };
}

/** Lo más lejos hacia la línea central que puede quedar `x` para la criatura `u`. */
function towardMidline(u: Unit, x: number): number {
  return u.side < 0 ? Math.min(x, u.maxX) : Math.max(x, u.minX);
}

/**
 * Devuelve a su mitad a una criatura que pasó la línea central y anula la velocidad que la empuja hacia ella (la que la
 * aleja se conserva). Solo recorta el lado de la línea: el borde exterior sigue siendo el vacío. True si la recortó.
 */
export function confineToHalf(u: Unit): boolean {
  const x = towardMidline(u, u.x);
  const pushing = u.side < 0 ? u.vx > 0 : u.vx < 0;
  if (x === u.x && !(pushing && x === (u.side < 0 ? u.maxX : u.minX))) return false;
  u.x = x;
  if (pushing) u.vx = 0;
  return true;
}
/** Una criatura lanzada que pasa tanto del borde lateral se da por perdida. */
const OUT_OF_WORLD = 40;

export interface Unit {
  index: number;
  /** Lado de la arena donde empezó: -1 izquierda, +1 derecha. El orden de las dos criaturas nunca cambia. */
  side: -1 | 1;
  selection: Selection;
  stats: Stats;
  /** Caja de la cabeza relativa a los pies mirando a la derecha (ver headBoxOf). */
  head: [number, number, number, number];
  x: number;
  /** Límites de su mitad del mapa (ver halfBounds): nunca pasa de `maxX` si está a la izquierda ni de `minX` si está a la derecha. */
  minX: number;
  maxX: number;
  /** Posición de los pies (primera fila sólida al estar de pie). */
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  alive: boolean;
  grounded: boolean;
  /** Punto más alto (y más chica) desde que dejó el suelo. */
  peakY: number;
  weapons: string[];
  weapon: string;
  aimAngle: number;
  aimPower: number;
  ability: string | undefined;
  abilityUsed: boolean;
  shield: number;
  /** Usos que le quedan de cada ítem (items.json): el escudo, una vez por partida. */
  items: Record<string, number>;
  /** Firmeza: las explosiones no la empujan hasta su próximo turno. */
  anchored: boolean;
  damageBoost: number;
  frozenTurns: number;
  /** Píxeles caminados en el turno (alimentan la dispersión de la puntería). */
  moved: number;
  /** Disparos que quedan por arma limitada (el cañón infinito no aparece). */
  ammo: Record<string, number>;
  /** Turnos de aturdimiento pendientes (los pone un golpe). */
  stunTurns: number;
  /** True durante el turno en que aplica el aturdimiento. */
  stunActive: boolean;
  /** Lanzada por una explosión: puede salir por un lado y morir (vacío). */
  launched: boolean;
  /** Ya rebotó en un resorte este turno. */
  sprung: boolean;
}

export interface StepResult {
  landed: boolean;
  fallDistance: number;
  fellOut: boolean;
}

export function createUnit(index: number, selection: Selection, x: number, y: number): Unit {
  const stats = computeStats(selection);
  const weapons = [BASE_WEAPON, ...weaponsFor(selection).filter((id) => id !== BASE_WEAPON)];
  return {
    index,
    side: index === 0 ? -1 : 1,
    selection,
    stats,
    head: headBoxOf(selection),
    x,
    minX: -Infinity,
    maxX: Infinity,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: stats.hp,
    maxHp: stats.hp,
    alive: true,
    grounded: true,
    peakY: y,
    weapons,
    weapon: weapons[0],
    aimAngle: 45,
    aimPower: 60,
    ability: abilityFor(selection),
    abilityUsed: false,
    shield: 0,
    items: Object.fromEntries(Object.entries(ITEMS).map(([id, it]) => [id, it.uses])),
    anchored: false,
    damageBoost: 0,
    frozenTurns: 0,
    moved: 0,
    ammo: Object.fromEntries(
      weapons.filter((id) => WEAPONS[id].ammo !== undefined).map((id) => [id, WEAPONS[id].ammo as number]),
    ),
    stunTurns: 0,
    stunActive: false,
    launched: false,
    sprung: false,
  };
}

export function jumpUnit(u: Unit, speed = JUMP_SPEED, forward = JUMP_FORWARD): boolean {
  if (!u.grounded || !u.alive) return false;
  u.grounded = false;
  u.vy = -speed;
  u.vx = u.facing * forward;
  u.peakY = u.y;
  return true;
}

function startFalling(u: Unit): void {
  u.grounded = false;
  u.vx = 0;
  u.vy = 0;
  u.peakY = u.y;
}

function walk(u: Unit, terrain: Terrain, dx: number, other: Unit | null): void {
  let nx = towardMidline(u, Math.min(Math.max(u.x + dx, WORLD_MARGIN), terrain.width - WORLD_MARGIN));
  if (other) nx = resolveHorizontalMove(u.x, other.x, nx, u.side < 0);
  const climb = 3 + Math.abs(dx) * 1.6;
  const fromY = Math.floor(u.y - climb);
  const gy = terrain.surfaceY(nx, fromY);
  if (gy !== null && gy === fromY) return; // pared demasiado empinada para subir
  u.x = nx;
  if (gy !== null && gy <= u.y + 4) {
    u.y = gy;
  } else {
    startFalling(u);
  }
}

/**
 * Avanza una criatura dt segundos. `dir` es la entrada de caminar (solo cuenta si está en el suelo).
 * No toca el terreno; modifica la unidad.
 */
export function stepUnit(
  u: Unit,
  terrain: Terrain,
  dt: number,
  dir: -1 | 0 | 1,
  gravityScale = 1,
  other: Unit | null = null,
): StepResult {
  const res: StepResult = { landed: false, fallDistance: 0, fellOut: false };
  if (!u.alive) return res;

  if (u.grounded) {
    if (dir !== 0) {
      u.facing = dir;
      walk(u, terrain, dir * WALK_SPEED * (u.stats.mobility / 100) * dt, other);
    }
    if (u.grounded && !terrain.isSolid(u.x, u.y) && !terrain.isSolid(u.x, u.y + 1)) startFalling(u);
    if (u.grounded) return res;
  }

  // En el aire
  u.vy += GRAVITY * gravityScale * dt;
  let nx = u.x + u.vx * dt;
  if (other) {
    const blocked = resolveHorizontalMove(u.x, other.x, nx, u.side < 0);
    if (blocked !== nx) u.vx = 0; // se detuvo contra el rival: el empuje no sigue
    nx = blocked;
  }
  const kept = towardMidline(u, nx);
  if (kept !== nx) {
    u.vx = 0; // llegó a la línea central: el empuje no la cruza
    nx = kept;
  }
  const side = u.vx >= 0 ? 14 : -14;
  if (u.vx !== 0 && terrain.isSolid(nx + side, u.y - 30)) {
    // Choca de costado: lanzada por una explosión, se frena; en un salto solo no avanza este paso y sigue en cuanto
    // supera la altura del obstáculo (si no, saltar pegada a un muro la dejaría atorada saltando en vertical).
    if (u.launched) u.vx = 0;
  } else if (u.launched) {
    u.x = nx;
    if (nx < -OUT_OF_WORLD || nx > terrain.width + OUT_OF_WORLD) res.fellOut = true;
  } else u.x = Math.min(Math.max(nx, WORLD_MARGIN), terrain.width - WORLD_MARGIN);
  const ny = u.y + u.vy * dt;
  u.peakY = Math.min(u.peakY, u.y, ny);
  if (ny >= u.y) {
    const gy = terrain.surfaceY(u.x, u.y);
    if (gy !== null && gy <= ny) {
      u.y = gy;
      u.vx = 0;
      u.vy = 0;
      u.grounded = true;
      u.launched = false;
      res.landed = true;
      res.fallDistance = gy - u.peakY;
      u.peakY = gy;
      return res;
    }
  }
  u.y = ny;
  if (u.y > terrain.height + 100) res.fellOut = true;
  return res;
}
