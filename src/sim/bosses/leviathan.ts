import { angleDelta, clamp, damp, easeInOutCubic, easeOutCubic, lerp, turnTowards } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, defeat, part, setBossPhase, type BossDef } from '../bossKit';
import { chargeUp, fan, ring } from '../patterns';
import { BOSS_SIZE } from '../config';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/**
 * LEVIATHAN: a long machine made of segments that swims through the storm.
 * Every segment can be shot off. The head stays armoured, except while its jaw is open,
 * until most of the body is gone.
 */
const SEGMENTS = 11;
const SPACING = 2.75 * BOSS_SIZE.leviathan;
/** Head positions of the last moments. The body follows this trail. */
const TRAIL = 512;

interface Trail {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Distance travelled at each entry. */
  d: Float32Array;
  head: number;
}

const trails = new WeakMap<Boss, Trail>();

const segments = (b: Boss): BossPart[] => b.parts.filter((p) => p.key.startsWith('seg'));
const liveSegments = (b: Boss): BossPart[] => segments(b).filter((p) => p.state === 'open');

const pushTrail = (b: Boss): void => {
  const t = trails.get(b)!;
  const last = t.head;
  const moved = Math.hypot(b.x - t.x[last]!, b.y - t.y[last]!, b.z - t.z[last]!);
  if (moved < 0.12) return;
  const next = (last + 1) % TRAIL;
  t.x[next] = b.x;
  t.y[next] = b.y;
  t.z[next] = b.z;
  t.d[next] = t.d[last]! + moved;
  t.head = next;
};

/** Finds the trail position `dist` behind the head. */
const readTrail = (b: Boss, dist: number, out: { x: number; y: number; z: number }): void => {
  const t = trails.get(b)!;
  const want = t.d[t.head]! - dist;
  let i = t.head;
  for (let n = 0; n < TRAIL - 2; n++) {
    const prev = (i - 1 + TRAIL) % TRAIL;
    if (t.d[prev]! <= want || t.d[prev]! > t.d[i]!) {
      const span = t.d[i]! - t.d[prev]!;
      const k = span > 0 ? clamp((want - t.d[prev]!) / span, 0, 1) : 0;
      out.x = lerp(t.x[prev]!, t.x[i]!, k);
      out.y = lerp(t.y[prev]!, t.y[i]!, k);
      out.z = lerp(t.z[prev]!, t.z[i]!, k);
      return;
    }
    i = prev;
  }
  out.x = t.x[i]!;
  out.y = t.y[i]!;
  out.z = t.z[i]!;
};

const spot = { x: 0, y: 0, z: 0 };

const placeBody = (b: Boss): void => {
  const head = part(b, 'head');
  head.x = b.x;
  head.y = b.y;
  head.z = b.z;
  head.angle = b.heading;
  let slot = 0;
  let ax = b.x;
  let az = b.z;
  for (const seg of segments(b)) {
    // Lost segments leave no hole: the rest closes up.
    if (seg.state === 'dead') continue;
    slot++;
    readTrail(b, slot * SPACING + 0.6, spot);
    seg.x = spot.x;
    seg.y = spot.y;
    seg.z = spot.z;
    const h = Math.atan2(-(ax - spot.x), -(az - spot.z));
    seg.angle += angleDelta(seg.angle, h);
    ax = spot.x;
    az = spot.z;
  }
};

/** Swims along a route of points. Attack code waits for `b.vars.arrived`. */
const route = (b: Boss, points: [number, number, number][], speed: number): void => {
  routes.set(b, points.slice());
  b.vars.arrived = 0;
  b.vars.legT = 0;
  b.vars.speed = speed;
};
const routes = new WeakMap<Boss, [number, number, number][]>();
/** Longest time for one point of a route, so the fight can never come to a halt. */
const LEG_TIME = 4;

