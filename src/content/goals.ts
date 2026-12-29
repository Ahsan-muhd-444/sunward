import type { RunStats, SectorId } from '@/sim/types';

export interface GoalDef {
  text: string;
  met(s: RunStats): boolean;
}

const aim = (s: RunStats): number => (s.shots > 0 ? s.hits / s.shots : 0);

/** The third medal of every level. Each one is about the thing that this level teaches. None of them opens anything. */
export const GOALS: Record<SectorId, GoalDef> = {
  rime: { text: 'Reach a chain of x4.', met: (s) => s.bestMultiplier >= 4 },
  tempest: { text: 'Win without using a Nova.', met: (s) => s.novas === 0 },
  foundry: { text: 'Beat Anvil in less than 75 seconds.', met: (s) => s.bossTime > 0 && s.bossTime < 75 },
  cinder: { text: 'Fly 40 near misses.', met: (s) => s.grazes >= 40 },
  corona: { text: 'Start Overdrive 5 times.', met: (s) => s.overdrives >= 5 },
  wake: { text: 'Destroy 85% of all enemies.', met: (s) => s.spawned > 0 && s.kills / s.spawned >= 0.85 },
  beacon: { text: 'Hit with 35% of your shots.', met: (s) => aim(s) >= 0.35 },
  nest: { text: 'Reach a chain of x8.', met: (s) => s.bestMultiplier >= 8 },
  glass: { text: 'Fly 80 near misses.', met: (s) => s.grazes >= 80 },
  horizon: { text: 'Win with no Nova and no lost ship.', met: (s) => s.novas === 0 && s.deaths === 0 },
};
