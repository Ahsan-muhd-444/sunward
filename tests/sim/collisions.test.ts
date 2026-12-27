import { describe, expect, it } from 'vitest';
import { ROCKS } from '@/content/enemies';
import { idleInput } from '@/sim/bot';
import { GRAZE_DISTANCE } from '@/sim/config';
import { damageRock } from '@/sim/damage';
import type { RockSize } from '@/sim/types';
import { emptyRun, steps } from '../helpers';

const count = (events: { t: string }[], t: string): number => events.filter((e) => e.t === t).length;

describe('enemy shots', () => {
  it('hurt the ship once and are gone', () => {
    const w = emptyRun();
    w.shootHostile('orb', 0, -6, Math.PI, 14, 16);
    const events = steps(w, 1);
    expect(count(events, 'shieldHit')).toBe(1);
    expect(w.hostile.count).toBe(0);
    expect(w.player.stats.shield - w.player.shield).toBeCloseTo(16);
  });

  it('hit even when they are very fast', () => {
    for (let i = 0; i < 20; i++) {
      const w = emptyRun();
      w.shootHostile('orb', 0, -20 - i * 0.17, Math.PI, 300, 16, 0.1);
      expect(count(steps(w, 0.4), 'shieldHit'), `start ${i}`).toBe(1);
    }
  });

  it('the hit area is smaller than the ship, so close calls are fair', () => {
    const w = emptyRun();
    const { hitR, bodyR } = w.player.stats;
    expect(hitR).toBeLessThan(bodyR * 0.5);
    w.shootHostile('orb', bodyR + 0.1, -6, Math.PI, 14, 16, 0.42);
    expect(count(steps(w, 1), 'shieldHit')).toBe(0);
  });

  it('a near miss counts once and charges Overdrive', () => {
    const w = emptyRun();
    const x = w.player.stats.hitR + 0.42 + GRAZE_DISTANCE * 0.6;
    w.shootHostile('orb', x, -6, Math.PI, 14);
    const events = steps(w, 1.2);
    expect(count(events, 'graze')).toBe(1);
    expect(w.stats.grazes).toBe(1);
    expect(w.player.overdrive).toBeGreaterThan(0);
    expect(w.player.shield).toBe(w.player.stats.shield);
  });

  it('a shot that is far away is no near miss', () => {
    const w = emptyRun();
    w.shootHostile('orb', 5, -6, Math.PI, 14);
    expect(count(steps(w, 1.2), 'graze')).toBe(0);
  });

  it('fly out of the world and make room for new ones', () => {
    const w = emptyRun();
    for (let i = 0; i < 100; i++) w.shootHostile('orb', 12, -20, (i / 100) * Math.PI * 2, 12);
    steps(w, 9, () => {
      w.player.invuln = 1;
      return idleInput();
    });
    expect(w.hostile.count).toBe(0);
  });
});

describe('crashes', () => {
  it('running into an enemy hurts both and pushes the ship away', () => {
    const w = emptyRun();
    const e = w.spawnEnemy('hornet', 1.2, 2, { state: 1, hx: 1.2, hz: 2 })!;
    const { hp } = e;
    const events = steps(w, 0.05);
    expect(count(events, 'shieldHit')).toBe(1);
    expect(e.hp).toBeLessThan(hp);
    expect(w.player.vx).toBeLessThan(0);
  });

  it('bigger rocks hurt more', () => {
    const loss = ([0, 1, 2, 3] as RockSize[]).map((size) => {
      const w = emptyRun({ ship: 'bastion', upgrades: { shield: 5 } });
      w.spawnRock(size, 0, 2, 0, 0);
      steps(w, 0.02);
      return w.player.stats.shield - w.player.shield;
    });
    for (let i = 1; i < 4; i++) expect(loss[i]).toBeGreaterThan(loss[i - 1]!);
  });
});

describe('rocks', () => {
  it.each([1, 2, 3] as RockSize[])('size %i breaks into smaller ones', (size) => {
    const w = emptyRun();
    const rock = w.spawnRock(size, 0, -20, 0, 10)!;
    damageRock(w, rock, 1e6, 'bolt', 0, -20);
    steps(w, 0.02);
    const { pieces } = ROCKS[size]!;
    expect(w.rocks.count).toBe(pieces!.count);
    w.rocks.forEach((r) => {
      expect(r.size).toBe(pieces!.size);
      expect(r.r).toBeLessThan(rock.r + 2);
      // Pieces keep flying towards the player.
      expect(r.vz).toBeGreaterThan(0);
    });
  });

  it('the smallest ones are simply gone', () => {
    const w = emptyRun();
    damageRock(w, w.spawnRock(0, 0, -20, 0, 10)!, 1e6, 'bolt', 0, -20);
    steps(w, 0.02);
    expect(w.rocks.count).toBe(0);
    expect(w.stats.rocks).toBe(1);
  });

  it('a rock with gold veins always leaves something useful', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const w = emptyRun({ seed });
      damageRock(w, w.spawnRock(2, 0, -20, 0, 9, true)!, 1e6, 'bolt', 0, -20);
      expect(
        w.pickups.find((p) => p.kind !== 'salvage'),
        `seed ${seed}`,
      ).not.toBeNull();
      expect(w.pickups.find((p) => p.kind === 'salvage')).not.toBeNull();
    }
  });

  it('leave the screen behind the player', () => {
    const w = emptyRun();
    w.spawnRock(3, 12, -20, 0, 14);
    steps(w, 4);
    expect(w.rocks.count).toBe(0);
  });
});

describe('blasts', () => {
  it('a mine that is shot takes its neighbours with it', () => {
    const w = emptyRun({ weapon: 'pulse' });
    w.player.level = 1;
    for (let i = 0; i < 4; i++) w.spawnEnemy('mine', i * 3, -16, { vz: 0 });
    steps(w, 0.6, { ...idleInput(), fire: true });
    expect(w.enemies.count).toBe(0);
    expect(w.score.chain).toBe(4);
  });

  it('are weaker further away', () => {
    const w = emptyRun();
    const near = w.spawnEnemy('bulwark', 3.4, -16, { shield: 0, shieldMax: 0, state: 99 })!;
    const far = w.spawnEnemy('bulwark', -5.8, -16, { shield: 0, shieldMax: 0, state: 99 })!;
    const mine = w.spawnEnemy('mine', 0, -16, { vz: 0 })!;
    steps(w, 0.4, { ...idleInput(), fire: true });
    expect(mine.dead).toBe(true);
    const lost = (e: { hp: number; maxHp: number }): number => e.maxHp - e.hp;
    expect(lost(near)).toBeGreaterThan(lost(far));
    expect(lost(far)).toBeGreaterThan(0);
  });
});
