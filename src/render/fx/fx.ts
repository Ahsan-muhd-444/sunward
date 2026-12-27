import { Color, Vector3 } from 'three';
import { PICKUP_COLORS } from '@/content/pickups';
import { ROCKS } from '@/content/enemies';
import { FAMILY_COLORS, readCard } from '@/content/powers';
import type { SimEvent, Surface } from '@/sim/events';
import { GATE_R } from '@/sim/gates';
import type { SunId, WeaponId } from '@/sim/types';
import type { SectorLook } from '../backdrop/looks';
import type { Stage } from '../stage';
import { Debris } from './debris';
import { FireballFilm } from './fireball';
import { LightPool } from './lights';
import { KIND, Particles } from './particles';
import { Popups } from './popups';
import { Rings } from './rings';

export type RGB = readonly [number, number, number];

const tmp = new Color();
/** Linear light of a hex colour, multiplied by `power`. */
export const light = (hex: number, power = 1): RGB => {
  tmp.set(hex);
  return [tmp.r * power, tmp.g * power, tmp.b * power];
};
const rand = (a: number, b: number): number => a + (b - a) * Math.random();
const spread = (v: number): number => (Math.random() - 0.5) * 2 * v;

const WHITE_HOT = light(0xffe2b8, 7);
const FIRE = light(0xff8a34, 2.6);
const SPARK = light(0xffa64a, 7);
const CRIMSON = light(0xff2a48, 5);
const MINT = light(0x5ff2d8, 4);
const MINT_SOFT = light(0x5ff2d8, 1.5);
const GOLD = light(0xffc35a, 4);
const ICE = light(0xa6e8ff, 3);
const NEUTRAL: RGB = [1, 1, 1];
const SHELL = light(0x3c464c);
const COPPER = light(0xa87146);
const BONE = light(0xd9ccb2);

/** Light at the muzzle. The Lance and the Arc bring their own. */
const MUZZLE: Partial<Record<WeaponId, RGB>> = {
  pulse: MINT,
  scatter: light(0xa6f59a, 4),
  disc: MINT,
  swarm: light(0xd2f56a, 2.5),
  rail: light(0x9ffff0, 6),
};

const POPUP_PLAIN = new Color(0xf2e6ce).multiplyScalar(1.15);
const POPUP_WARM = new Color(0xffc45e).multiplyScalar(1.5);
const POPUP_HOT = new Color(0xff8a34).multiplyScalar(2);

interface Blast {
  /** Rough radius in world units. */
  size: number;
  vx?: number;
  vz?: number;
  tint?: RGB;
  spark?: RGB;
  debris?: RGB;
  chunks?: boolean;
  ring?: RGB | null;
  shake?: number;
}

/**
 * Recipes for everything that flashes, burns, sparks or shakes.
 * Reads the events of the simulation and turns them into particles, rings, debris and light.
 */
export class Fx {
  readonly particles: Particles;
  readonly rings = new Rings();
  readonly debris: Debris;
  readonly lights: LightPool;
  readonly popups = new Popups();
  /** Connected to the camera. */
  onShake: (amount: number) => void = () => {};
  /** The ship position, for events that belong to the player. Set once per frame by the game view. */
  shipX = 0;
  shipZ = 0;
  private rockLight: RGB = NEUTRAL;
  private veins: RGB = NEUTRAL;
  private readonly density: number;
  private readonly film: FireballFilm;
  private hitBudget = 0;

  constructor(
    private readonly stage: Stage,
    density: number,
    lights: number,
  ) {
    this.density = density;
    this.film = new FireballFilm(density > 0.6 ? 2048 : 1024);
    this.particles = new Particles(Math.round(2500 + 5500 * density), this.film.texture);
    this.debris = new Debris(Math.round(260 + 520 * density));
    this.lights = new LightPool(stage.scene, lights);
    stage.scene.add(this.particles.mesh, this.rings.light, this.debris.mesh, this.popups.mesh);
    stage.warp.add(this.rings.bend);
  }

