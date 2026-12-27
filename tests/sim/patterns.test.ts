import { describe, expect, it } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { SHIP_ORDER } from '@/content/ships';
import { idleInput } from '@/sim/bot';
import { ARENA } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import { Hazards } from '@/sim/hazards';
import { deck, holes, rest, row } from '@/sim/patterns';
import type { World } from '@/sim/world';
import { emptyRun, steps } from '../helpers';

const hurt = (events: SimEvent[]): boolean => events.some((e) => e.t === 'shieldHit' || e.t === 'hullHit');

describe('the attacks of a boss', () => {
  it('come in a new order every round, never the same one twice in a row, and none is forgotten', () => {
    const w = emptyRun({ seed: 4 });
    const played: string[] = [];
    let rounds = 0;
    const act = (name: string) =>
      function* () {
        played.push(name);
        rounds = played.length / 4;
        yield 0;
      };
    for (const wait of deck(w, () => rounds < 12, [act('a'), act('b'), act('c'), act('d')])) void wait;
    expect(played).toHaveLength(48);
    const orders = new Set<string>();
    for (let i = 0; i < 48; i += 4) {
      const round = played.slice(i, i + 4);
      expect([...round].sort()).toEqual(['a', 'b', 'c', 'd']);
      orders.add(round.join(''));
    }
    expect(orders.size).toBeGreaterThan(4);
    for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1]);
  });

  it('stop at once when the phase is over', () => {
    const w = emptyRun();
    let on = true;
    let count = 0;
    const act = function* () {
      count++;
      on = false;
      yield 0;
    };
    for (const wait of deck(w, () => on, [act, act, act])) void wait;
    expect(count).toBe(1);
  });

  it('are cut short in the middle when the phase is over, and they clean up behind them', () => {
    const w = emptyRun();
    let on = true;
    const log: string[] = [];
    const act = function* () {
      try {
        log.push('start');
        yield 1;
        on = false;
        yield 1;
        log.push('too late');
      } finally {
        log.push('clean');
      }
    };
    for (const wait of deck(w, () => on, [act])) void wait;
    expect(log).toEqual(['start', 'clean']);
  });

  it('come faster in later sectors and on higher difficulties', () => {
    const pause = (o: Parameters<typeof emptyRun>[0]): number => rest(emptyRun(o), 1);
    const sectors = SECTOR_ORDER.map((sector) => pause({ sector }));
    expect(sectors).toEqual([...sectors].sort((a, b) => b - a));
    expect(new Set(sectors).size).toBe(sectors.length);
    expect(pause({ difficulty: 'cadet' })).toBeGreaterThan(pause({ difficulty: 'eclipse' }));
  });
});

describe('rows of shots', () => {
  it.each(SHIP_ORDER)('a %s can fly through all the holes, even in the last sector', (ship) => {
    for (let seed = 1; seed <= 6; seed++) {
      const w = emptyRun({ ship, seed, sector: SECTOR_ORDER.at(-1)!, difficulty: 'eclipse' });
      const list = holes(w, 6, 7);
      let next = 0;
      const events = steps(w, 6, (x) => {
        // One row every 0.7 s, from where the bosses are.
        if (next < list.length && x.time > next * 0.7) row(x, -30, list[next++]!, 7, 11);
        // Always heads for the hole of the next row that has not gone by.
        const v = x.hostile.count > 0 ? x.hostile.items[0]!.vz : 11;
        const passed = Math.floor((x.time - (x.player.z + 31.5) / v) / 0.7) + 1;
        const goal = list[Math.max(0, Math.min(list.length - 1, passed))]!;
        const d = goal - x.player.x;
        return { ...idleInput(), moveX: Math.abs(d) < 0.3 ? 0 : Math.sign(d) };
      });
      expect(hurt(events), `seed ${seed}`).toBe(false);
    }
  });

  it('nobody gets through anywhere else', () => {
    for (let x = -ARENA.halfW; x <= ARENA.halfW; x += 1) {
      const w = emptyRun({ ship: 'mistral' });
      w.player.x = w.player.px = x;
      row(w, -10, x > 0 ? -12 : 12, 7, 12);
      expect(hurt(steps(w, 2)), `at ${x}`).toBe(true);
    }
  });
});

describe('comets from the sides', () => {
  it('fly past the boss, not through it', () => {
    const w = emptyRun({ seed: 3 });
    const h = new Hazards(w, w.script);
    w.script.start(h.comets(10, { gap: 0.3, sides: true }), 'main');
    let seen = 0;
    steps(w, 6, (x: World) => {
      x.player.invuln = 1;
      x.player.x = Math.sin(x.time) * 12;
      x.rocks.forEach((r) => {
        if (Math.abs(r.z + 30) > 1) return;
        seen++;
        expect(Math.abs(r.x)).toBeGreaterThan(12.5);
      });
      return idleInput();
    });
    expect(seen).toBeGreaterThan(9);
  });
});
