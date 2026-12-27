import { MISSILE } from '@/content/weapons';
import { maxLevel } from './cards';
import type { PickupId } from './types';
import type { World } from './world';

/**
 * Decides what enemies and rocks drop.
 *
 * Drops are random, but weighted by what the player needs: a damaged ship finds more repairs.
 * If nothing has dropped for a while the next worthy kill always drops something.
 */
export class Loot {
  private sinceDrop = 0;
  private lastTime = 0;

  constructor(private readonly w: World) {}

  /** Rolls for a drop and spawns it. */
  roll(x: number, z: number, chance: number, forced = false): void {
    const { w } = this;
    this.sinceDrop += w.time - this.lastTime;
    this.lastTime = w.time;
    const overdue = this.sinceDrop > 17 && chance >= 0.04;
    if (!forced && !overdue && !w.rng.chance(chance * w.difficulty.drops)) return;
    this.sinceDrop = 0;
    w.spawnPickup(this.choose(), x, z);
  }

  salvage(x: number, z: number, amount: number): void {
    const { w } = this;
    // Bundle large rewards into fewer, more valuable pieces.
    const pieces = Math.min(14, amount);
    const total = Math.round(amount * w.difficulty.salvage * 2);
    for (let i = 0; i < pieces; i++) {
      const value = Math.max(1, Math.round((total * (i + 1)) / pieces) - Math.round((total * i) / pieces));
      w.spawnPickup('salvage', x, z, value);
    }
  }

  private choose(): PickupId {
    const p = this.w.player;
    const { stats } = p;
    const hurt = 1 - p.hull / stats.hull;
    const items: { item: PickupId; weight: number }[] = [
      { item: 'power', weight: p.level < maxLevel(p) ? 3.4 - p.level * 0.35 : 0.2 },
      { item: 'weapon', weight: 1.1 },
      { item: 'shield', weight: 1 + (1 - p.shield / stats.shield) * 1.4 },
      { item: 'repair', weight: hurt * 4.2 },
      { item: 'missile', weight: p.missiles < MISSILE.max ? 1.5 : 0 },
      { item: 'drone', weight: p.drones < 2 ? 1.2 : 0.3 },
      { item: 'nova', weight: p.nova < stats.novaMax ? 0.8 : 0 },
      { item: 'star', weight: 0.22 },
    ];
    return this.w.rng.weighted(items);
  }
}
