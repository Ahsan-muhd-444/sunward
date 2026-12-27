import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { curtain, pair, type SectorDef } from './def';

/** Speed. Everything in here is faster than in the sectors before, and most of it comes in pairs. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('cinder.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'boomerang', 10, { shooters: 6, speed: 27 });
  yield 0.5;
  yield* d.station(
    'dart',
    [
      [-15, -32],
      [-5, -36],
      [5, -36],
      [15, -32],
      [0, -31],
    ],
    { gap: 0.25 },
  );
  yield 0.8;
  yield* d.station('hornet', pair(11, -30));
  yield* d.comets(4, { gap: 0.6 });
  yield d.cleared(8);

  yield* d.gates();

  d.wave(2, n);
  yield* d.weavers(4, { gap: 0.4 });
  yield 1;
  yield* d.station('hornet', [
    [-10, -31],
    [10, -31],
    [0, -35],
  ]);
  yield 2;
  yield* d.comets(4, { gap: 0.6 });
  yield d.cleared(10);

  d.wave(3, n);
  d.radio('cinder.storm');
  d.also(d.rocks(15, 3, { sizes: [6, 5, 2, 0.4], speed: [18, 28], drift: 5 }));
  yield 2.4;
  yield* d.station(
    'needle',
    [
      [-13, -42],
      [13, -42],
    ],
    { gap: 0.8 },
  );
  yield 4;
  yield* d.comets(6, { gap: 0.7 });
  yield 3;
  yield d.cleared(5);

  d.wave(4, n);
  yield* d.station(
    'bulwark',
    [
      [-10, -24],
      [10, -24],
    ],
    { gap: 0.5 },
  );
  yield 1.4;
  for (let i = 0; i < 4; i++) {
    yield* d.station(
      'dart',
      [
        [-13 + i * 4, -34],
        [13 - i * 4, -34],
      ],
      { gap: 0.2 },
    );
    yield 1;
  }
  yield* d.station('hornet', pair(6, -34));
  d.richRock(2);
  yield d.cleared(13);

  yield* d.gates();

  d.wave(5, n);
  d.radio('cinder.walls');
  yield 1;
  for (const [gap, slant] of [
    [-9, 0.3],
    [9, -0.3],
    [-4, 0],
    [12, 0.45],
    [0, 0],
    [-12, -0.45],
    [5, 0],
    [-8, 0.35],
  ] as const) {
    yield* d.wall(gap, { speed: 22, slant, width: 8, rich: slant === 0 });
    yield 0.8;
    if (slant === 0) yield* d.station('dart', pair(gap > 0 ? 6 : 12, -35), { gap: 0.2 });
    yield 0.8;
  }
  yield* d.station('hornet', pair(9, -31), { elite: true });
  yield d.cleared(8);

  d.wave(6, n);
  yield* d.station('brood', [[0, -38]]);
  yield 1.6;
  yield* d.station('needle', pair(14, -41), { gap: 0.6 });
  yield* d.station('hornet', pair(9, -30), { elite: true });
  yield* d.sowers(3, { gap: 0.8 });
  yield* d.bolts(10);
  yield* d.station('dart', pair(6, -35), { gap: 0.3 });
  yield* d.squad('mite', 'serpent', 12, { gap: 0.17, shooters: 7, speed: 27 });
  yield d.cleared(28);

  // Burning strings with beams between them.
  d.wave(7, n);
  yield* d.fuse({ double: true, turns: 1, swing: 15, speed: 9 });
  yield* d.station(
    'needle',
    [
      [-9, -43],
      [9, -43],
    ],
    { gap: 0.6 },
  );
  yield d.burnt(5);
  yield* d.fuse({ double: true, turns: 1.5, swing: 14, speed: 9 });
  yield* d.station('hornet', [
    [-13, -29],
    [0, -34],
    [13, -29],
  ]);
  yield* d.squad('mite', 'serpent', 12, { gap: 0.17, shooters: 8, speed: 27 });
  yield* d.station('dart', pair(8, -34), { gap: 0.3 });
  yield* d.weavers(2, { elite: true });
  yield d.cleared(10);

  yield* d.gates();

  d.wave(8, n);
  d.radio('cinder.elites');
  yield* d.station(
    'hornet',
    [
      [-12, -27],
      [0, -33],
      [12, -27],
    ],
    { elite: true },
  );
  yield 2.2;
  yield* d.weavers(2, { elite: true });
  yield* d.bolts(6);
  yield* d.station('needle', pair(8, -42), { gap: 0.5 });
  yield d.cleared(15);

  // A curtain of beams with one hole. The hole moves.
  d.wave(9, n);
  yield* d.squad('mite', 'hook', 10, { shooters: 7, speed: 27 });
  yield* d.station('hornet', pair(12, -30), { elite: true });
  yield 0.6;
  for (const hole of [10, -4, -14, 2, 14, 4, -10]) {
    yield* d.barrage(curtain(hole), { gap: 0.04, warm: 1.3 });
    if (hole === -14) d.also(d.station('hornet', pair(6, -33)));
    if (hole === 14) d.also(d.station('dart', pair(9, -34), { gap: 0.3 }));
    yield 1;
  }
  yield* d.station('needle', pair(10, -42), { gap: 0.4 });
  yield* d.pincer('mite', 'loop', 9, { gap: 0.18, shooters: 6, speed: 27 });
  yield d.cleared(9);

  d.wave(10, n);
  yield* d.station(
    'needle',
    [
      [-16, -40],
      [-5.5, -43],
      [5.5, -43],
      [16, -40],
    ],
    { gap: 0.5 },
  );
  yield 2.4;
  yield* d.pincer('mite', 'serpent', 10, { shooters: 4, speed: 28 });
  yield 1.4;
  yield* d.station('bulwark', [[0, -25]], { elite: true });
  yield* d.comets(4, { gap: 0.8 });
  yield d.cleared(17);
  d.richRock(2, -5);
  d.richRock(2, 5);
  yield 2.6;

  yield* d.boss('twins');
}

export const cinder: SectorDef = {
  id: 'cinder',
  index: 4,
  name: 'Cinder',
  place: 'Low burn orbit',
  text: 'A world that is still on fire. Two aces hold the last road to the sun.',
  boss: 'twins',
  bossName: 'Ash and Ember',
  bossTitle: 'Two pilots, one mind',
  threats: ['needle', 'bulwark', 'dart'],
  waves: 10,
  script,
};
