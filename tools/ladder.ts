/**
 * How hard is each sector? An average player flies all of them.
 *
 *   npx vitest run --config tools/balance.config.ts tools/ladder.ts
 *
 * The ship has the powers and the upgrades that a player brings along into the sector.
 * SEEDS sets the number of flights per sector, SECTORS picks some of them. LEVEL=2 gives every ship the same
 * upgrades, and ROAD=0 takes away the powers from earlier levels. PILOT=good, expert or perfect sends a better pilot.
 * LIVES=own gives every pilot only the ships that a player has, and then counts who has won and with which rank.
 * The second line of each sector shows in which wave the ships were lost, the last number is the boss. The third
 * line shows how much of a whole ship each wave took, in percent.
 */
import { test } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import { rankRun } from '@/game/rank';
import type { DifficultyId, SectorId } from '@/sim/types';
import { makeRun, PILOTS, playWithBot, usualPlane, type PilotId } from '../tests/helpers';

const sectors = (process.env.SECTORS?.split(',') ?? SECTOR_ORDER) as SectorId[];
const seeds = Number(process.env.SEEDS ?? 6);
const lv = process.env.LEVEL === undefined ? undefined : Number(process.env.LEVEL);
const difficulty = (process.env.DIFFICULTY ?? 'medium') as DifficultyId;
const own = process.env.LIVES === 'own';
const pilot = PILOTS[(process.env.PILOT ?? 'average') as PilotId];

for (const sector of sectors) {
  test(
    sector,
    () => {
      let lost = 0;
      let boss = 0;
      let taken = 0;
      let time = 0;
      let bossTime = 0;
      let open = 0;
      const waves: number[] = [];
      const pain: number[] = [];
      const ranks: string[] = [];
      for (let seed = 1; seed <= seeds; seed++) {
        const plane = usualPlane(sector, lv);
        if (process.env.ROAD === '0') plane.cards = [];
        const w = makeRun({ ...plane, seed, difficulty, ...(own ? {} : { lives: 99 }) });
        let before = -1;
        let seen = 0;
        let hurt = 0;
        const r = playWithBot(w, 700, pilot(), (x) => {
          if (x.boss && before < 0) before = x.stats.deaths;
          const all = x.stats.hullDamage + x.stats.shieldDamage;
          const now = x.boss ? 11 : x.waveIndex;
          pain[now] = (pain[now] ?? 0) + (all - hurt) / (x.player.stats.hull + x.player.stats.shield);
          hurt = all;
          if (x.stats.deaths === seen) return;
          seen = x.stats.deaths;
          const at = x.boss ? 11 : x.waveIndex;
          waves[at] = (waves[at] ?? 0) + 1;
        });
        lost += w.stats.deaths;
        boss += w.stats.deaths - Math.max(0, before);
        taken += w.stats.hullDamage + w.stats.shieldDamage;
        time += r.seconds;
        bossTime += w.stats.bossTime;
        if (w.phase !== 'complete') open++;
        else {
          const { rank, points, lines } = rankRun(w.stats, w.config.stats.hull, sector);
          ranks.push(
            `${rank}${points} (${lines.map((l) => Math.round(l.part * l.max)).join(' ')}, -${w.stats.deaths})`,
          );
        }
      }
      const n = seeds;
      console.log(
        `${sector.padEnd(9)} ships lost ${(lost / n).toFixed(1).padStart(5)} (boss ${(boss / n).toFixed(1)})` +
          ` damage ${(taken / n).toFixed(0).padStart(5)} per minute ${((taken / time) * 60).toFixed(0).padStart(4)}` +
          ` | ${(time / n).toFixed(0)} s, boss ${(bossTime / n).toFixed(0)} s${own ? ` | WON ${n - open} of ${n}` : open ? ` | ${open} NOT FINISHED` : ''}` +
          `\n${sector.padEnd(9)} per wave   ${Array.from({ length: 11 }, (_, i) => ((waves[i + 1] ?? 0) / n).toFixed(1).padStart(4)).join(' ')}` +
          `\n${sector.padEnd(9)} pain       ${Array.from({ length: 11 }, (_, i) => (((pain[i + 1] ?? 0) / n) * 100).toFixed(0).padStart(4)).join(' ')}` +
          (own ? `\n${sector.padEnd(9)} ranks      ${ranks.join('  ')}` : ''),
      );
    },
    600_000,
  );
}
