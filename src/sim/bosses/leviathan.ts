import { FIRE } from '@/content/enemies';
import { angleDelta, clamp, damp, easeInOutCubic, easeOutCubic, lerp, turnTowards } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, defeat, part, setBossPhase, type BossDef } from '../bossKit';
import { BOSS_SIZE } from '../config';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, roomySide, towards } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/**
 * LEVIATHAN: a long machine made of segments that swims through the storm.
 * Every segment can be shot off. The head stays armoured, except while its jaw is open,
 * until most of the body is gone. The storm is on its side: lightning strikes while it hides below.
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
  // It also turns tighter at the edge of the screen, so nobody has to fight something they cannot see.
  const leaving = Math.abs(b.x) > 17 && Math.sign(dx) !== Math.sign(b.x);
  const radius = leaving ? 3.4 : clamp(dist * 0.55, 3.2, 7);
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
function* ripple(w: World, b: Boss): Script {
  for (const seg of liveSegments(b)) {
    if (seg.state !== 'open' || Math.abs(seg.y) > 2) continue;
    const h = seg.angle + Math.PI / 2;
    w.shootHostile('orb', seg.x, seg.z, h, 11, FIRE.light);
    w.shootHostile('orb', seg.x, seg.z, h + Math.PI, 11, FIRE.light);
    w.emit({ t: 'enemyFire', kind: 'orb', x: seg.x, z: seg.z, size: 0.7 });
    yield* chargeUp([seg], 0.075);
  }
}

/** The head spits at the player, `shots` at a time. */
const spit = (w: World, b: Boss, shots: number): void => {
  if (Math.abs(b.y) < 2) fan(w, b.x, b.z, w.aim(b.x, b.z, 0.12), shots, 0.12 * shots, 17);
};

/** Swims through the arena, close to the player, and fires from its whole length. */
function* hunt(w: World, b: Boss, quick: number): Script {
  const s = w.rng.sign();
  route(
    b,
    [
      [s * 13, 0, -26],
      [s * 5, 0, -13],
      [-s * 10, 0, -17],
      [-s * 14, 0, -34],
      [0, 0, -42],
    ],
    18 * quick,
  );
  const there = arrived(b);
  while (!there()) {
    spit(w, b, quick > 1 ? 5 : 3);
    yield 0.2;
    yield* ripple(w, b);
    spit(w, b, quick > 1 ? 5 : 3);
    yield rest(w, 0.35);
  }
}

/** Swims in a circle high up. All segments fire outwards, so the shots turn like a wheel. */
function* pinwheel(w: World, b: Boss, time: number, shots: number): Script {
  const dir = w.rng.sign();
  const from = Math.atan2(b.x, b.z + 28);
  const circle = Array.from({ length: 14 }, (_, i): [number, number, number] => {
    const a = from + dir * (i + 1) * 0.7;
    return [Math.sin(a) * 9.5, 0, -28 + Math.cos(a) * 9.5];
  });
  route(b, circle, 21);
  const rounds = Math.round(time / 0.42);
  for (let i = 0; i < rounds; i++) {
    for (const seg of liveSegments(b)) {
      if (Math.abs(seg.y) > 2) continue;
      w.shootHostile('orb', seg.x, seg.z, Math.atan2(-seg.x, -(seg.z + 28)), 14, FIRE.light);
    }
    w.emit({ t: 'enemyFire', kind: 'orb', x: b.x, z: b.z, size: 1.4 });
    if (i % 2 === 1) spit(w, b, shots);
    yield 0.42;
  }
}

/**
 * Stops at the top, opens its jaw and sweeps a wide beam. The best moment to hit the head.
 * The thin line shows where the beam starts. It always leaves room behind it, so the way out is across the line.
 */
