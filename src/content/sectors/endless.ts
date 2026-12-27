import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import type { BossId, SectorId } from '@/sim/types';
import type { PathId } from '../paths';

/** The sectors in the order of the campaign. */
export const ORDER: readonly SectorId[] = [
  'rime',
  'tempest',
  'foundry',
  'cinder',
  'corona',
  'wake',
  'beacon',
  'nest',
  'glass',
  'horizon',
];

/** Every fifth wave of endless mode is a boss, in this order. */
const ENDLESS_BOSSES: readonly BossId[] = [
  'harrow',
  'leviathan',
  'anvil',
  'twins',
  'eclipse',
  'loom',
  'pharos',
  'matriarch',
  'echo',
  'nyx',
];
export const ENDLESS_BOSS_EVERY = 5;
/** Heat added by every endless wave. After twenty waves it is as hot as in the last sector. */
const ENDLESS_CLIMB = 0.45;

/** Sector whose scenery is shown for an endless wave. Changes after every boss. */
export const endlessSector = (wave: number): SectorId =>
  ORDER[Math.floor((wave - 1) / ENDLESS_BOSS_EVERY) % ORDER.length]!;

/**
 * Endless mode: buys groups of enemies from a budget that grows with every wave. On top of that most waves have a
 * hazard, and it starts long before the last enemies of the wave arrive.
 */
export function* endless(d: Director): Script {
  const { w } = d;
  const { rng } = w;
  const paths: PathId[] = ['swoop', 'serpent', 'hook', 'loop', 'breach', 'boomerang', 'dive'];

  interface Buy {
    cost: number;
    from: number;
    run: (elite: boolean) => Script;
  }
  const spread = (n: number, z: number): [number, number][] =>
    Array.from({ length: n }, (_, i) => [n === 1 ? rng.range(-6, 6) : -14 + (28 * i) / (n - 1), z - rng.range(0, 5)]);
  const shop: Buy[] = [
    { cost: 6, from: 1, run: () => d.squad('mite', rng.pick(paths), 7, { mirror: rng.chance(0.5), shooters: 3 }) },
    { cost: 11, from: 3, run: () => d.pincer('mite', rng.pick(paths), 7, { shooters: 3, speed: 25 }) },
    { cost: 7, from: 1, run: () => d.station('dart', spread(3, -31), { gap: 0.4 }) },
    { cost: 9, from: 2, run: (elite) => d.station('hornet', spread(elite ? 1 : 2, -28), { elite }) },
    { cost: 9, from: 3, run: (elite) => d.weavers(elite ? 1 : 3, { elite }) },
    { cost: 10, from: 4, run: (elite) => d.sowers(elite ? 1 : 2, { elite }) },
    { cost: 11, from: 5, run: (elite) => d.station('needle', spread(elite ? 1 : 2, -39), { elite, gap: 0.8 }) },
    { cost: 13, from: 6, run: (elite) => d.station('bulwark', spread(elite ? 1 : 2, -24), { elite, gap: 0.6 }) },
    { cost: 26, from: 8, run: () => d.station('brood', [[rng.range(-7, 7), -37]]) },
    { cost: 13, from: 9, run: (elite) => d.station('hound', spread(elite ? 1 : 2, -30), { elite, gap: 0.4 }) },
    { cost: 13, from: 11, run: (elite) => d.lashes(elite ? 1 : 2, { elite, gap: 2 }) },
    { cost: 15, from: 12, run: (elite) => d.station('pod', spread(elite ? 1 : 2, -31), { elite, gap: 0.5 }) },
    { cost: 18, from: 13, run: (elite) => d.station('hydra', spread(1, -31), { elite }) },
    { cost: 18, from: 14, run: (elite) => d.station('prism', spread(1, -31), { elite }) },
  ];
  const hazards: { from: number; run: (wave: number) => Script }[] = [
    {
      from: 1,
      run: (wave) =>
        d.rocks(14, 0.8 + Math.min(2.2, wave * 0.12), {
          sizes: [4, 4, 2, wave > 6 ? 0.5 : 0],
          speed: [12, 18 + Math.min(8, wave * 0.6)],
        }),
    },
    { from: 3, run: () => d.comets(7, { gap: 1.3 }) },
    { from: 4, run: () => d.bolts(9, { gap: 0.9 }) },
    { from: 6, run: () => d.traffic(13, 2.2) },
    { from: 7, run: () => d.press(9, { lane: 10 }) },
    { from: 9, run: () => d.fallers(10, { gap: 1 }) },
    { from: 11, run: () => d.threads(13) },
    { from: 12, run: () => d.beat(11, { rush: 0.8 }) },
    {
      from: 13,
      *run() {
        d.mirrors(18);
        yield 18;
      },
    },
    { from: 14, run: () => d.tide(15.6) },
  ];
  /** What was new in this wave comes at once. After that it is one of many. */
  const choose = <T extends { from: number }>(list: readonly T[], wave: number, last?: T): T =>
    list.find((x) => x.from === wave) ?? rng.pick(list.filter((x) => x.from <= wave && x !== last));
  let hazard: (typeof hazards)[number] | undefined;

  d.radio('endless.start');
  yield 0.8;
  for (let wave = 1; ; wave++) {
    w.heatUp(1 + (wave - 1) * ENDLESS_CLIMB);
    d.wave(wave, 0);
    if (wave % ENDLESS_BOSS_EVERY === 0) {
      const round = wave / ENDLESS_BOSS_EVERY - 1;
      yield* d.boss(ENDLESS_BOSSES[round % ENDLESS_BOSSES.length]!);
      d.richRock(2, 0);
      yield 2.5;
      if (wave % 2 === 0) yield* d.gates();
      continue;
    }
    if (hazards.some((x) => x.from === wave) || rng.chance(0.75)) {
      hazard = choose(hazards, wave, wave > 3 ? hazard : undefined);
      d.also(hazard.run(wave));
    }
    let budget = 15 + wave * 5.5;
    for (let first = true; budget > 0; first = false) {
      const options = shop.filter((b) => b.from <= wave && b.cost <= budget + 4);
      if (options.length === 0) break;
      const buy = first ? choose(shop, wave) : rng.pick(options);
      const elite = wave > 6 && rng.chance(Math.min(0.5, (wave - 6) * 0.05));
      budget -= buy.cost * (elite ? 1.3 : 1);
      yield* buy.run(elite);
      yield 1.1;
      // Do not flood the screen: wait while too much is already there.
      const cap = 22 + wave * 2.4;
      let patience = 7;
      yield () => {
        patience -= 1 / 120;
        return patience <= 0 || d.threat() < cap;
      };
    }
    yield d.cleared(12);
    if (wave % 2 === 0) yield* d.gates();
    else d.richRock(rng.int(1, 2) as 1 | 2);
    yield 1.4;
  }
}
