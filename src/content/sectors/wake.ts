import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, type SectorDef } from './def';

/** The pieces of the shell are on their way, and whoever follows them flies through what holds them together. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('wake.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'serpent', 12, { gap: 0.16, shooters: 4, speed: 28 });
  yield 0.4;
  yield* d.station(
    'hound',
    [
      [-10, -31],
      [10, -31],
    ],
    { gap: 0.4 },
  );
  yield 1.4;
  yield* d.station('hornet', pair(14, -29), { elite: true });
  yield* d.bolts(6);
  yield d.cleared(11);

  yield* d.gates();

  // The new rule, first with almost nothing else.
  d.wave(2, n);
  d.radio('wake.threads');
  yield 1;
  d.also(d.threads(12));
  yield 3;
  yield* d.squad('mite', 'dive', 8, { gap: 0.3, shooters: 4 });
  yield 2;
  yield* d.squad('mite', 'dive', 8, { gap: 0.25, shooters: 5, mirror: true });
  yield 1;
  yield* d.station('hornet', pair(10, -31), { elite: true });
  yield d.cleared(10);

  d.wave(3, n);
  d.radio('wake.hounds');
  yield* d.station(
    'hound',
    [
      [-14, -28],
      [-5, -34],
      [5, -34],
      [14, -28],
    ],
    { gap: 0.35 },
  );
  yield 3;
  yield* d.station(
    'dart',
    [
      [-9, -33],
      [0, -36],
      [9, -33],
    ],
    { gap: 0.25 },
  );
  yield 1.4;
  yield* d.station('needle', pair(11, -42), { gap: 0.5 });
  yield* d.squad('mite', 'hook', 12, { gap: 0.18, shooters: 7, speed: 27 });
  yield d.cleared(13);

  d.wave(4, n);
  d.radio('wake.lashes');
  d.also(d.lashes(4, { gap: 2.4 }));
  yield 2.4;
  yield* d.pincer('mite', 'boomerang', 10, { gap: 0.18, shooters: 5, speed: 28 });
  yield 1.4;
  yield* d.station(
    'hornet',
    [
      [-14, -29],
      [14, -29],
    ],
    { gap: 0.3, elite: true },
  );
  yield 1.6;
  yield* d.station('needle', pair(8, -42), { gap: 0.4 });
  yield* d.comets(4, { gap: 0.7 });
  yield d.cleared(14);

  yield* d.gates();

  // What is left of the shell, and it does not move out of the way.
  d.wave(5, n);
  d.also(d.rocks(15, 2.9, { sizes: [3, 5, 4, 1], speed: [18, 27], drift: 5 }));
  yield 1.4;
  yield* d.comets(5, { gap: 0.7 });
  yield* d.weavers(4, { gap: 0.4 });
  yield 3;
  yield* d.comets(5, { gap: 0.7 });
  yield* d.station('hornet', pair(12, -30), { elite: true });
  d.richRock(2);
  yield d.cleared(10);

  d.wave(6, n);
  d.also(d.threads(13, { count: 5, sway: 4.2 }));
  yield 2.4;
  yield* d.station(
    'needle',
    [
      [-7, -42],
      [7, -42],
    ],
    { gap: 0.6 },
  );
  yield 2.4;
  yield* d.squad('mite', 'breach', 10, { gap: 0.22, shooters: 6, speed: 26 });
  yield* d.station('hornet', pair(12, -30), { elite: true });
  yield 2;
  yield* d.station('dart', pair(5, -35), { gap: 0.3 });
  yield* d.weavers(2, { gap: 0.5, elite: true });
  yield d.cleared(12);

  d.wave(7, n);
  d.also(d.lashes(3, { gap: 2, elite: true }));
  yield 2;
  yield* d.station('hound', pair(8, -34), { gap: 0.3, elite: true });
  yield* d.bolts(10);
  yield* d.station(
    'dart',
    [
      [-14, -31],
      [-7, -34],
      [0, -36],
      [7, -34],
      [14, -31],
    ],
    { gap: 0.2 },
  );
  yield d.cleared(14);

  yield* d.gates();

  d.wave(8, n);
  yield* d.station(
    'bulwark',
    [
      [-12, -25],
      [12, -25],
    ],
    { gap: 0.4, elite: true },
  );
  yield 1.4;
  yield* d.station(
    'hound',
    [
      [-7, -33],
      [0, -36],
      [7, -33],
    ],
    { gap: 0.3 },
  );
  yield 5;
  yield* d.pincer('mite', 'loop', 9, { gap: 0.18, shooters: 4, speed: 28 });
  yield d.cleared(18);

  // Everything of the Wake at the same time.
  d.wave(9, n);
  d.also(d.threads(14, { count: 5, sway: 4.2 }));
  yield 2.2;
  yield* d.pincer('mite', 'serpent', 12, { gap: 0.2, shooters: 4, speed: 27 });
  yield* d.station(
    'hound',
    [
      [-11, -30],
      [0, -34],
      [11, -30],
    ],
    { gap: 0.3, elite: true },
  );
  yield* d.weavers(3, { gap: 0.5 });
  yield 5;
  yield* d.barrage(LANES_A, { warm: 1.25 });
  yield 1.4;
  yield* d.barrage(LANES_B, { warm: 1.25 });
  yield d.cleared(11);

  d.wave(10, n);
  d.radio('wake.voice');
  yield 2;
  d.richRock(2, -9);
  d.richRock(3, 0);
  d.richRock(2, 9);
  yield 5.5;

  yield* d.boss('loom');
}

export const wake: SectorDef = {
  id: 'wake',
  index: 6,
  name: 'The Wake',
  place: 'Behind the sun',
  text: 'The pieces of the shell did not fall into the sun. They left, all in one line.',
  boss: 'loom',
  bossName: 'Loom',
  bossTitle: 'It weaves a new night',
  threats: ['hound', 'lash'],
  waves: 10,
  script,
};