const swim = (b: Boss, dt: number): void => {
  const points = routes.get(b)!;
  const target = points[0];
  if (!target) {
    b.vars.arrived = 1;
    return;
  }
  const dx = target[0] - b.x;
  const dz = target[2] - b.z;
  const dist = Math.hypot(dx, dz);
  const want = Math.atan2(-dx, -dz);
  const before = b.heading;
  const speed = b.vars.speed!;
  // Turns tighter close to the point. With a fixed circle it could swim around it forever.
  const radius = clamp(dist * 0.55, 3.2, 7);
  b.heading = turnTowards(b.heading, b.heading + angleDelta(b.heading, want), (speed / radius) * dt);
  b.bank = damp(b.bank, clamp(((b.heading - before) / dt) * 0.3, -0.8, 0.8), 5, dt);
  b.x -= Math.sin(b.heading) * speed * dt;
  b.z -= Math.cos(b.heading) * speed * dt;
  b.y = damp(b.y, target[1], 2.4, dt);
  b.vars.legT! += dt;
  if (dist < 5 || b.vars.legT! > LEG_TIME) {
    points.shift();
    b.vars.legT = 0;
  }
};

const arrived = (b: Boss) => (): boolean => b.vars.arrived! > 0.5;

/** Every segment fires to both sides, one after the other, like a wave through the body. */
function* ripple(w: World, b: Boss, rounds: number): Script {
  for (let r = 0; r < rounds; r++) {
    for (const seg of liveSegments(b)) {
      if (seg.state !== 'open' || Math.abs(seg.y) > 2) continue;
      seg.charge = 1;
      const h = seg.angle + Math.PI / 2;
      w.shootHostile('orb', seg.x, seg.z, h, 10.5, 14);
      w.shootHostile('orb', seg.x, seg.z, h + Math.PI, 10.5, 14);
      w.emit({ t: 'enemyFire', kind: 'orb', x: seg.x, z: seg.z, size: 0.7 });
      yield 0.085;
      seg.charge = 0;
    }
    yield 0.55;
  }
}

/** Stops at the top, opens its jaw and sweeps a wide beam. The best moment to hit the head. */
function* breath(w: World, b: Boss): Script {
  const head = part(b, 'head');
  const side = w.rng.sign();
  route(
    b,
    [
      [side * 9, 0, -40],
      [side * 2, 0, -33],
    ],
    15,
  );
  yield arrived(b);
  b.vars.still = 1;
  if (head.state !== 'dead') head.state = 'open';
  b.vars.jaw = 1;
  const start = b.age;
  const warm = 1.25;
  const live = 2.6;
  const from = w.aim(b.x, b.z) + side * 0.55;
  w.spawnBeam({
    x: b.x,
    z: b.z,
    heading: from,
    width: 2.3,
    warm,
    live,
    dmg: 38,
    follow: (beam) => {
      if (b.state !== 'fight') return false;
      const t = clamp((b.age - start - warm * 0.8) / live, 0, 1);
      const h = from - side * 1.05 * easeInOutCubic(t);
      b.vars.face = h;
      beam.heading = h;
      beam.x = b.x - Math.sin(h) * 3.2;
      beam.z = b.z - Math.cos(h) * 3.2;
      return true;
    },
  });
  yield* chargeUp([head], warm);
  for (let i = 0; i < 5; i++) {
    for (const seg of liveSegments(b).slice(0, 6)) {
      if (Math.abs(seg.y) < 2)
        w.shootHostile('orb', seg.x, seg.z, w.aim(seg.x, seg.z) + w.rng.range(-0.5, 0.5), 9.5, 13);
    }
    yield live / 5;
  }
  b.vars.jaw = 0;
  b.vars.still = 0;
  b.vars.face = NaN;
  if (b.phase === 1 && head.state === 'open') head.state = 'armored';
  yield 0.3;
}

/** Dives under the arena and shoots back up through it. */
function* breach(w: World, b: Boss): Script {
  const side = w.rng.sign();
  route(
    b,
    [
      [side * 20, -16, -46],
      [side * 24, -26, -18],
    ],
    24,
  );
  yield arrived(b);
  const tx = clamp(w.player.x, -13, 13);
  route(
    b,
    [
      [tx - side * 2, -12, -6],
      [tx, 0, -16],
      [-side * 8, 3, -34],
      [-side * 14, 0, -44],
    ],
    26,
  );
  yield 1;
  ring(w, tx, -14, 20, 11, w.rng.next(), { gap: 0.7, gapAt: w.aim(tx, -14) });
  yield arrived(b);
}

