import { describe, expect, it } from 'vitest';
import { DIFFICULTY_ORDER, ENEMIES } from '@/content/enemies';
import { PATHS, type PathId } from '@/content/paths';
import { SECTOR_ORDER } from '@/content/sectors';
import { idleInput } from '@/sim/bot';
import { ARENA, ENEMY_SIZE } from '@/sim/config';
import { damageEnemy } from '@/sim/damage';
import { Director } from '@/sim/director';
import { DART } from '@/sim/enemies';
import type { SimEvent } from '@/sim/events';
import type { DifficultyId, Enemy, EnemyId, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, PILOTS, steps, usualPlane } from '../helpers';

const KINDS = Object.keys(ENEMIES) as EnemyId[];
/** These fly to a spot and fight from there. */
const STATIONED = ['dart', 'hornet', 'needle', 'bulwark', 'brood', 'hound', 'prism', 'hydra'] as const;

/** The player only watches and cannot be hurt. */
const watch = (w: World, seconds: number, each: (w: World) => void = () => {}): SimEvent[] =>
  steps(w, seconds, () => {
    w.player.invuln = 1;
    each(w);
    return idleInput();
  });

const arrive = (kind: EnemyId, o: Partial<Enemy> = {}, difficulty: DifficultyId = 'medium'): { w: World; e: Enemy } => {
  const w = emptyRun({ difficulty });
  return { w, e: w.spawnEnemy(kind, 4, -78, { hx: 4, hz: -30, y: 12, ...o })! };
};

/** Every moment at which new shots appear, and how many. */
const volleys = (w: World, seconds: number): { time: number; shots: number; rest: number }[] => {
  const out: { time: number; shots: number; rest: number }[] = [];
  let last = 0;
  let id = w.newId();
  watch(w, seconds, () => {
    let fresh = 0;
    let top = id;
    w.hostile.forEach((s) => {
      if (s.id > id) fresh++;
      top = Math.max(top, s.id);
    });
    id = top;
    if (!fresh) return;
    out.push({ time: w.time, shots: fresh, rest: w.time - last });
    last = w.time;
  });
  return out;
};

describe('every enemy', () => {
  it.each(KINDS)('%s can be destroyed and gives points', (kind) => {
    const w = emptyRun();
    const e = w.spawnEnemy(kind, 0, -20)!;
    // Twice: once for the shield, once for the hull.
    damageEnemy(w, e, 1e6, 'bolt', 0, -20);
    damageEnemy(w, e, 1e6, 'bolt', 0, -20);
    const kill = w.drainEvents().find((x) => x.t === 'kill');
    expect(kill).toMatchObject({ enemy: kind });
    expect(w.score.points).toBeGreaterThan(0);
    expect(w.stats.kills).toBe(kind === 'mine' ? 0 : 1);
    steps(w, 0.1);
    expect(w.enemies.find((x) => x.kind === kind && !x.dead)).toBeNull();
  });

  it.each(KINDS)('%s takes more hits on higher difficulties and as an elite', (kind) => {
    const hp = DIFFICULTY_ORDER.map((difficulty) => emptyRun({ difficulty }).spawnEnemy(kind, 0, -20)!.maxHp);
    expect(hp).toEqual([...hp].sort((a, b) => a - b));
    expect(new Set(hp).size).toBe(3);
    expect(emptyRun().spawnEnemy(kind, 0, -20, { elite: true })!.maxHp).toBeGreaterThan(hp[1]! * 2);
  });

  it.each(KINDS)('%s never produces broken numbers', (kind) => {
    const w = emptyRun();
    for (const elite of [false, true])
      w.spawnEnemy(kind, elite ? -6 : 6, -70, { hx: elite ? -6 : 6, hz: -28, y: 10, elite });
    watch(w, 25, () => {
      w.enemies.forEach((e) => {
        for (const v of [e.x, e.y, e.z, e.heading, e.bank, e.charge]) expect(Number.isFinite(v)).toBe(true);
        expect(e.charge).toBeGreaterThanOrEqual(0);
        expect(e.charge).toBeLessThanOrEqual(1);
      });
    });
  });

  it.each(KINDS)('%s does not stay forever', (kind) => {
    // Mines drift, everything else flies on its own.
    const { w } = arrive(kind, kind === 'mine' ? { vz: 3.4 } : {});
    // The Brood is the longest guest, and even that one leaves.
    watch(w, 75);
    expect(w.enemies.find((e) => e.kind === kind && e.age > 60)).toBeNull();
  });
});

