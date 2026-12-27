import { describe, expect, it } from 'vitest';
import { DRONE, MAX_LEVEL, MISSILE } from '@/content/weapons';
import { idleInput } from '@/sim/bot';
import { CRATE_CYCLE } from '@/sim/pickups';
import type { PickupId, Player } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

/** Puts a pickup right on the ship. */
const take = (w: World, kind: PickupId, value = 1): void => {
  const p = w.spawnPickup(kind, w.player.x, w.player.z, value)!;
  p.vx = p.vz = 0;
  steps(w, 0.02);
};

describe('collecting', () => {
  it.each<[PickupId, Partial<Player>, Partial<Player>]>([
    ['power', { level: 2 }, { level: 3 }],
    ['missile', { missiles: 1 }, { missiles: 2 }],
    ['drone', { drones: 0 }, { drones: 1 }],
    ['nova', { nova: 0 }, { nova: 1 }],
    ['life', { lives: 2 }, { lives: 3 }],
    ['shield', { shield: 3 }, { shield: 60 }],
    ['repair', { hull: 20 }, { hull: 60 }],
  ])('%s', (kind, before, after) => {
    const w = emptyRun();
    Object.assign(w.player, before);
    take(w, kind);
    expect(w.player).toMatchObject(after);
    expect(w.stats.pickups).toBe(1);
    expect(w.pickups.count).toBe(0);
  });

  it('never goes over the limits', () => {
    const w = emptyRun();
    for (let i = 0; i < 8; i++)
      for (const kind of ['power', 'missile', 'drone', 'nova', 'repair', 'shield'] as const) take(w, kind);
    const { player: p } = w;
    expect(p.level).toBe(MAX_LEVEL);
    expect(p.missiles).toBe(MISSILE.max);
    expect(p.drones).toBe(DRONE.max);
    expect(p.nova).toBe(p.stats.novaMax);
    expect(p.hull).toBe(p.stats.hull);
    expect(p.shield).toBe(p.stats.shield);
  });

  it('a power up at the highest level still pays out', () => {
    const w = emptyRun();
    w.player.level = MAX_LEVEL;
    take(w, 'power');
    expect(w.score.points).toBeGreaterThanOrEqual(1500);
  });

  it('salvage adds up in the stats', () => {
    const w = emptyRun();
    take(w, 'salvage', 7);
    take(w, 'salvage', 5);
    expect(w.stats.salvage).toBe(12);
    // Money is no achievement of its own.
    expect(w.stats.pickups).toBe(0);
  });
});

describe('weapon crates', () => {
  it('show three weapons one after the other, and yours is one of them', () => {
    const w = emptyRun({ weapon: 'rail' });
    const crate = w.spawnPickup('weapon', 0, -20)!;
    const seen = new Set<string>();
    steps(w, CRATE_CYCLE * 3, () => {
      crate.x = crate.z = -15;
      seen.add(crate.variant);
      return idleInput();
    });
    expect(seen.size).toBe(3);
    expect(seen).toContain('rail');
  });

  it('only hold weapons that are open, and each of them turns up sooner or later', () => {
    const weapons = ['pulse', 'arc', 'disc', 'swarm'] as const;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const w = emptyRun({ seed, open: { weapons, powers: ['wings'] } });
      const crate = w.spawnPickup('weapon', 0, -20)!;
      steps(w, CRATE_CYCLE * 3, () => {
        crate.x = crate.z = -15;
        seen.add(crate.variant);
        return idleInput();
      });
    }
    expect([...seen].sort()).toEqual([...weapons].sort());
  });

  it('a super form stays with its weapon', () => {
    const w = emptyRun({ weapon: 'pulse' });
    Object.assign(w.player, { level: 6, fused: 'pulse' });
    const swap = (variant: 'pulse' | 'lance'): void => {
      Object.assign(w.spawnPickup('weapon', w.player.x, w.player.z)!, { variant, age: 1 });
      steps(w, 0.02);
    };
    swap('lance');
    expect(w.player).toMatchObject({ weapon: 'lance', level: MAX_LEVEL });
    swap('pulse');
    expect(w.player).toMatchObject({ weapon: 'pulse', level: MAX_LEVEL });
    swap('pulse');
    expect(w.player.level).toBe(MAX_LEVEL + 1);
  });

  it('another weapon keeps the level, the same weapon raises it', () => {
    const w = emptyRun({ weapon: 'pulse' });
    w.player.level = 3;
    const takeLance = (): void => {
      // Old enough to be pulled in. From then on the face stays the same.
      Object.assign(w.spawnPickup('weapon', w.player.x, w.player.z)!, { variant: 'lance', age: 1 });
      steps(w, 0.02);
    };
    takeLance();
    expect(w.player).toMatchObject({ weapon: 'lance', level: 3 });
    takeLance();
    expect(w.player).toMatchObject({ weapon: 'lance', level: 4 });
  });

  it('stop changing while they fly to the ship, so you get what you saw', () => {
    const w = emptyRun({ weapon: 'pulse' });
    const crate = w.spawnPickup('weapon', 3.4, 2)!;
    steps(w, 0.4);
    expect(crate.pulled).toBe(true);
    const { variant } = crate;
    const events = steps(w, 1);
    expect(events.find((e) => e.t === 'pickup')).toMatchObject({ weapon: variant });
  });
});

