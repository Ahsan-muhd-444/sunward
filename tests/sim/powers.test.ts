import { beforeEach, describe, expect, it } from 'vitest';
import { FIRE } from '@/content/enemies';
import { POWER_ORDER } from '@/content/powers';
import { estimateDps, WEAPON_ORDER } from '@/content/weapons';
import { Bot, idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { rankOf, takeCard } from '@/sim/cards';
import type { BossPart, Enemy, PowerId, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { dummy, emptyRun, hold, makeRun, playWithBot, steps, type RunOptions } from '../helpers';

const TRIGGER = { ...idleInput(), fire: true };
const NOVA = { ...idleInput(), nova: true };

type Ranks = Partial<Record<PowerId, number>>;
const equip = (w: World, powers: Ranks): World => {
  for (const id in powers) takeCard(w, { kind: 'power', id: id as PowerId, ranks: powers[id as PowerId]! });
  return w;
};
const plane = (powers: Ranks, o: RunOptions = {}): World => equip(emptyRun(o), powers);
const lost = (e: Enemy | BossPart): number => 1e9 - e.hp;

/** Damage per second on one big target. */
const dps = (powers: Ranks, weapon: WeaponId = 'pulse'): number => {
  const w = plane(powers, { weapon });
  const e = dummy(w, 0, -26);
  hold(w, 1, [[e, 0, -26]]);
  const before = e.hp;
  hold(w, 6, [[e, 0, -26]]);
  return (before - e.hp) / 6;
};

/** A boss with one weak spot that holds forever. */
const atBoss = (powers: Ranks): { w: World; part: BossPart } => {
  const w = plane(powers);
  startBoss(w, 'harrow');
  steps(w, 5);
  const part = w.boss!.parts.find((p) => p.state === 'open')!;
  for (const p of w.boss!.parts) p.hp = p.maxHp = 1e9;
  return { w, part };
};

describe('guns', () => {
  it.each(['wings', 'tempo', 'heavy', 'burn', 'focus', 'wingmen', 'rack', 'storm'] as const)(
    '%s hits harder with every rank, and the bosses know about it',
    (id) => {
      const values = [0, 1, 2, 3].map((rank) => dps(rank ? { [id]: rank } : {}));
      for (let i = 1; i < values.length; i++) {
        expect(values[i]! / values[i - 1]!, `rank ${i}: ${values.map(Math.round).join(' ')}`).toBeGreaterThan(1.05);
        const { player } = plane({ [id]: i });
        const guess = estimateDps(player);
        expect(Math.abs(values[i]! - guess) / guess, `rank ${i}: ${values[i]!.toFixed(0)}, not ${guess}`).toBeLessThan(
          0.2,
        );
      }
    },
  );

  it('heavy shots go through one enemy more per rank', () => {
    const reached = (heavy: number): number => {
      const w = plane(heavy ? { heavy } : {});
      const list = [-8, -14, -20, -26, -32].map((z) => [dummy(w, 0, z, { r: 0.8 }), 0, z] as [Enemy, number, number]);
      hold(w, 0.6, list);
      return list.filter(([e]) => lost(e) > 0).length;
    };
    expect([0, 1, 2, 3].map(reached)).toEqual([1, 2, 3, 4]);
  });

  it.each(WEAPON_ORDER)('with Ricochet %s reaches ships that are not in the way', (weapon) => {
    const reached = (ricochet: number): number => {
      const w = plane(ricochet ? { ricochet } : {}, { weapon });
      const spots = [
        [0, -14],
        [12, -19],
        [5, -31],
        [-10, -33],
      ] as const;
      const list = spots.map(([x, z]) => [dummy(w, x, z, { r: 1 }), x, z] as [Enemy, number, number]);
      hold(w, 2.5, list);
      return list.reduce((sum, [e]) => sum + lost(e), 0);
    };
    expect(reached(1)).toBeGreaterThan(reached(0) * 1.15);
    expect(reached(3)).toBeGreaterThan(reached(1));
  });

  it('a target goes on burning after the last hit, and rocks do not', () => {
    const w = plane({ burn: 1 });
    const e = dummy(w, 0, -14);
    hold(w, 0.5, [[e, 0, -14]]);
    steps(w, 0.6);
    const before = e.hp;
    steps(w, 1);
    expect(before - e.hp).toBeGreaterThan(8);
    steps(w, 4);
    const after = e.hp;
    steps(w, 1);
    expect(e.hp).toBe(after);

    const r = w.spawnRock(3, 0, -14, 0, 0)!;
    r.hp = r.maxHp = 1e9;
    steps(w, 0.4, TRIGGER);
    steps(w, 1.2);
    const { hp } = r;
    steps(w, 1);
    expect(r.hp).toBe(hp);
  });

  it('bosses burn too', () => {
    const { w, part } = atBoss({ burn: 3 });
    steps(w, 1.2, (x) => ({ ...TRIGGER, target: { x: part.x, z: x.player.z } }));
    steps(w, 0.8);
    const { hp } = part;
    expect(hp).toBeLessThan(1e9);
    steps(w, 0.4);
    expect(part.hp).toBeLessThan(hp);
  });

  it('Focus grows on one target and is lost when the plane looks away', () => {
    const w = plane({ focus: 3 }, { weapon: 'lance' });
    const e = dummy(w, 0, -14);
    const second = (): number => {
      const before = e.hp;
      hold(w, 0.5, [[e, 0, -14]]);
      return before - e.hp;
    };
    const first = second();
    hold(w, 1.6, [[e, 0, -14]]);
    expect(second() / first).toBeGreaterThan(1.7);
    steps(w, 2.5);
    expect(second() / first).toBeLessThan(1.2);
  });

  it('a destroyed ship throws splinters at the others', () => {
    const w = plane({ shatter: 1 });
    const around = [
      [6, -18],
      [-6, -18],
      [5, -23],
      [-5, -23],
    ] as const;
    const others = around.map(([x, z]) => [dummy(w, x, z, { r: 1.5 }), x, z] as [Enemy, number, number]);
    const victim = dummy(w, 0, -18, { r: 1, hp: 5 });
    hold(w, 1, [[victim, 0, -18], ...others]);
    expect(victim.dead).toBe(true);
    expect(others.filter(([e]) => lost(e) > 0).length).toBeGreaterThanOrEqual(2);
  });

  it('splinters never fill up the sky', () => {
    const w = plane({ shatter: 3, ricochet: 3, burn: 3 });
    for (let i = 0; i < 90; i++) w.spawnEnemy('mite', (i % 15) * 2 - 14, -12 - Math.floor(i / 15) * 3, { hp: 1, y: 0 });
    let most = 0;
    steps(w, 4, (x) => {
      most = Math.max(most, x.friendly.count);
      return TRIGGER;
    });
    expect(w.stats.kills).toBeGreaterThan(40);
    expect(most).toBeLessThan(w.friendly.capacity * 0.8);
  });
});

describe('friends', () => {
  it('wingmen never leave, and they look for targets themselves', () => {
    const w = plane({ wingmen: 1 });
    steps(w, 60);
    const e = dummy(w, 13, -14, { r: 1.2 });
    hold(w, 2, [[e, 13, -14]]);
    expect(lost(e)).toBeGreaterThan(20);
  });

  it('moons ram what comes close', () => {
    for (const moons of [1, 2, 3]) {
      const w = plane({ moons });
      const e = dummy(w, 3.4, 2, { r: 0.8 });
      w.player.invuln = 99;
      hold(w, 6, [[e, 3.4, 2]], idleInput());
      expect(lost(e)).toBeGreaterThan(60 * moons);
    }
  });

  it('moons eat shots', () => {
    const hits = (moons: number): number => {
      const w = plane(moons ? { moons } : {});
      let taken = 0;
      for (let i = 0; i < 80; i++) {
        const a = (i * 2.4) % (Math.PI * 2);
        const { x, z } = w.player;
        w.shootHostile('orb', x + Math.sin(a) * 9, z + Math.cos(a) * 9, a, 14);
        // One at a time, because a hit takes the other shots around the ship with it.
        steps(w, 0.8);
        w.player.invuln = 0;
        w.player.hull = w.player.stats.hull;
        w.player.shield = w.player.stats.shield;
      }
      taken = w.stats.shieldDamage + w.stats.hullDamage;
      return taken;
    };
    const none = hits(0);
    expect(hits(1)).toBeLessThan(none * 0.93);
    expect(hits(3)).toBeLessThan(none * 0.8);
  });

  it('rockets that belong to the plane stay after a crash', () => {
    const w = plane({ rack: 1 });
    w.player.nova = 0;
    w.player.hull = w.player.shield = 1;
    w.shootHostile('heavy', 0, 0, Math.PI, 20, FIRE.beam);
    steps(w, 5);
    expect(w.stats.deaths).toBe(1);
    const events = steps(w, 3, TRIGGER);
    expect(events.filter((e) => e.t === 'launch').length).toBeGreaterThan(1);
  });

  it('the storm coil strikes by itself, more ships with every rank', () => {
    const struck = (storm: number): number => {
      const w = plane({ storm });
      const list = [-12, -7, -2, 3, 8, 13].map((x) => [dummy(w, x, -20, { r: 1 }), x, -20] as [Enemy, number, number]);
      let most = 0;
      for (let i = 0; i < 12; i++) {
        const before = list.map(([e]) => e.hp);
        hold(w, 0.3, list, idleInput());
        most = Math.max(most, list.filter(([e], j) => e.hp < before[j]!).length);
      }
      return most;
    };
    expect([1, 2, 3].map(struck)).toEqual([2, 3, 5]);
  });
});

describe('guard', () => {
  it('a bigger shield is full at once', () => {
    const w = emptyRun();
    const { shield } = w.player.stats;
    w.player.shield = 0;
    equip(w, { cells: 1 });
    expect(w.player.shield).toBeCloseTo(shield * 1.4);
    equip(w, { cells: 2 });
    expect(w.player.shield).toBeCloseTo(shield * 2.2);
  });

  it('every kill repairs the hull, but never beyond full', () => {
    const w = plane({ nanites: 2 });
    w.player.hull = 40;
    for (let i = 0; i < 5; i++) w.spawnEnemy('mite', 0, -10 - i * 2, { hp: 1, y: 0 });
    steps(w, 1, TRIGGER);
    const { kills } = w.stats;
    expect(kills).toBeGreaterThan(2);
    expect(w.player.hull).toBeGreaterThan(40 + kills);
    w.player.hull = w.player.stats.hull - 0.5;
    w.spawnEnemy('mite', 0, -10, { hp: 1, y: 0 });
    steps(w, 0.5, TRIGGER);
    expect(w.player.hull).toBe(w.player.stats.hull);
  });

  it('the mirror throws the shots around the ship back at the enemy', () => {
    const w = plane({ mirror: 1 });
    const e = dummy(w, 0, -16, { r: 2 });
    for (let i = 0; i < 8; i++) w.shootHostile('orb', -3.5 + i, -2.5, Math.PI, 0.01);
    w.shootHostile('orb', 0, 0.2, Math.PI, 20);
    hold(w, 0.3, [[e, 0, -16]], idleInput());
    expect(w.hostile.count).toBe(0);
    hold(w, 1.5, [[e, 0, -16]], idleInput());
    expect(lost(e)).toBeGreaterThan(100);
  });

  it('without a shield there is no mirror', () => {
    const w = plane({ mirror: 3 });
    w.player.shield = w.player.sinceHit = 0;
    for (let i = 0; i < 6; i++) w.shootHostile('orb', -3 + i, -3, Math.PI, 0.01);
    w.shootHostile('orb', 0, 0.2, Math.PI, 20);
    steps(w, 0.2);
    expect(w.player.hull).toBeLessThan(w.player.stats.hull);
    expect(w.friendly.count).toBe(0);
  });

  it('a dash leaves a line of fire that hurts and eats shots', () => {
    const w = plane({ phase: 1 });
    const e = dummy(w, 6, 2, { r: 1 });
    w.player.x = -4;
    const dash = { ...idleInput(), dash: true, moveX: 1 };
    w.player.invuln = 99;
    hold(w, 0.25, [[e, 6, 2]], dash);
    for (let i = 0; i < 6; i++) w.shootHostile('orb', i, -1, Math.PI, 8);
    hold(w, 0.8, [[e, 6, 2]], idleInput());
    expect(lost(e)).toBeGreaterThan(40);
    expect(w.hostile.count).toBeLessThanOrEqual(1);
    steps(w, 2);
    expect(w.fires.count).toBe(0);
  });

  it('the fire of a better dash is hotter and stays longer', () => {
    const burnt = (phase: number): number => {
      const w = plane({ phase });
      const e = dummy(w, 5, 2, { r: 1 });
      w.player.invuln = 99;
      hold(w, 0.02, [[e, 5, 2]], { ...idleInput(), dash: true, moveX: 1 });
      hold(w, 4, [[e, 5, 2]], idleInput());
      return lost(e);
    };
    const [one, two, three] = [1, 2, 3].map(burnt);
    expect(two).toBeGreaterThan(one! * 1.2);
    expect(three).toBeGreaterThan(two! * 1.5);
    expect(plane({ phase: 2 }).player.stats.dashCooldown).toBeLessThan(plane({ phase: 1 }).player.stats.dashCooldown);
  });

  const deadlyHit = (w: World): void => {
    Object.assign(w.player, { shield: 0, hull: 5, invuln: 0, nova: 0 });
    w.shootHostile('heavy', w.player.x, w.player.z - 1.5, Math.PI, 30, FIRE.beam);
    steps(w, 0.2);
  };

  it('a second heart survives one deadly hit', () => {
    const w = plane({ rebirth: 1 });
    const e = dummy(w, 0, -5, { r: 1 });
    deadlyHit(w);
    expect(w.player.alive).toBe(true);
    expect(w.stats.deaths).toBe(0);
    expect(w.player.hull / w.player.stats.hull).toBeCloseTo(0.35, 1);
    // It goes off with a bang.
    expect(lost(e)).toBeGreaterThan(50);
    w.enemies.clear();
    steps(w, 100);
    deadlyHit(w);
    expect(w.stats.deaths).toBe(1);
  });

  it('a better heart beats again', () => {
    const w = plane({ rebirth: 3 });
    deadlyHit(w);
    steps(w, 40);
    expect(w.player.hull).toBeGreaterThan(5);
    steps(w, 6);
    deadlyHit(w);
    expect(w.stats.deaths).toBe(0);
    steps(w, 4);
    deadlyHit(w);
    expect(w.stats.deaths).toBe(1);
  });

  it('a near miss slows the enemy, but not all the time', () => {
    const w = plane({ reflex: 3 });
    const nearMiss = (): void => void w.shootHostile('orb', w.player.x + 1.9, w.player.z - 2, Math.PI, 20);
    nearMiss();
    steps(w, 0.4);
    expect(w.stats.grazes).toBe(1);
    expect(w.hostileScale).toBeLessThan(0.6);
    steps(w, 1.4);
    expect(w.hostileScale).toBeGreaterThan(0.9);
    nearMiss();
    steps(w, 0.4);
    expect(w.stats.grazes).toBe(2);
    expect(w.hostileScale).toBeGreaterThan(0.9);
  });
});

describe('sun', () => {
  let w: World;
  beforeEach(() => {
    w = emptyRun();
    w.player.nova = 2;
  });

  it('there is room for one of them: a new one takes the place of the old one', () => {
    equip(w, { hole: 2 });
    equip(w, { stasis: 1 });
    expect(w.player.sun).toBe('stasis');
    expect(w.player.powers).toEqual({ stasis: 1 });
  });

  it('a black hole pulls ships out of their place, crushes them and swallows shots', () => {
    equip(w, { hole: 1 });
    const near = w.spawnEnemy('hornet', 8, -14, { hp: 1e9, maxHp: 1e9, hx: 8, hz: -14, state: 1, fireT: 99 })!;
    const far = w.spawnEnemy('hornet', -19, -44, { hp: 1e9, maxHp: 1e9, hx: -19, hz: -44, state: 1, fireT: 99 })!;
    steps(w, 1.2);
    const from = Math.hypot(near.x, near.z + 14);
    for (let i = 0; i < 20; i++) w.shootHostile('orb', i - 10, -17, Math.PI, 3);
    steps(w, 0.02, NOVA);
    expect(w.player.nova).toBe(1);
    const { hole } = w;
    steps(w, 2.6);
    expect(Math.hypot(near.x - hole.x, near.z - hole.z)).toBeLessThan(from * 0.45);
    expect(lost(near)).toBeGreaterThan(150);
    expect(lost(far)).toBe(0);
    expect(w.hostile.count).toBeLessThan(6);
    // Afterwards the ship finds its way back.
    steps(w, 4);
    expect(Math.hypot(near.x - 8, near.z + 14)).toBeLessThan(6);
    expect(hole.left).toBeLessThanOrEqual(0);
  });

  it('a sunray goes through everything in front of the ship and follows it', () => {
    equip(w, { sunray: 1 });
    const front = dummy(w, 0, -12, { r: 1, shield: 200, shieldMax: 200 });
    const back = dummy(w, 0, -30, { r: 1 });
    const side = dummy(w, 14, -20, { r: 1 });
    const list = [
      [front, 0, -12],
      [back, 0, -30],
      [side, 14, -20],
    ] as [Enemy, number, number][];
    hold(w, 0.02, list, NOVA);
    w.shootHostile('orb', 0.5, -20, Math.PI, 5);
    hold(w, 1, list, idleInput());
    expect(lost(front)).toBeGreaterThan(200);
    expect(lost(back)).toBeGreaterThan(400);
    expect(lost(side)).toBe(0);
    expect(w.hostile.count).toBe(0);
    hold(w, 1.4, list, { ...idleInput(), moveX: 1 });
    expect(lost(side)).toBeGreaterThan(40);
    steps(w, 2);
    const { hp } = back;
    hold(w, 0.5, [[back, w.player.x, -30]], idleInput());
    expect(back.hp).toBe(hp);
  });

  it('when time stands still, nothing can hurt and everything can be hit', () => {
    equip(w, { stasis: 1 });
    const e = w.spawnEnemy('hornet', 0, -16, { hp: 1e9, maxHp: 1e9, hx: 0, hz: -16, state: 1, fireT: 0.2 })!;
    for (let i = 0; i < 9; i++) w.shootHostile('orb', i * 1.5 - 6, w.player.z - 2.4, Math.PI, 20);
    steps(w, 0.35, NOVA);
    const { x, z } = e;
    const shots = w.hostile.count;
    expect(shots).toBeGreaterThan(5);
    const shot = w.hostile.items[0]!;
    const at = shot.z;
    steps(w, 1.5, { ...TRIGGER, moveX: -0.6 });
    expect(Math.hypot(e.x - x, e.z - z)).toBeLessThan(0.4);
    expect(Math.abs(shot.z - at)).toBeLessThan(0.4);
    // The ship flew right through some of them.
    expect(w.hostile.count).toBeLessThan(shots);
    expect(w.stats.shieldDamage + w.stats.hullDamage).toBe(0);
    steps(w, 3.4);
    expect(w.hostileScale).toBeGreaterThan(0.9);
    expect(w.hostile.count).toBeLessThan(shots + 6);
  });

  it('the hole and the ray work on bosses', () => {
    for (const id of ['hole', 'sunray'] as const) {
      const { w: b, part } = atBoss({ [id]: 3 });
      b.player.nova = 1;
      const follow = (nova: boolean) => (): ReturnType<typeof idleInput> => ({
        ...idleInput(),
        nova,
        target: { x: part.x, z: Math.max(-20, part.z + 16) },
      });
      steps(b, 1, follow(false));
      b.player.invuln = 99;
      steps(b, 0.05, follow(true));
      steps(b, 3, follow(false));
      expect(lost(part), id).toBeGreaterThan(id === 'hole' ? 300 : 1500);
    }
  });

  it('Overcharge fills up faster, lasts longer and in the end brings a Nova of its own', () => {
    const gain = (o: Ranks): number => plane(o).player.stats.overdriveGain;
    expect(gain({ overcharge: 1 })).toBeGreaterThan(gain({}) * 1.2);
    equip(w, { overcharge: 3 });
    w.player.overdrive = 1;
    const e = dummy(w, 0, -12);
    const events = steps(w, 0.6, { ...idleInput(), overdrive: true });
    expect(w.player.overdriveT).toBeGreaterThan(emptyRun().player.stats.overdriveTime + 3);
    expect(events.some((ev) => ev.t === 'nova')).toBe(true);
    expect(lost(e)).toBeGreaterThan(100);
    expect(w.player.nova).toBe(2);
  });
});

describe('Sunheart', () => {
  it('turns the ship to gold: for seven seconds it cannot be hurt and rams its way through', () => {
    const w = emptyRun();
    const p = w.spawnPickup('star', 0, 2)!;
    p.vx = p.vz = 0;
    steps(w, 0.02);
    expect(w.player.starT).toBeGreaterThan(6.5);
    for (let i = 0; i < 30; i++) w.shootHostile('orb', 0, -4 - i * 0.6, Math.PI, 12, FIRE.beam);
    for (let i = 0; i < 4; i++) w.spawnEnemy('hornet', 0, -6 - i * 4, { hx: 0, hz: -6 - i * 4, state: 1, fireT: 99 });
    steps(w, 2, { ...idleInput(), target: { x: 0, z: -20 } });
    expect(w.stats.kills).toBeGreaterThanOrEqual(3);
    expect(w.stats.deaths + w.stats.hullDamage + w.stats.shieldDamage).toBe(0);
    steps(w, 6);
    expect(w.player.starT).toBe(0);
    w.shootHostile('orb', w.player.x, w.player.z - 2, Math.PI, 12);
    steps(w, 0.5);
    expect(w.stats.shieldDamage).toBeGreaterThan(0);
  });

  it('is rare', () => {
    let stars = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const w = emptyRun({ seed });
      w.loot.roll(0, -20, 1, true);
      stars += Number(w.pickups.items[0]!.kind === 'star');
    }
    expect(stars).toBeGreaterThan(2);
    expect(stars).toBeLessThan(40);
  });
});

describe('everything at once', () => {
  it.each(WEAPON_ORDER)('a plane with %s and every power there is breaks nothing', (weapon) => {
    const w = makeRun({ sector: 'corona', weapon, lives: 60, seed: 4 });
    for (const id of POWER_ORDER) takeCard(w, { kind: 'power', id, ranks: 3 });
    takeCard(w, { kind: 'fusion', id: weapon });
    w.player.level = 6;
    let bad = '';
    const r = playWithBot(w, 90, new Bot(1), (x) => {
      const { player: p } = x;
      if (![p.x, p.z, p.hull, p.shield, x.score.points].every(Number.isFinite)) bad ||= `player at ${x.time}`;
      x.enemies.forEach((e) => {
        if (![e.x, e.z, e.hp, e.heading].every(Number.isFinite)) bad ||= `${e.kind} at ${x.time}`;
      });
      x.friendly.forEach((s) => {
        if (![s.x, s.z, s.dmg].every(Number.isFinite)) bad ||= `${s.kind} at ${x.time}`;
      });
      p.nova = Math.max(p.nova, 1);
    });
    expect(bad).toBe('');
    expect(rankOf(w.player, 'wings')).toBe(3);
    expect(r.peak.friendly).toBeLessThan(w.friendly.capacity);
    // Whoever has only just arrived does not count.
    expect((w.stats.kills + w.enemies.count) / w.stats.spawned).toBeGreaterThan(0.9);
  });
});
