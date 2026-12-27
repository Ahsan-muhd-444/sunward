import { FIRE } from '@/content/enemies';
import { angleDelta, clamp, damp, easeOutCubic, lerp, TAU, turnTowards } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, setBossPhase, type BossDef } from '../bossKit';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, holes, rest, ring, single, towards } from '../patterns';
import type { Boss, BossPart } from '../types';
import type { World } from '../world';

/**
 * THE TWINS: Ash and Ember, two fast fighters that cover each other.
 * They have separate health. When one falls, the other one stops holding back.
 */
type Twin = 'ash' | 'ember';
const TWINS: readonly Twin[] = ['ash', 'ember'];

/** Each twin has its own target point, speed and facing, stored under its name. */
const goTo = (b: Boss, who: Twin, x: number, z: number, rate = 2.4): void => {
  b.vars[`${who}X`] = x;
  b.vars[`${who}Z`] = z;
  b.vars[`${who}Rate`] = rate;
};
const face = (b: Boss, who: Twin, heading: number): void => {
  b.vars[`${who}Face`] = heading;
};
const alive = (b: Boss): Twin[] => TWINS.filter((k) => part(b, k).state === 'open');
const sideOf = (who: Twin): number => (who === 'ash' ? -1 : 1);

function* crossfire(w: World, b: Boss): Script {
  for (let round = 0; round < 3; round++) {
    for (const who of alive(b)) goTo(b, who, sideOf(who) * w.rng.range(6, 15), w.rng.range(-36, -24), 3.4);
    yield rest(w, 0.5);
    for (let i = 0; i < 5; i++) {
      for (const who of alive(b)) {
        const p = part(b, who);
        // Ash fires at the ship, Ember at the place where it is going.
        fan(w, p.x, p.z + 2.6, w.aim(p.x, p.z, who === 'ash' ? 0 : 0.35), 2, 0.2, 19);
      }
      yield 0.14;
    }
  }
}

/** The beams of both are the blades. The lane between them swings from one side to the other and back. */
function* scissors(w: World, b: Boss): Script {
  const list = alive(b);
  for (const who of list) goTo(b, who, sideOf(who) * 17, who === 'ash' ? -34 : -27, 3.6);
  yield rest(w, 0.8);
  const start = b.age;
  const warm = rest(w, 1);
  const live = 2.8;
  const side = w.player.x > 0 ? 1 : -1;
  for (const who of list) {
    const p = part(b, who);
    const angle = (t: number): number => towards(p, side * 9 * Math.cos(t * Math.PI * 1.5) + sideOf(who) * 5.5);
    face(b, who, angle(0));
    w.spawnBeam({
      x: p.x,
      z: p.z,
      heading: angle(0),
      width: 0.9,
      warm,
      live,
      dmg: FIRE.beam,
      follow: (beam) => {
        if (b.state !== 'fight' || p.state !== 'open') return false;
        const h = angle(clamp((b.age - start - warm) / live, 0, 1));
        face(b, who, h);
        beam.heading = h;
        beam.x = p.x - Math.sin(h) * 4.4;
        beam.z = p.z - Math.cos(h) * 4.4;
        return true;
      },
    });
  }
  try {
    yield* chargeUp(
      list.map((k) => part(b, k)),
      warm,
    );
    for (let i = 0; i < 5; i++) {
      for (const who of alive(b)) {
        const p = part(b, who);
        fan(w, p.x, p.z, w.aim(p.x, p.z), 3, 0.5, 14);
      }
      yield live / 5;
    }
  } finally {
    for (const who of TWINS) face(b, who, NaN);
  }
}

/** Rushes through the arena and leaves shards behind on both sides. */
function* rush(w: World, b: Boss, who: Twin, x: number): Script {
  const p = part(b, who);
  goTo(b, who, x, -36, 4);
  try {
    yield rest(w, 0.5);
    face(b, who, Math.PI);
    b.vars[`${who}Trail`] = 1;
    yield* chargeUp([p], rest(w, 0.45));
    if (p.state !== 'open') return;
    w.emit({ t: 'dartRush', x: p.x, z: p.z });
    goTo(b, who, p.x, 1, 5.4);
    for (let i = 0; i < 6; i++) {
      yield 0.08;
      if (p.state !== 'open') return;
      single(w, p.x, p.z, Math.PI / 2, 8.5, { kind: 'shard', dmg: FIRE.light });
      single(w, p.x, p.z, -Math.PI / 2, 8.5, { kind: 'shard', dmg: FIRE.light });
    }
    yield 0.15;
  } finally {
    b.vars[`${who}Trail`] = 0;
    face(b, who, NaN);
    goTo(b, who, sideOf(who) * 10, -30, 2.4);
  }
}

