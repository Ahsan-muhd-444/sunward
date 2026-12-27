/**
 * Balance report: the autopilot plays sectors and prints how it went.
 *
 *   npx vitest run --config tools/balance.config.ts
 *
 * It answers questions such as "how long is a boss fight" and "how often does a ship die".
 */
import { test } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import type { DifficultyId, SectorId } from '@/sim/types';
import { makeRun, playWithBot } from '../tests/helpers';

const difficulty = (process.env.DIFFICULTY ?? 'pilot') as DifficultyId;
const sectors = (process.env.SECTORS?.split(',') ?? SECTOR_ORDER) as SectorId[];
const seeds = Number(process.env.SEEDS ?? 2);
const skill = Number(process.env.SKILL ?? 1);

for (const sector of sectors) {
  test.concurrent(
    `${sector}`,
    () => {
      const upgradesByIndex = SECTOR_ORDER.indexOf(sector);
      const lv = Math.min(5, upgradesByIndex);
      for (let seed = 1; seed <= seeds; seed++) {
        const w = makeRun({
          sector,
          seed,
          difficulty,
          lives: 9,
          upgrades: { hull: lv, shield: lv, regen: lv, damage: lv, rate: lv, missiles: lv, nova: lv },
        });
        const marks: string[] = [];
        let bossAt = 0;
        const r = playWithBot(w, 420, skill, (world) => {
          if (world.boss && !bossAt) {
            bossAt = world.time;
            marks.push(
              `boss at ${bossAt.toFixed(0)}s with lv${world.player.level} ${world.player.weapon} m${world.player.missiles}`,
            );
          }
        });
        const s = w.stats;
        console.log(
          `${sector.padEnd(8)} seed ${seed} ${w.phase.padEnd(8)} ${r.seconds.toFixed(0)}s | ${marks.join(' ')} | bossTime ${s.bossTime.toFixed(0)}s` +
            ` deaths ${s.deaths} hull -${s.hullDamage.toFixed(0)} shield -${s.shieldDamage.toFixed(0)}` +
            ` | kills ${s.kills}/${s.spawned} acc ${((100 * s.hits) / Math.max(1, s.shots)).toFixed(0)}% graze ${s.grazes}` +
            ` | score ${w.score.points} x${s.bestMultiplier} salvage ${s.salvage} pickups ${s.pickups}` +
            ` | peak shots ${r.peak.hostile}/${r.peak.friendly} enemies ${r.peak.enemies} rocks ${r.peak.rocks} pickups ${r.peak.pickups}` +
            (w.boss ? ` | BOSS LEFT phase ${w.boss.phase} hp ${((100 * w.boss.hp) / w.boss.maxHp).toFixed(0)}%` : ''),
        );
      }
    },
    120_000,
  );
}
