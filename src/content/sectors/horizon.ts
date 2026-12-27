import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';

/** The end of the road. The hole pulls, and everything that has ever been in the way comes back. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('horizon.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'serpent', 14, { gap: 0.15, shooters: 5, speed: 29 });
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
    { gap: 0.12 },
  );
  yield 1;
  yield* d.station(
    'hornet',
    [
      [-12, -29],
      [0, -34],
      [12, -29],
    ],
    { gap: 0.3, elite: true },
  );
  yield* d.bolts(10);
  yield* d.weavers(3, { gap: 0.4, elite: true });
  yield d.cleared(12);

  yield* d.gates();

  d.wave(2, n);
  d.radio('horizon.tide');
  d.also(d.tide(15.6));
  yield 1.4;
  yield* d.station(
    'hound',
    [
      [-12, -30],
      [0, -35],
      [12, -30],
    ],
    { gap: 0.4, elite: true },
  );
  yield 2;
  yield* d.fallers(9, { gap: 0.5 });
  yield* d.squad('mite', 'hook', 12, { gap: 0.18, shooters: 7, speed: 28 });
  yield* d.station('needle', pair(8, -42), { gap: 0.4, elite: true });
  yield d.cleared(13);

  d.wave(3, n);
  yield* d.station(
    'needle',
    [
      [-11, -43],
      [11, -43],
    ],
    { gap: 0.5, elite: true },
  );
  yield 2;
  yield* d.beat(10, { rush: 0.7 });
  yield* d.station('hound', pair(9, -31), { gap: 0.3, elite: true });
  yield* d.station(
    'pod',
    [
      [-12, -30],
      [0, -35],
      [12, -30],
    ],
    { gap: 0.4 },
  );
  yield d.cleared(15);

  d.wave(4, n);
  d.mirrors(20);
  yield* d.weavers(4, { gap: 0.4, elite: true });
  yield 2;
  yield* d.station(
    'hornet',
    [
      [-14, -29],
      [0, -34],
      [14, -29],
    ],
    { gap: 0.3, elite: true },
  );
  yield 2.4;
  yield* d.pincer('mite', 'boomerang', 12, { gap: 0.18, shooters: 6, speed: 28 });
  yield* d.station('hound', pair(9, -32), { gap: 0.3, elite: true });
  yield* d.bolts(8);
  yield d.cleared(15);

  yield* d.gates();

  // Rocks from both ends of the world, and no ground to stand on.
  d.wave(5, n);
  d.also(d.tide(18.2, { strength: 6 }));
  d.also(d.rocks(17, 3.2, { sizes: [4, 5, 4, 1], speed: [18, 27], drift: 4 }));
  yield 2;
  yield* d.fallers(10, { gap: 0.55 });
  yield* d.station('hornet', pair(13, -29), { elite: true });
  yield* d.comets(6, { gap: 0.65 });
  d.richRock(2);
  yield* d.fallers(8, { gap: 0.5 });
  yield* d.station('hornet', pair(7, -32), { elite: true });
  yield d.cleared(10);

  d.wave(6, n);
  d.also(d.threads(15, { count: 5, sway: 4.2 }));
  yield 2.2;
  yield* d.station(
    'hydra',
    [
      [-7, -32],
      [7, -35],
    ],
    { gap: 1.4, elite: true },
  );
  yield 3;
  yield* d.station('needle', pair(14, -42), { gap: 0.5, elite: true });
  yield* d.pincer('mite', 'loop', 10, { gap: 0.2, shooters: 6, speed: 27 });
  yield* d.station('hound', pair(10, -30), { gap: 0.3, elite: true });
  yield d.cleared(16);

  d.wave(7, n);
  yield* d.station(
    'prism',
    [
      [-9, -31],
      [9, -35],
    ],
    { gap: 4, elite: true },
  );
  yield 3;
  yield* d.station(
    'dart',
    [
      [-13, -32],
      [-6, -35],
      [6, -35],
      [13, -32],
    ],
    { gap: 0.2 },
  );
  yield* d.station('hornet', pair(14, -28), { gap: 0.3, elite: true });
  yield 2;
  yield* d.station('hydra', [[0, -30]], { elite: true });
  yield* d.bolts(10);
  yield* d.pincer('mite', 'serpent', 11, { gap: 0.17, shooters: 6, speed: 29 });
  yield d.cleared(20);

  yield* d.gates();

  d.wave(8, n);
  d.radio('horizon.last');
  d.also(d.tide(13, { strength: 6 }));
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
  yield* d.station(
    'hound',
    [
      [-7, -33],
      [7, -33],
    ],
    { gap: 0.4, elite: true },
  );
  yield 2;
  yield* d.station('needle', pair(15, -41), { gap: 0.5, elite: true });
  yield* d.lashes(2, { gap: 2, elite: true });
  yield* d.pincer('mite', 'swoop', 11, { gap: 0.17, shooters: 6, speed: 29 });
  yield d.cleared(20);

  // The last wave of the war.
  d.wave(9, n);
  yield* d.station(
    'brood',
    [
      [-10, -38],
      [10, -36],
    ],
    { gap: 0.8 },
  );
  yield 2;
  d.also(d.station('hornet', pair(14, -28), { gap: 0.3, elite: true }));
  yield* d.beat(8, { rush: 0.7 });
  d.also(d.press(6, { lane: 9 }));
  yield 2;
  yield* d.station('hound', pair(6, -31), { gap: 0.3, elite: true });
  yield 3;
  yield* d.pincer('mite', 'swoop', 14, { gap: 0.15, shooters: 6, speed: 29 });
  yield* d.station('needle', pair(9, -42), { gap: 0.4, elite: true });
  d.also(d.tide(10.4, { strength: 6 }));
  yield* d.fallers(8, { gap: 0.5 });
  yield* d.station('hydra', [[0, -30]], { elite: true });
  yield* d.weavers(3, { gap: 0.4, elite: true });
  yield 3;
  d.also(d.threads(10, { count: 5, sway: 4.2 }));
  yield 2;
  yield* d.station('hornet', pair(10, -31), { gap: 0.3, elite: true });
  yield d.cleared(26);

  d.wave(10, n);
  d.radio('horizon.voice');
  yield 2;
  d.richRock(2, -10);
  d.richRock(3, -3);
  d.richRock(3, 4);
  d.richRock(2, 11);
  yield 6;

  yield* d.boss('nyx');
}

export const horizon: SectorDef = {
  id: 'horizon',
  index: 10,
  name: 'Event Horizon',
  place: 'Where light does not come back',
  text: 'Every light that they ever took is in there.',
  boss: 'nyx',
  bossName: 'Nyx',
  bossTitle: 'Older than light',
  threats: ['brood', 'hydra', 'hound'],
  waves: 10,
  script,
};
