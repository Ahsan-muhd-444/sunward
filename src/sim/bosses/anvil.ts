import { FIRE } from '@/content/enemies';
import { clamp01, damp, easeOutCubic, lerp, TAU } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { BOSS_SIZE } from '../config';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, roomySide, single } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';
import { snipe, swingRoom } from './moves';

/**
 * ANVIL: a rotating fortress. Four emitters on its ring keep the core shielded.
 * Destroy them to open the core. At half health it brings two spare emitters online.
 * It runs the whole scrap yard, so the press and the conveyor belts work for it. Whatever it does, the emitters that
 * are left keep firing at the ship.
 */
const HOME_Z = -31;
const RING_RADIUS = 8.6 * BOSS_SIZE.anvil;

const emitters = (b: Boss): BossPart[] => b.parts.filter((p) => p.key.startsWith('emitter'));
const liveEmitters = (b: Boss): BossPart[] => emitters(b).filter((p) => p.state === 'open');

const placeRing = (b: Boss): void => {
  placeParts(b);
  emitters(b).forEach((e, i) => {
    // Emitters 4 and 5 are the spares, half way between two others.
    const a = b.spin + (i < 4 ? i * (Math.PI / 2) : Math.PI / 4 + (i - 4) * Math.PI);
    e.x = b.x + Math.sin(a) * RING_RADIUS;
    e.z = b.z + Math.cos(a) * RING_RADIUS;
    e.angle = a;
  });
};

/** The emitters take turns and fire at the ship. Without emitters the core does it. */
const guns = (w: World, b: Boss, time: number, pause = 1.05): Script =>
  snipe(
    w,
    b,
    (i) => {
      const list = liveEmitters(b);
      return list[i % Math.max(1, list.length)] ?? part(b, 'core');
    },
    { time, pause },
  );

/** Each emitter fires outwards while the ring turns, which draws spokes on the screen. */
function* spokes(w: World, b: Boss, time: number): Script {
  yield* chargeUp(liveEmitters(b), rest(w, 0.45));
  const steps = Math.round(time / 0.13);
  for (let i = 0; i < steps && liveEmitters(b).length > 0; i++) {
    for (const e of liveEmitters(b)) {
      const out = e.angle + Math.PI;
      w.shootHostile('shard', e.x, e.z, out, 11.5, FIRE.light, 0.38);
      if (i % 3 === 0) w.emit({ t: 'enemyFire', kind: 'shard', x: e.x, z: e.z, size: 0.6 });
    }
    yield 0.13;
  }
}

/** Throws scrap at the player. The pieces can be shot. */
function* hurl(w: World, b: Boss, count: number): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], rest(w, 0.4));
  for (let i = 0; i < count; i++) {
    const h = w.aim(b.x, b.z) + w.rng.range(-0.42, 0.42);
    const v = w.rng.range(15, 20) * w.difficulty.shotSpeed;
    w.spawnRock(
      w.rng.chance(0.3) ? 2 : 1,
      b.x - Math.sin(h) * 5,
      b.z - Math.cos(h) * 5,
      -Math.sin(h) * v,
      -Math.cos(h) * v,
    );
    w.emit({ t: 'launch', x: b.x, z: b.z });
    yield 0.2;
  }
}

/** Rings, one right after the other. Each one has a hole, and the hole wanders. */
function* pulse(w: World, b: Boss, count: number): Script {
  let gapAt = w.aim(b.x, b.z);
  for (let i = 0; i < count; i++) {
    gapAt += w.rng.sign() * w.rng.range(0.15, 0.4);
    ring(w, b.x, b.z, 30, 11 + i * 0.6, i * 0.11, { gap: 0.52, gapAt, dmg: FIRE.light });
    // The hole is no place to stay.
    single(w, b.x, b.z + 3, w.aim(b.x, b.z, (i % 2) * 0.25), 16.5, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    yield rest(w, 0.6);
  }
}

/** The press closes in from both sides while the core fires down the lane. */
function* clamp(w: World, b: Boss, time: number, shots: number): Script {
  const h = new Hazards(w, w.bossScript);
  h.also(h.press(time, { lane: 13 }));
  yield rest(w, 1);
  const pause = rest(w, 0.62);
  const rounds = Math.floor((time + 0.4) / pause);
  for (let i = 0; i < rounds; i++) {
    if (i % 2 === 0) single(w, b.x, b.z + 3, w.aim(b.x, b.z, 0.1), 15, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    else fan(w, b.x, b.z + 3, w.aim(b.x, b.z), shots, 0.22 * shots, 15.5, { dmg: FIRE.light });
    yield pause;
  }
}

/** Scrap from the core and scrap from the belts on both sides. */
function* belts(w: World, b: Boss, count: number): Script {
  const h = new Hazards(w, w.bossScript);
  h.also(h.traffic(3.8, 2.8));
  h.also(guns(w, b, 3));
  yield* hurl(w, b, count);
  yield* pulse(w, b, 3);
}

/** Red-hot iron, one piece after the other, straight at the ship. The pieces on both sides close the easy way out. */
function* forge(w: World, b: Boss, blows: number): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], rest(w, 0.5));
  for (let i = 0; i < blows; i++) {
    const at = w.aim(core.x, core.z, i % 3 === 2 ? 0.3 : 0.08);
    single(w, core.x, core.z + 2, at, 19, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    for (const side of [-1, 1]) single(w, core.x, core.z + 2, at + side * 0.17, 16, { kind: 'shard' });
    yield rest(w, 0.46);
  }
}

