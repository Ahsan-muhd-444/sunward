import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';

const WAVES = 10;

/** Old friends first, then a ship that fires in fans. */
function* one(d: Director): Script {
  d.radio('tempest.start');
  yield 0.6;

  d.wave(1, WAVES);
  yield* d.pincer('mite', 'loop', 6, { shooters: 4 });
  yield 1.2;
  yield* d.station('dart', pair(11, -33), { gap: 0.6 });
  yield 1;
  yield* d.squad('mite', 'boomerang', 9, { gap: 0.22, shooters: 5 });
  yield d.cleared(8);

  d.wave(2, WAVES);
  d.radio('tempest.weavers');
  yield* d.weavers(1);
  yield d.cleared(9);
  yield* d.weavers(2, { gap: 1.2 });
  yield 2.6;
  yield* d.squad('mite', 'swoop', 7, { mirror: true, shooters: 4 });
  yield d.cleared(8);
}

/** Mines: one after the other first, then whole strings of them. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('tempest.sowers');
  yield* d.sowers(1);
  yield d.cleared(9);
  yield* d.sowers(2, { gap: 1.4 });
  yield* d.squad('mite', 'dive', 7, { stagger: 4.5, gap: 0.16, shooters: 4 });
  yield 1;
  yield* d.station('hornet', pair(9, -31), { gap: 0.6 });
  yield d.cleared(9);

  d.wave(4, WAVES);
  d.radio('tempest.fuse');
  yield 0.8;
  yield* d.fuse({ turns: 1.3, length: 30, speed: 6 });
  yield d.burnt(8);
  yield* d.fuse({ turns: 1.1, swing: 15, mirror: true, speed: 7 });
  yield* d.station('dart', pair(12, -33), { gap: 0.6 });
  yield d.burnt(7);
  yield* d.fuse({ turns: 1.5, swing: 14, double: true, speed: 7 });
  yield d.burnt(8);
  yield d.cleared(4);
}

/** Lightning. It always strikes where the ship is, so standing still ends here. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.radio('tempest.bolts');
  yield 1;
  yield* d.bolts(3, { gap: 1 });
  yield 1.4;
  yield* d.bolts(6, { gap: 0.6 });
  yield* d.station('hornet', pair(10, -29), { gap: 0.6 });
  yield 3;
  yield* d.bolts(6, { gap: 0.55 });
  yield d.cleared(8);

  d.wave(6, WAVES);
  d.radio('tempest.darts');
  for (let i = 0; i < 4; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    yield* d.station('dart', [
      [-12 * s, -34],
      [5 * s, -32],
    ]);
    // Lightning takes away the place where one would wait for them.
    if (i % 2 === 1) d.also(d.bolts(3, { gap: 0.7 }));
    yield 1.8;
  }
  d.richRock(2);
  yield d.cleared(7);

  d.wave(7, WAVES);
  yield* d.weavers(3, { gap: 0.7 });
  yield 2;
  yield* d.veil(2, { gap: 2.6 });
  yield* d.squad('mite', 'serpent', 10, { gap: 0.2, shooters: 5 });
  yield* d.station('hornet', pair(12, -30), { gap: 0.6 });
  yield d.cleared(10);
}

/** The storm does all of this at the same time. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  yield* d.sowers(2, { gap: 0.9 });
  yield* d.fuse({ turns: 2, swing: 10, speed: 7.5 });
  yield* d.station('hornet', pair(13, -29), { gap: 0.6 });
  yield d.burnt(7);
  yield d.cleared(8);

  d.wave(9, WAVES);
  d.radio('tempest.guns');
  yield* d.bolts(5, { gap: 0.55 });
  yield* d.pincer('mite', 'boomerang', 8, { shooters: 5 });
  yield 1;
  yield* d.bolts(6, { gap: 0.55 });
  yield* d.weavers(2, { gap: 0.6, swing: 8 });
  d.richRock(2);
  yield d.cleared(9);

  d.wave(10, WAVES);
  yield* d.weavers(4, { gap: 0.6, swing: 8 });
  yield 2.4;
  yield* d.station('hornet', [
    [-13, -29],
    [13, -29],
    [0, -34],
  ]);
  yield 2;
  yield* d.pincer('mite', 'swoop', 8, { shooters: 5 });
  yield* d.bolts(5, { gap: 0.55 });
  yield d.cleared(12);
  d.richRock(2, 0);
  yield 4;
}

/** Fans, mines and lightning that strikes where you are. */
export const tempest: SectorDef = {
  id: 'tempest',
  index: 2,
  name: 'Tempest',
  place: 'Upper storm bands',
  text: 'A gas giant with a storm that never ends. Something long is moving inside it.',
  boss: 'leviathan',
  bossName: 'Leviathan',
  bossTitle: 'What swims in the storm',
  threats: ['weaver', 'sower'],
  fresh: ['weaver', 'sower', 'mine', 'fuse', 'bolt', 'leviathan'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
