import { FIRE } from '@/content/enemies';
import { damp, easeInOutCubic, easeOutCubic, lerp } from '@/core/math';
import type { Script } from '@/core/script';
import { addPart, part, placeParts, setBossPhase, type BossDef } from '../bossKit';
import { Hazards } from '../hazards';
import { chargeUp, deck, fan, rest, ring } from '../patterns';
import type { Boss, BossPart, EnemyId } from '../types';
import type { World } from '../world';
import { snipe, strike, waves, type Arm } from './moves';

/**
 * MATRIARCH: the mother of all Mites.
 * Phase 1: four sacs hatch what she sends, and two claws strike down into the arena. The claws can be broken as well.
 * Phase 2: the sacs are gone and her heart is open. She charges. Phase 3: she no longer waits between two attacks.
 */
const HOME_Z = -30;
/** From the shoulder to the ground. */
const STRIKE_TIME = 0.24;

const sacs = (b: Boss): BossPart[] => b.parts.filter((p) => p.key.startsWith('sac'));

/** Both claws reach from their shoulders to a place that the attack has chosen. */
const place = (b: Boss): void => {
  placeParts(b);
  for (let i = 0; i < 2; i++) {
    const claw = part(b, `claw${i}`);
    const reach = b.vars[`reach${i}`]!;
    claw.x = lerp(claw.x, b.vars[`toX${i}`]!, reach);
    claw.z = lerp(claw.z, b.vars[`toZ${i}`]!, reach);
    claw.angle = reach;
  }
};

const count = (w: World, kind: EnemyId): number => {
  let n = 0;
  for (let i = 0; i < w.enemies.count; i++) if (w.enemies.items[i]!.kind === kind) n++;
  return n;
};

/** More than this and nobody can see the shots any more. */
const MOST_MITES = 12;

const arm = (b: Boss, i: number): Arm => ({
  part: part(b, `claw${i}`),
  aim: (x, z) => {
    b.vars[`toX${i}`] = x;
    b.vars[`toZ${i}`] = z;
  },
  out: (on) => (b.vars[`out${i}`] = on ? 1 : 0),
  reach: () => b.vars[`reach${i}`]!,
});

const liveClaws = (b: Boss): number[] => [0, 1].filter((i) => part(b, `claw${i}`).state === 'open');

/** One claw after the other. The one on the side of the ship begins. */
function* claws(w: World, b: Boss, times: number, pause: number): Script {
  const h = new Hazards(w, w.bossScript);
  let next = w.player.x < b.x ? 0 : 1;
  for (let k = 0; k < times; k++) {
    const list = liveClaws(b);
    if (list.length === 0) break;
    const i = list.includes(next) ? next : list[0]!;
    next = 1 - i;
    // The other one may already move while this one is on its way back.
    h.also(strike(w, b, arm(b, i), { lead: k % 2 === 1 ? 0.35 : 0 }));
    yield pause;
  }
  yield 0.5;
}

/** Every sac spits in turn. */
function* spit(w: World, b: Boss, rounds: number): Script {
  const live = (): BossPart[] => sacs(b).filter((s) => s.state === 'open');
  for (let k = 0; k < rounds; k++) {
    yield* chargeUp(live(), rest(w, 0.4));
    for (const s of live()) {
      fan(w, s.x, s.z + 1, w.aim(s.x, s.z, k % 2 === 1 ? 0.25 : 0), 5, 0.62, 14 + k);
      yield 0.15;
    }
  }
}

/** The sacs open, and what comes out goes for the ship. */
function* brood(w: World, b: Boss, each: number): Script {
  const from = sacs(b).filter((s) => s.state === 'open');
  if (from.length === 0) from.push(part(b, 'heart'));
  yield* chargeUp(from, rest(w, 0.7));
  for (let k = 0; k < each; k++)
    for (const s of from) {
      if (s.state === 'dead' || count(w, 'mite') >= MOST_MITES) continue;
      const side = Math.sign(s.x - b.x) || w.rng.sign();
      w.spawnEnemy('mite', s.x, s.z + 1.5, { heading: Math.PI + side * w.rng.range(0.4, 1.1), y: -0.4 });
      w.emit({ t: 'launch', x: s.x, z: s.z });
      yield 0.1;
    }
  yield 0.3;
}

