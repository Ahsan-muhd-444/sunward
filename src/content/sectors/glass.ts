import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, type SectorDef } from './def';

/** Quiet, and full of elites. The walls turn to glass, and no shot is gone before it has been here twice. */
function* script(d: Director): Script {
  const n = 10;
  d.radio('glass.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.station(
    'hornet',
    [
      [-13, -29],
      [13, -29],
      [0, -34],
    ],
    { gap: 0.5, elite: true },
  );
  yield 2.6;
  yield* d.pincer('mite', 'loop', 10, { gap: 0.18, shooters: 4, speed: 28 });
  yield d.cleared(12);

  yield* d.gates();

  d.wave(2, n);
  d.radio('glass.mirrors');
  yield 0.8;
  d.mirrors(15);
  yield* d.weavers(4, { gap: 0.4, elite: true });
  yield 1.6;
  yield* d.squad('mite', 'serpent', 14, { gap: 0.18, shooters: 7, speed: 27 });
  yield* d.station('hornet', pair(10, -30), { elite: true });
  yield d.cleared(12);

  d.wave(3, n);
  d.also(d.lashes(3, { gap: 2, elite: true }));
  yield 3;
  yield* d.station(
    'needle',
    [
      [-12, -42],
      [12, -42],
    ],
    { gap: 0.5, elite: true },
  );
  yield 2;
  yield* d.bolts(8);
  yield* d.station('hornet', pair(9, -31), { elite: true });
  yield d.cleared(14);

  d.wave(4, n);
  d.mirrors(17);
  yield* d.station(
    'hornet',
    [
      [-15, -28],
      [-5, -33],
      [5, -33],
      [15, -28],
    ],
    { gap: 0.25 },
  );
  yield 2;
  yield* d.station('prism', [[0, -31]]);
  yield* d.station('hound', pair(12, -32), { gap: 0.4, elite: true });
  yield d.cleared(17);

  yield* d.gates();

  d.wave(5, n);
  d.also(d.traffic(13, 2.7));
  yield 1.2;
  yield* d.comets(6, { gap: 0.6 });
  yield* d.station(
    'hydra',
    [
      [-9, -32],
      [9, -32],
    ],
    { gap: 0.8 },
  );
  d.richRock(2);
  yield d.cleared(15);

  d.wave(6, n);
  d.radio('glass.elites');
  yield* d.station(
    'hound',
    [
      [-11, -30],
      [11, -30],
      [0, -36],
    ],
    { gap: 0.5, elite: true },
  );
  yield 2.6;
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
    { gap: 0.18 },
  );
  yield d.cleared(16);

  d.wave(7, n);
  d.mirrors(20);
  yield* d.sowers(3, { gap: 0.8, elite: true });
  yield 1.6;
  yield* d.weavers(3, { gap: 0.6, elite: true });
  yield 3;
  yield* d.pincer('mite', 'breach', 10, { gap: 0.2, shooters: 4, speed: 27 });
  yield* d.station(
    'hornet',
    [
      [-12, -29],
      [0, -34],
      [12, -29],
    ],
    { gap: 0.3, elite: true },
  );
  yield d.cleared(16);

  yield* d.gates();

  d.wave(8, n);
  yield* d.station(
    'bulwark',
    [
      [-13, -24],
      [0, -28],
      [13, -24],
    ],
    { gap: 0.4, elite: true },
  );
  yield 2;
  yield* d.station(
    'prism',
    [
      [-10, -34],
      [10, -36],
    ],
    { gap: 3 },
  );
  yield* d.station('needle', pair(15, -41), { gap: 0.5, elite: true });
  yield* d.pincer('mite', 'swoop', 11, { gap: 0.16, shooters: 4, speed: 29 });
  yield d.cleared(22);

  d.wave(9, n);
  d.mirrors(26);
  yield* d.pincer('mite', 'serpent', 14, { gap: 0.15, shooters: 5, speed: 29 });
  yield 1;
  yield* d.station(
    'hornet',
    [
      [-12, -30],
      [12, -30],
    ],
    { gap: 0.3, elite: true },
  );
  yield 2.4;
  for (let i = 0; i < 4; i++) {
    yield* d.barrage(i % 2 === 0 ? LANES_A : LANES_B, { warm: 1.2 });
    yield 1.3;
  }
  yield* d.station(
    'hydra',
    [
      [-7, -33],
      [7, -33],
    ],
    { gap: 0.4, elite: true },
  );
  yield d.cleared(15);

  d.wave(10, n);
  d.radio('glass.echo');
  yield 2;
  d.richRock(2, -9);
  d.richRock(3, 0);
  d.richRock(2, 9);
  yield 5.5;

  yield* d.boss('echo');
}

export const glass: SectorDef = {
  id: 'glass',
  index: 9,
  name: 'Glass Sea',
  place: 'A world without a sun',
  text: 'Its sun went out so fast that the waves stood still.',
  boss: 'echo',
  bossName: 'Echo',
  bossTitle: 'It flies like you',
  threats: ['prism', 'lash', 'hydra'],
  waves: 10,
  script,
};
