import { describe, expect, it } from 'vitest';
import { SHIP_ORDER } from '@/content/ships';
import { idleInput } from '@/sim/bot';
import { ARENA, INTRO_TIME, RESPAWN_TIME, STEP } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import { damagePlayer } from '@/sim/player';
import type { PlayerInput } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, makeRun, steps } from '../helpers';

const press = (o: Partial<PlayerInput>): PlayerInput => ({ ...idleInput(), ...o });
const names = (events: SimEvent[]): string[] => events.map((e) => e.t);

/** Hits the ship as soon as it can be hurt again. */
const hurt = (w: World, amount: number): void => {
  w.player.invuln = 0;
  damagePlayer(w, amount, 0, 1);
};

describe('start of a flight', () => {
  it('the ship flies in on its own and cannot shoot yet', () => {
    const w = makeRun();
    steps(w, INTRO_TIME - 0.2, press({ moveX: 1, fire: true }));
    expect(w.phase).toBe('intro');
    expect(w.friendly.count).toBe(0);
    expect(w.player.x).toBe(0);
    steps(w, 0.4);
    expect(w.phase).toBe('fight');
    expect(w.player.z).toBeLessThan(ARENA.maxZ);
  });

  it('nothing can hurt the ship while it flies in', () => {
    const w = makeRun();
    expect(damagePlayer(w, 500, 0, 1)).toBe(false);
    expect(w.player.hull).toBe(w.player.stats.hull);
  });
});

describe('steering', () => {
  it('moves in all four directions', () => {
    for (const [moveX, moveZ] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const w = emptyRun();
      w.player.z = w.player.pz = -5;
      steps(w, 0.4, press({ moveX, moveZ }));
      expect(Math.sign(Math.round(w.player.x * 10))).toBe(moveX);
      expect(Math.sign(Math.round((w.player.z + 5) * 10))).toBe(moveZ);
    }
  });

  it('is not faster on the diagonal', () => {
    const straight = emptyRun();
    const diagonal = emptyRun();
    for (const w of [straight, diagonal]) w.player.z = 0;
    steps(straight, 0.5, press({ moveX: 1 }));
    steps(diagonal, 0.5, press({ moveX: 1, moveZ: -1 }));
    const speed = (w: World): number => Math.hypot(w.player.vx, w.player.vz);
    expect(speed(diagonal)).toBeCloseTo(speed(straight), 1);
  });

  it('answers within a tenth of a second', () => {
    for (const ship of SHIP_ORDER) {
      const w = emptyRun({ ship });
      steps(w, 0.1, press({ moveX: 1 }));
      expect(w.player.vx).toBeGreaterThan(w.player.stats.speed * 0.6);
    }
  });

  it('stays inside the arena from any direction, even while dashing', () => {
    for (const [moveX, moveZ] of [
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ] as const) {
      const w = emptyRun();
      for (let i = 0; i < 4; i++) {
        steps(w, 0.7, (x) => press({ moveX, moveZ, dash: x.player.dashCd <= 0 }));
        expect(Math.abs(w.player.x)).toBeLessThanOrEqual(ARENA.halfW);
        expect(w.player.z).toBeGreaterThanOrEqual(ARENA.minZ);
        expect(w.player.z).toBeLessThanOrEqual(ARENA.maxZ);
      }
    }
  });

  it('flies to the mouse pointer and stops there without shaking', () => {
    const w = emptyRun();
    const target = { x: 11, z: -8 };
    steps(w, 2, press({ target }));
    expect(w.player.x).toBeCloseTo(target.x, 1);
    expect(w.player.z).toBeCloseTo(target.z, 1);
    expect(Math.hypot(w.player.vx, w.player.vz)).toBeLessThan(0.2);
  });
});

describe('dash', () => {
  it('is a quick jump that shots pass through', () => {
    const w = emptyRun();
    w.shootHostile('orb', 0, 0.5, Math.PI, 20, 500);
    const events = steps(w, 0.25, press({ moveX: 1, dash: true }));
    expect(names(events)).toContain('dash');
    expect(w.player.x).toBeGreaterThan(8);
    expect(w.player.hull).toBe(w.player.stats.hull);
    expect(w.player.shield).toBe(w.player.stats.shield);
  });

  it('needs time to recharge', () => {
    const w = emptyRun();
    const { dashCooldown } = w.player.stats;
    const count = (seconds: number): number =>
      names(steps(w, seconds, press({ dash: true, moveX: w.player.x > 0 ? -1 : 1 }))).filter((t) => t === 'dash')
        .length;
    expect(count(dashCooldown * 0.9)).toBe(1);
    expect(count(dashCooldown * 0.3)).toBe(1);
  });

  it('works without a direction and goes to the side with more room', () => {
    const w = emptyRun();
    w.player.x = 15;
    steps(w, 0.2, press({ dash: true }));
    expect(w.player.x).toBeLessThan(12);
  });
});

