import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, ROWS_A, ROWS_B, type SectorDef } from './def';

const WAVES = 10;

/** It is quiet in here, and one egg hangs in the middle of it. */
function* one(d: Director): Script {
  d.radio('nest.start');
  yield 1.6;

  d.wave(1, WAVES);
  yield* d.station('pod', [[0, -32]]);
  yield d.cleared(9);
  d.radio('nest.pods');
  yield* d.station(
    'pod',
    [
      [-10, -31],
      [10, -31],
      [0, -36],
    ],
    { gap: 0.7 },
  );
  yield 2;
  yield* d.pincer('mite', 'swoop', 8, { gap: 0.2, shooters: 5, speed: 28 });
  yield d.cleared(11);

  d.wave(2, WAVES);
  yield* d.weavers(3, { gap: 0.5, elite: true });
  yield 3;
  yield* d.station('pod', pair(12, -30), { gap: 0.5 });
  yield 1.6;
  yield* d.station('hound', pair(8, -33), { gap: 0.6 });
  yield d.cleared(14);
}

/** Something that comes apart when it dies, and eggs on a string. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('nest.hydra');
  yield* d.station('hydra', [[0, -32]]);
  yield d.cleared(14);
  yield* d.station('hydra', pair(8, -33), { gap: 2 });
  yield 3;
  yield* d.squad('mite', 'serpent', 12, { gap: 0.18, shooters: 6, speed: 28 });
  yield d.cleared(16);

  d.wave(4, WAVES);
  yield* d.fuse({ double: true, turns: 1, swing: 15, speed: 9 });
  yield* d.station('hound', pair(12, -30), { gap: 0.5, elite: true });
  yield 3;
  yield* d.station('needle', pair(8, -42), { gap: 0.8 });
  yield 2;
  yield* d.pincer('mite', 'loop', 8, { gap: 0.2, shooters: 4, speed: 28 });
  yield d.burnt(5);
  yield d.cleared(12);
}

/** Deeper. More of them hatch than anybody could count. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  yield* d.station('brood', [[0, -37]]);
  yield 2.4;
  yield* d.station('pod', pair(13, -29), { gap: 0.5 });
  yield 3;
  yield* d.bolts(8, { gap: 0.5 });
  yield* d.station('hornet', pair(14, -28), { elite: true, gap: 0.4 });
  yield d.cleared(24);

  d.wave(6, WAVES);
  d.also(d.rocks(14, 2.4, { sizes: [4, 5, 3, 0.6], speed: [16, 25], drift: 4 }));
  yield 1.4;
  yield* d.sowers(3, { gap: 0.9 });
  yield 2;
  yield* d.weavers(3, { gap: 0.5, elite: true });
  yield 2;
  yield* d.comets(5, { gap: 0.75 });
  d.richRock(2);
  yield d.cleared(10);

  d.wave(7, WAVES);
  yield* d.station(
    'pod',
    [
      [-16, -28],
      [-9, -32],
      [-3, -36],
      [3, -36],
      [9, -32],
      [16, -28],
    ],
    { gap: 0.6 },
  );
  yield 3;
  yield* d.veil(2, { gap: 1.8 });
  yield* d.station('hydra', pair(6, -33), { gap: 1, elite: true });
  yield d.cleared(20);
}

/** The whole cloud wakes up. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  d.radio('nest.deep');
  yield* d.station('bulwark', pair(8, -25), { gap: 0.5, elite: true });
  yield 2;
  yield* d.station('hornet', pair(15, -30), { gap: 0.4, elite: true });
  yield 3;
  yield* d.lashes(2, { gap: 2.2 });
  yield d.cleared(17);

  d.wave(9, WAVES);
  yield* d.pincer('mite', 'boomerang', 12, { gap: 0.16, shooters: 5, speed: 29 });
  yield* d.station('pod', pair(11, -31), { gap: 0.5, elite: true });
  yield 4;
  yield* d.barrage(ROWS_A, { rows: true, warm: 1.35 });
  yield 1.6;
  yield* d.barrage(ROWS_B, { rows: true, warm: 1.35 });
  yield 1.6;
  yield* d.station('brood', [[0, -37]], { elite: true });
  yield 3;
  yield* d.station('hydra', [[0, -30]]);
  yield 3;
  yield* d.station('hornet', pair(15, -28), { elite: true, gap: 0.4 });
  yield d.cleared(30);

  d.wave(10, WAVES);
  d.radio('nest.voice');
  yield 2;
  d.richRock(2, -9);
  d.richRock(3, 0);
  d.richRock(2, 9);
  yield 5.5;
}

/** This is where they come from. Every wave is about what one does not break in time. */
export const nest: SectorDef = {
  id: 'nest',
  index: 8,
  name: 'The Nest',
  place: 'The green cloud',
  text: 'Every Mite that you ever shot was born here.',
  boss: 'matriarch',
  bossName: 'Matriarch',
  bossTitle: 'Mother of all Mites',
  threats: ['pod', 'hydra'],
  fresh: ['pod', 'hydra', 'matriarch'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