function* breath(w: World, b: Boss, sweeps: number): Script {
  const head = part(b, 'head');
  const side = w.rng.sign();
  route(
    b,
    [
      [side * 9, 0, -40],
      [side * 2, 0, -33],
    ],
    20,
  );
  const there = arrived(b);
  while (!there()) {
    spit(w, b, 3);
    yield rest(w, 0.5);
  }
  b.vars.still = 1;
  if (head.state !== 'dead') head.state = 'open';
  b.vars.jaw = 1;
  try {
    for (let k = 0; k < sweeps; k++) {
      const start = b.age;
      const warm = rest(w, 1.25);
      const live = 2.3;
      const room = roomySide(w);
      const from = towards(b, w.player.x + room * 13);
      const to = towards(b, -room * 25);
      w.spawnBeam({
        x: b.x,
        z: b.z,
        heading: from,
        width: 2.3,
        warm,
        live,
        dmg: FIRE.beam,
        follow: (beam) => {
          if (b.state !== 'fight') return false;
          const t = clamp((b.age - start - warm * 0.8) / live, 0, 1);
          const h = lerp(from, to, easeInOutCubic(t));
          b.vars.face = h;
          beam.heading = h;
          beam.x = b.x - Math.sin(h) * 3.2;
          beam.z = b.z - Math.cos(h) * 3.2;
          return true;
        },
      });
      yield* chargeUp([head], warm);
      const rounds = 6;
      for (let i = 0; i < rounds; i++) {
        for (const seg of liveSegments(b).slice(0, 7)) {
          if (Math.abs(seg.y) > 2) continue;
          w.shootHostile('orb', seg.x, seg.z, w.aim(seg.x, seg.z) + w.rng.range(-0.4, 0.4), 12, FIRE.light);
        }
        w.emit({ t: 'enemyFire', kind: 'orb', x: b.x, z: b.z, size: 1 });
        yield live / rounds;
      }
    }
  } finally {
    b.vars.jaw = 0;
    b.vars.still = 0;
    b.vars.face = NaN;
    if (b.phase === 1 && head.state === 'open') head.state = 'armored';
  }
}

/** Dives under the arena. Lightning strikes until it shoots back up, and mines fall off its back. */
function* breach(w: World, b: Boss, bolts: number): Script {
  const h = new Hazards(w, w.bossScript);
  const side = w.rng.sign();
  route(
    b,
    [
      [side * 20, -16, -46],
      [side * 24, -26, -18],
    ],
    28,
  );
  yield* h.bolts(bolts, { gap: 0.44 });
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
    28,
  );
  yield 0.8;
  ring(w, tx, -14, 26, 11, w.rng.next(), { gap: 0.6, gapAt: w.aim(tx, -14) });
  yield 0.4;
  ring(w, tx, -16, 26, 14, w.rng.next(), { gap: 0.5, gapAt: w.aim(tx, -16) + 0.5 });
  const there = arrived(b);
  for (let i = 0; !there(); i++) {
    const tail = liveSegments(b).at(-1);
    if (tail && i < 5 && Math.abs(tail.y) < 3)
      w.spawnEnemy('mine', tail.x, tail.z, { vx: w.rng.range(-2, 2), vz: w.rng.range(4, 6.5) });
    if (i % 2 === 0) spit(w, b, 3);
    yield 0.28;
  }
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
    for (let i = 0; i < SEGMENTS; i++) addPart(w, b, `seg${i}`, 0, 0, i === SEGMENTS - 1 ? 1.25 : 1.6, 400);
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
    yield* deck(w, () => b.phase === 1, [
      () => hunt(w, b, 1),
      () => breath(w, b, 1),
      () => breach(w, b, 6),
      () => pinwheel(w, b, 4.2, 3),
    ]);
    yield* deck(w, () => b.state === 'fight', [
      () => hunt(w, b, 1.3),
      () => breath(w, b, 2),
      () => breach(w, b, 8),
      function* () {
        const h = new Hazards(w, w.bossScript);
        h.also(h.bolts(6, { gap: 0.6 }));
        yield* pinwheel(w, b, 4.2, 5);
      },
    ]);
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
