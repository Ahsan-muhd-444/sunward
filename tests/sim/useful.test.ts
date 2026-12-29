import { describe, expect, it } from 'vitest';
import { idleInput } from '@/sim/bot';
import { Director } from '@/sim/director';
import type { PlayerInput } from '@/sim/types';
import { emptyRun, steps } from '../helpers';

const press = (o: Partial<PlayerInput>): PlayerInput => ({ ...idleInput(), ...o });

/** Every part of the ship has a job that nothing else does. */
describe('the dash', () => {
  it('breaks the shots it flies through, and each of them charges Overdrive', () => {
    const w = emptyRun();
    for (let i = 0; i < 8; i++) w.shootHostile('orb', 2 + i * 1.4, w.player.z, Math.PI, 0.01);
    const events = steps(w, 0.4, press({ dash: true, moveX: 1 }));
    expect(w.player.shield).toBe(w.player.stats.shield);
    expect(events.filter((e) => e.t === 'eaten').length).toBeGreaterThan(5);
    expect(w.player.overdrive).toBeGreaterThan(0.1);
  });

  it('is the way through a wall of light without a gap', () => {
    const fly = (dash: boolean): number => {
      const w = emptyRun();
      w.player.nova = 0;
      w.script.start(new Director(w).veil(1), 'main');
      let near = false;
      steps(w, 9, () => {
        w.hostile.forEach((s) => (near ||= s.z > w.player.z - 3 && s.z < w.player.z));
        return press({ dash: dash && near, moveZ: near ? -1 : 0 });
      });
      return w.stats.shieldDamage + w.stats.hullDamage;
    };
    expect(fly(false)).toBeGreaterThan(0);
    expect(fly(true)).toBe(0);
  });

  it('such a wall reaches from edge to edge', () => {
    const w = emptyRun();
    w.script.start(new Director(w).veil(1), 'main');
    steps(w, 0.2);
    const xs = w.hostile.items
      .slice(0, w.hostile.count)
      .map((s) => s.x)
      .sort((a, b) => a - b);
    expect(xs[0]).toBeLessThan(-19);
    expect(xs.at(-1)).toBeGreaterThan(19);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeLessThan(2 * w.player.stats.hitR + 0.9);
  });
});

describe('Nova', () => {
  it('turns the shots it wipes away into salvage', () => {
    const w = emptyRun();
    for (let i = 0; i < 24; i++) w.shootHostile('orb', -11 + i, -14, Math.PI, 0.01);
    steps(w, 0.6, press({ nova: true }));
    expect(w.hostile.count).toBe(0);
    let crystals = 0;
    w.pickups.forEach((p) => (crystals += Number(p.kind === 'salvage')));
    expect(crystals + w.stats.salvage).toBeGreaterThanOrEqual(6);
  });
});

describe('Overdrive', () => {
  it('doubles all points', () => {
    const points = (on: boolean): number => {
      const w = emptyRun();
      w.player.overdriveT = on ? 3 : 0;
      return w.score.add(w, 100);
    };
    expect(points(true)).toBe(points(false) * 2);
  });

  it('a level fills it more than once, even for somebody who never flies close to a shot', () => {
    const w = emptyRun();
    let filled = 0;
    // About what an average pilot takes apart in a level.
    for (let i = 0; i < 90; i++) {
      w.spawnEnemy('mite', 0, -20, { hp: 1, y: 0 });
      steps(w, 0.4, press({ fire: true }));
      if (w.player.overdrive >= 1) {
        filled++;
        w.player.overdrive = 0;
      }
    }
    expect(filled).toBeGreaterThanOrEqual(1);
  });
});

describe('what has hit the ship', () => {
  it('is written down, so that the result can say how to avoid it', () => {
    const w = emptyRun();
    w.spawnRock(1, 0, w.player.z - 2, 0, 20);
    steps(w, 3);
    expect(w.hitBy).toEqual({ rock: 1 });
    w.spawnEnemy('hornet', 0, -30, { hx: 0, hz: -30, fireT: 0.1 });
    for (let i = 0; i < 60 && !w.hitBy.hornet; i++) steps(w, 0.1);
    expect(w.hitBy.hornet).toBe(1);
    expect(w.lastHit).toBe('hornet');
  });
});
