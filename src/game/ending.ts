import { Group } from 'three';
import type { PlayOptions } from '@/audio/player';
import type { SfxId } from '@/audio/sfx/recipes';
import { buildStats } from '@/content/ships';
import { ENDING, type EndingPart } from '@/content/story';
import { clamp01, easeInOutCubic, lerp, smoothstep } from '@/core/math';
import { createPose, type Pose } from '@/render/cameraRig';
import { BREAK_TIME, type SkySetup } from '@/render/gameView';
import { places } from '@/render/models/places';
import type { SimEvent } from '@/sim/events';
import type { SectorId, ShipId, WeaponId } from '@/sim/types';
import { World } from '@/sim/world';
import { NO_EVENTS, type GameScene, type Lamp } from './scene';
import { Store } from './store';

/** What the film shows on top of the picture. */
export interface EndingState {
  /** Text of the current picture. Empty between two texts. */
  line: string;
  /** The name of the game and the credits are up. */
  credits: boolean;
}

export const ending = new Store<EndingState>({ line: '', credits: false });

/** One bar of the ending song at 88 beats per minute. */
const BAR = (60 / 88) * 4;
/** Seconds into the last picture until the credits appear. */
const CREDITS_AT = BAR * 4;

export interface EndingHooks {
  /** Changes the picture with a soft blend. */
  cut(change: () => void): void;
  place(sector: SectorId, sky: SkySetup): void;
  play(id: SfxId, options: PlayOptions): void;
}

interface Picture {
  sector: SectorId;
  sky: SkySetup;
  ship: boolean;
  cruise: number;
  /** Light at the start and at the end. */
  light: [number, number];
  lamp?: Lamp;
  /** `k` runs from 0 to 1, `t` is in seconds. */
  film(k: number, t: number, pose: Pose, scene: EndingScene): void;
}

const PICTURES: Record<EndingPart['id'], Picture> = {
  // The shell comes apart in front of the ship.
  shell: {
    sector: 'corona',
    sky: { pitch: -4 },
    ship: true,
    cruise: 0.35,
    light: [1, 1],
    film(k, t, pose, scene) {
      scene.fly(lerp(-0.6, 0.5, k), Math.sin(t * 0.7) * 0.12, lerp(-1, -15, k), Math.sin(t * 0.5) * 0.07, 0.4);
      pose.pos.set(lerp(3.4, 1.6, k), lerp(0.5, 1.5, k), 10.5);
      pose.look.set(lerp(0.4, 0, k), lerp(1.7, 2.2, k), -20);
      pose.fov = lerp(50, 58, easeInOutCubic(k));
      pose.roll = lerp(0.05, 0, k);
    },
  },
  ice: {
    sector: 'rime',
    sky: { pitch: 0 },
    ship: false,
    cruise: 0.06,
    light: [0.02, 1],
    film(k, _t, pose) {
      pose.pos.set(lerp(-6, 2, k), 3, 10);
      pose.look.set(lerp(-9, -3, k), 2.4, -40);
      pose.fov = lerp(46, 52, k);
      pose.roll = 0;
    },
  },
  storm: {
    sector: 'tempest',
    sky: { pitch: -2 },
    ship: false,
    cruise: 0.12,
    light: [0.03, 1],
    film(k, _t, pose) {
      pose.pos.set(lerp(4, -4, k), 4, 10);
      pose.look.set(lerp(1, -7, k), lerp(1.5, 2.6, k), -40);
      pose.fov = 54;
      pose.roll = lerp(-0.05, 0.02, k);
    },
  },
  station: {
    sector: 'foundry',
    sky: { pitch: -8 },
    ship: false,
    cruise: 0.03,
    light: [0.05, 0.62],
    film(k, _t, pose, scene) {
      scene.station.group.visible = true;
      scene.station.group.rotation.set(0.24, 0.3 + k * 0.32, -0.13);
      scene.station.group.position.set(3.2, 1.2, -17);
      scene.station.lights = smoothstep(0.12, 0.86, k);
      pose.pos.set(lerp(-3.5, -0.5, k), lerp(5.6, 4.6, k), 8);
      pose.look.set(1.2, 1.1, -17);
      pose.fov = lerp(46, 42, k);
      pose.roll = 0;
    },
  },
  observatory: {
    sector: 'rime',
    sky: { pitch: -1 },
    ship: false,
    cruise: 0,
    light: [0.3, 1],
    // The warm light that falls out of the open door.
    lamp: { at: [-1.2, 1, -6.35], color: [1, 0.5, 0.16], power: 40, reach: 12 },
    film(k, _t, pose, scene) {
      scene.observatory.visible = true;
      scene.observatory.position.set(-2.6, 0, -9);
      scene.observatory.rotation.y = 0.14;
      pose.pos.set(lerp(4.6, 3.2, k), lerp(1.7, 2.3, k), lerp(6.4, 4.8, k));
      pose.look.set(lerp(-0.6, 0.6, k), lerp(2.2, 3.2, k), -14);
      pose.fov = 48;
      pose.roll = 0;
    },
  },
  // Seen from the front: the ship comes towards us, the free sun is behind it.
  home: {
    sector: 'corona',
    sky: { pitch: -7, yaw: 180 },
    ship: true,
    cruise: 0.8,
    light: [1, 1],
    film(_k, t, pose, scene) {
      const near = easeInOutCubic(clamp01(t / (CREDITS_AT * 0.9)));
      const pass = clamp01((t - CREDITS_AT * 0.82) / 2);
      // Then the camera turns until the sun stands on the right and leaves room for the names.
      const turn = easeInOutCubic(clamp01((t - CREDITS_AT * 0.86) / 4.4));
      const z = lerp(8, -4.2, near) - pass ** 3 * 40;
      scene.fly(
        lerp(-1.8, 0, near) + pass * pass * 2.4,
        lerp(-0.5, 0.1, near) + pass ** 3 * 4.4,
        z,
        lerp(-0.36, 0.12, near) - pass * 0.5,
        0.45 + pass * 0.55,
      );
      pose.pos.set(lerp(-3.4, 1.3, near), lerp(-1, 0.5, near), -11.5);
      const look = lerp(-0.7, 0.2, near) * (1 - turn);
      pose.look.set(look + turn * 11, lerp(0.7, 1, near) + turn * 0.8, lerp(6, 0, near) + turn * 14);
      pose.fov = lerp(38, 43, near) + turn * 9;
      pose.roll = lerp(-0.08, 0, near) + turn * 0.03;
    },
  },
};

