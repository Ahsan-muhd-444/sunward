import { FIRE } from '@/content/enemies';
import { damp, easeInOutCubic, easeOutCubic, lerp, TAU } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { BOSS_SIZE } from '../config';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, single } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';
import { bank, hunt, snipe, spiral, strike, sunrise, waves, type Arm } from './moves';

/**
 * NYX: the Shroud itself. It lives where no light comes back from, and it has kept every light it took.
 * Phase 1: eight arms around a closed eye. Then the eye is open, and every phase plays with the rules of another place:
 * the threads of the Wake and the beat of the Beacon, the brood of the Nest and the mirrors of the Glass Sea,
 * the pull of the hole. Phase 5: everything it has left, in the dark.
 */
const HOME_Z = -33;
const ARMS = 8;
const RING_RADIUS = 6.6 * BOSS_SIZE.nyx;
/** How long an arm needs from the ring to the ground. */
const STRIKE_TIME = 0.26;

const arms = (b: Boss): BossPart[] => b.parts.filter((p) => p.key !== 'eye');
const liveArms = (b: Boss): BossPart[] => arms(b).filter((p) => p.state === 'open');

const place = (b: Boss): void => {
  placeParts(b);
  arms(b).forEach((s, i) => {
    const a = b.spin + (i / ARMS) * TAU;
    // While an arm strikes, it leaves the ring and comes back.
    const reach = i === b.vars.arm ? b.vars.reach! : 0;
    s.x = lerp(b.x + Math.sin(a) * RING_RADIUS, b.vars.toX!, reach);
    s.z = lerp(b.z + Math.cos(a) * RING_RADIUS, b.vars.toZ!, reach);
    s.angle = a;
  });
};

/** The arm that is closest to the ship right now. */
const nearest = (w: World, b: Boss): number => {
  let best = -1;
  let least = Infinity;
  arms(b).forEach((s, i) => {
    const d = Math.hypot(s.x - w.player.x, s.z - w.player.z);
    if (s.state !== 'open' || d >= least) return;
    least = d;
    best = i;
  });
  return best;
};

const armOf = (b: Boss, i: number): Arm => ({
  part: part(b, `arm${i}`),
  aim: (x, z) => Object.assign(b.vars, { arm: i, toX: x, toZ: z }),
  out: (on) => (b.vars.out = on ? 1 : 0),
  reach: () => b.vars.reach!,
});

/** One arm after the other reaches for the ship. */
function* grasp(w: World, b: Boss, times: number): Script {
  for (let k = 0; k < times; k++) {
    // The last one has to be back in the ring first.
    yield () => b.vars.reach! < 0.03;
    const i = nearest(w, b);
    if (i < 0) return;
    yield* strike(w, b, armOf(b, i), { splinters: 16, lead: k % 2 === 1 ? 0.3 : 0 });
  }
}

/** All arms fire, one after the other around the ring, and every one of them aims. */
function* crown(w: World, b: Boss, rounds: number): Script {
  for (let k = 0; k < rounds; k++) {
    yield* chargeUp(liveArms(b), rest(w, 0.4));
    for (const s of arms(b)) {
      if (s.state !== 'open') continue;
      fan(w, s.x, s.z, w.aim(s.x, s.z, k % 2 === 1 ? 0.25 : 0), 5, 0.4, 18);
      yield 0.07;
    }
  }
}

