import { clamp, damp, easeOutCubic, lerp } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { chargeUp, fan, ring, single } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/**
 * HARROW: a gunship with two turret pods.
 * The core is behind armour until both pods are gone. Then it opens and everything speeds up.
 */
const HOME_Z = -31;

const alivePods = (b: Boss): BossPart[] => [part(b, 'podL'), part(b, 'podR')].filter((p) => p.state === 'open');

function* podBurst(w: World, pod: BossPart, shots: number, gap: number): Script {
  yield* chargeUp([pod], 0.4);
  for (let i = 0; i < shots && pod.state === 'open'; i++) {
    const h = w.aim(pod.x, pod.z, 0.1);
    fan(w, pod.x, pod.z + 2.4, h, 2, 0.16, 18);
    yield gap;
  }
}

function* crossFans(w: World, b: Boss): Script {
  const pods = alivePods(b);
  yield* chargeUp(pods, 0.6);
  for (let k = 0; k < 3; k++) {
    for (const pod of pods) {
      if (pod.state !== 'open') continue;
      const inward = pod.ox < 0 ? 0.3 : -0.3;
      fan(w, pod.x, pod.z + 1.4, Math.PI + inward * (1 - k * 0.4), 5, 0.95, 13.5 + k * 1.5);
    }
    yield 0.34;
  }
}

/** Two beams start wide and close in, leaving a lane in the middle. */
function* closingBeams(w: World, b: Boss): Script {
  const core = part(b, 'core');
  core.charge = 1;
  const start = b.age;
  const sweepTime = 2.7;
  for (const side of [-1, 1]) {
    w.spawnBeam({
      x: b.x + side * 8,
      z: b.z + 3,
      heading: Math.PI + side * 0.62,
      width: 1.1,
      warm: 1,
      live: sweepTime,
      dmg: 30,
      follow: (beam) => {
        if (b.state !== 'fight') return false;
        const t = clamp((b.age - start - 1) / sweepTime, 0, 1);
        beam.x = b.x + side * 8;
        beam.z = b.z + 3;
        beam.heading = Math.PI + side * lerp(0.62, 0.04, t);
        return true;
      },
    });
  }
  yield 1.1;
  for (let i = 0; i < 4; i++) {
    single(w, core.x, core.z + 2, w.aim(core.x, core.z), 12, { kind: 'heavy', dmg: 22, r: 0.7 });
    yield 0.62;
  }
  core.charge = 0;
  yield 0.5;
}

function* spiral(w: World, b: Boss, arms: number, time: number): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], 0.7);
  const dir = w.rng.sign();
  const steps = Math.round(time / 0.075);
  let h = w.rng.range(0, 6);
  for (let i = 0; i < steps; i++) {
    core.charge = 0.7;
    for (let a = 0; a < arms; a++) {
      w.shootHostile('orb', core.x, core.z, h + (a / arms) * Math.PI * 2, 11.5, 14);
    }
    if (i % 4 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: core.x, z: core.z, size: 0.9 });
    h += dir * 0.21;
    yield 0.075;
  }
  core.charge = 0;
}

/** Rushes at the player, stops short, and slides back. */
function* lunge(w: World, b: Boss): Script {
  const core = part(b, 'core');
  b.vars.hold = 1;
  b.vars.tz = HOME_Z - 5;
  b.vars.tx = w.player.x;
  yield* chargeUp([core], 0.8);
  b.vars.tz = -13;
  b.vars.rate = 4.6;
  yield 0.55;
  ring(w, b.x, b.z + 2, 22, 13, w.rng.next(), { gap: 0.5, gapAt: w.aim(b.x, b.z) + 0.55 });
  yield 0.25;
  ring(w, b.x, b.z + 2, 22, 10, w.rng.next());
  yield 0.4;
  b.vars.tz = HOME_Z;
  b.vars.rate = 1.5;
  b.vars.hold = 0;
  yield 1.2;
}

