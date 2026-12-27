import { clamp01, damp, easeOutCubic, lerp, TAU } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { chargeUp, fan, ring } from '../patterns';
import { BOSS_SIZE } from '../config';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/**
 * ANVIL: a rotating fortress. Four emitters on its ring keep the core shielded.
 * Destroy them to open the core. At half health it brings two spare emitters online.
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

/** Each emitter fires outwards while the ring turns, which draws spokes on the screen. */
function* spokes(w: World, b: Boss, time: number): Script {
  yield* chargeUp(liveEmitters(b), 0.5);
  const steps = Math.round(time / 0.13);
  for (let i = 0; i < steps; i++) {
    for (const e of liveEmitters(b)) {
      const out = e.angle + Math.PI;
      w.shootHostile('shard', e.x, e.z, out, 11, 13, 0.38);
      if (i % 3 === 0) w.emit({ t: 'enemyFire', kind: 'shard', x: e.x, z: e.z, size: 0.6 });
    }
    yield 0.13;
  }
}

/** Throws scrap at the player. The pieces can be shot. */
function* hurl(w: World, b: Boss, count: number): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], 0.45);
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
    yield 0.24;
  }
}

/** Four beams from the core turn like the hands of a clock. */
function* wheel(w: World, b: Boss, speed: number, time: number): Script {
  const dir = w.rng.sign();
  const start = b.age;
  const from = w.aim(b.x, b.z) + Math.PI / 4;
  for (let i = 0; i < 4; i++) {
    w.spawnBeam({
      x: b.x,
      z: b.z,
      heading: from + (i / 4) * TAU,
      width: 1,
      warm: 1.2,
      live: time,
      dmg: 32,
      follow: (beam) => {
        if (b.state !== 'fight') return false;
        const t = Math.max(0, b.age - start - 1);
        const h = from + (i / 4) * TAU + dir * speed * t * clamp01(t * 1.2);
        beam.heading = h;
        beam.x = b.x - Math.sin(h) * 3.4;
        beam.z = b.z - Math.cos(h) * 3.4;
        return true;
      },
    });
  }
  yield 1.6;
  const rounds = Math.floor((time - 0.6) / 0.95);
  for (let i = 0; i < rounds; i++) {
    fan(w, b.x, b.z + 3, w.aim(b.x, b.z), 3, 0.5, 11, { kind: 'heavy', dmg: 22, r: 0.7 });
    yield 0.95;
  }
  yield 0.6;
}

export const anvil: BossDef = {
  id: 'anvil',
  score: 16000,

  create(w, b) {
    b.r = 10;
    addPart(w, b, 'core', 0, 0, 3.2, 6900, { state: 'armored' });
    for (let i = 0; i < 4; i++) addPart(w, b, `emitter${i}`, 0, 0, 1.55, 920);
    for (let i = 4; i < 6; i++) addPart(w, b, `emitter${i}`, 0, 0, 1.55, 500, { state: 'hidden', vital: false });
    b.vars = { spinRate: 0.4, dir: 1, tx: 0 };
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
    b.x = damp(b.x, Math.sin(b.age * 0.33) * 5.5, 1.2, dt);
    b.z = damp(b.z, HOME_Z + Math.sin(b.age * 0.5) * 1.6, 1.2, dt);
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
    yield 0.6;
    while (b.phase === 1) {
      yield* spokes(w, b, 2.6);
      yield 0.5;
      if (b.phase !== 1) break;
      yield* hurl(w, b, 4);
      yield 0.6;
      ring(w, b.x, b.z, 20, 10.5, w.rng.next());
      yield 1;
    }
    while (b.state === 'fight') {
      yield 0.8;
      yield* wheel(w, b, b.phase >= 3 ? 0.52 : 0.4, 3.6);
      yield 0.4;
      yield* hurl(w, b, b.phase >= 3 ? 6 : 4);
      yield 0.4;
      if (liveEmitters(b).length > 0) yield* spokes(w, b, 2.2);
      for (let i = 0; i < 4; i++) {
        ring(w, b.x, b.z, 18, 9.5 + i * 1.2, i * 0.17, { gap: 0.6, gapAt: w.aim(b.x, b.z) + w.rng.range(-0.5, 0.5) });
        yield 0.45;
      }
      if (b.phase >= 3) {
        for (const side of [-1, 1]) w.spawnOnPath('mite', 'swoop', { mirror: side > 0, speed: 24 });
      }
    }
  },

  onPartDown(w, b, p) {
    if (!p.key.startsWith('emitter') || liveEmitters(b).length > 0) return;
    const core = part(b, 'core');
    if (core.state === 'armored') core.state = 'open';
    setBossPhase(w, b, 2);
  },
};