/** Shots from the tips of all arms while the ring turns. Half of them are slower, so the pattern closes again. */
function* whirl(w: World, b: Boss, time: number): Script {
  yield* chargeUp(liveArms(b), rest(w, 0.45));
  const gap = 0.13;
  for (let i = 0; i < Math.round(time / gap) && liveArms(b).length > 0; i++) {
    arms(b).forEach((s, n) => {
      if (s.state !== 'open') return;
      const turn = Math.sin(i * 0.13) * 0.5;
      w.shootHostile('shard', s.x, s.z, s.angle + Math.PI + turn, n % 2 === 0 ? 13 : 10, FIRE.light, 0.38);
    });
    if (i % 3 === 0) w.emit({ t: 'enemyFire', kind: 'shard', x: b.x, z: b.z, size: 1.2 });
    if (i % 5 === 2) fan(w, b.x, b.z, w.aim(b.x, b.z), 2, 0.08, 18, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    yield gap;
  }
}

/** It looks at the ship, and where it has looked for long enough everything burns. */
function* gaze(w: World, b: Boss, times: number): Script {
  const eye = part(b, 'eye');
  const h = new Hazards(w, w.bossScript);
  b.vars.still = 1;
  let from = w.aim(b.x, b.z) + w.rng.sign() * 0.3;
  try {
    for (let k = 0; k < times; k++) {
      eye.charge = 1;
      h.also(
        (function* (): Script {
          yield rest(w, 0.6);
          ring(w, b.x, b.z, 26, 12, w.rng.next(), { dmg: FIRE.light });
        })(),
      );
      yield* hunt(w, b, { from, width: 4, speed: 16, look: (heading) => (from = heading) });
    }
  } finally {
    b.vars.still = 0;
    eye.charge = 0;
  }
}

/** Fans out of the open eye, each one a little faster than the one before. */
function* tears(w: World, b: Boss, rounds: number, shots: number, pause = 0.55): Script {
  for (let k = 0; k < rounds; k++) {
    fan(w, b.x, b.z, w.aim(b.x, b.z, 0.14), shots - (k % 2), 1.5, 15 + k * 0.8);
    // And one that is meant for the ship.
    single(w, b.x, b.z, w.aim(b.x, b.z, (k % 2) * 0.3), 21, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    yield rest(w, pause);
  }
}

/** Petals: rings whose speed changes with the direction. */
function* bloom(w: World, b: Boss, petals: number, rounds: number): Script {
  yield* chargeUp([part(b, 'eye')], rest(w, 0.4));
  for (let k = 0; k < rounds; k++) {
    for (let i = 0; i < 42; i++) {
      const h = (i / 42) * TAU + k * 0.11;
      w.shootHostile('orb', b.x, b.z, h, 9 + 5.5 * (0.5 + 0.5 * Math.cos(h * petals + k)), FIRE.light);
    }
    w.emit({ t: 'enemyFire', kind: 'orb', x: b.x, z: b.z, size: 2 });
    yield rest(w, 0.72);
  }
}

/** She breathes in. Everything goes up to her, the ship too, and rings with one gap come the other way. */
function* devour(w: World, b: Boss, rings: number): Script {
  const h = new Hazards(w, w.bossScript);
  yield* chargeUp([part(b, 'eye')], rest(w, 0.7));
  const pause = rest(w, 0.66);
  h.also(h.tide(rings * pause, { strength: 4, pull: 4.5 }));
  let gap = w.aim(b.x, b.z);
  for (let i = 0; i < rings; i++) {
    gap += w.rng.range(-0.42, 0.42);
    ring(w, b.x, b.z, 40, 12, i * 0.08, { gap: 0.62, gapAt: gap, dmg: FIRE.light });
    if (i % 2 === 1) fan(w, b.x, b.z, w.aim(b.x, b.z), 2, 0.12, 19, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    yield pause;
  }
}

/** Two of the large eggs from the Nest. */
function* pods(w: World, b: Boss): Script {
  yield* chargeUp([part(b, 'eye')], rest(w, 0.45));
  for (let i = 0; i < w.enemies.count; i++) if (w.enemies.items[i]!.kind === 'pod') return;
  for (const side of [-1, 1]) {
    w.spawnEnemy('pod', b.x + side * 3, b.z + 2, { hx: side * w.rng.range(8, 14), hz: -26, y: -2 });
    w.emit({ t: 'launch', x: b.x + side * 3, z: b.z });
    yield 0.2;
  }
}

export const nyx: BossDef = {
  id: 'nyx',
  score: 100000,

  create(w, b) {
    b.r = 10;
    addPart(w, b, 'eye', 0, 0, 3, 15600, { state: 'armored' });
    for (let i = 0; i < ARMS; i++) addPart(w, b, `arm${i}`, 0, 0, 1.5, 620);
    b.vars = { spin: 0.3, arm: -1, reach: 0, out: 0, toX: 0, toZ: 0, still: 0 };
  },

  intro(_w, b, t) {
    // Does not fly in. It was there the whole time, and now it turns around.
    const k = easeInOutCubic(t);
    b.x = 0;
    b.y = lerp(-26, 0, k);
    b.z = lerp(-96, HOME_Z, easeOutCubic(t));
    b.spin = lerp(-4, 0, k);
    place(b);
  },

  update(w, b, dt) {
    const eye = part(b, 'eye');
    b.vars.spin = damp(b.vars.spin!, (0.3 + b.rage * 0.7) * (b.phase % 2 === 0 ? -1 : 1), 2, dt);
    b.spin += b.vars.spin! * dt;
    if (b.vars.still! < 1) b.x = damp(b.x, Math.sin(b.age * 0.29) * 5, 1, dt);
    const out = b.vars.out! > 0;
    b.vars.reach = out ? Math.min(1, b.vars.reach! + dt / STRIKE_TIME) : damp(b.vars.reach!, 0, 6, dt);
    b.z = damp(b.z, HOME_Z + Math.sin(b.age * 0.43) * 1.8, 1, dt);
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, 0, 2, dt);
    b.open = damp(b.open, eye.state === 'open' ? 1 : 0, 1.8, dt);
    b.rage = damp(b.rage, (b.phase - 1) / 4, 2, dt);
    place(b);
    for (const [phase, left] of [
      [2, 0.74],
      [3, 0.46],
      [4, 0.2],
    ] as const)
      if (b.phase === phase && eye.hp < eye.maxHp * left) setBossPhase(w, b, phase + 1);
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    const eye = part(b, 'eye');
    /** While something fills the screen, the eye still looks at the ship. */
    const glare = (time: number, pause = 0.75): Script =>
      snipe(w, b, () => eye, { time, pause, shots: 3, speed: 20, kind: 'shard', r: 0.38 });
    function* coil(arms: number, time: number, speed = 11): Script {
      h.also(glare(time + 0.4));
      yield* spiral(w, eye, { arms, time, speed, turn: (i) => 0.24 * Math.sin(i * 0.04) });
    }
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      () => grasp(w, b, 3),
      () => crown(w, b, 3),
      () => whirl(w, b, 3),
      function* () {
        h.also(grasp(w, b, 2));
        yield* waves(w, eye, 5);
      },
    ]);
    // The eye is open. It remembers the Wake and the Beacon.
    yield 0.35;
    yield* deck(w, () => b.phase === 2, [
      function* () {
        h.also(h.threads(4.2));
        yield rest(w, 1.1);
        yield* tears(w, b, 6, 6, 0.62);
      },
      function* () {
        h.also(h.beat(6, { rush: 0.75 }));
        h.also(glare(4.4, 0.9));
        yield* bloom(w, b, 5, 6);
      },
      () => gaze(w, b, 3),
      () => coil(5, 3),
    ]);
    // The brood of the Nest and the walls of the Glass Sea.
    yield 0.35;
    yield* deck(w, () => b.phase === 3, [
      function* () {
        yield* pods(w, b);
        h.also(glare(3.4));
        yield* waves(w, eye, 5);
      },
      function* () {
        h.mirrors(6.5);
        h.also(glare(3.2));
        yield* bank(w, eye, 6, 7);
      },
      function* () {
        h.mirrors(6);
        yield* coil(6, 3.2);
      },
      () => gaze(w, b, 3),
      () => tears(w, b, 7, 11, 0.5),
    ]);
    // The pull of the hole itself.
    yield 0.35;
    yield* deck(w, () => b.phase === 4, [
      function* () {
        h.also(h.tide(5.2));
        h.also(glare(3.8));
        yield* bloom(w, b, 6, 5);
      },
      function* () {
        h.also(h.tide(5.2, { strength: 6 }));
        h.also(h.fallers(8, { gap: 0.42 }));
        yield 0.6;
        yield* tears(w, b, 6, 7, 0.6);
      },
      function* () {
        h.also(h.tide(5.2, { strength: 5 }));
        h.also(glare(4, 1));
        yield* waves(w, eye, 6, { room: 8 });
      },
      function* () {
        h.also(glare(4.6));
        yield* sunrise(w, b, eye, 7, 4);
      },
      function* () {
        h.also(h.bolts(6, { gap: 0.5 }));
        yield* coil(6, 3);
      },
    ]);
    // Everything it has left, two or three things at a time.
    yield 0.35;
    yield* deck(w, () => b.state === 'fight', [
      function* () {
        h.also(h.threads(4.4));
        yield rest(w, 1);
        yield* coil(5, 3.2, 10);
      },
      function* () {
        h.also(h.beat(8, { rush: 0.6 }));
        yield* tears(w, b, 9, 9);
      },
      function* () {
        yield* pods(w, b);
        h.also(h.sweep({ mirror: w.rng.chance(0.5) }));
        h.also(glare(3.2, 0.65));
        yield* bloom(w, b, 7, 4);
      },
      function* () {
        h.mirrors(7);
        h.also(h.tide(5.2, { strength: 5 }));
        h.also(glare(5, 0.8));
        yield* bank(w, eye, 4, 7);
        yield* bloom(w, b, 5, 3);
      },
      function* () {
        yield* gaze(w, b, 2);
        h.also(glare(5, 0.65));
        yield* sunrise(w, b, eye, 8, 4.2);
      },
      () => devour(w, b, 8),
    ]);
  },

  onPartDown(w, b, p) {
    if (p.key === 'eye' || liveArms(b).length > 0) return;
    part(b, 'eye').state = 'open';
    setBossPhase(w, b, 2);
  },
};