export const leviathan: BossDef = {
  id: 'leviathan',
  score: 12000,

  create(w, b) {
    b.r = 3;
    trails.set(b, {
      x: new Float32Array(TRAIL),
      y: new Float32Array(TRAIL),
      z: new Float32Array(TRAIL),
      d: new Float32Array(TRAIL),
      head: 0,
    });
    addPart(w, b, 'head', 0, 0, 2.3, 4500, { state: 'armored' });
    for (let i = 0; i < SEGMENTS; i++) addPart(w, b, `seg${i}`, 0, 0, i === SEGMENTS - 1 ? 1.25 : 1.6, 470);
    routes.set(b, []);
    b.vars = { speed: 16, arrived: 1, legT: 0, still: 0, jaw: 0, face: NaN };
    b.x = -34;
    b.y = -34;
    b.z = -70;
    const t = trails.get(b)!;
    t.x.fill(b.x);
    t.y.fill(b.y);
    t.z.fill(b.z);
  },

  intro(_w, b, t) {
    // Climbs out of the clouds in one long curve.
    const k = easeOutCubic(t);
    const a = lerp(-2.6, 0.35, k);
    const nx = Math.sin(a) * lerp(34, 9, k);
    const nz = -44 + Math.cos(a) * lerp(26, 7, k);
    const ny = lerp(-36, 0, easeOutCubic(Math.min(1, t * 1.3)));
    if (Math.hypot(nx - b.x, nz - b.z) > 0.001) b.heading = Math.atan2(-(nx - b.x), -(nz - b.z));
    b.x = nx;
    b.y = ny;
    b.z = nz;
    pushTrail(b);
    placeBody(b);
  },

  update(w, b, dt) {
    if (b.vars.still! > 0.5) {
      // Hovers with a slow sway while it breathes.
      const face = Number.isNaN(b.vars.face) ? w.aim(b.x, b.z) : b.vars.face!;
      b.heading = turnTowards(b.heading, b.heading + angleDelta(b.heading, face), 2.4 * dt);
      b.y = damp(b.y, 0, 4, dt);
      b.bank = damp(b.bank, 0, 4, dt);
    } else {
      swim(b, dt);
    }
    b.open = damp(b.open, b.vars.jaw! > 0.5 ? 1 : b.phase >= 2 ? 0.35 : 0, 6, dt);
    pushTrail(b);
    placeBody(b);
    b.rage = damp(b.rage, b.phase >= 2 ? 1 : 0, 2, dt);
  },

  *attack(w, b) {
    while (b.state === 'fight') {
      const quick = b.phase >= 2 ? 1.3 : 1;
      const s = w.rng.sign();
      route(
        b,
        [
          [s * 13, 0, -26],
          [s * 5, 0, -14],
          [-s * 10, 0, -18],
          [-s * 14, 0, -34],
          [0, 0, -42],
        ],
        17 * quick,
      );
      yield 0.7;
      yield* ripple(w, b, b.phase >= 2 ? 3 : 2);
      yield arrived(b);
      yield* breath(w, b);
      if (b.phase >= 2) {
        for (let i = 0; i < 3; i++) {
          fan(w, b.x, b.z, w.aim(b.x, b.z), 7, 1.1, 14 + i * 1.5);
          yield 0.3;
        }
      }
      yield* breach(w, b);
      yield 0.4;
    }
  },

  onPartDown(w, b, p) {
    if (p.key === 'head') {
      // Without its head the rest of the body goes up as well.
      defeat(w, b);
      return;
    }
    if (liveSegments(b).length <= 4 && b.phase === 1) {
      setBossPhase(w, b, 2);
      const head = part(b, 'head');
      if (head.state === 'armored') head.state = 'open';
    }
  },
};