describe('arrival', () => {
  it.each(STATIONED)('%s reaches its spot on the fight plane', (kind) => {
    const { w, e } = arrive(kind);
    let nearest = Infinity;
    // Some are on their way to the next place soon after.
    watch(w, 3.4, () => {
      if (e.y === 0) nearest = Math.min(nearest, Math.hypot(e.x - e.hx, e.z - e.hz));
    });
    expect(nearest).toBeLessThan(1);
  });

  it('nobody appears out of nowhere: they all start outside the view', () => {
    for (const id of Object.keys(PATHS) as PathId[]) {
      const [x, y, z] = PATHS[id].points;
      expect(Math.abs(x!) > 26 || Math.abs(y!) > 16 || z! < ARENA.spawnZ, id).toBe(true);
    }
  });
});

describe('what they do', () => {
  it('Mites keep the shape of their path and leave at its end', () => {
    const w = emptyRun();
    const e = w.spawnOnPath('mite', 'swoop', { speed: 23 })!;
    const mirror = w.spawnOnPath('mite', 'swoop', { speed: 23, mirror: true })!;
    watch(w, 2.5);
    expect(mirror.x).toBeCloseTo(-e.x);
    expect(mirror.z).toBeCloseTo(e.z);
    watch(w, PATHS.swoop.length / 23);
    expect(w.enemies.count).toBe(0);
  });

  it('only Mites marked as shooters fire', () => {
    const shots = (shooter: boolean): number => {
      const w = emptyRun();
      for (let i = 0; i < 4; i++) w.spawnOnPath('mite', 'serpent', { shooter, offX: i });
      return watch(w, 5).filter((e) => e.t === 'enemyFire').length;
    };
    expect(shots(false)).toBe(0);
    expect(shots(true)).toBeGreaterThan(2);
  });

  it('a Dart locks its course before it rushes, so stepping aside works', () => {
    const { w, e } = arrive('dart');
    let locked = 0;
    const events = watch(w, 2.9, () => {
      if (e.warnT > 0 && e.warnT < w.warn(DART.hold) - 0.01) locked ||= e.heading;
      // Moves away as soon as the course is fixed.
      if (locked) w.player.x = Math.min(ARENA.halfW, w.player.x + 0.2);
    });
    expect(events.some((x) => x.t === 'dartRush')).toBe(true);
    expect(e.heading).toBeCloseTo(locked, 5);
    expect(e.speed).toBeGreaterThan(40);
  });

  it('and there is just enough time to step aside, even in the last sector', () => {
    const w = emptyRun({ sector: SECTOR_ORDER.at(-1)! });
    const { speed, bodyR } = w.player.stats;
    const room = w.warn(DART.hold);
    // The way out of its path, compared with the way the ship can make before and while it flies.
    expect((room + 0.45) * speed * 0.75).toBeGreaterThan(ENEMIES.dart.r * ENEMY_SIZE.dart + bodyR);
  });

  it('Mites fire single shots first, then pairs, then three at once, and sooner in the harder modes', () => {
    const sizes = (difficulty: DifficultyId): number[] =>
      SECTOR_ORDER.map((sector) => {
        const w = emptyRun({ sector, difficulty });
        w.spawnOnPath('mite', 'serpent', { shooter: true });
        return volleys(w, 5)[0]!.shots;
      });
    expect(sizes('easy')).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3]);
    expect(sizes('medium')).toEqual([1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
    expect(sizes('hard')).toEqual([1, 2, 2, 2, 2, 3, 3, 3, 3, 3]);
  });

  it('a Dart leaves nothing behind in the first sector, and shards on both sides later', () => {
    const shards = (sector: SectorId): number => {
      const w = emptyRun({ sector });
      w.spawnEnemy('dart', 4, -78, { hx: 4, hz: -30, y: 12 });
      return volleys(w, 3).reduce((n, v) => n + v.shots, 0);
    };
    expect(shards('rime')).toBe(0);
    expect(shards('foundry')).toBe(8);
  });

  it.each([
    ['a Hornet fires four shots in a row, then a fan, then four again', false, [4, 1, 4, 1], [1, 5]],
    ['an elite Hornet fires five pairs in a row and a wider fan', true, [5, 1, 5, 1], [2, 7]],
  ])('%s', (_name, elite, rhythm, sizes) => {
    const { w } = arrive('hornet', { elite });
    const all = volleys(w, 9);
    const groups: number[][] = [];
    for (const v of all) {
      if (v.rest > 0.5) groups.push([]);
      groups.at(-1)!.push(v.shots);
    }
    expect(groups.slice(0, 4).map((g) => g.length)).toEqual(rhythm);
    expect(groups[0]).toEqual(Array.from({ length: rhythm[0]! }, () => sizes[0]));
    expect(groups[1]).toEqual([sizes[1]]);
  });

  /** The same ship on Hard, but it has seen more of the war. */
  it.each([
    ['hornet', 'foundry', false, [1, 1, 1, 1, 5]],
    ['hornet', 'cinder', false, [1, 1, 1, 1, 1, 7]],
    ['hornet', 'cinder', true, [2, 2, 2, 2, 2, 2, 9]],
    ['weaver', 'foundry', false, [5, 10, 5]],
    ['weaver', 'cinder', false, [7, 14, 7]],
    ['weaver', 'cinder', true, [9, 18, 9]],
    ['bulwark', 'cinder', false, [3, 12, 3]],
    ['bulwark', 'corona', false, [5, 16, 5]],
    ['bulwark', 'corona', true, [7, 22, 7]],
  ] as const)('a %s in %s (elite: %s) fires %j', (kind, sector, elite, want) => {
    const w = emptyRun({ sector, difficulty: 'hard' });
    w.spawnEnemy(kind, 0, -30, { hx: 0, hz: -30, b: kind === 'weaver' ? 1 : 0, elite, fireT: 0.05 });
    expect(
      volleys(w, 8)
        .map((v) => v.shots)
        .slice(0, want.length),
    ).toEqual(want);
  });

  it('a Weaver takes turns: an aimed fan, then a ring that goes everywhere', () => {
    const w = emptyRun();
    w.spawnEnemy('weaver', 0, -36, { hx: 0, b: 1, fireT: 0.05 });
    expect(
      volleys(w, 6)
        .map((v) => v.shots)
        .slice(0, 3),
    ).toEqual([5, 10, 5]);
  });

  it('a Weaver fires a fan with gaps a ship fits through', () => {
    const w = emptyRun();
    const e = w.spawnEnemy('weaver', 0, -30, { hx: 0, b: 1, fireT: 0.05 })!;
    for (let i = 0; i < 20 && w.hostile.count === 0; i++) watch(w, 0.1);
    expect(w.hostile.count).toBe(5);
    const headings = Array.from({ length: 5 }, (_, i) => w.hostile.items[i]!.heading).sort((a, b) => a - b);
    const distance = w.player.z - e.z;
    for (let i = 1; i < 5; i++) {
      const gap = (headings[i]! - headings[i - 1]!) * distance;
      expect(gap).toBeGreaterThan(2 * (w.player.stats.hitR + 0.4) * 1.5);
    }
  });

  it('a Sower crosses the screen and drops mines', () => {
    const w = emptyRun();
    w.spawnEnemy('sower', -29, -34, { hz: -34, mirror: 1, y: 7, fireT: 0.9 });
    let mines = 0;
    watch(w, 4, () => {
      let n = 0;
      w.enemies.forEach((e) => (n += Number(e.kind === 'mine')));
      mines = Math.max(mines, n);
    });
    expect(mines).toBeGreaterThanOrEqual(2);
    watch(w, 6);
    expect(w.enemies.find((e) => e.kind === 'sower')).toBeNull();
  });

  it('a mine drifts towards a ship that comes close, but never as fast as the slowest ship', () => {
    const w = emptyRun({ sector: SECTOR_ORDER.at(-1)! });
    const near = w.spawnEnemy('mine', -9, 2, { vx: 0, vz: 0 })!;
    const far = w.spawnEnemy('mine', 0, -26, { vx: 0, vz: 0 })!;
    let fastest = 0;
    watch(w, 1.2, () => {
      if (!near.dead) fastest = Math.max(fastest, Math.hypot(near.x - near.px, near.z - near.pz) * 120);
    });
    expect(near.x).toBeGreaterThan(-7);
    expect(fastest).toBeGreaterThan(3);
    expect(fastest).toBeLessThan(9);
    expect(far.z).toBeCloseTo(-26, 1);
  });

  it('a mine goes off near the ship, but not right away', () => {
    const w = emptyRun();
    w.spawnEnemy('mine', 0, -2, { vz: 0 });
    watch(w, 0.9);
    expect(w.hostile.count).toBe(0);
    const events = watch(w, 0.8);
    expect(events.some((e) => e.t === 'mineBlast')).toBe(true);
    expect(w.enemies.count).toBe(0);
    expect(w.hostile.count).toBeGreaterThan(8);
  });

  it('a Needle shows a thin line first, then burns, and stops aiming in between', () => {
    const { w, e } = arrive('needle');
    const seen: string[] = [];
    let fired = 0;
    let aim = 0;
    watch(w, 6, () => {
      if (fired) return;
      const b = w.beams.count > 0 ? w.beams.items[0]! : null;
      if (!b) return;
      if (b.age < b.warm) {
        if (b.warm - b.age < 0.3) aim ||= e.heading;
        w.player.x = Math.sin(w.time) * 10;
        if (!seen.includes('warn')) seen.push('warn');
      } else {
        fired = w.time;
        seen.push('fire');
        expect(b.heading).toBeCloseTo(aim, 5);
      }
    });
    expect(seen).toEqual(['warn', 'fire']);
  });

  it('a beam disappears together with the Needle that made it', () => {
    const { w, e } = arrive('needle');
    watch(w, 2.4);
    expect(w.beams.count).toBe(1);
    damageEnemy(w, e, 1e6, 'bolt', e.x, e.z);
    watch(w, 0.05);
    expect(w.beams.count).toBe(0);
  });

  it('a Bulwark gets its shield back when it is left alone', () => {
    const { w, e } = arrive('bulwark');
    watch(w, 2.5);
    damageEnemy(w, e, e.shield + 1, 'bolt', e.x, e.z);
    expect(w.drainEvents().some((x) => x.t === 'shieldBreak')).toBe(true);
    expect(e.shield).toBe(0);
    watch(w, 5);
    expect(e.shield).toBe(0);
    watch(w, 1);
    expect(e.shield).toBe(e.shieldMax);
  });

  it('a Bulwark fills the time between its heavy shots with rings', () => {
    const { w } = arrive('bulwark');
    const all = volleys(w, 11);
    expect(all.map((v) => v.shots).slice(0, 4)).toEqual([3, 12, 3, 12]);
  });

  it('missiles are good against shields', () => {
    const { w, e } = arrive('bulwark');
    const before = e.shield;
    damageEnemy(w, e, 10, 'bolt', 0, 0);
    const byBolt = before - e.shield;
    damageEnemy(w, e, 10, 'missile', 0, 0);
    expect(before - byBolt - e.shield).toBeCloseTo(byBolt * 2.5);
  });

  it('a Brood launches Mites that hunt the player', () => {
    const { w } = arrive('brood');
    w.player.x = -12;
    let events: SimEvent[] = [];
    for (let i = 0; i < 60 && !events.some((e) => e.t === 'launch'); i++) events = watch(w, 0.1);
    const mites = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.kind === 'mite');
    expect(mites).toHaveLength(5);
    const distance = (e: Enemy): number => Math.hypot(e.x - w.player.x, e.z - w.player.z);
    const before = mites.map(distance);
    // They fan out first, then turn and dive.
    watch(w, 2);
    mites.forEach((e, i) => expect(distance(e)).toBeLessThan(before[i]! - 8));
  });

  it('they hold their fire while the player has no ship', () => {
    const w = emptyRun();
    w.spawnEnemy('weaver', 0, -30, { hx: 0, b: 1, fireT: 0 });
    w.player.alive = false;
    w.player.respawnT = 99;
    steps(w, 2);
    expect(w.hostile.count).toBe(0);
  });

  it('shots are faster on higher difficulties', () => {
    const speed = DIFFICULTY_ORDER.map((difficulty) => {
      const s = emptyRun({ difficulty }).shootHostile('orb', 0, -20, Math.PI, 10)!;
      return Math.hypot(s.vx, s.vz);
    });
    expect(speed).toEqual([...speed].sort((a, b) => a - b));
  });
});

