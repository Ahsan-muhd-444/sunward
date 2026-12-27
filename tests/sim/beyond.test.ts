import { describe, expect, it } from 'vitest';
import { SECTORS } from '@/content/sectors';
import { WEAPON_ORDER } from '@/content/weapons';
import { angleDelta } from '@/core/math';
import { SHIPS } from '@/content/ships';
import { beamBurning } from '@/sim/beams';
import { idleInput } from '@/sim/bot';
import { startBoss } from '@/sim/boss';
import { damagePart, part } from '@/sim/bossKit';
import { BOSS_INTRO_TIME, STEP } from '@/sim/config';
import type { Beam, BossId, PlayerInput, WeaponId } from '@/sim/types';
import type { World } from '@/sim/world';
import { emptyRun, rulesOf, steps, type RunOptions } from '../helpers';

/** The five bosses beyond the sun. What every boss has to do is tested elsewhere, this is what only they do. */

const unharmed = (w: World): PlayerInput => {
  w.player.invuln = 1;
  return idleInput();
};

const fight = (id: BossId, phase = 1, o: RunOptions = {}): World => {
  const sector = Object.values(SECTORS).find((s) => s.boss === id)!.id;
  const w = emptyRun({ sector, ...o });
  startBoss(w, id);
  steps(w, BOSS_INTRO_TIME + 0.05, unharmed);
  for (let i = 0; i < 9000 && w.boss!.phase < phase; i++) {
    const b = w.boss!;
    for (const p of b.parts) if (p.state === 'open' && b.phase < phase) damagePart(w, b, p, p.maxHp * 0.01);
    steps(w, STEP, unharmed);
  }
  expect(w.boss!.phase).toBe(phase);
  return w;
};

const beamsOf = (w: World): Beam[] => w.beams.items.slice(0, w.beams.count);

/** Runs the fight and looks at every single step. */
const watch = (w: World, seconds: number, look: (w: World) => void, input = unharmed): void => {
  for (let i = 0; i < seconds / STEP; i++) {
    steps(w, STEP, input);
    look(w);
  }
};

describe('the Loom', () => {
  /** The most threads at the same time, and how far the worst one hangs from its spindle. */
  const threads = (w: World): { most: number; off: number } => {
    let most = 0;
    let off = 0;
    watch(w, 40, () => {
      const alive = w.boss!.parts.filter((p) => p.key.startsWith('spindle') && p.state === 'open');
      const hanging = beamsOf(w).filter((b) => b.live > 0 && b.z > -60);
      most = Math.max(most, hanging.length);
      for (const b of hanging) off = Math.max(off, Math.min(...alive.map((s) => Math.hypot(s.x - b.x, s.z - b.z))));
    });
    return { most, off };
  };

  it('hangs one thread from every spindle that is left', () => {
    const whole = threads(fight('loom'));
    expect(whole.most).toBe(6);
    expect(whole.off).toBeLessThan(1);

    const w = fight('loom');
    for (const key of ['spindle1', 'spindle4']) damagePart(w, w.boss!, part(w.boss!, key), 1e6);
    expect(threads(w).most).toBe(4);
  });

  it('cuts a thread in the moment its spindle breaks', () => {
    const w = fight('loom');
    for (let i = 0; i < 6000 && beamsOf(w).length < 6; i++) steps(w, STEP, unharmed);
    expect(beamsOf(w)).toHaveLength(6);
    damagePart(w, w.boss!, part(w.boss!, 'spindle2'), 1e6);
    steps(w, STEP * 2, unharmed);
    expect(beamsOf(w)).toHaveLength(5);
  });
});

