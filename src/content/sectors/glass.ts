import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { LANES_A, LANES_B, pair, type SectorDef } from './def';

const WAVES = 10;

/** Only good ones, one after the other. Then the walls turn to glass. */
function* one(d: Director): Script {
  d.radio('glass.start');
  yield 1.4;

  d.wave(1, WAVES);
  yield* d.station('hornet', pair(10, -31), { gap: 0.8, elite: true });
  yield d.cleared(9);
  yield* d.station('hound', pair(11, -31), { gap: 0.8, elite: true });
  yield 2;
  yield* d.pincer('mite', 'loop', 9, { gap: 0.18, shooters: 4, speed: 28 });
  yield d.cleared(11);

  d.wave(2, WAVES);
  d.radio('glass.mirrors');
  yield 1;
  d.mirrors(15);
  yield 1;
  yield* d.weavers(2, { gap: 0.8 });
  yield 3;
  yield* d.squad('mite', 'serpent', 12, { gap: 0.19, shooters: 6, speed: 27 });
  yield 1;
  yield* d.station('hornet', pair(10, -30), { elite: true, gap: 0.5 });
  yield d.cleared(12);
}

/** Beams do not care about glass. Everything else does. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.also(d.lashes(3, { gap: 2.4, elite: true }));
  yield 3;
  yield* d.station('needle', pair(12, -42), { gap: 0.8, elite: true });
  yield 3;
  yield* d.bolts(7, { gap: 0.5 });
  yield d.cleared(14);

  d.wave(4, WAVES);
  d.mirrors(18);
  yield* d.station(
    'hornet',
    [
      [-15, -28],
      [-5, -33],
      [5, -33],
      [15, -28],
    ],
    { gap: 0.4 },
  );
  yield 4;
  yield* d.station('prism', [[0, -31]]);
  yield 3;
  yield* d.station('dart', pair(12, -32), { gap: 0.5, elite: true });
  yield d.cleared(17);
}

/** A crossing, a duel, and glass again. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.also(d.traffic(13, 2.4));
  yield 1.4;
  yield* d.comets(6, { gap: 0.7 });
  yield 1;
  yield* d.station('hydra', pair(9, -32), { gap: 1 });
  d.richRock(2);
  yield d.cleared(15);

  d.wave(6, WAVES);
  d.radio('glass.elites');
  yield* d.station('hound', pair(11, -30), { gap: 0.6, elite: true });
  yield 3;
  yield* d.veil(3, { gap: 1.7 });
  yield* d.station(
    'dart',
    [
      [-14, -31],
      [-6, -35],
      [6, -35],
      [14, -31],
    ],
    { gap: 0.3, elite: true },
  );
  yield d.cleared(15);

  d.wave(7, WAVES);
  d.mirrors(20);
  yield* d.sowers(2, { gap: 1, elite: true });
  yield 2;
  yield* d.weavers(3, { gap: 0.6, elite: true });
  yield 4;
  yield* d.pincer('mite', 'breach', 9, { gap: 0.2, shooters: 5, speed: 27 });
  yield 1;
  yield* d.station('hornet', pair(12, -29), { gap: 0.5, elite: true });
  yield d.cleared(16);
}

/** What flies over the Glass Sea has been here for a long time. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  yield* d.station('bulwark', pair(13, -25), { gap: 0.5, elite: true });
  yield 3;
  yield* d.station('prism', pair(9, -34), { gap: 3.4 });
  yield 3;
  yield* d.pincer('mite', 'swoop', 10, { gap: 0.17, shooters: 5, speed: 29 });
  yield d.cleared(20);

  d.wave(9, WAVES);
  d.mirrors(25);
  yield* d.pincer('mite', 'serpent', 12, { gap: 0.16, shooters: 5, speed: 29 });
  yield 1;
  yield* d.station('hornet', pair(12, -30), { gap: 0.4, elite: true });
  yield 3;
  for (let i = 0; i < 4; i++) {
    yield* d.barrage(i % 2 === 0 ? LANES_A : LANES_B, { warm: 1.3 });
    yield 1.4;
  }
  yield* d.station('hydra', pair(7, -33), { gap: 0.6, elite: true });
  yield d.cleared(15);

  d.wave(10, WAVES);
  d.radio('glass.echo');
  yield 2;
  d.richRock(2, -9);
  d.richRock(3, 0);
  d.richRock(2, 9);
  yield 5.5;
}

/** Quiet, and full of elites. The walls turn to glass, and no shot is gone before it has been here twice. */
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
  fresh: ['mirror', 'echo'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
