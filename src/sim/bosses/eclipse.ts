import { FIRE } from '@/content/enemies';
import { angleDelta, clamp, damp, easeInOutCubic, easeOutCubic, lerp, TAU } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { BOSS_SIZE } from '../config';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, roomySide } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';
import { angleTo, snipe, sunrise } from './moves';

/**
 * ECLIPSE: the machine that holds the shell around the sun closed.
 * Phase 1: six shutters cover the core. Every one of them is a gun, so each one that is gone makes the rays rarer.
 * Phase 2: the core is open and fires everything it has. Phase 3: it pulls the ship towards itself, and the light
 * that it holds burns everywhere but in its shadow. Phase 4: last stand, two attacks at a time.
 */
const HOME_Z = -32;
const SHUTTERS = 6;
const SHUTTER_RADIUS = 6.6 * BOSS_SIZE.eclipse;

const shutters = (b: Boss): BossPart[] => b.parts.filter((p) => p.key.startsWith('shutter'));
const liveShutters = (b: Boss): BossPart[] => shutters(b).filter((p) => p.state === 'open');

const place = (b: Boss): void => {
  placeParts(b);
  shutters(b).forEach((s, i) => {
    const a = b.spin + (i / SHUTTERS) * TAU;
    const reach = SHUTTER_RADIUS + b.open * 2.2;
    s.x = b.x + Math.sin(a) * reach;
    s.z = b.z + Math.cos(a) * reach;
    s.angle = a;
  });
};

/** Petal-shaped waves: rings whose speed changes with the angle. */
function* flower(w: World, b: Boss, petals: number, rounds: number): Script {
  yield* chargeUp([...liveShutters(b), part(b, 'core')], rest(w, 0.5));
  for (let k = 0; k < rounds; k++) {
    const n = 36;
    const twist = k * 0.13 * (k % 2 === 0 ? 1 : -1);
    for (let i = 0; i < n; i++) {
      const h = (i / n) * TAU + twist;
      const wave = 0.5 + 0.5 * Math.cos(h * petals + k);
      w.shootHostile('orb', b.x, b.z, h, 8 + wave * 5.5, FIRE.light);
    }
    w.emit({ t: 'enemyFire', kind: 'orb', x: b.x, z: b.z, size: 2 });
    yield rest(w, 0.8);
  }
}

function* shutterGuns(w: World, b: Boss, time: number): Script {
  const steps = Math.round(time / 0.2);
  for (let i = 0; i < steps; i++) {
    const list = liveShutters(b);
    if (list.length === 0) return;
    const s = list[i % list.length]!;
    s.charge = 1;
    fan(w, s.x, s.z, w.aim(s.x, s.z, i % 2 === 0 ? 0 : 0.3), 3, 0.34, 16);
    yield 0.2;
    s.charge = 0;
  }
}

/** Marks lanes with thin lines, then burns all of them except one. */
function* flares(w: World, b: Boss, waves: number): Script {
  const lanes = 7;
  const warm = rest(w, 1.35);
  for (let k = 0; k < waves; k++) {
    const mine = clamp(Math.floor(((w.player.x + 19) / 38) * lanes), 0, lanes - 1);
    // The safe lane is close to the player, but never the one they are in.
    const safe = clamp(mine + w.rng.pick([-2, -1, 1, 2]), 0, lanes - 1);
    for (let i = 0; i < lanes; i++) {
      if (i === safe || (safe === mine && i === (mine + 1) % lanes)) continue;
      w.spawnBeam({
        x: -19 + ((i + 0.5) / lanes) * 38,
        z: -60,
        heading: Math.PI,
        width: 4.1,
        warm,
        live: 0.5,
        dmg: FIRE.beam,
      });
    }
    yield warm * 0.55;
    fan(w, b.x, b.z, w.aim(b.x, b.z, 0.2), 5, 0.8, 13);
    yield warm * 0.45 + 0.4;
  }
}

const LANES = 7;
const LANE = 38 / LANES;

/**
 * Totality: the light burns everywhere, only the shadow is safe. With every beat the shadow moves on by one lane, and
 * whoever wants to live goes with it. The next lines show up while the last ones burn.
 */