/** Eggs that roll down over the whole width. They wait for somebody who comes too close. */
function* eggs(w: World, b: Boss, number: number): Script {
  const lanes = Array.from({ length: number }, (_, i) => -17 + (34 * i) / (number - 1));
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = w.rng.int(0, i);
    [lanes[i], lanes[j]] = [lanes[j]!, lanes[i]!];
  }
  const speed = 9 * w.heat.speed;
  for (const x of lanes) {
    const from = b.x + w.rng.range(-6, 6);
    // They reach their lane half way down.
    w.spawnEnemy('mine', from, b.z + 3, { vx: ((x - from) * speed) / 22, vz: speed });
    w.emit({ t: 'launch', x: from, z: b.z });
    yield 0.14;
  }
}

/** Two large ones. Whoever does not break them has eight small ones to deal with. */
function* pods(w: World, b: Boss): Script {
  yield* chargeUp([part(b, 'heart')], rest(w, 0.5));
  if (count(w, 'pod') > 0) return;
  for (const side of [-1, 1]) {
    w.spawnEnemy('pod', b.x + side * 3, b.z + 3, { hx: side * w.rng.range(7, 13), hz: -26, y: -2 });
    w.emit({ t: 'launch', x: b.x + side * 3, z: b.z });
    yield 0.25;
  }
}

/** Spits out of her open heart. */
function* bile(w: World, b: Boss, rounds: number, shots: number): Script {
  const heart = part(b, 'heart');
  for (let k = 0; k < rounds; k++) {
    fan(w, heart.x, heart.z + 2, w.aim(heart.x, heart.z, 0.15), shots - (k % 2), 1.3, 16 + k * 0.7);
    yield rest(w, 0.46);
  }
}

/** She rushes at the ship herself. A wide lane shows where. */
function* charge(w: World, b: Boss): Script {
  const heart = part(b, 'heart');
  const warm = rest(w, 1.1);
  b.vars.tx = w.player.x * 0.8;
  b.vars.hold = 1;
  w.spawnBeam({
    x: b.x,
    z: b.z,
    heading: Math.PI,
    len: 27,
    width: 7.5,
    warm: warm + 0.1,
    live: 0,
    follow: (line) => {
      line.x = b.x;
      line.z = b.z;
      return b.state === 'fight' && line.age < warm;
    },
  });
  try {
    yield* chargeUp([heart], warm);
    w.emit({ t: 'dartRush', x: b.x, z: b.z });
    b.vars.tz = -11;
    b.vars.rate = 5.2;
    yield 0.55;
    ring(w, b.x, b.z + 2, 28, 13, w.rng.next());
    yield 0.25;
    ring(w, b.x, b.z + 2, 28, 10, w.rng.next());
    yield 0.25;
  } finally {
    b.vars.tz = HOME_Z;
    b.vars.rate = 1.7;
    b.vars.hold = 0;
  }
  yield* bile(w, b, 2, 5);
}

/** A scream one can see. In between she spits at the ship. */
function* scream(w: World, b: Boss, times: number): Script {
  const heart = part(b, 'heart');
  new Hazards(w, w.bossScript).also(
    snipe(w, b, () => heart, { time: times * 0.6, pause: 0.75, shots: 3, speed: 18, dmg: FIRE.light }),
  );
  yield* waves(w, heart, times, { speed: 12.5, pause: 0.62, wander: 8 });
}

