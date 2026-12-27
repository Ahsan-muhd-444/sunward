import { FIRE } from '@/content/enemies';
import { damp, easeInOutCubic, easeOutCubic, lerp } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, holes, rest, ring, single } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';
import { snipe, spiral } from './moves';

/**
 * LOOM: it weaves a new night out of threads of light, and the ship is in the way.
 * Phase 1: six spindles hang from a long beam. Every one of them holds a thread, so each one that is gone makes a
 * wider gap. Phase 2: the core behind them is open. Phase 3: two spindles are back and it does two things at once.
 */
const HOME_Z = -33;
/** From left to right. The core hangs in the middle, between the third and the fourth. */
const SPINDLES = [-14.4, -10.2, -6, 6, 10.2, 14.4];

const spindles = (b: Boss): BossPart[] => b.parts.filter((p) => p.key !== 'core');
const live = (b: Boss): BossPart[] => spindles(b).filter((p) => p.state === 'open');

const place = (b: Boss): void => {
  placeParts(b);
  spindles(b).forEach((s, i) => (s.angle = b.spin * (i % 2 === 0 ? 1 : -1)));
};

/** How far the threads swing to each side, in radians. At the height of the ship that is about five units. */
const SWING = 0.15;

/** One thread from every spindle that is left. All of them swing together, so the ship has to go with its lane. */
function* warp(w: World, b: Boss, time: number): Script {
  const warm = rest(w, 1.45);
  const rate = 1.45 * Math.sqrt(w.heat.speed);
  const start = w.rng.sign();
  const core = part(b, 'core');
  b.vars.still = 1;
  for (const s of live(b))
    w.spawnBeam({
      x: s.x,
      z: s.z,
      heading: Math.PI,
      width: 0.8,
      warm,
      live: time,
      follow: (thread) => {
        if (b.state !== 'fight' || s.state !== 'open') return false;
        s.charge = Math.min(1, thread.age / warm);
        thread.x = s.x;
        thread.z = s.z;
        thread.heading = Math.PI + start * SWING * Math.sin(thread.age * rate);
        return true;
      },
    });
  try {
    yield warm;
    for (let t = 0; t < time - 0.3 && live(b).length > 0; t += 0.62) {
      single(w, core.x, core.z + 2, w.aim(core.x, core.z, 0.1), 15, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
      yield 0.62;
    }
  } finally {
    b.vars.still = 0;
    for (const s of live(b)) s.charge = 0;
  }
}

/** Every spindle spins out a strand. Neighbours swing against each other, so the strands cross like a braid. */
function* weave(w: World, b: Boss, time: number): Script {
  yield* chargeUp(live(b), rest(w, 0.45));
  const start = w.rng.range(0, 6);
  const gap = 0.14;
  for (let i = 0; i < Math.round(time / gap) && live(b).length > 0; i++) {
    spindles(b).forEach((s, n) => {
      if (s.state !== 'open') return;
      const h = Math.PI + 0.42 * Math.sin(start + i * gap * 2.3 + n * Math.PI);
      w.shootHostile('orb', s.x, s.z, h, 12, FIRE.light);
      if (i % 4 === n % 4) w.emit({ t: 'enemyFire', kind: 'orb', x: s.x, z: s.z, size: 0.6 });
    });
    if (i % 6 === 3) single(w, b.x, b.z + 3, w.aim(b.x, b.z), 17);
    yield gap;
  }
}

/** The shuttle flies from one side to the other and pulls a curtain behind it. It always leaves one hole. */
function* shuttles(w: World, b: Boss, count: number, o: { both?: boolean; room?: number } = {}): Script {
  const { both = false, room = 5.4 } = o;
  let side = w.rng.sign();
  for (const hole of holes(w, count, 8)) {
    side = -side as 1 | -1;
    const z = b.z + 4.5;
    for (let i = 0; i <= 26; i++) {
      const x = side * (i * 1.5 - 19.5);
      if (Math.abs(x - hole) > room / 2) w.shootHostile('orb', x, z, Math.PI, 13.5, FIRE.light);
      // The second one comes back the other way with heavy yarn, thin enough to fly through.
      if (both && i % 3 === 0 && Math.abs(-x - hole) > room / 2)
        w.shootHostile('heavy', -x, z - 3, Math.PI, 11, FIRE.heavy, 0.7);
      if (i % 5 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x, z, size: 0.9 });
      yield 0.022;
    }
    yield rest(w, 0.38);
  }
}

/** Needles from the spindles, one after the other from left to right, each one straight at the ship. */
function* needles(w: World, b: Boss, rounds: number): Script {
  yield* chargeUp(live(b), rest(w, 0.45));
  for (let k = 0; k < rounds; k++) {
    const list = live(b);
    if (k % 2 === 1) list.reverse();
    for (const s of list) {
      if (s.state !== 'open') continue;
      fan(w, s.x, s.z + 1, w.aim(s.x, s.z, 0.12), 3, 0.2, 25, { kind: 'needle' });
      yield 0.13;
    }
    yield rest(w, 0.4);
  }
}

