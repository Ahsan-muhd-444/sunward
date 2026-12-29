import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';

const WAVES = 10;

/** A star that ticks. Every tick burns, and between two ticks there is time to move. */
function* one(d: Director): Script {
  d.radio('beacon.start');
  yield 0.6;

  d.wave(1, WAVES);
  yield* d.station(
    'dart',
    [
      [-13, -32],
      [-4, -36],
      [4, -36],
      [13, -32],
    ],
    { gap: 0.3 },
  );
  yield 1.6;
  yield* d.pincer('mite', 'swoop', 10, { gap: 0.17, shooters: 5, speed: 28 });
  yield 1;
  yield* d.station('hornet', pair(11, -30), { elite: true, gap: 0.5 });
  yield d.cleared(11);

  d.wave(2, WAVES);
  d.radio('beacon.beat');
  yield 1.2;
  yield* d.beat(5);
  yield 0.6;
  d.also(d.squad('mite', 'hook', 9, { gap: 0.3, shooters: 5 }));
  yield* d.beat(7, { rush: 0.85 });
  yield d.cleared(8);
}

/** Three beams that turn. Then the needles, and the tick again. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('beacon.prisms');
  yield* d.station('prism', [[0, -31]]);
  yield d.cleared(16);
  yield* d.station('prism', pair(9, -32), { gap: 3 });
  yield 3;
  yield* d.squad('mite', 'boomerang', 10, { gap: 0.2, shooters: 5, speed: 27 });
  yield d.cleared(18);

  d.wave(4, WAVES);
  yield* d.station('needle', pair(12, -42), { gap: 0.8 });
  yield 3;
  yield* d.beat(6, { rush: 0.85 });
  yield* d.station('hornet', pair(9, -31), { elite: true, gap: 0.5 });
  yield* d.beat(4, { rush: 0.85 });
  yield d.cleared(13);
}

/** Old scrap, old mines, and hounds that do not let the ship stay in the gaps. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.also(d.traffic(12, 2.4));
  yield 1.4;
  yield* d.weavers(3, { gap: 0.5 });
  yield 3;
  yield* d.sowers(2, { gap: 1 });
  yield 1;
  yield* d.comets(5, { gap: 0.8 });
  d.richRock(2);
  yield d.cleared(12);

  d.wave(6, WAVES);
  yield* d.station('hound', pair(12, -30), { gap: 0.6, elite: true });
  yield 2.4;
  yield* d.beat(9, { rush: 0.8 });
  yield* d.veil(2, { gap: 1.8 });
  yield d.cleared(12);

  d.wave(7, WAVES);
  yield* d.station('prism', [[0, -32]], { elite: true });
  yield 3.4;
  yield* d.pincer('mite', 'serpent', 9, { gap: 0.18, shooters: 5, speed: 28 });
  yield 1;
  yield* d.station('needle', pair(13, -42), { gap: 0.6 });
  yield 3;
  yield* d.station('hornet', pair(7, -34), { gap: 0.4, elite: true });
  yield d.cleared(20);
}

/** The tick gets faster, and nobody knows why. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  yield* d.station('bulwark', pair(12, -25), { gap: 0.5, elite: true });
  yield 2;
  yield* d.station('hound', [[0, -34]], { elite: true });
  yield 2;
  yield* d.bolts(8, { gap: 0.5 });
  yield* d.station('dart', pair(9, -34), { gap: 0.4 });
  yield d.cleared(18);

  // Faster, and faster, and faster.
  d.wave(9, WAVES);
  d.radio('beacon.fast');
  yield 1;
  d.also(
    (function* (): Script {
      yield 3;
      yield* d.pincer('mite', 'loop', 10, { gap: 0.26, shooters: 5, speed: 27 });
      yield 1;
      yield* d.station('hound', pair(11, -30), { gap: 0.5 });
      yield 4;
      yield* d.station('dart', pair(8, -34), { gap: 0.4 });
      yield 2;
      yield* d.station('hornet', pair(13, -29), { elite: true, gap: 0.4 });
    })(),
  );
  yield* d.beat(16, { rush: 0.62 });
  yield d.cleared(10);
  yield* d.sweep();
  yield 0.8;
  yield* d.sweep({ mirror: true });
  yield d.cleared(6);

  d.wave(10, WAVES);
  d.radio('beacon.voice');
  yield 2;
  d.richRock(2, -8);
  d.richRock(3, 0);
  d.richRock(2, 8);
  yield 5.5;
}

/** The star is dead, but it still ticks. Everything here waits for the next tick, and so does the ship. */
export const beacon: SectorDef = {
  id: 'beacon',
  index: 7,
  name: 'Beacon',
  place: 'A star that was put out',
  text: 'This star went out long before ours did. Something still turns in the middle of it.',
  boss: 'pharos',
  bossName: 'Pharos',
  bossTitle: 'The light that hunts',
  threats: ['prism', 'needle'],
  fresh: ['beat', 'prism', 'pharos'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
