import { FIRE } from '@/content/enemies';
import { angleDelta, damp, easeInOutCubic, easeOutCubic, lerp, TAU } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { BOSS_SIZE } from '../config';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, towards } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';
import { hunt, snipe, waves } from './moves';

/**
 * PHAROS: a lighthouse that nobody has told that there are no ships any more. It looks for one, and it burns what it finds.
 * Phase 1: three lenses turn around the lamp and keep it safe. Phase 2: the lamp is open. Phase 3: everything on the beat.
 */
const HOME_Z = -33;
const RING_RADIUS = 5.8 * BOSS_SIZE.pharos;

const lenses = (b: Boss): BossPart[] => b.parts.filter((p) => p.key !== 'lamp');
const liveLenses = (b: Boss): BossPart[] => lenses(b).filter((p) => p.state === 'open');

const place = (b: Boss): void => {
  placeParts(b);
  // Where the lamp looks: 0 is straight down, right is positive.
  part(b, 'lamp').angle = b.vars.look!;
  lenses(b).forEach((s, i) => {
    const a = b.spin + (i / 3) * TAU;
    s.x = b.x + Math.sin(a) * RING_RADIUS;
    s.z = b.z + Math.cos(a) * RING_RADIUS;
    s.angle = a;
  });
};

/** The lamp turns after the ship and burns what it finds, `times` in a row. Rings from around it close the way. */
function* search(w: World, b: Boss, times: number): Script {
  const lamp = part(b, 'lamp');
  b.vars.still = 1;
  try {
    for (let k = 0; k < times; k++) {
      lamp.charge = 1;
      const h = new Hazards(w, w.bossScript);
      h.also(
        (function* (): Script {
          yield rest(w, 0.7);
          const from = liveLenses(b)[k % Math.max(1, liveLenses(b).length)] ?? lamp;
          ring(w, from.x, from.z, 16, 11.5, w.rng.next(), { dmg: FIRE.light });
        })(),
      );
      yield* hunt(w, b, {
        from: Math.PI + b.vars.look!,
        look: (heading) => (b.vars.look = angleDelta(Math.PI, heading)),
      });
    }
  } finally {
    b.vars.still = 0;
    lamp.charge = 0;
  }
}

/** The places that the rays of one beat go to are this far apart at the height of the ship. */
const RAY_GAP = 4.7;

/**
 * Light through the lenses, as regular as a clock. One ray always goes through the ship, and the next ones show up
 * when the last ones burn. Every lens bends every third ray, so a broken one leaves room.
 */
function* clockwork(w: World, b: Boss, beats: number): Script {
  const lamp = part(b, 'lamp');
  try {
    for (let k = 0; k < beats; k++) {
      const list = liveLenses(b);
      if (list.length === 0) return;
      const warm = rest(w, 1.12);
      const all = lenses(b);
      // The ray through the ship needs a lens that is still there.
      const shift = all.indexOf(list[k % list.length]!);
      const aim = w.player.x;
      for (let i = -4; i <= 4; i++) {
        const lens = all[(i + 9 + shift) % 3]!;
        if (lens.state !== 'open') continue;
        const x = aim + i * RAY_GAP;
        w.spawnBeam({
          x: lens.x,
          z: lens.z,
          heading: towards(lens, x),
          width: 1.15,
          warm,
          live: 0.32,
          follow: (ray) => {
            if (b.state !== 'fight' || lens.state !== 'open') return false;
            ray.x = lens.x;
            ray.z = lens.z;
            ray.heading = towards(lens, x);
            return true;
          },
        });
      }
      lamp.charge = 0.4;
      for (const s of list) s.charge = 1;
      yield warm * 0.45;
      // Whoever has found the gap between two rays has company there.
      fan(w, b.x, b.z, w.aim(b.x, b.z), 2, 0.05, 20, { kind: 'needle' });
      yield warm * 0.55;
    }
    yield 0.35;
  } finally {
    lamp.charge = 0;
    for (const s of lenses(b)) s.charge = 0;
  }
}

/** Rings from one lens after the other. Where they cross, it gets narrow. */
function* bells(w: World, b: Boss, rounds: number): Script {
  yield* chargeUp(liveLenses(b), rest(w, 0.4));
  for (let i = 0; i < rounds * 3; i++) {
    const s = lenses(b)[i % 3]!;
    if (s.state === 'open') ring(w, s.x, s.z, 26, 11.5, i * 0.4, { dmg: FIRE.light });
    if (i % 3 !== 0) fan(w, b.x, b.z, w.aim(b.x, b.z, (i % 2) * 0.2), 3, 0.2, 21, { kind: 'needle' });
    yield rest(w, 0.42);
  }
}

/** Needles that start apart and meet where the ship is. */
function* focus(w: World, b: Boss, rounds: number): Script {
  yield* chargeUp(liveLenses(b), rest(w, 0.4));
  for (let k = 0; k < rounds; k++) {
    for (const s of liveLenses(b)) {
      fan(w, s.x, s.z, w.aim(s.x, s.z, 0.14), 4, 0.24, 22, { kind: 'needle' });
      yield 0.1;
    }
    yield rest(w, 0.42);
  }
}

