import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';

/** Rocks, rocks, and the first scouts. Everything in here can be read from its movement alone. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('rime.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.rocks(13, 3.4, { sizes: [4, 5, 3, 0.6], speed: [14, 23] });
  d.richRock(1, 0);
  yield 1.2;

  yield* d.gates();

  d.wave(2, n);
  d.radio('rime.mites');
  yield* d.squad('mite', 'swoop', 9, { shooters: 7 });
  yield 0.4;
  yield* d.squad('mite', 'swoop', 9, { mirror: true, shooters: 7 });
  yield 0.4;
  d.also(d.rocks(10, 2.8, { sizes: [3, 5, 3, 0], speed: [15, 23] }));
  yield* d.squad('mite', 'serpent', 14, { gap: 0.2, shooters: 9 });
  yield 0.6;
  yield* d.pincer('mite', 'boomerang', 7, { gap: 0.2, shooters: 5 });
  yield d.cleared(4);

  d.wave(3, n);
  d.radio('rime.darts');
  yield* d.station(
    'dart',
    [
      [-9, -33],
      [9, -33],
      [0, -37],
    ],
    { gap: 0.5 },
  );
  yield 1.6;
  yield* d.squad('mite', 'dive', 8, { stagger: 5, gap: 0.12, shooters: 5 });
  yield 0.7;
  yield* d.station(
    'dart',
    [
      [-4, -36],
      [-13, -30],
      [13, -30],
      [4, -36],
    ],
    { gap: 0.35 },
  );
  yield d.cleared(5);

  d.wave(4, n);
  d.radio('rime.walls');
  yield 1.2;
  yield* d.wall(-7, { width: 9, speed: 18, rich: true });
  yield 1.7;
  yield* d.wall(8, { width: 8.5, speed: 18 });
  yield 1;
  yield* d.station('dart', pair(9, -34), { gap: 0.4 });
  yield 0.5;
  yield* d.wall(-5, { width: 8, speed: 19, rich: true });
  yield* d.squad('mite', 'dive', 6, { gap: 0.16, stagger: 5, shooters: 5 });
  yield 0.6;
  yield* d.wall(11, { width: 8, speed: 19, slant: 0.25 });
  yield 1;
  yield* d.station(
    'dart',
    [
      [-10, -33],
      [0, -36],
      [10, -33],
    ],
    { gap: 0.35 },
  );
  yield 0.5;
  yield* d.wall(-10, { width: 8, speed: 19, slant: -0.25 });
  yield 1.4;
  yield* d.wall(4, { width: 8, speed: 19 });
  yield 3.2;

  yield* d.gates();

  d.wave(5, n);
  d.radio('rime.hornets');
  yield* d.station('hornet', [
    [-10, -29],
    [10, -29],
    [0, -34],
  ]);
  yield 1.6;
  yield* d.squad('mite', 'hook', 12, { shooters: 8 });
  yield* d.station('hornet', pair(14, -31));
  yield 1;
  yield* d.station('dart', pair(5, -35), { gap: 0.3 });
  yield* d.station('hornet', pair(5, -30));
  yield d.cleared(9);

  // The signature of this sector: rocks that are faster than anything else out here.
  d.wave(6, n);
  d.radio('rime.storm');
  d.also(d.rocks(17, 2.5, { sizes: [5, 5, 3, 0.7], speed: [13, 22] }));
  yield 4;
  d.richRock(2);
  d.radio('rime.comets');
  yield 3;
  yield* d.comets(4, { gap: 1 });
  yield 0.6;
  yield* d.squad('mite', 'breach', 8, { mirror: true, shooters: 5 });
  yield* d.comets(3, { gap: 0.8 });
  yield 2.4;

  // A long stream: made for a long chain, and for whoever stops moving.
  d.wave(7, n);
  d.radio('rime.flock');
  yield* d.squad('mite', 'serpent', 18, { gap: 0.16, shooters: 12 });
  d.also(d.rocks(9, 2.4, { sizes: [4, 5, 2, 0], speed: [15, 23] }));
  yield* d.station('dart', pair(12, -33), { gap: 0.3 });
  d.also(d.comets(4, { gap: 0.8 }));
  yield* d.squad('mite', 'serpent', 18, { gap: 0.16, shooters: 12, mirror: true });
  yield* d.station('hornet', pair(8, -32));
  yield* d.station('dart', [[0, -36]]);
  yield d.cleared(6);

  yield* d.gates();

  d.wave(8, n);
  yield* d.pincer('mite', 'swoop', 9, { shooters: 7 });
  yield 0.6;
  yield* d.station('hornet', [
    [-5, -34],
    [5, -34],
    [-13, -27],
    [13, -27],
  ]);
  yield 2;
  yield* d.station(
    'dart',
    [
      [-6, -36],
      [6, -36],
      [-15, -34],
      [15, -34],
    ],
    { gap: 0.4 },
  );
  yield* d.comets(5, { gap: 0.7 });
  yield* d.squad('mite', 'dive', 8, { stagger: 4.5, gap: 0.12, shooters: 5 });
  yield d.cleared(8);

  d.wave(9, n);
  yield* d.wall(10, { slant: 0.35, speed: 20, width: 8 });
  yield 0.8;
  yield* d.station(
    'dart',
    [
      [8, -32],
      [13, -35],
      [-4, -34],
    ],
    { gap: 0.4 },
  );
  yield* d.station('hornet', [[0, -31]]);
  yield 1.4;
  yield* d.wall(-10, { slant: -0.35, speed: 20, width: 8 });
  yield 0.8;
  yield* d.station(
    'dart',
    [
      [-8, -32],
      [-13, -35],
      [4, -34],
    ],
    { gap: 0.4 },
  );
  yield 1;
  yield* d.station('hornet', pair(11, -30));
  d.also(d.traffic(9, 4));
  yield 2;
  yield* d.comets(5, { gap: 0.8 });
  yield* d.pincer('mite', 'swoop', 8, { shooters: 5 });
  yield d.cleared(6);

  d.wave(10, n);
  d.also(d.rocks(12, 2.2, { sizes: [4, 4, 2, 0], speed: [13, 21] }));
  yield* d.station(
    'hornet',
    [
      [-7, -31],
      [7, -31],
    ],
    { elite: true, gap: 0.9 },
  );
  yield* d.squad('mite', 'loop', 12, { shooters: 7 });
  yield 1;
  yield* d.comets(4, { gap: 0.8 });
  yield d.cleared(12);
  d.richRock(2, 0);
  yield 2.6;

  yield* d.boss('harrow');
}

export const rime: SectorDef = {
  id: 'rime',
  index: 1,
  name: 'Rime Belt',
  place: 'Outer ice ring',
  text: 'The cold edge of the system. The Shroud left scouts here to keep it quiet.',
  boss: 'harrow',
  bossName: 'Harrow',
  bossTitle: 'Gatekeeper of the ice',
  threats: ['mite', 'dart', 'hornet'],
  waves: 10,
  script,
};
