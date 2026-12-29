import type { Script } from '@/core/script';
import { endless, SECTORS } from '@/content/sectors';
import type { PathId } from '@/content/paths';
import { Director } from './director';
import type { RunConfig } from './types';
import { World } from './world';

/** A calm, endless loop for the title screen. No bosses, no game over. */
function* demo(d: Director): Script {
  const { rng } = d.w;
  const paths: PathId[] = ['swoop', 'serpent', 'loop', 'boomerang', 'hook'];
  d.also(d.rocks(100_000, 0.8, { sizes: [4, 4, 2, 0.3] }));
  for (;;) {
    yield* d.squad('mite', rng.pick(paths), 7, { mirror: rng.chance(0.5), shooters: 4 });
    yield 2.4;
    if (rng.chance(0.5))
      yield* d.station('hornet', [
        [rng.range(-12, -4), -30],
        [rng.range(4, 12), -30],
      ]);
    else yield* d.weavers(2);
    yield d.cleared(9);
  }
}

/** Wren has something new to say in every try. */
const AGAIN: readonly ((d: Director) => void)[] = [
  (d) => d.radio('again.one'),
  (d) => d.radio('again.two'),
  (d) => d.radio('again.three'),
  (d) => d.radio('again.four'),
];

/** Creates a world and starts the script for its mode. */
export const createRun = (config: RunConfig): World => {
  const w = new World(config);
  const d = new Director(w);
  function* main(): Script {
    // Whoever tries again has heard the first line of the level before.
    const { tries = 0, sector } = config;
    if (tries > 0 && sector !== 'horizon') {
      AGAIN[(tries - 1) % AGAIN.length]!(d);
      w.greeted = true;
    }
    if (config.mode === 'endless') yield* endless(d);
    else if (config.mode === 'demo') yield* demo(d);
    else {
      const { stages, boss } = SECTORS[config.sector];
      const first = config.from?.stage ?? 0;
      for (let i = first; i < stages.length; i++) {
        // Whoever goes on at a gate has already been through it.
        if (i > first) {
          yield* d.gates();
          w.save(i);
        }
        yield* stages[i]!(d);
      }
      w.save(stages.length);
      yield* d.boss(boss, first === stages.length);
      w.setPhase('outro');
    }
  }
  w.script.start(main(), 'main');
  return w;
};
