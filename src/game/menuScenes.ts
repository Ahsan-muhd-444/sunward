import { buildStats } from '@/content/ships';
import { MAX_LEVEL } from '@/content/weapons';
import { clamp, damp, lerp } from '@/core/math';
import { createPose, type Pose } from '@/render/cameraRig';
import { gearGeometry, gearOf } from '@/render/models/gear';
import { Bot } from '@/sim/bot';
import { takeCard } from '@/sim/cards';
import { INTRO_TIME } from '@/sim/config';
import type { SimEvent } from '@/sim/events';
import { createRun } from '@/sim/run';
import { MOON } from '@/sim/powers';
import type { Card, Player, SectorId, ShipId, WeaponId } from '@/sim/types';
import { World } from '@/sim/world';
import { Clock } from './clock';
import type { SkyLight } from './profile';
import { NO_EVENTS, type GameScene } from './scene';

/** Behind the title: the autopilot plays while a slow camera flies along. */
export class DemoScene implements GameScene {
  readonly world: World;
  readonly pose: Pose = createPose();
  readonly sky = { pitch: -9 };
  dt = 0;
  private readonly bot = new Bot(0.75);
  private readonly clock = new Clock();
  private time = Math.random() * 50;
  private x = 0;
  private z = 0;
  /** 0 on the title, 1 while another menu covers most of the picture. */
  private aside = 0;
  asideTarget = 0;

  sunFree = 0;
  starlight = 1;

  constructor(
    readonly sector: SectorId,
    ship: ShipId,
    weapon: WeaponId,
    sky: SkyLight,
    cards: readonly Card[] = [],
  ) {
    this.shine(sky);
    const stats = {
      ...buildStats(ship, { damage: 2, regen: 5, shield: 5 }, weapon),
      lives: 99,
      startLevel: 3,
      startMissiles: 2,
    };
    const seed = (Math.random() * 1e9) | 0;
    this.world = createRun({ seed, mode: 'demo', sector, difficulty: 'cadet', stats, cards });
    // The title should not start with an empty sky.
    for (let i = 0; i < 120 * (INTRO_TIME + 4); i++) this.world.step(this.bot.think(this.world));
    this.world.drainEvents();
  }

  /** The light of the place that the sky shows. It changes with the choice on the star chart. */
  shine({ sunFree, starlight }: SkyLight): void {
    this.sunFree = sunFree;
    this.starlight = starlight;
  }

  get alpha(): number {
    return this.clock.alpha;
  }

  frame(realDt: number): readonly SimEvent[] {
    const { world: w, clock, pose } = this;
    clock.advance(realDt, () => w.step(this.bot.think(w)));
    this.dt = clock.dt;
    this.time += realDt;
    this.aside = damp(this.aside, this.asideTarget, 2.2, realDt);
    const p = w.player;
    this.x = damp(this.x, p.x, 1.6, realDt);
    this.z = damp(this.z, clamp(p.z, -8, 6), 1.2, realDt);
    const sway = Math.sin(this.time * 0.13);
    const rise = Math.sin(this.time * 0.09 + 1);
    // The ship stays right of the middle, the menu is on the left.
    pose.pos.set(this.x * 0.86 - 7.5 + sway * 1.4, 4.6 + rise * 0.9 + this.aside * 2.4, this.z * 0.6 + 15.5);
    pose.look.set(this.x * 0.86 - 3.4 + sway * 0.8, 1.9 + this.aside * 1.6, this.z * 0.6 - 16);
    pose.fov = lerp(45, 50, this.aside);
    pose.roll = -0.02 + sway * 0.012;
    return w.drainEvents();
  }
}

/** Place and size inside the window. The middle of the window is 0, its edges are -1 and 1. */
interface Space {
  x: number;
  y: number;
  /** Parts of the window, 0..1. */
  width: number;
  height: number;
  /** Width of the window divided by its height. */
  aspect: number;
}

/** From the middle of a ship to its nose. */
const REACH = 2.8;

/** From the middle of a ship to the tip of the longest part that it wears. */
const reachOf = (p: Player): number =>
  [...gearOf(p)].reduce((most, [id, rank]) => {
    const part = gearGeometry(p.stats.ship, id, rank);
    if (!part) return most;
    if (!part.boundingBox) part.computeBoundingBox();
    const { min, max } = part.boundingBox!;
    return Math.max(most, Math.hypot(Math.max(-min.x, max.x), Math.max(-min.z, max.z)));
  }, REACH);

/** The hangar: one ship, close up, turning slowly. The player can turn it by hand. */
export class HangarScene implements GameScene {
  readonly world: World;
  readonly pose: Pose = createPose();
  readonly sky = { pitch: -8 };
  readonly alpha = 1;
  readonly sunFree: number;
  readonly starlight: number;
  dt = 0;
  /** The part of the window that belongs to the ship. The workshop covers the rest. */
  private space: Space = { x: -0.35, y: 0, width: 0.65, height: 1, aspect: 16 / 9 };
  private yaw = 2.5;
  private pitch = 0.26;
  private spin = 0;
  /** The gunship is bigger, so the camera stands further back. */
  private readonly size: number;
  /** A plane with long parts needs more room, too. The camera glides there while the player changes them. */
  private reach: number;
  private wanted = REACH;
  private held = false;
  private time = 0;

