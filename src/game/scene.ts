import type { Object3D } from 'three';
import type { Pose } from '@/render/cameraRig';
import type { SkySetup } from '@/render/gameView';
import type { SimEvent } from '@/sim/events';
import type { SectorId } from '@/sim/types';
import type { World } from '@/sim/world';

export interface Lamp {
  at: readonly [number, number, number];
  color: readonly [number, number, number];
  power: number;
  reach: number;
}

/** Something the engine can show: a real flight, the demo behind the menu, the hangar or the ending. */
export interface GameScene {
  readonly world: World;
  /** The sky that is shown at the start. */
  readonly sector: SectorId;
  /** Empty means the sky is composed for the game camera. */
  readonly sky?: SkySetup;
  /** 0 while the shell is around the sun, 1 when it is gone. */
  readonly sunFree?: number;
  /** 1 normally, close to 0 while the sun does not reach this place. */
  readonly daylight?: number;
  /** 1 normally, 0 without any stars, 2 with all the stars that have come back. */
  readonly starlight?: number;
  /** Speed of the flight, 1 is normal. */
  readonly cruise?: number;
  /** More models that belong to the scene. */
  readonly props?: Object3D;
  /** One lamp that stays on. */
  readonly lamp?: Lamp | null;
  /** Camera position from outside, or null for the game camera. */
  readonly pose: Pose | null;
  /** Position between the last two simulation steps, 0..1. */
  readonly alpha: number;
  /** Game time that passed in this frame. Zero while paused. */
  readonly dt: number;
  readonly paused?: boolean;
  /** Speed of time, 1 is normal. Slow motion also lowers the pitch of the sound. */
  readonly timeScale?: number;
  /** Moves the scene on by one frame and returns what happened in it. */
  frame(realDt: number): readonly SimEvent[];
  /** Called once when the engine moves on to another scene. */
  leave?(): void;
}

export const NO_EVENTS: readonly SimEvent[] = [];
