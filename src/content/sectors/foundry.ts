import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, ROWS_A, ROWS_B, type SectorDef } from './def';

const WAVES = 10;

/** Scrap that crosses from both sides, and a ship with a shield. */
function* one(d: Director): Script {
  d.radio('foundry.start');
  yield 0.6;

  d.wave(1, WAVES);
  d.also(d.traffic(13, 1.5));
  yield 6;
  yield* d.squad('mite', 'breach', 7, { shooters: 4 });
  yield 2;
  yield* d.squad('mite', 'hook', 8, { mirror: true, shooters: 5 });
  yield d.cleared(8);

  d.wave(2, WAVES);
  d.radio('foundry.bulwark');
  yield* d.station('bulwark', [[0, -26]]);
  yield d.cleared(12);
  yield* d.station('bulwark', [[0, -25]]);
  yield 2;
  yield* d.station('hornet', pair(12, -31), { gap: 0.7 });
  yield d.cleared(13);
}

/** Beams from far away. First from one gun, then from many. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('foundry.needles');
  yield* d.station('needle', [[0, -41]]);
  yield d.cleared(10);
  yield* d.station('needle', pair(10, -41), { gap: 1.2 });
  yield 2;
  yield* d.squad('mite', 'serpent', 9, { gap: 0.2, shooters: 5 });
  yield d.cleared(10);

  d.wave(4, WAVES);
  d.radio('foundry.cutters');
  yield 1;
  yield* d.barrage(ROWS_A, { rows: true, warm: 1.8 });
  yield 2.2;
  yield* d.barrage(ROWS_B, { rows: true, warm: 1.5 });
  yield 2;
  yield* d.barrage(LANES_B, { warm: 1.5 });
  yield 1.8;
  yield* d.station('dart', pair(8, -33), { gap: 0.6 });
  yield* d.barrage(LANES_A);
  yield 1.6;
  yield* d.barrage(LANES_B);
  yield d.cleared(6);
}

/** The press. The lane moves, and it is not empty. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.radio('foundry.press');
  yield 0.8;
  d.also(d.press(8, { lane: 11 }));
  yield 4;
  yield* d.squad('mite', 'dive', 8, { gap: 0.24, stagger: 2, shooters: 5 });
  yield 5;
  yield* d.station('hornet', pair(9, -31), { gap: 0.6 });
  yield d.cleared(9);

  d.wave(6, WAVES);
  d.richRock(2);
  d.also(d.traffic(12, 1.7));
  yield 2;
  yield* d.station('needle', pair(13, -41), { gap: 1 });
  yield 3;
  yield* d.station('dart', pair(9, -32), { gap: 0.6 });
  yield 1.5;
  yield* d.squad('mite', 'serpent', 9, { gap: 0.2, shooters: 5 });
  yield d.cleared(11);

  d.wave(7, WAVES);
  yield* d.veil(1, { gap: 1.8 });
  yield* d.sowers(3, { gap: 0.9 });
  yield 1;
  yield* d.station('bulwark', pair(8, -25), { gap: 0.8 });
  yield 2;
  yield* d.squad('mite', 'swoop', 9, { shooters: 5 });
  yield 1.5;
  yield* d.station('hornet', pair(12, -31), { gap: 0.7 });
  yield d.cleared(14);
}

/** The whole works. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  yield* d.weavers(4, { gap: 0.6 });
  yield 1.4;
  yield* d.barrage(ROWS_B, { rows: true, warm: 1.5 });
  yield* d.station('needle', pair(7, -42), { gap: 0.8 });
  yield 2;
  yield* d.station('dart', pair(12, -33), { gap: 0.6 });
  yield d.cleared(12);

  d.wave(9, WAVES);
  yield* d.station('hornet', [
    [-12, -29],
    [12, -29],
    [0, -34],
  ]);
  yield 2;
  for (let i = 0; i < 3; i++) {
    yield* d.barrage(i % 2 === 0 ? ROWS_B : ROWS_A, { rows: true, warm: 1.6 });
    yield 1.8;
  }
  d.also(d.squad('mite', 'swoop', 8, { shooters: 4 }));
  yield* d.press(5, { lane: 11 });
  yield d.cleared(7);

  d.wave(10, WAVES);
  yield* d.station('bulwark', [[0, -25]]);
  yield* d.station('needle', pair(14, -42), { gap: 0.8 });
  yield 3;
  yield* d.pincer('mite', 'boomerang', 7, { shooters: 4 });
  yield* d.station('dart', pair(10, -33), { gap: 0.5 });
  yield 2;
  yield* d.station('hornet', pair(6, -30), { gap: 0.7 });
  yield d.cleared(14);
  d.richRock(3, 0);
  yield 4.4;
}

/** Machines: scrap on conveyor belts, cutting beams and a press. All of it runs on time. */
export const foundry: SectorDef = {
  id: 'foundry',
  index: 3,
  name: 'Foundry',
  place: 'Scrap ring',
  text: 'Broken stations, melted down to build the shell. The furnaces are still running.',
  boss: 'anvil',
  bossName: 'Anvil',
  bossTitle: 'The one that builds the dark',
  threats: ['bulwark', 'needle'],
  fresh: ['traffic', 'bulwark', 'needle', 'barrage', 'press', 'anvil'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