/** One after the other they rush through the place where the ship is, then both at once. */
function* joust(w: World, b: Boss): Script {
  const { player } = w;
  for (const who of alive(b)) yield* rush(w, b, who, clamp(player.x, -15, 15));
  if (alive(b).length === 2) {
    const x = clamp(player.x, -11, 11);
    w.bossScript.start(rush(w, b, 'ash', x - 5.5), 'side');
    yield* rush(w, b, 'ember', x + 5.5);
  } else if (alive(b).length === 1) {
    yield* rush(w, b, alive(b)[0]!, clamp(player.x, -15, 15));
  }
}

/** They fly along the top edge and drop a row of shots. Only one hole is left, and it moves. */
function* net(w: World, b: Boss, rows: number): Script {
  const steps = 14;
  for (const [k, hole] of holes(w, rows).entries()) {
    const inwards = k % 2 === 0;
    for (let i = 0; i <= steps; i++) {
      const list = alive(b);
      for (const who of list) {
        const t = inwards ? i / steps : 1 - i / steps;
        const x = list.length === 2 ? sideOf(who) * lerp(21, 0.75, t) : lerp(-21, 21, t);
        goTo(b, who, x, -33, 15);
        // A lone twin has the whole way to itself and needs two shots for every step.
        const near = list.length === 2 ? [0] : [-0.75, 0.75];
        for (const dx of near) {
          if (Math.abs(x + dx - hole) < 3.6) continue;
          w.shootHostile('shard', x + dx, -31, Math.PI, 12, FIRE.light);
        }
      }
      if (i % 4 === 0) w.emit({ t: 'enemyFire', kind: 'shard', x: b.x, z: -31, size: 1 });
      yield 0.04;
    }
    yield rest(w, 0.35);
  }
  for (const who of alive(b)) goTo(b, who, sideOf(who) * 10, -30);
}

/** They circle a shared point while firing spirals. */
function* carousel(w: World, b: Boss, time: number, arms: number): Script {
  const list = alive(b);
  const steps = Math.round(time / 0.1);
  const dir = w.rng.sign();
  for (let i = 0; i < steps; i++) {
    const a = i * 0.1 * 1.7 * dir;
    list.forEach((who, k) => {
      const p = part(b, who);
      if (p.state !== 'open') return;
      const angle = a + k * Math.PI;
      goTo(b, who, Math.sin(angle) * 9, -28 + Math.cos(angle) * 7, 6);
      const h = angle * 2.2 + k;
      for (let n = 0; n < arms; n++) w.shootHostile('orb', p.x, p.z, h + (n / arms) * TAU, 11.5, FIRE.light);
      if (i % 3 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: p.x, z: p.z, size: 0.8 });
      // The spirals look nice from one safe place. These make sure that nobody stays there.
      if (i % 9 === 4 + k * 4) single(w, p.x, p.z, w.aim(p.x, p.z), 15, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    });
    yield 0.1;
  }
}

/** Only the survivor does this. */
function* fury(w: World, b: Boss): Script {
  const who = alive(b)[0];
  if (!who) return;
  const p = part(b, who);
  goTo(b, who, 0, -30, 3);
  yield* chargeUp([p], rest(w, 0.7));
  for (let i = 0; i < 6; i++) {
    ring(w, p.x, p.z, 22, 12.5, i * 0.16, { gap: 0.5, gapAt: w.aim(p.x, p.z) + w.rng.range(-0.6, 0.6) });
    goTo(b, who, w.rng.range(-12, 12), w.rng.range(-34, -26), 3.4);
    yield 0.42;
    fan(w, p.x, p.z, w.aim(p.x, p.z, 0.2), 3, 0.3, 20);
    yield 0.18;
  }
}

