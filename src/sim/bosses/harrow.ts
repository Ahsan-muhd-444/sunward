import { FIRE } from '@/content/enemies';
import { clamp, damp, easeOutCubic, lerp } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, single } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/**
 * HARROW: a gunship with two turret pods.
 * The core is behind armour until both pods are gone. Then it opens and everything speeds up.
 * It is the gatekeeper of the ice, so it throws comets, like its sector.
 */
const HOME_Z = -31;

const alivePods = (b: Boss): BossPart[] => [part(b, 'podL'), part(b, 'podR')].filter((p) => p.state === 'open');

/** Both pods fire at once. One of them leads the target more than the other, so running one way is not enough. */
function* duel(w: World, b: Boss): Script {
  const pods = alivePods(b);
  yield* chargeUp(pods, rest(w, 0.4));
  const shots = pods.length === 1 ? 8 : 6;
  for (let i = 0; i < shots && alivePods(b).length > 0; i++) {
    for (const pod of pods) {
      if (pod.state !== 'open') continue;
      const lead = pod.ox < 0 ? 0 : 0.3;
      fan(w, pod.x, pod.z + 2.4, w.aim(pod.x, pod.z, lead), 2, 0.15, 19);
    }
    yield 0.16;
  }
}

/** The pods swing their guns across the whole stage, like the wipers of a car. */
function* wipers(w: World, b: Boss): Script {
  const pods = alivePods(b);
  yield* chargeUp(pods, rest(w, 0.5));
  const steps = 22;
  for (let i = 0; i <= steps && alivePods(b).length > 0; i++) {
    for (const pod of pods) {
      if (pod.state !== 'open') continue;
      const side = Math.sign(pod.ox);
      single(w, pod.x, pod.z + 1.6, Math.PI + side * lerp(0.8, -0.95, i / steps), 14, { dmg: FIRE.light });
    }
    yield 0.085;
  }
}

function* crossFans(w: World, b: Boss): Script {
  const pods = alivePods(b);
  yield* chargeUp(pods, rest(w, 0.45));
  for (let k = 0; k < 3 && alivePods(b).length > 0; k++) {
    for (const pod of pods) {
      if (pod.state !== 'open') continue;
      const inward = pod.ox < 0 ? 0.3 : -0.3;
      fan(w, pod.x, pod.z + 1.4, Math.PI + inward * (1 - k * 0.5), k % 2 === 0 ? 5 : 4, 0.9, 13.5 + k * 1.2);
    }
    yield 0.36;
  }
}

/** Calls in comets and closes the way out with rings. */
function* ice(w: World, b: Boss, comets: number): Script {
  const core = part(b, 'core');
  const h = new Hazards(w, w.bossScript);
  h.also(h.comets(comets, { gap: rest(w, 0.6), sides: true }));
  for (let i = 0; i < 2; i++) {
    yield* chargeUp([core], rest(w, 0.4));
    ring(w, b.x, b.z + 1, 20, 11, w.rng.next(), { dmg: FIRE.light });
    yield rest(w, 0.5);
  }
}