describe('shield and hull', () => {
  it('the shield takes the hit first', () => {
    const w = emptyRun();
    hurt(w, 20);
    expect(w.player.shield).toBeCloseTo(w.player.stats.shield - 20);
    expect(w.player.hull).toBe(w.player.stats.hull);
    expect(names(w.drainEvents())).toEqual(['shieldHit']);
  });

  it('a breaking shield still softens the hit', () => {
    const w = emptyRun();
    w.player.shield = 10;
    hurt(w, 60);
    expect(w.player.shield).toBe(0);
    expect(w.player.stats.hull - w.player.hull).toBeCloseTo(50 * 0.7);
    expect(names(w.drainEvents())).toEqual(expect.arrayContaining(['shieldHit', 'shieldDown', 'hullHit']));
  });

  it('one mistake is one hit', () => {
    const w = emptyRun();
    damagePlayer(w, 5, 0, 1);
    expect(damagePlayer(w, 5, 0, 1)).toBe(false);
    steps(w, 0.6);
    expect(damagePlayer(w, 5, 0, 1)).toBe(true);
  });

  it('the shield comes back after a while, the hull does not', () => {
    const w = emptyRun();
    w.player.shield = 5;
    hurt(w, 60);
    const { hull } = w.player;
    steps(w, w.player.stats.shieldDelay - 0.3);
    expect(w.player.shield).toBe(0);
    const events = steps(w, 6);
    expect(w.player.shield).toBe(w.player.stats.shield);
    expect(names(events).filter((t) => t === 'shieldFull')).toHaveLength(1);
    expect(w.player.hull).toBe(hull);
  });

  it('difficulty changes how much a hit hurts', () => {
    const loss = (['cadet', 'pilot', 'ace', 'eclipse'] as const).map((difficulty) => {
      const w = emptyRun({ difficulty });
      hurt(w, 20);
      return w.player.stats.shield - w.player.shield;
    });
    expect(loss).toEqual([...loss].sort((a, b) => a - b));
    expect(loss[0]).toBeLessThan(20);
    expect(loss[3]).toBeGreaterThan(30);
  });
});

describe('losing a ship', () => {
  const destroy = (w: World): void => {
    w.player.shield = 0;
    hurt(w, 9999);
  };

  it('costs a life and some power, then the next ship flies in', () => {
    const w = emptyRun();
    Object.assign(w.player, { level: 4, missiles: 2, drones: 2, droneT: 20 });
    destroy(w);
    expect(w.player.alive).toBe(false);
    expect(w.player).toMatchObject({ lives: 2, level: 3, missiles: 1, drones: 0 });
    const events = steps(w, RESPAWN_TIME + 1.2);
    expect(names(events)).toContain('respawn');
    expect(w.player.alive).toBe(true);
    expect(w.player.hull).toBe(w.player.stats.hull);
    expect(w.player.shield).toBe(w.player.stats.shield);
    expect(w.player.z).toBeLessThan(ARENA.maxZ);
  });

  /** Flies to whatever floats around, like a pilot who wants it back. */
  const fetch = (w: World): PlayerInput => {
    const item = w.pickups.count > 0 ? w.pickups.items[0]! : null;
    if (!item) return idleInput();
    const dx = item.x - w.player.x;
    const dz = item.z - w.player.z;
    return press({ moveX: Math.abs(dx) < 0.3 ? 0 : Math.sign(dx), moveZ: Math.abs(dz) < 0.3 ? 0 : Math.sign(dz) });
  };

  it.each(SHIP_ORDER)('leaves its power behind, and the next %s can still catch it', (ship) => {
    for (const [x, z] of [
      [-ARENA.halfW, ARENA.maxZ],
      [ARENA.halfW, ARENA.maxZ],
      [0, ARENA.minZ],
      [6, 0],
    ] as const) {
      const w = emptyRun({ ship });
      Object.assign(w.player, { level: 4, missiles: 2, x, px: x, z, pz: z });
      hurt(w, 10_000);
      hurt(w, 10_000);
      expect(w.player.alive).toBe(false);
      steps(w, RESPAWN_TIME + 7, fetch);
      expect(w.player, `lost at ${x}, ${z}`).toMatchObject({ alive: true, level: 4, missiles: 2 });
    }
  });

  it('leaves nothing behind when there was nothing to lose', () => {
    const w = emptyRun();
    Object.assign(w.player, { level: 1, missiles: 0 });
    hurt(w, 10_000);
    hurt(w, 10_000);
    expect(w.player.alive).toBe(false);
    expect(w.pickups.count).toBe(0);
  });

  it('the new ship is safe for a moment', () => {
    const w = emptyRun();
    destroy(w);
    steps(w, RESPAWN_TIME + 1);
    expect(damagePlayer(w, 10, 0, 1)).toBe(false);
    steps(w, 2.4);
    expect(damagePlayer(w, 10, 0, 1)).toBe(true);
  });

  it('power never drops below the start', () => {
    const w = emptyRun({ lives: 5 });
    for (let i = 0; i < 3; i++) {
      destroy(w);
      steps(w, 6);
    }
    expect(w.player).toMatchObject({ level: 1, missiles: 0, alive: true });
  });

  it('the flight is over when no ship is left', () => {
    const w = emptyRun({ lives: 1 });
    destroy(w);
    const events = steps(w, 4);
    expect(w.phase).toBe('over');
    expect(w.finished).toBe(true);
    expect(names(events).filter((t) => t === 'gameOver')).toHaveLength(1);
    const { time } = w;
    steps(w, 1);
    expect(w.time).toBe(time);
  });
});