/** The film after the last boss: the light travels outwards and the ship flies home. */
export class EndingScene implements GameScene {
  readonly world: World;
  readonly sector = 'corona' as const;
  readonly pose: Pose = createPose();
  readonly props = new Group();
  readonly station = places().station;
  readonly observatory = places().observatory;
  readonly alpha = 1;
  dt = 0;
  /** The film shows the best part of the break, so it does not wait for the first cracks. */
  sunFree = 0.3;
  daylight = 1;
  private index = 0;
  private t = 0;
  private blastT = 0.4;
  private lit = 0;
  private passed = false;

  constructor(
    ship: ShipId,
    weapon: WeaponId,
    private readonly hooks: EndingHooks,
  ) {
    this.world = new World({
      seed: 5,
      mode: 'demo',
      sector: 'corona',
      difficulty: 'cadet',
      stats: buildStats(ship, {}, weapon),
    });
    this.world.setPhase('fight');
    this.props.add(this.station.group, this.observatory);
    ending.set({ line: '', credits: false });
    this.enter();
  }

  private get part(): EndingPart {
    return ENDING[this.index]!;
  }

  private get picture(): Picture {
    return PICTURES[this.part.id];
  }

  get sky(): SkySetup {
    return this.picture.sky;
  }

  get cruise(): number {
    return this.picture.cruise;
  }

  get lamp(): Lamp | null {
    return this.picture.lamp ?? null;
  }

  /** Puts the ship somewhere. The simulation does not run here. */
  fly(x: number, y: number, z: number, bank: number, thrust: number): void {
    const p = this.world.player;
    p.x = p.px = x;
    p.y = p.py = y;
    p.z = p.pz = z;
    p.bank = p.pbank = bank;
    p.thrust = thrust;
  }

  frame(realDt: number): readonly SimEvent[] {
    this.dt = realDt;
    this.t += realDt;
    this.sunFree = Math.min(1, this.sunFree + realDt / BREAK_TIME);
    const length = this.part.bars * BAR;
    if (this.t >= length && this.index < ENDING.length - 1) {
      this.t -= length;
      this.hooks.cut(() => {
        this.index++;
        this.enter();
        this.hooks.place(this.picture.sector, this.sky);
      });
    } else this.film();
    this.sounds(realDt);
    this.subtitles();
    return NO_EVENTS;
  }

  private enter(): void {
    this.world.player.alive = this.picture.ship;
    this.station.group.visible = this.observatory.visible = false;
    this.film();
  }

  private film(): void {
    const { light } = this.picture;
    const k = clamp01(this.t / (this.part.bars * BAR));
    this.daylight = lerp(light[0], light[1], easeInOutCubic(clamp01(k * 1.45)));
    this.picture.film(k, this.t, this.pose, this);
  }

  private subtitles(): void {
    const last = this.index === ENDING.length - 1;
    const end = last ? CREDITS_AT - 0.6 : this.part.bars * BAR - 0.35;
    ending.set({ line: this.t > 0.45 && this.t < end ? this.part.text : '', credits: last && this.t > CREDITS_AT });
  }

  private sounds(dt: number): void {
    const { hooks } = this;
    const { id } = this.part;
    if (id === 'shell') {
      this.blastT -= dt;
      if (this.blastT <= 0) {
        this.blastT = 0.5 + Math.random() * 1.1;
        const fade = 1 - this.t / (this.part.bars * BAR);
        hooks.play('bossBlast', {
          gain: 0.16 + fade * 0.28,
          rate: 0.42 + Math.random() * 0.3,
          pan: Math.random() * 1.4 - 0.7,
        });
        hooks.play('rockBreak', {
          gain: 0.1 + fade * 0.2,
          rate: 0.5 + Math.random() * 0.3,
          pan: Math.random() * 1.4 - 0.7,
          delay: 0.12,
        });
      }
    } else if (id === 'station') {
      const step = Math.floor(this.station.lights * 9);
      if (step !== this.lit) {
        this.lit = step;
        // D major, one note per group of windows.
        const notes = [0, 2, 4, 7, 9, 12, 14, 16, 19];
        hooks.play('ping', { gain: 0.3, rate: 2 ** ((notes[step - 1]! - 5) / 12), pan: (step / 9) * 1.2 - 0.6 });
      }
    } else if (id === 'home' && !this.passed && this.t > CREDITS_AT * 0.84 + 0.5) {
      this.passed = true;
      hooks.play('warp', { gain: 0.8, rate: 0.9 });
    }
  }

  leave(): void {
    ending.set({ line: '', credits: false });
  }
}