function* totality(w: World, b: Boss, beats: number): Script {
  const core = part(b, 'core');
  let shadow = clamp(Math.floor((w.player.x + 19) / LANE), 0, LANES - 1);
  let dir: number = roomySide(w);
  try {
    for (let k = 0; k < beats; k++) {
      // The first beat is only there to understand it: the shadow falls right onto the ship.
      if (k > 0) {
        if (shadow + dir < 0 || shadow + dir > LANES - 1 || w.rng.chance(0.25)) dir = -dir;
        shadow = clamp(shadow + dir, 0, LANES - 1);
      }
      const warm = rest(w, 1.12);
      core.charge = 1;
      for (let i = 0; i < LANES; i++) {
        if (i === shadow) continue;
        w.spawnBeam({ x: (i + 0.5) * LANE - 19, z: -60, heading: Math.PI, width: 4.1, warm, live: 0.3 });
      }
      yield warm * 0.5;
      fan(w, b.x, b.z, w.aim(b.x, b.z), 3, 0.5, 15);
      yield warm * 0.5;
    }
    yield 0.4;
  } finally {
    core.charge = 0;
  }
}

/** Every shutter that is left turns into a ray. The ring puts the ship between two of them, then it turns. */
function* rays(w: World, b: Boss, time: number): Script {
  const list = liveShutters(b);
  const warm = rest(w, 1.3);
  const step = TAU / SHUTTERS;
  const goal = angleTo(b, w.player.x, w.player.z) + step / 2;
  const dir = roomySide(w);
  b.vars.still = 1;
  b.vars.lock = b.spin + angleDelta(b.spin * SHUTTERS, goal * SHUTTERS) / SHUTTERS;
  for (const s of list) {
    w.spawnBeam({
      x: s.x,
      z: s.z,
      heading: s.angle + Math.PI,
      width: 1.2,
      warm,
      live: time,
      dmg: FIRE.beam,
      follow: (beam) => {
        if (b.state !== 'fight' || s.state !== 'open') return false;
        s.charge = 1;
        beam.x = s.x;
        beam.z = s.z;
        beam.heading = s.angle + Math.PI;
        return true;
      },
    });
  }
  try {
    yield warm;
    b.vars.lock = NaN;
    b.vars.turn = dir * 0.36;
    for (let i = 0; i < Math.floor(time / 0.58) && liveShutters(b).length > 0; i++) {
      fan(w, b.x, b.z, w.aim(b.x, b.z), 5, 0.8, 14);
      yield 0.58;
    }
  } finally {
    b.vars.still = 0;
    b.vars.lock = NaN;
    b.vars.turn = 0;
    for (const s of list) s.charge = 0;
  }
}

function* spirals(w: World, b: Boss, arms: number, time: number, speed: number): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], rest(w, 0.5));
  const steps = Math.round(time / 0.08);
  let h = w.rng.range(0, TAU);
  try {
    for (let i = 0; i < steps; i++) {
      core.charge = 0.8;
      const turn = Math.sin(i * 0.035) * 0.26;
      h += turn;
      for (let a = 0; a < arms; a++) w.shootHostile('orb', b.x, b.z, h + (a / arms) * TAU, speed, FIRE.light);
      if (i % 4 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: b.x, z: b.z, size: 1 });
      yield 0.08;
    }
  } finally {
    core.charge = 0;
  }
}

