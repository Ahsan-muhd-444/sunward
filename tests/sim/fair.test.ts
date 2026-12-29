import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_ORDER } from '@/content/enemies';
import { SECTOR_ORDER } from '@/content/sectors';
import { Rng } from '@/core/rng';
import { idleInput } from '@/sim/bot';
import { ARENA, STEP } from '@/sim/config';
import { breakRock } from '@/sim/damage';
import { Hazards } from '@/sim/hazards';
import { damagePlayer } from '@/sim/player';
import type { DifficultyId, Enemy, EnemyId, RockSize, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, steps, usualPlane } from '../helpers';

/**
 * The game may be hard, but whoever is hit has to be able to say: that was my mistake. These rules hold in every mode
 * and from the first level to the last one.
 */
const PLACES = DIFFICULTY_ORDER.flatMap((difficulty) =>
  [SECTOR_ORDER[0]!, SECTOR_ORDER.at(-1)!].map((sector) => ({ difficulty, sector })),
);

/** Everything that fires shots of its own. */
const GUNS: EnemyId[] = ['mite', 'hornet', 'weaver', 'bulwark', 'hound', 'hydra', 'brood'];

const bring = (w: World, kind: EnemyId, x = 0): Enemy =>
  kind === 'mite'
    ? w.spawnOnPath(kind, 'serpent', { shooter: true, offX: x })!
    : w.spawnEnemy(kind, x, -70, { hx: x, hz: -31, y: 8, ...(kind === 'weaver' && { b: 1 }) })!;

/** Calls `see` for every enemy shot at the moment it is fired. */
const watchShots = (w: World, see: (x: number, z: number, speed: number) => void): void => {
  const { shootHostile } = w;
  w.shootHostile = (...a) => {
    const s = shootHostile.apply(w, a);
    if (s) see(s.x, s.z, Math.hypot(s.vx, s.vz));
    return s;
  };
};

describe('every attack can be seen coming', () => {
  it.each(GUNS)('a %s glows before it fires', (kind) => {
    for (const place of PLACES) {
      const w = emptyRun(place);
      let e = bring(w, kind);
      let glow = 0;
      let pause = 9;
      let shortest = Infinity;
      for (let t = 0; t < 15; t += STEP) {
        w.player.invuln = 1;
        if (e.dead) e = bring(w, kind);
        glow = e.charge > 0.01 ? glow + STEP : 0;
        const fired = steps(w, STEP).some((x) => x.t === 'enemyFire');
        // Several shots right after each other belong to the same attack.
        if (fired && pause > 0.3) shortest = Math.min(shortest, glow);
        pause = fired ? 0 : pause + STEP;
      }
      expect(shortest, `${place.difficulty}, ${place.sector}`).toBeLessThan(Infinity);
      expect(shortest, `${place.difficulty}, ${place.sector}`).toBeGreaterThan(
        0.36 * DIFFICULTIES[place.difficulty].warn,
      );
    }
  });

  it.each(GUNS)('a %s never fires from close by, from beside or from behind', (kind) => {
    for (const place of PLACES) {
      const w = emptyRun(place);
      const p = w.player;
      const rng = new Rng(7);
      let soonest = Infinity;
      let beside = 0;
      let shots = 0;
      watchShots(w, (x, z, speed) => {
        shots++;
        soonest = Math.min(soonest, Math.hypot(x - p.x, z - p.z) / speed);
        if (z > p.z - 5) beside++;
      });
      const input = idleInput();
      for (let t = 0; t < 30; t += 0.5) {
        if (w.enemies.count < 4) bring(w, kind, rng.range(-10, 10));
        // Up to them, away again, and from one side to the other.
        input.target = { x: rng.range(-18, 18), z: rng.range(ARENA.minZ, ARENA.maxZ) };
        steps(w, 0.5, () => {
          p.invuln = 1;
          return input;
        });
      }
      const where = `${place.difficulty}, ${place.sector}`;
      expect(shots, where).toBeGreaterThan(5);
      expect(beside, where).toBe(0);
      expect(soonest, where).toBeGreaterThan(DIFFICULTIES[place.difficulty].flight * 0.93);
    }
  });

  it('a Dart holds its course long enough to step aside, and then it does not turn any more', () => {
    for (const place of PLACES) {
      const w = emptyRun(place);
      const e = w.spawnEnemy('dart', 0, -70, { hx: 0, hz: -33 })!;
      const { warn } = DIFFICULTIES[place.difficulty];
      let since = 0;
      let last = e.heading;
      let rushed = false;
      for (let t = 0; t < 8 && !rushed; t += STEP) {
        w.player.invuln = 1;
        // The ship never stops, so a Dart that still aims has to turn.
        w.player.x = Math.sin(t * 2) * 9;
        rushed = steps(w, STEP).some((x) => x.t === 'dartRush');
        since = e.heading === last ? since + STEP : 0;
        last = e.heading;
      }
      expect(rushed).toBe(true);
      expect(since, `${place.difficulty}, ${place.sector}`).toBeGreaterThan(0.5 * warn);
      const course = e.heading;
      steps(w, 0.3);
      expect(e.heading).toBe(course);
    }
  });
});

