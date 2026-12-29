import type { Script } from '@/core/script';
import type { Director } from '@/sim/director';
import type { BossId, EnemyId, SectorId, ThreatId } from '@/sim/types';

export interface SectorDef {
  id: SectorId;
  /** Place in the campaign, starting at 1. It is also the heat of the sector. */
  index: number;
  name: string;
  place: string;
  text: string;
  boss: BossId;
  bossName: string;
  bossTitle: string;
  /** New enemies shown in the briefing. */
  threats: EnemyId[];
  /** What comes for the first time in the campaign. Each of them comes alone first, with a name card. */
  fresh: readonly ThreatId[];
  waves: number;
  /** The waves behind which the three gates stand. */
  gates: readonly [number, number, number];
  /** The way to the boss. A gate stands between two stages, and a lost flight can go on at one of them. */
  stages: readonly Stage[];
}

export type Stage = (d: Director) => Script;

/** Columns of a barrage. The second set burns where the first one was safe. */
export const LANES_A = [-18, -10, -2, 6, 14];
export const LANES_B = [-14, -6, 2, 10, 18];
/** The same from the side. */
export const ROWS_A = [-19, -11, -3, 5];
export const ROWS_B = [-15, -7, 1];

/** Two places, one on each side. */
export const pair = (x: number, z: number): readonly (readonly [x: number, z: number])[] => [
  [-x, z],
  [x, z],
];

/** Beams from edge to edge with one hole in them. */
export const curtain = (hole: number, room = 4.5): number[] =>
  [-18, -14, -10, -6, -2, 2, 6, 10, 14, 18].filter((x) => Math.abs(x - hole) > room);
