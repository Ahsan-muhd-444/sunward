import { describe, expect, it } from 'vitest';
import { estimateDps, LANCE, MAX_LEVEL, PULSE, SCATTER, WEAPON_ORDER } from '@/content/weapons';
import { idleInput } from '@/sim/bot';
import { LIMITS } from '@/sim/config';
import type { Enemy, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps, type RunOptions } from '../helpers';

const FIRE = { ...idleInput(), fire: true };

/** A practice target that never moves, shoots or dies. */
const dummy = (w: World, x: number, z: number, o: Partial<Enemy> = {}): Enemy => {
  const e = w.spawnEnemy('brood', x, z, { state: 99, hp: 1e9, maxHp: 1e9, ...o })!;
  return e;
};
/** Keeps targets where they are: their own behaviour would move them. */
const hold = (w: World, seconds: number, targets: [Enemy, number, number][]): void => {
  steps(w, seconds, () => {
    for (const [e, x, z] of targets) Object.assign(e, { x, z, hx: x, hz: z, timer: 0, fireT: 99, b: 99 });
    return FIRE;
  });
};

const dps = (o: RunOptions & { weapon: WeaponId; level: number; missiles?: number }): number => {
  const w = emptyRun(o);
  w.player.level = o.level;
  w.player.missiles = o.missiles ?? 0;
  const e = dummy(w, 0, -22);
  hold(w, 6, [[e, 0, -22]]);
  return (1e9 - e.hp) / 6;
};

describe('main weapons', () => {
  it.each(WEAPON_ORDER)('%s gets stronger with every level', (weapon) => {
    const values = Array.from({ length: MAX_LEVEL }, (_, i) => dps({ weapon, level: i + 1 }));
    for (let i = 1; i < values.length; i++) expect(values[i]! / values[i - 1]!).toBeGreaterThan(1.04);
    expect(values[4]! / values[0]!).toBeGreaterThan(2);
    // The table used to size boss health must stay close to what really happens.
    values.forEach((v, i) => {
      const guess = estimateDps({
        weapon,
        level: i + 1,
        missiles: 0,
        drones: 0,
        stats: { damage: 1, fireRate: 1, missileDamage: 1 },
      });
      expect(Math.abs(v - guess) / guess, `${weapon} level ${i + 1}: ${v.toFixed(0)} instead of ${guess}`).toBeLessThan(
        0.15,
      );
    });
  });

  it('every level has numbers that make sense', () => {
    for (const guns of [PULSE, SCATTER]) {
      expect(guns).toHaveLength(MAX_LEVEL);
      for (const g of guns) {
        expect(g.interval).toBeGreaterThan(0.05);
        for (const m of g.muzzles) expect(m.dmg * m.speed * m.life * m.r).toBeGreaterThan(0);
        // Left and right are the same.
        expect(Math.abs(g.muzzles.reduce((sum, m) => sum + m.x, 0))).toBeLessThan(1e-9);
        expect(Math.abs(g.muzzles.reduce((sum, m) => sum + m.angle, 0))).toBeLessThan(1e-9);
      }
    }
    expect(LANCE).toHaveLength(MAX_LEVEL);
  });

  it('upgrades for damage and fire rate add up', () => {
    const plain = dps({ weapon: 'pulse', level: 2 });
    const better = dps({ weapon: 'pulse', level: 2, upgrades: { damage: 5, rate: 5 } });
    expect(better / plain).toBeCloseTo(1.4 * 1.3, 1);
  });

  it('can be fired for minutes without running out of shots', () => {
    const w = emptyRun({ weapon: 'scatter', upgrades: { rate: 5 } });
    Object.assign(w.player, { level: 5, missiles: 3, drones: 2, droneT: 999, overdriveT: 60 });
    let most = 0;
    steps(w, 20, (x) => {
      most = Math.max(most, x.friendly.count);
      return FIRE;
    });
    expect(most).toBeGreaterThan(40);
    expect(most).toBeLessThan(LIMITS.friendlyShots * 0.8);
  });
});

