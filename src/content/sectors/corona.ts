import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import { curtain, LANES_A, LANES_B, pair, ROWS_A, type SectorDef } from './def';

const WAVES = 10;

/** The searchlight of the shell. It leaves no corner, so there is only the way through it. */
function* one(d: Director): Script {
  d.radio('corona.start');
  yield 0.6;

  d.wave(1, WAVES);
  yield* d.pincer('mite', 'serpent', 9, { gap: 0.18, shooters: 5, speed: 27 });
  yield 1;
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
  yield d.cleared(8);

  d.wave(2, WAVES);
  d.radio('corona.light');
  yield 1;
  yield* d.sweep({ time: 3.4 });
  yield 2.4;
  yield* d.sweep({ mirror: true, time: 3 });
  yield 1;
  yield* d.station('hornet', pair(10, -30), { gap: 0.6, elite: true });
  yield d.cleared(10);
}

/** Guns from the front and from the side. */
function* two(d: Director): Script {
  d.wave(3, WAVES);
  d.radio('corona.guns');
  yield 1.2;
  for (let i = 0; i < 5; i++) {
    yield* d.barrage(i % 2 === 0 ? LANES_A : LANES_B, { warm: 1.3 });
    if (i === 1) d.also(d.station('hornet', pair(12, -31), { elite: true, gap: 0.5 }));
    // Beams from the side as well, with a longer warning.
    if (i === 3) d.also(d.barrage(ROWS_A, { rows: true, warm: 2.2 }));
    yield 1.5;
  }
  yield d.cleared(8);

  d.wave(4, WAVES);
  yield* d.station('bulwark', pair(10, -25), { gap: 0.6 });
  yield 2;
  yield* d.squad('mite', 'boomerang', 11, { gap: 0.18, shooters: 6, speed: 27 });
  yield 1;
  yield* d.weavers(2, { elite: true });
  yield d.cleared(14);
}

/** Debris of the shell, two Broods, and the light again. */
function* three(d: Director): Script {
  d.wave(5, WAVES);
  d.also(d.rocks(14, 2, { sizes: [4, 5, 3, 0.4], speed: [15, 23], drift: 4 }));
  yield 1.4;
  yield* d.weavers(3, { gap: 0.6 });
  yield 3;
  yield* d.comets(5, { gap: 0.8 });
  yield 1;
  yield* d.station('dart', pair(9, -34), { gap: 0.4 });
  d.richRock(2);
  yield d.cleared(9);

  d.wave(6, WAVES);
  d.radio('corona.broods');
  yield* d.station('brood', pair(9, -37), { gap: 2.4 });
  yield 3;
  yield* d.station('needle', pair(15, -41), { gap: 0.8 });
  yield 2;
  yield* d.bolts(7, { gap: 0.55 });
  yield d.cleared(24);

  d.wave(7, WAVES);
  yield* d.fuse({ double: true, turns: 1, swing: 16, speed: 8.5 });
  yield d.burnt(5);
  yield* d.sweep();
  yield 1.4;
  d.also(d.press(7, { lane: 10 }));
  yield 3;
  yield* d.squad('mite', 'dive', 9, { gap: 0.22, stagger: 2, shooters: 5 });
  yield 3;
  yield* d.veil(2, { gap: 2.4 });
  yield d.cleared(9);
}

/** Everything the Shroud has left. Then a quiet moment before the end. */
function* four(d: Director): Script {
  d.wave(8, WAVES);
  yield* d.station('hornet', pair(12, -28), { elite: true, gap: 0.5 });
  yield 1;
  yield* d.station('needle', [[0, -43]], { elite: true });
  yield 3;
  yield* d.weavers(3, { gap: 0.6 });
  yield d.cleared(14);

  d.wave(9, WAVES);
  d.radio('corona.last');
  yield* d.pincer('mite', 'swoop', 10, { gap: 0.18, shooters: 6, speed: 27 });
  yield 1;
  for (const hole of [-10, 3, 12, -3]) {
    yield* d.barrage(curtain(hole, 5), { gap: 0.04, warm: 1.35 });
    yield 1.4;
  }
  yield* d.sweep({ mirror: true });
  yield* d.station('hornet', pair(9, -31), { elite: true, gap: 0.5 });
  yield* d.bolts(6, { gap: 0.55 });
  yield d.cleared(12);

  d.wave(10, WAVES);
  d.radio('corona.silence');
  yield 2;
  d.richRock(2, -8);
  d.richRock(2, 8);
  d.richRock(3, 0);
  yield 5.5;
}

/** Everything the Shroud has left, at the same time. */
export const corona: SectorDef = {
  id: 'corona',
  index: 5,
  name: 'Corona',
  place: 'Edge of the sun',
  text: 'The shell is almost closed. This is as close as anyone has ever flown.',
  boss: 'eclipse',
  bossName: 'Eclipse',
  bossTitle: 'The last night',
  threats: ['brood', 'bulwark', 'needle'],
  fresh: ['sweep', 'eclipse'],
  waves: WAVES,
  gates: [2, 4, 7],
  stages: [one, two, three, four],
};