/** Two bright arms on both sides of the open lamp that turn like the light of a lighthouse. */
function* lighthouse(w: World, b: Boss, time: number, speed: number): Script {
  const lamp = part(b, 'lamp');
  yield* chargeUp([lamp], rest(w, 0.5));
  const dir = w.rng.sign();
  const gap = 0.075;
  b.vars.turn = dir * speed;
  try {
    for (let i = 0; i < Math.round(time / gap); i++) {
      lamp.charge = 0.9;
      for (const side of [0, Math.PI])
        for (const off of [-0.09, 0, 0.09])
          w.shootHostile('orb', b.x, b.z, Math.PI + b.vars.look! + side + off, 13 + off * 12, FIRE.light);
      if (i % 4 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: b.x, z: b.z, size: 1.2 });
      yield gap;
    }
  } finally {
    b.vars.turn = 0;
    lamp.charge = 0;
  }
}

export const pharos: BossDef = {
  id: 'pharos',
  score: 56000,

  create(w, b) {
    b.r = 8;
    addPart(w, b, 'lamp', 0, 0, 3, 7900, { state: 'armored' });
    for (let i = 0; i < 3; i++) addPart(w, b, `lens${i}`, 0, 0, 1.9, 1350);
    b.vars = { look: 0, spin: 0.5, still: 0, turn: 0 };
  },

  intro(_w, b, t) {
    // Rises out of the deep while its light goes round and round.
    const k = easeOutCubic(t);
    b.x = lerp(-16, 0, k);
    b.y = lerp(-46, 0, k);
    b.z = lerp(-74, HOME_Z, k);
    b.spin = lerp(-7, 0, k);
    b.vars.look = lerp(-TAU * 2, 0, easeInOutCubic(t));
    b.bank = (1 - easeInOutCubic(t)) * -0.3;
    place(b);
  },

  update(w, b, dt) {
    const lamp = part(b, 'lamp');
    b.spin += b.vars.spin! * dt;
    if (b.vars.turn !== 0) b.vars.look = angleDelta(0, b.vars.look! + b.vars.turn! * dt);
    // While nothing burns, the light goes back and forth and looks for somebody.
    else if (b.vars.still! < 1) b.vars.look = damp(b.vars.look!, Math.sin(b.age * 0.9) * 0.5, 2.5, dt);
    if (b.vars.still! < 1) b.x = damp(b.x, Math.sin(b.age * 0.27) * 4, 1.2, dt);
    b.z = damp(b.z, HOME_Z + Math.sin(b.age * 0.46) * 1.5, 1.2, dt);
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, 0, 2, dt);
    b.open = damp(b.open, lamp.state === 'open' ? 1 : 0, 2.6, dt);
    b.rage = damp(b.rage, b.phase >= 3 ? 1 : 0, 2, dt);
    place(b);
    if (b.phase === 2 && lamp.hp < lamp.maxHp * 0.5) setBossPhase(w, b, 3);
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    const lamp = part(b, 'lamp');
    const glints = (time: number, pause = 0.8): Script =>
      snipe(w, b, () => lamp, { time, pause, shots: 3, speed: 21, kind: 'needle' });
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      () => search(w, b, 3),
      () => clockwork(w, b, 5),
      () => bells(w, b, 3),
      () => focus(w, b, 3),
    ]);
    // All lenses are gone: the lamp is open.
    yield 0.35;
    yield* deck(w, () => b.phase === 2, [
      function* () {
        h.also(glints(4));
        yield* lighthouse(w, b, 3.6, 2.1);
      },
      () => search(w, b, 3),
      function* () {
        h.also(glints(3.4, 1));
        yield* waves(w, lamp, 5);
      },
      function* () {
        h.also(h.beat(5));
        for (let i = 0; i < 5; i++) {
          yield rest(w, 1);
          fan(w, b.x, b.z, w.aim(b.x, b.z), 5, 0.8, 14);
        }
      },
      function* () {
        h.also(h.sweep({ mirror: w.rng.chance(0.5) }));
        yield* waves(w, lamp, 4, { room: 7 });
      },
    ]);
    // Everything on the beat, and the beat gets faster.
    yield 0.6;
    yield* deck(w, () => b.state === 'fight', [
      function* () {
        h.also(h.beat(8, { rush: 0.62 }));
        for (let i = 0; i < 6; i++) {
          yield rest(w, 0.95);
          ring(w, b.x, b.z, 24, 11.5, i * 0.13, { dmg: FIRE.light });
          fan(w, b.x, b.z, w.aim(b.x, b.z, 0.15), 3, 0.1, 21, { kind: 'needle' });
        }
      },
      function* () {
        h.also(glints(4.6, 0.7));
        yield* lighthouse(w, b, 4.2, 2.6);
      },
      function* () {
        h.also(waves(w, lamp, 5, { room: 7.5, pause: 0.95 }));
        yield* search(w, b, 3);
      },
      function* () {
        h.also(h.sweep({ mirror: w.rng.chance(0.5) }));
        h.also(glints(3.4));
        yield* lighthouse(w, b, 3, 2.1);
      },
      function* () {
        h.also(glints(3.8, 0.9));
        yield* waves(w, lamp, 7, { pause: 0.56, speed: 13 });
      },
    ]);
  },

  onPartDown(w, b, p) {
    if (p.key === 'lamp' || liveLenses(b).length > 0) return;
    part(b, 'lamp').state = 'open';
    setBossPhase(w, b, 2);
  },
};
