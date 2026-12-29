import { FIRE } from '@/content/enemies';
import { clamp, damp, easeInOutCubic, easeOutCubic, lerp } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, setBossPhase, type BossDef } from '../bossKit';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring, single } from '../patterns';
import type { Boss, BossPart, Shot, WeaponId } from '../types';
import type { World } from '../world';
import { bank, spiral, waves } from './moves';

/**
 * ECHO: the Shroud has watched the ship for eight levels. This is what it has learned.
 * Phase 1: it flies like a mirror and answers with the same weapon. Phase 2: it has a Nova and two wingmen.
 * Phase 3: three of them, and only one is real. Phase 4: Overdrive.
 */
const HOME_Z = -29;

/** The ship itself, its two images and its two wingmen fly on their own. */
const place = (b: Boss): void => {
  for (const p of b.parts) {
    const { key } = p;
    p.y = b.y;
    if (key === 'echo') {
      p.x = b.x;
      p.z = b.z;
    } else {
      p.x = b.vars[`${key}x`]!;
      p.z = b.vars[`${key}z`]!;
    }
  }
};

/** The nose of the ship. Everything it fires comes from here. */
const nose = (b: Boss): { x: number; z: number } => ({ x: b.x, z: b.z + 2.6 });

/** Its answer to every weapon of the ship. All of them last about two and a half seconds. */
const ANSWERS: Record<WeaponId, (w: World, b: Boss) => Script> = {
  /** Two streams that follow the ship, and two that close the way on both sides. */
  *pulse(w, b) {
    for (let i = 0; i < 26; i++) {
      const { x, z } = nose(b);
      const h = w.aim(x, z);
      for (const side of [-1, 1]) {
        w.shootHostile('orb', x + side * 1.3, z, h, 20, FIRE.light);
        if (i % 3 === 0) w.shootHostile('orb', x + side * 2.2, z - 1, h + side * 0.26, 18, FIRE.light);
      }
      if (i % 2 === 0) w.emit({ t: 'enemyFire', kind: 'orb', x, z, size: 0.8 });
      yield 0.09;
    }
  },

  /** Shot after shot, every pellet with its own speed. */
  *scatter(w, b) {
    for (let k = 0; k < 5; k++) {
      const { x, z } = nose(b);
      const h = w.aim(x, z);
      for (let i = 0; i < 13; i++)
        w.shootHostile('orb', x, z, h + (i / 12 - 0.5) * 1.15, w.rng.range(12.5, 18.5), FIRE.light);
      w.emit({ t: 'enemyFire', kind: 'orb', x, z, size: 1.6 });
      yield rest(w, 0.6);
    }
  },

  /** Its lance burns straight down. It flies like a mirror, so the lance goes where the ship does not. */
  *lance(w, b) {
    const me = part(b, 'echo');
    const warm = rest(w, 1.1);
    const live = 2.2;
    w.spawnBeam({
      x: b.x,
      z: b.z + 2.6,
      heading: Math.PI,
      width: 1.7,
      warm,
      live,
      follow: (beam) => {
        if (b.state !== 'fight') return false;
        me.charge = 1;
        beam.x = b.x;
        beam.z = b.z + 2.6;
        return true;
      },
    });
    try {
      yield warm;
      for (let i = 0; i < 4; i++) {
        for (const side of [-1, 1]) fan(w, b.x + side * 2, b.z, w.aim(b.x + side * 2, b.z), 3, 0.3, 15);
        yield live / 4;
      }
    } finally {
      me.charge = 0;
    }
  },

  /** Blades that fly past the ship, turn around and come back. */
  *disc(w, b) {
    for (let k = 0; k < 3; k++) {
      const { x, z } = nose(b);
      blades(w, x, z, w.aim(x, z));
      yield rest(w, 0.95);
    }
  },

  /** A swarm that looks for the ship. */
  *swarm(w, b) {
    for (let k = 0; k < 3; k++) {
      const { x, z } = nose(b);
      for (let i = 0; i < 6; i++)
        w.shootHostile('seeker', x, z, Math.PI + (i - 2.5) * 0.42, 14 + (i % 2) * 2, FIRE.shot, 0.5);
      w.emit({ t: 'enemyFire', kind: 'seeker', x, z, size: 1.4 });
      yield rest(w, 0.95);
    }
  },

  /** A thin line, and then something that is too fast to see. */
  *rail(w, b) {
    for (let k = 0; k < 4; k++) {
      const { x, z } = nose(b);
      const h = w.aim(x, z, 0.12);
      const warn = rest(w, 0.62);
      w.spawnBeam({
        x,
        z,
        heading: h,
        width: 1.5,
        warm: warn + 0.1,
        live: 0,
        follow: (line) => b.state === 'fight' && line.age < warn,
      });
      yield warn;
      for (let i = 0; i < 4; i++) w.shootHostile('needle', x, z, h, 58 - i * 3.5, FIRE.heavy, 0.6);
      w.emit({ t: 'enemyFire', kind: 'heavy', x, z, size: 2 });
    }
  },

  /** Needles in all directions, and always one group that knows the way. */
  *arc(w, b) {
    for (let k = 0; k < 5; k++) {
      const { x, z } = nose(b);
      ring(w, x, z, 24, 14, k * 0.13, { kind: 'needle', dmg: FIRE.light });
      fan(w, x, z, w.aim(x, z), 3, 0.12, 24, { kind: 'needle' });
      yield rest(w, 0.6);
    }
  },
};