describe('on the field', () => {
  it('fly to the ship when it is near', () => {
    const w = emptyRun();
    w.spawnPickup('power', 2.8, -1);
    steps(w, 1.2);
    expect(w.stats.pickups).toBe(1);
  });

  it('a better magnet reaches further', () => {
    const reach = (magnet: number): number => emptyRun({ upgrades: { magnet } }).player.stats.magnet;
    expect(reach(5)).toBeGreaterThan(reach(0) * 2);
  });

  it('stay inside the arena and disappear after a while', () => {
    const w = emptyRun();
    w.player.x = -19;
    w.player.z = 6;
    for (let i = 0; i < 12; i++) w.spawnPickup('shield', 18, -20);
    steps(w, 5);
    w.pickups.forEach((p) => expect(Math.abs(p.x)).toBeLessThan(21));
    steps(w, 12);
    expect(w.pickups.count).toBe(0);
  });

  it('everything flies to the ship when the fight is over', () => {
    const w = emptyRun();
    for (let i = 0; i < 20; i++) w.spawnPickup('salvage', -18 + i * 1.8, -22, 2);
    steps(w, 0.4);
    w.setPhase('outro');
    steps(w, 2.4);
    expect(w.stats.salvage).toBe(40);
  });
});

describe('drops', () => {
  it('bundle a big reward without losing any of it', () => {
    for (const amount of [1, 5, 14, 22, 60]) {
      const w = emptyRun();
      w.loot.salvage(0, -20, amount);
      let sum = 0;
      w.pickups.forEach((p) => (sum += p.value));
      expect(w.pickups.count).toBeLessThanOrEqual(14);
      expect(sum).toBe(amount * 2);
    }
  });

  it('give a damaged ship more repairs', () => {
    const repairs = (hull: number): number => {
      let n = 0;
      for (let seed = 1; seed <= 300; seed++) {
        const w = emptyRun({ seed });
        w.player.hull = hull;
        w.loot.roll(0, -20, 1, true);
        n += Number(w.pickups.items[0]!.kind === 'repair');
      }
      return n;
    };
    expect(repairs(100)).toBe(0);
    expect(repairs(15)).toBeGreaterThan(60);
  });

  it('never leave the player waiting forever', () => {
    const w = emptyRun();
    w.time = 40;
    w.loot.roll(0, -20, 0.05);
    expect(w.pickups.count).toBe(1);
  });

  it('offer nothing the ship cannot use', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const w = emptyRun({ seed });
      Object.assign(w.player, { missiles: MISSILE.max, nova: w.player.stats.novaMax });
      w.loot.roll(0, -20, 1, true);
      expect(['missile', 'nova', 'repair']).not.toContain(w.pickups.items[0]!.kind);
    }
  });
});
