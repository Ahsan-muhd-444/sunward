/**
 * Which attack of a boss does the damage? An average player fights every boss with the plane of that sector.
 *
 *   npx vitest run --config tools/balance.config.ts tools/bosses.ts
 *
 * SEEDS sets the number of fights, BOSSES picks some bosses, LEVEL the upgrades of the ship (default: what a
 * player usually has there), PILOT=good, PILOT=expert or PILOT=perfect sends a better pilot.
 */
import { test, vi } from 'vitest';
import { SECTORS, SECTOR_ORDER } from '@/content/sectors';
import { startBoss } from '@/sim/boss';
import type { DifficultyId } from '@/sim/types';
import { emptyRun, PILOTS, playWithBot, usualPlane, type PilotId } from '../tests/helpers';

const now = vi.hoisted(() => ({ attack: '' }));

/** The name of an attack is the function that it calls. */
vi.mock('@/sim/patterns', async (load) => {
  const real = await load<typeof import('@/sim/patterns')>();
  type Deck = typeof real.deck;
  const deck: Deck = (w, running, attacks) =>
    real.deck(
      w,
      running,
      attacks.map((attack) => {
        const text = attack.toString();
        const inner = [...text.matchAll(/(?:=>|yield\*|also\()\s*(?:h\.)?(\w+)\(/g)].map((m) => m[1]);
        const name = inner.join('+') || 'other';
        return function* () {
          now.attack = name;
          yield* attack();
        };
      }),
    );
  return { ...real, deck };
});

const seeds = Number(process.env.SEEDS ?? 12);
const difficulty = (process.env.DIFFICULTY ?? 'medium') as DifficultyId;
const pilot = PILOTS[(process.env.PILOT ?? 'average') as PilotId];
const lv = process.env.LEVEL === undefined ? undefined : Number(process.env.LEVEL);
const only = process.env.BOSSES?.split(',');

for (const id of SECTOR_ORDER) {
  const sector = SECTORS[id];
  if (only && !only.includes(sector.boss)) continue;
  test(
    sector.boss,
    () => {
      const rows = new Map<string, { time: number; plays: number; damage: number; lost: number }>();
      let time = 0;
      let lost = 0;
      let open = 0;
      const phases: number[] = [];
      for (let seed = 1; seed <= seeds; seed++) {
        const w = emptyRun({ ...usualPlane(id, lv), seed, difficulty, lives: 99 });
        w.player.level = 3;
        startBoss(w, sector.boss);
        let taken = 0;
        let deaths = 0;
        let key = '';
        now.attack = 'start';
        playWithBot(w, 400, pilot(), (x) => {
          const b = x.boss;
          if (!b) return x.setPhase('complete');
          if (b.state !== 'fight') return;
          const next = `${b.phase} ${now.attack}`;
          const row = rows.get(next) ?? { time: 0, plays: 0, damage: 0, lost: 0 };
          rows.set(next, row);
          if (next !== key) row.plays++;
          key = next;
          row.time += 1 / 120;
          phases[b.phase] = (phases[b.phase] ?? 0) + 1 / 120;
          const all = x.stats.hullDamage + x.stats.shieldDamage;
          row.damage += all - taken;
          taken = all;
          if (x.stats.deaths > deaths) row.lost++;
          deaths = x.stats.deaths;
        });
        time += w.stats.bossTime;
        lost += w.stats.deaths;
        if (w.boss) open++;
      }
      const lines = [...rows]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(
          ([name, r]) =>
            `  ${name.padEnd(34)} ${(r.time / r.plays).toFixed(1).padStart(5)} s  played ${(r.plays / seeds).toFixed(1).padStart(4)}` +
            `  damage each ${(r.damage / r.plays).toFixed(0).padStart(4)}  ships lost ${(r.lost / seeds).toFixed(2).padStart(5)}`,
        );
      console.log(
        `${sector.boss}: ships lost ${(lost / seeds).toFixed(2)}, ${(time / seeds).toFixed(0)} s` +
          ` (phases ${phases
            .slice(1)
            .map((t) => (t / seeds).toFixed(0))
            .join(', ')})${open ? `, ${open} NOT FINISHED` : ''}\n${lines.join('\n')}`,
      );
    },
    600_000,
  );
}
