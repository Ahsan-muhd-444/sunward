import type { SimEvent } from '@/sim/events';
import type { PlayerInput } from '@/sim/types';
import type { World } from '@/sim/world';
import type { Action } from './settings';
import { Store } from './store';

export type LessonStep = 'move' | 'fire' | 'dash' | 'nova' | 'overdrive';

export interface LessonState {
  step: LessonStep | null;
  /** The player just did it. The hint turns green and leaves. */
  done: boolean;
}

export const lesson = new Store<LessonState>({ step: null, done: false });

export const LESSON_TEXT: Record<LessonStep, { text: string; actions: Action[] }> = {
  move: { text: 'Fly', actions: ['up', 'left', 'down', 'right'] },
  fire: { text: 'Hold to fire', actions: ['fire'] },
  dash: { text: 'Dash through shots', actions: ['dash'] },
  nova: { text: 'Nova clears the screen', actions: ['nova'] },
  overdrive: { text: 'Overdrive slows the enemy', actions: ['overdrive'] },
};

/** Explains the controls during the very first flight, one at a time and only when they make sense. */
export class Lesson {
  private readonly left = new Set<LessonStep>(['move', 'fire', 'dash', 'nova', 'overdrive']);
  private readonly done = new Set<LessonStep>();
  private moved = 0;
  private fired = 0;
  private current: LessonStep | null = null;
  private t = 0;

  constructor(private readonly onFinish: () => void) {}

  handle(events: readonly SimEvent[]): void {
    for (const e of events) if (e.t === 'dash' || e.t === 'nova' || (e.t === 'overdrive' && e.on)) this.complete(e.t);
  }

  update(w: World, input: PlayerInput, dt: number): void {
    if (this.left.size === 0) return;
    const p = w.player;
    this.moved += Math.hypot(p.vx, p.vz) * dt;
    if (input.fire) this.fired += dt;
    if (this.moved > 14) this.complete('move');
    if (this.fired > 0.9) this.complete('fire');

    this.t += dt;
    if (this.current) {
      if (lesson.get().done && this.t > 0.9) {
        this.left.delete(this.current);
        this.current = null;
        this.t = 0;
        lesson.set({ step: null, done: false });
        if (this.left.size === 0) this.onFinish();
      }
      return;
    }
    if (this.t < 0.7 || w.phase !== 'fight' || !p.alive) return;
    const next = this.pick(w);
    if (!next) return;
    this.current = next;
    this.t = 0;
    lesson.set({ step: next, done: this.done.has(next) });
  }

  /** A hint only shows up when the player can use it right now. */
  private pick(w: World): LessonStep | null {
    const { left } = this;
    if (left.has('move')) return 'move';
    if (left.has('fire')) return 'fire';
    if (left.has('dash') && w.hostile.count > 2) return 'dash';
    if (left.has('overdrive') && w.player.overdrive >= 1) return 'overdrive';
    if (left.has('nova') && w.player.nova > 0 && w.enemies.count >= 5) return 'nova';
    return null;
  }

  private complete(step: LessonStep): void {
    if (this.done.has(step)) return;
    this.done.add(step);
    if (this.current === step) {
      this.t = 0;
      lesson.set({ step, done: true });
    } else if (this.current !== null || step !== 'move') this.left.delete(step);
  }

  stop(): void {
    lesson.set({ step: null, done: false });
  }
}