/** Pulls the ship in while rings with one gap close the way out. */
function* horizon(w: World, b: Boss, rings: number): Script {
  const core = part(b, 'core');
  yield* chargeUp([core], rest(w, 0.8));
  b.vars.pull = 1;
  let gap = w.aim(b.x, b.z);
  try {
    for (let i = 0; i < rings; i++) {
      gap += w.rng.range(-0.5, 0.5);
      ring(w, b.x, b.z, 38, 12, i * 0.09, { gap: 0.62, gapAt: gap });
      if (i % 2 === 1) fan(w, b.x, b.z, w.aim(b.x, b.z), 2, 0.12, 17, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
      yield rest(w, 0.62);
    }
  } finally {
    b.vars.pull = 0;
  }
}

/** Fans that get faster and lead the target. */
function* volley(w: World, b: Boss, count: number, shots: number): Script {
  for (let i = 0; i < count; i++) {
    fan(w, b.x, b.z, w.aim(b.x, b.z, 0.15), shots - (i % 2), 1.9, 14 + i * 1.3);
    yield rest(w, 0.4);
  }
}

export const eclipse: BossDef = {
  id: 'eclipse',
  score: 40000,

  create(w, b) {
    b.r = 9;
    addPart(w, b, 'core', 0, 0, 3, 9600, { state: 'armored' });
    for (let i = 0; i < SHUTTERS; i++) addPart(w, b, `shutter${i}`, 0, 0, 2.2, 700);
    b.vars = { pull: 0, tx: 0, tz: HOME_Z, rate: 0.9, turn: 0, spin: 0.34, lock: NaN, still: 0 };
  },

  intro(_w, b, t) {
    // Slides in front of the sun like the shadow it is named after.
    const k = easeInOutCubic(t);
    b.x = lerp(30, 0, easeOutCubic(t));
    b.y = lerp(-8, 0, k);
    b.z = lerp(-120, HOME_Z, easeOutCubic(t));
    b.spin = lerp(3, 0, easeOutCubic(t));
    b.bank = (1 - k) * -0.4;
    place(b);
  },

  update(w, b, dt) {
    const core = part(b, 'core');
    if (Number.isNaN(b.vars.lock)) {
      const turn = b.vars.turn! || (0.34 + b.rage * 0.7) * (b.phase % 2 === 0 ? -1 : 1);
      b.vars.spin = damp(b.vars.spin!, turn, 3, dt);
      b.spin += b.vars.spin! * dt;
    } else {
      b.spin = damp(b.spin, b.vars.lock!, 6, dt);
      b.vars.spin = 0;
    }
    const reach = b.phase >= 3 ? 8 : 4.5;
    if (b.vars.still! > 0) b.vars.tx = b.x;
    else b.vars.tx = Math.sin(b.age * (b.phase >= 3 ? 0.5 : 0.32)) * reach;
    b.x = damp(b.x, b.vars.tx!, b.vars.rate!, dt);
    b.z = damp(b.z, b.vars.tz! + Math.sin(b.age * 0.47) * 1.8, b.vars.rate!, dt);
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, 0, 2, dt);
    b.open = damp(b.open, b.phase >= 2 ? 1 : 0, 1.8, dt);
    b.rage = damp(b.rage, b.phase >= 4 ? 1 : b.phase >= 3 ? 0.6 : b.phase >= 2 ? 0.25 : 0, 2, dt);
    place(b);

    if (b.phase === 2 && core.hp < core.maxHp * 0.62) setBossPhase(w, b, 3);
    if (b.phase === 3 && core.hp < core.maxHp * 0.22) setBossPhase(w, b, 4);

    const p = w.player;
    if (b.vars.pull! > 0 && p.alive && p.dashT <= 0) {
      const dx = b.x - p.x;
      const dz = b.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      p.x += (dx / d) * 6.5 * dt;
      p.z += (dz / d) * 6.5 * dt;
    }
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    const eye = (time: number, pause = 0.8): Script =>
      snipe(w, b, () => part(b, 'core'), { time, pause, shots: 3, speed: 20, kind: 'needle' });
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      function* () {
        h.also(shutterGuns(w, b, 1.6));
        yield* flower(w, b, 5, 3);
      },
      () => shutterGuns(w, b, 2.8),
      () => rays(w, b, 2.9),
      () => flares(w, b, 2),
    ]);
    yield 0.7;
    yield* deck(w, () => b.phase === 2, [
      function* () {
        h.also(eye(3.2));
        yield* spirals(w, b, 4, 2.8, 11);
      },
      () => flares(w, b, 2),
      function* () {
        h.also(eye(2.6));
        yield* flower(w, b, 6, 3);
      },
      function* () {
        h.also(eye(4.6, 1));
        yield* sunrise(w, b, part(b, 'core'), 5, 4);
      },
      function* () {
        h.also(h.sweep({ mirror: w.rng.chance(0.5) }));
        yield* volley(w, b, 6, 7);
      },
    ]);
    yield* deck(w, () => b.phase === 3, [
      () => horizon(w, b, 7),
      () => totality(w, b, 6),
      function* () {
        h.also(eye(3));
        yield* spirals(w, b, 5, 2.6, 11.5);
      },
      function* () {
        h.also(eye(4.6, 0.9));
        yield* sunrise(w, b, part(b, 'core'), 6, 4);
      },
      function* () {
        h.also(h.bolts(6, { gap: 0.5 }));
        yield* volley(w, b, 7, 11);
      },
      () => flares(w, b, 3),
    ]);
    // Last stand: two things at a time.
    yield 0.8;
    yield* deck(w, () => b.state === 'fight', [
      function* () {
        h.also(h.sweep({ mirror: w.rng.chance(0.5) }));
        yield* spirals(w, b, 6, 3.4, 9.5);
      },
      () => horizon(w, b, 8),
      () => totality(w, b, 8),
      function* () {
        yield* flares(w, b, 2);
        h.also(eye(2));
        yield* flower(w, b, 7, 2);
      },
      function* () {
        h.also(eye(5, 0.75));
        yield* sunrise(w, b, part(b, 'core'), 7, 4.4);
      },
      function* () {
        h.also(h.bolts(7, { gap: 0.5 }));
        yield* flower(w, b, 5, 3);
      },
    ]);
  },

  onPartDown(w, b, p) {
    if (!p.key.startsWith('shutter') || liveShutters(b).length > 0) return;
    part(b, 'core').state = 'open';
    setBossPhase(w, b, 2);
  },
};