/** Seconds until a blade is as far away as it gets. */
const BLADE_TURN = 1.35;

/** Five blades side by side. They get slower, turn around behind the ship and fly back to the top. */
const blades = (w: World, x: number, z: number, heading: number): void => {
  const list: { shot: Shot; id: number; vx: number; vz: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const shot = w.shootHostile('shard', x, z, heading + (i - 2) * 0.17, 27, FIRE.shot, 0.62);
    if (shot) list.push({ shot, id: shot.id, vx: shot.vx, vz: shot.vz });
  }
  w.emit({ t: 'enemyFire', kind: 'shard', x, z, size: 1.4 });
  const start = w.time;
  w.bossScript.start(
    (function* (): Script {
      while (w.time - start < BLADE_TURN * 2) {
        const k = clamp(1 - (w.time - start) / BLADE_TURN, -1, 1) * 1.35;
        for (const { shot, id, vx, vz } of list) {
          // A shot that has hit something may already be another one.
          if (shot.id !== id) continue;
          shot.vx = vx * k;
          shot.vz = vz * k;
        }
        yield 1 / 60;
      }
    })(),
    'side',
  );
};

/** Dashes from side to side, faster than the ship can turn, and fires at the end of every dash. */
function* dashes(w: World, b: Boss, times: number, shots: number): Script {
  let side = b.x > 0 ? -1 : 1;
  b.vars.dash = 1;
  try {
    for (let k = 0; k < times; k++) {
      w.emit({ t: 'dartRush', x: b.x, z: b.z });
      b.vars.tx = side * w.rng.range(9, 16);
      side = -side;
      yield 0.3;
      const { x, z } = nose(b);
      fan(w, x, z, w.aim(x, z, 0.12), shots, shots * 0.12, 18, { dmg: FIRE.light });
      yield rest(w, 0.28);
    }
  } finally {
    b.vars.dash = 0;
  }
}

/** The walls turn to glass, and it knows how to use them. */
function* hall(w: World, b: Boss, rounds: number): Script {
  new Hazards(w, w.bossScript).mirrors(rounds * 0.6 + 3);
  yield* chargeUp([part(b, 'echo')], rest(w, 0.4));
  yield* bank(w, part(b, 'echo'), rounds);
}

