import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';

/** The star is dead, but it still ticks. Everything here waits for the next tick, and so does the ship. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('beacon.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.station(
    'dart',
    [
      [-15, -31],
      [-9, -34],
      [-3, -37],
      [3, -37],
      [9, -34],
      [15, -31],
    ],
    { gap: 0.15 },
  );
  yield 1.6;
  yield* d.pincer('mite', 'swoop', 12, { gap: 0.16, shooters: 5, speed: 28 });
  yield* d.station(
    'hornet',
    [
      [-12, -29],
      [0, -34],
      [12, -29],
    ],
    { elite: true },
  );
  yield* d.bolts(7);
  yield d.cleared(11);

  yield* d.gates();

  d.wave(2, n);
  d.radio('beacon.beat');
  yield 1.2;
  yield* d.beat(5);
  d.also(d.squad('mite', 'hook', 12, { gap: 0.24, shooters: 6 }));
  yield* d.beat(5, { rush: 0.85 });
  yield* d.station('hornet', pair(11, -30), { elite: true });
  d.also(d.station('needle', pair(6, -42), { gap: 0.5 }));
  yield* d.beat(8, { rush: 0.75 });
  yield d.cleared(10);

  d.wave(3, n);
  d.radio('beacon.prisms');
  yield* d.station(
    'prism',
    [
      [-9, -30],
      [9, -33],
    ],
    { gap: 3.4 },
  );
  yield* d.station('hound', pair(14, -29), { gap: 0.3 });
  yield 2;
  yield* d.squad('mite', 'boomerang', 12, { gap: 0.2, shooters: 6, speed: 27 });
  yield* d.station('hornet', pair(5, -30), { elite: true });
  yield d.cleared(19);

  d.wave(4, n);
  yield* d.station(
    'needle',
    [
      [-12, -42],
      [0, -44],
      [12, -42],
    ],
    { gap: 0.5 },
  );
  yield 2.6;
  yield* d.beat(8, { rush: 0.8 });
  yield* d.station('hornet', pair(9, -31), { elite: true });
  yield* d.beat(4, { rush: 0.85 });
  yield d.cleared(13);

  yield* d.gates();

  d.wave(5, n);
  d.also(d.traffic(12, 3));
  yield 1.4;
  yield* d.weavers(4, { gap: 0.4 });
  yield 2.6;
  yield* d.sowers(3, { gap: 0.9, elite: true });
  yield* d.station('hornet', pair(12, -30), { elite: true });
  d.richRock(2);
  yield* d.comets(5, { gap: 0.6 });
  yield d.cleared(12);

  // The beat, and somebody who does not let the ship stay in the gaps.
  d.wave(6, n);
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
  yield* d.beat(10, { rush: 0.75 });
  yield* d.comets(5, { gap: 0.65 });
  yield d.cleared(12);

  d.wave(7, n);
  yield* d.station('prism', [[0, -32]], { elite: true });
  yield 3.4;
  yield* d.pincer('mite', 'serpent', 11, { gap: 0.18, shooters: 5, speed: 28 });
  yield* d.station('needle', pair(12, -42), { gap: 0.5, elite: true });
  yield 2.4;
  yield* d.station(
    'hornet',
    [
      [-14, -29],
      [-7, -35],
      [7, -35],
      [14, -29],
    ],
    { gap: 0.2, elite: true },
  );
  yield d.cleared(21);

  yield* d.gates();

  d.wave(8, n);
  yield* d.station(
    'bulwark',
    [
      [-13, -24],
      [0, -28],
      [13, -24],
    ],
    { gap: 0.3, elite: true },
  );
  yield 2;
  yield* d.station('hound', pair(7, -33), { gap: 0.3, elite: true });
  yield* d.bolts(10);
  yield* d.station(
    'needle',
    [
      [-9, -43],
      [9, -43],
    ],
    { elite: true, gap: 0.7 },
  );
  yield d.cleared(20);

  // Faster, and faster, and faster.
  d.wave(9, n);
  d.radio('beacon.fast');
  yield 1;
  d.also(
    (function* (): Script {
      yield 2;
      yield* d.pincer('mite', 'loop', 12, { gap: 0.24, shooters: 4, speed: 27 });
      yield* d.station('hound', pair(11, -30), { gap: 0.4, elite: true });
      yield 2;
      yield* d.station(
        'dart',
        [
          [-12, -32],
          [-4, -36],
          [4, -36],
          [12, -32],
        ],
        { gap: 0.3 },
      );
      yield 1.6;
      yield* d.station('hornet', pair(14, -29), { elite: true });
      yield* d.station('needle', pair(6, -42), { elite: true });
    })(),
  );
  yield* d.beat(17, { rush: 0.58 });
  yield d.cleared(10);
  yield* d.sweep();
  yield* d.sweep({ mirror: true });

  d.wave(10, n);
  d.radio('beacon.voice');
  yield 2;
  d.richRock(2, -8);
  d.richRock(3, 0);
  d.richRock(2, 8);
  yield 5.5;

  yield* d.boss('pharos');
}

export const beacon: SectorDef = {
  id: 'beacon',
  index: 7,
  name: 'Beacon',
  place: 'A star that was put out',
  text: 'This star went out long before ours did. Something still turns in the middle of it.',
  boss: 'pharos',
  bossName: 'Pharos',
  bossTitle: 'The light that hunts',
  threats: ['prism', 'needle'],
  waves: 10,
  script,
};
