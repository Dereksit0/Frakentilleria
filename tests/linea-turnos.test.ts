import { describe, expect, it } from 'vitest';
import { aimPreview } from '../src/core/aim';
import { Battle } from '../src/core/battle';
import { MAPS, WEAPONS, WORLD } from '../src/core/data';
import { buildTerrain } from '../src/core/maps';
import type { Selection } from '../src/core/stats';
import { loadMapArts } from './helpers/mapArt';

/**
 * La línea de puntería en muchos turnos seguidos: en cada turno, para el jugador que apunta, con cada arma y después de
 * cambiar ángulo y potencia, la vista previa tiene varios puntos, todos finitos, y empieza junto a la criatura.
 */
const A: Selection = { head: 'armadura', torso: 'maniqui', arms: 'juguete', legs: 'maniqui' };
const B: Selection = { head: 'juguete', torso: 'refri', arms: 'armadura', legs: 'espantapajaros' };

function previewOf(b: Battle) {
  const u = b.current;
  return aimPreview(
    { x: u.x, y: u.y, angle: u.aimAngle, power: u.aimPower, weapon: u.weapon, wind: b.windNow },
    b.terrain,
  );
}

describe('la línea de puntería existe en cada turno', () => {
  it.each(MAPS.map((m) => [m.id] as const))('%s: 40 turnos alternando jugadores y armas', async (id) => {
    const arts = await loadMapArts();
    const map = MAPS.find((m) => m.id === id)!;
    const b = new Battle({
      seed: 11,
      terrain: buildTerrain(map, WORLD, arts[map.id]),
      spawns: map.spawns,
      midline: map.midline,
      selections: [A, B],
    });
    const weapons = Object.keys(WEAPONS);
    for (let turn = 0; turn < 40 && b.phase === 'playing'; turn++) {
      const u = b.current;
      expect(u.index).toBe(turn % 2);
      u.weapons = weapons;
      u.ammo = {};
      for (const w of [weapons[turn % weapons.length], weapons[(turn + 3) % weapons.length]]) {
        expect(b.selectWeapon(w)).toBe(true);
        for (const [angle, power] of [
          [u.side < 0 ? 40 : 140, 50],
          [u.side < 0 ? 70 : 110, 90],
          [u.side < 0 ? 10 : 170, 20],
        ]) {
          b.setAim(angle, power);
          const pts = previewOf(b);
          expect(pts.length, `${id} turno ${turn} ${w}`).toBeGreaterThanOrEqual(2);
          for (const p of pts) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
          expect(Math.hypot(pts[0].x - u.x, pts[0].y - u.y)).toBeLessThan(140);
        }
      }
      // los dos quedan con vida para que la partida siga
      for (const c of b.units) c.hp = c.maxHp;
      b.forceEndTurn();
      b.update(1 / 60);
      b.drainEvents();
    }
  });

  it('una puntería no finita (un toque con coordenadas inválidas) se ignora y la línea sigue', async () => {
    const map = MAPS[0];
    const b = new Battle({
      seed: 2,
      terrain: buildTerrain(map, WORLD, (await loadMapArts())[map.id]),
      spawns: map.spawns,
      midline: map.midline,
      selections: [A, B],
    });
    b.setAim(45, 60);
    b.setAim(Number.NaN, 60);
    b.setAim(45, Number.NaN);
    b.setAim(Infinity, -Infinity);
    expect(b.current.aimAngle).toBe(45);
    expect(b.current.aimPower).toBe(60);
    expect(previewOf(b).length).toBeGreaterThan(2);
  });
});