/**
 * For a long time most ships were gone before they had done anything. The waves looked dangerous and were not.
 * An average player with the plane of that sector meets three of a kind. Each of them has to get its attack in.
 */
describe('nobody is gone before the first attack', () => {
  const ATTACKS: SimEvent['t'][] = ['enemyFire', 'dartRush', 'beamFire'];
  const attacks = (kind: EnemyId, sector: SectorId): number => {
    const flights = 8;
    let count = 0;
    for (let seed = 1; seed <= flights; seed++) {
      const w = emptyRun({ ...usualPlane(sector), seed, lives: 99 });
      w.player.level = 4;
      const d = new Director(w);
      w.script.start(
        kind === 'weaver'
          ? d.weavers(3)
          : d.station(kind, [
              [-9, -31],
              [0, -34],
              [9, -31],
            ]),
        'main',
      );
      const pilot = PILOTS.average();
      let here = 0;
      steps(w, 16, () => {
        here = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.kind === kind).length;
        return pilot.think(w);
      }).forEach((e) => {
        if (ATTACKS.includes(e.t)) count++;
      });
      expect(here, 'nobody stays forever').toBeLessThan(3);
    }
    return count / flights / 3;
  };

  it.each([
    ['dart', 'rime', 0.25],
    ['hornet', 'rime', 2],
    ['weaver', 'tempest', 1.3],
    ['needle', 'tempest', 0.8],
    ['bulwark', 'foundry', 1.5],
    ['hound', 'wake', 1],
    ['prism', 'beacon', 2.5],
    ['hydra', 'nest', 7],
    ['pod', 'nest', 0.3],
  ] as const)('a %s, neither in %s nor in the last sector', (kind, sector, least) => {
    // A Hornet fires a row of shots, a Prism three beams at once and a Hydra a stream of nine. A quick pilot catches
    // some of the Darts and Pods in time, and that is what they are for.
    expect(attacks(kind, sector), sector).toBeGreaterThan(least);
    expect(attacks(kind, 'horizon'), 'horizon').toBeGreaterThan(least);
  });
});