describe('Overdrive', () => {
  const full = (upgrades = {}): World => {
    const w = emptyRun({ upgrades });
    w.player.overdrive = 1;
    return w;
  };
  const go = press({ overdrive: true });

  it('needs a full meter', () => {
    const w = emptyRun();
    w.player.overdrive = 0.99;
    steps(w, 0.1, go);
    expect(w.player.overdriveT).toBe(0);
  });

  it('slows the enemy but not the player', () => {
    const w = full();
    const shot = w.shootHostile('orb', 10, -40, Math.PI, 10)!;
    steps(w, 0.05, go);
    steps(w, 0.6);
    const before = shot.z;
    steps(w, 1);
    expect(shot.z - before).toBeGreaterThan(3);
    expect(shot.z - before).toBeLessThan(5);
    const { x } = w.player;
    steps(w, 0.5, press({ moveX: 1 }));
    expect(w.player.x - x).toBeGreaterThan(8);
  });

  it('fires faster', () => {
    const shots = (w: World, input: PlayerInput): number => {
      const before = w.stats.shots;
      steps(w, 2, input);
      return w.stats.shots - before;
    };
    const normal = shots(emptyRun(), press({ fire: true }));
    const w = full();
    steps(w, STEP, go);
    expect(shots(w, press({ fire: true })) / normal).toBeCloseTo(1.75, 1);
  });

  it('ends on its own and empties the meter', () => {
    const w = full();
    const events = steps(w, w.player.stats.overdriveTime + 0.2, go);
    expect(events.filter((e) => e.t === 'overdrive')).toEqual([
      { t: 'overdrive', on: true },
      { t: 'overdrive', on: false },
    ]);
    expect(w.player.overdrive).toBe(0);
    steps(w, 1);
    expect(w.hostileScale).toBeCloseTo(1, 2);
  });

  it('ends when the ship is lost', () => {
    const w = full();
    steps(w, 1, go);
    w.player.shield = 0;
    hurt(w, 9999);
    const events = steps(w, 0.1);
    expect(w.player.overdriveT).toBe(0);
    expect(w.player.overdrive).toBe(0);
    expect(events).toContainEqual({ t: 'overdrive', on: false });
  });

  it('ends when the sector is won, so the way home is not in slow motion', () => {
    const w = full({ overdrive: 5 });
    steps(w, 0.5, go);
    w.setPhase('outro');
    steps(w, 1);
    expect(w.player.overdriveT).toBe(0);
    expect(w.hostileScale).toBeGreaterThan(0.95);
  });

  it('an upgrade makes it last longer', () => {
    expect(full({ overdrive: 5 }).player.stats.overdriveTime).toBeGreaterThan(full().player.stats.overdriveTime + 3);
  });
});

describe('the way home', () => {
  it('the ship leaves towards the sun and the sector counts as clear', () => {
    const w = emptyRun();
    w.setPhase('outro');
    const events = steps(w, 7);
    expect(w.phase).toBe('complete');
    expect(w.player.z).toBeLessThan(-60);
    expect(names(events).filter((t) => t === 'sectorClear')).toHaveLength(1);
  });

  it('nothing can hurt the ship any more', () => {
    const w = emptyRun();
    w.setPhase('outro');
    steps(w, 1);
    expect(damagePlayer(w, 100, 0, 1)).toBe(false);
  });
});