/** Its own Nova. The gap is on one side in the first ring and on the other side in the next one. */
function* nova(w: World, b: Boss, rings: number): Script {
  const me = part(b, 'echo');
  yield* chargeUp([me], rest(w, 0.85));
  let side: number = w.rng.sign();
  for (let k = 0; k < rings; k++) {
    const gapAt = w.aim(b.x, b.z) + side * 0.26;
    ring(w, b.x, b.z, 64, 13, k * 0.05, { gap: 0.26, gapAt, dmg: FIRE.light });
    side = -side;
    yield rest(w, 0.62);
  }
}

/** The wingmen that are left fire in turn, for `time` seconds. */
function* escort(w: World, b: Boss, time: number): Script {
  for (let i = 0; i < Math.round(time / 0.4); i++) {
    const s = part(b, `wing${i % 2}`);
    if (s.state === 'open') single(w, s.x, s.z + 1, w.aim(s.x, s.z, 0.15), 19, { kind: 'needle', dmg: FIRE.light });
    yield 0.4;
  }
}

/** Pairs of heavy shots straight at the ship while something else goes on. */
function* press(w: World, b: Boss, time: number): Script {
  for (let t = 0; t < time; t += 0.6) {
    const { x, z } = nose(b);
    fan(w, x, z, w.aim(x, z, 0.1), 2, 0.05, 20, { kind: 'heavy', dmg: FIRE.heavy, r: 0.7 });
    yield 0.6;
  }
}

const crew = (b: Boss): BossPart[] =>
  ['image0', 'echo', 'image1'].map((key) => part(b, key)).filter((p) => p.state === 'open');

/** All three fire the same fans, from left to right and back. */
function* chorus(w: World, b: Boss, rounds: number): Script {
  for (let k = 0; k < rounds; k++) {
    const list = crew(b);
    if (k % 2 === 1) list.reverse();
    for (const s of list) {
      fan(w, s.x, s.z + 2, w.aim(s.x, s.z), 5, 0.55, 16, { dmg: FIRE.light });
      yield 0.26;
    }
    yield rest(w, 0.34);
  }
}

/** They change places so fast that nobody can say which one was real. */
function* shuffle(w: World, b: Boss, times: number): Script {
  for (let k = 0; k < times; k++) {
    b.vars.slot = b.vars.slot === 0 ? w.rng.sign() : w.rng.chance(0.5) ? 0 : -b.vars.slot!;
    w.emit({ t: 'dartRush', x: b.x, z: b.z });
    yield 0.4;
    for (const s of crew(b)) ring(w, s.x, s.z, 14, 12, w.rng.next(), { dmg: FIRE.light });
    yield rest(w, 0.4);
  }
}

const answer = (w: World, b: Boss): Script => ANSWERS[w.player.weapon](w, b);

