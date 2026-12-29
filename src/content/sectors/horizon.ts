import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { pair, type SectorDef } from './def';

const WAVES = 10;

/** The same six Mites as on the very first day. Then the hole begins to pull. */
function* one(d: Director): Script {
  d.radio('horizon.start');
  if (d.w.config.friends) d.radio('horizon.friends');
  yield 1;

  d.wave(1, WAVES);
  yield* d.squad('mite', 'swoop', 6);
  yield 1.4;
  yield* d.pincer('mite', 'serpent', 12, { gap: 0.16, shooters: 5, speed: 29 });
  yield 0.8;
  yield* d.station(
    'dart',
    [
      [-13, -32],
      [-4, -36],
      [4, -36],
      [13, -32],
    ],
    { gap: 0.25 },
  );
  yield 1.4;
  yield* d.station('hornet', pair(11, -30), { gap: 0.4, elite: true });
  yield d.cleared(11);

  d.wave(2, WAVES);
  d.radio('horizon.tide');
  yield 0.6;
  d.also(d.tide(15.6));
  yield 5.4;
  yield* d.squad('mite', 'hook', 10, { gap: 0.2, shooters: 6, speed: 27 });
  yield 1;
  yield* d.station('hound', pair(11, -31), { gap: 0.5 });
  yield d.cleared(13);
}

/** Rocks that fall up. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  if (d.w.config.truce) d.radio('horizon.truce');
  yield 0.6;
  yield* d.fallers(4, { gap: 1 });
  yield 1.6;
  yield* d.station('needle', pair(11, -43), { gap: 0.6, elite: true });
  yield 2.4;
  yield* d.fallers(7, { gap: 0.6 });
  yield* d.squad('mite', 'serpent', 12, { gap: 0.18, shooters: 6, speed: 28 });
  yield d.cleared(12);

  d.wave(4, WAVES);
  d.mirrors(20);
  yield* d.weavers(3, { gap: 0.5, elite: true });
  yield 3;
  yield* d.station('hornet', pair(13, -29), { gap: 0.4, elite: true });
  yield 3;
  yield* d.pincer('mite', 'boomerang', 10, { gap: 0.18, shooters: 5, speed: 28 });
  yield 1;
  yield* d.station('hound', pair(8, -32), { gap: 0.5, elite: true });
  yield d.cleared(15);
}

/** Rocks from both ends of the world, and no ground to stand on. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.radio('horizon.lucy2');
  d.also(d.tide(18.2, { strength: 6 }));
  d.also(d.rocks(16, 2.5, { sizes: [4, 5, 4, 0.6], speed: [17, 26], drift: 4 }));
  yield 2.4;
  yield* d.fallers(8, { gap: 0.7 });
  yield* d.station('hornet', pair(13, -29), { elite: true, gap: 0.4 });
  yield 2;
  yield* d.comets(5, { gap: 0.8 });
  d.richRock(2);
  yield d.cleared(10);

  d.wave(6, WAVES);
  yield* d.veil(3, { gap: 1.6 });
  yield* d.station('hydra', pair(7, -33), { gap: 1.6, elite: true });
  yield 3;
  yield* d.beat(8, { rush: 0.75 });
  yield* d.pincer('mite', 'loop', 9, { gap: 0.2, shooters: 5, speed: 27 });
  yield d.cleared(15);

  d.wave(7, WAVES);
  yield* d.station('prism', pair(9, -33), { gap: 4 });
  yield 3;
  yield* d.station(
    'dart',
    [
      [-13, -32],
      [-6, -35],
      [6, -35],
      [13, -32],
    ],
    { gap: 0.25, elite: true },
  );
  yield 2;
  yield* d.bolts(8, { gap: 0.5 });
  yield* d.pincer('mite', 'serpent', 10, { gap: 0.18, shooters: 5, speed: 29 });
  yield d.cleared(18);
}

/** The whole road once more, from the ice to the glass. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  d.radio('horizon.last');
  d.also(d.tide(13, { strength: 6 }));
  yield* d.station('bulwark', pair(12, -25), { gap: 0.5, elite: true });
  yield 3;
  yield* d.station('hound', pair(7, -33), { gap: 0.5, elite: true });
  yield 3;
  yield* d.lashes(2, { gap: 2.2, elite: true });
  yield 2;
  yield* d.pincer('mite', 'swoop', 10, { gap: 0.17, shooters: 5, speed: 29 });
  yield d.cleared(18);

  d.wave(9, WAVES);
  // Rime, Tempest, Foundry, Cinder, Corona.
  yield* d.comets(5, { gap: 0.8 });
  yield* d.station('hornet', pair(9, -31), { elite: true, gap: 0.4 });
  yield* d.bolts(7, { gap: 0.5 });
  d.also(d.squad('mite', 'dive', 9, { gap: 0.3, stagger: 1.5, shooters: 4 }));
  yield* d.press(5, { lane: 10 });
  yield* d.wall(-6, { speed: 19, width: 9 });
  yield 1.8;
  yield* d.wall(7, { speed: 20, width: 9 });
  yield 2.4;
  yield* d.sweep();
  // The Wake, Beacon, the Nest, the Glass Sea.
  d.also(d.station('dart', pair(10, -34), { gap: 0.5, elite: true }));
  yield* d.threads(6);
  yield* d.beat(6, { rush: 0.75 });
  yield* d.station('pod', pair(9, -32), { gap: 0.4 });
  yield 2;
  d.mirrors(12);
  yield* d.pincer('mite', 'serpent', 11, { gap: 0.17, shooters: 5, speed: 29 });
  yield* d.station('hydra', [[0, -31]], { elite: true });
  yield d.cleared(16);

  d.wave(10, WAVES);
  d.radio('horizon.voice');
  yield 2;
  d.richRock(2, -10);
  d.richRock(3, -3);
  d.richRock(3, 4);
  d.richRock(2, 11);
  yield 6;
}

/** The end of the road. The hole pulls, and everything that has ever been in the way comes back. */
export const horizon: SectorDef = {
  id: 'horizon',
  index: 10,
  name: 'Event Horizon',
  place: 'Where light does not come back',
  text: 'Every light that they ever took is in there.',
  boss: 'nyx',
  bossName: 'Nyx',
  bossTitle: 'Older than light',
  threats: ['brood', 'hydra', 'hound'],
  fresh: ['stream', 'faller', 'nyx'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