describe('the light of Pharos', () => {
  const light = (w: World): Beam | undefined => beamsOf(w).find((b) => b.width > 2.8 && b.z > -60);

  it('turns after the ship, but the ship is faster, and it stands still before it burns', () => {
    const w = fight('pharos');
    let hunts = 0;
    let fastest = 0;
    let moved = 0;
    let last: { id: number; heading: number } | null = null;
    watch(
      w,
      45,
      () => {
        const b = light(w);
        if (b && last?.id === b.id) {
          const turn = Math.abs(angleDelta(last.heading, b.heading));
          if (beamBurning(b) || b.warm - b.age < 0.25) moved = Math.max(moved, turn);
          // How fast it moves at the height of the ship.
          fastest = Math.max(fastest, (turn / STEP) * Math.hypot(w.player.x - b.x, w.player.z - b.z));
        } else if (b) hunts++;
        last = b ? { id: b.id, heading: b.heading } : null;
      },
      (x) => {
        x.player.x = Math.sin(x.time * 1.4) * 17;
        return unharmed(x);
      },
    );
    expect(hunts).toBeGreaterThan(4);
    expect(moved).toBeLessThan(1e-6);
    expect(fastest).toBeGreaterThan(8);
    expect(fastest).toBeLessThan(SHIPS.bastion.base.speed);
  });

  it('looks where the lamp looks', () => {
    const w = fight('pharos');
    let seen = 0;
    watch(w, 30, () => {
      const b = light(w);
      if (!b || beamBurning(b)) return;
      seen++;
      expect(Math.abs(angleDelta(part(w.boss!, 'lamp').angle, b.heading + Math.PI))).toBeLessThan(0.25);
    });
    expect(seen).toBeGreaterThan(100);
  });

  it('has fewer rays without a lens', () => {
    const rays = (broken: number): number => {
      const w = fight('pharos');
      for (let i = 0; i < broken; i++) damagePart(w, w.boss!, part(w.boss!, `lens${i}`), 1e6);
      let most = 0;
      watch(w, 40, () => {
        most = Math.max(most, beamsOf(w).filter((b) => b.width < 2 && beamBurning(b)).length);
      });
      return most;
    };
    const [three, two, one] = [rays(0), rays(1), rays(2)];
    expect(three).toBeGreaterThan(two);
    expect(two).toBeGreaterThan(one);
    expect(one).toBeGreaterThan(0);
  });
});

describe('the Matriarch', () => {
  it('shows where a claw will strike, strikes there and pulls it back', () => {
    const w = fight('matriarch');
    const claws = [part(w.boss!, 'claw0'), part(w.boss!, 'claw1')];
    let strikes = 0;
    let unmarked = 0;
    let away = 0;
    const out = [false, false];
    /** Lines without fire from the last second. */
    let lines: { x: number; z: number; h: number; len: number; t: number }[] = [];
    watch(
      w,
      50,
      () => {
        lines = lines.filter((l) => w.time - l.t < 1);
        for (const b of beamsOf(w))
          if (b.live === 0) lines.push({ x: b.x, z: b.z, h: b.heading, len: b.len, t: w.time });
        claws.forEach((c, i) => {
          const far = c.z > w.boss!.z + 16;
          if (far && !out[i]) {
            strikes++;
            const near = lines.some((l) => {
              const dx = c.x - l.x;
              const dz = c.z - l.z;
              const along = -Math.sin(l.h) * dx - Math.cos(l.h) * dz;
              return along > 0 && along < l.len + 1 && Math.abs(dx * -Math.cos(l.h) + dz * Math.sin(l.h)) < 1.5;
            });
            if (!near) unmarked++;
          }
          out[i] = far;
          away = far ? away + STEP : 0;
          expect(away).toBeLessThan(3);
        });
      },
      (x) => {
        x.player.x = Math.sin(x.time * 0.8) * 13;
        return unharmed(x);
      },
    );
    expect(strikes).toBeGreaterThan(5);
    expect(unmarked).toBe(0);
  });

  it('cannot strike with claws that are gone', () => {
    const w = fight('matriarch');
    for (const key of ['claw0', 'claw1']) damagePart(w, w.boss!, part(w.boss!, key), 1e6);
    let marks = 0;
    let shots = 0;
    watch(w, 40, () => {
      marks += beamsOf(w).filter((b) => b.live === 0).length;
      shots = Math.max(shots, w.hostile.count);
    });
    expect(marks).toBe(0);
    expect(shots).toBeGreaterThan(20);
  });

  it('hatches Mites and Pods, but never so many that nobody can see through', () => {
    const kinds = new Set<string>();
    for (const phase of [1, 2, 3]) {
      const w = fight('matriarch', phase);
      let most = 0;
      watch(w, 45, () => {
        const list = w.enemies.items.slice(0, w.enemies.count);
        for (const e of list) kinds.add(e.kind);
        most = Math.max(most, list.filter((e) => e.kind === 'mite').length);
      });
      expect(most, `phase ${phase}`).toBeLessThan(22);
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['mite', 'mine', 'pod']));
  });
});

