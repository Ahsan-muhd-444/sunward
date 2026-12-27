import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER, SECTORS } from '@/content/sectors';
import { BOSS_PHASES } from '@/game/hud';
import { startBoss } from '@/sim/boss';
import { damagePart } from '@/sim/bossKit';
import { BOSS_INTRO_TIME } from '@/sim/config';
import { Director } from '@/sim/director';
import type { BossId } from '@/sim/types';
import type { World } from '@/sim/world';
import { findTrap, safe } from '../escape';
import { emptyRun, steps } from '../helpers';

const PLACES = [-15, -6, 0, 6, 15];

const fight = (id: BossId, phase: number, seed: number, x: number): World => {
  const sector = Object.values(SECTORS).find((s) => s.boss === id)!.id;
  const w = emptyRun({ sector, seed });
  startBoss(w, id);
  steps(w, BOSS_INTRO_TIME + 0.05, safe(x));
  for (let i = 0; i < 9000 && w.boss!.phase < phase; i++) {
    const b = w.boss!;
    for (const p of b.parts) if (p.state === 'open' && b.phase < phase) damagePart(w, b, p, p.maxHp * 0.01);
    steps(w, 1 / 120, safe(x));
  }
  return w;
};

const CASES = Object.values(SECTORS).flatMap((s) =>
  Array.from({ length: BOSS_PHASES[s.boss] }, (_, i) => [s.boss, i + 1] as const),
);

describe('there is always a way out', () => {
  it.each(CASES)('of the beams of %s in phase %i', (id, phase) => {
    for (const x of PLACES) expect(findTrap(fight(id, phase, 3 + x, x), x, 45).trap).toBeNull();
  });

  const LAST = SECTOR_ORDER.at(-1)!;

  it.each([false, true])('of the beams of a Prism, even in the last sector (elite: %s)', (elite) => {
    for (const x of PLACES)
      for (const hx of [-11, 0, 11]) {
        const w = emptyRun({ sector: LAST, seed: 20 + x });
        w.spawnEnemy('prism', hx, -78, { hx, hz: -31, y: 9, elite });
        const { trap, seen } = findTrap(w, x, 34);
        expect(trap).toBeNull();
        expect(seen).toBeGreaterThan(12);
      }
  });

  it('of the threads and of the beat, even in the last sector', () => {
    for (const x of PLACES)
      for (let seed = 1; seed <= 4; seed++) {
        const threads = emptyRun({ sector: LAST, seed });
        threads.script.start(new Director(threads).threads(9), 'main');
        expect(findTrap(threads, x, 12)).toEqual({ trap: null, seen: 4 });
        const beat = emptyRun({ sector: LAST, seed });
        beat.script.start(new Director(beat).beat(10, { rush: 0.55 }), 'main');
        const { trap, seen } = findTrap(beat, x, 12);
        expect(trap).toBeNull();
        expect(seen).toBeGreaterThan(50);
      }
  });

  it('of the beam between two Lashes', () => {
    for (const x of PLACES)
      for (let seed = 1; seed <= 4; seed++) {
        const w = emptyRun({ sector: LAST, seed });
        w.script.start(new Director(w).lashes(1), 'main');
        const { trap, seen } = findTrap(w, x, 14);
        expect(trap).toBeNull();
        expect(seen).toBe(1);
      }
  });
});
