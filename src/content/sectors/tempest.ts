import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, type SectorDef } from './def';

/** Fans, mines and lightning that strikes where you are. Standing still ends here. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('tempest.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'loop', 9, { shooters: 6 });
  yield 0.8;
  yield* d.squad('mite', 'boomerang', 12, { gap: 0.2, shooters: 8 });
  yield* d.station(
    'dart',
    [
      [-12, -33],
      [12, -33],
      [0, -36],
    ],
    { gap: 0.3 },
  );
  yield d.cleared(4);

  yield* d.gates();

  d.wave(2, n);
  d.radio('tempest.weavers');
  yield* d.weavers(3);
  yield 1.8;
  yield* d.weavers(3, { gap: 0.5 });
  yield 0.6;
  yield* d.squad('mite', 'swoop', 8, { mirror: true, shooters: 3 });
  yield d.cleared(7);

  d.wave(3, n);
  d.radio('tempest.sowers');
  yield* d.sowers(3, { gap: 0.8 });
  yield* d.station('hornet', pair(9, -32));
  yield* d.squad('mite', 'dive', 8, { stagger: 4.5, gap: 0.12, shooters: 5 });
  yield 0.6;
  yield* d.sowers(3, { gap: 0.6 });
  yield* d.station(
    'dart',
    [
      [-8, -35],
      [8, -35],
    ],
    { gap: 0.4 },
  );
  yield* d.weavers(2, { gap: 0.5 });
  yield* d.station('hornet', pair(5, -33));
  yield d.cleared(8);

  d.wave(4, n);
  d.radio('tempest.fuse');
  yield 0.8;
  yield* d.fuse({ turns: 1.6 });
  yield* d.station('hornet', [
    [-14, -29],
    [14, -29],
  ]);
  yield d.burnt(6);
  yield* d.fuse({ turns: 1.1, swing: 15, mirror: true, speed: 7.5 });
  yield* d.station(
    'dart',
    [
      [-13, -33],
      [0, -36],
      [13, -33],
    ],
    { gap: 0.3 },
  );
  yield d.burnt(6);
  yield* d.fuse({ turns: 1.5, swing: 14, double: true, speed: 7.5 });
  yield* d.station('hornet', [
    [-11, -30],
    [0, -34],
    [11, -30],
  ]);
  yield d.burnt(7);
  yield d.cleared(4);

  // Lightning. It always strikes where the ship is.
  yield* d.gates();

  d.wave(5, n);
  d.radio('tempest.bolts');
  yield 1;
  yield* d.bolts(7, { gap: 0.5 });
  yield* d.station('hornet', [
    [-12, -28],
    [0, -34],
    [12, -28],
  ]);
  yield* d.station('dart', pair(6, -36), { gap: 0.3 });
  yield 1.6;
  yield* d.weavers(4, { gap: 0.5, swing: 8 });
  yield* d.bolts(9, { gap: 0.45 });
  yield d.cleared(8);

  d.wave(6, n);
  d.radio('tempest.darts');
  for (let i = 0; i < 5; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    yield* d.station(
      'dart',
      [
        [-14 * s, -34],
        [-5 * s, -31],
        [6 * s, -35],
      ],
      { gap: 0.28 },
    );
    // Lightning takes away the place where one would wait for them.
    if (i % 2 === 1) d.also(d.bolts(3, { gap: 0.5 }));
    yield 0.5;
  }
  yield* d.station('hornet', pair(10, -30));
  yield* d.station('hornet', [[0, -33]], { elite: true });
  d.richRock(2);
  yield d.cleared(7);

  d.wave(7, n);
  d.radio('tempest.needles');
  yield* d.station(
    'needle',
    [
      [-12, -40],
      [12, -40],
      [0, -43],
    ],
    { gap: 0.7 },
  );
  yield 1.8;
  yield* d.squad('mite', 'serpent', 12, { gap: 0.18, shooters: 6 });
  yield* d.station('hornet', pair(13, -29));
  yield 1.4;
  yield* d.squad('mite', 'serpent', 12, { gap: 0.18, shooters: 6, mirror: true });
  yield d.cleared(9);

  yield* d.gates();

  d.wave(8, n);
  d.radio('tempest.guns');
  yield 1.4;
  yield* d.barrage(LANES_A);
  yield 1.1;
  yield* d.station('hornet', pair(12, -31));
  yield* d.barrage(LANES_B);
  yield 1;
  d.also(d.squad('mite', 'boomerang', 12, { gap: 0.2, shooters: 7 }));
  yield* d.barrage(LANES_A, { warm: 1.15 });
  yield 1;
  yield* d.barrage(LANES_B, { warm: 1.15 });
  yield 1;
  d.also(d.station('hornet', [[0, -33]], { elite: true }));
  yield* d.barrage(LANES_A, { warm: 1.15 });
  yield 1;
  yield* d.weavers(2, { gap: 0.5 });
  yield* d.bolts(7);
  d.richRock(2);
  yield d.cleared(6);

  d.wave(9, n);
  yield* d.station('hornet', [
    [-13, -29],
    [13, -29],
    [0, -33],
  ]);
  yield 1.2;
  yield* d.fuse({ turns: 2, swing: 10, speed: 7.5 });
  yield d.burnt(5);
  yield* d.sowers(3, { gap: 0.8 });
  yield* d.station('needle', pair(9, -42));
  yield* d.fuse({ turns: 2, swing: 10, mirror: true, speed: 7.5 });
  yield* d.station('hornet', pair(6, -31));
  yield* d.bolts(5);
  yield d.cleared(8);

  d.wave(10, n);
  yield* d.weavers(2, { elite: true, swing: 8 });
  yield* d.station('hornet', [
    [-14, -30],
    [14, -30],
  ]);
  yield 2;
  yield* d.pincer('mite', 'swoop', 10, { shooters: 7 });
  yield* d.bolts(6);
  yield* d.station('needle', [[0, -42]], { elite: true });
  yield d.cleared(12);
  d.richRock(2, 0);
  yield 2.6;

  yield* d.boss('leviathan');
}

export const tempest: SectorDef = {
  id: 'tempest',
  index: 2,
  name: 'Tempest',
  place: 'Upper storm bands',
  text: 'A gas giant with a storm that never ends. Something long is moving inside it.',
  boss: 'leviathan',
  bossName: 'Leviathan',
  bossTitle: 'What swims in the storm',
  threats: ['weaver', 'sower', 'needle'],
  waves: 10,
  script,
};