describe('the hunters of the second chapter', () => {
  const heading = (s: { vx: number; vz: number }): number => Math.atan2(-s.vx, -s.vz);

  it('a Hound sends shots that follow the ship for a while and then give up', () => {
    const { w } = arrive('hound');
    let first = 0;
    const turns: { age: number; heading: number; speed: number }[] = [];
    watch(w, 9, () => {
      w.player.x = Math.sin(w.time * 1.5) * 12;
      const s = w.hostile.find((x) => x.kind === 'seeker' && (first === 0 || x.id === first));
      if (!s) return;
      first = s.id;
      turns.push({ age: s.age, heading: heading(s), speed: Math.hypot(s.vx, s.vz) });
    });
    const turned = (from: number, to: number): number => {
      const part = turns.filter((t) => t.age >= from && t.age < to);
      let sum = 0;
      for (let i = 1; i < part.length; i++) sum += Math.abs(part[i]!.heading - part[i - 1]!.heading);
      return sum;
    };
    expect(turns.length).toBeGreaterThan(60);
    expect(turned(0, 1.6)).toBeGreaterThan(0.6);
    expect(turned(2.6, 9)).toBe(0);
    for (const t of turns) expect(t.speed).toBeCloseTo(turns[0]!.speed, 3);
  });

  it.each(['kestrel', 'mistral', 'bastion'] as const)('and a %s that keeps moving shakes them off', (ship) => {
    for (const sector of SECTOR_ORDER.slice(-3)) {
      const w = emptyRun({ ship, sector });
      w.shootHostile('seeker', 6, -34, Math.PI + 0.7, 13);
      w.shootHostile('seeker', 6, -34, Math.PI - 0.7, 13);
      w.player.x = w.player.px = -15;
      const events = steps(w, 5, (x) => ({ ...idleInput(), moveX: x.time % 3 < 1.5 ? 1 : -1 }));
      expect(events.some((e) => e.t === 'shieldHit' || e.t === 'hullHit')).toBe(false);
    }
  });

  it('a Hound never fires twice from the same place', () => {
    const { w, e } = arrive('hound');
    const places: number[] = [];
    let id = 0;
    watch(w, 12, () => {
      const s = w.hostile.find((x) => x.id > id);
      if (!s) return;
      w.hostile.forEach((x) => (id = Math.max(id, x.id)));
      places.push(e.x);
    });
    expect(places.length).toBeGreaterThan(3);
    for (let i = 1; i < places.length; i++) expect(Math.abs(places[i]! - places[i - 1]!)).toBeGreaterThan(5);
  });

  const pair = (w: World): [Enemy, Enemy] => {
    w.script.start(new Director(w).lashes(1), 'main');
    steps(w, 0.05, () => {
      w.player.invuln = 1;
      return idleInput();
    });
    const list = w.enemies.items.slice(0, w.enemies.count).filter((e) => e.kind === 'lash');
    expect(list).toHaveLength(2);
    return [list[0]!, list[1]!];
  };

  it('two Lashes hold a beam between them, from one to the other and not further', () => {
    const w = emptyRun({ sector: 'foundry' });
    const [a, b] = pair(w);
    let checked = 0;
    watch(w, 6, () => {
      const beam = w.beams.find(() => true);
      if (!beam || beam.age < beam.warm) return;
      checked++;
      expect(Math.hypot(beam.x - a.x, beam.z - a.z)).toBeLessThan(0.6);
      expect(beam.x - Math.sin(beam.heading) * beam.len).toBeCloseTo(b.x, 0);
      expect(beam.z - Math.cos(beam.heading) * beam.len).toBeCloseTo(b.z, 0);
    });
    expect(checked).toBeGreaterThan(200);
    expect(w.beams.count).toBe(1);
  });

  it('when one of them is gone, so is the beam, and the other one attacks', () => {
    const w = emptyRun({ sector: 'foundry' });
    const [a, b] = pair(w);
    watch(w, 3);
    expect(w.beams.count).toBe(1);
    damageEnemy(w, a, 1e6, 'bolt', 0, 0);
    watch(w, 0.05);
    expect(w.beams.count).toBe(0);
    const before = Math.hypot(b.x - w.player.x, b.z - w.player.z);
    watch(w, 1.4);
    const after = b.dead ? 0 : Math.hypot(b.x - w.player.x, b.z - w.player.z);
    expect(after).toBeLessThan(before - 12);
  });

  it('a Prism turns its beams one way, rests, and turns them back', () => {
    const { w, e } = arrive('prism', { hx: 0 });
    const spans: number[] = [];
    let last = e.heading;
    let sum = 0;
    let burning = false;
    watch(w, 14, () => {
      const on = w.beams.items.slice(0, w.beams.count).some((b) => b.age > b.warm && b.age < b.warm + b.live);
      if (on) sum += e.heading - last;
      if (burning && !on) {
        spans.push(sum);
        sum = 0;
      }
      burning = on;
      last = e.heading;
    });
    expect(spans.length).toBeGreaterThanOrEqual(2);
    expect(Math.sign(spans[0]!)).toBe(-Math.sign(spans[1]!));
    // Three beams leave a third of a circle between them. It never turns further than that.
    for (const s of spans) {
      expect(Math.abs(s)).toBeGreaterThan(0.8);
      expect(Math.abs(s)).toBeLessThan((Math.PI * 2) / 3);
    }
  });

  it('a Hydra breaks into three Darts, and they rush one after the other', () => {
    const { w, e } = arrive('hydra');
    watch(w, 3);
    damageEnemy(w, e, 1e6, 'bolt', e.x, e.z);
    const rushes: number[] = [];
    let darts = 0;
    const events: SimEvent[] = [];
    watch(w, 3, () => {
      darts = Math.max(
        darts,
        w.enemies.items.slice(0, w.enemies.count).filter((x) => x.kind === 'dart' && !x.dead).length,
      );
      for (const x of w.enemies.items.slice(0, w.enemies.count))
        if (x.kind === 'dart' && x.state === 2 && !events.some((q) => q === (x as unknown))) {
          events.push(x as unknown as SimEvent);
          rushes.push(w.time);
        }
    });
    expect(darts).toBe(3);
    expect(rushes).toHaveLength(3);
    expect(rushes[1]! - rushes[0]!).toBeGreaterThan(0.12);
    expect(rushes[2]! - rushes[1]!).toBeGreaterThan(0.12);
  });

  const mites = (w: World): Enemy[] => w.enemies.items.slice(0, w.enemies.count).filter((x) => x.kind === 'mite');

  it('a Pod sinks towards the ship and glows, and then it opens: four Mites and a ring of shots', () => {
    const { w, e } = arrive('pod');
    let opened = 0;
    let glow = 0;
    const events = watch(w, 12, () => {
      if (e.dead) return;
      opened = e.z;
      // The glow is the clock: it only goes up.
      expect(e.charge).toBeGreaterThanOrEqual(glow - 0.01);
      glow = e.charge;
      expect(mites(w)).toHaveLength(0);
    });
    expect(e.dead).toBe(true);
    expect(glow).toBeGreaterThan(0.95);
    expect(events.filter((x) => x.t === 'launch')).toHaveLength(1);
    // Close enough to be a threat, far enough to see what comes out of it.
    expect(opened).toBeGreaterThan(-16);
    expect(opened).toBeLessThan(-7);
    expect(events.some((x) => x.t === 'kill')).toBe(false);
  });

  it('what comes out of a Pod hunts the ship', () => {
    const { w } = arrive('pod');
    let most = 0;
    let shots = 0;
    let closest = 99;
    watch(w, 16, () => {
      most = Math.max(most, mites(w).length);
      shots = Math.max(shots, w.hostile.count);
      for (const m of mites(w)) closest = Math.min(closest, Math.hypot(m.x - w.player.x, m.z - w.player.z));
    });
    expect(most).toBe(4);
    expect(shots).toBeGreaterThanOrEqual(8);
    expect(closest).toBeLessThan(4);
  });

  it('a Pod stays shut while the player has no ship', () => {
    const { w, e } = arrive('pod');
    w.player.alive = false;
    w.player.respawnT = 99;
    steps(w, 14);
    expect(e.dead).toBe(false);
    expect(mites(w)).toHaveLength(0);
  });

  it('nothing comes out of a Pod that is shot before it opens', () => {
    const { w, e } = arrive('pod');
    watch(w, 4);
    expect(e.dead).toBe(false);
    damageEnemy(w, e, 1e6, 'bolt', e.x, e.z);
    const events = watch(w, 4, () => {
      expect(mites(w)).toHaveLength(0);
      expect(w.hostile.count).toBe(0);
    });
    expect(events.some((x) => x.t === 'launch')).toBe(false);
  });
});