export const matriarch: BossDef = {
  id: 'matriarch',
  score: 64000,

  create(w, b) {
    b.r = 9;
    addPart(w, b, 'heart', 0, 1, 2.8, 10800, { state: 'armored' });
    [
      [-4.8, -2.8],
      [4.8, -2.8],
      [-7.8, 0.4],
      [7.8, 0.4],
    ].forEach(([x, z], i) => addPart(w, b, `sac${i}`, x!, z!, 1.9, 1000));
    addPart(w, b, 'claw0', -10.6, 4, 1.8, 1500, { vital: false });
    addPart(w, b, 'claw1', 10.6, 4, 1.8, 1500, { vital: false });
    b.vars = { reach0: 0, toX0: -10, toZ0: 0, out0: 0, reach1: 0, toX1: 10, toZ1: 0, out1: 0 };
    Object.assign(b.vars, { hold: 0, tx: 0, tz: HOME_Z, rate: 1.3 });
  },

  intro(_w, b, t) {
    // Crawls out of the dark, from side to side.
    const k = easeOutCubic(t);
    b.x = Math.sin(t * 9) * (1 - k) * 12;
    b.y = lerp(-18, 0, easeInOutCubic(t));
    b.z = lerp(-112, HOME_Z, k);
    b.bank = Math.cos(t * 9) * (1 - k) * 0.4;
    place(b);
  },

  update(w, b, dt) {
    const heart = part(b, 'heart');
    b.spin += dt;
    if (b.vars.hold! < 1) b.vars.tx = Math.sin(b.age * 0.36) * 4.5;
    b.x = damp(b.x, b.vars.tx!, b.vars.rate!, dt);
    b.z = damp(b.z, b.vars.tz! + Math.sin(b.age * 0.55) * 1.6, b.vars.rate!, dt);
    for (let i = 0; i < 2; i++) {
      // Fast on the way out, slower on the way back. A broken claw hangs down.
      const out = b.vars[`out${i}`]! > 0 && part(b, `claw${i}`).state === 'open';
      const reach = b.vars[`reach${i}`]!;
      b.vars[`reach${i}`] = out ? Math.min(1, reach + dt / STRIKE_TIME) : damp(reach, 0, 5, dt);
    }
    b.y = damp(b.y, 0, 4, dt);
    b.bank = damp(b.bank, -Math.cos(b.age * 0.36) * 0.08, 3, dt);
    b.open = damp(b.open, heart.state === 'open' ? 1 : 0, 2.6, dt);
    b.rage = damp(b.rage, b.phase >= 3 ? 1 : 0, 2, dt);
    place(b);
    if (b.phase === 2 && heart.hp < heart.maxHp * 0.45) setBossPhase(w, b, 3);
  },

  *attack(w, b) {
    const h = new Hazards(w, w.bossScript);
    yield 0.4;
    yield* spit(w, b, 1);
    yield* deck(w, () => b.phase === 1, [
      () => spit(w, b, 3),
      function* () {
        yield* brood(w, b, 3);
        yield* spit(w, b, 1);
      },
      function* () {
        yield* eggs(w, b, 8);
        yield* spit(w, b, 1);
      },
      function* () {
        h.also(claws(w, b, 3, 1.15));
        yield 0.5;
        yield* spit(w, b, 2);
      },
    ]);
    // Nothing covers her heart any more.
    yield 0.35;
    yield* deck(w, () => b.phase === 2, [
      () => charge(w, b),
      () => scream(w, b, 5),
      function* () {
        yield* pods(w, b);
        yield* bile(w, b, 6, 9);
      },
      function* () {
        h.also(claws(w, b, 4, 0.9));
        yield 0.4;
        yield* bile(w, b, 6, 7);
      },
      function* () {
        yield* eggs(w, b, 9);
        yield* bile(w, b, 4, 7);
      },
    ]);
    // Frenzy.
    yield 0.35;
    yield* deck(w, () => b.state === 'fight', [
      function* () {
        h.also(claws(w, b, 6, 0.72));
        yield 0.3;
        yield* bile(w, b, 6, 7);
      },
      function* () {
        yield* charge(w, b);
        h.also(claws(w, b, 2, 0.8));
        yield* charge(w, b);
      },
      function* () {
        yield* pods(w, b);
        yield* scream(w, b, 5);
      },
      function* () {
        h.also(eggs(w, b, 7));
        yield* scream(w, b, 5);
      },
      function* () {
        h.also(bile(w, b, 7, 9));
        yield* brood(w, b, 8);
        yield 1.6;
      },
    ]);
  },

  onPartDown(w, b, p) {
    if (!p.key.startsWith('sac') || sacs(b).some((s) => s.state === 'open')) return;
    part(b, 'heart').state = 'open';
    setBossPhase(w, b, 2);
  },
};
