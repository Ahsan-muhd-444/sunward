import type { SectorId } from '@/sim/types';

type RGB = number;
type V3 = [number, number, number];

export type PlanetKind = 'ice' | 'gas' | 'rust' | 'lava' | 'sun';

export interface PlanetLook {
  kind: PlanetKind;
  /** Direction from the camera in degrees: right, up. */
  yaw: number;
  pitch: number;
  /** Apparent radius in degrees. Large values fill the screen. */
  size: number;
  /** Tilt of the axis in degrees. */
  tilt: V3;
  /** Turns per minute. */
  spin: number;
  colors: [RGB, RGB, RGB, RGB];
  atmosphere: RGB;
  atmosphereStrength: number;
  /** Thickness of the air layer relative to the radius. */
  atmosphereHeight: number;
  glow: number;
  ring?: { inner: number; outer: number; color: RGB; tilt: V3 };
  /** The shell around the sun: how much of it is closed, and how many beams are broken off, both 0..1. */
  shell?: { closed: number; broken: number };
  seed: number;
}

export interface SectorLook {
  sky: {
    deep: RGB;
    gasA: RGB;
    gasB: RGB;
    gasC: RGB;
    /** Overall brightness of the clouds. */
    strength: number;
    scale: number;
    warp: number;
    /** 0..1 how much dark dust cuts through. */
    dust: number;
    /** Adds (or removes) clouds in the direction of flight. */
    bias: number;
    seed: V3;
    stars: number;
  };
  sun: { yaw: number; pitch: number; size: number; color: RGB; power: number; shafts: number };
  /** Main light in world space (points towards the light). */
  key: { dir: V3; color: RGB; power: number };
  fill: { sky: RGB; ground: RGB; power: number };
  env: number;
  rim: { color: RGB; power: number };
  haze: { color: RGB; density: number };
  planets: PlanetLook[];
  rock: { base: RGB; light: RGB; vein: RGB; veinGlow: number; ice: number; metal: number };
  scenery: 'ice' | 'clouds' | 'scrap' | 'embers' | 'lattice';
  dust: { color: RGB; count: number };
  grade: { exposure: number; contrast: number; saturation: number; shadows: RGB; highlights: RGB; bloom: number };
}

/**
 * The art direction of each sector, in numbers.
 * The trip goes from cold and dark to hot and bright: blue-green ice, stormy cream and teal,
 * copper dust, glowing embers and finally the white gold of the sun.
 */