describe('they take turns', () => {
  it.each(DIFFICULTY_ORDER)('on %s only a few attack at the same time', (difficulty) => {
    for (const sector of [SECTOR_ORDER[0]!, SECTOR_ORDER.at(-1)!]) {
      const w = emptyRun({ difficulty, sector });
      for (let i = 0; i < 14; i++) w.spawnEnemy('hornet', 0, -70, { hx: -16 + i * 2.4, hz: -30 - (i % 3) * 4 });
      let most = 0;
      steps(w, 14, () => {
        w.player.invuln = 1;
        let now = 0;
        w.enemies.forEach((e) => (now += Number(e.charge > 0)));
        most = Math.max(most, now);
        return idleInput();
      });
      expect(most, sector).toBe(w.attackers);
    }
  });

  it('more of them at once in later levels, and in harder modes', () => {
    const at = (difficulty: DifficultyId, sector: SectorId): number => emptyRun({ difficulty, sector }).attackers;
    for (const difficulty of DIFFICULTY_ORDER) {
      const list = SECTOR_ORDER.map((sector) => at(difficulty, sector));
      expect(list).toEqual([...list].sort((a, b) => a - b));
      expect(list.at(-1)).toBeGreaterThan(list[0]!);
    }
    for (const sector of SECTOR_ORDER) {
      const [easy, medium, hard] = DIFFICULTY_ORDER.map((difficulty) => at(difficulty, sector));
      expect(easy).toBeLessThan(medium!);
      expect(medium).toBeLessThan(hard!);
    }
  });

  it('who is shot down leaves its place to the next one', () => {
    const w = emptyRun({ difficulty: 'easy' });
    for (let i = 0; i < 6; i++) w.spawnEnemy('hornet', 0, -70, { hx: -15 + i * 6, hz: -30 });
    let fired = 0;
    for (let i = 0; i < 40; i++) {
      w.player.invuln = 1;
      fired += steps(w, 0.25, () => {
        w.player.invuln = 1;
        return idleInput();
      }).filter((e) => e.t === 'enemyFire').length;
      w.enemies.forEach((e) => {
        if (e.charge > 0) e.dead = true;
      });
      while (w.enemies.count < 6) w.spawnEnemy('hornet', 0, -70, { hx: -15 + w.enemies.count * 6, hz: -30 });
    }
    // Nobody ever got to fire, but there was always somebody who tried.
    expect(fired).toBeLessThan(8);
    let charging = 0;
    steps(w, 6, () => {
      w.player.invuln = 1;
      w.enemies.forEach((e) => (charging += Number(e.charge > 0)));
      return idleInput();
    });
    expect(charging).toBeGreaterThan(0);
  });
});

describe('a rock that breaks', () => {
  const count = (w: World): number => {
    let n = 0;
    w.rocks.forEach((r) => (n += Number(r.hp > 0)));
    return n;
  };

  it.each([1, 2, 3] as RockSize[])('close to the ship leaves nothing but dust (size %i)', (size) => {
    const w = emptyRun();
    const rock = w.spawnRock(size, 0, w.player.z - 9, 0, 20)!;
    breakRock(w, rock);
    expect(count(w)).toBe(0);
  });

  it.each([1, 2, 3] as RockSize[])(
    'further away leaves pieces, but not in the way of whoever shot it (size %i)',
    (size) => {
      for (let seed = 1; seed <= 60; seed++) {
        const w = emptyRun({ seed });
        const rock = w.spawnRock(size, 0, w.player.z - 18 - (seed % 20), 0, 14 + (seed % 10))!;
        breakRock(w, rock);
        expect(count(w)).toBe(2);
        const events = steps(w, 4);
        expect(
          events.some((e) => e.t === 'shieldHit'),
          `seed ${seed}`,
        ).toBe(false);
      }
    },
  );
});

