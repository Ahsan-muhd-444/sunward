import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, ROWS_A, type SectorDef } from './def';

/** Everything the Shroud has left, at the same time. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('corona.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'serpent', 12, { gap: 0.16, shooters: 4, speed: 28 });
  yield 0.3;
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
    { gap: 0.2 },
  );
  yield 1;
  yield* d.station('hornet', pair(10, -30), { elite: true });
  yield* d.bolts(9);
  yield* d.weavers(3, { gap: 0.4 });
  yield 1.4;
  yield* d.squad('mite', 'dive', 10, { gap: 0.18, stagger: 3, shooters: 6 });
  yield d.cleared(10);

  yield* d.gates();

  d.wave(2, n);
  yield* d.station(
    'hornet',
    [
      [-15, -28],
      [-5, -33],
      [5, -33],
      [15, -28],
    ],
    { gap: 0.2 },
  );
  yield 2;
  yield* d.station(
    'needle',
    [
      [-10, -43],
      [10, -43],
      [0, -41],
    ],
    { gap: 0.5 },
  );
  yield 2.6;
  yield* d.weavers(2, { elite: true });
  yield* d.station('dart', pair(8, -34), { gap: 0.2 });
  yield d.cleared(13);

  d.wave(3, n);
  d.radio('corona.guns');
  yield 1.4;
  for (let i = 0; i < 7; i++) {
    yield* d.barrage(i % 2 === 0 ? LANES_A : LANES_B, { warm: 1.1 });
    if (i === 0) d.also(d.station('hornet', pair(12, -31), { elite: true }));
    if (i === 2) d.also(d.squad('mite', 'boomerang', 12, { gap: 0.18, speed: 28, shooters: 7 }));
    if (i === 3) d.also(d.station('needle', pair(8, -42), { gap: 0.4 }));
    // Beams from the side as well, with a longer warning.
    if (i === 4) d.also(d.barrage(ROWS_A, { rows: true, warm: 1.9 }));
    if (i === 5) d.also(d.comets(5, { gap: 0.7 }));
    yield 1;
  }
  yield d.cleared(4);

  d.wave(4, n);
  yield* d.station(
    'bulwark',
    [
      [-13, -24],
      [0, -28],
      [13, -24],
    ],
    { gap: 0.3 },
  );
  yield 2;
  yield* d.squad('mite', 'boomerang', 14, { gap: 0.16, shooters: 7, speed: 28 });
  yield* d.weavers(3, { gap: 0.4, elite: true });
  yield d.cleared(16);

  yield* d.gates();

  d.wave(5, n);
  d.also(d.rocks(16, 2.7, { sizes: [4, 5, 3, 0.8], speed: [17, 26], drift: 4 }));
  yield 1.4;
  yield* d.weavers(4, { gap: 0.4 });
  yield 3;
  yield* d.sowers(3, { gap: 1, elite: true });
  yield* d.station('hornet', pair(13, -29), { elite: true });
  yield* d.comets(5, { gap: 0.7 });
  d.richRock(2);
  yield d.cleared(9);

  d.wave(6, n);
  d.radio('corona.broods');
  yield* d.station(
    'brood',
    [
      [-9, -39],
      [9, -36],
    ],
    { gap: 2 },
  );
  yield 3;
  yield* d.station('needle', pair(15, -41), { gap: 0.6 });
  yield 2;
  yield* d.bolts(10);
  yield* d.station('hornet', pair(6, -30), { elite: true });
  yield* d.pincer('mite', 'loop', 9, { gap: 0.18, shooters: 6, speed: 28 });
  yield d.cleared(32);

  d.wave(7, n);
  yield* d.fuse({ double: true, turns: 1, swing: 16, speed: 10 });
  yield* d.station('hornet', [[0, -32]], { elite: true });
  yield d.burnt(4);
  yield* d.wall(-8, { speed: 21, width: 8.5, slant: -0.3 });
  yield 1.3;
  yield* d.wall(8, { speed: 21, width: 8.5, slant: 0.3, rich: true });
  yield 1.1;
  yield* d.station(
    'dart',
    [
      [-13, -31],
      [-5, -35],
      [5, -35],
      [13, -31],
    ],
    { gap: 0.2 },
  );
  d.also(d.press(8, { lane: 9 }));
  d.also(d.rocks(8, 2.4, { sizes: [4, 5, 2, 0], speed: [18, 26] }));
  yield 2;
  yield* d.station('hornet', pair(7, -32), { elite: true });
  yield* d.squad('mite', 'dive', 12, { gap: 0.2, stagger: 2, shooters: 8 });
  yield* d.station('needle', pair(12, -42), { gap: 0.4 });
  yield 1.6;
  yield* d.bolts(8);
  yield* d.station('needle', [[0, -42]], { elite: true });
  yield d.cleared(12);

  yield* d.gates();

  d.wave(8, n);
  yield* d.station(
    'hornet',
    [
      [-13, -28],
      [13, -28],
    ],
    { elite: true },
  );
  yield* d.station('needle', [[0, -43]], { elite: true });
  yield 2.6;
  yield* d.station(
    'bulwark',
    [
      [-8, -25],
      [8, -25],
    ],
    { elite: true, gap: 0.6 },
  );
  yield 2.4;
  yield* d.weavers(3, { elite: true });
  yield d.cleared(20);

  d.wave(9, n);
  d.radio('corona.last');
  yield* d.station(
    'hornet',
    [
      [-10, -31],
      [10, -31],
      [0, -35],
    ],
    { elite: true },
  );
  yield 1.2;
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0) yield* d.barrage(ROWS_A, { rows: true, warm: 1.35 });
    else yield* d.barrage(LANES_B, { warm: 1.35 });
    yield 1.6;
  }
  d.also(d.traffic(9, 2.8));
  yield* d.station('needle', pair(9, -42), { gap: 0.4, elite: true });
  yield* d.pincer('mite', 'swoop', 11, { gap: 0.16, shooters: 5, speed: 28 });
  yield* d.weavers(3, { gap: 0.4, elite: true });
  yield* d.bolts(8);
  yield d.cleared(12);

  // A quiet moment before the end.
  d.wave(10, n);
  d.radio('corona.silence');
  yield 2;
  d.richRock(2, -8);
  d.richRock(2, 8);
  d.richRock(3, 0);
  yield 5.5;

  yield* d.boss('eclipse');
}

export const corona: SectorDef = {
  id: 'corona',
  index: 5,
  name: 'Corona',
  place: 'Edge of the sun',
  text: 'The shell is almost closed. This is as close as anyone has ever flown.',
  boss: 'eclipse',
  bossName: 'Eclipse',
  bossTitle: 'The last night',
  threats: ['brood', 'bulwark', 'needle'],
  waves: 10,
  script,
};
