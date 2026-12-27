import { Euler, Vector3 } from 'three';
import type { EndingPart } from '@/content/story';
import { clamp01, DEG, easeInOutCubic, easeOutCubic, lerp, smoothstep, TAU } from '@/core/math';
import { LOOKS, toward } from '@/render/backdrop/looks';
import type { Pose } from '@/render/cameraRig';
import { BREAK_TIME, type SkySetup } from '@/render/gameView';
import { rockShared } from '@/render/materials/rock';
import type { SectorId } from '@/sim/types';
import type { EndingScene } from './ending';
import type { Lamp } from './scene';

/** One bar of the ending song at 88 beats per minute. */
export const BAR = (60 / 88) * 4;
/** Seconds into the last picture until the credits appear. */
export const CREDITS_AT = BAR * 4;

/** One picture of a film: where it is, how much light there is, and how the camera moves. */
export interface Picture {
  sector: SectorId;
  sky: SkySetup;
  ship?: boolean;
  cruise: number;
  /** Light of the day at the start and at the end. */
  light: [number, number];
  /** Light of the stars at the start and at the end. Without it the sky is as usual. */
  stars?: [number, number];
  lamp?: Lamp;
  /** The camera simply goes on from the picture before, without a cut. */
  goesOn?: boolean;
  /** `k` runs from 0 to 1, `t` is in seconds. */
  film(k: number, t: number, pose: Pose, scene: EndingScene): void;
  sound?(t: number, scene: EndingScene, dt: number): void;
}

const at = new Vector3();
const side = new Vector3();
const up = new Vector3();
const turned = new Euler(0, 0, 0, 'YXZ');

/** The direction in which the main thing of a sky stands, seen from the camera. */
const marvelOf = (sector: SectorId, sky: SkySetup, eye: Vector3): Vector3 => {
  const { yaw, pitch } = LOOKS[sector].marvel ?? LOOKS[sector].sun;
  turned.set((sky.pitch ?? 0) * DEG, (sky.yaw ?? 0) * DEG, 0);
  // The sky moves along with the camera a little, see `farCamera` in stage.ts.
  return new Vector3(...toward(yaw, pitch))
    .multiplyScalar(1900)
    .applyEuler(turned)
    .sub(at.set(eye.x * 1.6, (eye.y - 26) * 1.2, 0))
    .normalize();
};

/** Puts Halden's house into the picture. */
const house = (scene: EndingScene, x: number, z: number, turn: number): void => {
  scene.observatory.visible = true;
  scene.observatory.position.set(x, 0, z);
  scene.observatory.rotation.y = turn;
  // Red veins mark the rocks that can hit a ship. This one is a garden.
  rockShared.uVeinGlow.value = 0;
};

// ---------------------------------------------------------------- the shell around the sun breaks

/** The film shows the best part of the break, so it does not wait for the first cracks. */
const BROKEN = 0.3;

