/**
 * How many tries does a level take? A pilot flies it with the ships that a player has. A lost flight goes on at the
 * last checkpoint, exactly like in the game, until the level is won.
 *
 *   npx vitest run --config tools/balance.config.ts tools/tries.ts
 *
 * SECTORS, SEEDS, DIFFICULTY, PILOT and LEVEL work as in tools/ladder.ts. The second line says where the flights were
 * lost: the wave, 11 is the boss. MOST is the number of tries after which a pilot gives up.
 */
import { test } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import type { Checkpoint, DifficultyId, SectorId } from '@/sim/types';
import { makeRun, PILOTS, playWithBot, usualPlane, type PilotId } from '../tests/helpers';

const sectors = (process.env.SECTORS?.split(',') ?? SECTOR_ORDER) as SectorId[];
const seeds = Number(process.env.SEEDS ?? 8);
const most = Number(process.env.MOST ?? 12);
const lv = process.env.LEVEL === undefined ? undefined : Number(process.env.LEVEL);
const difficulty = (process.env.DIFFICULTY ?? 'medium') as DifficultyId;
const who = (process.env.PILOT ?? 'average') as PilotId;

for (const sector of sectors) {
  test(
    sector,
    () => {
      const tries: number[] = [];
      const lost: string[] = [];
      let time = 0;
      let first = 0;
      let deaths = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        let from: Checkpoint | undefined;
        const places: number[] = [];
        for (let k = 1; k <= most; k++) {
          const w = makeRun({
            ...usualPlane(sector, lv),
            seed: seed * 100 + k,
            difficulty,
            tries: k - 1,
            ...(from && { from }),
          });
          const r = playWithBot(w, 700, PILOTS[who]());
          time += r.seconds;
          if (k === 1) {
            deaths += w.stats.deaths;
            first += r.seconds;
          }
          if (w.phase === 'complete') {
            tries.push(k);
            break;
          }
          places.push(w.boss ? 11 : w.waveIndex);
          from = w.checkpoint ?? undefined;
          if (k === most) tries.push(most + 1);
        }
        lost.push(places.join('.') || '-');
      }
      const sorted = [...tries].sort((a, b) => a - b);
      const mean = tries.reduce((a, b) => a + b, 0) / seeds;
      console.log(
        `${sector.padEnd(9)} ${difficulty} ${who}: first try ${tries.filter((k) => k === 1).length} of ${seeds}` +
          ` | tries ${mean.toFixed(1)} on average, ${sorted[Math.floor(seeds / 2)]} in the middle, ${sorted.at(-1)} at most` +
          ` | first flight ${(first / seeds).toFixed(0)} s, ${(deaths / seeds).toFixed(1)} ships lost | ${(time / seeds / 60).toFixed(1)} min` +
          `\n${sector.padEnd(9)} lost in ${lost.join('  ')}`,
      );
    },
    600_000,
  );
}
