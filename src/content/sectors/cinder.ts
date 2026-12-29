import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { curtain, pair, type SectorDef } from './def';

const WAVES = 10;

/** Everything is faster here. Then comes a ship that is full of smaller ones. */
function* one(d: Director): Script {
  d.radio('cinder.start');
  yield 0.6;

  d.wave(1, WAVES);
  yield* d.pincer('mite', 'boomerang', 8, { shooters: 5, speed: 26 });
  yield 1;
  yield* d.station('dart', [
    [-12, -33],
    [0, -36],
    [12, -33],
  ]);
  yield 1.4;
  yield* d.comets(4, { gap: 0.9 });
  yield d.cleared(8);

  d.wave(2, WAVES);
  d.radio('cinder.brood');
  yield* d.station('brood', [[0, -37]]);
  yield d.cleared(18);
  yield* d.station('hornet', pair(10, -30), { gap: 0.6 });
  yield 2;
  yield* d.squad('mite', 'serpent', 10, { gap: 0.18, shooters: 6, speed: 26 });
  yield d.cleared(9);
}

/** Walls of slag. Every one of them has a gap. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('cinder.walls');
  yield 1;
  yield* d.wall(-6, { speed: 14, width: 10, rich: true });
  yield 3.4;
  yield* d.wall(8, { speed: 17, width: 9 });
  yield 2;
  yield* d.wall(-8, { speed: 18, width: 9, slant: 0.3 });
  yield 1.8;
  yield* d.wall(5, { speed: 18, width: 9, slant: -0.3, rich: true });
  yield 1.6;
  yield* d.station('dart', pair(9, -34), { gap: 0.5 });
  yield d.cleared(7);

  d.wave(4, WAVES);
  d.radio('cinder.storm');
  d.also(d.rocks(13, 2, { sizes: [6, 5, 2, 0], speed: [16, 24], drift: 4 }));
  yield 2.4;
  yield* d.station('needle', pair(12, -42), { gap: 1 });
  yield 3;
  yield* d.comets(5, { gap: 0.9 });
  yield 3;
  yield d.cleared(6);
}

/** Walls, strings and Broods, one hand in the other. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  for (const [gap, slant] of [
    [-9, 0.3],
    [6, -0.3],
    [-4, 0],
    [11, 0.4],
    [0, 0],
  ] as const) {
    yield* d.wall(gap, { speed: 20, slant, width: 8.5, rich: slant === 0 });
    yield 2;
  }
  yield* d.veil(1, { gap: 1 });
  yield* d.station('hornet', pair(9, -31), { gap: 0.6 });
  yield d.cleared(9);

  d.wave(6, WAVES);
  yield* d.station('brood', [[0, -38]]);
  yield 2.4;
  yield* d.sowers(2, { gap: 1 });
  yield 2;
  yield* d.bolts(7, { gap: 0.55 });
  yield* d.station('dart', pair(10, -35), { gap: 0.4 });
  yield d.cleared(20);

  d.wave(7, WAVES);
  yield* d.fuse({ double: true, turns: 1, swing: 15, speed: 8 });
  yield* d.station('needle', pair(9, -43), { gap: 0.8 });
  yield d.burnt(6);
  yield* d.squad('mite', 'serpent', 12, { gap: 0.18, shooters: 6, speed: 26 });
  yield* d.weavers(2);
  yield d.cleared(10);
}

/** Golden ones, and a curtain of beams with one hole. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  d.radio('cinder.elites');
  yield* d.station('hornet', [[0, -31]], { elite: true });
  yield d.cleared(11);
  yield* d.station('hornet', pair(11, -28), { elite: true, gap: 0.7 });
  yield 2.4;
  yield* d.weavers(2, { elite: true });
  yield d.cleared(13);

  d.wave(9, WAVES);
  yield* d.squad('mite', 'hook', 9, { shooters: 5, speed: 26 });
  yield 1;
  for (const hole of [8, -4, -13, 2, 12]) {
    yield* d.barrage(curtain(hole, 5.5), { gap: 0.04, warm: 1.4 });
    yield 1.3;
  }
  yield* d.station('needle', pair(10, -42), { gap: 0.6 });
  yield d.cleared(9);

  d.wave(10, WAVES);
  yield* d.pincer('mite', 'serpent', 9, { shooters: 5, speed: 27 });
  yield 1.4;
  yield* d.station('bulwark', [[0, -25]], { elite: true });
  yield 2;
  yield* d.comets(5, { gap: 0.8 });
  yield* d.station('dart', pair(9, -34), { gap: 0.4 });
  yield d.cleared(15);
  d.richRock(2, -5);
  d.richRock(2, 5);
  yield 4;
}

/** Speed. Everything in here is faster than in the sectors before, and most of it comes in pairs. */
export const cinder: SectorDef = {
  id: 'cinder',
  index: 4,
  name: 'Cinder',
  place: 'Low burn orbit',
  text: 'A world that is still on fire. Two aces hold the last road to the sun.',
  boss: 'twins',
  bossName: 'Ash and Ember',
  bossTitle: 'Two pilots, one mind',
  threats: ['brood', 'hornet', 'needle'],
  fresh: ['brood', 'wall', 'elite', 'twins'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
