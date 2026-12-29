import type { PerspectiveCamera } from 'three';
import { LESSON_ORDER } from '@/content/lessons';
import { ENDLESS_BOSS_EVERY, endlessSector } from '@/content/sectors';
import type { Pose } from '@/render/cameraRig';
import type { SimEvent } from '@/sim/events';
import { createRun } from '@/sim/run';
import type { Checkpoint, LessonId, PlayerInput, SectorId } from '@/sim/types';
import type { World } from '@/sim/world';
import { FlightWatcher, type AchievementId } from './achievements';
import { Clock } from './clock';
import { HudFeed } from './hud';
import type { Input } from './input';
import type { Profile } from './profile';
import { configFor, type RunSetup } from './runSetup';
import { NO_EVENTS, type GameScene } from './scene';

export interface SessionHooks {
  award(id: AchievementId): void;
  /** The flight is over, won or lost. */
  end(cleared: boolean): void;
  /** The pilot has done what a lesson asked for. */
  learned(ids: readonly LessonId[]): void;
  /** From here the flight can go on if it is lost. */
  saved(from: Checkpoint): void;
  /** Endless mode moves on to another place. */
  travel(sector: SectorId): void;
}

/** One flight, from the first engine flame to the result. */
export class Session implements GameScene {
  readonly world: World;
  readonly watcher: FlightWatcher;
  readonly sector: SectorId;
  /** Set by photo mode. */
  pose: Pose | null = null;
  paused = false;
  dt = 0;
  private readonly clock = new Clock();
  private readonly feed = new HudFeed();
  private current: PlayerInput;
  private ended = false;

  constructor(
    readonly setup: RunSetup,
    profile: Profile,
    private readonly input: Input,
    private readonly camera: PerspectiveCamera,
    private readonly hooks: SessionHooks,
  ) {
    this.sector = setup.mode === 'endless' ? endlessSector(1) : setup.sector;
    this.world = createRun(configFor(setup, profile));
    this.watcher = new FlightWatcher(profile, hooks.award);
    this.current = input.state;
    this.feed.begin(this.world, this.sector);
  }

  get alpha(): number {
    return this.clock.alpha;
  }

  /** Speed of time, for the pitch of the sound. */
  get timeScale(): number {
    return this.clock.scale;
  }

  pause(): void {
    this.paused = true;
    this.input.release();
  }

  resume(): void {
    this.paused = false;
    this.clock.resume();
  }

  frame(realDt: number): readonly SimEvent[] {
    if (this.paused) {
      this.dt = 0;
      return NO_EVENTS;
    }
    const { world: w, clock, input } = this;
    this.current = input.poll(this.camera, w.player.x, w.player.z, realDt);
    if (!w.offer) input.chosen();
    clock.advance(realDt, this.step);
    this.dt = clock.dt;
    const events = w.drainEvents();
    clock.handle(events);
    this.watcher.handle(events, w);
    this.feed.handle(events, w);
    this.feed.update(w, clock.dt);
    this.react(events);
    return events;
  }

  private readonly step = (): void => {
    const { world: w, input } = this;
    const from = w.events.length;
    w.step(this.current);
    // A press that has been used must not count a second time.
    for (let i = from; i < w.events.length; i++) {
      const { t } = w.events[i]!;
      if (t === 'dash' || t === 'nova' || t === 'overdrive') input.used(t);
      if (t === 'power') input.chosen();
    }
  };

  private react(events: readonly SimEvent[]): void {
    for (const e of events) {
      switch (e.t) {
        case 'shieldHit':
          this.input.rumble(0.25, 0.4, 90);
          break;
        case 'hullHit':
          this.input.rumble(0.8, 0.6, 180);
          break;
        case 'playerDeath':
          this.input.rumble(1, 1, 600);
          break;
        case 'nova':
          this.input.rumble(0.9, 0.5, 420);
          break;
        case 'bossGone':
          this.input.rumble(1, 0.8, 900);
          break;
        case 'lessonDone':
          if (e.alone) this.hooks.learned([e.id]);
          break;
        case 'checkpoint':
          if (this.world.checkpoint) this.hooks.saved(this.world.checkpoint);
          break;
        case 'wave':
          if (this.setup.mode === 'endless' && e.index > 1 && (e.index - 1) % ENDLESS_BOSS_EVERY === 0)
            this.hooks.travel(endlessSector(e.index));
          break;
        case 'sectorClear':
        case 'gameOver':
          this.finish(e.t === 'sectorClear');
          break;
        default:
          break;
      }
    }
  }

  private finish(cleared: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.hooks.end(cleared);
  }

  /** The pilot knows all this already. */
  skipLessons(): void {
    this.world.skipLessons();
    this.hooks.learned(LESSON_ORDER);
  }

  leave(): void {
    this.feed.end();
  }
}