export const echo: BossDef = {
  id: 'echo',
  score: 72000,

  create(w, b) {
    b.r = 5;
    addPart(w, b, 'echo', 0, 0, 2.4, 9000);
    for (const key of ['image0', 'image1']) addPart(w, b, key, 0, 0, 2.4, 500, { state: 'hidden', vital: false });
    for (const key of ['wing0', 'wing1']) addPart(w, b, key, 0, 0, 1.2, 520, { state: 'hidden', vital: false });
    b.vars = { image0x: 0, image0z: -95, image1x: 0, image1z: -95, wing0x: 0, wing0z: -95, wing1x: 0, wing1z: -95 };
    Object.assign(b.vars, { tx: 0, dash: 0, slot: 0 });
  },

  intro(w, b, t) {
    // Rises out of the mirror below, exactly under the way that the ship flies.
    const k = easeOutCubic(t);
    b.x = lerp(0, -w.player.x * 0.6, k);
    b.y = lerp(-34, 0, k);
    b.z = lerp(-14, HOME_Z, easeInOutCubic(t));
    b.bank = (1 - k) * 3.1;
    for (const key of ['image0', 'image1', 'wing0', 'wing1']) {
      b.vars[`${key}x`] = b.x;
      b.vars[`${key}z`] = b.z;
    }
    place(b);
  },

  update(w, b, dt) {
    const me = part(b, 'echo');
    const before = b.x;
    // It flies like a mirror. During a dash it does what it wants, and with its images around it takes one of three places.
    const { slot } = b.vars as { slot: number };
    const goal = b.vars.dash! > 0 ? b.vars.tx! : slot * 11 - w.player.x * (b.phase >= 3 ? 0.45 : 0.85);
    b.x = damp(b.x, clamp(goal, -18, 18), b.vars.dash! > 0 ? 7 : b.phase >= 3 ? 3.4 : 2.2, dt);
    b.z = damp(b.z, HOME_Z + Math.sin(b.age * 0.6) * 2, 1.6, dt);
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, ((before - b.x) / dt) * 0.05, 6, dt);
    b.open = 1;
    b.rage = damp(b.rage, b.phase >= 4 ? 1 : 0, 2, dt);
    for (const [i, key] of ['image0', 'image1', 'wing0', 'wing1'].entries()) {
      const side = i % 2 === 0 ? -1 : 1;
      // The images take the two places that are left.
      const place = i === 0 ? (slot === -1 ? 0 : -1) : slot === 1 ? 0 : 1;
      const x = i < 2 ? clamp(place * 11 - w.player.x * 0.45, -18, 18) : b.x + side * 6;
      b.vars[`${key}x`] = damp(b.vars[`${key}x`]!, x, i < 2 ? 3.4 : 5, dt);
      b.vars[`${key}z`] = damp(b.vars[`${key}z`]!, b.z + (i < 2 ? 0 : 2), 3, dt);
    }
    place(b);
    if (b.phase === 1 && me.hp < me.maxHp * 0.76) {
      setBossPhase(w, b, 2);
      for (const key of ['wing0', 'wing1']) part(b, key).state = 'open';
    }
    if (b.phase === 2 && me.hp < me.maxHp * 0.48) {
      setBossPhase(w, b, 3);
      for (const key of ['image0', 'image1']) part(b, key).state = 'open';
    }
    if (b.phase === 3 && me.hp < me.maxHp * 0.2) setBossPhase(w, b, 4);
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    const me = part(b, 'echo');
    yield 0.4;
    yield* deck(w, () => b.phase === 1, [
      () => answer(w, b),
      () => dashes(w, b, 4, 5),
      () => answer(w, b),
      () => hall(w, b, 5),
    ]);
    yield 0.35;
    yield* deck(w, () => b.phase === 2, [
      () => nova(w, b, 4),
      function* () {
        h.also(escort(w, b, 3));
        yield* answer(w, b);
      },
      function* () {
        h.also(escort(w, b, 3));
        yield* dashes(w, b, 5, 5);
      },
      () => hall(w, b, 6),
    ]);
    // Three of them.
    yield 0.35;
    yield* deck(w, () => b.phase === 3, [
      () => chorus(w, b, 5),
      function* () {
        h.also(shuffle(w, b, 3));
        yield* answer(w, b);
      },
      () => shuffle(w, b, 5),
      function* () {
        h.mirrors(6);
        yield* chorus(w, b, 3);
        yield* bank(w, me, 4);
      },
      () => nova(w, b, 4),
    ]);
    // Overdrive.
    b.vars.slot = 0;
    yield 0.35;
    yield* deck(w, () => b.state === 'fight', [
      function* () {
        h.also(answer(w, b));
        yield* dashes(w, b, 6, 9);
      },
      function* () {
        h.mirrors(6);
        h.also(press(w, b, 3.2));
        yield* spiral(w, me, { arms: 5, time: 3, turn: (i) => 0.23 * Math.sin(i * 0.05) });
      },
      function* () {
        h.also(press(w, b, 2.4));
        yield* nova(w, b, 3);
        yield* answer(w, b);
      },
      function* () {
        h.also(waves(w, me, 5, { room: 7, pause: 0.8 }));
        yield* answer(w, b);
      },
    ]);
  },
};
