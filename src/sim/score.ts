import { CHAIN, SCORE_FOR_LIFE } from './config';
import type { World } from './world';

/** Score, kill chain and extra lives. */
export class Score {
  points = 0;
  /** Kills in the current chain. */
  chain = 0;
  multiplier = 1;
  /** Seconds since the last kill in which there was something to shoot at. */
  idle = 0;
  private livesGiven = 0;

  /** Adds points for a kill and grows the chain. Returns the points given. */
  kill(w: World, base: number): number {
    this.idle = 0;
    this.chain++;
    this.setMultiplier(w, 1 + Math.floor(this.chain / CHAIN.killsPerStep));
    return this.add(w, base * this.multiplier);
  }

  add(w: World, amount: number): number {
    const points = Math.round(amount * w.difficulty.score) * (w.player.overdriveT > 0 ? 2 : 1);
    this.points += points;
    const next = SCORE_FOR_LIFE[this.livesGiven];
    if (next !== undefined && this.points >= next) {
      this.livesGiven++;
      w.player.lives++;
      w.emit({ t: 'extraLife' });
    }
    return points;
  }

  /** The points from before, when a flight goes on at a checkpoint. Returns how many ships they have earned. */
  resume(points: number): number {
    this.points = points;
    this.livesGiven = SCORE_FOR_LIFE.filter((n) => points >= n).length;
    return this.livesGiven;
  }

  /** Hull damage halves the chain. */
  onHullHit(w: World): void {
    this.chain = Math.floor(this.chain / 2);
    this.setMultiplier(w, 1 + Math.floor(this.chain / CHAIN.killsPerStep));
  }

  update(w: World, dt: number): void {
    if (w.phase !== 'fight' || this.multiplier <= 1) return;
    // It would not be fair to lose the chain when there is nothing to shoot at.
    if (w.enemies.count === 0 && w.rocks.count === 0 && !w.boss) return;
    this.idle += dt * w.hostileScale;
    if (this.idle < CHAIN.holdTime) return;
    this.idle = CHAIN.holdTime - CHAIN.dropTime;
    this.chain = Math.max(0, (this.multiplier - 2) * CHAIN.killsPerStep);
    this.setMultiplier(w, this.multiplier - 1);
  }

  private setMultiplier(w: World, value: number): void {
    const next = Math.max(1, Math.min(CHAIN.maxMultiplier, value));
    if (next === this.multiplier) return;
    w.emit({ t: 'multiplier', value: next, up: next > this.multiplier });
    this.multiplier = next;
    w.stats.bestMultiplier = Math.max(w.stats.bestMultiplier, next);
  }
}
