import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';
import * as school from './school';

const WAVES = 8;

/** Flying, shooting, and the one wall that only a dash gets through. */
function* one(d: Director): Script {
  const { w } = d;
  d.radio('rime.start');
  w.script.start(school.shield(d), 'lesson');
  yield 0.6;
  yield* school.move(d);
  yield* school.shoot(d);

  d.wave(1, WAVES);
  yield* d.rocks(9, 1.2, { sizes: [5, 4, 0, 0], speed: [9, 13], drift: 1 });
  yield* school.collect(d);
  yield* d.rocks(6, 1.6, { sizes: [4, 4, 1, 0], speed: [11, 16], drift: 2 });
  d.richRock(1, 0);
  yield 2;
  if (w.lessons.has('dash')) yield* school.dash(d);
  else yield* d.veil(1, { gap: 5 });
  w.script.start(school.gates(d), 'lesson');
}

/** Mites come in groups, and a Dart comes straight at you. */
function* two(d: Director): Script {
  const { w } = d;
  d.wave(2, WAVES);
  d.radio('rime.mites');
  yield* d.squad('mite', 'swoop', 6);
  yield d.cleared(6);
  yield* d.squad('mite', 'swoop', 8, { mirror: true, shooters: 4 });
  yield 1.4;
  yield* d.squad('mite', 'serpent', 9, { shooters: 4 });
  yield d.cleared(7);
  if (w.lessons.has('nova')) yield* school.nova(d);
  else yield* d.pincer('mite', 'loop', 6, { shooters: 4 });
  yield d.cleared(6);

  d.wave(3, WAVES);
  d.radio('rime.darts');
  yield* d.station('dart', [[0, -32]]);
  yield d.cleared(8);
  yield* d.station('dart', pair(8, -33), { gap: 1 });
  yield d.cleared(7);
  yield* d.squad('mite', 'dive', 6, { stagger: 5, gap: 0.16, shooters: 4 });
  yield 1;
  yield* d.station('dart', pair(11, -32), { gap: 0.8 });
  yield d.cleared(7);
}

/** Overdrive, and rocks that are faster than anything else out here. */
function* three(d: Director): Script {
  d.wave(4, WAVES);
  d.radio('rime.flock');
  yield* school.overdrive(d);
  yield* d.squad('mite', 'serpent', 12, { gap: 0.2, shooters: 6 });
  yield 0.8;
  yield* d.squad('mite', 'serpent', 12, { gap: 0.2, shooters: 6, mirror: true });
  yield d.cleared(7);

  d.wave(5, WAVES);
  d.radio('rime.comets');
  yield* d.comets(1, { gap: 2.6 });
  yield* d.comets(3, { gap: 1.5 });
  d.also(d.rocks(8, 1.4, { sizes: [4, 5, 1, 0], speed: [11, 17] }));
  yield 1;
  yield* d.comets(4, { gap: 1.3 });
  yield 2;
  d.richRock(2);
  yield 1.6;

  d.wave(6, WAVES);
  yield* d.pincer('mite', 'boomerang', 6, { gap: 0.22, shooters: 3 });
  yield 1.6;
  yield* d.station('dart', pair(9, -33), { gap: 0.7 });
  yield d.cleared(6);
  yield* d.veil(1, { gap: 1.6 });
  yield* d.squad('mite', 'hook', 8, { shooters: 4 });
  yield d.cleared(7);
}

/** The first one that aims. Then everything at once, and a moment to breathe before the gatekeeper. */
function* four(d: Director): Script {
  d.wave(7, WAVES);
  d.radio('rime.hornets');
  yield* d.station('hornet', [[0, -30]]);
  yield d.cleared(9);
  yield* d.station('hornet', pair(9, -30), { gap: 0.8 });
  yield 3;
  yield* d.squad('mite', 'swoop', 8, { shooters: 4 });
  yield d.cleared(9);

  d.wave(8, WAVES);
  d.radio('rime.storm');
  d.also(d.rocks(10, 1.5, { sizes: [4, 5, 2, 0], speed: [12, 18] }));
  yield 1.5;
  yield* d.station('hornet', pair(11, -29), { gap: 0.6 });
  yield 3;
  yield* d.pincer('mite', 'swoop', 7, { shooters: 4 });
  yield 1.5;
  yield* d.comets(4, { gap: 1.1 });
  yield* d.station('dart', pair(7, -34), { gap: 0.6 });
  yield d.cleared(10);
  d.richRock(2, -6);
  d.richRock(2, 6);
  yield 5;
}

/** The first level. It teaches everything that a pilot has to know, and it is fair to somebody who knows nothing. */
export const rime: SectorDef = {
  id: 'rime',
  index: 1,
  name: 'Rime Belt',
  place: 'Outer ice ring',
  text: 'The cold edge of the system. The Shroud left scouts here to keep it quiet.',
  boss: 'harrow',
  bossName: 'Harrow',
  bossTitle: 'Gatekeeper of the ice',
  threats: ['mite', 'dart', 'hornet'],
  fresh: ['rock', 'veil', 'mite', 'dart', 'comet', 'hornet', 'harrow'],
  waves: WAVES,
  gates: [1, 3, 6],
  stages: [one, two, three, four],
};