export const harrow: BossDef = {
  id: 'harrow',
  score: 8000,

  create(w, b) {
    b.r = 7;
    addPart(w, b, 'podL', -7, 1.6, 2, 1500);
    addPart(w, b, 'podR', 7, 1.6, 2, 1500);
    addPart(w, b, 'core', 0, 2.4, 2.2, 6400, { state: 'armored' });
    addPart(w, b, 'hull', 0, -3, 3.4, 1, { state: 'armored', vital: false });
    addPart(w, b, 'wingL', -3.9, 0, 1.9, 1, { state: 'armored', vital: false });
    addPart(w, b, 'wingR', 3.9, 0, 1.9, 1, { state: 'armored', vital: false });
    b.vars = { tx: 0, tz: HOME_Z, rate: 1.4, hold: 0 };
  },

  intro(_w, b, t) {
    // Drops out of the dark from above and behind the camera's view.
    const k = easeOutCubic(t);
    b.x = lerp(-26, 0, k);
    b.y = lerp(26, 0, easeOutCubic(Math.min(1, t * 1.15)));
    b.z = lerp(-96, HOME_Z, k);
    b.bank = (1 - k) * -0.7;
    b.heading = Math.PI - (1 - k) * 0.5;
    placeParts(b);
  },

  update(w, b, dt) {
    const core = part(b, 'core');
    if (b.vars.hold! < 0.5) {
      const speed = b.phase >= 2 ? 0.62 : 0.42;
      b.vars.tx = Math.sin(b.age * speed) * (b.phase >= 2 ? 9 : 7);
    }
    b.vx = (b.vars.tx! - b.x) * b.vars.rate!;
    b.x = damp(b.x, b.vars.tx!, b.vars.rate!, dt);
    b.z = damp(b.z, b.vars.tz! + Math.sin(b.age * 0.9) * 0.8, b.vars.rate!, dt);
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, clamp(-b.vx * 0.03, -0.35, 0.35), 3, dt);
    b.heading = Math.PI + clamp(b.vx * 0.012, -0.2, 0.2);
    placeParts(b);
    for (const pod of [part(b, 'podL'), part(b, 'podR')]) {
      pod.angle = damp(pod.angle, clamp(w.aim(pod.x, pod.z) - Math.PI, -0.9, 0.9), 5, dt);
    }
    b.open = damp(b.open, b.phase >= 2 ? 1 : 0, 2.4, dt);
    if (b.phase === 2 && core.hp < core.maxHp * 0.42) setBossPhase(w, b, 3);
    b.rage = damp(b.rage, b.phase >= 3 ? 1 : 0, 2, dt);
  },

  *attack(w, b) {
    yield 0.6;
    while (b.phase === 1) {
      const pods = alivePods(b);
      if (pods.length === 0) break;
      for (const pod of pods) yield* podBurst(w, pod, pods.length === 1 ? 7 : 4, 0.17);
      yield 0.5;
      if (alivePods(b).length === 0) break;
      yield* crossFans(w, b);
      yield 0.7;
      ring(w, b.x, b.z + 1, 18, 10.5, w.rng.next());
      yield 0.9;
    }
    // Both pods are gone: the core opens.
    yield 1.4;
    while (b.state === 'fight') {
      const fast = b.phase >= 3;
      yield* spiral(w, b, fast ? 4 : 3, fast ? 2.8 : 2.4);
      yield fast ? 0.5 : 0.9;
      yield* closingBeams(w, b);
      yield fast ? 0.3 : 0.7;
      if (fast) yield* lunge(w, b);
      for (let i = 0; i < 3; i++) {
        fan(w, b.x, b.z + 4, w.aim(b.x, b.z), fast ? 9 : 7, 1.5, 14 + i * 2);
        yield 0.42;
      }
      yield fast ? 0.5 : 0.9;
    }
  },

  onPartDown(w, b, p) {
    if ((p.key === 'podL' || p.key === 'podR') && alivePods(b).length === 0) {
      part(b, 'core').state = 'open';
      setBossPhase(w, b, 2);
    }
  },
};