  /** Calculates the film of the explosion. Explosions are invisible until then. */
  bake(): void {
    this.film.paint(this.stage.renderer);
  }

  setLook(look: SectorLook): void {
    const key = new Color(look.key.color).multiplyScalar(look.key.power);
    const sky = new Color(look.fill.sky).multiplyScalar(look.fill.power + look.env * 0.4);
    const ground = new Color(look.fill.ground).multiplyScalar(look.fill.power + 0.2);
    this.debris.setLight(new Vector3(...look.key.dir), key, sky, ground);
    this.particles.setLight(
      key.clone().multiplyScalar(0.3).add(sky.clone().multiplyScalar(0.35)),
      new Color(look.fill.sky).multiplyScalar(0.12).add(new Color(look.haze.color).multiplyScalar(0.35)),
    );
    const stone = new Color(look.rock.base).lerp(new Color(look.rock.light), 0.4);
    this.rockLight = [stone.r, stone.g, stone.b];
    this.veins = light(look.rock.vein, 2 + look.rock.veinGlow);
  }

  update(dt: number): void {
    this.hitBudget = Math.min(6, this.hitBudget + dt * 90);
    this.particles.update(dt);
    this.rings.update(dt);
    this.debris.update(dt);
    this.lights.update(dt);
    this.popups.update(dt);
  }

  clear(): void {
    this.particles.clear();
    this.rings.clear();
    this.debris.clear();
    this.lights.clear();
    this.popups.clear();
  }

  // ---------------------------------------------------------------- building blocks

  glow(x: number, y: number, z: number, size: number, life: number, c: RGB, grow = 1.5): void {
    this.particles.emit(KIND.glow, x, y, z, 0, 0, 0, life, size, size * grow, c[0], c[1], c[2]);
  }

  flare(x: number, y: number, z: number, size: number, life: number, c: RGB): void {
    this.particles.emit(KIND.flare, x, y, z, 0, 0, 0, life, size, size * 1.25, c[0], c[1], c[2], 0, 0, 0, spread(0.4));
  }

  /** Fast streaks in all directions, or in a cone around a direction. */
  sparks(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    c: RGB,
    width = 0.055,
    life = 0.5,
    dirX = 0,
    dirZ = 0,
    cone = 1,
  ): void {
    const n = Math.round(count * (0.35 + 0.65 * this.density));
    const base = Math.atan2(dirX, dirZ);
    const aimed = dirX !== 0 || dirZ !== 0;
    for (let i = 0; i < n; i++) {
      const a = aimed ? base + spread(cone) : Math.random() * Math.PI * 2;
      const v = speed * rand(0.25, 1);
      const up = spread(0.55) * v;
      this.particles.emit(
        KIND.spark,
        x,
        y,
        z,
        Math.sin(a) * v,
        up,
        Math.cos(a) * v + 4,
        life * rand(0.5, 1.3),
        width,
        width * 0.35,
        c[0],
        c[1],
        c[2],
        0,
        2.6,
        0.034,
      );
    }
  }

  smoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    size: number,
    life: number,
    c: RGB,
    solid: number,
    delay = 0,
  ): void {
    this.particles.emit(
      KIND.smoke,
      x,
      y,
      z,
      vx,
      rand(-0.6, 1.4),
      vz,
      life,
      size * 0.45,
      size * 1.6,
      c[0],
      c[1],
      c[2],
      solid,
      1.1,
      0,
      Math.random() * 6.28,
      spread(0.7),
      delay,
    );
  }

  fireball(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    size: number,
    life: number,
    c: RGB = NEUTRAL,
    delay = 0,
  ): void {
    this.particles.emit(
      KIND.fireball,
      x,
      y,
      z,
      vx,
      0.6,
      vz,
      life,
      size,
      size * 1.22,
      c[0],
      c[1],
      c[2],
      1,
      0.8,
      0,
      Math.random() * 6.28,
      spread(0.35),
      delay,
    );
  }

  pieces(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    size: number,
    c: RGB,
    heat: number,
    chunk: boolean,
    vx = 0,
    vz = 0,
    wreck = false,
  ): void {
    const n = Math.round(count * (0.4 + 0.6 * this.density));
    this.debris.scatter(n, x, y, z, speed, size, c, heat, chunk, vx, vz, wreck);
  }

  // ---------------------------------------------------------------- explosions

  explosion(x: number, y: number, z: number, b: Blast): void {
    const { size } = b;
    const vx = (b.vx ?? 0) * 0.35;
    const vz = (b.vz ?? 0) * 0.3 + 5;
    const tint = b.tint ?? NEUTRAL;
    this.flare(x, y, z, size * 3.1, 0.17 + size * 0.02, WHITE_HOT);
    this.glow(x, y, z, size * 1.9, 0.34 + size * 0.06, FIRE, 1.7);
    this.fireball(x, y, z, vx, vz, size * 1.5, 0.62 + size * 0.13, tint);
    const extra = Math.min(6, Math.floor(size * 1.3));
    for (let i = 0; i < extra; i++) {
      const a = (i / extra) * 6.28 + Math.random();
      const d = size * rand(0.45, 0.95);
      this.fireball(
        x + Math.sin(a) * d,
        y + spread(size * 0.3),
        z + Math.cos(a) * d,
        vx + Math.sin(a) * size * 1.6,
        vz + Math.cos(a) * size * 1.6,
        size * rand(0.6, 1),
        0.55 + size * 0.11,
        tint,
        0.03 + i * 0.045,
      );
    }
    this.sparks(x, y, z, 9 + size * 8, 17 + size * 9, b.spark ?? SPARK, 0.045 + size * 0.012, 0.5 + size * 0.07);
    this.pieces(
      x,
      y,
      z,
      4 + size * 5,
      7 + size * 4.5,
      0.16 + size * 0.11,
      b.debris ?? SHELL,
      b.chunks ? 0.4 : 1.1,
      b.chunks ?? false,
      vx,
      vz,
    );
    if (size > 1.2) {
      for (let i = 0; i < 2 + size; i++)
        this.smoke(
          x + spread(size * 0.6),
          y - 0.5,
          z + spread(size * 0.6),
          vx + spread(2.5),
          vz + spread(2.5),
          size * rand(0.8, 1.3),
          1.1 + size * 0.22,
          [0.3, 0.26, 0.24],
          0.5,
          0.12,
        );
    }
    if (b.ring !== null) {
      const c = b.ring ?? light(0xffa05a, 1.5);
      this.rings.add(x, y, z, 0.42 + size * 0.09, size * 0.5, size * 3.7, 0.24, c, Math.min(1.1, size * 0.26));
    }
    this.lights.flash(x, y + 1.6, z, [1, 0.55, 0.24], 90 + size * 170, 0.32 + size * 0.09, 14 + size * 8);
    this.onShake(b.shake ?? Math.min(0.55, size * 0.05));
  }

  private rockBurst(e: Extract<SimEvent, { t: 'rockBreak' }>): void {
    const { r } = ROCKS[e.size]!;
    const { x, z } = e;
    const vz = e.vz * 0.6;
    const vx = e.vx * 0.6;
    this.pieces(x, 0, z, 5 + r * 6, 5 + r * 3.4, 0.14 + r * 0.2, this.rockLight, 0.12, true, vx, vz);
    for (let i = 0; i < 2 + r * 2; i++)
      this.smoke(
        x + spread(r * 0.7),
        spread(r * 0.4),
        z + spread(r * 0.7),
        vx + spread(r * 2.2),
        vz + spread(r * 2.2),
        r * rand(0.9, 1.5),
        0.75 + r * 0.24,
        this.rockLight,
        0.55,
      );
    this.sparks(x, 0, z, 3 + r * 4, 12 + r * 5, this.veins, 0.04 + r * 0.01, 0.4);
    this.glow(x, 0, z, r * 1.5, 0.18, light(0xffe2c0, 1.2));
    if (e.size >= 2) {
      this.rings.add(
        x,
        0,
        z,
        0.4 + r * 0.06,
        r * 0.6,
        r * 2.9,
        0.2,
        [this.rockLight[0] * 0.8, this.rockLight[1] * 0.8, this.rockLight[2] * 0.8],
        0.3 + r * 0.06,
      );
      this.onShake(0.05 + r * 0.045);
    }
    if (e.rich) {
      this.sparks(x, 0, z, 18, 20, GOLD, 0.06, 0.8);
      this.glow(x, 0, z, r * 2.4, 0.4, light(0xffb23e, 2.4));
    }
  }

  private hit(surface: Surface, x: number, y: number, z: number, lance: boolean): void {
    if (this.hitBudget < 1) return;
    this.hitBudget--;
    const size = lance ? 1.25 : 1;
    if (surface === 'hull') {
      this.flare(x, y, z, 0.85 * size, 0.09, MINT);
      this.sparks(x, y, z, 3, 17, SPARK, 0.04, 0.26, 0, 1, 1.2);
    } else if (surface === 'rock') {
      this.flare(x, y, z, 0.7 * size, 0.08, MINT_SOFT);
      this.particles.emit(
        KIND.chip,
        x,
        y,
        z,
        spread(9),
        rand(0, 6),
        rand(2, 13),
        rand(0.3, 0.6),
        0.13,
        0.08,
        this.rockLight[0] * 1.5,
        this.rockLight[1] * 1.5,
        this.rockLight[2] * 1.5,
        1,
        0.6,
        0,
        Math.random() * 6,
        spread(16),
      );
      this.smoke(x, y, z, spread(2), rand(2, 6), 0.75, 0.42, this.rockLight, 0.4);
    } else if (surface === 'shield') {
      this.flare(x, y, z, 1.1 * size, 0.1, light(0xff7a3c, 3));
      this.sparks(x, y, z, 2, 12, light(0xff8a4a, 4), 0.035, 0.22, 0, 1, 1.4);
    } else {
      // Armour: the shot bounces off. White, cold, and clearly different from a real hit.
      this.flare(x, y, z, 0.6 * size, 0.06, light(0xdfeef2, 2));
      this.sparks(x, y, z, 3, 26, light(0xe6f0f2, 4.5), 0.03, 0.2, spread(1), 0.7, 0.6);
    }
  }

  /** Gold that falls off a ship made of light. */
  starDust(x: number, z: number, power: number): void {
    const c = light(0xffd070, 3.5 * power);
    this.glow(x + spread(1.4), spread(0.3), z + rand(-0.6, 1.8), rand(0.35, 0.8), 0.35, c, 0.4);
    this.sparks(x + spread(1.2), 0, z + 0.8, 2, 16, light(0xffc04a, 5), 0.045, 0.5, spread(0.5), 1, 0.7);
    this.lights.flash(x, 1.4, z, [1, 0.74, 0.32], 130 * power, 0.09, 17);
  }

  private sunburst(sun: SunId, x: number, z: number): void {
    if (sun === 'nova') {
      this.flare(x, 0.5, z, 13, 0.5, light(0xfff0d0, 9));
      this.glow(x, 0, z, 9, 0.7, light(0xffc060, 3), 2.2);
      this.rings.add(x, 0, z, 1.05, 1, 72, 0.12, light(0xffe0a8, 1.6), 1.5);
      this.rings.add(x, 0, z, 1.2, 1, 40, 0.2, light(0x6ff0d6, 1.2), 0.8, 0.08);
      this.sparks(x, 0, z, 70, 58, light(0xffd890, 6), 0.09, 1.1);
      this.lights.flash(x, 4, z, [1, 0.82, 0.5], 2600, 0.9, 80);
      this.onShake(0.85);
      return;
    }
    if (sun === 'hole') {
      this.rings.add(x, 0, z, 0.5, 0.5, 6, 0.2, MINT_SOFT, 0.6);
      this.flare(x, 0, z, 3.4, 0.2, MINT);
      this.onShake(0.4);
    } else if (sun === 'sunray') {
      this.flare(x, 0.3, z - 2, 8, 0.45, light(0xffe2a0, 8));
      this.rings.add(x, 0, z, 0.6, 0.6, 13, 0.16, light(0xffc860, 2), 1);
      this.sparks(x, 0, z - 2, 40, 46, light(0xffd890, 6), 0.08, 0.8, 0, -1, 0.5);
      this.lights.flash(x, 3, z - 8, [1, 0.8, 0.42], 1900, 0.8, 60);
      this.onShake(0.7);
    } else {
      this.rings.add(x, 0, z, 0.9, 1, 60, 0.05, light(0xa6e8ff, 2), 1.2);
      this.flare(x, 0.3, z, 7, 0.35, light(0xd8f6ff, 6));
      this.lights.flash(x, 4, z, [0.6, 0.9, 1], 1300, 0.6, 70);
      this.onShake(0.25);
    }
  }

  // ---------------------------------------------------------------- events

  handle(e: SimEvent): void {
    switch (e.t) {
      case 'fire': {
        const c = MUZZLE[e.weapon];
        if (!c) break;
        const wide = e.weapon === 'pulse' && e.level > 1 ? 0.5 : 0;
        if (e.weapon === 'rail') {
          this.flare(e.x, 0, e.z - 2.4, 1.6 + e.level * 0.28, 0.13, c);
          this.rings.add(e.x, 0, e.z - 3, 0.26, 0.3, 1.8 + e.level * 0.3, 0.2, MINT_SOFT, 0.4);
          this.lights.flash(e.x, 1, e.z - 6, [0.5, 1, 0.95], 320, 0.16, 24);
          this.onShake(0.03 + e.level * 0.012);
          break;
        }
        this.particles.emit(KIND.flare, e.x - wide, 0, e.z - 1.9, 0, 0, -12, 0.055, 0.62, 0.85, c[0], c[1], c[2]);
        if (wide)
          this.particles.emit(KIND.flare, e.x + wide, 0, e.z - 1.9, 0, 0, -12, 0.055, 0.62, 0.85, c[0], c[1], c[2]);
        this.lights.flash(e.x, 1, e.z - 3.4, [0.35, 1, 0.86], 26, 0.07, 11);
        break;
      }
      case 'launch':
        this.smoke(e.x, 0, e.z + 0.4, spread(1), 7, 0.5, 0.4, [0.75, 0.8, 0.8], 0.35);
        break;
      case 'arc': {
        const [x, z] = e.points as [number, number];
        this.flare(x, 0, z, 0.8 + e.power * 0.1, 0.07, MINT);
        this.lights.flash(e.points.at(-2)!, 1.5, e.points.at(-1)!, [0.45, 1, 0.92], 120 + e.power * 30, 0.1, 15);
        break;
      }
      case 'gates':
        this.onShake(0.12);
        break;
      case 'power': {
        const { look } = readCard(e.card, 0);
        const c = light(FAMILY_COLORS[look], 3);
        const { shipX: x, shipZ: z } = this;
        this.rings.add(e.x, 0, e.z, 0.6, GATE_R * 0.6, GATE_R * 2.6, 0.14, c, 0.9);
        this.flare(e.x, 0, e.z, 9, 0.3, c);
        this.sparks(e.x, 0, e.z, 44, 30, light(FAMILY_COLORS[look], 6), 0.07, 0.9);
        this.rings.add(x, 0, z, 0.7, 0.5, 6.5, 0.14, c, 0.5, 0.12);
        this.rings.add(x, 0, z, 0.9, 0.4, 4, 0.1, c, 0, 0.26);
        this.glow(x, 0, z, 3.4, 0.6, light(FAMILY_COLORS[look], 1.6), 1.7);
        this.lights.flash(x, 2.5, z, [c[0] / 3, c[1] / 3, c[2] / 3], 900, 0.7, 34);
        this.onShake(look === 'fusion' ? 0.5 : 0.22);
        break;
      }
      case 'eaten':
        this.flare(e.x, 0, e.z, 1.1, 0.12, MINT);
        this.sparks(e.x, 0, e.z, 5, 11, CRIMSON, 0.035, 0.3);
        break;
      case 'mirror':
        this.rings.add(e.x, 0, e.z, 0.45, 1, e.r * 1.15, 0.1, light(0xc8f2ff, 3), 1);
        this.rings.add(e.x, 0, e.z, 0.6, 0.6, e.r * 0.8, 0.22, ICE, 0.4, 0.05);
        this.flare(e.x, 0, e.z, 5, 0.18, light(0xe6fbff, 6));
        this.lights.flash(e.x, 2, e.z, [0.7, 0.95, 1], 700, 0.3, 30);
        this.onShake(0.3);
        break;
      case 'glassHit': {
        const inside = -Math.sign(e.x);
        this.sparks(e.x, 0, e.z, 5, 15, ICE, 0.035, 0.32, inside, 0.4, 1);
        break;
      }
      case 'rebirth':
        this.flare(e.x, 0.4, e.z, 11, 0.55, light(0xffd9a0, 9));
        this.glow(e.x, 0, e.z, 7, 0.8, light(0xff9a4a, 3), 2);
        this.rings.add(e.x, 0, e.z, 0.8, 1, 24, 0.12, light(0xffc070, 2.4), 1.5);
        this.rings.add(e.x, 0, e.z, 1, 0.6, 13, 0.2, light(0xff8a50, 1.6), 0.6, 0.14);
        this.sparks(e.x, 0, e.z, 60, 42, light(0xffc060, 6), 0.08, 1.1);
        this.lights.flash(e.x, 3, e.z, [1, 0.72, 0.4], 2200, 0.8, 60);
        this.onShake(0.9);
        break;
      case 'reflex':
        this.rings.add(this.shipX, 0, this.shipZ, 0.5, 0.8, 9, 0.08, light(0xa6e8ff, 1.6), 0.7);
        break;
      case 'enemyFire':
        this.flare(e.x, 0, e.z, 0.7 + e.size * 0.9, 0.1, light(0xff3a50, 3));
        break;
      case 'hit':
        this.hit(e.surface, e.x, e.y, e.z, e.shot === 'lance');
        break;
      case 'splash':
        this.fireball(e.x, 0, e.z, 0, 5, e.r * 0.5, 0.42);
        this.flare(e.x, 0, e.z, e.r * 0.8, 0.12, light(0xffd9a0, 5));
        this.sparks(e.x, 0, e.z, 7, 20, SPARK, 0.045, 0.35);
        this.lights.flash(e.x, 1, e.z, [1, 0.6, 0.3], 130, 0.22, 14);
        break;
      case 'kill': {
        const big = e.enemy === 'brood' ? 3.6 : e.r;
        this.explosion(e.x, 0, e.z, {
          size: big * (e.elite ? 1.25 : 1),
          vx: e.vx,
          vz: e.vz,
          debris: Math.random() < 0.3 ? COPPER : SHELL,
          spark: e.elite ? CRIMSON : SPARK,
          shake: e.enemy === 'brood' ? 0.7 : undefined,
        });
        if (e.enemy === 'brood') {
          for (let i = 0; i < 5; i++)
            this.fireball(
              e.x + spread(3.4),
              spread(1),
              e.z + spread(3.4),
              0,
              5,
              rand(1.8, 3),
              rand(0.8, 1.2),
              NEUTRAL,
              0.12 + i * 0.09,
            );
        }
        if (e.score > 0) {
          const size = 0.75 + Math.min(1.1, Math.log10(Math.max(10, e.score)) * 0.22);
          this.popups.add(
            e.x,
            0.5,
            e.z,
            String(e.score),
            size,
            e.mult >= 5 ? POPUP_HOT : e.mult >= 3 ? POPUP_WARM : POPUP_PLAIN,
          );
        }
        break;
      }
      case 'shieldBreak':
        this.rings.add(e.x, 0, e.z, 0.5, e.r * 0.8, e.r * 3, 0.16, light(0xff6a30, 2.6), 0.5);
        this.sparks(e.x, 0, e.z, 22, 22, light(0xff7a3c, 5), 0.05, 0.6);
        this.glow(e.x, 0, e.z, e.r * 2.2, 0.3, light(0xff6a30, 2));
        break;
      case 'rockBreak':
        this.rockBurst(e);
        if (e.score > 0 && e.size >= 1) this.popups.add(e.x, 0.5, e.z, String(e.score), 0.72, POPUP_PLAIN, 0.7);
        break;
      case 'mineBlast':
        this.explosion(e.x, 0, e.z, { size: 1.7, ring: light(0xff3a50, 2.4), spark: CRIMSON, shake: 0.12 });
        break;
      case 'dartRush':
        this.flare(e.x, 0, e.z, 1.6, 0.14, light(0xff5a30, 5));
        this.rings.add(e.x, 0, e.z, 0.3, 0.4, 2.6, 0.2, light(0xff5a30, 1.6), 0.25);
        break;
      case 'beamFire':
        this.flare(e.x, 0, e.z, 2 + e.width * 1.6, 0.22, light(0xff3a50, 6));
        this.lights.flash(e.x, 2, e.z, [1, 0.16, 0.22], 420, 0.5, 34);
        this.onShake(0.1 + e.width * 0.05);
        break;
      case 'pickup': {
        const id = e.kind === 'weapon' ? e.weapon : e.kind;
        const c = light(PICKUP_COLORS[id], 3);
        if (e.kind === 'salvage') {
          this.glow(e.x, 0, e.z, 0.7, 0.16, c);
          break;
        }
        this.rings.add(e.x, 0, e.z, 0.5, 0.6, 4.4, 0.16, c, 0.35);
        this.rings.add(e.x, 0, e.z, 0.7, 0.4, 2.8, 0.1, c, 0, 0.09);
        this.flare(e.x, 0, e.z, 2.6, 0.2, c);
        this.sparks(e.x, 0, e.z, 16, 13, c, 0.05, 0.6);
        this.lights.flash(e.x, 1.5, e.z, [c[0] / 3, c[1] / 3, c[2] / 3], 200, 0.4, 16);
        break;
      }
      case 'graze':
        this.sparks(e.x, 0, e.z, 2, 13, light(0xfff0e0, 5), 0.03, 0.22);
        this.glow(e.x, 0, e.z, 0.5, 0.12, light(0xffc0b0, 2));
        break;
      case 'shieldHit':
        this.sparks(e.x + e.dirX * 1.6, 0, e.z + e.dirZ * 1.6, 14, 20, MINT, 0.05, 0.45, e.dirX, e.dirZ, 1);
        this.lights.flash(e.x, 1.5, e.z, [0.4, 1, 0.9], 160, 0.3, 14);
        this.onShake(0.24);
        break;
      case 'shieldDown':
        this.rings.add(this.shipX, 0, this.shipZ, 0.55, 1, 5.2, 0.14, light(0x5ff2d8, 2.4), 0.5);
        this.sparks(this.shipX, 0, this.shipZ, 26, 21, MINT, 0.055, 0.7);
        break;
      case 'hullHit':
        this.explosion(e.x, 0.2, e.z, { size: 0.75, debris: BONE, ring: null, shake: 0.42 });
        this.lights.flash(e.x, 1.5, e.z, [1, 0.3, 0.2], 260, 0.4, 18);
        break;
      case 'playerDeath':
        this.playerDeath(e.x, e.z);
        break;
      case 'dash':
        this.rings.add(e.x, 0, e.z, 0.34, 0.5, 2.6, 0.2, MINT_SOFT, 0.3);
        this.sparks(e.x, 0, e.z, 7, 12, MINT, 0.045, 0.35, -e.dirX, -e.dirZ, 0.5);
        break;
      case 'nova':
        this.sunburst(e.sun, e.x, e.z);
        break;
      case 'overdrive':
        if (!e.on) break;
        this.rings.add(this.shipX, 0, this.shipZ, 0.8, 0.6, 15, 0.14, light(0xffc35a, 2.4), 1);
        this.flare(this.shipX, 0, this.shipZ, 5, 0.3, light(0xffd890, 6));
        this.onShake(0.3);
        break;
      case 'respawn':
        this.rings.add(0, 0, 4, 0.7, 0.6, 7, 0.16, light(0x5ff2d8, 2), 0.4, 0.5);
        break;
      case 'bossPhase':
        this.onShake(0.5);
        break;
      case 'bossPartDown':
        this.explosion(e.x, 0, e.z, { size: Math.min(4, 0.9 + e.r * 1.05), shake: 0.55 });
        this.rings.add(e.x, 0, e.z, 0.9, 1, e.r * 6, 0.1, light(0xffb070, 1.6), 0.9, 0.05);
        break;
      case 'bossDown':
        this.flare(e.x, 0, e.z, 14, 0.5, WHITE_HOT);
        this.rings.add(e.x, 0, e.z, 1.2, 1, 34, 0.1, light(0xffd0a0, 1.6), 1.2);
        this.popups.add(e.x, 1, e.z, String(e.score), 2.4, POPUP_HOT, 2.2);
        this.onShake(0.9);
        break;
      case 'bossBlast':
        this.explosion(e.x, rand(0, 1.6), e.z, { size: e.size, shake: 0.16 + e.size * 0.05 });
        break;
      case 'bossGone':
        this.bossGone(e.x, e.z);
        break;
      default:
        break;
    }
  }

  private playerDeath(x: number, z: number): void {
    this.explosion(x, 0, z, { size: 2.6, debris: BONE, ring: light(0x6ff0d6, 2.4), shake: 1 });
    this.pieces(x, 0, z, 20, 17, 0.42, light(0xe0481c), 0.8, false, 0, 4, true);
    this.flare(x, 0.5, z, 10, 0.42, light(0xd8fff6, 8));
    this.sparks(x, 0, z, 44, 36, MINT, 0.075, 1.1);
    this.rings.add(x, 0, z, 1, 0.6, 21, 0.1, light(0x9ff8e8, 2), 1.4, 0.06);
    this.lights.flash(x, 3, z, [0.7, 1, 0.95], 1200, 0.8, 44);
  }

  private bossGone(x: number, z: number): void {
    this.flare(x, 1, z, 32, 1.1, light(0xfff2dc, 11));
    this.glow(x, 0, z, 17, 1.6, light(0xffa850, 3.4), 2);
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4;
      const d = Math.sqrt(i) * 2.1;
      this.fireball(
        x + Math.sin(a) * d,
        spread(1.5),
        z + Math.cos(a) * d,
        Math.sin(a) * 6,
        Math.cos(a) * 6 + 4,
        rand(3.4, 6.4),
        rand(1.3, 2.1),
        NEUTRAL,
        i * 0.035,
      );
    }
    for (let i = 0; i < 12; i++)
      this.smoke(
        x + spread(7),
        -1,
        z + spread(7),
        spread(5),
        4 + spread(5),
        rand(4, 8),
        rand(2.2, 3.4),
        [0.26, 0.22, 0.2],
        0.55,
        0.3,
      );
    this.sparks(x, 0, z, 130, 64, SPARK, 0.13, 1.7);
    this.pieces(x, 0, z, 70, 34, 0.95, SHELL, 1.4, false, 0, 4, true);
    this.pieces(x, 0, z, 26, 26, 1.2, COPPER, 1.4, false, 0, 4, true);
    this.rings.add(x, 0, z, 1.6, 2, 66, 0.07, light(0xffe0b0, 2.6), 2);
    this.rings.add(x, 0, z, 2, 2, 40, 0.12, light(0xff8a40, 1.6), 0.8, 0.16);
    this.lights.flash(x, 6, z, [1, 0.78, 0.5], 5200, 1.6, 110);
    this.onShake(1.4);
  }

  dispose(): void {
    for (const mesh of [this.particles.mesh, this.rings.light, this.rings.bend, this.debris.mesh, this.popups.mesh])
      mesh.removeFromParent();
    this.particles.dispose();
    this.rings.dispose();
    this.debris.dispose();
    this.popups.dispose();
    this.lights.dispose();
  }
}