const SUN: Record<'shell' | 'ice' | 'storm' | 'station' | 'observatory' | 'home', Picture> = {
  // The shell comes apart in front of the ship.
  shell: {
    sector: 'corona',
    sky: { pitch: -4 },
    ship: true,
    cruise: 0.35,
    light: [1, 1],
    film(k, t, pose, scene) {
      scene.sunFree = Math.min(1, BROKEN + t / BREAK_TIME);
      scene.fly(lerp(-0.6, 0.5, k), Math.sin(t * 0.7) * 0.12, lerp(-1, -15, k), Math.sin(t * 0.5) * 0.07, 0.4);
      pose.pos.set(lerp(3.4, 1.6, k), lerp(0.5, 1.5, k), 10.5);
      pose.look.set(lerp(0.4, 0, k), lerp(1.7, 2.2, k), -20);
      pose.fov = lerp(50, 58, easeInOutCubic(k));
      pose.roll = lerp(0.05, 0, k);
    },
    sound(t, scene, dt) {
      const fade = clamp01(1 - t / (BAR * 4));
      if (!scene.now('blast', dt, 0.4, 0.5 + Math.random() * 1.1)) return;
      scene.play('bossBlast', {
        gain: 0.16 + fade * 0.28,
        rate: 0.42 + Math.random() * 0.3,
        pan: Math.random() * 1.4 - 0.7,
      });
      scene.play('rockBreak', {
        gain: 0.1 + fade * 0.2,
        rate: 0.5 + Math.random() * 0.3,
        pan: Math.random() * 1.4 - 0.7,
        delay: 0.12,
      });
    },
  },
  ice: {
    sector: 'rime',
    sky: { pitch: 0 },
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
    // D major, one note per group of windows.
    sound: (_t, scene) => notes(scene, scene.station.lights, [0, 2, 4, 7, 9, 12, 14, 16, 19]),
  },
  observatory: {
    sector: 'rime',
    sky: { pitch: -1 },
    cruise: 0,
    light: [0.3, 1],
    // The warm light that falls out of the open door.
    lamp: { at: [-1.2, 1, -6.35], color: [1, 0.5, 0.16], power: 40, reach: 12 },
    film(k, _t, pose, scene) {
      house(scene, -2.6, -9, 0.14);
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
    sound(t, scene) {
      if (t > CREDITS_AT * 0.84 + 0.5 && scene.once('pass')) scene.play('warp', { gain: 0.8, rate: 0.9 });
    },
  },
};

/** Plays one note of a scale after the other while `part` grows from 0 to 1. */
const notes = (scene: EndingScene, part: number, scale: readonly number[]): void => {
  const step = Math.floor(part * scale.length);
  if (step === 0 || !scene.once(`note${step}`)) return;
  scene.play('ping', {
    gain: 0.3,
    rate: 2 ** ((scale[step - 1]! - 5) / 12),
    pan: (step / scale.length) * 1.2 - 0.6,
  });
};

// ---------------------------------------------------------------- the stars come back

/** The flight ends when the first light runs out of the hole. The film goes on from there, and the hole takes it back. */
const FIRST_LIGHT = 0.47;
/** Seconds from the start of the film until the light comes back. */
const NIGHT = BAR * 2.5;
/** Seconds until nothing is left of Nyx. */
const SWALLOWED = 4.9;

/** Nyx on its way into the hole. The closer it gets, the longer the thread that it is drawn out into. */
const swallow = (scene: EndingScene, t: number, eye: Vector3, hole: Vector3): void => {
  const boss = scene.world.boss;
  if (!boss) return;
  const u = t / SWALLOWED;
  if (u >= 1) {
    scene.world.boss = null;
    return;
  }
  side.set(0, 1, 0).cross(hole).normalize();
  up.crossVectors(hole, side).normalize();
  const way = (v: number): Vector3 => {
    const k = clamp01(v);
    const off = 0.34 * (1 - k) ** 1.4;
    const a = 3.5 + k * k * TAU * 1.4;
    return at
      .copy(hole)
      .addScaledVector(side, Math.cos(a) * off)
      .addScaledVector(up, Math.sin(a) * off * 0.55)
      .normalize()
      .multiplyScalar(38 * 9.5 ** (k * k))
      .add(eye);
  };
  const { x, y, z } = way(u);
  Object.assign(boss, { x, y, z, px: x, py: y, pz: z, bank: u * 2.6, pbank: u * 2.6 });
  boss.spin = boss.pspin = u * u * 9;
  boss.open = boss.popen = 1 - u;
  const arms = boss.parts.filter((p) => p.key !== 'eye');
  for (const p of boss.parts) {
    const i = arms.indexOf(p);
    const angle = boss.spin + (i / arms.length) * TAU;
    const c = way(i < 0 ? u : u * (1 + (i / arms.length) * 0.22 * u));
    const ring = i < 0 ? 0 : 8.6 * (1 - u) ** 0.7;
    p.x = p.px = c.x + Math.sin(angle) * ring;
    p.y = p.py = c.y;
    p.z = p.pz = c.z + Math.cos(angle) * ring;
    p.angle = p.pangle = angle;
  }
};

/** The first two pictures are one shot: behind the ship, in front of the hole. `t` counts from the start of the film. */
const atTheHole = (t: number, pose: Pose, scene: EndingScene, sky: SkySetup): void => {
  const k = clamp01(t / (BAR * 4));
  const since = Math.max(0, t - NIGHT);
  // When the light arrives it shakes the ship and the camera.
  const blow = since > 0 ? Math.exp(-since * 1.7) * smoothstep(0, 0.12, since) : 0;
  const shake = (f: number): number => Math.sin(t * f) * blow * 0.11;
  pose.pos.set(lerp(2.6, 1.9, k) + shake(47), lerp(0.9, 1.5, k) + shake(39), 10.5);
  pose.look.set(lerp(4.6, 3.4, k) + shake(31) * 4, lerp(3.4, 3.9, k), -30);
  pose.fov = lerp(48, 54, easeInOutCubic(k)) + blow * 5;
  pose.roll = lerp(-0.05, 0.01, k) + shake(27) * 0.2;
  scene.fly(
    lerp(-1.4, -0.4, k),
    Math.sin(t * 0.7) * 0.12 + blow * 0.5,
    lerp(-1, -5, k) + blow * 2.2,
    Math.sin(t * 0.5) * 0.08 - blow * 0.5,
    lerp(0.4, 0.62, smoothstep(2, 6, t)),
  );
  swallow(scene, t, pose.pos, marvelOf('horizon', sky, pose.pos));
  scene.daylight = Math.max(1 - smoothstep(3.3, 5.5, t), smoothstep(0, 0.5, since) * (1 + blow * 0.5));
  const left = 1 - smoothstep(0.8, 5, t);
  scene.starlight = Math.max((1 + FIRST_LIGHT) * left, smoothstep(0.1, 3.6, since) * 1.7);
  scene.sunFree = Math.max(FIRST_LIGHT * left, easeOutCubic(clamp01(since / 4.4)));
};

/**
 * Halden's house at night. In these pictures the ship can only be seen from the front if the camera looks towards +z,
 * so the house is turned around. `z` counts from the house towards us, `x` is to our right.
 */
const YARD: SkySetup = { pitch: -9, yaw: 180 };
const inYard = (out: Vector3, x: number, y: number, z: number): Vector3 => out.set(-x, y, -z);
/** The warm light from the door. */
const DOOR: Lamp = { at: [-1.05, 0.95, -3.1], color: [1, 0.5, 0.16], power: 34, reach: 11 };
/** Where the chair stands, and where the ship comes down. */
const CHAIR = { x: 3.1, z: 4.4 };
const PLACE = { x: 5.7, y: 1.2, z: -1.4 };

const yard = (scene: EndingScene, awake: boolean): void => {
  house(scene, 0, 0, Math.PI);
  scene.yard.group.visible = true;
  scene.yard.group.rotation.y = Math.PI;
  scene.yard.awake = awake;
};

const STARS: Record<'fall' | 'light' | 'beacon' | 'glass' | 'nest' | 'night' | 'landing', Picture> = {
  fall: {
    sector: 'horizon',
    sky: { pitch: -3 },
    ship: true,
    cruise: 0.08,
    light: [1, 0],
    film(_k, t, pose, scene) {
      atTheHole(t, pose, scene, this.sky);
    },
    sound(t, scene, dt) {
      if (scene.once('fall')) scene.play('hole', { gain: 0.7, rate: 0.5 });
      const fade = 1 - t / SWALLOWED;
      if (fade > 0 && scene.now('blast', dt, 0.6, 0.55 + Math.random() * 0.6))
        scene.play('bossBlast', { gain: 0.08 + fade * 0.26, rate: 0.3 + fade * 0.2, pan: 0.1 + Math.random() * 0.4 });
    },
  },
  light: {
    sector: 'horizon',
    sky: { pitch: -3 },
    ship: true,
    cruise: 0.08,
    light: [0, 1],
    goesOn: true,
    film(_k, t, pose, scene) {
      atTheHole(t + NIGHT, pose, scene, this.sky);
    },
    sound(_t, scene) {
      if (!scene.once('light')) return;
      scene.play('nova', { gain: 0.75, rate: 0.5 });
      scene.play('sunray', { gain: 0.45, rate: 0.6, delay: 0.1 });
    },
  },
  // The dead star that only ticked begins to burn again.
  beacon: {
    sector: 'beacon',
    sky: { pitch: -1 },
    cruise: 0.05,
    light: [0.16, 1],
    stars: [0.5, 1.2],
    film(k, t, pose, scene) {
      pose.pos.set(lerp(5, -2, k), 3, 10);
      pose.look.set(lerp(9, 1, k), lerp(5.6, 5, k), -40);
      pose.fov = lerp(50, 45, k);
      pose.roll = lerp(-0.04, 0.02, k);
      const birth = easeInOutCubic(clamp01((k - 0.12) / 0.7));
      scene.sunFree = birth;
      at.copy(marvelOf('beacon', this.sky, pose.pos))
        .multiplyScalar(380)
        .add(pose.pos);
      scene.star.shine(at, pose.pos, lerp(0.06, 1.5, birth), 0xffd592, birth * 24, t);
    },
    sound(t, scene) {
      // Three ticks, and then no more.
      const tick = Math.floor(t / 0.62);
      if (tick < 3 && scene.once(`tick${tick}`)) scene.play('tick', { gain: 0.4 - tick * 0.1, rate: 0.5, pan: 0.2 });
      if (t > 1.7 && scene.once('star')) scene.play('sunray', { gain: 0.3, rate: 0.5, pan: 0.2 });
    },
  },
  glass: {
    sector: 'glass',
    sky: { pitch: -2 },
    cruise: 0.14,
    light: [0.05, 1],
    stars: [0.7, 1.5],
    film(k, _t, pose) {
      pose.pos.set(lerp(-3, 3, k), lerp(4.6, 2.6, k), 10);
      pose.look.set(lerp(-6, 1, k), lerp(0.5, 2.4, k), -40);
      pose.fov = lerp(48, 54, k);
      pose.roll = lerp(0.03, 0, k);
    },
  },
  nest: {
    sector: 'nest',
    sky: { pitch: -4 },
    cruise: 0.03,
    light: [0.55, 0.3],
    stars: [1, 1.5],
    film(k, _t, pose) {
      pose.pos.set(lerp(-1, 1, k), 3, lerp(6, 11, k));
      pose.look.set(lerp(-1, 1, k), 2.4, -40);
      pose.fov = lerp(44, 50, k);
      pose.roll = 0;
    },
  },
  night: {
    sector: 'rime',
    sky: YARD,
    cruise: 0,
    light: [0.2, 0.2],
    stars: [1, 1.96],
    lamp: DOOR,
    film(k, _t, pose, scene) {
      yard(scene, false);
      scene.yard.seat(CHAIR.x, CHAIR.z, -0.75);
      const slow = easeInOutCubic(k);
      inYard(pose.pos, lerp(4.4, 4.9, slow), lerp(0.75, 0.9, slow), lerp(8.6, 9.4, slow));
      inYard(pose.look, lerp(1.6, 1.9, slow), lerp(1, 3.6, slow), -4);
      pose.fov = lerp(40, 52, slow);
      pose.roll = 0;
    },
    // The higher the note, the further away the star.
    sound(t, scene) {
      notes(scene, clamp01(t / (BAR * 2.4)), [0, 4, 7, 9, 12, 16, 19, 21, 24, 28]);
    },
  },
  landing: {
    sector: 'rime',
    sky: YARD,
    ship: true,
    cruise: 0,
    light: [0.2, 0.2],
    stars: [2, 2],
    lamp: DOOR,
    film(_k, t, pose, scene) {
      yard(scene, true);
      scene.yard.seat(CHAIR.x, CHAIR.z, -0.75);
      scene.yard.stand(CHAIR.x - 1.1, CHAIR.z + 0.5, -0.5);
      // The camera moves away until the whole small world is in the picture. The names stand next to it,
      // in an upright window below it, and on a phone they need more room.
      const away = easeInOutCubic(clamp01((t - 3) / (CREDITS_AT + 1)));
      const { aspect } = scene;
      const wide = smoothstep(0.9, 1.6, aspect);
      const eye = inYard(pose.pos, lerp(4.2, 2.2, away), lerp(0.9, 3.4, away), lerp(13, 27, away));
      const beside = lerp(2.6, -3.2, wide) - 6.2 * smoothstep(1.78, 2, aspect);
      inYard(pose.look, lerp(2.4, beside, away), lerp(4.6, lerp(-1.6, 1.9, wide), away), 0);
      // In a narrow window the house and the ship still have to stand next to each other.
      const narrow = (2 * Math.atan(0.29 / aspect)) / DEG;
      pose.fov = lerp(46, Math.max(36, narrow), away);
      pose.roll = 0;

      // One of the lights wanders among the stars. Then it comes straight at us and brakes behind the house.
      const near = clamp01(t / (CREDITS_AT * 0.86));
      const settle = easeInOutCubic(clamp01((t - CREDITS_AT * 0.66) / 5));
      const far = (1 - near) ** 2.1;
      inYard(at, PLACE.x, PLACE.y, PLACE.z);
      scene.fly(
        at.x - far * 62 - Math.sin(near * 4.6) * 24 * far,
        at.y + far * 148 + (1 - settle) * 2.2 + Math.sin(t * 1.1) * 0.05 * settle,
        at.z + far * 370,
        Math.sin(near * 4.4) * 0.6 * (1 - near) + Math.sin(t * 0.7) * 0.02,
        lerp(0.9, 0.3, settle),
      );
      const { x, y, z } = scene.world.player;
      const way = at.set(x, y, z).distanceTo(eye);
      // In front of the ship, so that the ship does not hide its own light.
      at.lerp(eye, Math.min(0.5, 5 / way));
      const power = lerp(12, 34, smoothstep(40, 120, way)) * (0.85 + 0.15 * Math.sin(t * 7)) * smoothstep(0, 1.4, t);
      scene.star.shine(at, eye, lerp(0.34, 0.2, smoothstep(60, 330, way)), 0x9ff7e2, power * (1 - settle) ** 2, t);
    },
    sound(t, scene) {
      if (t > CREDITS_AT * 0.6 && scene.once('pass')) scene.play('warp', { gain: 0.7, rate: 0.75 });
    },
  },
};

export const PICTURES: Record<EndingPart['id'], Picture> = { ...SUN, ...STARS };
