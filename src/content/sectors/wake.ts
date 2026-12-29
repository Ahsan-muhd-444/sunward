import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, type SectorDef } from './def';

const WAVES = 10;

/** Behind the sun. Threads of light pull the pieces along, and they sway. */
function* one(d: Director): Script {
  d.radio('wake.start');
  yield 0.6;

  d.wave(1, WAVES);
  yield* d.pincer('mite', 'serpent', 9, { gap: 0.18, shooters: 5, speed: 27 });
  yield 1;
  yield* d.station(
    'dart',
    [
      [-12, -33],
      [0, -36],
      [12, -33],
    ],
    { gap: 0.4 },
  );
  yield 1.4;
  yield* d.comets(4, { gap: 0.9 });
  yield d.cleared(8);

  d.wave(2, WAVES);
  d.radio('wake.threads');
  yield 1;
  d.also(
    (function* (): Script {
      yield 5;
      yield* d.squad('mite', 'dive', 7, { gap: 0.3, shooters: 4 });
    })(),
  );
  yield* d.threads(9);
  yield d.cleared(7);
}

/** A ship whose shots follow, and two ships with a beam between them. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('wake.hounds');
  yield* d.station('hound', [[0, -33]]);
  yield d.cleared(11);
  yield* d.station('hound', pair(9, -31), { gap: 1 });
  yield 3;
  yield* d.squad('mite', 'hook', 10, { gap: 0.2, shooters: 5, speed: 27 });
  yield d.cleared(12);

  d.wave(4, WAVES);
  d.radio('wake.lashes');
  yield* d.lashes(1);
  yield d.cleared(10);
  d.also(d.lashes(2, { gap: 2.6 }));
  yield 2;
  yield* d.station('hornet', pair(13, -29), { gap: 0.5, elite: true });
  yield 2;
  yield* d.pincer('mite', 'boomerang', 8, { gap: 0.18, shooters: 4, speed: 27 });
  yield d.cleared(13);
}

/** What is left of the shell, and it does not move out of the way. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.also(d.rocks(14, 2.2, { sizes: [3, 5, 4, 0.6], speed: [17, 25], drift: 4 }));
  yield 1.4;
  yield* d.comets(5, { gap: 0.8 });
  yield* d.weavers(3, { gap: 0.6 });
  yield 3;
  yield* d.station('hornet', pair(11, -30), { elite: true, gap: 0.5 });
  d.richRock(2);
  yield d.cleared(10);

  d.wave(6, WAVES);
  d.also(d.threads(13, { count: 5, sway: 4.2 }));
  yield 3;
  yield* d.station('needle', pair(8, -42), { gap: 1 });
  yield 3;
  yield* d.squad('mite', 'breach', 9, { gap: 0.22, shooters: 5, speed: 26 });
  yield 2;
  yield* d.station('dart', pair(5, -35), { gap: 0.4 });
  yield d.cleared(12);

  d.wave(7, WAVES);
  yield* d.veil(2, { gap: 2 });
  yield* d.station('hound', pair(10, -32), { gap: 0.6 });
  yield 2.4;
  yield* d.bolts(8, { gap: 0.5 });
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
  yield d.cleared(13);
}

/** Everything of the Wake at the same time, and then a voice. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  yield* d.station('bulwark', pair(11, -25), { gap: 0.6 });
  yield 2;
  yield* d.lashes(2, { gap: 2.4, elite: true });
  yield 2;
  yield* d.pincer('mite', 'loop', 9, { gap: 0.18, shooters: 5, speed: 27 });
  yield d.cleared(16);

  d.wave(9, WAVES);
  d.also(d.threads(15, { count: 5, sway: 4.2 }));
  yield 2.4;
  yield* d.pincer('mite', 'serpent', 10, { gap: 0.2, shooters: 5, speed: 27 });
  yield* d.station('hound', pair(11, -31), { gap: 0.5, elite: true });
  yield 5;
  yield* d.weavers(2);
  yield 2;
  yield* d.barrage(LANES_A, { warm: 1.35 });
  yield 1.6;
  yield* d.barrage(LANES_B, { warm: 1.35 });
  yield d.cleared(11);

  d.wave(10, WAVES);
  d.radio('wake.voice');
  yield 2;
  d.richRock(2, -9);
  d.richRock(3, 0);
  d.richRock(2, 9);
  yield 5.5;
}

/** The pieces of the shell are on their way, and whoever follows them flies through what holds them together. */
export const wake: SectorDef = {
  id: 'wake',
  index: 6,
  name: 'The Wake',
  place: 'Behind the sun',
  text: 'The pieces of the shell did not fall into the sun. They left, all in one line.',
  boss: 'loom',
  bossName: 'Loom',
  bossTitle: 'It weaves a new night',
  threats: ['hound', 'lash'],
  fresh: ['thread', 'hound', 'lash', 'loom'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
