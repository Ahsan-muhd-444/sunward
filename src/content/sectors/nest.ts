import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, ROWS_A, ROWS_B, type SectorDef } from './def';

/** This is where they come from. Every wave is about what one does not break in time. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('nest.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.station(
    'pod',
    [
      [-10, -31],
      [10, -31],
      [0, -36],
    ],
    { gap: 0.5 },
  );
  yield 1;
  yield* d.pincer('mite', 'swoop', 10, { gap: 0.18, shooters: 6, speed: 28 });
  yield* d.station('hornet', pair(13, -29), { elite: true });
  yield* d.weavers(2, { gap: 0.4, elite: true });
  yield d.cleared(12);

  yield* d.gates();

  d.wave(2, n);
  d.radio('nest.pods');
  yield* d.station(
    'pod',
    [
      [-15, -30],
      [-5, -34],
      [5, -34],
      [15, -30],
    ],
    { gap: 0.5 },
  );
  yield 1.6;
  yield* d.weavers(3, { gap: 0.4, elite: true });
  yield* d.station('hound', pair(10, -31), { gap: 0.3, elite: true });
  yield d.cleared(15);

  d.wave(3, n);
  d.radio('nest.hydra');
  yield* d.station(
    'hydra',
    [
      [-8, -31],
      [8, -34],
    ],
    { gap: 2.4 },
  );
  yield 2;
  yield* d.squad('mite', 'serpent', 14, { gap: 0.18, shooters: 6, speed: 28 });
  yield* d.station('hornet', pair(15, -29), { elite: true });
  yield* d.station('hound', pair(8, -32), { gap: 0.3 });
  yield d.cleared(17);

  // Eggs on a string, and hounds that do not wait until it has burnt down.
  d.wave(4, n);
  yield* d.fuse({ double: true, turns: 1, swing: 15, speed: 10 });
  yield* d.station(
    'hound',
    [
      [-13, -29],
      [0, -35],
      [13, -29],
    ],
    { gap: 0.3, elite: true },
  );
  yield 2;
  yield* d.station('needle', pair(9, -42), { gap: 0.5, elite: true });
  yield* d.pincer('mite', 'loop', 9, { gap: 0.18, shooters: 4, speed: 28 });
  yield d.burnt(5);
  yield d.cleared(12);

  yield* d.gates();

  d.wave(5, n);
  yield* d.station('brood', [[0, -37]]);
  yield 2;
  yield* d.station(
    'pod',
    [
      [-13, -29],
      [13, -29],
      [0, -31],
    ],
    { gap: 0.4 },
  );
  yield 2;
  yield* d.station('hound', pair(8, -30), { gap: 0.3, elite: true });
  yield* d.bolts(10);
  yield* d.station('hornet', pair(14, -28), { elite: true });
  yield d.cleared(26);

  d.wave(6, n);
  d.also(d.rocks(15, 3, { sizes: [4, 5, 3, 1], speed: [17, 26], drift: 5 }));
  yield 1.4;
  yield* d.sowers(4, { gap: 0.8, elite: true });
  yield* d.weavers(4, { gap: 0.4, elite: true });
  yield* d.comets(6, { gap: 0.65 });
  yield* d.station('hornet', pair(10, -31), { elite: true });
  d.richRock(2);
  yield d.cleared(10);

  d.wave(7, n);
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
    { gap: 0.55 },
  );
  yield 2;
  yield* d.station(
    'hydra',
    [
      [-6, -33],
      [6, -33],
    ],
    { gap: 0.8, elite: true },
  );
  yield 2;
  yield* d.station('needle', pair(14, -41), { gap: 0.4, elite: true });
  yield d.cleared(20);

  yield* d.gates();

  d.wave(8, n);
  d.radio('nest.deep');
  yield* d.station(
    'bulwark',
    [
      [-8, -25],
      [8, -25],
    ],
    { gap: 0.4, elite: true },
  );
  yield 1.5;
  yield* d.station(
    'hornet',
    [
      [-15, -30],
      [15, -30],
    ],
    { gap: 0.3, elite: true },
  );
  yield 3;
  yield* d.lashes(2, { gap: 1.8, elite: true });
  yield d.cleared(18);

  // The whole cloud wakes up.
  d.wave(9, n);
  yield* d.pincer('mite', 'boomerang', 14, { gap: 0.15, shooters: 5, speed: 29 });
  yield* d.station(
    'pod',
    [
      [-11, -31],
      [0, -36],
      [11, -31],
    ],
    { gap: 0.4, elite: true },
  );
  yield 4;
  yield* d.barrage(ROWS_A, { rows: true, warm: 1.25 });
  yield 1.4;
  yield* d.barrage(ROWS_B, { rows: true, warm: 1.25 });
  yield 1.4;
  yield* d.station(
    'brood',
    [
      [-9, -38],
      [9, -36],
    ],
    { gap: 1 },
  );
  yield* d.station('hornet', pair(15, -28), { elite: true });
  yield 3;
  yield* d.station('hydra', [[0, -30]], { elite: true });
  yield d.cleared(32);

  d.wave(10, n);
  d.radio('nest.voice');
  yield 2;
  d.richRock(2, -9);
  d.richRock(3, 0);
  d.richRock(2, 9);
  yield 5.5;

  yield* d.boss('matriarch');
}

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
  waves: 10,
  script,
};
