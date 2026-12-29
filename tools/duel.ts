/**
 * How often does a pilot win against a boss? Every fight starts at the checkpoint right before it, with the plane and
 * the ships that a player has there.
 *
 *   npx vitest run --config tools/balance.config.ts tools/duel.ts
 *
 * SECTORS, SEEDS, DIFFICULTY, PILOT and LEVEL work as in tools/ladder.ts. SHIPS gives the pilot some more of them.
 */
import { test } from 'vitest';
import { SECTORS, SECTOR_ORDER } from '@/content/sectors';
import type { Checkpoint, DifficultyId, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { makeRun, PILOTS, playWithBot, usualPlane, type PilotId } from '../tests/helpers';

const sectors = (process.env.SECTORS?.split(',') ?? SECTOR_ORDER) as SectorId[];
const seeds = Number(process.env.SEEDS ?? 12);
const lv = process.env.LEVEL === undefined ? undefined : Number(process.env.LEVEL);
const difficulty = (process.env.DIFFICULTY ?? 'medium') as DifficultyId;
const who = (process.env.PILOT ?? 'average') as PilotId;
const more = Number(process.env.SHIPS ?? 0);

/** What a plane looks like after ten waves. */
const arrive = (sector: SectorId, seed: number): Checkpoint => {
  const w = makeRun({ ...usualPlane(sector, lv), seed, difficulty, lives: 99 });
  const pilot = PILOTS[who]();
  while (!w.boss && w.time < 600) {
    w.step(pilot.think(w));
    w.drainEvents();
  }
  return w.checkpoint!;
};

const life = (w: World): number => {
  let hp = 0;
  let all = 0;
  w.boss?.parts.forEach((p) => {
    if (!p.vital) return;
    hp += Math.max(0, p.hp);
    all += p.maxHp;
  });
  return all > 0 ? hp / all : 0;
};

for (const sector of sectors) {
  test(
    sector,
    () => {
      const planes = [1, 2, 3].map((seed) => arrive(sector, seed));
      let won = 0;
      let lost = 0;
      let time = 0;
      let damage = 0;
      const left: string[] = [];
      for (let seed = 1; seed <= seeds; seed++) {
        const from = planes[seed % planes.length]!;
        const w = makeRun({ ...usualPlane(sector, lv), seed: seed * 7, difficulty, from, lives: 3 + more });
        const { hullDamage, shieldDamage, deaths } = w.stats;
        let rest = 1;
        playWithBot(w, 400, PILOTS[who](), (x) => {
          if (x.boss) rest = life(x);
        });
        time += w.stats.bossTime;
        lost += w.stats.deaths - deaths;
        damage += w.stats.hullDamage + w.stats.shieldDamage - hullDamage - shieldDamage;
        if (w.phase === 'complete') won++;
        else left.push(`${Math.round(rest * 100)}%`);
      }
      console.log(
        `${sector.padEnd(9)} ${SECTORS[sector].boss.padEnd(10)} ${difficulty} ${who}: won ${String(won).padStart(2)} of ${seeds}` +
          ` | ${(lost / seeds).toFixed(1)} ships, ${(time / seeds).toFixed(0)} s, ${((damage / time) * 60).toFixed(0)} damage per minute` +
          ` | boss had left ${left.join(' ') || '-'}`,
      );
    },
    600_000,
  );
}
