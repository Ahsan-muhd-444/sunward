/**
 * Is it the player's own fault? A beginner flies each sector, and every hit is written down: what it was, and how long
 * one could see it coming.
 *
 *   npx vitest run --config tools/balance.config.ts tools/fair.ts
 *
 * SECTORS, DIFFICULTY and SEEDS work as in tools/ladder.ts, PILOT picks another pilot. LIVES=own gives the pilot only
 * the ships that a player has.
 */
import { test } from 'vitest';
import { SECTOR_ORDER } from '@/content/sectors';
import type { DifficultyId, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { makeRun, PILOTS, playWithBot, usualPlane, type PilotId } from '../tests/helpers';

const sectors = (process.env.SECTORS?.split(',') ?? SECTOR_ORDER) as SectorId[];
const seeds = Number(process.env.SEEDS ?? 6);
const difficulty = (process.env.DIFFICULTY ?? 'medium') as DifficultyId;
const own = process.env.LIVES === 'own';
const pilot = PILOTS[(process.env.PILOT ?? 'beginner') as PilotId];

interface Hit {
  what: string;
  /** Seconds from the first sign to the hit. */
  seen: number;
  wave: number;
  time: number;
}

/** What touches the ship right now, and since when it could be seen. */
const culprit = (w: World, since: Map<number, number>): { what: string; seen: number } => {
  const { player: p } = w;
  let best = { what: '?', seen: 0 };
  let room = Infinity;
  const look = (what: string, id: number, x: number, z: number, r: number): void => {
    const d = Math.hypot(x - p.x, z - p.z) - r;
    if (d >= room) return;
    room = d;
    best = { what, seen: w.time - (since.get(id) ?? w.time) };
  };
  w.rocks.forEach((r) => look(`rock ${r.size}`, r.id, r.x, r.z, r.r));
  w.enemies.forEach((e) => look(e.kind, e.id, e.x, e.z, e.r));
  w.hostile.forEach((s) => look(`shot ${s.kind}`, s.id, s.x, s.z, s.r));
  w.boss?.parts.forEach((part) => part.state !== 'dead' && look('boss', part.id, part.x, part.z, part.r));
  w.beams.forEach((b) => {
    if (b.age < b.warm) return;
    const side = (p.x - b.x) * -Math.cos(b.heading) + (p.z - b.z) * Math.sin(b.heading);
    if (Math.abs(side) - b.width / 2 < Math.min(room, 1.2)) {
      room = -1;
      best = { what: 'beam', seen: b.age };
    }
  });
  return best;
};

for (const sector of sectors) {
  test(
    sector,
    () => {
      const hits: Hit[] = [];
      let won = 0;
      let lost = 0;
      const reached: number[] = [];
      const first: number[] = [];
      for (let seed = 1; seed <= seeds; seed++) {
        const w = makeRun({ ...usualPlane(sector), seed, difficulty, ...(own ? {} : { lives: 99 }) });
        const since = new Map<number, number>();
        let hurt = 0;
        let before = { what: '?', seen: 0 };
        playWithBot(w, 700, pilot(), (x) => {
          const taken = x.stats.hullDamage + x.stats.shieldDamage;
          if (taken > hurt) {
            hits.push({ ...before, wave: x.boss ? 11 : x.waveIndex, time: x.time });
            if (hurt === 0) first.push(x.time);
          }
          hurt = taken;
          // On the screen, and at the height of the ship.
          const see = (it: { id: number; y: number; z: number }): void => {
            if (it.z > -52 && Math.abs(it.y) < 6 && !since.has(it.id)) since.set(it.id, x.time);
          };
          x.rocks.forEach(see);
          x.enemies.forEach(see);
          x.hostile.forEach(see);
          before = culprit(x, since);
        });
        if (w.phase === 'complete') won++;
        lost += w.stats.deaths;
        reached.push(w.phase === 'complete' ? 12 : w.boss ? 11 : w.waveIndex);
      }
      const kinds = new Map<string, Hit[]>();
      for (const h of hits) kinds.set(h.what, [...(kinds.get(h.what) ?? []), h]);
      const late = hits.filter((h) => h.seen < 0.6).length;
      console.log(
        [
          `${sector} on ${difficulty}: won ${won} of ${seeds}, ships lost ${(lost / seeds).toFixed(1)}, hits ${(hits.length / seeds).toFixed(1)} per flight`,
          `  first hit after ${first.map((t) => t.toFixed(0)).join(' ')} s, furthest wave ${reached.join(' ')} (11 is the boss, 12 is won)`,
          `  ${late} of ${hits.length} hits had less than 0.6 s of warning`,
          ...[...kinds]
            .sort((a, b) => b[1].length - a[1].length)
            .map(([what, list]) => {
              const seen = list.map((h) => h.seen).sort((a, b) => a - b);
              const at = (part: number): string => seen[Math.floor(part * (seen.length - 1))]!.toFixed(2);
              return `  ${what.padEnd(12)} ${String(list.length).padStart(4)}   seen for ${at(0)} at least, ${at(0.1)}, ${at(0.5)} in the middle`;
            }),
          `  per wave ${Array.from({ length: 11 }, (_, i) => (hits.filter((h) => h.wave === i + 1).length / seeds).toFixed(1)).join('  ')}`,
        ].join('\n'),
      );
    },
    600_000,
  );
}