/** Two beams start wide and close in, leaving a lane in the middle. */
function* closingBeams(w: World, b: Boss): Script {
  const core = part(b, 'core');
  core.charge = 1;
  const start = b.age;
  const sweepTime = 2.4;
  for (const side of [-1, 1]) {
    w.spawnBeam({
      x: b.x + side * 8,
      z: b.z + 3,
      heading: Math.PI + side * 0.62,
      width: 1.1,
      warm: 1,
      live: sweepTime,
      dmg: FIRE.beam,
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
  try {
    yield 1;
    for (let i = 0; i < 5; i++) {
      single(w, core.x, core.z + 2, w.aim(core.x, core.z), 13, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
      yield 0.46;
    }
  } finally {
    core.charge = 0;
  }
}

/** Arms of shots that turn. With `both` a second set turns the other way, and the two draw a net. */
function* spiral(w: World, b: Boss, arms: number, time: number, both: boolean): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], rest(w, 0.6));
  const gap = both ? 0.12 : 0.075;
  const dir = w.rng.sign();
  const steps = Math.round(time / gap);
  let h = w.rng.range(0, 6);
  try {
    for (let i = 0; i < steps; i++) {
      core.charge = 0.7;
      for (let a = 0; a < arms; a++) {
        const at = (a / arms) * Math.PI * 2;
        w.shootHostile('orb', core.x, core.z, h + at, 11.5, FIRE.light);
        if (both) w.shootHostile('orb', core.x, core.z, -h + at, 11.5, FIRE.light);
      }
      if (i % 3 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: core.x, z: core.z, size: 0.9 });
      // A spiral has quiet places. These make sure that nobody waits there.
      if (i % 10 === 6)
        single(w, core.x, core.z + 2, w.aim(core.x, core.z), 15, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
      h += dir * (both ? 0.19 : 0.21);
      yield gap;
    }
  } finally {
    core.charge = 0;
  }
}

/** Fans that lead the target. Every second one has a shot where the last one had a gap. */
function* volley(w: World, b: Boss, count: number, shots: number): Script {
  for (let i = 0; i < count; i++) {
    fan(w, b.x, b.z + 4, w.aim(b.x, b.z, 0.12), shots - (i % 2), 1.5, 14 + i * 1.4);
    yield rest(w, 0.42);
  }
}

/** Rushes at the player, stops short, and slides back. */
function* lunge(w: World, b: Boss): Script {
  const core = part(b, 'core');
  b.vars.hold = 1;
  b.vars.tz = HOME_Z - 5;
  b.vars.tx = w.player.x;
  try {
    yield* chargeUp([core], rest(w, 0.75));
    w.emit({ t: 'dartRush', x: b.x, z: b.z });
    b.vars.tz = -13;
    b.vars.rate = 4.6;
    yield 0.5;
    ring(w, b.x, b.z + 2, 24, 13.5, w.rng.next(), { gap: 0.5, gapAt: w.aim(b.x, b.z) + 0.55 });
    yield 0.25;
    ring(w, b.x, b.z + 2, 24, 10, w.rng.next());
    yield 0.3;
  } finally {
    b.vars.tz = HOME_Z;
    b.vars.rate = 1.8;
    b.vars.hold = 0;
  }
  for (let i = 0; i < 3; i++) {
    fan(w, b.x, b.z + 3, w.aim(b.x, b.z), 3, 0.3, 17);
    yield 0.3;
  }
}

export const harrow: BossDef = {
  id: 'harrow',
  score: 8000,

  create(w, b) {
    b.r = 7;
    addPart(w, b, 'podL', -7, 1.6, 2, 1200);
    addPart(w, b, 'podR', 7, 1.6, 2, 1200);
    addPart(w, b, 'core', 0, 2.4, 2.2, 5000, { state: 'armored' });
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
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      () => duel(w, b),
      () => wipers(w, b),
      () => crossFans(w, b),
      () => ice(w, b, 2),
    ]);
    // Both pods are gone: the core opens.
    yield 0.9;
    yield* deck(w, () => b.phase === 2, [
      () => spiral(w, b, 3, 2.4, false),
      () => closingBeams(w, b),
      () => lunge(w, b),
      () => volley(w, b, 4, 8),
      () => ice(w, b, 4),
    ]);
    yield 0.4;
    yield* deck(w, () => b.state === 'fight', [
      () => spiral(w, b, 3, 2.8, true),
      function* () {
        const h = new Hazards(w, w.bossScript);
        h.also(h.comets(3, { gap: 0.8, sides: true }));
        yield* closingBeams(w, b);
      },
      () => lunge(w, b),
      () => volley(w, b, 5, 9),
      () => ice(w, b, 4),
    ]);
  },

  onPartDown(w, b, p) {
    if ((p.key === 'podL' || p.key === 'podR') && alivePods(b).length === 0) {
      part(b, 'core').state = 'open';
      setBossPhase(w, b, 2);
    }
  },
};