describe('shots', () => {
  it('never jump over a thin target', () => {
    // Bolts move more than half a unit per step. Try many distances so every phase of the step is hit.
    for (let i = 0; i < 40; i++) {
      const w = emptyRun({ weapon: 'pulse' });
      const mite = w.spawnEnemy('mite', 0, -10 - i * 0.11, { hp: 1, r: 0.12, heading: Math.PI, age: -99 })!;
      const { z } = mite;
      steps(w, 0.6, () => {
        Object.assign(mite, mite.dead ? {} : { x: 0, z });
        return FIRE;
      });
      expect(w.stats.kills, `target at ${z.toFixed(2)}`).toBe(1);
    }
  });

  it('a piercing bolt hits two ships, but each only once', () => {
    const w = emptyRun({ weapon: 'pulse' });
    w.player.level = 5;
    const front = dummy(w, 0, -14, { r: 0.7 });
    const back = dummy(w, 0, -26, { r: 0.7 });
    hold(w, 1.2, [
      [front, 0, -14],
      [back, 0, -26],
    ]);
    expect(1e9 - front.hp).toBeGreaterThan(0);
    expect(1e9 - back.hp).toBeGreaterThan(0);
    expect(back.hp).toBeGreaterThan(front.hp);
  });

  it('cannot hit things that are still far above the fight', () => {
    const w = emptyRun({ weapon: 'pulse' });
    const e = dummy(w, 0, -14, { y: 6 });
    hold(w, 0.8, [[e, 0, -14]]);
    expect(e.hp).toBe(1e9);
  });

  it('disappear at the edge of the world', () => {
    const w = emptyRun({ weapon: 'scatter' });
    w.player.level = 5;
    steps(w, 1, FIRE);
    expect(w.friendly.count).toBeGreaterThan(0);
    steps(w, 2);
    expect(w.friendly.count).toBe(0);
  });
});

describe('Lance', () => {
  it('burns through several targets and stops at the last one', () => {
    const w = emptyRun({ weapon: 'lance' });
    const list = [-10, -20, -30].map((z) => [dummy(w, 0, z, { r: 1 }), 0, z] as [Enemy, number, number]);
    hold(w, 0.5, list);
    const [a, b, c] = list.map(([e]) => 1e9 - e.hp);
    expect(a).toBeGreaterThan(20);
    expect(b).toBeCloseTo(a!, 4);
    // Level 1 goes through two targets.
    expect(c).toBe(0);
    expect(w.player.z - w.player.lance.len).toBeCloseTo(-20 + 0.7, 1);
    expect(w.player.lance.hitting).toBe(true);
  });

  it('is stopped by a shield', () => {
    const w = emptyRun({ weapon: 'lance' });
    w.player.level = 5;
    const front = dummy(w, 0, -10, { r: 1, shield: 1e6, shieldMax: 1e6 });
    const back = dummy(w, 0, -20, { r: 1 });
    hold(w, 0.5, [
      [front, 0, -10],
      [back, 0, -20],
    ]);
    expect(front.shield).toBeLessThan(1e6);
    expect(back.hp).toBe(1e9);
  });

  it('counts for the accuracy like any other weapon', () => {
    const w = emptyRun({ weapon: 'lance' });
    steps(w, 1, FIRE);
    expect(w.stats.shots).toBeGreaterThan(8);
    expect(w.stats.hits).toBe(0);
    const e = dummy(w, 0, -10);
    const before = w.stats.shots;
    hold(w, 1, [[e, 0, -10]]);
    expect(w.stats.hits).toBeGreaterThan((w.stats.shots - before) * 0.8);
  });

  it('switches off when the trigger is released', () => {
    const w = emptyRun({ weapon: 'lance' });
    steps(w, 0.2, FIRE);
    expect(w.player.lance.active).toBe(true);
    steps(w, 0.05);
    expect(w.player.lance).toMatchObject({ active: false, len: 0, hitting: false });
  });
});

describe('missiles', () => {
  it('find a target that is far off to the side', () => {
    const w = emptyRun({ weapon: 'pulse' });
    w.player.missiles = 1;
    const e = dummy(w, 14, -26);
    hold(w, 3, [[e, 14, -26]]);
    expect(1e9 - e.hp).toBeGreaterThan(60);
  });

  it('more racks do more damage', () => {
    const values = [0, 1, 2, 3].map((missiles) => dps({ weapon: 'pulse', level: 1, missiles }));
    for (let i = 1; i < 4; i++) expect(values[i]).toBeGreaterThan(values[i - 1]! + 10);
  });

  it('leave with the ship pointing forward when there is nothing to hit', () => {
    const w = emptyRun({ weapon: 'pulse' });
    w.player.missiles = 3;
    steps(w, 6, FIRE);
    steps(w, 4);
    expect(w.friendly.count).toBe(0);
  });
});

describe('wing drones', () => {
  it('fire with the ship and leave after a while, one after the other', () => {
    const w = emptyRun();
    Object.assign(w.player, { drones: 2, droneT: 1 });
    const events = steps(w, 0.9, FIRE);
    expect(events.filter((e) => e.t === 'droneFire').length).toBeGreaterThan(6);
    steps(w, 0.2);
    expect(w.player.drones).toBe(1);
    steps(w, 27);
    expect(w.player.drones).toBe(0);
  });
});
