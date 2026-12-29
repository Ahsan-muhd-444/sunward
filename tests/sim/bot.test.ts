import { describe, expect, it } from 'vitest';
import { FIRE } from '@/content/enemies';
import { Bot } from '@/sim/bot';
import { Hazards } from '@/sim/hazards';
import type { SimEvent } from '@/sim/events';
import type { World } from '@/sim/world';
import { dummy, emptyRun, PILOTS, steps, type PilotId } from '../helpers';

/** The autopilot judges how hard every level is, so it has to see what a player sees. */
describe('the autopilot', () => {
  it('runs from a beam that turns towards it before the beam arrives', () => {
    for (const speed of [0.25, 0.32, 0.4]) {
      for (const from of [-0.3, -0.45, -0.6]) {
        const w = emptyRun({ seed: 3 });
        const bot = new Bot(1);
        // Turns to the right and stops in time, so there is always room at the wall.
        w.spawnBeam({
          x: 0,
          z: -32,
          heading: Math.PI + from,
          width: 1.3,
          warm: 0.6,
          live: 6,
          dmg: FIRE.beam,
          follow: (b) => {
            b.heading = Math.PI + Math.min(0.36, from + Math.max(0, b.age - 0.6) * speed);
            return true;
          },
        });
        steps(w, 6, (x) => bot.think(x));
        const { shieldDamage, hullDamage } = w.stats;
        expect(shieldDamage + hullDamage, `speed ${speed} from ${from}`).toBe(0);
      }
    }
  });

  it('leaves the place where a wandering beam will be', () => {
    for (const x of [-6, 0, 6]) {
      const w = emptyRun({ seed: 5 });
      const bot = new Bot(1);
      w.player.x = w.player.px = x;
      w.spawnBeam({
        x: x - 14,
        z: -90,
        heading: Math.PI,
        width: 1.3,
        warm: 0.5,
        live: 5,
        dmg: FIRE.beam,
        follow: (b) => {
          b.x = Math.min(13, x - 14 + Math.max(0, b.age - 0.5) * 9);
          return true;
        },
      });
      steps(w, 5, (y) => bot.think(y));
      expect(w.stats.shieldDamage + w.stats.hullDamage, `from ${x}`).toBe(0);
    }
  });
});

/**
 * These pilots say how hard a level feels. They see things late, like everybody. But a person who sees something late
 * still knows where the own ship is. The first version did not, and swung from side to side like a drunk.
 */
describe('the pilots that measure the game', () => {
  const EVERYBODY = Object.keys(PILOTS) as PilotId[];
  const hurt = (w: World): number => w.stats.shieldDamage + w.stats.hullDamage;
  /** Something to shoot at that stays where it is, so the pilot has a reason to be there. */
  const fly = (w: World, who: PilotId, seconds: number, x: number, each: () => void = () => {}): SimEvent[] => {
    const pilot = PILOTS[who]();
    const e = dummy(w, x, -40);
    return steps(w, seconds, () => {
      Object.assign(e, { x, px: x, z: -40, hx: x, hz: -40, timer: 0, fireT: 99, b: 99 });
      each();
      return pilot.think(w);
    });
  };

  it.each(EVERYBODY)('%s flies to a place and stays there', (who) => {
    const w = emptyRun();
    w.player.x = w.player.px = -12;
    let furthest = 0;
    fly(w, who, 6, 10, () => {
      if (w.time > 1.8) furthest = Math.max(furthest, Math.abs(w.player.x - 10));
    });
    expect(furthest).toBeLessThan(1.6);
  });

  it.each(EVERYBODY)('%s does not touch a beam that stands still', (who) => {
    for (const target of [-9, -4, 0, 4, 9]) {
      const w = emptyRun();
      for (const x of [-12, -4, 4, 12])
        w.spawnBeam({ x, z: -90, heading: Math.PI, width: 0.8, warm: 1.4, live: 7, dmg: FIRE.beam });
      fly(w, who, 8, target);
      expect(hurt(w), `target at ${target}`).toBe(0);
    }
  });

  it.each([
    ['average', 0.7],
    ['good', 0.35],
    ['expert', 0.1],
    ['perfect', 0.05],
  ] as const)('%s follows the gap between threads that wander', (who, most) => {
    let count = 0;
    const flights = 12;
    for (let seed = 1; seed <= flights; seed++) {
      const w = emptyRun({ seed, sector: 'wake', lives: 99 });
      w.script.start(new Hazards(w).threads(8), 'main');
      count += fly(w, who, 10, w.rng.range(-14, 14)).filter((e) => e.t === 'shieldHit').length;
    }
    expect(count / flights).toBeLessThanOrEqual(most);
  });
});

describe('a wall without a gap', () => {
  const hitsOf = (pilot: () => Bot): number => {
    let hits = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = emptyRun({ seed });
      w.player.nova = 0;
      w.script.start(new Hazards(w).veil(1), 'main');
      const mind = pilot();
      const events = steps(w, 7, () => mind.think(w));
      hits += events.filter((e) => e.t === 'shieldHit').length;
    }
    return hits;
  };

  it('is something that a trained pilot dashes through', () => {
    expect(hitsOf(PILOTS.perfect)).toBe(0);
    expect(hitsOf(PILOTS.good)).toBeLessThanOrEqual(1);
    expect(hitsOf(PILOTS.average)).toBeLessThanOrEqual(2);
  });

  it('hurts a pilot who does not know the dash', () => {
    expect(hitsOf(PILOTS.beginner)).toBe(6);
  });
});
