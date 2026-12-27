/**
 * How far does one get in the endless mode?
 *
 *   npx vitest run --config tools/balance.config.ts tools/endless.ts
 *
 * Every pilot flies with the ships that a player has, once with a new plane and once with the plane of somebody who
 * has finished the game. SEEDS sets the number of flights, PILOT picks one pilot (average, good, expert, perfect).
 */
import { test } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { makeRun, PILOTS, playWithBot, usualPlane, type PilotId } from '../tests/helpers';

const seeds = Number(process.env.SEEDS ?? 8);
const pilots = (process.env.PILOT?.split(',') ?? ['average', 'good', 'expert']) as PilotId[];
/** Half an hour. Nobody flies longer than that without a break. */
const LIMIT = 1800;

for (const id of pilots) {
  test(
    id,
    () => {
      for (const [name, sector] of [
        ['new plane', SECTOR_ORDER[0]!],
        ['best plane', SECTOR_ORDER.at(-1)!],
      ] as const) {
        const waves: number[] = [];
        let time = 0;
        for (let seed = 1; seed <= seeds; seed++) {
          const { upgrades, open } = usualPlane(sector);
          const w = makeRun({ mode: 'endless', seed, upgrades: upgrades!, open: open! });
          time += playWithBot(w, LIMIT, PILOTS[id]()).seconds;
          waves.push(w.waveIndex);
        }
        waves.sort((a, b) => a - b);
        const mean = waves.reduce((sum, n) => sum + n, 0) / seeds;
        console.log(
          `${id.padEnd(8)} ${name.padEnd(10)} lost in wave ${mean.toFixed(1).padStart(5)} after ${(time / seeds).toFixed(0).padStart(4)} s` +
            `   (${waves.join(' ')})`,
        );
      }
    },
    900_000,
  );
}
