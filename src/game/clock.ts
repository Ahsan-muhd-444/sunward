import { lerp } from '@/core/math';
import { ENEMIES } from '@/content/enemies';
import { STEP } from '@/sim/config';
import type { SimEvent } from '@/sim/events';

/** Longest frame that is played in full. After a longer break the game simply waits. */
const MAX_FRAME = 1 / 15;
const RESUME_TIME = 1.1;

interface Slow {
  to: number;
  /** Seconds at the slowest point, then seconds to get back to normal. */
  hold: number;
  back: number;
}

/** Big moments slow time down for the blink of an eye. It makes hits feel heavy. */
const SLOW: Partial<Record<SimEvent['t'], Slow>> = {
  hullHit: { to: 0.12, hold: 0.05, back: 0.12 },
  playerDeath: { to: 0.18, hold: 0.55, back: 0.7 },
  nova: { to: 0.25, hold: 0.08, back: 0.3 },
  bossPartDown: { to: 0.08, hold: 0.07, back: 0.25 },
  bossDown: { to: 0.15, hold: 0.5, back: 0.8 },
  bossGone: { to: 0.22, hold: 0.55, back: 1.1 },
};

/** Two or three pictures of nothing, when a ship breaks that took some work. */
const HEAVY: Slow = { to: 0.15, hold: 0.035, back: 0.1 };
const isHeavy = (e: SimEvent): boolean => e.t === 'kill' && (e.elite || ENEMIES[e.enemy].hp >= HEAVY_HP);
const HEAVY_HP = 400;

/**
 * Turns uneven frame times into even simulation steps.
 *
 * The rules of the game always run 120 times per second. The screen may run at 60, 144 or
 * anything else: `alpha` says how far we are between two steps, and the renderer draws there.
 */
export class Clock {
  /** Position between the last two steps, 0..1. */
  alpha = 1;
  /** Speed of time right now. */
  scale = 1;
  /** Game time of the last frame, slower than the real one in slow motion. */
  dt = 0;
  private rest = 0;
  private slow: Slow | null = null;
  private slowT = 0;
  /** Time starts slowly after a pause, so the player can find the ship again. */
  private ramp = 1;

  /** Runs `step` as often as needed for a frame of `realDt` seconds. */
  advance(realDt: number, step: () => void): void {
    this.updateSlow(realDt);
    this.ramp = Math.min(1, this.ramp + realDt / RESUME_TIME);
    this.dt = Math.min(realDt, MAX_FRAME) * this.scale * this.ramp * this.ramp;
    this.rest += this.dt;
    while (this.rest >= STEP) {
      this.rest -= STEP;
      step();
    }
    this.alpha = this.rest / STEP;
  }

  handle(events: readonly SimEvent[]): void {
    for (const e of events) {
      const next = SLOW[e.t] ?? (isHeavy(e) ? HEAVY : undefined);
      // A weaker effect never cuts a stronger one short.
      if (!next || (this.slow && this.slowT < this.slow.hold && this.slow.hold > next.hold)) continue;
      this.slow = next;
      this.slowT = 0;
    }
  }

  resume(): void {
    this.ramp = 0.1;
  }

  reset(): void {
    this.ramp = 1;
    this.rest = 0;
    this.alpha = 1;
    this.scale = 1;
    this.slow = null;
  }

  private updateSlow(dt: number): void {
    const s = this.slow;
    if (!s) {
      this.scale = 1;
      return;
    }
    this.slowT += dt;
    if (this.slowT < s.hold) this.scale = s.to;
    else {
      const k = (this.slowT - s.hold) / s.back;
      this.scale = lerp(s.to, 1, Math.min(1, k * k));
      if (k >= 1) this.slow = null;
    }
  }
}