  constructor(
    readonly sector: SectorId,
    readonly ship: ShipId,
    weapon: WeaponId,
    sky: SkyLight,
    cards: readonly Card[] = [],
    from?: HangarScene,
  ) {
    this.sunFree = sky.sunFree;
    this.starlight = sky.starlight;
    this.world = new World({ seed: 1, mode: 'demo', sector, difficulty: 'cadet', stats: buildStats(ship, {}, weapon) });
    this.size = ship === 'bastion' ? 1.15 : 1;
    const p = this.world.player;
    p.x = p.px = 0;
    p.z = p.pz = 0;
    p.thrust = 0.55;
    this.world.setPhase('fight');
    this.dress(weapon, cards);
    this.reach = from?.reach ?? this.wanted;
    if (from) {
      // The camera stays where it was, only the ship changes.
      this.yaw = from.yaw;
      this.pitch = from.pitch;
      this.time = from.time;
      this.space = from.space;
    }
    this.place();
  }

  /** Puts on everything that these cards bring along, and takes off what was there before. */
  dress(weapon: WeaponId, cards: readonly Card[]): void {
    const { world: w } = this;
    Object.assign(w.player, { weapon, level: MAX_LEVEL, powers: {}, sun: 'nova', fused: null });
    for (const card of cards) takeCard(w, card);
    this.wanted = reachOf(w.player);
  }

  /** `box` is the free part of a window with this width and height, all in pixels. */
  fit(box: { left: number; top: number; width: number; height: number }, width: number, height: number): void {
    this.space = {
      x: ((box.left + box.width / 2) / width) * 2 - 1,
      y: 1 - ((box.top + box.height / 2) / height) * 2,
      width: box.width / width,
      height: box.height / height,
      aspect: width / height,
    };
    this.place();
  }

  /** Turns the ship. Values are in pixels of a mouse or finger. */
  drag(dx: number, dy: number): void {
    this.held = true;
    this.spin = -dx * 0.12;
    this.yaw -= dx * 0.0062;
    this.pitch = clamp(this.pitch + dy * 0.004, -0.35, 1.2);
  }

  drop(): void {
    this.held = false;
  }

  frame(realDt: number): readonly SimEvent[] {
    this.dt = realDt;
    this.time += realDt;
    this.reach = damp(this.reach, this.wanted, 5, realDt);
    if (!this.held) {
      this.spin = damp(this.spin, -0.16, 1.6, realDt);
      this.yaw += this.spin * realDt;
      this.pitch = damp(this.pitch, 0.27 + Math.sin(this.time * 0.22) * 0.08, 0.5, realDt);
    }
    const p = this.world.player;
    p.py = p.y = Math.sin(this.time * 0.9) * 0.09;
    p.pbank = p.bank = Math.sin(this.time * 0.6) * 0.05;
    p.pmoonA = p.moonA = p.moonA + MOON.turn * 0.25 * realDt;
    this.place();
    return NO_EVENTS;
  }

  private place(): void {
    const { pose, yaw, pitch, space, reach } = this;
    pose.fov = 40;
    const half = Math.tan((pose.fov * Math.PI) / 360);
    const side = space.x * space.aspect * half;
    // In a small space the ship has to be smaller. Things also look wider the further they are from the middle.
    const wide = 1 + side ** 2;
    const forWidth = reach * Math.hypot(1, (1.07 * wide) / (space.width * space.aspect * half));
    const forHeight = 0.5 + ((3.9 + 2 * (reach - REACH)) * Math.sqrt(wide)) / space.height;
    const dist = this.size * Math.max(9.4, forWidth, forHeight);
    const flat = Math.cos(pitch) * dist;
    pose.pos.set(Math.sin(yaw) * flat, Math.sin(pitch) * dist + 0.2, Math.cos(yaw) * flat);

    // The camera looks past the ship, so that the ship stands in the middle of its space and not of the window.
    // If the space is as high as the window, the ship's name is in it as well, and the ship stands a little higher.
    const right = side * (1 - (reach / dist) ** 2 * wide);
    const up = (space.y + 0.1 * space.height ** 2) * half - (0.25 * (1 - space.height)) / dist;
    const down = (pose.pos.y / Math.hypot(flat, pose.pos.y)) * (Math.hypot(right, up, 1) / Math.hypot(up, 1));
    const nod = -Math.asin(clamp(down, -0.98, 0.98)) - Math.atan(up);
    const turn = yaw + Math.atan2(right, Math.cos(nod) - up * Math.sin(nod));
    pose.look.set(
      pose.pos.x - Math.sin(turn) * Math.cos(nod) * dist,
      pose.pos.y + Math.sin(nod) * dist,
      pose.pos.z - Math.cos(turn) * Math.cos(nod) * dist,
    );
  }
}