describe('the Echo', () => {
  it('flies like a mirror', () => {
    const w = fight('echo');
    for (const x of [-15, 0, 15]) {
      let near = 0;
      watch(
        w,
        4,
        () => {
          if (Math.abs(w.boss!.x + x * 0.85) < 2.5) near += STEP;
        },
        (v) => {
          v.player.x = x;
          return unharmed(v);
        },
      );
      expect(near, `ship at ${x}`).toBeGreaterThan(1);
    }
  });

  /** What it fires most of all in the first phase. */
  const answer = (weapon: WeaponId): string => {
    const w = fight('echo', 1, { weapon });
    w.player.weapon = weapon;
    const seen: Record<string, number> = { line: 0, beam: 0 };
    const known = new Set<number>();
    watch(w, 40, () => {
      for (let i = 0; i < w.hostile.count; i++) {
        const s = w.hostile.items[i]!;
        if (known.has(s.id)) continue;
        known.add(s.id);
        seen[s.kind] = (seen[s.kind] ?? 0) + 1;
      }
      for (const b of beamsOf(w)) {
        if (known.has(b.id)) continue;
        known.add(b.id);
        seen[b.live > 0 ? 'beam' : 'line']!++;
      }
    });
    return Object.keys(seen)
      .filter((k) => seen[k]! > 0)
      .sort()
      .join(' ');
  };

  it('answers every weapon in its own way', () => {
    const list = Object.fromEntries(WEAPON_ORDER.map((id) => [id, answer(id)]));
    expect(list.lance).toContain('beam');
    expect(list.rail).toContain('line');
    expect(list.swarm).toContain('seeker');
    expect(list.disc).toContain('shard');
    expect(list.arc).toContain('needle');
    // Only the weapon that uses beams brings them out.
    for (const id of WEAPON_ORDER) if (id !== 'lance') expect(list[id], id).not.toContain('beam');
  });

  it('is never alone in the third phase, and its images are easy to break', () => {
    const w = fight('echo', 3);
    const images = [part(w.boss!, 'image0'), part(w.boss!, 'image1')];
    for (const i of images) expect(i.state).toBe('open');
    expect(images[0]!.maxHp).toBeLessThan(part(w.boss!, 'echo').maxHp * 0.12);
    const { hp } = w.boss!;
    for (const i of images) damagePart(w, w.boss!, i, 1e6);
    expect(w.boss!.hp).toBe(hp);
    expect(w.boss!.state).toBe('fight');
  });
});

describe('Nyx', () => {
  it('strikes with one arm after the other, and every arm comes back', () => {
    const w = fight('nyx');
    let strikes = 0;
    let out = false;
    let away = 0;
    watch(
      w,
      45,
      () => {
        const b = w.boss!;
        const far = b.parts.filter((p) => p.key !== 'eye' && Math.hypot(p.x - b.x, p.z - b.z) > 16);
        expect(far.length).toBeLessThan(2);
        if (far.length > 0 && !out) strikes++;
        out = far.length > 0;
        away = out ? away + STEP : 0;
        expect(away).toBeLessThan(2);
      },
      (x) => {
        x.player.x = Math.sin(x.time * 0.8) * 13;
        return unharmed(x);
      },
    );
    expect(strikes).toBeGreaterThan(3);
  });

  /** Which rules of the other places it uses in one phase. */
  const rules = (phase: number): Set<string> => {
    const w = fight('nyx', phase);
    const seen = new Set<string>();
    watch(w, 60, () => {
      for (const rule of rulesOf(w)) seen.add(rule);
      if (w.boss?.phase !== phase) throw new Error('left the phase');
    });
    return seen;
  };

  it('takes the rules of one place after the other, and in the end all of them', () => {
    expect([...rules(1)]).toEqual([]);
    expect(rules(2)).toEqual(new Set(['threads', 'beat']));
    expect(rules(3)).toEqual(new Set(['brood', 'glass']));
    expect(rules(4)).toEqual(new Set(['tide']));
    expect(rules(5)).toEqual(new Set(['threads', 'beat', 'glass', 'tide', 'brood']));
  });

  it('leaves nothing behind when it goes', () => {
    for (const phase of [3, 4, 5]) {
      const w = fight('nyx', phase);
      for (let i = 0; i < 9000 && !(w.glass.left > 0 || w.stream.left > 0); i++) steps(w, STEP, unharmed);
      const b = w.boss!;
      for (const p of b.parts) if (p.state === 'open') damagePart(w, b, p, 1e9);
      steps(w, 1, unharmed);
      expect(b.state).not.toBe('fight');
      expect(w.glass.left).toBe(0);
      expect(w.stream.left).toBeLessThanOrEqual(0);
    }
  });
});