/** A web around the open core. Rays burn, then the next ones sit between them, and rings tie them together. */
function* web(w: World, b: Boss, rounds: number): Script {
  const core = part(b, 'core');
  const warm = rest(w, 1.15);
  const step = 0.27;
  b.vars.still = 1;
  let at = w.aim(b.x, b.z);
  try {
    for (let k = 0; k < rounds; k++) {
      core.charge = 1;
      for (let i = -4; i <= 4; i++)
        w.spawnBeam({ x: b.x, z: b.z + 1, heading: at + i * step, width: 1.2, warm, live: 0.5 });
      yield warm * 0.5;
      ring(w, b.x, b.z, 26, 12, at, { dmg: FIRE.light });
      yield warm * 0.5;
      // The next ray starts where the ship has fled to.
      at = w.aim(b.x, b.z, 0.1);
    }
    yield 0.4;
  } finally {
    b.vars.still = 0;
    core.charge = 0;
  }
}

/** Yarn that comes off the open core and changes its direction. */
const unravel = (w: World, b: Boss, arms: number, time: number): Script =>
  spiral(w, part(b, 'core'), { arms, time, turn: (i) => 0.2 * Math.sin(i * 0.06) + 0.05 });

export const loom: BossDef = {
  id: 'loom',
  score: 48000,

  create(w, b) {
    b.r = 9;
    addPart(w, b, 'core', 0, 0.8, 2.7, 6300, { state: 'armored' });
    SPINDLES.forEach((x, i) => addPart(w, b, `spindle${i}`, x, 1.6, 1.5, 680));
    // They wait where the second and the fifth one have been.
    addPart(w, b, 'spare0', -10.2, 1.6, 1.5, 460, { state: 'hidden', vital: false });
    addPart(w, b, 'spare1', 10.2, 1.6, 1.5, 460, { state: 'hidden', vital: false });
    b.vars = { spin: 1, still: 0 };
  },

  intro(_w, b, t) {
    // Comes down from above like a curtain.
    const k = easeOutCubic(t);
    b.x = 0;
    b.y = lerp(44, 0, k);
    b.z = lerp(-84, HOME_Z, k);
    b.spin = lerp(-9, 0, k);
    b.bank = (1 - easeInOutCubic(t)) * 0.35;
    place(b);
  },

  update(w, b, dt) {
    const core = part(b, 'core');
    b.vars.spin = damp(b.vars.spin!, 1 + b.rage * 2, 2, dt);
    b.spin += b.vars.spin! * dt;
    // While its threads burn it does not move.
    if (b.vars.still! < 1) b.x = damp(b.x, Math.sin(b.age * 0.3) * 1.8, 1.4, dt);
    b.z = damp(b.z, HOME_Z + Math.sin(b.age * 0.52) * 1.3, 1.4, dt);
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, Math.sin(b.age * 0.3) * 0.05, 2, dt);
    b.open = damp(b.open, core.state === 'open' ? 1 : 0, 2.6, dt);
    b.rage = damp(b.rage, b.phase >= 3 ? 1 : 0, 2, dt);
    place(b);
    if (b.phase === 2 && core.hp < core.maxHp * 0.45) {
      setBossPhase(w, b, 3);
      for (const key of ['spare0', 'spare1']) part(b, key).state = 'open';
    }
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    const pins = (time: number, pause = 0.85): Script =>
      snipe(w, b, () => part(b, 'core'), { time, pause, speed: 24, kind: 'needle' });
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      () => warp(w, b, 4.2),
      () => weave(w, b, 3.2),
      () => shuttles(w, b, 4),
      () => needles(w, b, 3),
    ]);
    // The last spindle is gone: the core opens.
    yield 0.8;
    yield* deck(w, () => b.phase === 2, [
      function* () {
        h.also(pins(3.6));
        yield* web(w, b, 4);
      },
      () => shuttles(w, b, 5, { both: true }),
      function* () {
        h.also(pins(3.2, 0.7));
        yield* unravel(w, b, 5, 2.8);
      },
      function* () {
        h.also(h.threads(3.8, { count: 4 }));
        yield rest(w, 1);
        for (let i = 0; i < 5; i++) {
          fan(w, b.x, b.z + 2, w.aim(b.x, b.z), 5 + (i % 2), 1.1, 14);
          yield 0.7;
        }
      },
    ]);
    // Two things at a time.
    yield 0.6;
    yield* deck(w, () => b.state === 'fight', [
      function* () {
        h.also(h.threads(4.4));
        yield rest(w, 1.2);
        h.also(pins(2.8, 1));
        yield* unravel(w, b, 4, 2.6);
      },
      function* () {
        h.also(needles(w, b, 3));
        yield* shuttles(w, b, 5, { both: true });
      },
      function* () {
        h.also(h.bolts(6, { gap: 0.55 }));
        yield* unravel(w, b, 6, 3);
      },
      () => web(w, b, 6),
      function* () {
        h.also(shuttles(w, b, 4, { room: 6.4 }));
        yield* warp(w, b, 3.8);
      },
    ]);
  },

  onPartDown(w, b, p) {
    if (p.key === 'core' || !p.vital || live(b).some((s) => s.vital)) return;
    part(b, 'core').state = 'open';
    setBossPhase(w, b, 2);
  },
};
