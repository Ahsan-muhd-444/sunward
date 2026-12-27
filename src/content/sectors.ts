import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import type { BossId, EnemyId, SectorId } from '@/sim/types';
import type { PathId } from './paths';

export interface SectorDef {
  id: SectorId;
  index: number;
  name: string;
  place: string;
  text: string;
  boss: BossId;
  bossName: string;
  bossTitle: string;
  /** New enemies shown in the briefing. */
  threats: EnemyId[];
  waves: number;
  script: (d: Director) => Script;
}

/** Safe lanes between the columns of a barrage. The second set burns where the first one was safe. */
const LANES_A = [-18, -10, -2, 6, 14];
const LANES_B = [-14, -6, 2, 10, 18];
/** The same from the side. */
const ROWS_A = [-19, -11, -3, 5];
const ROWS_B = [-15, -7, 1];

function* rime(d: Director): Script {
  const n = 10;
  d.radio('rime.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.rocks(11, 1.5, { sizes: [5, 4, 1, 0], speed: [9, 14] });
  d.richRock(1, 0);
  yield 2.6;

  d.wave(2, n);
  d.radio('rime.mites');
  yield* d.squad('mite', 'swoop', 6);
  yield 1.6;
  yield* d.squad('mite', 'swoop', 6, { mirror: true });
  yield 1.8;
  d.also(d.rocks(8, 0.8, { sizes: [3, 3, 1, 0] }));
  yield* d.squad('mite', 'serpent', 8, { gap: 0.2 });
  yield d.cleared(6);

  d.wave(3, n);
  d.radio('rime.darts');
  yield* d.station(
    'dart',
    [
      [-9, -33],
      [9, -33],
    ],
    { gap: 0.7 },
  );
  yield 2.4;
  yield* d.squad('mite', 'dive', 5, { stagger: 6, gap: 0.12 });
  yield 1;
  yield* d.station(
    'dart',
    [
      [0, -36],
      [-13, -30],
      [13, -30],
    ],
    { gap: 0.5 },
  );
  yield d.cleared(7);

  d.wave(4, n);
  d.radio('rime.walls');
  yield 1.4;
  yield* d.wall(-7, { width: 11, rich: true });
  yield 3;
  yield* d.wall(8, { width: 10, rich: true });
  yield 3;
  yield* d.wall(-2, { width: 10, rich: true });
  yield 5.5;

  d.wave(5, n);
  d.radio('rime.hornets');
  yield* d.station('hornet', [
    [-9, -30],
    [9, -30],
  ]);
  yield 4;
  yield* d.squad('mite', 'hook', 8, { shooters: 4 });
  yield d.cleared(9);

  d.wave(6, n);
  d.radio('rime.storm');
  d.also(d.rocks(15, 2.7, { sizes: [5, 5, 3, 0.7], speed: [12, 20] }));
  yield 5;
  d.richRock(2);
  yield 5;
  yield* d.squad('mite', 'breach', 6, { mirror: true });
  yield 6;

  // A long stream that hardly shoots back: made for a long chain.
  d.wave(7, n);
  d.radio('rime.flock');
  yield* d.squad('mite', 'serpent', 16, { gap: 0.17, shooters: 8 });
  yield 0.6;
  yield* d.squad('mite', 'serpent', 16, { gap: 0.17, shooters: 8, mirror: true });
  yield d.cleared(8);

  d.wave(8, n);
  yield* d.pincer('mite', 'swoop', 6, { shooters: 3 });
  yield 1.4;
  yield* d.station('hornet', [
    [0, -34],
    [-12, -27],
    [12, -27],
  ]);
  yield 3.5;
  yield* d.station(
    'dart',
    [
      [-6, -36],
      [6, -36],
      [-15, -34],
      [15, -34],
    ],
    { gap: 0.45 },
  );
  yield d.cleared(11);

  d.wave(9, n);
  yield* d.wall(10, { slant: 0.35 });
  yield 1.2;
  yield* d.station(
    'dart',
    [
      [8, -32],
      [13, -35],
    ],
    { gap: 0.5 },
  );
  yield 2.6;
  yield* d.wall(-10, { slant: -0.35 });
  yield 1.2;
  yield* d.station(
    'dart',
    [
      [-8, -32],
      [-13, -35],
    ],
    { gap: 0.5 },
  );
  yield 3;
  yield d.cleared(7);

  d.wave(10, n);
  d.also(d.rocks(10, 1.4, { sizes: [4, 4, 2, 0] }));
  yield* d.station('hornet', [[0, -31]], { elite: true });
  yield* d.squad('mite', 'loop', 9, { shooters: 3 });
  yield d.cleared(14);
  d.richRock(2, 0);
  yield 2.6;

  yield* d.boss('harrow');
}

function* tempest(d: Director): Script {
  const n = 10;
  d.radio('tempest.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'loop', 7, { shooters: 3 });
  yield 1.6;
  yield* d.squad('mite', 'boomerang', 9, { gap: 0.2, shooters: 4 });
  yield d.cleared(6);

  d.wave(2, n);
  d.radio('tempest.weavers');
  yield* d.weavers(2);
  yield 3.2;
  yield* d.weavers(3);
  yield 1;
  yield* d.squad('mite', 'swoop', 7, { mirror: true, shooters: 3 });
  yield d.cleared(9);

  d.wave(3, n);
  d.radio('tempest.sowers');
  yield* d.sowers(2);
  yield 1.4;
  yield* d.squad('mite', 'dive', 7, { stagger: 5, gap: 0.12 });
  yield 1.5;
  yield* d.sowers(2, { gap: 1 });
  yield d.cleared(9);

  d.wave(4, n);
  d.radio('tempest.fuse');
  yield 0.8;
  yield* d.fuse({ turns: 1.6 });
  yield d.burnt(8);
  yield 0.6;
  yield* d.fuse({ turns: 1.1, swing: 15, mirror: true });
  yield* d.station(
    'dart',
    [
      [-13, -33],
      [13, -33],
    ],
    { gap: 0.4 },
  );
  yield d.burnt(8);
  yield 0.6;
  yield* d.fuse({ turns: 1.5, swing: 14, double: true });
  yield d.burnt(9);

  d.wave(5, n);
  d.also(d.rocks(12, 1.1, { sizes: [4, 3, 2, 0] }));
  yield* d.station('hornet', [
    [-12, -28],
    [0, -34],
    [12, -28],
  ]);
  yield 3;
  yield* d.weavers(2, { swing: 9 });
  yield d.cleared(11);

  d.wave(6, n);
  d.radio('tempest.darts');
  for (let i = 0; i < 4; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    yield* d.station(
      'dart',
      [
        [-14 * s, -34],
        [-5 * s, -31],
        [6 * s, -35],
      ],
      { gap: 0.35 },
    );
    yield 0.9;
  }
  d.richRock(2);
  yield d.cleared(6);

  d.wave(7, n);
  d.radio('tempest.needles');
  yield* d.station(
    'needle',
    [
      [-11, -40],
      [11, -40],
    ],
    { gap: 0.8 },
  );
  yield 2.5;
  yield* d.squad('mite', 'serpent', 10, { gap: 0.19, shooters: 4 });
  yield d.cleared(12);

  d.wave(8, n);
  d.radio('tempest.guns');
  yield 1.6;
  yield* d.barrage(LANES_A);
  yield 2;
  yield* d.barrage(LANES_B);
  yield 1.6;
  d.also(d.squad('mite', 'boomerang', 10, { gap: 0.22 }));
  yield* d.barrage(LANES_A);
  yield 1.6;
  yield* d.barrage(LANES_B);
  yield 2.6;
  d.richRock(2);
  yield d.cleared(5);

  d.wave(9, n);
  yield* d.station('hornet', [
    [-13, -29],
    [13, -29],
  ]);
  yield 1.6;
  yield* d.fuse({ turns: 2, swing: 10 });
  yield d.burnt(7);
  yield* d.sowers(2);
  yield 1.5;
  yield* d.fuse({ turns: 2, swing: 10, mirror: true });
  yield d.cleared(11);

  d.wave(10, n);
  yield* d.weavers(2, { elite: true, swing: 8 });
  yield* d.station('hornet', [
    [-14, -30],
    [14, -30],
  ]);
  yield 4;
  yield* d.pincer('mite', 'swoop', 8, { shooters: 2 });
  yield d.cleared(14);
  d.richRock(2, 0);
  yield 2.6;

  yield* d.boss('leviathan');
}

function* foundry(d: Director): Script {
  const n = 10;
  d.radio('foundry.start');
  yield 0.6;

  d.wave(1, n);
  d.also(d.rocks(14, 2, { sizes: [3, 5, 3, 0.4], speed: [11, 18] }));
  yield 3;
  yield* d.pincer('mite', 'breach', 6, { shooters: 3 });
  yield 4;
  yield* d.squad('mite', 'hook', 9, { mirror: true, shooters: 3 });
  yield d.cleared(6);

  d.wave(2, n);
  d.radio('foundry.bulwark');
  yield* d.station('bulwark', [[0, -26]]);
  yield 3;
  yield* d.station('hornet', [
    [-13, -32],
    [13, -32],
  ]);
  yield d.cleared(16);

  // Beams from the side first, then from the front, then both.
  d.wave(3, n);
  d.radio('foundry.cutters');
  yield 1.8;
  yield* d.barrage(ROWS_A, { rows: true });
  yield 1.9;
  yield* d.barrage(ROWS_B, { rows: true });
  yield 1.9;
  yield* d.barrage(LANES_B);
  yield 1.9;
  d.also(d.barrage(ROWS_A, { rows: true, warm: 1.5 }));
  yield* d.barrage(LANES_A, { warm: 1.5 });
  yield 3;

  d.wave(4, n);
  d.also(d.rocks(12, 1.3, { sizes: [3, 4, 2, 0] }));
  yield* d.station(
    'needle',
    [
      [-14, -41],
      [0, -43],
      [14, -41],
    ],
    { gap: 0.9 },
  );
  yield 3;
  yield* d.station(
    'dart',
    [
      [-8, -32],
      [8, -32],
    ],
    { gap: 0.6 },
  );
  yield d.cleared(13);

  d.wave(5, n);
  yield* d.sowers(3, { gap: 1.2 });
  yield 0.5;
  yield* d.station(
    'dart',
    [
      [-14, -30],
      [14, -30],
      [-5, -35],
      [5, -35],
    ],
    { gap: 0.4 },
  );
  yield 2;
  yield* d.squad('mite', 'loop', 10, { shooters: 3 });
  yield d.cleared(10);

  d.wave(6, n);
  d.radio('foundry.brood');
  d.richRock(2);
  yield 1.5;
  yield* d.station('brood', [[0, -37]]);
  yield 8;
  d.also(d.rocks(14, 0.7, { sizes: [4, 3, 1, 0] }));
  yield d.cleared(34);

  d.wave(7, n);
  d.radio('foundry.walls');
  yield 1;
  yield* d.wall(11, { speed: 14, slant: 0.4 });
  yield 2.4;
  yield* d.wall(-11, { speed: 14, slant: -0.4 });
  yield 2.4;
  yield* d.station(
    'dart',
    [
      [-12, -33],
      [0, -36],
      [12, -33],
    ],
    { gap: 0.3 },
  );
  yield* d.wall(0, { speed: 14, rich: true });
  yield 3;
  yield d.cleared(7);

  d.wave(8, n);
  yield* d.station(
    'bulwark',
    [
      [-9, -25],
      [9, -25],
    ],
    { gap: 0.8 },
  );
  yield 2.5;
  yield* d.weavers(3);
  yield d.cleared(18);

  d.wave(9, n);
  yield* d.station('hornet', [
    [-10, -30],
    [10, -30],
  ]);
  yield 1.6;
  for (let i = 0; i < 3; i++) {
    yield* d.barrage(i % 2 === 0 ? ROWS_B : ROWS_A, { rows: true });
    yield 2.3;
  }
  yield d.cleared(9);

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
  yield 4;
  yield* d.pincer('mite', 'boomerang', 7, { shooters: 2 });
  yield d.cleared(16);
  d.richRock(3, 0);
  yield 3.4;

  yield* d.boss('anvil');
}

function* cinder(d: Director): Script {
  const n = 10;
  d.radio('cinder.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'boomerang', 8, { shooters: 2, speed: 26 });
  yield 0.8;
  yield* d.station(
    'dart',
    [
      [-15, -32],
      [-5, -36],
      [5, -36],
      [15, -32],
    ],
    { gap: 0.3 },
  );
  yield d.cleared(8);

  d.wave(2, n);
  yield* d.weavers(4, { gap: 0.5 });
  yield 1.4;
  yield* d.station('hornet', [
    [-10, -31],
    [10, -31],
  ]);
  yield d.cleared(12);

  d.wave(3, n);
  d.radio('cinder.storm');
  d.also(d.rocks(15, 2.6, { sizes: [6, 5, 2, 0.4], speed: [17, 27], drift: 5 }));
  yield 3;
  yield* d.station(
    'needle',
    [
      [-13, -42],
      [13, -42],
    ],
    { gap: 1 },
  );
  yield 11;
  yield d.cleared(6);

  d.wave(4, n);
  yield* d.station(
    'bulwark',
    [
      [-10, -24],
      [10, -24],
    ],
    { gap: 0.6 },
  );
  yield 2;
  for (let i = 0; i < 3; i++) {
    yield* d.station(
      'dart',
      [
        [-12 + i * 4, -34],
        [12 - i * 4, -34],
      ],
      { gap: 0.25 },
    );
    yield 1.3;
  }
  d.richRock(2);
  yield d.cleared(16);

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
  ] as const) {
    yield* d.wall(gap, { speed: 19, slant, rich: slant === 0 });
    yield 2;
  }
  yield 3;

  d.wave(6, n);
  yield* d.station('brood', [[0, -38]]);
  yield 5;
  yield* d.sowers(3, { gap: 2 });
  yield d.cleared(34);

  // Burning strings with beams between them.
  d.wave(7, n);
  yield* d.fuse({ double: true, turns: 1, swing: 15, speed: 8 });
  yield 0.8;
  yield* d.station(
    'needle',
    [
      [-9, -43],
      [9, -43],
    ],
    { gap: 0.8 },
  );
  yield d.burnt(6);
  yield* d.fuse({ double: true, turns: 1.5, swing: 14, speed: 8 });
  yield d.cleared(12);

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
  yield 3;
  yield* d.weavers(2, { elite: true });
  yield d.cleared(18);

  // A curtain of beams with one hole. The hole moves.
  d.wave(9, n);
  yield* d.squad('mite', 'hook', 9, { shooters: 3, speed: 26 });
  yield 1;
  for (const hole of [10, -10, 0, 14, -4]) {
    yield* d.barrage(
      [-18, -14, -10, -6, -2, 2, 6, 10, 14, 18].filter((x) => Math.abs(x - hole) > 4.5),
      { gap: 0.05, warm: 1.4 },
    );
    yield 1.9;
  }
  yield d.cleared(5);

  d.wave(10, n);
  yield* d.station(
    'needle',
    [
      [-16, -40],
      [-5.5, -43],
      [5.5, -43],
      [16, -40],
    ],
    { gap: 0.6 },
  );
  yield 3;
  yield* d.pincer('mite', 'serpent', 9, { shooters: 3, speed: 27 });
  yield 2;
  yield* d.station('bulwark', [[0, -25]], { elite: true });
  yield d.cleared(20);
  d.richRock(2, -5);
  d.richRock(2, 5);
  yield 3;

  yield* d.boss('twins');
}

function* corona(d: Director): Script {
  const n = 10;
  d.radio('corona.start');
  yield 0.6;

  d.wave(1, n);
  yield* d.pincer('mite', 'serpent', 12, { gap: 0.17, shooters: 3, speed: 27 });
  yield 0.5;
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
    { gap: 0.22 },
  );
  yield d.cleared(8);

  d.wave(2, n);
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
  yield 3;
  yield* d.station(
    'needle',
    [
      [-10, -43],
      [10, -43],
    ],
    { gap: 0.7 },
  );
  yield d.cleared(15);

  d.wave(3, n);
  d.radio('corona.guns');
  yield 1.6;
  for (let i = 0; i < 6; i++) {
    yield* d.barrage(i % 2 === 0 ? LANES_A : LANES_B, { warm: 1.1 });
    if (i === 2) d.also(d.squad('mite', 'boomerang', 10, { gap: 0.2, speed: 26 }));
    yield 1.25;
  }
  yield d.cleared(5);

  d.wave(4, n);
  yield* d.station(
    'bulwark',
    [
      [-13, -24],
      [0, -28],
      [13, -24],
    ],
    { gap: 0.4 },
  );
  yield 3;
  yield* d.squad('mite', 'boomerang', 12, { gap: 0.18, shooters: 2, speed: 26 });
  yield d.cleared(20);

  d.wave(5, n);
  d.also(d.rocks(15, 2.3, { sizes: [4, 5, 3, 0.8], speed: [15, 24], drift: 4 }));
  yield 2;
  yield* d.weavers(4, { gap: 0.6 });
  yield 5;
  yield* d.sowers(3, { gap: 1.2, elite: true });
  d.richRock(2);
  yield d.cleared(12);

  d.wave(6, n);
  d.radio('corona.broods');
  yield* d.station(
    'brood',
    [
      [-9, -39],
      [9, -36],
    ],
    { gap: 3 },
  );
  yield d.cleared(40);

  d.wave(7, n);
  yield* d.fuse({ double: true, turns: 1, swing: 16, speed: 9 });
  yield d.burnt(5);
  yield* d.wall(-8, { speed: 17, slant: -0.3 });
  yield 1.8;
  yield* d.wall(8, { speed: 17, slant: 0.3, rich: true });
  yield 1.5;
  yield* d.station(
    'dart',
    [
      [-13, -31],
      [-5, -35],
      [5, -35],
      [13, -31],
    ],
    { gap: 0.25 },
  );
  yield d.cleared(8);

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
  yield 3.5;
  yield* d.station(
    'bulwark',
    [
      [-8, -25],
      [8, -25],
    ],
    { elite: true, gap: 0.8 },
  );
  yield 3;
  yield* d.weavers(3, { elite: true });
  yield d.cleared(24);

  d.wave(9, n);
  d.radio('corona.last');
  yield* d.station(
    'hornet',
    [
      [-10, -31],
      [10, -31],
    ],
    { elite: true },
  );
  yield 1.4;
  for (let i = 0; i < 4; i++) {
    if (i % 2 === 0) yield* d.barrage(ROWS_A, { rows: true, warm: 1.35 });
    else yield* d.barrage(LANES_B, { warm: 1.35 });
    yield 2;
  }
  yield* d.pincer('mite', 'swoop', 10, { gap: 0.18, shooters: 3, speed: 27 });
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

export const SECTORS: Record<SectorId, SectorDef> = {
  rime: {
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
    script: rime,
  },
  tempest: {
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
    script: tempest,
  },
  foundry: {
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
    script: foundry,
  },
  cinder: {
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
    script: cinder,
  },
  corona: {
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
    script: corona,
  },
};

export const SECTOR_ORDER: readonly SectorId[] = ['rime', 'tempest', 'foundry', 'cinder', 'corona'];

/** Every fifth wave of endless mode is a boss, in this order. */
const ENDLESS_BOSSES: readonly BossId[] = ['harrow', 'leviathan', 'anvil', 'twins', 'eclipse'];
export const ENDLESS_BOSS_EVERY = 5;

/** Sector whose scenery is shown for an endless wave. Changes after every boss. */
export const endlessSector = (wave: number): SectorId =>
  SECTOR_ORDER[Math.floor((wave - 1) / ENDLESS_BOSS_EVERY) % SECTOR_ORDER.length]!;

/** Endless mode: buys groups of enemies from a budget that grows with every wave. */
export function* endless(d: Director): Script {
  const { w } = d;
  const { rng } = w;
  const paths: PathId[] = ['swoop', 'serpent', 'hook', 'loop', 'breach', 'boomerang', 'dive'];

  interface Buy {
    cost: number;
    from: number;
    run: (elite: boolean) => Script;
  }
  const spread = (n: number, z: number): [number, number][] =>
    Array.from({ length: n }, (_, i) => [n === 1 ? rng.range(-6, 6) : -14 + (28 * i) / (n - 1), z - rng.range(0, 5)]);
  const shop: Buy[] = [
    { cost: 6, from: 1, run: () => d.squad('mite', rng.pick(paths), 7, { mirror: rng.chance(0.5), shooters: 3 }) },
    { cost: 11, from: 3, run: () => d.pincer('mite', rng.pick(paths), 7, { shooters: 3, speed: 25 }) },
    { cost: 7, from: 1, run: () => d.station('dart', spread(3, -31), { gap: 0.4 }) },
    { cost: 9, from: 2, run: (elite) => d.station('hornet', spread(elite ? 1 : 2, -28), { elite }) },
    { cost: 9, from: 3, run: (elite) => d.weavers(elite ? 1 : 3, { elite }) },
    { cost: 10, from: 4, run: (elite) => d.sowers(elite ? 1 : 2, { elite }) },
    { cost: 11, from: 5, run: (elite) => d.station('needle', spread(elite ? 1 : 2, -39), { elite, gap: 0.8 }) },
    { cost: 13, from: 6, run: (elite) => d.station('bulwark', spread(elite ? 1 : 2, -24), { elite, gap: 0.6 }) },
    { cost: 26, from: 8, run: () => d.station('brood', [[rng.range(-7, 7), -37]]) },
  ];

  d.radio('endless.start');
  yield 0.8;
  for (let wave = 1; ; wave++) {
    w.pressure = (wave - 1) * 0.75;
    d.wave(wave, 0);
    if (wave % ENDLESS_BOSS_EVERY === 0) {
      const round = wave / ENDLESS_BOSS_EVERY - 1;
      yield* d.boss(ENDLESS_BOSSES[round % ENDLESS_BOSSES.length]!);
      d.richRock(2, 0);
      yield 2.5;
      continue;
    }
    if (rng.chance(0.55)) {
      d.also(d.rocks(14, 0.8 + Math.min(2.2, wave * 0.12), { sizes: [4, 4, 2, wave > 6 ? 0.5 : 0] }));
    }
    let budget = 15 + wave * 5.5;
    while (budget > 0) {
      const options = shop.filter((b) => b.from <= wave && b.cost <= budget + 4);
      if (options.length === 0) break;
      const buy = rng.pick(options);
      const elite = wave > 6 && rng.chance(Math.min(0.5, (wave - 6) * 0.05));
      budget -= buy.cost * (elite ? 1.3 : 1);
      yield* buy.run(elite);
      yield 1.1;
      // Do not flood the screen: wait while too much is already there.
      const cap = 22 + wave * 2.4;
      let patience = 7;
      yield () => {
        patience -= 1 / 120;
        return patience <= 0 || d.threat() < cap;
      };
    }
    yield d.cleared(12);
    if (wave % 2 === 0) d.richRock(rng.int(1, 2) as 1 | 2);
    yield 1.4;
  }
}
