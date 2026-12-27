import { describe, expect, it } from 'vitest';
import { idleInput } from '@/sim/bot';
import { STEP } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

const count = (events: { t: string }[], t: string): number => events.filter((e) => e.t === t).length;
/** Presses the Nova button once, like the game does it. */
const nova = (w: World, seconds: number): SimEvent[] => [
  ...steps(w, STEP, { ...idleInput(), nova: true }),
  ...steps(w, seconds),
];

describe('beams', () => {
  const beam = (x = 0): World => {
    const w = emptyRun();
    w.spawnBeam({ x, z: -40, heading: Math.PI, width: 1, warm: 1, live: 0.5, dmg: 30 });
    return w;
  };

  it('warn first and only then hurt', () => {
    const w = beam();
    const warning = steps(w, 0.95);
    expect(count(warning, 'beamWarn')).toBe(1);
    expect(count(warning, 'beamFire')).toBe(0);
    expect(w.player.shield).toBe(w.player.stats.shield);
    const burning = steps(w, 0.3);
    expect(count(burning, 'beamFire')).toBe(1);
    expect(w.player.shield).toBeLessThan(w.player.stats.shield);
  });

  it('miss a ship that has moved out of the line', () => {
    const w = beam(3);
    steps(w, 2);
    expect(w.player.shield).toBe(w.player.stats.shield);
    expect(w.beams.count).toBe(0);
  });

  it('can be dashed through', () => {
    const w = beam(6);
    steps(w, 1.05);
    steps(w, 0.34, { ...idleInput(), moveX: 1, dash: true });
    expect(w.player.x).toBeGreaterThan(8);
    expect(w.player.shield).toBe(w.player.stats.shield);
  });
});

describe('Nova', () => {
  it('uses one cell and wipes the screen', () => {
    const w = emptyRun({ upgrades: { nova: 5 } });
    const cells = w.player.nova;
    for (let i = 0; i < 60; i++) w.shootHostile('orb', -18 + i * 0.6, -20, Math.PI, 2);
    for (let i = 0; i < 6; i++) w.spawnEnemy('mite', -15 + i * 6, -30, { age: -99 });
    w.spawnRock(1, 0, -12, 0, 1);
    const events = nova(w, 1.1);
    expect(count(events, 'nova')).toBe(1);
    expect(w.player.nova).toBe(cells - 1);
    expect(w.hostile.count).toBe(0);
    expect(w.stats.kills).toBe(6);
    expect(w.stats.rocks).toBeGreaterThanOrEqual(1);
    expect(w.novaWave.active).toBe(false);
  });

  it('breaks every shield it touches and hits each ship once', () => {
    const w = emptyRun();
    const e = w.spawnEnemy('bulwark', 0, -24, { state: 99, hp: 5000, maxHp: 5000 })!;
    nova(w, 1.1);
    expect(e.shield).toBe(0);
    expect(5000 - e.hp).toBeCloseTo(130, 0);
  });

  it('protects the ship while it spreads', () => {
    const w = emptyRun();
    nova(w, 0.05);
    expect(w.player.invuln).toBeGreaterThan(1);
  });

  it('does nothing without a cell', () => {
    const w = emptyRun();
    w.player.nova = 0;
    expect(count(nova(w, 0.5), 'nova')).toBe(0);
    expect(w.player.nova).toBe(0);
  });
});
