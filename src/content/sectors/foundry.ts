import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, ROWS_A, ROWS_B, type SectorDef } from './def';

/** Machines: scrap on conveyor belts, cutting beams and a press. All of it runs on time. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('foundry.start');
  yield 0.6;

  d.wave(1, n);
  d.also(d.traffic(14, 2.4));
  yield 2;
  yield* d.pincer('mite', 'breach', 7, { shooters: 3 });
  yield 2.4;
  yield* d.squad('mite', 'hook', 10, { mirror: true, shooters: 5 });
  yield* d.station(
    'dart',
    [
      [-11, -33],
      [11, -33],
      [0, -36],
    ],
    { gap: 0.3 },
  );
  yield d.cleared(6);

  yield* d.gates();

  d.wave(2, n);
  d.radio('foundry.bulwark');
  yield* d.station('bulwark', [[0, -26]]);
  yield 2;
  yield* d.station('hornet', [
    [-13, -32],
    [13, -32],
    [0, -37],
  ]);
  yield 3;
  yield* d.station('dart', pair(7, -33), { gap: 0.4 });
  yield* d.station('hornet', pair(8, -30));
  yield d.cleared(13);

  // Beams from the side first, then from the front, then both.
  d.wave(3, n);
  d.radio('foundry.cutters');
  yield 1.6;
  yield* d.barrage(ROWS_A, { rows: true });
  yield 1.6;
  yield* d.barrage(ROWS_B, { rows: true });
  yield 1.6;
  yield* d.station('hornet', pair(13, -30));
  yield* d.barrage(LANES_B);
  yield 1.4;
  d.also(d.barrage(ROWS_A, { rows: true, warm: 2 }));
  yield* d.barrage(LANES_A, { warm: 2 });
  yield 1.4;
  yield* d.station('needle', pair(7, -42), { gap: 0.5 });
  yield* d.barrage(ROWS_B, { rows: true });
  yield d.cleared(6);

  d.wave(4, n);
  d.also(d.rocks(12, 2, { sizes: [3, 5, 3, 0], speed: [14, 22] }));
  yield* d.station(
    'needle',
    [
      [-14, -41],
      [0, -43],
      [14, -41],
    ],
    { gap: 0.6 },
  );
  yield 2.2;
  yield* d.station(
    'dart',
    [
      [-8, -32],
      [8, -32],
      [-15, -34],
      [15, -34],
    ],
    { gap: 0.4 },
  );
  yield* d.station('hornet', pair(10, -30));
  yield d.cleared(11);

  // The press. The lane moves, and it is not empty.
  yield* d.gates();

  d.wave(5, n);
  d.radio('foundry.press');
  yield 0.8;
  d.also(d.press(9, { lane: 10 }));
  yield 2.4;
  yield* d.squad('mite', 'dive', 10, { gap: 0.2, stagger: 2, shooters: 7 });
  yield 0.8;
  yield* d.station('hornet', pair(6, -32));
  yield 1;
  yield* d.station('needle', [[0, -42]]);
  yield* d.sowers(3, { gap: 0.8 });
  yield* d.station(
    'dart',
    [
      [-14, -30],
      [14, -30],
      [-5, -35],
      [5, -35],
    ],
    { gap: 0.3 },
  );
  yield d.cleared(8);

  d.wave(6, n);
  d.radio('foundry.brood');
  d.richRock(2);
  yield 1;
  yield* d.station('brood', [[0, -37]]);
  yield 3;
  d.also(d.traffic(14, 1.8));
  yield* d.station('needle', pair(13, -41), { gap: 0.6 });
  yield 3;
  yield* d.station(
    'dart',
    [
      [-14, -31],
      [14, -31],
    ],
    { gap: 0.4 },
  );
  yield d.cleared(28);

  d.wave(7, n);
  d.radio('foundry.walls');
  yield 1;
  yield* d.wall(11, { speed: 19, width: 8.5, slant: 0.4 });
  yield 1.6;
  yield* d.wall(-11, { speed: 19, width: 8.5, slant: -0.4 });
  yield 1.6;
  yield* d.station(
    'dart',
    [
      [-12, -33],
      [0, -36],
      [12, -33],
    ],
    { gap: 0.3 },
  );
  yield* d.wall(0, { speed: 19, width: 8.5, rich: true });
  yield 1.2;
  yield* d.station('hornet', pair(10, -31));
  yield* d.wall(-8, { speed: 19, width: 8.5, slant: 0.3 });
  yield 1.6;
  d.also(d.squad('mite', 'swoop', 9, { shooters: 6 }));
  yield* d.wall(9, { speed: 19, width: 8.5, slant: -0.3 });
  yield 1.6;
  yield* d.station('hornet', [[0, -33]], { elite: true });
  yield d.cleared(8);

  yield* d.gates();

  d.wave(8, n);
  yield* d.station(
    'bulwark',
    [
      [-9, -25],
      [9, -25],
    ],
    { gap: 0.6 },
  );
  yield 1.8;
  yield* d.weavers(4, { gap: 0.4 });
  yield* d.station('hornet', pair(14, -31));
  yield 2;
  yield* d.squad('mite', 'loop', 12, { shooters: 8 });
  yield* d.station('needle', pair(6, -42), { gap: 0.4 });
  yield d.cleared(15);

  d.wave(9, n);
  yield* d.station(
    'hornet',
    [
      [-12, -29],
      [12, -29],
      [0, -34],
    ],
    { elite: true },
  );
  yield 1.4;
  for (let i = 0; i < 4; i++) {
    yield* d.barrage(i % 2 === 0 ? ROWS_B : ROWS_A, { rows: true, warm: 1.6 });
    if (i === 2) yield* d.station('dart', pair(8, -34), { gap: 0.3 });
    yield 1.5;
  }
  d.also(d.squad('mite', 'swoop', 9, { shooters: 5 }));
  yield* d.press(5, { lane: 11 });
  yield d.cleared(6);

  d.wave(10, n);
  yield* d.station(
    'hornet',
    [
      [-8, -29],
      [8, -29],
    ],
    { elite: true },
  );
  yield* d.station('needle', [
    [-15, -42],
    [15, -42],
  ]);
  yield 2.6;
  yield* d.pincer('mite', 'boomerang', 8, { shooters: 4 });
  yield* d.station('bulwark', [[0, -25]]);
  yield d.cleared(15);
  d.richRock(3, 0);
  yield 3;

  yield* d.boss('anvil');
}

export const foundry: SectorDef = {
  id: 'foundry',
  index: 3,
  name: 'Foundry',
  place: 'Scrap ring',
  text: 'Broken stations, melted down to build the shell. The furnaces are still running.',
  boss: 'anvil',
  bossName: 'Anvil',
  bossTitle: 'The one that builds the dark',
  threats: ['bulwark', 'brood'],
  waves: 10,
  script,
};