const moveTwin = (w: World, b: Boss, who: Twin, dt: number): void => {
  const p: BossPart = part(b, who);
  const bob = b.age * 1.6 + (who === 'ash' ? 0 : 2);
  const tx = b.vars[`${who}X`]! + Math.sin(bob) * 0.8;
  const tz = b.vars[`${who}Z`]! + Math.cos(bob * 0.8) * 0.6;
  const rate = b.vars[`${who}Rate`]!;
  p.x = damp(p.x, tx, rate, dt);
  p.z = damp(p.z, tz, rate, dt);
  p.y = 0;
  const vx = (p.x - p.px) / dt;
  const wanted = b.vars[`${who}Face`]!;
  const h = Number.isNaN(wanted) ? w.aim(p.x, p.z) : wanted;
  p.angle = turnTowards(p.angle, p.angle + angleDelta(p.angle, h), 5.5 * dt);
  b.vars[`${who}Bank`] = damp(b.vars[`${who}Bank`]!, clamp(-vx * 0.045, -1, 1), 6, dt);
};

export const twins: BossDef = {
  id: 'twins',
  score: 20000,

  create(w, b) {
    b.r = 3;
    addPart(w, b, 'ash', -10, 0, 1.9, 4400);
    addPart(w, b, 'ember', 10, 0, 1.9, 4400);
    b.vars = {};
    for (const who of TWINS) {
      goTo(b, who, sideOf(who) * 10, -30);
      face(b, who, NaN);
      b.vars[`${who}Bank`] = 0;
      b.vars[`${who}Trail`] = 0;
      part(b, who).angle = Math.PI;
    }
  },

  intro(_w, b, t) {
    // They cross in front of the player, one from each side, then turn together.
    const k = easeOutCubic(t);
    for (const who of TWINS) {
      const p = part(b, who);
      const s = sideOf(who);
      const a = lerp(-2.7, 0, k);
      p.x = s * (10 * k + Math.sin(a) * 30 * (1 - k));
      p.y = lerp(who === 'ash' ? 22 : -22, 0, k);
      p.z = lerp(-104, -30, k) + Math.sin(k * Math.PI) * 22;
      p.angle = Math.PI + s * (1 - k) * 1.4;
      b.vars[`${who}Bank`] = s * (1 - k) * 1.5;
    }
    b.x = 0;
    b.y = 0;
    b.z = -30;
  },

  update(w, b, dt) {
    for (const who of TWINS) if (part(b, who).state === 'open') moveTwin(w, b, who, dt);
    const left = alive(b);
    if (left.length === 1) {
      const p = part(b, left[0]!);
      b.x = p.x;
      b.z = p.z;
    } else if (left.length === 2) {
      b.x = (part(b, 'ash').x + part(b, 'ember').x) / 2;
      b.z = (part(b, 'ash').z + part(b, 'ember').z) / 2;
    }
    b.rage = damp(b.rage, b.phase >= 2 ? 1 : 0, 2, dt);
  },

  *attack(w, b) {
    yield 0.3;
    yield* deck(w, () => b.phase === 1, [
      () => crossfire(w, b),
      () => scissors(w, b),
      () => joust(w, b),
      () => net(w, b, 4),
      () => carousel(w, b, 3, 2),
    ]);
    yield 0.6;
    const h = new Hazards(w, w.bossScript);
    yield* deck(w, () => b.state === 'fight', [
      () => fury(w, b),
      () => joust(w, b),
      () => net(w, b, 5),
      function* () {
        h.also(h.comets(4, { gap: 0.7, sides: true }));
        yield* scissors(w, b);
        yield* crossfire(w, b);
      },
      function* () {
        h.also(h.comets(3, { gap: 0.9, sides: true }));
        yield* carousel(w, b, 3.4, 3);
      },
    ]);
  },

  onPartDown(w, b) {
    if (alive(b).length === 1) {
      const survivor = part(b, alive(b)[0]!);
      survivor.hp = Math.max(survivor.hp, survivor.maxHp * 0.45);
      setBossPhase(w, b, 2);
    }
  },
};
