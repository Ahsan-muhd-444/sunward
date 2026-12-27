import { angleDelta, clamp, damp, easeOutCubic, lerp, turnTowards } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, setBossPhase, type BossDef } from '../bossKit';
import { chargeUp, fan, ring, single } from '../patterns';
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
    for (const who of alive(b)) goTo(b, who, sideOf(who) * w.rng.range(6, 15), w.rng.range(-36, -24));
    yield 0.75;
    for (let i = 0; i < 4; i++) {
      for (const who of alive(b)) {
        const p = part(b, who);
        fan(w, p.x, p.z + 2.6, w.aim(p.x, p.z, 0.15), 2, 0.2, 18.5);
      }
      yield 0.15;
    }
  }
}

/** Both move to the sides and sweep their beams across, one high and one low. */
function* scissors(w: World, b: Boss): Script {
  const list = alive(b);
  for (const who of list) goTo(b, who, sideOf(who) * 17, who === 'ash' ? -34 : -27, 3);
  yield 0.9;
  const start = b.age;
  const live = 2.3;
  for (const who of list) {
    const p = part(b, who);
    const s = sideOf(who);
    const angle = (t: number): number => Math.PI + s * lerp(0.15, -0.95, t);
    face(b, who, angle(0));
    w.spawnBeam({
      x: p.x,
      z: p.z,
      heading: angle(0),
      width: 0.9,
      warm: 0.95,
      live,
      dmg: 30,
      follow: (beam) => {
        if (b.state !== 'fight' || p.state !== 'open') return false;
        const h = angle(clamp((b.age - start - 0.95) / live, 0, 1));
        face(b, who, h);
        beam.heading = h;
        beam.x = p.x - Math.sin(h) * 4.4;
        beam.z = p.z - Math.cos(h) * 4.4;
        return true;
      },
    });
  }
  yield* chargeUp(
    list.map((k) => part(b, k)),
    0.95,
  );
  yield live + 0.3;
  for (const who of TWINS) face(b, who, NaN);
}

/** One after the other they rush through the player's position. */
function* joust(w: World, b: Boss): Script {
  for (const who of alive(b)) {
    const p = part(b, who);
    goTo(b, who, clamp(w.player.x, -15, 15), -36, 3.4);
    yield 0.6;
    face(b, who, Math.PI);
    b.vars[`${who}Trail`] = 1;
    yield* chargeUp([p], 0.5);
    if (p.state !== 'open') continue;
    w.emit({ t: 'dartRush', x: p.x, z: p.z });
    goTo(b, who, p.x, 1, 5.2);
    for (let i = 0; i < 5; i++) {
      yield 0.09;
      if (p.state !== 'open') break;
      single(w, p.x, p.z, Math.PI / 2, 8, { kind: 'shard', dmg: 13 });
      single(w, p.x, p.z, -Math.PI / 2, 8, { kind: 'shard', dmg: 13 });
    }
    yield 0.25;
    b.vars[`${who}Trail`] = 0;
    face(b, who, NaN);
    goTo(b, who, sideOf(who) * 10, -30, 2);
    yield 0.35;
  }
  yield 0.5;
}

/** They circle a shared point while firing spirals. */
function* carousel(w: World, b: Boss, time: number): Script {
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
      w.shootHostile('orb', p.x, p.z, h, 11, 14);
      w.shootHostile('orb', p.x, p.z, h + Math.PI, 11, 14);
      if (i % 3 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x: p.x, z: p.z, size: 0.8 });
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
  yield* chargeUp([p], 0.8);
  for (let i = 0; i < 5; i++) {
    ring(w, p.x, p.z, 20, 12, i * 0.16, { gap: 0.55, gapAt: w.aim(p.x, p.z) + w.rng.range(-0.6, 0.6) });
    goTo(b, who, w.rng.range(-12, 12), w.rng.range(-34, -26), 3);
    yield 0.5;
    fan(w, p.x, p.z, w.aim(p.x, p.z), 3, 0.3, 19);
    yield 0.2;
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
    addPart(w, b, 'ash', -10, 0, 1.9, 6300);
    addPart(w, b, 'ember', 10, 0, 1.9, 6300);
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
    yield 0.4;
    while (b.state === 'fight') {
      const fast = b.phase >= 2;
      yield* crossfire(w, b);
      yield fast ? 0.2 : 0.5;
      yield* scissors(w, b);
      if (fast) yield* fury(w, b);
      yield 0.3;
      yield* joust(w, b);
      yield* carousel(w, b, fast ? 3.4 : 3);
      yield fast ? 0.3 : 0.7;
    }
  },

  onPartDown(w, b) {
    if (alive(b).length === 1) {
      const survivor = part(b, alive(b)[0]!);
      // A short moment to breathe before the second half.
      w.clearHostileShots();
      survivor.hp = Math.max(survivor.hp, survivor.maxHp * 0.45);
      setBossPhase(w, b, 2);
    }
  },
};
