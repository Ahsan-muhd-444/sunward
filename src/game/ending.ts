import { Group } from 'three';
import type { PlayOptions } from '@/audio/player';
import type { SfxId } from '@/audio/sfx/recipes';
import { buildStats } from '@/content/ships';
import { ENDING, LAMP_ENDING, SECOND_ENDING, type EndingPart } from '@/content/story';
import { clamp01, easeInOutCubic, lerp } from '@/core/math';
import { createPose, type Pose } from '@/render/cameraRig';
import type { SkySetup } from '@/render/gameView';
import { places } from '@/render/models/places';
import { startBoss } from '@/sim/boss';
import type { SimEvent } from '@/sim/events';
import type { SectorId, ShipId, WeaponId } from '@/sim/types';
import { World } from '@/sim/world';
import { Star, Yard } from './filmProps';
import { BAR, CREDITS_AT, PICTURES, type Picture } from './films';
import type { Choices, Profile } from './profile';
import { NO_EVENTS, type GameScene, type Lamp } from './scene';
import { Store } from './store';

/** The shell around the sun breaks, or the stars come back. */
export type FilmId = 'sun' | 'stars' | 'lamp';

export const FILMS: Record<FilmId, readonly EndingPart[]> = {
  sun: ENDING,
  stars: SECOND_ENDING,
  lamp: LAMP_ENDING,
};

/** The film that is shown when this sector is cleared for the first time. */
export const filmAfter = (sector: SectorId, choices: Choices): FilmId => {
  if (sector !== 'horizon') return 'sun';
  return choices.lamp === 'carry' ? 'lamp' : 'stars';
};

/** The film that can be watched again at this place of the star chart. */
export const filmToWatch = (
  p: Pick<Profile, 'finished' | 'starsBack' | 'choices'>,
  sector: SectorId,
): FilmId | null => {
  if (sector === 'corona' && p.finished) return 'sun';
  return sector === 'horizon' && p.starsBack ? filmAfter(sector, p.choices) : null;
};

/** What the film shows on top of the picture. */
export interface EndingState {
  film: FilmId;
  /** Text of the current picture. Empty between two texts. */
  line: string;
  /** The name of the game and the credits are up. */
  credits: boolean;
}

export const ending = new Store<EndingState>({ film: 'sun', line: '', credits: false });

export interface EndingHooks {
  /** Changes the picture with a soft blend. */
  cut(change: () => void): void;
  place(sector: SectorId, sky: SkySetup): void;
  play(id: SfxId, options: PlayOptions): void;
  /** Width of the window divided by its height. */
  aspect(): number;
}

/** A film after a last boss: the light travels outwards and the ship flies home. */
export class EndingScene implements GameScene {
  readonly world: World;
  readonly sector: SectorId;
  readonly pose: Pose = createPose();
  readonly props = new Group();
  readonly station = places().station;
  readonly observatory = places().observatory;
  readonly yard = new Yard();
  readonly star = new Star();
  readonly alpha = 1;
  dt = 0;
  sunFree = 1;
  daylight = 1;
  starlight = 1;
  private readonly parts: readonly EndingPart[];
  private index = 0;
  private t = 0;
  /** Everything that has happened once and does not happen again. */
  private readonly past = new Set<string>();
  /** Seconds until something happens again. */
  private readonly clocks = new Map<string, number>();

  constructor(
    film: FilmId,
    ship: ShipId,
    weapon: WeaponId,
    private readonly hooks: EndingHooks,
  ) {
    this.parts = FILMS[film];
    this.sector = this.picture.sector;
    this.world = new World({
      seed: 5,
      mode: 'demo',
      sector: this.sector,
      difficulty: 'easy',
      stats: buildStats(ship, {}, weapon),
    });
    if (film !== 'sun') startBoss(this.world, 'nyx');
    this.world.setPhase('fight');
    this.props.add(this.station.group, this.observatory, this.yard.group, this.star.mesh);
    ending.set({ film, line: '', credits: false });
    this.enter();
  }

  private get part(): EndingPart {
    return this.parts[this.index]!;
  }

  private get picture(): Picture {
    return PICTURES[this.part.id];
  }

  private get last(): boolean {
    return this.index === this.parts.length - 1;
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

  play(id: SfxId, options: PlayOptions): void {
    this.hooks.play(id, options);
  }

  get aspect(): number {
    return this.hooks.aspect();
  }

  /** True the first time it is asked for this key. */
  once(key: string): boolean {
    if (this.past.has(key)) return false;
    this.past.add(key);
    return true;
  }

  /** True after `wait` seconds, and then again after `pause` seconds. */
  now(key: string, dt: number, wait: number, pause: number): boolean {
    const left = (this.clocks.get(key) ?? wait) - dt;
    this.clocks.set(key, left > 0 ? left : pause);
    return left <= 0;
  }

  frame(realDt: number): readonly SimEvent[] {
    this.dt = realDt;
    this.t += realDt;
    const length = this.part.bars * BAR;
    if (this.t >= length && !this.last) {
      this.t -= length;
      const next = PICTURES[this.parts[this.index + 1]!.id];
      if (next.goesOn) {
        this.index++;
        this.film();
      } else {
        this.hooks.cut(() => {
          this.index++;
          this.enter();
          this.hooks.place(this.picture.sector, this.sky);
        });
      }
    } else this.film();
    this.picture.sound?.(this.t, this, realDt);
    this.subtitles();
    return NO_EVENTS;
  }

  private enter(): void {
    this.world.player.alive = this.picture.ship === true;
    if (this.index > 0) this.world.boss = null;
    for (const prop of this.props.children) prop.visible = false;
    this.film();
  }

  private film(): void {
    const { light, stars = [1, 1] } = this.picture;
    const k = clamp01(this.t / (this.part.bars * BAR));
    this.daylight = lerp(light[0], light[1], easeInOutCubic(clamp01(k * 1.45)));
    this.starlight = lerp(stars[0], stars[1], k);
    this.sunFree = 1;
    this.picture.film(k, this.t, this.pose, this);
  }

  private subtitles(): void {
    const end = this.last ? CREDITS_AT - 0.6 : this.part.bars * BAR - 0.35;
    ending.set({
      line: this.t > 0.45 && this.t < end ? this.part.text : '',
      credits: this.last && this.t > CREDITS_AT,
    });
  }

  leave(): void {
    this.yard.dispose();
    this.star.dispose();
    ending.set({ line: '', credits: false });
  }
}