export const LOOKS: Record<SectorId, SectorLook> = {
  rime: {
    sky: {
      deep: 0x020a10,
      gasA: 0x0d4a5c,
      gasB: 0x1f8a8c,
      gasC: 0xb8e6d8,
      strength: 1.5,
      scale: 1.5,
      warp: 1.5,
      dust: 0.55,
      bias: 0.1,
      seed: [3.1, 7.7, 1.2],
      stars: 1,
    },
    sun: { yaw: 17, pitch: 17, size: 0.42, color: 0xfff0d2, power: 26, shafts: 0.45 },
    key: { dir: [0.42, 0.78, -0.46], color: 0xfff1dc, power: 3.3 },
    fill: { sky: 0x7fd0e0, ground: 0x123a4a, power: 0.55 },
    env: 0.85,
    rim: { color: 0x9fe8f0, power: 0.75 },
    haze: { color: 0x0b2c38, density: 0.0048 },
    planets: [
      {
        kind: 'ice',
        yaw: -24,
        pitch: -9,
        size: 19,
        tilt: [22, 0, -24],
        spin: 0.12,
        colors: [0x2b7f92, 0x8fd3d6, 0xe4f5ee, 0x3aa39a],
        atmosphere: 0x7fe6ee,
        atmosphereStrength: 1.15,
        atmosphereHeight: 0.035,
        glow: 0,
        ring: { inner: 1.35, outer: 2.35, color: 0xcfeef0, tilt: [-66, 17, 0] },
        seed: 11,
      },
    ],
    rock: { base: 0x3d5561, light: 0xd8f0f2, vein: 0x7feaf5, veinGlow: 0.12, ice: 1, metal: 0.05 },
    scenery: 'ice',
    dust: { color: 0xbfeef5, count: 420 },
    grade: { exposure: 1.06, contrast: 1.05, saturation: 1.08, shadows: 0xe6f6ff, highlights: 0xfff8ee, bloom: 0.128 },
  },

  tempest: {
    sky: {
      deep: 0x030b10,
      gasA: 0x11404a,
      gasB: 0x2f6f70,
      gasC: 0xe6d3a0,
      strength: 0.95,
      scale: 1.25,
      warp: 1.8,
      dust: 0.6,
      bias: 0.14,
      seed: [9.4, 2.2, 6.1],
      stars: 0.75,
    },
    sun: { yaw: -19, pitch: 17.5, size: 0.62, color: 0xffe6b8, power: 24, shafts: 0.55 },
    key: { dir: [-0.5, 0.74, -0.44], color: 0xffe9c6, power: 3.4 },
    fill: { sky: 0x9fd6cf, ground: 0x4a4a30, power: 0.6 },
    env: 0.9,
    rim: { color: 0xffe2a8, power: 0.6 },
    haze: { color: 0x2c3a36, density: 0.0044 },
    planets: [
      {
        kind: 'gas',
        yaw: 9,
        pitch: -47,
        size: 52,
        tilt: [-66, 0, 15],
        spin: 0.22,
        colors: [0x123f49, 0x5d8f88, 0xf3e4bf, 0x9a5026],
        atmosphere: 0xffdf9e,
        atmosphereStrength: 0.95,
        atmosphereHeight: 0.022,
        glow: 1,
        seed: 23,
      },
    ],
    rock: { base: 0x4b4a43, light: 0xb9ab8d, vein: 0xffd98a, veinGlow: 0, ice: 0.15, metal: 0.12 },
    scenery: 'clouds',
    dust: { color: 0xf4e2b8, count: 380 },
    grade: { exposure: 1.02, contrast: 1.06, saturation: 1.1, shadows: 0xe2f4f2, highlights: 0xfff5e2, bloom: 0.135 },
  },

  foundry: {
    sky: {
      deep: 0x0a0807,
      gasA: 0x4a2114,
      gasB: 0xa9552a,
      gasC: 0xffc489,
      strength: 1.35,
      scale: 1.7,
      warp: 1.35,
      dust: 0.72,
      bias: 0.3,
      seed: [1.7, 14.2, 5.5],
      stars: 0.65,
    },
    sun: { yaw: 21, pitch: 15.5, size: 0.85, color: 0xffcf96, power: 22, shafts: 0.6 },
    key: { dir: [0.62, 0.62, -0.48], color: 0xffd3a3, power: 3.5 },
    fill: { sky: 0x5fa3a8, ground: 0x5a2c16, power: 0.55 },
    env: 0.95,
    rim: { color: 0x7fd8d8, power: 0.55 },
    haze: { color: 0x3a1f14, density: 0.0058 },
    planets: [
      {
        kind: 'rust',
        yaw: -30,
        pitch: -5,
        size: 17,
        tilt: [8, 40, 12],
        spin: 0.1,
        colors: [0x3a1e14, 0x8a4526, 0xd19562, 0x1f2a2c],
        atmosphere: 0xff9a5a,
        atmosphereStrength: 0.7,
        atmosphereHeight: 0.03,
        glow: 1.6,
        seed: 37,
      },
    ],
    rock: { base: 0x4a3227, light: 0xa8714a, vein: 0xff8a3a, veinGlow: 0.35, ice: 0, metal: 0.55 },
    scenery: 'scrap',
    dust: { color: 0xffc794, count: 460 },
    grade: { exposure: 1.02, contrast: 1.08, saturation: 1.05, shadows: 0xddf0f0, highlights: 0xfff0dc, bloom: 0.135 },
  },

  cinder: {
    sky: {
      deep: 0x080404,
      gasA: 0x3a0f08,
      gasB: 0x8a2a10,
      gasC: 0xff9a4a,
      strength: 0.4,
      scale: 1.45,
      warp: 1.7,
      dust: 0.8,
      bias: 0.02,
      seed: [21.3, 4.4, 8.8],
      stars: 0.4,
    },
    sun: { yaw: 13, pitch: 18.5, size: 1.35, color: 0xffd9a0, power: 20, shafts: 0.55 },
    key: { dir: [-0.28, 0.74, -0.6], color: 0xffd2a0, power: 3.2 },
    fill: { sky: 0xff9a5c, ground: 0xc2320c, power: 0.75 },
    env: 1,
    rim: { color: 0xffb070, power: 0.8 },
    haze: { color: 0x3a120a, density: 0.0062 },
    planets: [
      {
        kind: 'lava',
        yaw: -12,
        pitch: -50,
        size: 54,
        tilt: [16, 0, -10],
        spin: 0.3,
        colors: [0x120b0a, 0x2c1712, 0x5a2a18, 0xff5a12],
        atmosphere: 0xff6a24,
        atmosphereStrength: 0.7,
        atmosphereHeight: 0.024,
        glow: 0.72,
        seed: 41,
      },
    ],
    rock: { base: 0x241816, light: 0x5e3a2c, vein: 0xff5a14, veinGlow: 3.2, ice: 0, metal: 0.1 },
    scenery: 'embers',
    dust: { color: 0xffa050, count: 520 },
    grade: { exposure: 1, contrast: 1.1, saturation: 1.06, shadows: 0xffeae2, highlights: 0xfff2e0, bloom: 0.15 },
  },

  corona: {
    sky: {
      deep: 0x0c0603,
      gasA: 0x5a2606,
      gasB: 0xc8741c,
      gasC: 0xffe4a8,
      strength: 0.7,
      scale: 1.1,
      warp: 1.5,
      dust: 0.6,
      bias: 0,
      seed: [5.5, 31.1, 2.9],
      stars: 0.2,
    },
    sun: { yaw: 0, pitch: 7, size: 24, color: 0xffd890, power: 5.5, shafts: 0.35 },
    key: { dir: [0.1, 0.72, -0.7], color: 0xffe2b0, power: 3.8 },
    fill: { sky: 0xffc070, ground: 0x7a2a08, power: 0.85 },
    env: 1.15,
    rim: { color: 0xffd890, power: 1.15 },
    haze: { color: 0x5a2a0a, density: 0.0056 },
    planets: [
      {
        kind: 'sun',
        yaw: 0,
        pitch: 9,
        size: 24,
        tilt: [0, 0, 8],
        spin: 0.16,
        colors: [0x7a1c02, 0xff7a12, 0xffc04a, 0xfff2c4],
        atmosphere: 0xffb040,
        atmosphereStrength: 1.1,
        atmosphereHeight: 0.09,
        glow: 0.72,
        seed: 53,
      },
    ],
    rock: { base: 0x1c120c, light: 0x6b4526, vein: 0xffb03a, veinGlow: 2.6, ice: 0, metal: 0.25 },
    scenery: 'lattice',
    dust: { color: 0xffdf9a, count: 560 },
    grade: { exposure: 0.92, contrast: 1.08, saturation: 1.04, shadows: 0xfff0e2, highlights: 0xfff6e6, bloom: 0.15 },
  },
};