/** Beams from the core turn like the hands of a clock and chase the ship to the side where it has more room. */
function* wheel(w: World, b: Boss, hands: number, speed: number, time: number): Script {
  const dir = roomySide(w);
  const start = b.age;
  const from = w.aim(b.x, b.z) + Math.PI / hands;
  const most = swingRoom(w, b, dir, hands);
  b.vars.still = 1;
  for (let i = 0; i < hands; i++) {
    w.spawnBeam({
      x: b.x,
      z: b.z,
      heading: from + (i / hands) * TAU,
      width: 1,
      warm: 1.2,
      live: time,
      dmg: FIRE.beam,
      follow: (beam) => {
        if (b.state !== 'fight') return false;
        const t = Math.max(0, b.age - start - 1);
        const h = from + (i / hands) * TAU + dir * Math.min(most, speed * t * clamp01(t * 1.2));
        beam.heading = h;
        beam.x = b.x - Math.sin(h) * 3.4;
        beam.z = b.z - Math.cos(h) * 3.4;
        return true;
      },
    });
  }
  try {
    yield 1.3;
    const rounds = Math.floor((time - 0.2) / 0.6);
    for (let i = 0; i < rounds; i++) {
      if (i % 2 === 0) fan(w, b.x, b.z + 3, w.aim(b.x, b.z), 3, 0.42, 15, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
      else ring(w, b.x, b.z, 22, 12, w.rng.next());
      yield 0.6;
    }
  } finally {
    b.vars.still = 0;
  }
}

export const anvil: BossDef = {
  id: 'anvil',
  score: 16000,

  create(w, b) {
    b.r = 10;
    addPart(w, b, 'core', 0, 0, 3.2, 4300, { state: 'armored' });
    for (let i = 0; i < 4; i++) addPart(w, b, `emitter${i}`, 0, 0, 1.55, 580);
    for (let i = 4; i < 6; i++) addPart(w, b, `emitter${i}`, 0, 0, 1.55, 380, { state: 'hidden', vital: false });
    b.vars = { spinRate: 0.4, dir: 1, still: 0 };
  },

  intro(_w, b, t) {
    // Rises from below like something the scrap was hiding.
    const k = easeOutCubic(t);
    b.x = 0;
    b.y = lerp(-52, 0, k);
    b.z = lerp(-60, HOME_Z, k);
    b.spin = lerp(-5, 0, k);
    b.bank = (1 - k) * 0.5;
    placeRing(b);
  },

  update(w, b, dt) {
    const core = part(b, 'core');
    const fast = b.phase >= 3 ? 1.6 : b.phase === 2 ? 0.55 : 1;
    b.vars.spinRate = damp(b.vars.spinRate!, 0.46 * fast * b.vars.dir!, 1.5, dt);
    b.spin += b.vars.spinRate! * dt;
    if (b.vars.still! < 1) {
      b.x = damp(b.x, Math.sin(b.age * 0.33) * 5.5, 1.2, dt);
      b.z = damp(b.z, HOME_Z + Math.sin(b.age * 0.5) * 1.6, 1.2, dt);
    }
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, Math.sin(b.age * 0.33) * 0.06, 2, dt);
    placeRing(b);
    b.open = damp(b.open, core.state === 'open' ? 1 : 0, 2.6, dt);
    b.rage = damp(b.rage, b.phase >= 3 ? 1 : 0, 2, dt);
    if (b.phase === 2 && core.hp < core.maxHp * 0.5) {
      setBossPhase(w, b, 3);
      core.state = 'armored';
      b.vars.dir = -1;
      for (const e of emitters(b).slice(4)) e.state = 'open';
      ring(w, b.x, b.z, 26, 12, w.rng.next());
    }
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      function* () {
        h.also(guns(w, b, 2.8, 1.3));
        yield* spokes(w, b, 2.8);
      },
      () => belts(w, b, 5),
      function* () {
        h.also(guns(w, b, 2.2));
        yield* pulse(w, b, 4);
      },
      () => clamp(w, b, 3.8, 3),
    ]);
    yield 0.7;
    yield* deck(w, () => b.phase === 2, [
      () => wheel(w, b, 4, 0.38, 3.2),
      () => belts(w, b, 7),
      () => forge(w, b, 8),
      () => pulse(w, b, 6),
      () => clamp(w, b, 4.2, 5),
    ]);
    // The spare emitters are online, and nothing comes alone any more.
    yield* deck(w, () => b.state === 'fight', [
      () => wheel(w, b, 5, 0.3, 3),
      () => belts(w, b, 9),
      function* () {
        if (liveEmitters(b).length > 0) yield* spokes(w, b, 1.6);
        yield* pulse(w, b, 5);
      },
      function* () {
        h.also(h.comets(4, { gap: 0.6, sides: true }));
        yield* forge(w, b, 9);
      },
      () => clamp(w, b, 4.2, 5),
      function* () {
        for (const side of [-1, 1])
          for (let i = 0; i < 5; i++) w.spawnOnPath('mite', 'swoop', { mirror: side > 0, speed: 26, offZ: -i * 3 });
        h.also(guns(w, b, 2.4));
        yield* pulse(w, b, 4);
      },
    ]);
  },

  onPartDown(w, b, p) {
    if (!p.key.startsWith('emitter') || liveEmitters(b).length > 0) return;
    const core = part(b, 'core');
    if (core.state === 'armored') core.state = 'open';
    setBossPhase(w, b, 2);
  },
};