describe('one mistake is one hit', () => {
  it.each(DIFFICULTY_ORDER)('on %s nothing can hurt the ship again right after a hit', (difficulty) => {
    const w = emptyRun({ difficulty });
    const { mercy } = DIFFICULTIES[difficulty];
    expect(damagePlayer(w, 10, 0, 1)).toBe(true);
    steps(w, mercy - 0.05);
    expect(damagePlayer(w, 10, 0, 1)).toBe(false);
    steps(w, 0.1);
    expect(damagePlayer(w, 10, 0, 1)).toBe(true);
  });

  it('the hit takes the shots around the ship with it, but not the ones far away', () => {
    const w = emptyRun();
    const near = w.shootHostile('orb', 4, w.player.z - 3, Math.PI, 1)!.id;
    const far = w.shootHostile('orb', 4, w.player.z - 20, Math.PI, 1)!.id;
    w.shootHostile('orb', 0, w.player.z - 0.5, Math.PI, 8);
    expect(steps(w, 0.1).some((e) => e.t === 'shieldHit')).toBe(true);
    const ids: number[] = [];
    w.hostile.forEach((s) => ids.push(s.id));
    expect(ids).not.toContain(near);
    expect(ids).toEqual([far]);
  });
});

describe('a Nova on board', () => {
  const lastHit = (o: Parameters<typeof emptyRun>[0], novas: number): { w: World; events: string[] } => {
    const w = emptyRun(o);
    w.player.nova = novas;
    w.player.shield = 0;
    w.player.hull = 5;
    damagePlayer(w, 60, 0, 1);
    return { w, events: steps(w, 0.05).map((e) => e.t) };
  };

  it('saves the ship on Easy, and only one is used', () => {
    const { w, events } = lastHit({ difficulty: 'easy' }, 2);
    expect(w.player.alive).toBe(true);
    expect(w.player.nova).toBe(1);
    expect(w.player.hull).toBeGreaterThan(20);
    expect(events).toContain('lifeline');
    expect(w.novaWave.active).toBe(true);
    expect(w.stats.deaths).toBe(0);
  });

  it('saves it on Medium too, but only once in a flight', () => {
    const { w } = lastHit({ difficulty: 'medium' }, 3);
    expect(w.player.alive).toBe(true);
    expect(w.player.nova).toBe(2);
    Object.assign(w.player, { shield: 0, hull: 1, invuln: 0 });
    damagePlayer(w, 60, 0, 1);
    expect(w.player.alive).toBe(false);
  });

  it('saves it on Easy as long as there is one', () => {
    const { w } = lastHit({ difficulty: 'easy' }, 3);
    for (let left = 2; left > 0; left--) {
      expect(w.player.nova).toBe(left);
      Object.assign(w.player, { shield: 0, hull: 1, invuln: 0 });
      damagePlayer(w, 60, 0, 1);
      expect(w.player.alive).toBe(true);
    }
  });

  it('does not on Hard, and never without one', () => {
    expect(lastHit({ difficulty: 'hard' }, 2).w.player.alive).toBe(false);
    expect(lastHit({ difficulty: 'easy' }, 0).w.player.alive).toBe(false);
  });

  it('every ship starts a level with two of them, and so does the next one after a loss', () => {
    for (const sector of SECTOR_ORDER) {
      const w = emptyRun(usualPlane(sector));
      expect(w.player.nova, sector).toBeGreaterThanOrEqual(2);
      w.player.nova = 0;
      w.player.shield = 0;
      w.player.hull = 1;
      damagePlayer(w, 60, 0, 1);
      expect(w.player.alive).toBe(false);
      steps(w, 3.5);
      expect(w.player.alive).toBe(true);
      expect(w.player.nova, sector).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('what flies in from far away', () => {
  it('a comet shows its way long before it comes', () => {
    for (const place of PLACES) {
      const w = emptyRun(place);
      const { warn } = DIFFICULTIES[place.difficulty];
      let line = -1;
      let rock = -1;
      w.script.start(new Hazards(w).comets(1), 'main');
      steps(w, 6, () => {
        w.player.invuln = 1;
        if (line < 0 && w.beams.count > 0) line = w.time;
        if (rock < 0 && w.rocks.count > 0) rock = w.time;
        return idleInput();
      });
      expect(rock - line, `${place.difficulty}, ${place.sector}`).toBeGreaterThan(0.85 * warn);
    }
  });
});
